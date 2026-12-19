'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const coreSource = fs.readFileSync(path.join(root, 'backend/apps_script/Core.gs'), 'utf8');
const adapterSource = fs.readFileSync(path.join(root, 'backend/apps_script/Code.gs'), 'utf8');
const context = vm.createContext({});
vm.runInContext(coreSource, context, { filename: 'Core.gs' });
const Storage = context.SportsStorage;
const hash = value => crypto.createHash('sha256').update(value, 'utf8').digest('hex');
const clone = value => JSON.parse(JSON.stringify(value));
const STUDENT_A = 'A'.repeat(43);
const STUDENT_B = 'B'.repeat(43);
const ADMIN = 'Z'.repeat(43);
let nextRequest = 1;

function request(action, fields = {}, requestId) {
  const suffix = (nextRequest++).toString(16).padStart(12, '0');
  return { apiVersion: 1, action, requestId: requestId || `10000000-0000-4000-8000-${suffix}`, ...fields };
}

function fixture() {
  const db = {
    rows: [], writes: 0, flushes: 0, releases: 0, configured: true,
    busy: false, held: false, failRead: false, failNextFlush: false
  };
  const dependencies = {
    adminTokenHash: hash(ADMIN),
    hash,
    now: () => '2026-12-19T18:00:00.000Z',
    isConfigured: () => db.configured,
    lock: {
      tryLock() {
        if (db.busy || db.held) return false;
        db.held = true;
        return true;
      },
      releaseLock() { db.held = false; db.releases += 1; }
    },
    flush() {
      assert.equal(db.held, true, 'flush must occur before releasing the lock');
      db.flushes += 1;
      if (db.failNextFlush) {
        db.failNextFlush = false;
        throw new Error('Google detail containing spreadsheet-id and instructor-account');
      }
    },
    repository: {
      readAll() {
        assert.equal(db.held, true, 'record reads must use the script lock');
        if (db.failRead) throw new Error('secret underlying Google error');
        return clone(db.rows);
      },
      append(rows) {
        assert.equal(db.held, true);
        db.writes += 1;
        for (const row of clone(rows)) db.rows.push({ ...row, rowIndex: db.rows.length + 2 });
      },
      writeState(row, state) {
        assert.equal(db.held, true);
        db.writes += 1;
        db.rows.find(candidate => candidate.gameId === row.gameId).state = clone(state);
      }
    }
  };
  const service = Storage.createService(dependencies);
  function send(action, fields = {}, requestId) {
    return clone(service.handle(request(action, fields, requestId)));
  }
  function initialize() {
    const result = send('admin.initialize', {
      adminToken: ADMIN,
      records: [
        { gameId: 'league-001', codeHash: hash(STUDENT_A), sport: null },
        { gameId: 'league-002', codeHash: hash(STUDENT_B), sport: 'soccer' }
      ]
    });
    assert.equal(result.ok, true);
  }
  return { db, dependencies, service, send, initialize };
}

test('health is credential-free and reports configuration without disclosing it', () => {
  const f = fixture();
  assert.deepEqual(f.send('health').data, { service: 'sports-storage', storageReady: true });
  f.db.configured = false;
  assert.deepEqual(f.send('health').data, { service: 'sports-storage', storageReady: false });
  assert.equal(f.send('student.get', { accessCode: STUDENT_A }).error.code, 'NOT_CONFIGURED');
  assert.equal(f.db.writes, 0);
});

test('initialization stores only hashes and is repeatable without resetting saved games', () => {
  const f = fixture();
  f.initialize();
  assert.equal(f.db.rows.length, 2);
  assert.equal(f.db.writes, 1, 'one batch initializes all rows');
  assert.equal(f.db.rows[0].codeHash, hash(STUDENT_A));
  assert.equal(JSON.stringify(f.db.rows).includes(STUDENT_A), false);
  assert.equal(f.send('student.save', { accessCode: STUDENT_A, sport: 'basketball', expectedVersion: 0 }).ok, true);
  f.initialize();
  assert.equal(f.db.writes, 2, 'initialization retry does not write again');
  assert.equal(f.db.rows[0].state.sport, 'basketball');
  assert.equal(f.db.rows[0].state.version, 1);
});

