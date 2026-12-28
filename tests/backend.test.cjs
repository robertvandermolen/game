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
const week2Source = fs.readFileSync(path.join(root, 'backend/apps_script/Week2.gs'), 'utf8');
const leagueSource = fs.readFileSync(path.join(root, 'backend/apps_script/League.gs'), 'utf8');
vm.runInContext(week2Source, context, { filename: 'Week2.gs' });
vm.runInContext(leagueSource, context, { filename: 'League.gs' });
vm.runInContext(coreSource, context, { filename: 'Core.gs' });
const Storage = context.SportsStorage;
const hash = value => crypto.createHash('sha256').update(value, 'utf8').digest('hex');
const clone = value => JSON.parse(JSON.stringify(value));
const STUDENT_A = 'A'.repeat(43);
const STUDENT_B = 'B'.repeat(43);
const ADMIN = 'Z'.repeat(43);
const DEFAULT_DRAFT = { homeCity: '', nickname: '', primaryColor: '#0D2C6C', secondaryColor: '#61AEE1', logoId: 'mustangs' };
let nextRequest = 1;

test('student authentication accepts exact chosen codes and preserves legacy code formats without relaxing instructor keys', () => {
  for (const code of ['1', ' ', ' Space !?É ', 'Fixture-2027', 'F'.repeat(80), '-'.repeat(43), '1'.repeat(43), '_'.repeat(43), 'Line\nbreak']) {
    const f = fixture(); f.initialize(); f.db.rows[0].codeHash = hash(code);
    const read = f.send('student.get', { accessCode: code });
    assert.equal(read.ok, true); assert.equal(read.data.record.gameId, 'league-001');
    assert.equal(f.send('student.get', { accessCode: code + 'different' }).error.code, 'AUTH');
    assert.equal(f.send('admin.list', { adminToken: code }).error.code, 'AUTH');
  }
});

function request(action, fields = {}, requestId) {
  const suffix = (nextRequest++).toString(16).padStart(12, '0');
  return { apiVersion: 1, action, requestId: requestId || `10000000-0000-4000-8000-${suffix}`, ...fields };
}

