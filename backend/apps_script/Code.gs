/* Google Apps Script adapter. Configuration belongs in Script Properties only. */
var STORAGE_HEADERS_ = ['game_id', 'access_code_hash', 'enabled', 'state_json'];
var STORAGE_SHEET_NAME_ = 'Games';

var GAME_SEGMENT_SIZE_ = 40000;
var GAME_MAX_SEGMENTS_ = 12;
// Modern coached games retain every option, forecast and observation.
// Store lossless gzip as web-safe text, in the existing journaled row only.
var COACH_MAX_SEGMENTS_ = 80;

// Large histories stay in their own Games row. Column D holds either the
// original JSON or a versioned index into the same journaled row image.
// Offsets are zero-based and skip private extra columns, including formulas.
function gameManifest_(value) {
  if (typeof value !== 'string' || value.indexOf('{"format":"sm400-segments-') !== 0) return null;
  var manifest = JSON.parse(value);
  var compressed = manifest.format === 'sm400-segments-v2';
  var limit = compressed ? COACH_MAX_SEGMENTS_ : GAME_MAX_SEGMENTS_;
  if ((compressed ? !Number.isSafeInteger(manifest.original) || manifest.original < 1 || manifest.original > 16000000 :
        manifest.format !== 'sm400-segments-v1') ||
      !Number.isSafeInteger(manifest.start) || manifest.start < 4 || manifest.start > 18000 ||
      !Number.isSafeInteger(manifest.count) || manifest.count < 1 || manifest.count > limit ||
      !Number.isSafeInteger(manifest.length) || manifest.length < 1 || manifest.length > GAME_SEGMENT_SIZE_ * limit)
    throw new Error('Invalid game segment manifest.');
  return manifest;
}

function readGameState_(cells) {
  var manifest = gameManifest_(cells[3]);
  if (!manifest) return JSON.parse(cells[3]);
  var parts = cells.slice(manifest.start, manifest.start + manifest.count);
  var value = parts.map(function (part, i) {
    var prefix = 'sm400:' + i + ':';
    if (typeof part !== 'string' || part.indexOf(prefix) !== 0 || part.length > GAME_SEGMENT_SIZE_ + prefix.length)
      throw new Error('Invalid game segment order.');
    return part.slice(prefix.length);
  }).join('');
  if (parts.length !== manifest.count || value.length !== manifest.length || hashToken_(cells[0] + '|' + value) !== manifest.hash)
    throw new Error('Incomplete game history.');
  if (manifest.format === 'sm400-segments-v2') {
    var bytes = Utilities.base64DecodeWebSafe(value);
    value = Utilities.ungzip(Utilities.newBlob(bytes, 'application/x-gzip', 'game.json.gz')).getDataAsString('UTF-8');
    if (value.length !== manifest.original) throw new Error('Incomplete coached game.');
  }
  return JSON.parse(value);
}

function gameCells_(row, extras, reservedWidth) {
  var value = JSON.stringify(row.state);
  var cells = [row.gameId, row.codeHash, row.enabled, value].concat(extras || []);
  if (value.length <= 49000 && !(row.state.league && row.state.league.poll)) return cells;
  var league = row.state.league;
  var compressed = league && (league.practice || league.coach && league.coach.game && league.coach.game.version >= 2);
  var original = value.length;
  if (compressed) {
    var blob = Utilities.newBlob(value, 'application/json', 'game.json');
    value = Utilities.base64EncodeWebSafe(Utilities.gzip(blob).getBytes());
  }
  var start = cells.length;
  while (start > 4 && cells[start - 1] === '') start--;
  start = Math.max(start, reservedWidth || 4);
  while (cells.length < start) cells.push('');
  var count = 0;
  for (var offset = 0; offset < value.length; count++) {
    if (count >= (compressed ? COACH_MAX_SEGMENTS_ : GAME_MAX_SEGMENTS_)) SportsStorage.fail('CAPACITY', 'This season has reached its storage limit. Your progress is unchanged.', false);
    var end = Math.min(offset + GAME_SEGMENT_SIZE_, value.length);
    var last = value.charCodeAt(end - 1);
    if (end < value.length && last >= 0xd800 && last <= 0xdbff) end--;
    // Never let a segment beginning with "=" become a Sheets formula.
    cells[start + count] = 'sm400:' + count + ':' + value.slice(offset, end);
    offset = end;
  }
  cells[3] = JSON.stringify({ format: compressed ? 'sm400-segments-v2' : 'sm400-segments-v1',
    original: compressed ? original : undefined, start: start, count: count, length: value.length,
    hash: hashToken_(row.gameId + '|' + value) });
  return cells;
}

function jsonOutput_(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}