test('student access resolves exactly one own record and does not expose storage internals', () => {
  const f = fixture();
  f.initialize();
  f.db.rows[0].state.serverOnly = 'synthetic-private-test-value';
  const result = f.send('student.get', { accessCode: STUDENT_A });
  assert.deepEqual(result.data.record, {
    gameId: 'league-001', sport: null, version: 0, updatedAt: '2026-12-19T18:00:00.000Z'
  });
  const serialized = JSON.stringify(result);
  for (const forbidden of ['league-002', 'codeHash', 'receipts', hash(STUDENT_A), 'serverOnly']) {
    assert.equal(serialized.includes(forbidden), false, `${forbidden} must not be exposed`);
  }
});

test('forged student target fields and admin actions cannot access another record', () => {
  const f = fixture();
  f.initialize();
  const writes = f.db.writes;
  const forged = f.send('student.save', {
    accessCode: STUDENT_A, gameId: 'league-002', sport: 'baseball', expectedVersion: 0
  });
  assert.equal(forged.error.code, 'VALIDATION');
  assert.equal(f.send('admin.list', { adminToken: STUDENT_A }).error.code, 'AUTH');
  assert.equal(f.send('admin.save', {
    adminToken: STUDENT_A, gameId: 'league-002', sport: 'baseball', expectedVersion: 0
  }).error.code, 'AUTH');
  assert.equal(f.db.writes, writes);
  assert.equal(f.db.rows[1].state.sport, 'soccer');
});

test('invalid, unknown and disabled access codes receive the same authentication error', () => {
  const f = fixture();
  f.initialize();
  const unknown = f.send('student.get', { accessCode: 'C'.repeat(43) });
  const malformed = f.send('student.get', { accessCode: 'short' });
  f.db.rows[0].enabled = false;
  const disabled = f.send('student.get', { accessCode: STUDENT_A });
  assert.deepEqual(unknown.error, malformed.error);
  assert.deepEqual(unknown.error, disabled.error);
  assert.equal(unknown.error.code, 'AUTH');
  assert.equal(unknown.error.retryable, false);
});

test('admin list and updates use separate permission and the same public projection', () => {
  const f = fixture();
  f.initialize();
  const list = f.send('admin.list', { adminToken: ADMIN });
  assert.equal(list.data.records.length, 2);
  assert.deepEqual(Object.keys(list.data.records[0]), ['gameId', 'sport', 'version', 'updatedAt']);
  const update = f.send('admin.save', {
    adminToken: ADMIN, gameId: 'league-001', sport: 'volleyball', expectedVersion: 0
  });
  assert.equal(update.data.record.version, 1);
  assert.equal(f.send('student.get', { accessCode: STUDENT_A }).data.record.sport, 'volleyball');
});

test('mistakenly configuring an existing student code as the admin token fails closed', () => {
  const f = fixture();
  f.initialize();
  f.dependencies.adminTokenHash = hash(STUDENT_A);
  const result = f.send('admin.list', { adminToken: STUDENT_A });
  assert.equal(result.error.code, 'NOT_CONFIGURED');
  assert.equal(result.error.retryable, false);
  assert.equal(f.db.writes, 1);
  assert.equal(JSON.stringify(result).includes('league-002'), false);
});

