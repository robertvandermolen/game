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

function sheetRepository_(spreadsheetId) {
  var spreadsheet;
  function book() {
    if (!spreadsheet) spreadsheet = SpreadsheetApp.openById(spreadsheetId);
    return spreadsheet;
  }
  function sheet() {
    return book().getSheetByName(STORAGE_SHEET_NAME_);
  }
  function hasHeaders(target) {
    if (!target || target.getLastRow() === 0) return false;
    var headers = target.getRange(1, 1, 1, STORAGE_HEADERS_.length).getValues()[0];
    return STORAGE_HEADERS_.every(function (name, index) { return headers[index] === name; });
  }
  return {
    isReady: function () { return hasHeaders(sheet()); },
    readAll: function () {
      var target = sheet();
      if (!hasHeaders(target)) throw new Error('Storage headers are missing or invalid.');
      var count = target.getLastRow() - 1;
      if (count < 1) return [];
      if (count > 50) throw new Error('Storage exceeds the proof-of-concept row limit.');
      return target.getRange(2, 1, count, STORAGE_HEADERS_.length).getValues()
        .map(function (cells, index) {
          return {
            rowIndex: index + 2,
            gameId: cells[0],
            codeHash: cells[1],
            enabled: cells[2],
            state: JSON.parse(cells[3])
          };
        });
    },
    append: function (rows) {
      var target = sheet();
      var values = rows.map(function (row) {
        return [row.gameId, row.codeHash, row.enabled, JSON.stringify(row.state)];
      });
      target.getRange(target.getLastRow() + 1, 1, values.length, STORAGE_HEADERS_.length).setValues(values);
    },
    writeState: function (row, state) {
      // State, version, timestamp and idempotency receipts change in one cell write.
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
  var repository = sheetRepository_(spreadsheetId);
  return SportsStorage.createService({
    repository: repository,
    adminTokenHash: adminHash,
    isConfigured: function () {
      return typeof spreadsheetId === 'string' && /^[A-Za-z0-9_-]{20,200}$/.test(spreadsheetId) &&
        typeof adminHash === 'string' && /^[0-9a-f]{64}$/.test(adminHash) && repository.isReady();
    },
    hash: hashToken_,
    now: function () { return new Date().toISOString(); },
    lock: LockService.getScriptLock(),
    flush: function () { SpreadsheetApp.flush(); },
    throttle: requestThrottle_
  });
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
