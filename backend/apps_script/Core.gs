/* Pure request validation and storage rules. No Google services are used here. */
var SportsStorage = (function () {
  'use strict';

  var API_VERSION = 1;
  var MAX_BODY_BYTES = 16 * 1024;
  var MAX_GAMES = 50;
  var MAX_RECEIPTS = 16;
  var SPORTS = ['basketball', 'soccer', 'baseball', 'softball', 'volleyball'];
  var TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
  var HASH_PATTERN = /^[0-9a-f]{64}$/;
  var GAME_PATTERN = /^league-[0-9]{3}$/;
  var UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  var SAFE_ERROR_TAG = {};

  function fail(code, message, retryable) {
    var error = new Error(message);
    error.storageErrorTag = SAFE_ERROR_TAG;
    error.storageCode = code;
    error.storageRetryable = retryable === true;
    throw error;
  }

  function plainObject(value) {
    return value !== null && Object.prototype.toString.call(value) === '[object Object]';
  }

  function requireFields(value, allowed) {
    if (!plainObject(value) || Object.keys(value).some(function (key) {
      return allowed.indexOf(key) === -1;
    })) {
      fail('VALIDATION', 'The request contains unsupported fields.', false);
    }
    allowed.forEach(function (field) {
      if (!Object.prototype.hasOwnProperty.call(value, field)) {
        fail('VALIDATION', 'The request is missing a required field.', false);
      }
    });
  }

  function validSport(value, allowNull) {
    return (allowNull && value === null) || SPORTS.indexOf(value) !== -1;
  }

  function validVersion(value) {
    return Number.isSafeInteger(value) && value >= 0;
  }

  function constantEqual(left, right) {
    if (typeof left !== 'string' || typeof right !== 'string') return false;
    var difference = left.length ^ right.length;
    var length = Math.max(left.length, right.length);
    for (var i = 0; i < length; i += 1) {
      difference |= (left.charCodeAt(i) || 0) ^ (right.charCodeAt(i) || 0);
    }
    return difference === 0;
  }

  function utf8Length(text) {
    var bytes = 0;
    for (var i = 0; i < text.length; i += 1) {
      var value = text.charCodeAt(i);
      if (value < 0x80) bytes += 1;
      else if (value < 0x800) bytes += 2;
      else if (value >= 0xd800 && value <= 0xdbff) {
        var next = text.charCodeAt(i + 1);
        if (!(next >= 0xdc00 && next <= 0xdfff)) {
          fail('VALIDATION', 'The request contains invalid text.', false);
        }
        i += 1;
        bytes += 4;
      } else if (value >= 0xdc00 && value <= 0xdfff) {
        fail('VALIDATION', 'The request contains invalid text.', false);
      } else bytes += 3;
    }
    return bytes;
  }

  function safeRequestId(request) {
    return plainObject(request) && typeof request.requestId === 'string' &&
      UUID_PATTERN.test(request.requestId) ? request.requestId : null;
  }

  function errorResponse(error, requestId) {
    var known = error && error.storageErrorTag === SAFE_ERROR_TAG;
    return {
      ok: false,
      apiVersion: API_VERSION,
      requestId: requestId,
      error: {
        code: known ? error.storageCode : 'UNAVAILABLE',
        message: known ? error.message : 'Storage is temporarily unavailable. Please try again.',
        retryable: known ? error.storageRetryable : true
      }
    };
  }

  function publicRecord(row) {
    var state = row.state;
    if (!GAME_PATTERN.test(row.gameId) || !plainObject(state) ||
        !validVersion(state.version) || !validSport(state.sport, true) ||
        typeof state.updatedAt !== 'string' ||
        !Array.isArray(state.receipts) || state.receipts.length > MAX_RECEIPTS) {
      throw new Error('Stored record does not match the storage schema.');
    }
    return {
      gameId: row.gameId,
      sport: state.sport,
      version: state.version,
      updatedAt: state.updatedAt
    };
  }

  function createService(dependencies) {
    var repository = dependencies.repository;

    function requireConfigured() {
      if (!dependencies.isConfigured()) {
        fail('NOT_CONFIGURED', 'Storage is not configured. Contact your instructor.', false);
      }
    }

    function locked(operation) {
      if (!dependencies.lock.tryLock(3000)) {
        fail('BUSY', 'Storage is busy. Please wait briefly and retry.', true);
      }
      try {
        var result = operation();
        // Commit state and its mutation receipt before releasing exclusive access.
        dependencies.flush();
        return result;
      } finally {
        dependencies.lock.releaseLock();
      }
    }

    function throttle(key) {
      if (dependencies.throttle && dependencies.throttle(key) === false) {
        fail('BUSY', 'Too many requests. Please wait briefly and retry.', true);
      }
    }

    function adminAuthentication(token) {
      if (typeof token !== 'string' || !TOKEN_PATTERN.test(token)) {
        fail('AUTH', 'Access could not be verified.', false);
      }
      if (typeof dependencies.adminTokenHash !== 'string' ||
          !HASH_PATTERN.test(dependencies.adminTokenHash)) {
        fail('NOT_CONFIGURED', 'Storage is not configured. Contact your instructor.', false);
      }
      if (!constantEqual(dependencies.hash(token), dependencies.adminTokenHash)) {
        fail('AUTH', 'Access could not be verified.', false);
      }
    }

    function studentRow(rows, token) {
      if (typeof token !== 'string' || !TOKEN_PATTERN.test(token)) {
        fail('AUTH', 'Access could not be verified.', false);
      }
      var hash = dependencies.hash(token);
      var matches = rows.filter(function (row) {
        return constantEqual(row.codeHash, hash);
      });
      if (matches.length > 1) throw new Error('Access-code hash is not unique.');
      if (matches.length !== 1 || matches[0].enabled !== true) {
        fail('AUTH', 'Access could not be verified.', false);
      }
      throttle('student:' + hash);
      return matches[0];
    }

    function timestamp() {
      return new Date(dependencies.now()).toISOString();
    }

    function save(row, request) {
      var current = publicRecord(row);
      var fingerprint = dependencies.hash(JSON.stringify({
        action: request.action,
        gameId: row.gameId,
        sport: request.sport,
        expectedVersion: request.expectedVersion
      }));
      var receipt = row.state.receipts.filter(function (item) {
        return item.requestId === request.requestId;
      })[0];
      if (receipt) {
        if (!constantEqual(receipt.fingerprint, fingerprint)) {
          fail('VALIDATION', 'A save request ID cannot be reused for a different change.', false);
        }
        return { record: current, replayed: true };
      }
      if (request.expectedVersion !== current.version) {
        fail('CONFLICT', 'This game changed elsewhere. Reload it before saving again.', false);
      }
      if (current.version === Number.MAX_SAFE_INTEGER) {
        fail('UNAVAILABLE', 'This game cannot be updated. Contact your instructor.', false);
      }
      // Preserve server-side fields, but expose only publicRecord() to clients.
      var next = Object.assign({}, row.state, {
        version: current.version + 1,
        sport: request.sport,
        updatedAt: timestamp(),
        receipts: row.state.receipts.concat([{
          requestId: request.requestId,
          fingerprint: fingerprint,
          version: current.version + 1
        }]).slice(-MAX_RECEIPTS)
      });
      var response = { record: publicRecord({ gameId: row.gameId, state: next }), replayed: false };
      repository.writeState(row, next);
      return response;
    }

    function initialize(rows, incoming) {
      if (!Array.isArray(incoming) || incoming.length < 1 || incoming.length > MAX_GAMES) {
        fail('VALIDATION', 'Initialize between 1 and 50 fictional games at a time.', false);
      }
      var ids = Object.create(null);
      var hashes = Object.create(null);
      incoming.forEach(function (record) {
        requireFields(record, ['gameId', 'codeHash', 'sport']);
        if (typeof record.gameId !== 'string' || !GAME_PATTERN.test(record.gameId) ||
            typeof record.codeHash !== 'string' || !HASH_PATTERN.test(record.codeHash) ||
            constantEqual(record.codeHash, dependencies.adminTokenHash) ||
            !validSport(record.sport, true) || ids[record.gameId] || hashes[record.codeHash]) {
          fail('VALIDATION', 'Initial game records are invalid or duplicated.', false);
        }
        ids[record.gameId] = true;
        hashes[record.codeHash] = true;
      });
      var additions = [];
      var existing = 0;
      var now = timestamp();
      incoming.forEach(function (record) {
        var byId = rows.filter(function (row) { return row.gameId === record.gameId; });
        var byHash = rows.filter(function (row) { return row.codeHash === record.codeHash; });
        if (byId.length > 1 || byHash.length > 1) throw new Error('Stored games are not unique.');
        if (byId.length === 1) {
          if (byId[0].codeHash !== record.codeHash) {
            fail('VALIDATION', 'Initialization conflicts with an existing game.', false);
          }
          existing += 1;
        } else if (byHash.length > 0) {
          fail('VALIDATION', 'Initialization conflicts with an existing game.', false);
        } else {
          additions.push({
            gameId: record.gameId,
            codeHash: record.codeHash,
            enabled: true,
            state: { sport: record.sport, version: 0, updatedAt: now, receipts: [] }
          });
        }
      });
      if (rows.length + additions.length > MAX_GAMES) {
        fail('VALIDATION', 'This storage proof of concept supports at most 50 games.', false);
      }
      // All input is validated before this one batch write; retries do not reset games.
      if (additions.length) repository.append(additions);
      return { created: additions.length, existing: existing };
    }

    function dispatch(request) {
      if (!plainObject(request) || request.apiVersion !== API_VERSION ||
          typeof request.action !== 'string' || safeRequestId(request) === null) {
        fail('VALIDATION', 'Use API version 1, a supported action, and a UUID request ID.', false);
      }
      var fields = {
        health: [],
        'student.get': ['accessCode'],
        'student.save': ['accessCode', 'sport', 'expectedVersion'],
        'admin.initialize': ['adminToken', 'records'],
        'admin.list': ['adminToken'],
        'admin.save': ['adminToken', 'gameId', 'sport', 'expectedVersion']
      };
      if (!Object.prototype.hasOwnProperty.call(fields, request.action)) {
        fail('VALIDATION', 'The requested action is not supported.', false);
      }
      requireFields(request, ['apiVersion', 'action', 'requestId'].concat(fields[request.action]));
      if (request.action === 'health') {
        return { service: 'sports-storage', storageReady: !!dependencies.isConfigured() };
      }
      if (request.action === 'student.save' || request.action === 'admin.save') {
        if (!validSport(request.sport, false) || !validVersion(request.expectedVersion)) {
          fail('VALIDATION', 'Choose a supported sport and supply the current record version.', false);
        }
      }
      if (request.action.indexOf('admin.') === 0) adminAuthentication(request.adminToken);
      requireConfigured();
      return locked(function () {
        var rows = repository.readAll();
        if (rows.length > MAX_GAMES) throw new Error('Stored games exceed the schema limit.');
        if (rows.some(function (row) { return constantEqual(row.codeHash, dependencies.adminTokenHash); })) {
          fail('NOT_CONFIGURED', 'Instructor and student credentials must be different. Contact your instructor.', false);
        }
        if (request.action.indexOf('student.') === 0) {
          var ownRow = studentRow(rows, request.accessCode);
          return request.action === 'student.get' ? { record: publicRecord(ownRow) } : save(ownRow, request);
        }
        throttle('admin:' + dependencies.adminTokenHash);
        if (request.action === 'admin.list') {
          return { records: rows.map(publicRecord) };
        }
        if (request.action === 'admin.initialize') return initialize(rows, request.records);
        if (typeof request.gameId !== 'string' || !GAME_PATTERN.test(request.gameId)) {
          fail('VALIDATION', 'Choose a valid fictional game ID.', false);
        }
        var selected = rows.filter(function (row) { return row.gameId === request.gameId; });
        if (selected.length !== 1) {
          fail('VALIDATION', 'The fictional game was not found.', false);
        }
        return save(selected[0], request);
      });
    }

    function handle(request) {
      var requestId = safeRequestId(request);
      try {
        return { ok: true, apiVersion: API_VERSION, requestId: requestId, data: dispatch(request) };
      } catch (error) {
        return errorResponse(error, requestId);
      }
    }

    function handleText(text) {
      try {
        if (typeof text !== 'string' || text.length > MAX_BODY_BYTES || utf8Length(text) > MAX_BODY_BYTES) {
          fail('VALIDATION', 'The request body must be at most 16 KiB.', false);
        }
        var parsed;
        try { parsed = JSON.parse(text); }
        catch (error) { fail('VALIDATION', 'The request body must be valid JSON.', false); }
        return handle(parsed);
      } catch (error) {
        return errorResponse(error, null);
      }
    }

    return { handle: handle, handleText: handleText };
  }

  return {
    createService: createService,
    sports: SPORTS.slice(),
    maxBodyBytes: MAX_BODY_BYTES,
    methodGuidance: function () {
      return {
        ok: false,
        apiVersion: API_VERSION,
        requestId: null,
        error: {
          code: 'VALIDATION',
          message: 'Use POST with a JSON request body. Never place access codes or tokens in URLs.',
          retryable: false
        }
      };
    }
  };
}());

if (typeof module !== 'undefined' && module.exports) module.exports = SportsStorage;