test('strict schema rejects invalid sports, versions, extra fields and malformed requests without writing', () => {
  const f = fixture();
  f.initialize();
  const writes = f.db.writes;
  for (const sport of [null, 'football', '=IMPORTXML("x")', {}, ['soccer']]) {
    assert.equal(f.send('student.save', { accessCode: STUDENT_A, sport, expectedVersion: 0 }).error.code, 'VALIDATION');
  }
  for (const version of [-1, 0.5, '0', null]) {
    assert.equal(f.send('student.save', { accessCode: STUDENT_A, sport: 'soccer', expectedVersion: version }).error.code, 'VALIDATION');
  }
  assert.equal(f.send('health', { adminToken: ADMIN }).error.code, 'VALIDATION');
  assert.equal(f.service.handle({ apiVersion: 2, action: 'health', requestId: crypto.randomUUID() }).error.code, 'VALIDATION');
  assert.equal(f.service.handle({ apiVersion: 1, action: 'health', requestId: 'not-a-uuid' }).requestId, null);
  assert.equal(f.send('student.delete', { accessCode: STUDENT_A }).error.code, 'VALIDATION');
  assert.equal(f.db.writes, writes);
});

test('initialization validates the complete batch and refuses conflicting IDs or hashes', () => {
  const f = fixture();
  f.initialize();
  const writes = f.db.writes;
  const invalidBatches = [
    [
      { gameId: 'league-003', codeHash: hash('new1'), sport: null },
      { gameId: 'league-003', codeHash: hash('new2'), sport: null }
    ],
    [
      { gameId: 'league-003', codeHash: hash('new1'), sport: null },
      { gameId: 'league-004', codeHash: hash('new1'), sport: null }
    ],
    [{ gameId: 'league-001', codeHash: hash('replacement'), sport: null }],
    [{ gameId: 'league-003', codeHash: hash(STUDENT_A), sport: null }],
    [{ gameId: 'league-003', codeHash: hash(ADMIN), sport: null }],
    [{ gameId: 'student-name', codeHash: hash('new1'), sport: null }],
    [{ gameId: 'league-003', codeHash: hash('new1'), sport: null, accessCode: STUDENT_A }],
    []
  ];
  for (const records of invalidBatches) {
    const result = f.send('admin.initialize', { adminToken: ADMIN, records });
    assert.equal(result.error.code, 'VALIDATION');
  }
  assert.equal(f.db.rows.length, 2);
  assert.equal(f.db.writes, writes, 'no part of an invalid batch may be written');
});

test('two saves based on the same version produce one update and one conflict', () => {
  const f = fixture();
  f.initialize();
  const first = f.send('student.save', { accessCode: STUDENT_A, sport: 'basketball', expectedVersion: 0 });
  const competing = f.send('student.save', { accessCode: STUDENT_A, sport: 'soccer', expectedVersion: 0 });
  assert.equal(first.ok, true);
  assert.equal(competing.error.code, 'CONFLICT');
  assert.equal(competing.error.retryable, false);
  assert.equal(f.db.rows[0].state.sport, 'basketball');
  assert.equal(f.db.rows[0].state.version, 1);
  assert.equal(f.db.writes, 2);
});

test('identical save retry is durable, returns current state, and cannot apply twice', () => {
  const f = fixture();
  f.initialize();
  const id = crypto.randomUUID();
  const change = { accessCode: STUDENT_A, sport: 'soccer', expectedVersion: 0 };
  assert.equal(f.send('student.save', change, id).data.replayed, false);
  assert.equal(f.send('admin.save', {
    adminToken: ADMIN, gameId: 'league-001', sport: 'baseball', expectedVersion: 1
  }).ok, true);
  const writes = f.db.writes;
  // Re-create the service to prove the receipt is persisted, not process memory.
  const anotherExecution = Storage.createService(f.dependencies);
  const replay = clone(anotherExecution.handle(request('student.save', change, id)));
  assert.equal(replay.ok, true);
  assert.equal(replay.data.replayed, true);
  assert.equal(replay.data.record.sport, 'baseball');
  assert.equal(replay.data.record.version, 2);
  assert.equal(f.db.writes, writes);
});

test('reusing a save ID with changed content is rejected without another write', () => {
  const f = fixture();
  f.initialize();
  const id = crypto.randomUUID();
  const change = { accessCode: STUDENT_A, sport: 'soccer', expectedVersion: 0 };
  assert.equal(f.send('student.save', change, id).ok, true);
  const result = f.send('student.save', { ...change, sport: 'softball' }, id);
  assert.equal(result.error.code, 'VALIDATION');
  assert.equal(f.db.writes, 2);
  assert.equal(f.db.rows[0].state.sport, 'soccer');
});