function hashToken_(value) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, value, Utilities.Charset.UTF_8)
    .map(function (byte) { return ('0' + ((byte + 256) % 256).toString(16)).slice(-2); })
    .join('');
}

function sheetRepository_(spreadsheetId, lock) {
  var spreadsheet, gameSheet, memoReady, memoLastRow, memoRows, coachImage;
  function invalidate() { memoReady = undefined; memoLastRow = undefined; memoRows = undefined; coachImage = undefined; }
  function book() {
    // No Sheets call, including a header/readiness check, may precede the
    // script lock: even an early metadata read can prime a stale read cache.
    if (lock && !lock.hasLock()) throw new Error('Storage access requires the script lock.');
    if (!spreadsheet) spreadsheet = SpreadsheetApp.openById(spreadsheetId);
    return spreadsheet;
  }
  function sheet() {
    var source = book();
    if (!gameSheet) gameSheet = source.getSheetByName(STORAGE_SHEET_NAME_);
    return gameSheet;
  }
  function lastRow(target) {
    if (memoLastRow === undefined) memoLastRow = target.getLastRow();
    return memoLastRow;
  }
  function hasHeaders(target) {
    if (memoReady !== undefined) return memoReady;
    if (!target || lastRow(target) === 0) return (memoReady = false);
    var headers = target.getRange(1, 1, 1, STORAGE_HEADERS_.length).getValues()[0];
    memoReady = STORAGE_HEADERS_.every(function (name, index) { return headers[index] === name; });
    return memoReady;
  }
  return {
    maxStateLength: (GAME_SEGMENT_SIZE_ - 1) * GAME_MAX_SEGMENTS_,
    isReady: function () { return hasHeaders(sheet()); },
    readAll: function (coachHash) {
      var target = sheet();
      if (!hasHeaders(target)) throw new Error('Storage headers are missing or invalid.');
      if (memoRows !== undefined) return JSON.parse(JSON.stringify(memoRows));
      var count = lastRow(target) - 1;
      if (count < 1) return [];
      if (count > 999) throw new Error('Storage exceeds the account capacity.');
      var values = target.getRange(2, 1, count, STORAGE_HEADERS_.length).getValues();
      // A coaching transaction needs the full account index for authorization
      // and activity attribution, but only its own season for the row journal.
      // Never cache a partial snapshot for an instructor operation.
      if (coachHash) return values.map(function(cells,index) {
        var state = null;
        if (cells[1] === coachHash) {
          var manifest = gameManifest_(cells[3]);
          // One range supplies both decoding and the locked journal's
          // private tail. A full repository read never uses this snapshot.
          var width = Math.max(4, target.getLastColumn());
          if (manifest && width < manifest.start + manifest.count) throw new Error('Incomplete coaching archive.');
          if (width > 4) cells = cells.concat(target.getRange(index + 2, 5, 1, width - 4).getValues()[0]);
          state = readGameState_(cells);
          coachImage = { row: index + 2, values: cells };
        }
        return { rowIndex:index + 2, gameId:cells[0], codeHash:cells[1], enabled:cells[2], state:state };
      });
      var width = 4;
      values.forEach(function (cells) {
        var manifest = gameManifest_(cells[3]);
        if (manifest) width = Math.max(width, manifest.start + manifest.count);
      });
      var tails = width > 4 ? target.getRange(2, 5, count, width - 4).getValues() : null;
      memoRows = values.map(function (cells, index) {
          return {
            rowIndex: index + 2,
            gameId: cells[0],
            codeHash: cells[1],
            enabled: cells[2],
            state: readGameState_(tails ? cells.concat(tails[index]) : cells)
          };
        });
      return JSON.parse(JSON.stringify(memoRows));
    },
    append: function (rows) {
      var target = sheet();
      var values = rows.map(function (row) {
        return [row.gameId, row.codeHash, row.enabled, JSON.stringify(row.state)];
      });
      var row = lastRow(target) + 1;
      invalidate();
      target.getRange(row, 1, values.length, STORAGE_HEADERS_.length).setValues(values);
    },
    coachImage: function (row) {
      if (lock && !lock.hasLock()) throw new Error('Coaching image requires the script lock.');
      return coachImage && coachImage.row === row ? coachImage.values.slice() : null;
    },
    getBook: book,
    invalidate: invalidate,
    writeState: function (row, state) {
      // Only the legacy, non-journal adapter uses this path.
      if (row.state.league && row.state.league.poll || JSON.stringify(row.state).length > 49000 ||
          state.league && state.league.poll || JSON.stringify(state).length > 49000)
        throw new Error('Segmented saves require the transaction journal.');
      invalidate();
      sheet().getRange(row.rowIndex, 4, 1, 1).setValues([[JSON.stringify(state)]]);
    }
  };
}

