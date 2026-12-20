/* Google Apps Script adapter. Configuration belongs in Script Properties only. */
var STORAGE_HEADERS_ = ['game_id', 'access_code_hash', 'enabled', 'state_json'];
var STORAGE_SHEET_NAME_ = 'Games';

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
  var spreadsheet, gameSheet, memoReady, memoLastRow, memoRows;
  function invalidate() { memoReady = undefined; memoLastRow = undefined; memoRows = undefined; }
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
    isReady: function () { return hasHeaders(sheet()); },
    readAll: function () {
      var target = sheet();
      if (!hasHeaders(target)) throw new Error('Storage headers are missing or invalid.');
      if (memoRows !== undefined) return JSON.parse(JSON.stringify(memoRows));
      var count = lastRow(target) - 1;
      if (count < 1) return [];
      if (count > 999) throw new Error('Storage exceeds the account capacity.');
      memoRows = target.getRange(2, 1, count, STORAGE_HEADERS_.length).getValues()
        .map(function (cells, index) {
          return {
            rowIndex: index + 2,
            gameId: cells[0],
            codeHash: cells[1],
            enabled: cells[2],
            state: JSON.parse(cells[3])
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
    getBook: book,
    invalidate: invalidate,
    writeState: function (row, state) {
      // State, version, timestamp and idempotency receipts change in one cell write.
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