test('a lost confirmation can be retried safely after the state already committed', () => {
  const f = fixture();
  f.initialize();
  const id = crypto.randomUUID();
  const change = { accessCode: STUDENT_A, sport: 'softball', expectedVersion: 0 };
  f.db.failNextFlush = true;
  const uncertain = f.send('student.save', change, id);
  assert.equal(uncertain.error.code, 'UNAVAILABLE');
  assert.equal(uncertain.error.retryable, true);
  assert.equal(f.db.held, false, 'locks must be released even when flush fails');
  const retry = f.send('student.save', change, id);
  assert.equal(retry.ok, true);
  assert.equal(retry.data.replayed, true);
  assert.equal(retry.data.record.version, 1);
  assert.equal(f.db.writes, 2, 'the state and receipt were written together only once');
});

test('an old retry outside the receipt window becomes a safe version conflict', () => {
  const f = fixture();
  f.initialize();
  const id = crypto.randomUUID();
  const original = { accessCode: STUDENT_A, sport: 'soccer', expectedVersion: 0 };
  assert.equal(f.send('student.save', original, id).ok, true);
  for (let version = 1; version <= 16; version += 1) {
    assert.equal(f.send('student.save', {
      accessCode: STUDENT_A, sport: version % 2 ? 'baseball' : 'soccer', expectedVersion: version
    }).ok, true);
  }
  assert.equal(f.db.rows[0].state.receipts.length, 16);
  const writes = f.db.writes;
  assert.equal(f.send('student.save', original, id).error.code, 'CONFLICT');
  assert.equal(f.db.writes, writes);
});

test('busy storage writes nothing; server exceptions are sanitized and release locks', () => {
  const f = fixture();
  f.initialize();
  f.db.busy = true;
  const busy = f.send('student.save', { accessCode: STUDENT_A, sport: 'soccer', expectedVersion: 0 });
  assert.equal(busy.error.code, 'BUSY');
  assert.equal(busy.error.retryable, true);
  assert.equal(f.db.writes, 1);
  f.db.busy = false;
  f.db.failRead = true;
  const failure = f.send('student.get', { accessCode: STUDENT_A });
  assert.equal(failure.error.code, 'UNAVAILABLE');
  assert.equal(JSON.stringify(failure).includes('secret underlying Google error'), false);
  assert.equal(f.db.held, false);
});

test('best-effort throttling runs only after valid authentication and cannot change data', () => {
  const f = fixture();
  f.initialize();
  let calls = 0;
  f.dependencies.throttle = () => { calls += 1; return false; };
  assert.equal(f.send('student.get', { accessCode: 'D'.repeat(43) }).error.code, 'AUTH');
  assert.equal(calls, 0);
  assert.equal(f.send('student.get', { accessCode: STUDENT_A }).error.code, 'BUSY');
  assert.equal(calls, 1);
  assert.equal(f.db.writes, 1);
});

test('body parser enforces actual UTF-8 byte size and handles malformed JSON safely', () => {
  const f = fixture();
  for (const text of ['', '{', 'null', '[]', 'x'.repeat(16385), JSON.stringify({ text: '⚽'.repeat(6000) })]) {
    const result = clone(f.service.handleText(text));
    assert.equal(result.ok, false);
    assert.equal(result.error.code, 'VALIDATION');
  }
  const health = request('health');
  assert.equal(f.service.handleText(JSON.stringify(health)).ok, true);
  assert.equal(f.db.writes, 0);
});