function requestThrottle_(key) {
  // This cache is a best-effort traffic guard, never a storage/authentication source.
  try {
    var cache = CacheService.getScriptCache();
    var bucket = Math.floor(Date.now() / 60000);
    var cacheKey = 'traffic:' + key + ':' + bucket;
    var count = Number(cache.get(cacheKey) || 0);
    if (count >= 60) return false;
    cache.put(cacheKey, String(count + 1), 90);
  } catch (error) {
    // Cache entries may expire early or be unavailable. Authentication and data
    // integrity are enforced independently by the core and the private Sheet.
  }
  return true;
}

function storageService_() {
  var properties = PropertiesService.getScriptProperties().getProperties();
  var spreadsheetId = properties.SPREADSHEET_ID;
  var adminHash = properties.ADMIN_TOKEN_HASH;
  var sharedLock = LockService.getScriptLock();
  var repository;
  // Reuse only snapshots from the current lock acquisition. Another execution
  // may have committed while this service waited for the same script lock.
  var lock = {
    hasLock: function () { return sharedLock.hasLock(); },
    tryLock: function (timeout) {
      var acquired = sharedLock.tryLock(timeout);
      if (acquired && repository) repository.invalidate();
      return acquired;
    },
    releaseLock: function () {
      try { return sharedLock.releaseLock(); }
      finally { if (repository) repository.invalidate(); }
    }
  };
  repository = sheetRepository_(spreadsheetId, lock);
  function configuredProperties() {
    return typeof spreadsheetId === 'string' && /^[A-Za-z0-9_-]{20,200}$/.test(spreadsheetId) &&
      typeof adminHash === 'string' && /^[0-9a-f]{64}$/.test(adminHash);
  }
  var dependencies = {
    repository: repository,
    adminTokenHash: adminHash,
    isAuthConfigured: configuredProperties,
    isConfigured: function () { return configuredProperties() && repository.isReady(); },
    hash: hashToken_,
    now: function () { return new Date().toISOString(); },
    newId: function () { return Utilities.getUuid().toLowerCase(); },
    readFeatureState: function () {
      var raw = PropertiesService.getScriptProperties().getProperties().RECRUITING_FEATURES_JSON;
      return raw ? JSON.parse(raw) : null;
    },
    writeFeatureState: function (state) {
      // Feature revisions and receipts share one property, outside all student data.
      PropertiesService.getScriptProperties().setProperty('RECRUITING_FEATURES_JSON', JSON.stringify(state));
    },
    lock: lock,
    flush: function () {
      try { SpreadsheetApp.flush(); }
      finally { repository.invalidate(); }
    },
    throttle: requestThrottle_
  };
  if (typeof instructorInfrastructure_ === 'function') {
    instructorInfrastructure_(dependencies, properties);
  }
  return SportsStorage.createService(dependencies);
}

function doGet() {
  // Read operations also use POST so credentials never appear in request URLs.
  return jsonOutput_(SportsStorage.methodGuidance());
}

function doPost(event) {
  try {
    if (!event || !event.postData || event.queryString) {
      return jsonOutput_(SportsStorage.methodGuidance());
    }
    var type = String(event.postData.type || '').split(';')[0].toLowerCase();
    if (type !== 'text/plain' && type !== 'application/json') {
      return jsonOutput_(SportsStorage.methodGuidance());
    }
    return jsonOutput_(storageService_().handleText(event.postData.contents));
  } catch (error) {
    // Google errors can contain resource IDs and account details. Do not return
    // exception text or log credential-bearing request bodies.
    return jsonOutput_({
      ok: false,
      apiVersion: 1,
      requestId: null,
      error: {
        code: 'UNAVAILABLE',
        message: 'Storage is temporarily unavailable. Please try again.',
        retryable: true
      }
    });
  }
}

function setupStorage() {
  // Run manually in the Apps Script editor after setting Script Properties.
  // The spreadsheet itself must have General access set to Restricted.
  var properties = PropertiesService.getScriptProperties().getProperties();
  if (typeof properties.SPREADSHEET_ID !== 'string' ||
      !/^[A-Za-z0-9_-]{20,200}$/.test(properties.SPREADSHEET_ID) ||
      typeof properties.ADMIN_TOKEN_HASH !== 'string' ||
      !/^[0-9a-f]{64}$/.test(properties.ADMIN_TOKEN_HASH)) {
    throw new Error('Set SPREADSHEET_ID and ADMIN_TOKEN_HASH in Script Properties first.');
  }
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) throw new Error('Storage is busy. Run setupStorage again.');
  try {
    var spreadsheet = SpreadsheetApp.openById(properties.SPREADSHEET_ID);
    var sheet = spreadsheet.getSheetByName(STORAGE_SHEET_NAME_);
    if (!sheet) sheet = spreadsheet.insertSheet(STORAGE_SHEET_NAME_);
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, STORAGE_HEADERS_.length).setValues([STORAGE_HEADERS_]);
      sheet.setFrozenRows(1);
    } else {
      var headers = sheet.getRange(1, 1, 1, STORAGE_HEADERS_.length).getValues()[0];
      if (!STORAGE_HEADERS_.every(function (header, index) { return headers[index] === header; })) {
        throw new Error('The Games tab has different headers. No existing data was changed.');
      }
    }
    SpreadsheetApp.flush();
    return { ready: true, sheetName: STORAGE_SHEET_NAME_ };
  } finally {
    lock.releaseLock();
  }
}