function fixture() {
  const db = {
    rows: [], writes: 0, flushes: 0, releases: 0, configured: true,
    busy: false, held: false, failRead: false, failNextFlush: false, featureState: null, featureWrites: 0
  };
  const dependencies = {
    adminTokenHash: hash(ADMIN),
    hash,
    readFeatureState: () => clone(db.featureState),
    writeFeatureState: state => { assert.equal(db.held, true); db.featureState = clone(state); db.featureWrites += 1; },
    now: () => '2026-12-19T18:00:00.000Z',
    newId: () => crypto.randomUUID(),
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
    gameId: 'league-001', sport: null, version: 0, updatedAt: '2026-12-19T18:00:00.000Z',
    saveSchemaVersion: 3, stage: 'sport-selection', teamDraft: DEFAULT_DRAFT, organization: null, league: null,
    features: { traditionalScouting: true, teamStats: false, advancedAnalytics: false, gameLog: false, recruiting: true, recruitingHistory: true, statisticalRates: false, playerComparisons: false, startingLineup: false, currentSeason: false, performanceAnalysis: false, playingTime: false, boardReports: false, coachesPoll: false, gameDay: false, coach: false, boardFollowUp: false, practiceFacility: false, gamePlan: false, ticketOffice: false, boardThird: false, trainingRoom: false, playoffs: false },
    weeks: Object.fromEntries(Array.from({ length: 16 }, (_, i) => ['week' + (i + 1), i === 0])),
    progression: { unlockedWeeks: Object.fromEntries(Array.from({ length: 16 }, (_, i) => ['week' + (i + 1), i === 0])),
      availableWeeks: Object.fromEntries(Array.from({ length: 16 }, (_, i) => ['week' + (i + 1), i === 0])),
      completedWeeks: Object.fromEntries(Array.from({ length: 16 }, (_, i) => ['week' + (i + 1), false])), currentWeek: 'week1', behind: false }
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

test('admin list and updates use separate permission and compact public identity projection', () => {
  const f = fixture();
  f.initialize();
  const list = f.send('admin.list', { adminToken: ADMIN });
  assert.equal(list.data.records.length, 2);
  assert.deepEqual(Object.keys(list.data.records[0]), ['gameId', 'sport', 'version', 'updatedAt', 'saveSchemaVersion', 'stage', 'teamDraft', 'organization', 'features', 'weeks', 'progression']);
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
  for (const sport of [null, 'hockey', '=IMPORTXML("x")', {}, ['soccer']]) {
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
  vm.runInContext(week2Source, gas);
  vm.runInContext(leagueSource, gas);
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
  vm.runInContext(week2Source, gas);
  vm.runInContext(leagueSource, gas);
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
  const backups = [];
  let locked = false;
  let writeFailure = false;
  let openFailure = false;
  let sheetExists = false;
  const sheet = {
    getLastRow: () => cells.length,
    copyTo(target) {
      assert.equal(target, spreadsheet);
      assert.equal(locked, true);
      const backup = { cells: clone(cells), name: null };
      backups.push(backup);
      events.push(['backup']);
      return { setName(name) { backup.name = name; return this; } };
    },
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
  const scriptProperties = { SPREADSHEET_ID: 'sheet_' + 's'.repeat(30), ADMIN_TOKEN_HASH: hash(ADMIN) };
  const gas = vm.createContext({
    PropertiesService: {
      getScriptProperties: () => ({
        getProperties: () => clone(scriptProperties),
        setProperty(key, value) { assert.equal(locked, true); scriptProperties[key] = value; events.push(['property', key]); }
      })
    },
    SpreadsheetApp: {
      openById(id) {
        assert.equal(locked, true, 'Even initial SpreadsheetApp access must follow script-lock acquisition');
        assert.equal(id, 'sheet_' + 's'.repeat(30));
        if (openFailure) throw new Error('Private spreadsheet-id or owner email address');
        return spreadsheet;
      },
      flush() { assert.equal(locked, true); events.push(['flush']); }
    },
    LockService: {
      getScriptLock: () => ({
        hasLock: () => locked,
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
      getUuid: () => crypto.randomUUID(),
      computeDigest: (_, value) => Array.from(crypto.createHash('sha256').update(value, 'utf8').digest())
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput(text) { return { text, setMimeType(type) { this.type = type; return this; } }; }
    }
  });
  vm.runInContext(week2Source, gas);
  vm.runInContext(leagueSource, gas);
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
    gas, cells, backups, events, post, scriptProperties,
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
  vm.runInContext(week2Source, gas);
  vm.runInContext(leagueSource, gas);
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

function teamFields(overrides = {}) {
  return {
    homeCity: 'Terre Haute', nickname: 'Mustangs', primaryColor: '#0D2C6C',
    secondaryColor: '#61AEE1', logoId: 'mustangs', ...overrides
  };
}

test('legacy sports and explicit variants can be saved and finalized with each sport retained', () => {
  assert.deepEqual(clone(Storage.sports).sort(), [
    'baseball', 'basketball', 'football', 'mens-basketball', 'mens-soccer', 'mens-volleyball',
    'soccer', 'softball', 'volleyball', 'womens-basketball', 'womens-soccer', 'womens-volleyball'
  ]);
  for (const sport of Storage.sports) {
    const f = fixture();
    f.initialize();
    const chosen = f.send('student.save', { accessCode: STUDENT_A, sport, expectedVersion: 0 });
    assert.equal(chosen.data.record.stage, 'team-creation');
    const created = f.send('student.createTeam', { accessCode: STUDENT_A, sport, expectedVersion: 1, branding: teamFields() });
    assert.equal(created.ok, true, sport);
    assert.equal(created.data.record.stage, 'team-home');
    assert.equal(created.data.record.organization.sport, sport);
    assert.equal(created.data.record.organization.creationStatus, 'created');
    assert.match(created.data.record.organization.organizationId, /^[0-9a-f-]{36}$/);
  }
});

test('drafts persist normalized Unicode names and colors but permit empty names until creation', () => {
  const f = fixture();
  f.initialize();
  const drafted = f.send('student.draft', {
    accessCode: STUDENT_A, sport: 'football', expectedVersion: 0,
    branding: teamFields({ homeCity: '  Ｓａｉｎｔ   Mary’s  ', nickname: ' Café & Co. ', primaryColor: '#aabbcc' })
  });
  assert.equal(drafted.ok, true);
  assert.equal(drafted.data.record.teamDraft.homeCity, 'Saint Mary’s');
  assert.equal(drafted.data.record.teamDraft.nickname, 'Café & Co.');
  assert.equal(drafted.data.record.teamDraft.primaryColor, '#AABBCC');
  const empty = f.send('student.draft', {
    accessCode: STUDENT_A, sport: 'soccer', expectedVersion: 1,
    branding: teamFields({ homeCity: ' \t ', nickname: '' })
  });
  assert.equal(empty.ok, true);
  assert.equal(empty.data.record.teamDraft.homeCity, '');
  const notReady = f.send('student.createTeam', {
    accessCode: STUDENT_A, sport: 'soccer', expectedVersion: 2,
    branding: teamFields({ homeCity: '', nickname: '' })
  });
  assert.equal(notReady.error.code, 'VALIDATION');
  assert.equal(f.db.rows[0].state.organization, null);
});

test('all twelve asset logo IDs are accepted and nested branding remains strictly validated', () => {
  const expected = ['foxes', 'comets', 'summit', 'tempest', 'wings', 'breakers', 'royals', 'pilots', 'mustangs', 'anchors', 'guardians', 'inferno'];
  assert.deepEqual(clone(Storage.logos), expected);
  const f = fixture();
  f.initialize();
  for (const [expectedVersion, logoId] of expected.entries()) {
    assert.equal(f.send('student.draft', {
      accessCode: STUDENT_A, sport: 'basketball', expectedVersion, branding: teamFields({ logoId })
    }).ok, true);
  }
  const writes = f.db.writes;
  const invalid = [
    teamFields({ homeCity: '<script>alert(1)</script>' }),
    teamFields({ homeCity: 'City\u202E' }),
    teamFields({ homeCity: 'x'.repeat(49) }),
    teamFields({ nickname: 'x'.repeat(33) }),
    teamFields({ nickname: 'Team/Other' }),
    teamFields({ primaryColor: '#abc' }),
    teamFields({ primaryColor: 'url(https://example.invalid)' }),
    teamFields({ secondaryColor: '#FFFFFF ' }),
    teamFields({ logoId: 'Mustangs' }),
    teamFields({ logoId: '../mustangs' }),
    teamFields({ organizationId: crypto.randomUUID() }),
    { homeCity: 'City', nickname: 'Team' }
  ];
  for (const branding of invalid) {
    assert.equal(f.send('student.draft', {
      accessCode: STUDENT_A, sport: 'basketball', expectedVersion: 12, branding
    }).error.code, 'VALIDATION');
  }
  assert.equal(f.db.writes, writes);
});

test('creation is atomic, immutable, and idempotent across duplicate or competing submissions', () => {
  const f = fixture();
  f.initialize();
  const id = crypto.randomUUID();
  const creation = { accessCode: STUDENT_A, sport: 'football', expectedVersion: 0, branding: teamFields() };
  const result = f.send('student.createTeam', creation, id);
  assert.equal(result.ok, true);
  assert.equal(result.data.record.version, 1);
  const original = clone(f.db.rows[0].state);
  const retry = f.send('student.createTeam', creation, id);
  assert.equal(retry.data.replayed, true);
  assert.equal(retry.data.record.organization.organizationId, result.data.record.organization.organizationId);
  assert.equal(f.send('student.createTeam', creation).error.code, 'ALREADY_CREATED');
  assert.equal(f.send('student.createTeam', { ...creation, branding: teamFields({ nickname: 'Changed' }) }, id).error.code, 'VALIDATION');
  for (const [action, fields] of [
    ['student.save', { accessCode: STUDENT_A, sport: 'soccer', expectedVersion: 1 }],
    ['admin.save', { adminToken: ADMIN, gameId: 'league-001', sport: 'soccer', expectedVersion: 1 }],
    ['student.draft', { ...creation, expectedVersion: 1 }]
  ]) assert.equal(f.send(action, fields).error.code, 'FINALIZED');
  assert.deepEqual(f.db.rows[0].state, original);
  assert.equal(f.db.writes, 2);
});

test('draft fingerprints cover all normalized branding and concurrent drafts cannot overwrite each other', () => {
  const f = fixture();
  f.initialize();
  const id = crypto.randomUUID();
  const draft = { accessCode: STUDENT_A, sport: 'softball', expectedVersion: 0, branding: teamFields() };
  assert.equal(f.send('student.draft', draft, id).ok, true);
  assert.equal(f.send('student.draft', { ...draft, branding: teamFields({ logoId: 'foxes' }) }, id).error.code, 'VALIDATION');
  assert.equal(f.send('student.draft', { ...draft, branding: teamFields({ primaryColor: '#123456' }) }, id).error.code, 'VALIDATION');
  assert.equal(f.send('student.draft', { ...draft, branding: teamFields({ nickname: 'Comets' }) }).error.code, 'CONFLICT');
  assert.equal(f.db.rows[0].state.teamDraft.nickname, 'Mustangs');
  assert.equal(f.db.rows[0].state.version, 1);
});

test('public onboarding projection hides nested server fields while draft changes preserve them', () => {
  const f = fixture();
  f.initialize();
  f.db.rows[0].state.teamDraft.serverOnly = { synthetic: true };
  const result = f.send('student.draft', {
    accessCode: STUDENT_A, sport: 'soccer', expectedVersion: 0, branding: teamFields()
  });
  assert.equal(result.ok, true);
  assert.deepEqual(f.db.rows[0].state.teamDraft.serverOnly, { synthetic: true });
  assert.equal(JSON.stringify(result).includes('serverOnly'), false);
  assert.equal(f.send('student.createTeam', {
    accessCode: STUDENT_A, sport: 'soccer', expectedVersion: 1, branding: teamFields()
  }).ok, true);
  f.db.rows[0].state.organization.serverOnly = { synthetic: true };
  assert.equal(JSON.stringify(f.send('student.get', { accessCode: STUDENT_A })).includes('serverOnly'), false);
});

test('organization IDs are unique and a failed allocation cannot partially finalize a team', () => {
  const f = fixture();
  f.initialize();
  f.dependencies.newId = () => '11111111-1111-4111-8111-111111111111';
  assert.equal(f.send('student.createTeam', {
    accessCode: STUDENT_A, sport: 'basketball', expectedVersion: 0, branding: teamFields()
  }).ok, true);
  const collision = f.send('student.createTeam', {
    accessCode: STUDENT_B, sport: 'soccer', expectedVersion: 0, branding: teamFields({ nickname: 'Foxes' })
  });
  assert.equal(collision.error.code, 'UNAVAILABLE');
  assert.equal(f.db.rows[1].state.organization, null);
  assert.equal(f.db.rows[1].state.version, 0);
  assert.equal(f.db.writes, 2);
});

test('legacy records normalize on read without mutation and existing v1 receipts still replay', () => {
  const f = fixture();
  f.initialize();
  const id = crypto.randomUUID();
  const legacyRequest = { accessCode: STUDENT_A, sport: 'soccer', expectedVersion: 6 };
  f.db.rows[0].state = {
    sport: 'soccer', version: 7, updatedAt: '2026-12-18T12:00:00.000Z', serverOnly: { synthetic: true },
    receipts: [{ requestId: id, fingerprint: hash(JSON.stringify({
      action: 'student.save', gameId: 'league-001', sport: 'soccer', expectedVersion: 6
    })), version: 7 }]
  };
  const before = clone(f.db.rows[0].state);
  const writes = f.db.writes;
  const read = f.send('student.get', { accessCode: STUDENT_A });
  assert.equal(read.data.record.saveSchemaVersion, 3);
  assert.equal(read.data.record.stage, 'team-creation');
  assert.deepEqual(read.data.record.teamDraft, DEFAULT_DRAFT);
  assert.equal(f.send('student.save', legacyRequest, id).data.replayed, true);
  assert.deepEqual(f.db.rows[0].state, before);
  assert.equal(f.db.writes, writes);
  const updated = f.send('student.save', { accessCode: STUDENT_A, sport: 'football', expectedVersion: 7 });
  assert.equal(updated.ok, true);
  assert.equal(f.db.rows[0].state.saveSchemaVersion, 3);
  assert.deepEqual(f.db.rows[0].state.serverOnly, { synthetic: true });
});

test('a pre-finalization save receipt can replay after finalization without unlocking the sport', () => {
  const f = fixture();
  f.initialize();
  const id = crypto.randomUUID();
  const chosen = { accessCode: STUDENT_A, sport: 'basketball', expectedVersion: 0 };
  assert.equal(f.send('student.save', chosen, id).ok, true);
  assert.equal(f.send('student.createTeam', {
    accessCode: STUDENT_A, sport: 'basketball', expectedVersion: 1, branding: teamFields()
  }).ok, true);
  const writes = f.db.writes;
  const replay = f.send('student.save', chosen, id);
  assert.equal(replay.data.replayed, true);
  assert.equal(replay.data.record.stage, 'team-home');
  assert.equal(replay.data.record.sport, 'basketball');
  assert.equal(f.db.writes, writes);
});

test('instructor reset preserves identity, increments version, invalidates old saves and retains a durable reset receipt', () => {
  const f = fixture();
  f.initialize();
  const createId = crypto.randomUUID();
  const creation = { accessCode: STUDENT_A, sport: 'football', expectedVersion: 0, branding: teamFields() };
  assert.equal(f.send('student.createTeam', creation, createId).ok, true);
  f.db.rows[0].state.serverOnly = { synthetic: true };
  const identity = { gameId: f.db.rows[0].gameId, codeHash: f.db.rows[0].codeHash, enabled: f.db.rows[0].enabled };
  const resetId = crypto.randomUUID();
  const reset = { adminToken: ADMIN, gameId: 'league-001', expectedVersion: 1 };
  assert.equal(f.send('admin.resetTeam', { ...reset, expectedVersion: 0 }).error.code, 'CONFLICT');
  const cleared = f.send('admin.resetTeam', reset, resetId);
  assert.equal(cleared.ok, true);
  assert.equal(cleared.data.record.version, 2);
  assert.equal(cleared.data.record.sport, null);
  assert.equal(cleared.data.record.organization, null);
  assert.equal(cleared.data.record.stage, 'sport-selection');
  assert.deepEqual(cleared.data.record.teamDraft, DEFAULT_DRAFT);
  assert.deepEqual({ gameId: f.db.rows[0].gameId, codeHash: f.db.rows[0].codeHash, enabled: f.db.rows[0].enabled }, identity);
  assert.deepEqual(f.db.rows[0].state.serverOnly, { synthetic: true });
  assert.equal(f.db.rows[0].state.receipts.length, 1);
  assert.equal(f.db.rows[0].state.receipts[0].requestId, resetId);
  assert.equal(f.send('student.createTeam', creation, createId).error.code, 'CONFLICT');
  assert.equal(f.send('student.draft', {
    accessCode: STUDENT_A, sport: 'soccer', expectedVersion: 2, branding: teamFields({ nickname: 'Pilots' })
  }).ok, true);
  const writes = f.db.writes;
  const repeatReset = f.send('admin.resetTeam', reset, resetId);
  assert.equal(repeatReset.data.replayed, true);
  assert.equal(repeatReset.data.record.version, 3);
  assert.equal(repeatReset.data.record.teamDraft.nickname, 'Pilots');
  assert.equal(f.db.writes, writes);
  assert.equal(f.send('admin.resetTeam', { ...reset, expectedVersion: 3 }, resetId).error.code, 'VALIDATION');
});

test('only instructor authentication can export exact raw backups or reset teams', () => {
  const f = fixture();
  f.initialize();
  f.db.rows[0].state = { sport: null, version: 12, updatedAt: '2026-12-18T00:00:00.000Z', receipts: [], privateOnly: { synthetic: true } };
  assert.equal(f.send('admin.backup', { adminToken: STUDENT_A }).error.code, 'AUTH');
  assert.equal(f.send('admin.resetTeam', { adminToken: STUDENT_A, gameId: 'league-001', expectedVersion: 12 }).error.code, 'AUTH');
  assert.equal(f.send('student.get', { accessCode: STUDENT_A, raw: true }).error.code, 'VALIDATION');
  const backup = f.send('admin.backup', { adminToken: ADMIN });
  assert.equal(backup.data.snapshot.saveSchemaVersion, 3);
  assert.equal(backup.data.snapshot.exportedAt, '2026-12-19T18:00:00.000Z');
  assert.equal(backup.data.snapshot.rows[0].codeHash, hash(STUDENT_A));
  assert.deepEqual(backup.data.snapshot.rows[0].state, f.db.rows[0].state);
  assert.equal(backup.data.snapshot.rows[0].state.saveSchemaVersion, undefined, 'backup must not normalize or rewrite legacy data');
  assert.equal(JSON.stringify(backup).includes(STUDENT_A), false);
  const student = f.send('student.get', { accessCode: STUDENT_A });
  assert.equal(JSON.stringify(student).includes('privateOnly'), false);
});

test('editor migration first creates a complete private-sheet backup and preserves versions, identity and extra columns', () => {
  const f = gasFixture();
  f.gas.setupStorage();
  const legacy = { sport: 'football', version: 11, updatedAt: '2026-12-18T00:00:00.000Z', receipts: [], serverOnly: { synthetic: true } };
  f.cells.push(['league-001', hash(STUDENT_A), true, JSON.stringify(legacy), 'synthetic extra-column value']);
  const before = clone(f.cells);
  f.events.length = 0;
  const summary = clone(f.gas.backupAndMigrateOnboarding());
  assert.equal(summary.records, 1);
  assert.equal(summary.migrated, 1);
  assert.equal(summary.saveSchemaVersion, 3);
  assert.match(summary.backupSheetName, /^Games_backup_[0-9]{14}_[0-9a-f]{8}$/);
  assert.deepEqual(f.backups[0].cells, before);
  assert.deepEqual(f.events, [['lock'], ['backup'], ['flush'], ['write', 2, 4, 1, 1], ['flush'], ['release']]);
  const state = JSON.parse(f.cells[1][3]);
  assert.equal(state.version, 11);
  assert.equal(state.updatedAt, legacy.updatedAt);
  assert.equal(state.sport, 'football');
  assert.equal(state.stage, 'team-creation');
  assert.deepEqual(state.serverOnly, { synthetic: true });
  assert.deepEqual(f.cells[1].slice(0, 3), before[1].slice(0, 3));
  assert.equal(f.cells[1][4], before[1][4]);
  const repeat = clone(f.gas.backupAndMigrateOnboarding());
  assert.equal(repeat.migrated, 0);
  assert.equal(f.backups.length, 2);
  assert.equal(JSON.parse(f.cells[1][3]).version, 11);
});

test('editor migration backs up and validates all states before writing; invalid input releases the lock', () => {
  const f = gasFixture();
  f.gas.setupStorage();
  f.cells.push(['league-001', hash(STUDENT_A), true, JSON.stringify({ sport: null, version: 1, updatedAt: 'test', receipts: [] })]);
  f.cells.push(['league-002', hash(STUDENT_B), true, JSON.stringify({ sport: null, version: -1, updatedAt: 'test', receipts: [] })]);
  const before = clone(f.cells);
  f.events.length = 0;
  assert.throws(() => f.gas.backupAndMigrateOnboarding());
  assert.deepEqual(clone(f.cells), before);
  assert.equal(f.backups.length, 1);
  assert.deepEqual(f.events, [['lock'], ['backup'], ['flush'], ['release']]);
  assert.equal(f.isLocked(), false);
});

function createdLeagueFixture(sport = 'basketball') {
  const f = fixture(); f.initialize();
  const created = f.send('student.createTeam', { accessCode: STUDENT_A, sport, expectedVersion: 0,
    branding: { ...DEFAULT_DRAFT, homeCity: 'Fictional City', nickname: 'Comets' } });
  assert.equal(created.ok, true);
  return f;
}

function initializeLeague(f, accessCode = STUDENT_A, version = 1) {
  const result = f.send('student.league.initialize', { accessCode, expectedVersion: version });
  assert.equal(result.ok, true, JSON.stringify(result));
  return result.data.record;
}

test('schema 3 league initialization is explicit, private, persistent and read-only when already present', () => {
  const f = createdLeagueFixture();
  const before = clone(f.db.rows);
  const writes = f.db.writes;
  const read = f.send('student.get', { accessCode: STUDENT_A });
  assert.equal(read.data.record.league, null);
  assert.deepEqual(f.db.rows, before); assert.equal(f.db.writes, writes);
  const initialized = initializeLeague(f);
  assert.equal(initialized.version, 2);
  assert.equal(initialized.league.candidates.length, 18);
  const state = f.db.rows[0].state;
  assert.notEqual(state.league.seed, state.league.leagueId);
  assert.notEqual(state.league.seed, state.organization.organizationId);
  assert.equal(JSON.stringify(initialized).includes(state.league.seed), false);
  assert.equal(initialized.league.seed, undefined);
  const initializedWrites = f.db.writes;
  assert.deepEqual(initializeLeague(f, STUDENT_A, 0), initialized);
  assert.equal(f.db.writes, initializedWrites);
  const another = Storage.createService(f.dependencies);
  assert.deepEqual(clone(another.handle(request('student.get', { accessCode: STUDENT_A }))).data.record, initialized);
});

test('same-sport students receive independently generated leagues and seed collision is retried', () => {
  const f = createdLeagueFixture('soccer');
  const first = initializeLeague(f);
  assert.equal(f.send('student.createTeam', { accessCode: STUDENT_B, sport: 'soccer', expectedVersion: 0,
    branding: { ...DEFAULT_DRAFT, homeCity: 'Other City', nickname: 'Wings' } }).ok, true);
  const oldSeed = f.db.rows[0].state.league.seed;
  let ids = [oldSeed, crypto.randomUUID(), crypto.randomUUID()];
  f.dependencies.newId = () => ids.shift();
  const second = initializeLeague(f, STUDENT_B);
  assert.notEqual(f.db.rows[1].state.league.seed, oldSeed);
  assert.notEqual(first.league.leagueId, second.league.leagueId);
  assert.notDeepEqual(first.league.roster.map(p => p.name), second.league.roster.map(p => p.name));
});

test('authoritative recruiting supports feasible affordable completion for every sport with stable portraits', () => {
  for (const sport of Storage.sports) {
    const f = createdLeagueFixture(sport);
    let record = initializeLeague(f);
    while (!record.league.complete) {
      const player = record.league.candidates.find(item => item.recruitable);
      assert.ok(player, `${sport} must retain a valid completion`);
      const balance = record.league.budget;
      const count = record.league.roster.length;
      const portrait = player.portraitId;
      const result = f.send('student.league.sign', { accessCode: STUDENT_A, expectedVersion: record.version, playerId: player.id });
      assert.equal(result.ok, true, JSON.stringify(result));
      record = result.data.record;
      assert.equal(record.league.budget, balance - player.salary);
      assert.equal(record.league.roster.length, count + 1);
      assert.equal(record.league.roster.find(item => item.id === player.id).portraitId, portrait);
      assert.equal(record.league.candidates.some(item => item.id === player.id), false);
      assert.equal(record.league.shortlistIds.includes(player.id), false);
    }
    assert.equal(record.league.roster.length, record.league.totalSpots);
    assert.ok(record.league.budget >= 0);
  }
});

test('shortlist and signing receipts survive uncertain flushes; competing writes cannot double charge', () => {
  const f = createdLeagueFixture();
  let record = initializeLeague(f);
  const player = record.league.candidates.find(item => item.recruitable);
  const shortlist = { accessCode: STUDENT_A, expectedVersion: record.version, playerId: player.id, selected: true };
  const shortlisted = f.send('student.league.shortlist', shortlist);
  assert.equal(shortlisted.ok, true);
  record = shortlisted.data.record;
  assert.equal(record.league.shortlistIds.includes(player.id), true);
  const id = crypto.randomUUID();
  const payload = { accessCode: STUDENT_A, expectedVersion: record.version, playerId: player.id };
  f.db.failNextFlush = true;
  assert.equal(f.send('student.league.sign', payload, id).error.code, 'UNAVAILABLE');
  const writes = f.db.writes;
  const retry = f.send('student.league.sign', payload, id);
  assert.equal(retry.data.replayed, true);
  assert.equal(retry.data.record.league.budget, record.league.budget - player.salary);
  assert.equal(f.db.writes, writes);
  assert.equal(f.send('student.league.sign', payload).error.code, 'CONFLICT');
  assert.equal(f.send('student.league.sign', { ...payload, expectedVersion: retry.data.record.version }).error.code, 'ALREADY_SIGNED');
  assert.equal(f.send('student.league.sign', { ...payload, price: 1 }).error.code, 'VALIDATION');
  assert.equal(f.db.writes, writes);
});

test('instructor feature revisions are isolated from all student records and protected by authentication', () => {
  const f = createdLeagueFixture(); initializeLeague(f);
  const before = clone(f.db.rows);
  assert.equal(f.send('admin.features.get', { adminToken: STUDENT_A }).error.code, 'AUTH');
  const initial = f.send('admin.features.get', { adminToken: ADMIN });
  assert.equal(initial.data.featureVersion, 0);
  const payload = { adminToken: ADMIN, feature: 'advancedAnalytics', enabled: true, expectedFeatureVersion: 0 };
  const id = crypto.randomUUID();
  assert.equal(f.send('admin.features.set', payload, id).data.features.advancedAnalytics, true);
  assert.equal(f.send('admin.features.set', payload, id).data.replayed, true);
  assert.equal(f.db.featureWrites, 1);
  assert.equal(f.send('admin.features.set', payload).error.code, 'CONFLICT');
  assert.equal(f.send('admin.features.set', { ...payload, feature: 'traditionalScouting' }).error.code, 'VALIDATION');
  assert.equal(f.send('student.get', { accessCode: STUDENT_A }).data.record.features.advancedAnalytics, false, 'unregistered future mechanics stay hidden');
  assert.equal(f.send('admin.features.get', { adminToken: ADMIN }).data.features.advancedAnalytics, true, 'configured setting is preserved');
  assert.deepEqual(f.db.rows, before);
  assert.equal(f.send('admin.features.set', { ...payload, enabled: false, expectedFeatureVersion: 1 }).data.featureVersion, 2);
  assert.equal(f.send('student.get', { accessCode: STUDENT_A }).data.record.features.advancedAnalytics, false);
});

test('student projections return opponent summaries and instructor lists omit full league payloads', () => {
  const f = createdLeagueFixture('football');
  const record = initializeLeague(f);
  assert.equal(record.league.opponents.length, 4);
  for (const opponent of record.league.opponents) {
    assert.deepEqual(Object.keys(opponent), ['id', 'team', 'lastSeasonRecord', 'rosterCount']);
    assert.equal(opponent.rosterCount, record.league.totalSpots);
    assert.ok(opponent.team.name);
    assert.equal(opponent.roster, undefined);
    assert.equal(opponent.report, undefined);
  }
  const fullWorld = context.LeagueCore.project(f.db.rows[0].state.league, f.db.rows[0].state.organization);
  assert.equal(fullWorld.opponents[0].roster.length, record.league.totalSpots);
  const list = f.send('admin.list', { adminToken: ADMIN });
  assert.equal(list.data.records[0].league, undefined);
  assert.equal(list.data.records[0].organization.organizationId, record.organization.organizationId);
  assert.equal(JSON.stringify(record).includes(f.db.rows[0].state.league.seed), false);
});

test('Apps Script adapter stores instructor flags and revision in one property without changing Games', () => {
  const f = gasFixture(); f.gas.setupStorage();
  f.post('admin.initialize', { adminToken: ADMIN, records: [{ gameId: 'league-001', codeHash: hash(STUDENT_A), sport: null }] });
  const before = clone(f.cells);
  f.events.length = 0;
  const payload = { adminToken: ADMIN, feature: 'gameLog', enabled: true, expectedFeatureVersion: 0 };
  const id = crypto.randomUUID();
  const enabled = f.post('admin.features.set', payload, id);
  assert.equal(enabled.ok, true);
  assert.equal(enabled.data.features.gameLog, true);
  assert.equal(enabled.data.featureVersion, 1);
  assert.deepEqual(f.events, [['lock'], ['property', 'RECRUITING_FEATURES_JSON'], ['flush'], ['release']]);
  assert.deepEqual(f.cells, before);
  assert.equal(f.post('admin.features.set', payload, id).data.replayed, true);
  assert.equal(JSON.parse(f.scriptProperties.RECRUITING_FEATURES_JSON).receipts.length, 1);
  assert.equal(f.post('student.get', { accessCode: STUDENT_A }).data.record.features.gameLog, false);
  assert.equal(f.post('admin.features.get', { adminToken: ADMIN }).data.features.gameLog, true);
  assert.equal(f.post('admin.features.set', { ...payload, enabled: false, expectedFeatureVersion: 1 }).data.features.gameLog, false);
  assert.deepEqual(f.cells, before);
});

// Each execution receives its own Sheets read-ahead snapshot on first access.
// A second execution can finish while the first is waiting to acquire the lock;
// opening Sheets before that wait would permanently retain the older version.
function cachedExecutionFixture() {
  const initial = createdLeagueFixture();
  const record = initializeLeague(initial);
  const cells = [
    ['game_id', 'access_code_hash', 'enabled', 'state_json'],
    ...initial.db.rows.map(row => [row.gameId, row.codeHash, row.enabled, JSON.stringify(row.state)])
  ];
  const events = [];
  let owner = null;
  let writes = 0;
  function execution(name) {
    let snapshot = null;
    let pending = [];
    let beforeAcquire = null;
    let loseConfirmation = false;
    const lock = {
      hasLock: () => owner === name,
      tryLock() {
        if (beforeAcquire) { const callback = beforeAcquire; beforeAcquire = null; callback(); }
        if (owner !== null) return false;
        owner = name; events.push([name, 'lock']); return true;
      },
      releaseLock() { assert.equal(owner, name); events.push([name, 'release']); owner = null; }
    };
    const sheet = {
      getLastRow() { events.push([name, 'lastRow', owner === name]); return snapshot.length; },
      getRange(row, column, rows, columns) {
        return {
          getValues() {
            events.push([name, 'read', owner === name]);
            return Array.from({ length: rows }, (_, r) => Array.from({ length: columns }, (_, c) => snapshot[row - 1 + r]?.[column - 1 + c] ?? ''));
          },
          setValues(values) {
            assert.equal(owner, name);
            events.push([name, 'write', row, column, rows, columns]);
            writes++;
            for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
              snapshot[row - 1 + r] ||= [];
              snapshot[row - 1 + r][column - 1 + c] = values[r][c];
              pending.push([row - 1 + r, column - 1 + c, values[r][c]]);
            }
          }
        };
      }
    };
    const gas = vm.createContext({
      PropertiesService: { getScriptProperties: () => ({ getProperties: () => ({ SPREADSHEET_ID: 'sheet_' + 's'.repeat(30), ADMIN_TOKEN_HASH: hash(ADMIN) }) }) },
      SpreadsheetApp: {
        openById() {
          events.push([name, 'open', owner === name]);
          snapshot = clone(cells);
          return { getSheetByName: () => sheet };
        },
        flush() {
          assert.equal(owner, name, 'Durable flush must precede unlock');
          events.push([name, 'flush']);
          for (const [row, column, value] of pending) { cells[row] ||= []; cells[row][column] = value; }
          pending = [];
          if (loseConfirmation) { loseConfirmation = false; throw Error('Synthetic lost flush confirmation'); }
        }
      },
      LockService: { getScriptLock: () => lock },
      CacheService: { getScriptCache: () => ({ get: () => null, put() {} }) },
      Utilities: {
        DigestAlgorithm: { SHA_256: 'SHA_256' }, Charset: { UTF_8: 'UTF_8' }, getUuid: () => crypto.randomUUID(),
        computeDigest: (_, value) => Array.from(crypto.createHash('sha256').update(value, 'utf8').digest())
      }
    });
    vm.runInContext(week2Source, gas);
  vm.runInContext(leagueSource, gas);
    vm.runInContext(coreSource, gas);
    vm.runInContext(adapterSource, gas);
    const service = gas.storageService_();
    return {
      handle: request => clone(service.handle(request)),
      beforeLock(callback) { beforeAcquire = callback; },
      loseNextFlushConfirmation() { loseConfirmation = true; },
      get opened() { return snapshot !== null; }
    };
  }
  return { record, cells, events, execution, get writes() { return writes; }, holdLock() { owner = 'another execution'; } };
}

for (const type of ['shortlist', 'sign']) test(`independent cached Sheets executions serialize competing ${type} changes from one version`, () => {
  const f = cachedExecutionFixture();
  const candidates = f.record.league.candidates.filter(player => player.recruitable).slice(0, 2);
  const firstRequest = request('student.league.' + type, { accessCode: STUDENT_A, expectedVersion: f.record.version, playerId: candidates[0].id, ...(type === 'shortlist' ? { selected: true } : {}) });
  const secondRequest = request('student.league.' + type, { accessCode: STUDENT_A, expectedVersion: f.record.version, playerId: candidates[1].id, ...(type === 'shortlist' ? { selected: true } : {}) });
  const first = f.execution('first');
  const second = f.execution('second');
  assert.equal(first.opened, false, 'Creating an adapter must not prime Sheets');
  assert.equal(second.opened, false);
  let winner;
  second.beforeLock(() => {
    assert.equal(second.opened, false, 'Readiness/header reads must not precede lock acquisition');
    winner = first.handle(firstRequest);
    assert.equal(winner.ok, true);
  });
  const loser = second.handle(secondRequest);
  assert.equal(loser.ok, false);
  assert.equal(loser.error.code, 'CONFLICT');
  assert.equal(loser.error.retryable, false);
  assert.equal(f.writes, 1, 'Only the winning request may write its state and receipt');
  const saved = JSON.parse(f.cells[1][3]);
  assert.equal(saved.version, f.record.version + 1);
  assert.ok(saved.receipts.some(receipt => receipt.requestId === firstRequest.requestId));
  assert.equal(saved.receipts.some(receipt => receipt.requestId === secondRequest.requestId), false);
  if (type === 'shortlist') assert.deepEqual(saved.league.shortlistIds, [candidates[0].id]);
  else {
    assert.deepEqual(saved.league.signedIds, [candidates[0].id]);
    assert.equal(winner.data.record.league.budget, f.record.league.budget - candidates[0].salary);
  }
  for (const [, kind, locked] of f.events) if (['open', 'lastRow', 'read'].includes(kind)) assert.equal(locked, true, 'Every Sheets access must occur under its execution lock');
  const replay = f.execution('retry').handle(firstRequest);
  assert.equal(replay.ok, true);
  assert.equal(replay.data.replayed, true);
  assert.equal(replay.data.record.version, saved.version);
  assert.equal(f.writes, 1);
  const writeIndex = f.events.findIndex(event => event[0] === 'first' && event[1] === 'write');
  assert.deepEqual(f.events.slice(writeIndex, writeIndex + 3).map(event => event[1]), ['write', 'flush', 'release']);
});

test('independent execution replays a durable signing after lost flush confirmation without another charge', () => {
  const f = cachedExecutionFixture();
  const player = f.record.league.candidates.find(candidate => candidate.recruitable);
  const change = request('student.league.sign', { accessCode: STUDENT_A, expectedVersion: f.record.version, playerId: player.id });
  const first = f.execution('uncertain');
  first.loseNextFlushConfirmation();
  assert.equal(first.handle(change).error.code, 'UNAVAILABLE');
  const replay = f.execution('retry').handle(change);
  assert.equal(replay.ok, true);
  assert.equal(replay.data.replayed, true);
  assert.equal(replay.data.record.league.budget, f.record.league.budget - player.salary);
  assert.equal(replay.data.record.version, f.record.version + 1);
  assert.equal(f.writes, 1);
});

test('health checks acquire the same lock before readiness reads; busy requests never open Sheets', () => {
  const f = cachedExecutionFixture();
  const execution = f.execution('health');
  assert.deepEqual(execution.handle(request('health')).data, { service: 'sports-storage', storageReady: true });
  assert.deepEqual(f.events[0], ['health', 'lock']);
  assert.deepEqual(f.events[1], ['health', 'open', true]);
  assert.deepEqual(f.events.slice(-2), [['health', 'flush'], ['health', 'release']]);
  f.holdLock();
  const waiting = f.execution('waiting');
  assert.equal(waiting.handle(request('health')).error.code, 'BUSY');
  assert.equal(waiting.handle(request('student.get', { accessCode: STUDENT_A })).error.code, 'BUSY');
  assert.equal(waiting.opened, false);
});

test('team creation and basic roster remain available while recruiting is backend locked', () => {
  const f = fixture(); f.initialize();
  f.db.featureState = { featureVersion: 0, features: { traditionalScouting: true, recruiting: false }, receipts: [] };
  const created = f.send('student.createTeam', { accessCode: STUDENT_A, sport: 'basketball', expectedVersion: 0,
    branding: { ...DEFAULT_DRAFT, homeCity: 'Fictional City', nickname: 'Comets' } });
  assert.equal(created.ok, true); assert.equal(created.data.record.weeks.week1, false);
  const record = initializeLeague(f);
  assert.equal(record.league.roster.length, 9); assert.equal(record.league.candidates.length, 0);
  assert.equal(record.league.recruitingHistory, undefined);
  assert.equal(record.league.roster[0].stats.ppg, undefined);
  assert.deepEqual(record.league.roster[0].report.interviews, []);
  const original = context.LeagueCore.project(f.db.rows[0].state.league, f.db.rows[0].state.organization).candidates[0];
  const before = clone(f.db.rows);
  for (const [action, fields] of [['shortlist', { playerId: original.id, selected: true }], ['sign', { playerId: original.id }], ['interview', { playerId: original.id, questionId: original.report.interviews[0].id }], ['lineup', { decisions: [], confirmed: false }]]) {
    const result = f.send('student.league.' + action, { accessCode: STUDENT_A, expectedVersion: record.version, ...fields });
    assert.equal(result.error.code, 'FEATURE_LOCKED');
  }
  assert.deepEqual(f.db.rows, before);
});

test('lineup saves survive lost confirmations, logout and login; week locks hide rates and preserve decisions', () => {
  const f = createdLeagueFixture();
  let record = initializeLeague(f);
  while (!record.league.complete) {
    const candidate = record.league.candidates.find(player => player.recruitable);
    const result = f.send('student.league.sign', { accessCode: STUDENT_A, expectedVersion: record.version, playerId: candidate.id });
    assert.equal(result.ok, true); record = result.data.record;
  }
  f.db.featureState = { featureVersion: 0, features: { traditionalScouting: true, recruiting: true }, weeks: { week1: true, week2: true }, receipts: [] };
  record = f.send('student.get', { accessCode: STUDENT_A }).data.record;
  const decisions = [];
  for (const slot of record.league.lineupConfig.slots) {
    const eligible = record.league.roster.filter(player => slot.positions.includes(player.position));
    if (eligible.length < 2) continue;
    const rate = record.league.rates.find(rate => eligible[0].rateValues[rate.id]?.value != null && eligible[1].rateValues[rate.id]?.value != null);
    decisions.push({ slotId: slot.id, starterId: eligible[0].id, alternativeId: eligible[1].id, rateId: rate.id });
    if (decisions.length === 3) break;
  }
  assert.equal(decisions.length, 3);
  const fields = { accessCode: STUDENT_A, expectedVersion: record.version, decisions, confirmed: true }, id = crypto.randomUUID();
  f.db.failNextFlush = true;
  assert.equal(f.send('student.league.lineup', fields, id).error.code, 'UNAVAILABLE');
  const writes = f.db.writes;
  const replay = f.send('student.league.lineup', fields, id);
  assert.equal(replay.ok, true); assert.equal(replay.data.replayed, true); assert.equal(f.db.writes, writes);
  record = replay.data.record;
  assert.equal(record.league.lineup.confirmed, true); assert.equal(record.league.lineup.decisions.length, 3);
  const saved = clone(f.db.rows), lineup = clone(record.league.lineup);
  assert.equal(f.send('student.logout', { accessCode: STUDENT_A }).ok, true);
  assert.deepEqual(f.send('student.login', { accessCode: STUDENT_A }).data.record.league.lineup, lineup);
  f.db.featureState.weeks.week2 = false;
  const locked = f.send('student.get', { accessCode: STUDENT_A }).data.record;
  assert.equal(locked.league.lineup, null); assert.deepEqual(locked.league.rates, []);
  assert.equal(locked.league.roster[0].stats.ppg, undefined);
  assert.deepEqual(f.db.rows, saved);
  assert.equal(f.send('student.league.lineup', { ...fields, expectedVersion: record.version }).error.code, 'FEATURE_LOCKED');
  f.db.featureState.weeks.week2 = true;
  assert.deepEqual(f.send('student.get', { accessCode: STUDENT_A }).data.record.league.lineup, lineup);
});


test('locking Week 1 hides saved shortlist references without changing private recruiting history', () => {
  const f = createdLeagueFixture();
  let record = initializeLeague(f);
  const candidate = record.league.candidates[0];
  record = f.send('student.league.shortlist', { accessCode: STUDENT_A, expectedVersion: record.version, playerId: candidate.id, selected: true }).data.record;
  const before = clone(f.db.rows);
  f.db.featureState = { featureVersion: 0, features: { traditionalScouting: true, recruiting: false }, receipts: [] };
  const locked = f.send('student.get', { accessCode: STUDENT_A }).data.record;
  assert.deepEqual(locked.league.shortlistIds, []); assert.deepEqual(locked.league.candidates, []);
  assert.deepEqual(f.db.rows, before);
  f.db.featureState.features.recruiting = true;
  assert.deepEqual(f.send('student.get', { accessCode: STUDENT_A }).data.record.league.shortlistIds, [candidate.id]);
});

test('recruiting closes after completed Week 1 with Week 2 open, preserves replay and permits lineup work', () => {
  const f = createdLeagueFixture();
  f.db.featureState = { featureVersion: 0, features: { traditionalScouting: true, recruiting: true }, weeks: { week1: true, week2: true }, receipts: [] };
  let record = initializeLeague(f);
  assert.equal(record.league.complete, false);
  assert.equal(record.league.candidates.length, 18, 'unfinished recruiting remains available after Week 2 opens');
  assert.equal(record.league.recruitingHistory.length, 18);
  const initialPlayer = record.league.roster[0];
  const originalPlayer = context.LeagueCore.project(f.db.rows[0].state.league, f.db.rows[0].state.organization).roster.find(player => player.id === initialPlayer.id);
  const initialReport = clone(originalPlayer.report), initialStats = clone(originalPlayer.stats);
  let finalFields, finalId;
  while (!record.league.complete) {
    const candidate = record.league.candidates.find(player => player.recruitable);
    assert.ok(candidate);
    finalFields = { accessCode: STUDENT_A, expectedVersion: record.version, playerId: candidate.id };
    finalId = crypto.randomUUID();
    const result = f.send('student.league.sign', finalFields, finalId);
    assert.equal(result.ok, true, JSON.stringify(result));
    record = result.data.record;
  }
  assert.deepEqual(record.league.candidates, []);
  assert.deepEqual(record.league.shortlistIds, []);
  assert.equal(record.league.recruitingHistory, undefined);
  assert.equal(record.features.recruiting, true, 'course access flags remain independent of completed activity visibility');
  assert.equal(record.features.recruitingHistory, true);
  assert.equal(record.weeks.week1, true); assert.equal(record.weeks.week2, true);
  assert.deepEqual(record.league.roster.find(player => player.id === initialPlayer.id).report, initialReport);
  assert.deepEqual(record.league.roster.find(player => player.id === initialPlayer.id).stats, initialStats);
  const stored = clone(f.db.rows), writes = f.db.writes;
  const full = context.LeagueCore.project(f.db.rows[0].state.league, f.db.rows[0].state.organization);
  assert.equal(full.recruitingHistory.length, 18, 'history remains stored and reproducible');
  const unsigned = full.candidates[0];
  for (const [action, fields] of [
    ['shortlist', { playerId: unsigned.id, selected: true }],
    ['interview', { playerId: unsigned.id, questionId: unsigned.report.interviews[0].id }],
    ['sign', { playerId: unsigned.id }],
  ]) {
    const blocked = f.send('student.league.' + action, { accessCode: STUDENT_A, expectedVersion: record.version, ...fields });
    assert.equal(blocked.error.code, 'FEATURE_LOCKED', action + ' must close on the backend');
  }
  const replay = f.send('student.league.sign', finalFields, finalId);
  assert.equal(replay.ok, true); assert.equal(replay.data.replayed, true);
  assert.deepEqual(replay.data.record, record, 'a lost last-signing confirmation can still replay after recruiting closes');
  assert.deepEqual(initializeLeague(f, STUDENT_A, 0), record, 'existing initialization stays read-only');
  assert.deepEqual(f.send('student.get', { accessCode: STUDENT_A }).data.record, record);
  assert.deepEqual(f.db.rows, stored); assert.equal(f.db.writes, writes);
  const lineup = f.send('student.league.lineup', { accessCode: STUDENT_A, expectedVersion: record.version, decisions: [], confirmed: false });
  assert.equal(lineup.ok, true, JSON.stringify(lineup));
  assert.deepEqual(lineup.data.record.league.candidates, []);
  assert.equal(lineup.data.record.league.lineup.confirmed, false);
  assert.deepEqual(clone(context.LeagueCore.project(f.db.rows[0].state.league, f.db.rows[0].state.organization).recruitingHistory), clone(full.recruitingHistory));
});

test('recruiting closure follows effective Week 2 access without altering completed leagues or their weekly settings', () => {
  const f = createdLeagueFixture();
  let record = initializeLeague(f);
  while (!record.league.complete) {
    const candidate = record.league.candidates.find(player => player.recruitable);
    const result = f.send('student.league.sign', { accessCode: STUDENT_A, expectedVersion: record.version, playerId: candidate.id });
    assert.equal(result.ok, true); record = result.data.record;
  }
  assert.ok(record.league.candidates.length > 0, 'completed recruiting remains available before Week 2 opens');
  assert.equal(record.league.recruitingHistory.length, 18);
  const saved = clone(f.db.rows), writes = f.db.writes;
  const originalFlags = clone(record.features);
  f.db.featureState = { featureVersion: 0, features: { traditionalScouting: true, recruiting: true }, weeks: { week1: true, week2: true }, receipts: [] };
  const closed = f.send('student.get', { accessCode: STUDENT_A }).data.record;
  assert.deepEqual(closed.league.candidates, []); assert.equal(closed.league.recruitingHistory, undefined);
  assert.equal(closed.weeks.week1, true); assert.equal(closed.weeks.week2, true);
  assert.equal(closed.features.recruiting, originalFlags.recruiting);
  f.db.featureState.weeks.week2 = false;
  const reopened = f.send('student.get', { accessCode: STUDENT_A }).data.record;
  assert.deepEqual(reopened.league.candidates, record.league.candidates);
  assert.deepEqual(reopened.league.recruitingHistory, record.league.recruitingHistory);
  assert.deepEqual(reopened.features, originalFlags);
  assert.deepEqual(f.db.rows, saved); assert.equal(f.db.writes, writes);
});

test('sequential progression compact completion agrees with full rosters for all nine sport variants', () => {
  const sports = ['mens-basketball', 'womens-basketball', 'mens-soccer', 'womens-soccer', 'mens-volleyball', 'womens-volleyball', 'football', 'baseball', 'softball'];
  for (const sport of sports) {
    const f = createdLeagueFixture(sport);
    let record = initializeLeague(f);
    while (true) {
      const row = f.db.rows[0], before = clone(row.state.league);
      const completion = clone(context.LeagueCore.completion(row.state.league));
      assert.equal(completion.week1, record.league.complete, sport);
      assert.equal(completion.week2, false);
      assert.deepEqual(row.state.league, before, 'completion never changes saved decisions');
      if (record.league.complete) break;
      const candidate = record.league.candidates.find(player => player.recruitable);
      const result = f.send('student.league.sign', { accessCode: STUDENT_A, expectedVersion: record.version, playerId: candidate.id });
      assert.equal(result.ok, true, JSON.stringify(result)); record = result.data.record;
    }
  }
});

test('sequential progression enforces every earlier completion in a sixteen-week chain and keeps future mechanics closed', () => {
  const keys = Array.from({ length: 16 }, (_, i) => 'week' + (i + 1));
  const unlocked = Object.fromEntries(keys.map(key => [key, true]));
  const facts = { week1: true, week2: false };
  const futureRules = keys.map((key, i) => ({ key, implemented: i < 3 }));
  let progress = clone(Storage.resolveWeekAccess(unlocked, facts, futureRules));
  assert.equal(progress.availableWeeks.week1, true); assert.equal(progress.availableWeeks.week2, true);
  assert.equal(progress.availableWeeks.week3, false, 'unfinished Week 2 blocks a future implemented Week 3');
  assert.equal(progress.currentWeek, 'week2'); assert.equal(progress.behind, true);
  facts.week2 = true;
  progress = clone(Storage.resolveWeekAccess(unlocked, facts, futureRules));
  assert.equal(progress.availableWeeks.week3, true); assert.equal(progress.currentWeek, 'week3');
  progress = clone(Storage.resolveWeekAccess(unlocked, facts));
  assert.equal(progress.availableWeeks.week3, true, 'Week 3 is implemented with both prerequisites complete');
  for (const key of keys.slice(3)) assert.equal(progress.availableWeeks[key], false, 'unimplemented mechanics remain unavailable');
  assert.equal(progress.currentWeek, 'week3');
  facts.week1 = false;
  progress = clone(Storage.resolveWeekAccess(unlocked, facts, futureRules));
  assert.equal(progress.completedWeeks.week2, true, 'recorded legacy completion is preserved');
  assert.equal(progress.availableWeeks.week2, false); assert.equal(progress.availableWeeks.week3, false);
});

test('sequential progression withholds Week 2 rates, formulas and lineup saves until recruiting is complete without rewriting settings', () => {
  const f = createdLeagueFixture('baseball'); initializeLeague(f);
  f.db.featureState = { featureVersion: 0, features: { traditionalScouting: true, recruiting: true, teamStats: true, advancedAnalytics: true, gameLog: true }, weeks: { week1: true, week2: true }, receipts: [] };
  const rows = clone(f.db.rows), settings = clone(f.db.featureState), writes = f.db.writes;
  const record = f.send('student.get', { accessCode: STUDENT_A }).data.record;
  assert.equal(record.weeks.week2, true); assert.equal(record.progression.unlockedWeeks.week2, true);
  assert.equal(record.progression.availableWeeks.week2, false); assert.equal(record.progression.completedWeeks.week1, false);
  assert.equal(record.progression.currentWeek, 'week1'); assert.equal(record.progression.behind, true);
  for (const key of ['statisticalRates', 'playerComparisons', 'startingLineup', 'teamStats', 'advancedAnalytics', 'gameLog']) assert.equal(record.features[key], false);
  assert.equal(record.features.recruiting, true); assert.equal(record.league.candidates.length, 18);
  assert.deepEqual(record.league.rates, []); assert.equal(record.league.lineupConfig, null); assert.equal(record.league.lineup, null);
  for (const player of [...record.league.roster, ...record.league.candidates]) {
    assert.equal(player.rateValues, undefined);
    for (const key of ['avg', 'obp', 'slg', 'era']) assert.equal(player.stats[key], undefined);
    assert.equal(JSON.stringify(player.report).includes(' ERA '), false);
  }
  const rejected = f.send('student.league.lineup', { accessCode: STUDENT_A, expectedVersion: record.version, decisions: [], confirmed: false });
  assert.equal(rejected.error.code, 'FEATURE_LOCKED');
  assert.deepEqual(f.db.rows, rows); assert.deepEqual(f.db.featureState, settings); assert.equal(f.db.writes, writes);
  const compact = f.send('admin.list', { adminToken: ADMIN }).data.records[0];
  assert.deepEqual(compact.progression, record.progression); assert.equal(compact.league, undefined);
});