test('adapter hashes match Python-compatible SHA-256 encoding including signed digest bytes', () => {
  const gas = vm.createContext({
    Utilities: {
      DigestAlgorithm: { SHA_256: 'SHA_256' },
      Charset: { UTF_8: 'UTF_8' },
      computeDigest(algorithm, value, charset) {
        assert.equal(algorithm, 'SHA_256');
        assert.equal(charset, 'UTF_8');
        return Array.from(crypto.createHash('sha256').update(value, 'utf8').digest(), byte => byte > 127 ? byte - 256 : byte);
      }
    }
  });
  vm.runInContext(coreSource, gas);
  vm.runInContext(adapterSource, gas);
  assert.equal(gas.hashToken_(STUDENT_A), hash(STUDENT_A));
  assert.equal(gas.hashToken_('UTF-8 example ⚽'), hash('UTF-8 example ⚽'));
});

test('adapter GET and query-bearing POST never execute credential-bearing operations', () => {
  let serviceTouches = 0;
  const gas = vm.createContext({
    PropertiesService: { getScriptProperties() { serviceTouches += 1; throw new Error('must not run'); } },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput(text) { return { text, setMimeType(type) { this.type = type; return this; } }; }
    }
  });
  vm.runInContext(coreSource, gas);
  vm.runInContext(adapterSource, gas);
  const get = JSON.parse(gas.doGet().text);
  const post = JSON.parse(gas.doPost({
    queryString: `accessCode=${STUDENT_A}`,
    postData: { type: 'text/plain', contents: JSON.stringify(request('health')) }
  }).text);
  assert.equal(get.error.code, 'VALIDATION');
  assert.equal(post.error.code, 'VALIDATION');
  assert.equal(serviceTouches, 0);
  assert.equal(JSON.stringify(post).includes(STUDENT_A), false);
});

function gasFixture() {
  const events = [];
  const cells = [];
  let locked = false;
  let writeFailure = false;
  let openFailure = false;
  let sheetExists = false;
  const sheet = {
    getLastRow: () => cells.length,
    setFrozenRows(count) { events.push(['freeze', count]); },
    getRange(row, column, rows, columns) {
      return {
        getValues() {
          return Array.from({ length: rows }, (_, r) =>
            Array.from({ length: columns }, (_, c) => cells[row - 1 + r]?.[column - 1 + c] ?? ''));
        },
        setValues(values) {
          assert.equal(locked, true, 'Sheet mutations must hold the script lock');
          events.push(['write', row, column, rows, columns]);
          if (writeFailure) throw new Error('Secret Google account, resource-id and permission details');
          for (let r = 0; r < rows; r += 1) {
            cells[row - 1 + r] ||= [];
            for (let c = 0; c < columns; c += 1) cells[row - 1 + r][column - 1 + c] = values[r][c];
          }
        }
      };
    }
  };
  const spreadsheet = {
    getSheetByName(name) {
      assert.equal(name, 'Games');
      return sheetExists ? sheet : null;
    },
    insertSheet(name) {
      assert.equal(name, 'Games');
      assert.equal(locked, true);
      sheetExists = true;
      return sheet;
    }
  };
  const gas = vm.createContext({
    PropertiesService: {
      getScriptProperties: () => ({
        getProperties: () => ({ SPREADSHEET_ID: 'sheet_' + 's'.repeat(30), ADMIN_TOKEN_HASH: hash(ADMIN) })
      })
    },
    SpreadsheetApp: {
      openById(id) {
        assert.equal(id, 'sheet_' + 's'.repeat(30));
        if (openFailure) throw new Error('Private spreadsheet-id or owner email address');
        return spreadsheet;
      },
      flush() { assert.equal(locked, true); events.push(['flush']); }
    },
    LockService: {
      getScriptLock: () => ({
        tryLock() {
          if (locked) return false;
          locked = true;
          events.push(['lock']);
          return true;
        },
        releaseLock() { events.push(['release']); locked = false; }
      })
    },
    CacheService: { getScriptCache: () => ({ get: () => null, put() {} }) },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'SHA_256' },
      Charset: { UTF_8: 'UTF_8' },
      computeDigest: (_, value) => Array.from(crypto.createHash('sha256').update(value, 'utf8').digest())
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput(text) { return { text, setMimeType(type) { this.type = type; return this; } }; }
    }
  });
  vm.runInContext(coreSource, gas);
  vm.runInContext(adapterSource, gas);
  function post(action, fields = {}, requestId) {
    const output = gas.doPost({
      queryString: null,
      postData: { type: 'text/plain; charset=UTF-8', contents: JSON.stringify(request(action, fields, requestId)) }
    });
    assert.equal(output.type, 'application/json');
    return JSON.parse(output.text);
  }
  return {
    gas, cells, events, post,
    failWrites: () => { writeFailure = true; },
    failOpen: () => { openFailure = true; },
    isLocked: () => locked
  };
}