function backupAndMigrateOnboarding() {
  return backupAndMigrateRecruiting();
}

function backupInstructorDashboard() {
  // Owner-run, backup-only rollout step. No current game, code, or state is
  // migrated or rewritten. Copies remain inside the restricted spreadsheet.
  var properties = PropertiesService.getScriptProperties().getProperties();
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) throw new Error('Storage is busy. Try the backup again later.');
  try {
    var repository = sheetRepository_(properties.SPREADSHEET_ID, lock);
    if (!repository.isReady()) throw new Error('The Games tab is not ready.');
    var spreadsheet = repository.getBook();
    var sources = spreadsheet.getSheets().filter(function (sheet) {
      return sheet.getName() === STORAGE_SHEET_NAME_ || /^_Instructor/.test(sheet.getName());
    });
    var suffix = new Date().toISOString().replace(/[^0-9]/g, '').slice(0, 14) + '_' + Utilities.getUuid().slice(0, 8);
    sources.forEach(function (sheet, index) { sheet.copyTo(spreadsheet).setName('Dashboard_rollout_' + suffix + '_' + index); });
    SpreadsheetApp.flush();
    return { backupCopies: sources.length, records: repository.readAll().length, currentRecordsUnchanged: true };
  } finally { lock.releaseLock(); }
}

function backupAndMigrateRecruiting() {
  // Run manually in this SAME Apps Script project's editor before updating its
  // existing deployment. A copy in this restricted spreadsheet remains private.
  var properties = PropertiesService.getScriptProperties().getProperties();
  if (typeof properties.SPREADSHEET_ID !== 'string' ||
      !/^[A-Za-z0-9_-]{20,200}$/.test(properties.SPREADSHEET_ID)) {
    throw new Error('Set SPREADSHEET_ID in Script Properties first.');
  }
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) throw new Error('Storage is busy. Try the migration again later.');
  try {
    var spreadsheet = SpreadsheetApp.openById(properties.SPREADSHEET_ID);
    var sheet = spreadsheet.getSheetByName(STORAGE_SHEET_NAME_);
    var repository = sheetRepository_(properties.SPREADSHEET_ID, lock);
    if (!repository.isReady()) throw new Error('The Games tab is missing or has different headers.');
    var suffix = new Date().toISOString().replace(/[^0-9]/g, '').slice(0, 14);
    var backupName = 'Games_backup_' + suffix + '_' + Utilities.getUuid().slice(0, 8);
    // copyTo preserves every original column, value, formula and formatting,
    // including server-only data outside the known onboarding schema.
    sheet.copyTo(spreadsheet).setName(backupName);
    SpreadsheetApp.flush();
    var rows = repository.readAll();
    // Validate the complete migration before touching any current game state.
    var migrated = rows.map(function (row) { return SportsStorage.normalizeState(row.state); });
    var changed = rows.filter(function (row, index) {
      return JSON.stringify(row.state) !== JSON.stringify(migrated[index]);
    }).length;
    if (rows.length && changed) {
      if (migrated.some(function (state) { return state.league && state.league.poll || JSON.stringify(state).length > 49000; }))
        throw new Error('The legacy migration cannot rewrite segmented histories. The original data is unchanged.');
      repository.invalidate();
      sheet.getRange(2, 4, rows.length, 1).setValues(migrated.map(function (state) {
        return [JSON.stringify(state)];
      }));
      SpreadsheetApp.flush();
      var confirmed = repository.readAll();
      if (confirmed.length !== rows.length || confirmed.some(function (row, index) {
        return row.gameId !== rows[index].gameId || row.codeHash !== rows[index].codeHash ||
          row.enabled !== rows[index].enabled || JSON.stringify(row.state) !== JSON.stringify(migrated[index]);
      })) throw new Error('Migration verification failed. The original backup tab is available.');
    }
    // Return metadata only. Never log or return access hashes or game snapshots.
    return { backupSheetName: backupName, records: rows.length, migrated: changed, saveSchemaVersion: 3 };
  } finally {
    lock.releaseLock();
  }
}
