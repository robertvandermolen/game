/* Private Sheets persistence for the instructor service. Always under the SAME
 * script lock as student storage, including readiness checks and journal redo. */
function instructorInfrastructure_(dependencies, initialProperties) {
  var repository = dependencies.repository;
  var properties = PropertiesService.getScriptProperties();
  var memoMeta, memoBook, dashboardRows;
  var memoSheets = Object.create(null);
  // Dimensions are valid only during one acquisition of the shared lock.
  // The verification read always fetches the cells from Sheets again.
  var extents = Object.create(null);
  var chunkSize = 35000;
  function assertLocked() {
    if (!dependencies.lock.hasLock()) throw new Error('Instructor storage requires the script lock.');
  }
  function book() {
    assertLocked();
    if (!memoBook) memoBook = repository.getBook();
    return memoBook;
  }
  function jsonSheet(name, create) {
    assertLocked();
    if (!Object.prototype.hasOwnProperty.call(memoSheets, name)) memoSheets[name] = book().getSheetByName(name);
    var target = memoSheets[name];
    if (!target && create) {
      target = book().insertSheet(name);
      memoSheets[name] = target;
      // Snapshot tabs contain two text columns, not a default 26,000-cell grid.
      var columns = target.getMaxColumns(), rows = target.getMaxRows();
      if (columns > 2) target.deleteColumns(3, columns - 2);
      if (rows > 20) target.deleteRows(21, rows - 20);
    }
    return target;
  }
  function readJson(name) {
    var target = jsonSheet(name, false);
    if (!target) return null;
    var count = extents[name] ? extents[name].used : target.getLastRow();
    extents[name] = {used:count, capacity:extents[name] ? extents[name].capacity : count};
    if (count < 2) return null;
    var values = target.getRange(1, 1, count, 2).getValues();
    if (values[0][0] !== 'private-json-v1') throw new Error('Private storage header is invalid.');
    var manifest = JSON.parse(values[0][1]);
    if (!Number.isSafeInteger(manifest.chunks) || manifest.chunks < 1 || manifest.chunks > 5000 || values.length < manifest.chunks + 1) throw new Error('Private storage is incomplete.');
    var text = values.slice(1, manifest.chunks + 1).map(function (row, index) {
      if (row[0] !== String(index)) throw new Error('Private storage chunk order is invalid.');
      return row[1];
    }).join('');
    if (hashToken_(text) !== manifest.hash) throw new Error('Private storage checksum is invalid.');
    return JSON.parse(text);
  }
  function writeJson(name, value) {
    var target = jsonSheet(name, true);
    var text = JSON.stringify(value);
    var chunks = [];
    for (var offset = 0; offset < text.length;) {
      var end = Math.min(offset + chunkSize, text.length);
      var last = text.charCodeAt(end - 1);
      // Keep a Unicode surrogate pair together when Sheets stores each chunk.
      if (end < text.length && last >= 0xd800 && last <= 0xdbff) end--;
      // Keep a leading '=' away from the start of a Sheets text cell.
      while (end > offset && text.charAt(end) === '=') end--;
      if (end === offset) throw new Error('Private storage chunk is invalid.');
      last = text.charCodeAt(end - 1);
      if (end < text.length && last >= 0xd800 && last <= 0xdbff) end--;
      chunks.push(text.slice(offset, end)); offset = end;
    }
    if (chunks.length > 5000) SportsStorage.fail('CAPACITY', 'The private storage limit has been reached.', false);
    var cells = [['private-json-v1', JSON.stringify({ chunks: chunks.length, hash: hashToken_(text) })]];
    chunks.forEach(function (chunk, index) { cells.push([String(index), chunk]); });
    var used = cells.length, prior = extents[name];
    var count = Math.max(used, prior ? prior.used : target.getLastRow());
    while (cells.length < count) cells.push(['', '']);
    var maxRows = prior && prior.capacity >= count ? prior.capacity : target.getMaxRows();
    if (maxRows < count) target.insertRowsAfter(maxRows, count - maxRows);
    extents[name] = {used:used,capacity:Math.max(count,maxRows)};
    // One setValues call includes manifest, payload, and clearing old chunks.
    target.getRange(1, 1, count, 2).setNumberFormat('@').setValues(cells);
  }
  function readMeta() {
    if (memoMeta === undefined) memoMeta = readJson('_InstructorState');
    return memoMeta == null ? null : JSON.parse(JSON.stringify(memoMeta));
  }
  // A posted recording is immutable. The account carries only its own range
  // and checksum. Ordinary reads and further play never touch earlier film.
  var filmSheet = '_FixtureFilm';
  function recordings(row) {
    var league = row.state && row.state.league;
    return league && league.fixtures && league.fixtures.recordings || {};
  }
  function readRecording(account, id, ref) {
    assertLocked();
    if (!ref || ref.format !== 'fixture-film-v1') return ref;
    if (!Number.isSafeInteger(ref.start) || ref.start < 1 || !Number.isSafeInteger(ref.count) ||
        ref.count < 1 || ref.count > 100 || !Number.isSafeInteger(ref.original) || ref.original < 1 ||
        ref.original > 16000000) throw new Error('Invalid recording range.');
    var sheet = jsonSheet(filmSheet, false);
    var data = sheet.getRange(ref.start,1,ref.count,2).getValues().map(function (pair,i) {
      if (pair[0] !== ref.hash + ':' + i || typeof pair[1] !== 'string' || pair[1][0] !== '~')
        throw new Error('Invalid recording order.');
      return pair[1].slice(1);
    }).join('');
    if (hashToken_(account + '|' + id + '|' + data) !== ref.hash) throw new Error('Invalid recording.');
    var blob = Utilities.newBlob(Utilities.base64DecodeWebSafe(data), 'application/x-gzip', 'recording.json.gz');
    var value = Utilities.ungzip(blob).getDataAsString('UTF-8');
    if (value.length !== ref.original) throw new Error('Incomplete recording.');
    return JSON.parse(value);
  }
  dependencies.readRecording = readRecording;
  dependencies.withRecordings = function (rows) {
    var result = JSON.parse(JSON.stringify(rows));
    result.forEach(function (row) {
      var films = recordings(row);
      Object.keys(films).forEach(function (id) { films[id] = readRecording(row.gameId,id,films[id]); });
    });
    return result;
  };
  function filmChanges(plan) {
    if (plan.metadataOnly) return [];
    var changes = [], at;
    plan.rows.forEach(function (row) {
      var films = recordings(row);
      Object.keys(films).forEach(function (id) {
        var game = films[id];
        if (game.format === 'fixture-film-v1') return;
        if (!at) {
          var sheet = jsonSheet(filmSheet, false);
          at = sheet ? sheet.getLastRow() + 1 : 1;
        }
        var text = JSON.stringify(game);
        var blob = Utilities.newBlob(text, 'application/json', 'recording.json');
        var data = Utilities.base64EncodeWebSafe(Utilities.gzip(blob).getBytes());
        var ref = {format:'fixture-film-v1',start:at,count:Math.ceil(data.length/chunkSize),
          hash:hashToken_(row.gameId + '|' + id + '|' + data),original:text.length};
        if (ref.count > 100 || text.length > 16000000) SportsStorage.fail('CAPACITY','Recording exceeds storage capacity.',false);
        films[id] = ref;
        changes.push({ref:ref,data:data});
        at += ref.count;
      });
    });
    // The reset/delete path has already verified a full private backup.
    // Clear only the exact ranges removed from those account images.
    if (dashboardRows && !plan.coachRow) dashboardRows.forEach(function (old) {
      var kept = plan.rows.find(function (row) { return row.gameId === old.gameId; });
      var before = recordings(old), after = kept ? recordings(kept) : {};
      Object.keys(before).forEach(function (id) {
        if (!after[id] && before[id].format === 'fixture-film-v1') changes.push({ref:before[id],data:null});
      });
    });
    return changes;
  }
  function applyFilms(changes) {
    if (!changes || !changes.length) return;
    var sheet = jsonSheet(filmSheet, true);
    changes.forEach(function (change) {
      var ref = change.ref, rows = sheet.getMaxRows(), end = ref.start + ref.count - 1;
      if (end > rows) sheet.insertRowsAfter(rows,end-rows);
      var range = sheet.getRange(ref.start,1,ref.count,2);
      var image = range.getValues().map(function (pair,i) {
        var key = ref.hash + ':' + i;
        if (pair[0] !== '' && pair[0] !== key) throw new Error('Recording range changed.');
        return change.data === null ? ['', ''] : [key, '~' + change.data.slice(i*chunkSize,(i+1)*chunkSize)];
      });
      range.setNumberFormat('@').setValues(image);
      SpreadsheetApp.flush();
      if (JSON.stringify(range.getValues()) !== JSON.stringify(image)) throw new Error('Recording verification failed.');
    });
  }
  function gamesImage(rows, rowIndex) {
    var target = jsonSheet(STORAGE_SHEET_NAME_, false);
    var snapshot = rowIndex && repository.coachImage && repository.coachImage(rowIndex);
    var width = snapshot ? snapshot.length : Math.max(4, target.getLastColumn());
    var oldCount = rowIndex ? 1 : Math.max(0, target.getLastRow() - 1);
    var old = snapshot ? [snapshot] : oldCount ? target.getRange(rowIndex || 2, 1, oldCount, width).getValues() : [];
    // Formula lookup is necessary even for an empty-looking private
    // cell. It can be skipped only when the entire tail is owned.
    var saved = snapshot && gameManifest_(snapshot[3]);
    var owned = saved && saved.start === 4 && saved.count + 4 === width;
    var formulas = owned ? [[]] : oldCount ? target.getRange(rowIndex || 2, 1, oldCount, width).getFormulas() : [];
    if (rowIndex && (rows.length !== 1 || rows[0].gameId !== old[0][0] || rows[0].codeHash !== old[0][1]))
      throw new Error('Coaching transaction account changed.');
    var extras = Object.create(null);
    old.forEach(function (cells, index) {
      extras[cells[0]] = cells.map(function (cell, column) { return formulas[index][column] || cell; }).slice(4);
      var manifest = gameManifest_(cells[3]);
      if (manifest) extras[cells[0]].fill('', manifest.start - 4, manifest.start - 4 + manifest.count);
    });
    var headers = target.getRange(1, 1, 1, width).getValues()[0], reserved = width;
    while (reserved > 4 && headers[reserved - 1] === '') reserved--;
    var values = rows.map(function (row) {
      var cells = gameCells_(row, extras[row.gameId], reserved);
      width = Math.max(width, cells.length);
      return cells;
    });
    [headers].concat(values).forEach(function (cells) { while (cells.length < width) cells.push(''); });
    return { width: width, headers: headers, previousCount: oldCount, values: values, rowIndex: rowIndex };
  }
  function applyPlan(plan, freshWidth) {
    if (!plan || plan.complete === true) return;
    // Older image journals retain their original redo/verification contract.
    // Metadata-only plans never read, rewrite, or normalize any Games cells.
    var metadataOnly = plan.metadataOnly === true;
    var single = plan.schemaVersion === 2;
    if ((single ? metadataOnly : plan.schemaVersion !== 1) || (metadataOnly ? plan.image != null : !plan.image || !Array.isArray(plan.image.values))) throw new Error('Instructor recovery journal is invalid.');
    applyFilms(plan.films);
    if (!metadataOnly) {
      var target = jsonSheet(STORAGE_SHEET_NAME_, false);
      var count = Math.max(plan.image.values.length, plan.image.previousCount);
      var values = plan.image.values.slice();
      while (values.length < count) values.push(Array(plan.image.width).fill(''));
      if (single) {
        var at = plan.image.rowIndex;
        if (count !== 1 || !Number.isSafeInteger(at) || at < 2 || (!freshWidth && at > target.getLastRow()))
          throw new Error('Invalid coaching journal.');
        var account = target.getRange(at, 1, 1, 3).getValues()[0];
        if (account.some(function(v,i){return v !== values[0][i];})) throw new Error('Coaching journal account changed.');
      }
      // A verified single account row already exists. Use the range
      // width observed under this lock unless expanding or recovering.
      if (!single) {
        var maxRows = target.getMaxRows();
        if (maxRows < count + 1) target.insertRowsAfter(maxRows, count + 1 - maxRows);
      }
      if (!freshWidth || freshWidth < plan.image.width) {
        var maxColumns = target.getMaxColumns();
        if (maxColumns < plan.image.width) target.insertColumnsAfter(maxColumns, plan.image.width - maxColumns);
      }
      // Invalidate before writing: a partial Sheets failure must not leave a
      // repository snapshot available to a later read in this execution.
      if (repository.invalidate) repository.invalidate();
      if (count) target.getRange(single ? at : 2, 1, count, plan.image.width).setValues(values);
    }
    writeJson('_InstructorState', plan.nextMeta);
    if (plan.nextFeatureState) dependencies.writeFeatureState(plan.nextFeatureState);
    SpreadsheetApp.flush();
    // Re-reading under the held lock also verifies the committed manifest.
    if (!metadataOnly) {
      var verified;
      if (single) {
        var stored = target.getRange(at, 1, 1, plan.image.width).getValues()[0];
        // Compare the manifest and compressed chunks byte for byte. Do
        // not include unrelated private columns or decompress twice.
        var expected = plan.image.values[0], manifest = gameManifest_(expected[3]);
        if (expected.slice(0,4).some(function (v,i) { return v !== stored[i]; }) ||
            manifest && expected.slice(manifest.start,manifest.start+manifest.count).some(function(v,i) {
              return v !== stored[manifest.start+i];
            })) throw new Error('Coaching transaction verification failed.');
        readGameState_(stored);
      } else verified = repository.readAll();
      if (!single && (verified.length !== plan.image.values.length || verified.some(function (row, index) {
        var cells = plan.image.values[index];
        return row.gameId !== cells[0] || row.codeHash !== cells[1] || row.enabled !== cells[2] || JSON.stringify(row.state) !== JSON.stringify(readGameState_(cells));
      }))) throw new Error('Instructor transaction verification failed.');
    }
    if (JSON.stringify(readJson('_InstructorState')) !== JSON.stringify(plan.nextMeta)) throw new Error('Instructor metadata verification failed.');
    writeJson('_InstructorJournal', { complete: true, requestId: plan.requestId });
    SpreadsheetApp.flush();
    memoMeta = JSON.parse(JSON.stringify(plan.nextMeta));
  }
  function recover() {
    assertLocked();
    memoMeta = undefined;
    dashboardRows = undefined;
    memoSheets = Object.create(null);
    extents = Object.create(null);
    // Inspect the durable journal after every lock acquisition, including work
    // left by an older deployment that waited for this same lock.
    var plan = readJson('_InstructorJournal');
    if (plan && plan.complete !== true) applyPlan(plan);
  }
  function commit(plan, timing) {
    var tick = Date.now();
    assertLocked();
    var metadataOnly = plan.metadataOnly === true;
    var films = filmChanges(plan);
    var persisted = { schemaVersion: plan.coachRow ? 2 : 1, requestId: plan.requestId,
      image: metadataOnly ? null : gamesImage(plan.rows, plan.coachRow), nextMeta: plan.nextMeta,
      nextFeatureState: plan.nextFeatureState || null };
    if (films.length) persisted.films = films;
    if (metadataOnly) persisted.metadataOnly = true;
    if (timing) { timing.image = Date.now() - tick; tick = Date.now(); }
    // All business validation precedes this durable redo journal. A failed
    // response is retried with the same request ID; redo completes BEFORE reads.
    writeJson('_InstructorJournal', persisted);
    SpreadsheetApp.flush();
    if (timing) { timing.journal = Date.now() - tick; tick = Date.now(); }
    var prior = plan.coachRow && repository.coachImage && repository.coachImage(plan.coachRow);
    applyPlan(persisted, prior && prior.length);
    if (timing) timing.writeVerify = Date.now() - tick;
  }
  function backup(reason, options) {
    var rows = repository.readAll();
    var now = dependencies.now();
    var id = 'backup-' + Utilities.getUuid().toLowerCase();
    var sheetName = '_Backup_' + now.replace(/[^0-9]/g, '').slice(0, 14) + '_' + id.slice(-8);
    var snapshot = { format: 'sm400-private-backup-v1', exportedAt: now, reason: reason,
      saveSchemaVersion: 3, rows: dependencies.withRecordings(rows).map(function (row) {
        return { gameId: row.gameId, codeHash: row.codeHash, enabled: row.enabled, state: row.state };
      }), adminMeta: readMeta(), featureState: dependencies.readFeatureState(),
      gamesImage: gamesImage(rows) };
    writeJson(sheetName, snapshot);
    SpreadsheetApp.flush();
    if (JSON.stringify(readJson(sheetName)) !== JSON.stringify(snapshot)) throw new Error('Private backup verification failed.');
    var index = readJson('_InstructorBackups') || [];
    var entry = { id: id, createdAt: now, reason: String(reason).slice(0, 100), accountCount: rows.length, sheetName: sheetName };
    index.push(entry);
    writeJson('_InstructorBackups', index);
    SpreadsheetApp.flush();
    return { id: id, createdAt: now, reason: entry.reason, accountCount: rows.length };
  }
  function listBackups() {
    return (readJson('_InstructorBackups') || []).map(function (entry) {
      return { id: entry.id, createdAt: entry.createdAt, reason: entry.reason, accountCount: entry.accountCount };
    }).reverse();
  }
  function downloadBackup(id) {
    var entry = (readJson('_InstructorBackups') || []).filter(function (item) { return item.id === id; })[0];
    if (!entry) SportsStorage.fail('VALIDATION', 'The private backup was not found.', false);
    return readJson(entry.sheetName);
  }
  function newToken() {
    // Two independently generated UUIDs provide more than 240 random bits.
    var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,
      Utilities.getUuid() + Utilities.getUuid(), Utilities.Charset.UTF_8);
    return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, '');
  }
  var admin = AdminCore.createService({
    now: dependencies.now, newId: dependencies.newId, newToken: newToken, hash: dependencies.hash,
    normalizeState: SportsStorage.normalizeState, projectRecord: SportsStorage.publicRecord,
    readRecording:readRecording, readAdminMeta: readMeta, commitAdminTransaction: commit, backup: backup,
    listBackups: listBackups, downloadBackup: downloadBackup,
    readFeatureState: dependencies.readFeatureState, writeFeatureState: dependencies.writeFeatureState,
    fail: SportsStorage.fail, adminTokenHash: dependencies.adminTokenHash
  });
  var auth = InstructorAuth.createService({
    config: { clientId: initialProperties.GOOGLE_OAUTH_CLIENT_ID, clientSecret: initialProperties.GOOGLE_OAUTH_CLIENT_SECRET,
      redirectUri: 'https://robertvandermolen.github.io/game/admin/', allowedEmail: initialProperties.GOOGLE_ADMIN_EMAIL,
      allowedSub: initialProperties.GOOGLE_ADMIN_SUB, adminTokenHash: initialProperties.ADMIN_TOKEN_HASH,
      googleSetupDone: initialProperties.GOOGLE_OAUTH_SETUP_DONE === 'true' },
    hash: dependencies.hash, newToken: newToken, now: dependencies.now,
    readState: function () { var raw = properties.getProperty('INSTRUCTOR_AUTH_STATE'); return raw ? JSON.parse(raw) : null; },
    writeState: function (state) {
      var text = JSON.stringify(state);
      if (Utilities.newBlob(text).getBytes().length > 8500) throw new Error('Instructor session capacity reached.');
      properties.setProperty('INSTRUCTOR_AUTH_STATE', text);
    },
    isStudentCodeHash: function (hash) { return (dashboardRows || repository.readAll()).some(function (row) { return row.codeHash === hash; }); },
    lock: { tryLock: function () { assertLocked(); return true; }, releaseLock: function () {} },
    flush: function () {}, throttle: dependencies.throttle,
    pinSubject: function (sub) { properties.setProperty('GOOGLE_ADMIN_SUB', sub); },
    configureGoogle: function (input) {
      if (properties.getProperty('GOOGLE_OAUTH_SETUP_DONE') === 'true' ||
          properties.getProperty('GOOGLE_OAUTH_CLIENT_ID')) return false;
      properties.setProperties({ GOOGLE_OAUTH_CLIENT_ID: input.clientId, GOOGLE_OAUTH_CLIENT_SECRET: input.clientSecret,
        GOOGLE_ADMIN_EMAIL: input.ownerEmail, GOOGLE_OAUTH_SETUP_DONE: 'true' });
      return true;
    },
    recordAuthEvent: function (event) {
      var rows = dashboardRows || repository.readAll();
      var meta = AdminCore.normalizeMeta(readMeta(), rows, event.at);
      if (meta.audit.some(function (item) { return item.eventId === event.requestId + ':' + event.type; })) return;
      meta.audit.push({ eventId: event.requestId + ':' + event.type, requestId: event.requestId,
        at: event.at, type: event.type, gameId: null, sport: null, actor: 'instructor', details: { method: event.method } });
      if (meta.audit.length > AdminCore.auditRetention) {
        var removed = meta.audit.splice(0, meta.audit.length - AdminCore.auditRetention);
        meta.activityDroppedBefore = removed[removed.length - 1].at;
      }
      commit({ requestId: event.requestId, rows: rows, nextMeta: meta, metadataOnly: true });
    },
    exchangeCode: function (input) {
      var response = UrlFetchApp.fetch('https://oauth2.googleapis.com/token', {
        method: 'post', contentType: 'application/x-www-form-urlencoded', followRedirects: false,
        validateHttpsCertificates: true, muteHttpExceptions: true,
        payload: { code: input.code, client_id: input.clientId, client_secret: input.clientSecret,
          redirect_uri: input.redirectUri, code_verifier: input.codeVerifier, grant_type: 'authorization_code' }
      });
      if (response.getResponseCode() !== 200) throw new Error('Google sign-in could not be completed.');
      return JSON.parse(response.getContentText());
    }
  });
  dependencies.recover = recover;
  // Replaying the original setup file must not resurrect a deleted key or
  // introduce a second account under an instructor's chosen league ID.
  dependencies.checkNewIds = function (additions) {
    var meta = readMeta();
    if (!meta) return;
    var reserved = meta.usedGameIds.concat(Object.keys(meta.accounts).map(function (id) {
      return (meta.accounts[id].leagueId || id).toLowerCase();
    }));
    if (additions.some(function (row) { return reserved.indexOf(row.gameId) !== -1; }))
      SportsStorage.fail('VALIDATION', 'Initialization conflicts with an existing or retired account.', false);
  };
  dependencies.effectiveFeatures = function (row, globalFeatures) {
    return AdminCore.effectiveFeatures(readMeta(), row.gameId, globalFeatures);
  };
  dependencies.handleDashboard = function (request, rows) {
    dashboardRows = rows;
    if (request.action.indexOf('admin.auth.') === 0) {
      var result = auth.handle(request);
      if (!result.ok) SportsStorage.fail(result.error.code, result.error.message, result.error.retryable);
      return result.data;
    }
    var actor;
    try { actor = auth.authenticate(request.sessionToken); }
    catch (error) {
      if (InstructorAuth.isKnownError(error)) SportsStorage.fail(error.authCode, error.message, error.retryable);
      throw error;
    }
    return admin.handle(request, rows, { authorized: true, subjectHash: dependencies.hash(actor.actorId), actor: actor });
  };
  dependencies.recordStudentActivity = function (row, request, rows, nextState, timing) {
    var updatedRows = rows.map(function (candidate) {
      return candidate.gameId === row.gameId && nextState ? Object.assign({}, candidate, { state: nextState }) : candidate;
    });
    var nextMeta = AdminCore.recordStudentEvent(readMeta(), row, request, dependencies.now(), nextState, updatedRows);
    var single = SportsStorage.singleRowWrite(request) && nextState;
    commit({ requestId: request.requestId, rows: single ? [Object.assign({},row,{state:nextState})] : updatedRows,
      coachRow: single ? row.rowIndex : undefined, nextMeta: nextMeta, metadataOnly: !nextState }, timing);
  };
  dependencies.backup = backup;
}