test('Apps Script adapter sets up Games and updates only state_json with flush before release', () => {
  const f = gasFixture();
  assert.deepEqual(clone(f.gas.setupStorage()), { ready: true, sheetName: 'Games' });
  assert.deepEqual(clone(f.cells[0]), ['game_id', 'access_code_hash', 'enabled', 'state_json']);
  const initial = f.post('admin.initialize', {
    adminToken: ADMIN,
    records: [{ gameId: 'league-001', codeHash: hash(STUDENT_A), sport: null }]
  });
  assert.deepEqual(initial.data, { created: 1, existing: 0 });
  assert.deepEqual(f.events.at(-2), ['flush']);
  assert.deepEqual(f.events.at(-1), ['release']);
  const identityCells = clone(f.cells[1].slice(0, 3));
  f.events.length = 0;
  const saved = f.post('student.save', { accessCode: STUDENT_A, sport: 'basketball', expectedVersion: 0 });
  assert.equal(saved.ok, true);
  assert.deepEqual(f.events, [['lock'], ['write', 2, 4, 1, 1], ['flush'], ['release']]);
  assert.deepEqual(clone(f.cells[1].slice(0, 3)), identityCells);
  const persisted = JSON.parse(f.cells[1][3]);
  assert.equal(persisted.sport, 'basketball');
  assert.equal(persisted.version, 1);
  assert.equal(persisted.receipts.length, 1);
  assert.equal(f.post('student.get', { accessCode: STUDENT_A }).data.record.sport, 'basketball');
  assert.equal(JSON.stringify(saved).includes(hash(STUDENT_A)), false);
});

test('Apps Script adapter refuses missing bodies and non-JSON media types without reading properties', () => {
  let touches = 0;
  const gas = vm.createContext({
    PropertiesService: { getScriptProperties() { touches += 1; throw new Error('must not run'); } },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput(text) { return { text, setMimeType() { return this; } }; }
    }
  });
  vm.runInContext(coreSource, gas);
  vm.runInContext(adapterSource, gas);
  for (const event of [undefined, {}, { postData: null }, { postData: { type: 'application/x-www-form-urlencoded', contents: 'accessCode=secret' } }]) {
    assert.equal(JSON.parse(gas.doPost(event).text).error.code, 'VALIDATION');
  }
  assert.equal(touches, 0);
});

test('Apps Script adapter sanitizes raw Sheet errors and releases the lock on failed saves', () => {
  const f = gasFixture();
  f.gas.setupStorage();
  assert.equal(f.post('admin.initialize', {
    adminToken: ADMIN,
    records: [{ gameId: 'league-001', codeHash: hash(STUDENT_A), sport: null }]
  }).ok, true);
  f.failWrites();
  const failedSave = f.post('student.save', { accessCode: STUDENT_A, sport: 'soccer', expectedVersion: 0 });
  assert.equal(failedSave.error.code, 'UNAVAILABLE');
  assert.equal(failedSave.error.retryable, true);
  assert.equal(JSON.stringify(failedSave).includes('Secret Google'), false);
  assert.equal(f.isLocked(), false);
  f.failOpen();
  const failedOpen = f.post('health');
  assert.equal(failedOpen.error.code, 'UNAVAILABLE');
  assert.equal(JSON.stringify(failedOpen).includes('owner email'), false);
});
