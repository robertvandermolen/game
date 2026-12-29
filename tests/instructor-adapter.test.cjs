const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');

const clone = value => JSON.parse(JSON.stringify(value));
const hash = value => crypto.createHash('sha256').update(value, 'utf8').digest('hex');
const MASTER = 'Z'.repeat(43), CODES = ['A'.repeat(43), 'B'.repeat(43), 'C'.repeat(43)];
const CLIENT = '123456789012-adapter_fixture.apps.googleusercontent.com';
const SECRET = 'GOCSPX-adapter-test-only-secret';
const MODULES = ['Week2.gs', 'News.gs', '../../site/assets/performance-options.js', 'Season.gs', '../../site/assets/meeting-data.js',
  'BoardOpening.gs', 'BoardDevelopment.gs', 'Board.gs', 'Poll.gs', '../../site/assets/rankings.js',
  'GameDay.gs', '../../site/assets/live-court.js', '../../site/assets/live-field.js', '../../site/assets/live-diamond.js',
  '../../site/assets/live-film.js', '../../site/assets/live-decisions.js', 'Continuous.gs', 'FilmRoom.gs', 'CoachEngine.gs', 'Coach.gs', 'League.gs', 'WeekReset.gs', 'Auth.gs', 'Admin.gs', 'Core.gs', 'Code.gs', 'InstructorAdapter.gs'];
const privateModel = '../../.local/deployment/PracticeModel.gs';
const practiceInstalled = fs.existsSync(path.join(__dirname,'../backend/apps_script',privateModel));
if (practiceInstalled) MODULES.push(privateModel,'Practice.gs','Fixtures.gs');
const strategyModel = '../../.local/deployment/StrategyModel.gs';
const strategyInstalled = practiceInstalled && fs.existsSync(path.join(__dirname,'../backend/apps_script',strategyModel));
if (strategyInstalled) MODULES.push('../../site/assets/tactics.js',strategyModel);
const ticketModel = '../../.local/deployment/TicketModel.gs';
const ticketsInstalled = strategyInstalled && fs.existsSync(path.join(__dirname,'../backend/apps_script',ticketModel));
if (ticketsInstalled) MODULES.push('../../site/assets/ticket-math.js',ticketModel,'TicketOffice.gs','BoardThird.gs');
const trainingModel = '../../.local/deployment/TrainingModel.gs';
const trainingInstalled = ticketsInstalled && fs.existsSync(path.join(__dirname,'../backend/apps_script',trainingModel));
if (trainingInstalled) MODULES.push('../../site/assets/training-math.js',trainingModel,'Training.gs','Workload.gs');
MODULES.push('../../site/assets/bracket.js','PlayoffSeason.gs','Playoffs.gs','Offseason.gs','BoardFinal.gs');
const SOURCES = MODULES.map(name => [name, fs.readFileSync(path.join(__dirname, '../backend/apps_script', name), 'utf8')]);

function fixture({ google = true } = {}) {
  let held = false, clock = Date.parse('2026-12-19T12:00:00.000Z'), failure = null, nonce = null;
  const events = [], sheets = new Map(), network = [], reads = [];
  const properties = { SPREADSHEET_ID: 'sheet_' + 's'.repeat(30), ADMIN_TOKEN_HASH: hash(MASTER) };
  if (google) Object.assign(properties, { GOOGLE_OAUTH_CLIENT_ID: CLIENT, GOOGLE_OAUTH_CLIENT_SECRET: SECRET, GOOGLE_ADMIN_EMAIL: 'owner-fixture@gmail.com' });
  const locked = () => assert.equal(held, true, 'Every spreadsheet operation must occur under the existing script lock');
  function makeSheet(name, cells = []) {
    const sheet = { name, cells: clone(cells), maxRows: 1000, maxColumns: 26,
      getName: () => sheet.name,
      getLastRow() { locked(); let last = sheet.cells.length; while (last && !(sheet.cells[last - 1] || []).some(v => v !== '' && v != null)) last--; return last; },
      getLastColumn() { locked(); return Math.max(0, ...sheet.cells.map(row => row.reduce((n, cell, index) => cell !== '' && cell != null ? index + 1 : n, 0))); },
      getMaxRows() { locked(); return sheet.maxRows; }, getMaxColumns() { locked(); return sheet.maxColumns; },
      deleteColumns(start, count) { locked(); sheet.maxColumns -= count; sheet.cells.forEach(row => row.splice(start - 1, count)); return sheet; },
      deleteRows(start, count) { locked(); sheet.maxRows -= count; sheet.cells.splice(start - 1, count); return sheet; },
      insertRowsAfter(_start, count) { locked(); sheet.maxRows += count; return sheet; },
      setFrozenRows() { locked(); return sheet; },
      getRange(row, column, rows = 1, columns = 1) {
        locked();
        const range = {
          getValues() { locked(); reads.push({ sheet: sheet.name, row, column, rows, columns }); return Array.from({ length: rows }, (_, r) => Array.from({ length: columns }, (_, c) => sheet.cells[row - 1 + r]?.[column - 1 + c] ?? '')); },
          getFormulas() { return range.getValues().map(items => items.map(value => typeof value === 'string' && value.startsWith('=') ? value : '')); },
          setNumberFormat(format) { locked(); assert.equal(format, '@'); return range; },
          setValues(values) {
            locked(); assert.equal(values.length, rows); assert.ok(values.every(value => value.length === columns));
            events.push({ type: 'write', sheet: sheet.name, row, column, rows, columns });
            const interrupt = failure && failure.sheet === sheet.name && (failure.column == null || failure.column === column) && (failure.row == null || failure.row === row);
            let writes = 0;
            for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
              sheet.cells[row - 1 + r] ||= [];
              sheet.cells[row - 1 + r][column - 1 + c] = values[r][c]; writes++;
              if (interrupt && writes >= failure.afterCells) { failure = null; throw Error('Private spreadsheet owner and resource-ID fixture details'); }
            }
            return range;
          }
        };
        return range;
      }
    };
    return sheet;
  }
  const workbook = {
    getSheetByName(name) { locked(); events.push({ type: 'sheet', sheet: name }); return sheets.get(name) || null; },
    insertSheet(name) { locked(); assert.equal(sheets.has(name), false); const sheet = makeSheet(name); sheets.set(name, sheet); events.push({ type: 'insert', sheet: name }); return sheet; },
    getSheets() { locked(); events.push({ type: 'sheets' }); return [...sheets.values()]; }
  };
  const RealDate = Date;
  class FixtureDate extends RealDate { constructor(...args) { super(...(args.length ? args : [clock])); } static now() { return clock; } }
  const context = vm.createContext({
    Date: FixtureDate,
    PropertiesService: { getScriptProperties: () => ({
      getProperties: () => clone(properties), getProperty: name => properties[name] ?? null,
      setProperty(name, value) { locked(); properties[name] = value; events.push({ type: 'property', name }); return this; },
      setProperties(values) { locked(); Object.assign(properties, clone(values)); events.push({ type: 'properties', names: Object.keys(values) }); return this; }
    }) },
    SpreadsheetApp: { openById(id) { locked(); assert.equal(id, properties.SPREADSHEET_ID); events.push({ type: 'open' }); return workbook; }, flush() { locked(); events.push({ type: 'flush' }); } },
    LockService: { getScriptLock: () => ({ hasLock: () => held, tryLock() { if (held) return false; held = true; events.push({ type: 'lock' }); return true; }, releaseLock() { assert.equal(held, true); held = false; events.push({ type: 'release' }); } }) },
    CacheService: { getScriptCache: () => ({ get: () => null, put() {} }) },
    Utilities: { DigestAlgorithm: { SHA_256: 'SHA_256' }, Charset: { UTF_8: 'UTF_8' },
      computeDigest: (_algorithm, value) => Array.from(crypto.createHash('sha256').update(value, 'utf8').digest()),
      getUuid: () => crypto.randomUUID(),
      newBlob: value => ({getBytes:()=>Buffer.from(value),getDataAsString:()=>Buffer.from(value).toString('utf8')}),
      gzip(blob) { return this.newBlob(require('node:zlib').gzipSync(blob.getBytes())); },
      ungzip(blob) { return this.newBlob(require('node:zlib').gunzipSync(blob.getBytes())); },
      base64DecodeWebSafe: value => Buffer.from(value,'base64url'),
      base64EncodeWebSafe: bytes => Buffer.from(bytes.map(value => (value + 256) % 256)).toString('base64url'),
    },
    UrlFetchApp: { fetch(url, options) {
      locked(); network.push({ url, options: clone(options) });
      assert.equal(url, 'https://oauth2.googleapis.com/token'); assert.equal(options.followRedirects, false); assert.equal(options.validateHttpsCertificates, true);
      assert.equal(options.payload.client_id, CLIENT); assert.equal(options.payload.client_secret, SECRET);
      assert.equal(options.payload.redirect_uri, 'https://robertvandermolen.github.io/game/admin/');
      const claims = { iss: 'https://accounts.google.com', aud: CLIENT, sub: '111111111111111111111', email: 'owner-fixture@gmail.com', email_verified: true,
        nonce, iat: Math.floor(clock / 1000), exp: Math.floor(clock / 1000) + 3600 };
      const jwt = Buffer.from('{"alg":"RS256"}').toString('base64url') + '.' + Buffer.from(JSON.stringify(claims)).toString('base64url') + '.trustedGoogleFixture';
      return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ token_type: 'Bearer', id_token: jwt, access_token: 'not-persisted-test-token' }) };
    } },
    ContentService: { MimeType: { JSON: 'application/json' }, createTextOutput(text) { return { text, setMimeType(type) { this.mimeType = type; return this; } }; } }
  });
  for (const [name, source] of SOURCES) vm.runInContext(source, context, { filename: name });
  const createdAt = new Date(clock - 86400000).toISOString();
  const org = { organizationId: crypto.randomUUID(), sport: 'softball', homeCity: 'Fictional Harbor', nickname: 'Pilots', primaryColor: '#0D2C6C', secondaryColor: '#61AEE1', logoId: 'pilots', creationStatus: 'created', createdAt };
  const states = [0, 1, 2].map(index => clone(context.SportsStorage.normalizeState({ sport: null, version: index + 3, updatedAt: createdAt, receipts: [], retainedPrivate: { marker: 'preserve-original-' + index } })));
  states[2] = clone(context.SportsStorage.normalizeState({ sport: 'softball', version: 19, updatedAt: createdAt, receipts: [], retainedPrivate: { marker: 'preserve-original-2' },
    organization: org, league: context.LeagueCore.create({ sport: 'softball', organization: org, seed: 'private-test-league-seed-only', leagueId: 'private-test-league-id-only' }) }));
  sheets.set('Games', makeSheet('Games', [['game_id', 'access_code_hash', 'enabled', 'state_json', 'retained-extra', 'retained-formula'], ...states.map((state, index) => ['league-00' + (index + 1), hash(CODES[index]), true, JSON.stringify(state), 'original-extra-' + index, '=SUM(' + index + ',2)'])]));
  const request = (action, fields = {}, requestId = crypto.randomUUID()) => ({ apiVersion: 1, action, requestId, ...fields });
  const postRequest = request => {
    const output = context.doPost({ queryString: null, postData: { type: 'text/plain;charset=UTF-8', contents: JSON.stringify(request) } });
    assert.equal(output.mimeType, 'application/json');
    const value = JSON.parse(output.text);
    assert.equal(value.apiVersion, 1); assert.equal(value.requestId, request.requestId); assert.equal(held, false);
    if (value.ok && value.data?.authorizationUrl) nonce = new URL(value.data.authorizationUrl).searchParams.get('nonce');
    return value;
  };
  const post = (action, fields = {}, requestId) => postRequest(request(action, fields, requestId));
  const login = () => {
    const state = crypto.randomBytes(32).toString('base64url'), verifier = crypto.randomBytes(32).toString('base64url');
    const started = post('admin.auth.start', { state, verifierHash: hash(verifier) });
    assert.equal(started.ok, true);
    const result = post('admin.auth.finish', { challengeId: started.data.challengeId, state, verifier, code: '4/fixture-code' });
    assert.equal(result.ok, true);
    assert.equal(result.data.method, 'google');
    return result.data.sessionToken;
  };
  const admin = (sessionToken, action, fields = {}, requestId) => post(action, { sessionToken, ...fields }, requestId);
  function jsonTab(name) {
    const data = sheets.get(name)?.cells;
    if (!data || data.length < 2) return null;
    const manifest = JSON.parse(data[0][1]);
    return JSON.parse(data.slice(1, manifest.chunks + 1).map(row => row[1]).join(''));
  }
  return { context, post, postRequest, request, login, admin, events, network, reads, properties, sheets, jsonTab,
    games: () => clone(sheets.get('Games').cells.filter(row => row.some(value => value !== '' && value != null))),
    rows: () => sheets.get('Games').cells.slice(1).filter(row => row[0]).map(row => ({ gameId: row[0], codeHash: row[1], enabled: row[2], state: JSON.parse(row[3]), extra: row.slice(4) })),
    failNextWrite: (sheet, row = 2, column = 1, afterCells = 1) => { failure = { sheet, row, column, afterCells }; },
    advance: milliseconds => { clock += milliseconds; } };
}
function target(account) { return { gameId: account.gameId, expectedVersion: account.accountVersion, expectedRecordVersion: account.recordVersion }; }
function detail(f, token, gameId) { const result = f.admin(token, 'admin.accounts.detail', { gameId }); assert.equal(result.ok, true); return result.data; }
function overview(f, token) { const result = f.admin(token, 'admin.dashboard.overview'); assert.equal(result.ok, true); return result.data; }
function create(f, token, quantity = 1) {
  const result = f.admin(token, 'admin.accounts.create', { quantity, batchId: 'legacy', expectedAdminVersion: overview(f, token).adminVersion });
  assert.equal(result.ok, true); return result.data;
}
function assertStudentProjection(record) {
  // The public tournament seed is a finishing position. No other field
  // named seed may appear, including anything in a team profile.
  const view = clone(record);
  const playoff = view.league?.playoffs;
  if (playoff) {
    for (const team of Object.values((playoff.field || playoff.preview).teams)) {
      assert.ok(Number.isInteger(team.seed) && team.seed >= 1 && team.seed <= 5);
      delete team.seed;
    }
  }
  const text = JSON.stringify(view);
  for (const forbidden of ['codeHash', 'sessionToken', 'adminToken', 'seed', 'pinnedSub', 'subjectHash', 'firstLoginAt', 'lastLoginAt', 'loginCount', 'retainedPrivate', 'instructorOnly', 'audit', 'receipts']) assert.equal(text.includes('"' + forbidden + '"'), false, forbidden);
  for (const secret of [MASTER, ...CODES, SECRET, 'private-test-league-seed-only']) assert.equal(text.includes(secret), false);
}

test('full adapter authenticates only Google, expires sessions, revokes logout and preserves original rows', () => {
  const f = fixture({ google: true }), original = f.games();
  assert.equal(f.post('admin.dashboard.overview', { sessionToken: CODES[0] }).error.code, 'AUTH_EXPIRED');
  assert.equal(f.post('admin.auth.login', { adminToken: CODES[0] }).error.code, 'AUTH');
  assert.equal(f.post('admin.auth.login', { adminToken: MASTER }).error.code, 'AUTH');
  const first = f.login();
  assert.deepEqual(f.games(), original);
  assert.equal(overview(f, first).summary.total, 3);
  const state = crypto.randomBytes(32).toString('base64url'), verifier = crypto.randomBytes(32).toString('base64url');
  const start = f.post('admin.auth.start', { state, verifierHash: hash(verifier) });
  assert.equal(start.ok, true);
  const finished = f.post('admin.auth.finish', { challengeId: start.data.challengeId, state, verifier, code: '4/fixture-code' });
  assert.equal(finished.ok, true); assert.equal(finished.data.method, 'google');
  assert.equal(f.network.length, 2);
  assert.equal(f.properties.GOOGLE_ADMIN_SUB, '111111111111111111111');
  assert.deepEqual(f.games(), original);
  const loggedOut = f.post('admin.auth.logout', { sessionToken: first });
  assert.equal(loggedOut.data.loggedOut, true);
  assert.equal(f.admin(first, 'admin.dashboard.overview').error.code, 'AUTH_EXPIRED');
  assert.equal(overview(f, finished.data.sessionToken).summary.total, 3);
  f.advance(15 * 60000);
  assert.equal(f.admin(finished.data.sessionToken, 'admin.dashboard.overview').error.code, 'AUTH_EXPIRED');
  const events = f.jsonTab('_InstructorState').audit;
  assert.ok(events.some(event => event.type === 'instructor.login'));
  assert.ok(events.some(event => event.type === 'instructor.logout'));
  assert.equal(JSON.stringify(events).includes('owner-fixture@gmail.com'), false);
  assert.equal(JSON.stringify(events).includes(SECRET), false);
  assert.deepEqual(f.games(), original);
});

test('inspection, list and student refresh do not write game data or count student logins; explicit login is idempotent', () => {
  const f = fixture(), token = f.login(), before = f.games(), writes = f.events.filter(event => event.type === 'write').length;
  const inspection = detail(f, token, 'league-003');
  assert.equal(inspection.readOnly, true); assert.equal(inspection.record.version, 19);
  assert.equal(inspection.account.historicalLoginStatus, 'unknown'); assert.equal(inspection.account.firstLoginAt, null);
  assertStudentProjection(inspection.record);
  const list = f.admin(token, 'admin.accounts.list', { query: 'Harbor', limit: 10 });
  assert.equal(list.ok, true); assert.equal(list.data.accounts.length, 1);
  const refreshed = f.post('student.get', { accessCode: CODES[2] });
  assert.equal(refreshed.ok, true); assertStudentProjection(refreshed.data.record);
  assert.equal(f.events.filter(event => event.type === 'write').length, writes);
  assert.deepEqual(f.games(), before);
  const id = crypto.randomUUID();
  assert.equal(f.post('student.login', { accessCode: CODES[2] }, id).ok, true);
  assert.equal(f.post('student.login', { accessCode: CODES[2] }, id).ok, true);
  assert.equal(f.post('student.get', { accessCode: CODES[2] }).ok, true);
  const account = detail(f, token, 'league-003').account;
  assert.equal(account.loginCount, 1); assert.equal(account.recordVersion, 19);
  assert.equal(account.firstLoginAt, '2026-12-19T12:00:00.000Z');
  assert.equal(f.post('student.logout', { accessCode: CODES[2] }).data.loggedOut, true);
  const activity = f.admin(token, 'admin.activity.list', { gameId: 'league-003', eventType: 'login', limit: 50 });
  assert.equal(activity.data.activity.length, 1);
  assert.deepEqual(f.games(), before);
});

test('auth auditing and explicit student login/logout commit metadata without reading or writing a Games image', () => {
  const f = fixture(), original = f.games(), token = f.login();
  assert.equal(f.events.filter(event => event.type === 'write' && event.sheet === 'Games').length, 0);
  assert.equal(f.reads.filter(read => read.sheet === 'Games' && read.row === 1).length, 1, 'Readiness and rows share the locked header check');
  assert.equal(f.reads.filter(read => read.sheet === 'Games' && read.row === 2).length, 1, 'Auth reuses the already locked rows');
  for (const action of ['student.login', 'student.logout']) {
    f.reads.length = 0;
    assert.equal(f.post(action, { accessCode: CODES[2] }).ok, true);
    assert.equal(f.reads.filter(read => read.sheet === 'Games' && read.row === 2).length, 1);
  }
  assert.equal(f.post('admin.auth.logout', { sessionToken: token }).ok, true);
  assert.equal(f.events.filter(event => event.type === 'write' && event.sheet === 'Games').length, 0);
  assert.deepEqual(f.games(), original);
});

test('every locked game request verifies the durable journal even when an obsolete property claims it is clean', () => {
  const f = fixture(), token = f.login();
  for (const status of [undefined, 'clean-v1', 'pending-v1', 'unknown']) {
    if (status === undefined) delete f.properties.INSTRUCTOR_JOURNAL_STATUS;
    else f.properties.INSTRUCTOR_JOURNAL_STATUS = status;
    f.reads.length = 0;
    assert.equal(f.admin(token, 'admin.dashboard.overview').ok, true);
    assert.equal(f.reads.filter(read => read.sheet === '_InstructorJournal').length, 1);
  }
});

test('Google sign-in preparation and session verification stay under the shared lock without opening private Sheets', () => {
  const f = fixture({ google: true }), token = f.login();
  f.reads.length = 0; f.events.length = 0;
  const journal = clone(f.sheets.get('_InstructorJournal').cells);
  assert.equal(f.post('admin.auth.info').ok, true);
  assert.equal(f.post('admin.auth.start', { state: crypto.randomBytes(32).toString('base64url'), verifierHash: hash('fixture-verifier') }).ok, true);
  assert.equal(f.post('admin.auth.session', { sessionToken: token }).ok, true);
  assert.equal(f.reads.length, 0);
  assert.equal(f.events.filter(event => ['open', 'sheet', 'sheets', 'write', 'insert', 'flush'].includes(event.type)).length, 0);
  assert.equal(f.events.filter(event => event.type === 'lock').length, 3);
  assert.equal(f.events.filter(event => event.type === 'release').length, 3);
  assert.deepEqual(f.sheets.get('_InstructorJournal').cells, journal);
});

test('a metadata-only redo recovers a failed activity write without touching any Games cell', () => {
  const f = fixture(), token = f.login(), original = f.games();
  const request = f.request('student.login', { accessCode: CODES[2] });
  f.failNextWrite('_InstructorState', 1, 1, 1);
  assert.equal(f.postRequest(request).error.code, 'UNAVAILABLE');
  const journal = f.jsonTab('_InstructorJournal');
  assert.equal(journal.metadataOnly, true); assert.equal(journal.image, null);
  assert.equal(JSON.stringify(journal).includes('private-test-league-seed-only'), false);
  assert.equal(f.post('student.get', { accessCode: CODES[2] }).ok, true);
  assert.equal(f.jsonTab('_InstructorJournal').complete, true);
  assert.equal(f.postRequest(request).ok, true);
  assert.equal(detail(f, token, 'league-003').account.loginCount, 1);
  assert.equal(f.events.filter(event => event.type === 'write' && event.sheet === 'Games').length, 0);
  assert.deepEqual(f.games(), original);
});

test('repository rows refresh on every lock acquisition and cannot conceal another execution write', () => {
  const f = fixture(), token = f.login();
  const first = f.context.storageService_(), second = f.context.storageService_();
  const shared = (service, action, fields = {}) => clone(service.handle(f.request(action, { sessionToken: token, ...fields })));
  assert.equal(shared(first, 'admin.dashboard.overview').data.summary.total, 3);
  const created = shared(second, 'admin.accounts.create', { quantity: 1, batchId: 'legacy', expectedAdminVersion: 0 });
  assert.equal(created.ok, true);
  assert.equal(shared(first, 'admin.dashboard.overview').data.summary.total, 4);
  const issued = created.data.issued[0];
  assert.equal(f.post('student.save', { accessCode: issued.accessCode, sport: 'soccer', expectedVersion: 0 }).ok, true);
  assert.equal(shared(first, 'admin.accounts.detail', { gameId: issued.gameId }).data.record.sport, 'soccer');
});

test('account issuance, hash-only storage, disable/reactivate, regeneration, reset and delete preserve existing students and extra columns', () => {
  const f = fixture(), token = f.login(), original = f.games(), issued = create(f, token, 2);
  assert.equal(issued.issued.length, 2);
  const [first, second] = issued.issued;
  assert.notEqual(first.accessCode, second.accessCode);
  assert.equal(f.rows().find(row => row.gameId === first.gameId).codeHash, hash(first.accessCode));
  assert.equal(f.post('student.login', { accessCode: first.accessCode }).ok, true);
  assertStudentProjection(f.post('student.get', { accessCode: first.accessCode }).data.record);
  let account = detail(f, token, first.gameId).account;
  const change = (operation, confirmation) => {
    const result = f.admin(token, 'admin.accounts.change', { operation, targets: [target(account)], confirmation });
    assert.equal(result.ok, true); if (operation !== 'delete') account = detail(f, token, first.gameId).account;
    return result.data;
  };
  change('disable'); assert.equal(f.post('student.get', { accessCode: first.accessCode }).error.code, 'AUTH');
  change('reactivate'); assert.equal(f.post('student.get', { accessCode: first.accessCode }).ok, true);
  const beforeRegenerate = f.rows().find(row => row.gameId === first.gameId).state;
  const replacement = change('regenerate', 'REGENERATE').issued[0].accessCode;
  assert.equal(f.post('student.get', { accessCode: first.accessCode }).error.code, 'AUTH');
  assert.equal(f.post('student.get', { accessCode: replacement }).ok, true);
  assert.deepEqual(f.rows().find(row => row.gameId === first.gameId).state, beforeRegenerate);
  const selected = f.post('student.save', { accessCode: replacement, sport: 'football', expectedVersion: beforeRegenerate.version });
  assert.equal(selected.ok, true); account = detail(f, token, first.gameId).account;
  change('reset', 'RESET');
  const reset = f.post('student.get', { accessCode: replacement }).data.record;
  assert.equal(reset.sport, null); assert.equal(reset.stage, 'sport-selection');
  change('delete', 'DELETE');
  assert.equal(f.post('student.get', { accessCode: replacement }).error.code, 'AUTH');
  assert.equal(f.post('student.get', { accessCode: second.accessCode }).ok, true);
  assert.deepEqual(f.games().slice(0, 4), original);
  const stored = JSON.stringify([...f.sheets.values()].filter(sheet => sheet.name !== 'Games').map(sheet => sheet.cells));
  for (const plaintext of [first.accessCode, second.accessCode, replacement]) assert.equal(stored.includes(plaintext), false, 'Codes must never enter metadata, backup, journal or receipts');
  const backups = f.admin(token, 'admin.backups.list');
  assert.ok(backups.data.backups.length >= 3);
});

test('per-account feature overrides, default restoration and global locks preserve game state and block recruiting mutations', () => {
  const f = fixture(), token = f.login(), before = f.games();
  let account = detail(f, token, 'league-003').account;
  const global = f.admin(token, 'admin.controls.get').data;
  assert.equal(f.admin(token, 'admin.controls.set', { feature: 'teamStats', enabled: true, expectedFeatureVersion: global.featureVersion }).ok, true);
  assert.equal(f.post('student.get', { accessCode: CODES[2] }).data.record.features.teamStats, false);
  assert.equal(detail(f, token, 'league-003').account.effectiveFeatures.teamStats, true);
  assert.equal(f.admin(token, 'admin.controls.set', { feature: 'teamStats', enabled: false, targets: [target(account)] }).ok, true);
  assert.equal(f.post('student.get', { accessCode: CODES[2] }).data.record.features.teamStats, false);
  account = detail(f, token, 'league-003').account;
  assert.equal(f.admin(token, 'admin.controls.set', { feature: 'teamStats', enabled: null, targets: [target(account)] }).ok, true);
  const restored = f.post('student.get', { accessCode: CODES[2] }).data.record;
  assert.equal(restored.features.teamStats, false);
  assert.equal(detail(f, token, 'league-003').account.effectiveFeatures.teamStats, true, 'default restoration preserves configured permissions');
  account = detail(f, token, 'league-003').account;
  assert.equal(f.admin(token, 'admin.controls.set', { feature: 'recruiting', enabled: false, targets: [target(account)] }).ok, true);
  const player = restored.league.candidates.find(item => item.recruitable);
  const rejected = f.post('student.league.sign', { accessCode: CODES[2], expectedVersion: restored.version, playerId: player.id });
  assert.equal(rejected.ok, false); assert.equal(rejected.error.code, 'FEATURE_LOCKED');
  assert.deepEqual(f.games(), before);
});

test('archive/restore, named batches, predestructive backups and typed bulk confirmation retain all account data', () => {
  const f = fixture(), token = f.login(), before = f.games();
  const batch = f.admin(token, 'admin.batches.create', { name: 'Spring fixture', expectedAdminVersion: overview(f, token).adminVersion });
  assert.equal(batch.ok, true);
  const issued = f.admin(token, 'admin.accounts.create', { quantity: 2, batchId: batch.data.batch.batchId, expectedAdminVersion: batch.data.adminVersion });
  assert.equal(issued.ok, true);
  let accounts = issued.data.accounts;
  const archived = f.admin(token, 'admin.accounts.change', { operation: 'archive', targets: accounts.map(target) });
  assert.equal(archived.ok, true); assert.ok(archived.data.backup);
  for (const code of issued.data.issued) assert.equal(f.post('student.get', { accessCode: code.accessCode }).error.code, 'AUTH');
  accounts = archived.data.accounts;
  const restored = f.admin(token, 'admin.accounts.change', { operation: 'restore', targets: accounts.map(target) });
  assert.equal(restored.ok, true); accounts = restored.data.accounts;
  for (const code of issued.data.issued) assert.equal(f.post('student.get', { accessCode: code.accessCode }).ok, true);
  const rejected = f.admin(token, 'admin.accounts.change', { operation: 'delete', targets: accounts.map(target), confirmation: 'DELETE' });
  assert.equal(rejected.error.code, 'CONFIRMATION_REQUIRED');
  const deleted = f.admin(token, 'admin.accounts.change', { operation: 'delete', targets: accounts.map(target), confirmation: 'DELETE 2' });
  assert.equal(deleted.ok, true); assert.ok(deleted.data.backup);
  assert.deepEqual(f.games(), before);
  const downloaded = f.admin(token, 'admin.backups.download', { backupId: deleted.data.backup.backupId });
  assert.equal(downloaded.ok, true); assert.equal(downloaded.data.snapshot.format, 'sm400-private-backup-v1');
  assert.equal(downloaded.data.snapshot.rows.length, 5);
  assert.equal(f.post('admin.backups.download', { sessionToken: CODES[0], backupId: deleted.data.backup.backupId }).error.code, 'AUTH_EXPIRED');
});

test('a durable instructor journal recovers a partial Games write before any student read and exact replay never duplicates issuance', () => {
  const f = fixture(), token = f.login(), before = f.games();
  const request = f.request('admin.accounts.create', { sessionToken: token, quantity: 2, batchId: 'legacy', expectedAdminVersion: overview(f, token).adminVersion });
  f.failNextWrite('Games', 2, 1, 20);
  const failed = f.postRequest(request);
  assert.equal(failed.ok, false); assert.equal(failed.error.code, 'UNAVAILABLE'); assert.equal(failed.error.retryable, true);
  assert.equal(JSON.stringify(failed).includes('Private spreadsheet'), false);
  assert.equal(f.jsonTab('_InstructorJournal').complete, undefined);
  f.properties.INSTRUCTOR_JOURNAL_STATUS = 'clean-v1';
  const restored = f.post('student.get', { accessCode: CODES[2] });
  assert.equal(restored.ok, true); assert.equal(restored.data.record.version, 19);
  assert.equal(f.rows().length, 5);
  assert.equal(f.jsonTab('_InstructorJournal').complete, true);
  const replay = f.postRequest(request);
  assert.equal(replay.ok, true); assert.equal(replay.data.replayed, true);
  assert.deepEqual(replay.data.issued, []); assert.equal(replay.data.codesUnavailable, true);
  assert.equal(f.rows().length, 5);
  assert.deepEqual(f.games().slice(0, 4), before);
  const ids = replay.data.affectedIds;
  assert.equal(new Set(ids).size, 2);
  const events = f.jsonTab('_InstructorState').audit.filter(event => event.requestId === request.requestId);
  assert.equal(events.length, 1);
});

test('recovery completes metadata and feature updates after metadata fails, without rewriting the Games image', () => {
  const f = fixture(), token = f.login(), before = f.games();
  const controls = f.admin(token, 'admin.controls.get').data;
  const request = f.request('admin.controls.set', { sessionToken: token, feature: 'teamStats', enabled: true, expectedFeatureVersion: controls.featureVersion });
  f.failNextWrite('_InstructorState', 1, 1, 1);
  assert.equal(f.postRequest(request).error.code, 'UNAVAILABLE');
  const read = f.post('student.get', { accessCode: CODES[2] });
  assert.equal(read.ok, true); assert.equal(read.data.record.features.teamStats, false);
  assert.equal(f.admin(token, 'admin.controls.get').data.features.teamStats, true);
  assert.equal(f.jsonTab('_InstructorJournal').complete, true);
  assert.equal(f.events.filter(event => event.type === 'write' && event.sheet === 'Games').length, 0);
  assert.equal(f.postRequest(request).data.replayed, true);
  assert.deepEqual(f.games(), before);
});

test('account and record concurrency counters reject stale administrative changes without losing newer student progress', () => {
  const f = fixture(), token = f.login(), original = detail(f, token, 'league-001').account;
  assert.equal(f.post('student.save', { accessCode: CODES[0], sport: 'soccer', expectedVersion: original.recordVersion }).ok, true);
  const stale = f.admin(token, 'admin.accounts.change', { operation: 'reset', targets: [target(original)], confirmation: 'RESET' });
  assert.equal(stale.error.code, 'CONFLICT');
  const record = f.post('student.get', { accessCode: CODES[0] }).data.record;
  assert.equal(record.sport, 'soccer'); assert.equal(record.version, original.recordVersion + 1);
  assert.equal(f.rows()[0].extra[0], 'original-extra-0');
  const privateBefore = f.rows()[2];
  assert.equal(privateBefore.state.retainedPrivate.marker, 'preserve-original-2');
});

test('malformed media, query credentials and arbitrary admin payloads fail closed with sanitized JSON responses', () => {
  const f = fixture(), token = f.login(), exchanges = f.network.length;
  const query = f.context.doPost({ queryString: 'token=not-a-real-token', postData: { type: 'text/plain', contents: '{}' } });
  assert.equal(query.mimeType, 'application/json'); assert.equal(JSON.parse(query.text).error.code, 'VALIDATION');
  const media = f.context.doPost({ queryString: null, postData: { type: 'application/x-www-form-urlencoded', contents: 'adminToken=not-a-real-token' } });
  assert.equal(JSON.parse(media.text).error.code, 'VALIDATION');
  assert.equal(JSON.parse(f.context.doGet().text).error.code, 'VALIDATION');
  const forged = f.admin(token, 'admin.accounts.detail', { gameId: 'league-003', raw: true });
  assert.equal(forged.error.code, 'VALIDATION');
  const publicRead = f.post('student.get', { accessCode: CODES[2] });
  assertStudentProjection(publicRead.data.record);
  assert.equal(f.network.length, exchanges, 'Malformed and student requests do not trigger another mocked Google exchange');
});

test('private Google bootstrap writes credentials only to Script Properties once and rejects student or future setup attempts', () => {
  const f = fixture({ google: false }), original = f.games();
  const fields = { adminToken: MASTER, clientId: CLIENT, clientSecret: SECRET, ownerEmail: 'owner-fixture@gmail.com' };
  const denied = f.post('admin.auth.setupGoogle', { ...fields, adminToken: CODES[0] });
  assert.equal(denied.ok, false); assert.equal(denied.error.code, 'AUTH');
  assert.equal(f.properties.GOOGLE_OAUTH_CLIENT_SECRET, undefined);
  const result = f.post('admin.auth.setupGoogle', fields);
  assert.equal(result.ok, true); assert.deepEqual(result.data, { configured: true });
  assert.equal(f.properties.GOOGLE_OAUTH_CLIENT_ID, CLIENT);
  assert.equal(f.properties.GOOGLE_OAUTH_CLIENT_SECRET, SECRET);
  assert.equal(f.properties.GOOGLE_ADMIN_EMAIL, 'owner-fixture@gmail.com');
  assert.equal(f.properties.GOOGLE_OAUTH_SETUP_DONE, 'true');
  assert.equal(f.properties.INSTRUCTOR_AUTH_STATE, undefined, 'Setup does not create a session or auth-state receipt');
  assert.equal(f.post('admin.auth.info').data.googleConfigured, true);
  assert.deepEqual(f.games(), original);
  const persisted = JSON.stringify([...f.sheets.values()].map(sheet => sheet.cells));
  for (const credential of [MASTER, SECRET, 'owner-fixture@gmail.com']) {
    assert.equal(JSON.stringify(result).includes(credential), false);
    assert.equal(persisted.includes(credential), false, 'No secret or owner email belongs in the game, metadata, journal or audit');
  }
  assert.equal(f.jsonTab('_InstructorState').audit.filter(event => event.type === 'instructor.auth-configured').length, 1);
  assert.equal(f.post('admin.auth.setupGoogle', fields).error.code, 'ALREADY_CONFIGURED');
  assert.equal(f.post('admin.auth.setupGoogle', { ...fields, ownerEmail: 'someone-else@gmail.com' }).error.code, 'ALREADY_CONFIGURED');
  assert.equal(f.events.filter(event => event.type === 'properties').length, 1);
  delete f.properties.GOOGLE_OAUTH_CLIENT_ID;
  assert.equal(f.post('admin.auth.setupGoogle', fields).error.code, 'ALREADY_CONFIGURED', 'An incomplete config cannot bypass the permanent setup marker');
});

test('two pre-lock setup snapshots cannot overwrite the Google owner or client after the first setup commits', () => {
  const f = fixture({ google: false });
  // Both services capture unconfigured initialProperties before either holds
  // the lock, matching two concurrent Apps Script executions.
  const first = f.context.storageService_(), second = f.context.storageService_();
  const fields = { adminToken: MASTER, clientId: CLIENT, clientSecret: SECRET, ownerEmail: 'owner-fixture@gmail.com' };
  assert.equal(clone(first.handle(f.request('admin.auth.setupGoogle', fields))).ok, true);
  const alternative = { ...fields, clientId: '222222222222-another_client.apps.googleusercontent.com', clientSecret: SECRET + '-different', ownerEmail: 'someone-else@gmail.com' };
  const denied = clone(second.handle(f.request('admin.auth.setupGoogle', alternative)));
  assert.equal(denied.ok, false); assert.equal(denied.error.code, 'ALREADY_CONFIGURED');
  assert.equal(f.properties.GOOGLE_OAUTH_CLIENT_ID, CLIENT); assert.equal(f.properties.GOOGLE_OAUTH_CLIENT_SECRET, SECRET);
  assert.equal(f.properties.GOOGLE_ADMIN_EMAIL, fields.ownerEmail);
  assert.equal(f.events.filter(event => event.type === 'properties').length, 1);
});

test('weekly access gates backend student projections and saves while instructor progress remains read-only', () => {
  const f = fixture(), token = f.login();
  const oldGames = f.games();
  let inspected = detail(f, token, 'league-003');
  assert.equal(inspected.account.effectiveWeeks.week2, false);
  assert.equal(inspected.record.league.lineup, null);
  let changed = f.admin(token, 'admin.controls.set', { week: 'week2', enabled: true, targets: [target(inspected.account)] });
  assert.equal(changed.ok, true); assert.deepEqual(f.games(), oldGames);
  let record = f.post('student.get', { accessCode: CODES[2] }).data.record;
  assert.equal(record.weeks.week2, true, 'instructor unlock stays independent');
  assert.equal(record.features.startingLineup, false, 'student access waits for Week 1 completion');
  assert.equal(record.progression.behind, true);
  while (!record.league.complete) {
    const candidate = record.league.candidates.find(player => player.recruitable);
    const result = f.post('student.league.sign', { accessCode: CODES[2], expectedVersion: record.version, playerId: candidate.id });
    assert.equal(result.ok, true, JSON.stringify(result)); record = result.data.record;
  }
  assert.equal(record.features.startingLineup, true);
  const decisions = [], used = new Set();
  for (const slot of record.league.lineupConfig.slots) {
    const eligible = record.league.roster.filter(p => slot.positions.includes(p.position));
    const starter = eligible.find(p => !used.has(p.id));
    const alternative = eligible.find(p => p.id !== starter?.id);
    if (!starter || !alternative) continue;
    const rate = record.league.rates.find(r => starter.rateValues[r.id]?.value != null && alternative.rateValues[r.id]?.value != null);
    if (!rate) continue;
    used.add(starter.id); decisions.push({ slotId: slot.id, starterId: starter.id, alternativeId: alternative.id, rateId: rate.id });
    if (decisions.length === 3) break;
  }
  assert.equal(decisions.length, 3);
  const fields = { accessCode: CODES[2], expectedVersion: record.version, decisions, confirmed: true };
  const saved = f.post('student.league.lineup', fields);
  assert.equal(saved.ok, true, JSON.stringify(saved));
  inspected = detail(f, token, 'league-003');
  assert.equal(inspected.account.lineupProgress, 3); assert.equal(inspected.account.lineupConfirmed, true);
  assert.equal(inspected.progress.lineup.decisions.length, 3);
  assert.equal(inspected.progress.lineup.confirmed, true);
  assert.ok(inspected.progress.lineup.decisions.every(d => d.starter.numerator !== undefined && d.alternative.denominator !== undefined));
  changed = f.admin(token, 'admin.controls.set', { week: 'week2', enabled: false, targets: [target(inspected.account)] });
  assert.equal(changed.ok, true);
  const beforeRead = f.games(), countBefore = detail(f, token, 'league-003').account.loginCount;
  inspected = detail(f, token, 'league-003');
  assert.equal(inspected.record.league.lineup, null); assert.equal(inspected.progress.lineup.decisions.length, 3);
  assert.equal(inspected.account.loginCount, countBefore); assert.deepEqual(f.games(), beforeRead);
  const blocked = f.post('student.league.lineup', { ...fields, expectedVersion: saved.data.record.version });
  assert.equal(blocked.error.code, 'FEATURE_LOCKED');
  assert.deepEqual(f.games(), beforeRead);
});

test('completed recruiting closes only the student projection while instructor history remains complete and read-only', () => {
  const f = fixture(), token = f.login();
  let record = f.post('student.get', { accessCode: CODES[2] }).data.record;
  while (!record.league.complete) {
    const candidate = record.league.candidates.find(player => player.recruitable);
    assert.ok(candidate);
    const result = f.post('student.league.sign', { accessCode: CODES[2], expectedVersion: record.version, playerId: candidate.id });
    assert.equal(result.ok, true, JSON.stringify(result)); record = result.data.record;
  }
  const priorDetail = detail(f, token, 'league-003'), games = f.games();
  const signedIds = priorDetail.progress.signedRecruits.map(player => player.id);
  const historical = clone(priorDetail.progress.recruitingHistory), logins = priorDetail.account.loginCount;
  assert.equal(historical.length, 16); assert.equal(signedIds.length, 5);
  assert.equal(historical.filter(entry => entry.discretionary).length, 1);
  assert.ok(priorDetail.record.league.candidates.length > 0);
  const changed = f.admin(token, 'admin.controls.set', { week: 'week2', enabled: true, targets: [target(priorDetail.account)] });
  assert.equal(changed.ok, true, JSON.stringify(changed));
  assert.deepEqual(f.games(), games, 'unlocking a week does not rewrite any game');
  const beforeReadWrites = f.events.filter(event => event.type === 'write').length;
  const student = f.post('student.get', { accessCode: CODES[2] });
  assert.equal(student.ok, true);
  assertStudentProjection(student.data.record);
  assert.deepEqual(student.data.record.league.candidates, []);
  assert.deepEqual(student.data.record.league.shortlistIds, []);
  assert.equal(student.data.record.league.recruitingHistory, undefined);
  const inspected = detail(f, token, 'league-003');
  assert.equal(inspected.account.effectiveWeeks.week1, true); assert.equal(inspected.account.effectiveWeeks.week2, true);
  assert.deepEqual(inspected.record.league.candidates, [], 'read-only student preview follows the same closure');
  assert.deepEqual(inspected.progress.recruitingHistory, historical, 'authorized instructor inspection keeps original recruiting history');
  assert.deepEqual(inspected.progress.signedRecruits.map(player => player.id), signedIds);
  assert.ok(inspected.record.league.roster.every(player => player.report.strengths.length > 0), 'owned-player scouting remains available');
  assert.equal(inspected.account.loginCount, logins);
  assert.equal(f.events.filter(event => event.type === 'write').length, beforeReadWrites);
  assert.deepEqual(f.games(), games);
});

test('sequential progression preserves legacy out-of-order lineup decisions privately and instructor inspection never advances the student', () => {
  const f = fixture(), token = f.login();
  const cells = f.sheets.get('Games').cells;
  const rawState = JSON.parse(cells[3][3]);
  const league = f.context.LeagueCore.project(rawState.league, rawState.organization), decisions = [], used = new Set();
  for (const slot of f.context.Week2Core.lineupConfig(league.sportKey).slots) {
    const eligible = league.roster.filter(p => slot.positions.includes(p.position));
    const starter = eligible.find(p => !used.has(p.id)), alternative = eligible.find(p => p.id !== starter?.id);
    if (!starter || !alternative) continue;
    const rate = f.context.Week2Core.catalog(league.sportKey).find(r => f.context.Week2Core.calculate(starter, r)?.value != null && f.context.Week2Core.calculate(alternative, r)?.value != null);
    if (!rate) continue;
    used.add(starter.id); decisions.push({ slotId: slot.id, starterId: starter.id, alternativeId: alternative.id, rateId: rate.id });
    if (decisions.length === 3) break;
  }
  assert.equal(decisions.length, 3);
  rawState.league.week2 = f.context.Week2Core.save(league, null, { decisions, confirm: true, recordedAt: '2026-12-19T12:00:00.000Z' });
  cells[3][3] = JSON.stringify(rawState); // A pre-existing legacy save, never an API bypass.
  const account = detail(f, token, 'league-003').account;
  assert.equal(f.admin(token, 'admin.controls.set', { week: 'week2', enabled: true, targets: [target(account)] }).ok, true);
  const games = f.games(), before = detail(f, token, 'league-003').account.loginCount;
  const inspected = detail(f, token, 'league-003');
  assert.equal(inspected.account.effectiveWeeks.week2, true, 'configured unlock is preserved');
  assert.equal(inspected.account.availableWeeks.week2, false, 'actual student availability obeys earlier work');
  assert.equal(inspected.account.progression.completedWeeks.week2, true, 'legacy saved completion is factual');
  assert.equal(inspected.record.features.startingLineup, false); assert.equal(inspected.record.league.lineup, null);
  assert.equal(inspected.progress.lineup.confirmed, true); assert.equal(inspected.progress.lineup.decisions.length, 3);
  const student = f.post('student.get', { accessCode: CODES[2] }).data.record;
  assert.equal(student.progression.currentWeek, 'week1'); assert.equal(student.progression.behind, true);
  assert.equal(student.league.lineup, null); assert.deepEqual(student.league.rates, []);
  assertStudentProjection(student);
  assert.equal(f.post('student.league.lineup', { accessCode: CODES[2], expectedVersion: student.version, decisions: [], confirmed: false }).error.code, 'FEATURE_LOCKED');
  assert.equal(detail(f, token, 'league-003').account.loginCount, before); assert.deepEqual(f.games(), games);
});

test('Week 4 uses the shared journal for report saves and never rewrites Games on class or league access changes', () => {
  const { fixture: board, selection } = require('./fixtures/board.cjs');
  const f = fixture(), token = f.login();
  const game = f.sheets.get('Games').cells[3], state = JSON.parse(game[3]);
  state.league = board('softball', { branding: state.organization }).state;
  game[3] = JSON.stringify(state);
  const original = f.games();
  const controls = f.admin(token, 'admin.controls.get').data;
  assert.equal(controls.weeks.week4, false);
  const opened = f.admin(token, 'admin.controls.set', { week: 'week4', enabled: true, expectedFeatureVersion: controls.featureVersion });
  assert.equal(opened.ok, true);
  const record = f.post('student.get', { accessCode: CODES[2] }).data.record;
  assert.equal(record.features.boardReports, true);
  assert.equal(record.league.season, undefined, 'an earlier relock keeps the full season private');
  assert.equal(record.league.lineup, null);
  assert.ok(record.league.boardReports.meeting1.evidence);
  assertStudentProjection(record);
  assert.deepEqual(original, f.games());
  assert.equal(f.events.filter(event => event.type === 'write' && event.sheet === 'Games').length, 0);
  const save = f.request('student.league.boardReport', { accessCode: CODES[2], expectedVersion: record.version,
    meeting: 'meeting1', confirmed: true, selection: selection(record.league.boardReports.meeting1.evidence) });
  f.failNextWrite('_InstructorState', 1, 1, 1);
  assert.equal(f.postRequest(save).error.code, 'UNAVAILABLE');
  assert.notEqual(f.jsonTab('_InstructorJournal').complete, true);
  const replay = f.postRequest(save);
  assert.equal(replay.ok, true); assert.equal(replay.data.replayed, true);
  assert.equal(replay.data.record.version, record.version + 1);
  assert.equal(f.jsonTab('_InstructorJournal').complete, true);
  assert.equal(f.jsonTab('_InstructorState').audit.filter(event => event.type === 'board-report-confirmed').length, 1);
  assert.deepEqual(f.games().slice(0, 3), original.slice(0, 3));
  const after = f.games(), gameWrites = () => f.events.filter(event => event.type === 'write' && event.sheet === 'Games').length;
  const count = gameWrites();
  const inspected = detail(f, token, 'league-003');
  const closed = f.admin(token, 'admin.controls.set', { week: 'week4', enabled: false, targets: [target(inspected.account)] });
  assert.equal(closed.ok, true);
  const locked = detail(f, token, 'league-003');
  assert.equal(locked.account.boardReportConfirmed, true);
  assert.equal(locked.account.loginCount, 0);
  assert.equal(locked.record.league.boardReports, undefined);
  assert.deepEqual(locked.progress.boardReports.meeting1.confirmed, replay.data.record.league.boardReports.meeting1.confirmed);
  assert.equal(f.admin(CODES[2], 'admin.accounts.detail', { gameId: 'league-003' }).error.code, 'AUTH_EXPIRED');
  assert.equal(gameWrites(), count);
  assert.deepEqual(f.games(), after);
});

for (const week of [4, 8]) test('Week ' + week + ' v2 report survives interrupted start and confirmation, backup and reset', () => {
  const { ready, save, pick } = require('./fixtures/meetings.cjs');
  const f = fixture(), token = f.login(), sheet = f.sheets.get('Games');
  const old = sheet.cells[3], state = JSON.parse(old[3]), extras = old.slice(4);
  const key = 'week' + week, meeting = week === 4 ? 'meeting1' : 'meeting2';
  const archive = week === 4 ? 'briefing1' : 'meeting2';
  const event = week === 4 ? 'board-report' : 'board-followup';
  state.sport = state.organization.sport = week === 4 ? 'softball' : 'football';
  const input = ready(state.sport, week, { branding: state.organization });
  if (week === 8) {
    // Keep a legacy confirmation and a redesigned Week 4 report alongside
    // the full coached season during the second meeting's transactions.
    const first = save(input, 4);
    save(input, 4, pick(first.bank), true);
  }
  state.league = input.state;
  const row = sheet.cells[3] = clone(f.context.gameCells_({
    gameId: old[0], codeHash: old[1], enabled: old[2], state
  }, extras, 6));
  const readStored = () => clone(f.context.readGameState_(row));
  const read = () => f.post('student.get', { accessCode: CODES[2] }).data.record;
  const brief = record => record.league.boardReports[meeting].brief;
  const req = (version, selection, confirmed = false) => f.request('student.league.boardReport', {
    accessCode: CODES[2], expectedVersion: version, meeting, selection, confirmed
  });
  function control(enabled) {
    const account = detail(f, token, old[0]).account;
    const result = f.admin(token, 'admin.controls.set', { week:key, enabled, targets:[target(account)] });
    assert.equal(result.ok, true, JSON.stringify(result.error));
  }
  function interrupt(request, duringRow) {
    if (duringRow) f.failNextWrite('Games', 2, 1, 2 * row.length + 7);
    else f.failNextWrite('_InstructorState', 1, 1, 1);
    const failure = f.postRequest(request);
    assert.equal(failure.error?.code, 'UNAVAILABLE', JSON.stringify(failure.error));
    if (duringRow) assert.throws(readStored, /Incomplete game history/, 'partial row cannot pass its checksum');
    const journal = f.jsonTab('_InstructorJournal');
    assert.equal(journal.requestId, request.requestId);
    assert.notEqual(journal.complete, true);
    assert.ok(!JSON.stringify(journal).includes(CODES[2]));
    const durable = clone(f.context.readGameState_(journal.image.values[2]));
    assert.equal(durable.receipts.filter(r => r.requestId === request.requestId).length, 1);
    const recovered = read();
    assert.equal(f.jsonTab('_InstructorJournal').complete, true);
    assert.deepEqual(readStored(), durable);
    assert.equal(recovered.version, request.expectedVersion + 1);
    assert.deepEqual(brief(recovered).bank, durable.league.boardReports[archive].bank);
    const after = f.games(), replay = f.postRequest(request);
    assert.equal(replay.data.replayed, true);
    assert.deepEqual(replay.data.record, recovered);
    assert.deepEqual(f.games(), after);
    assertStudentProjection(recovered);
    assert.deepEqual(row.slice(4,6), extras);
    assert.ok(row.every(cell => String(cell).length < 49000));
    assert.ok(JSON.parse(row[3]).count >= 2);
    return recovered;
  }
  const before = f.games(), start = req(state.version, {version:2, start:true});
  assert.equal(f.postRequest(start).error.code, 'FEATURE_LOCKED');
  control(true);
  assert.equal(brief(read()).bank, null);
  assert.deepEqual(f.games(), before, 'opening the week or inspecting the report cannot assign a story');
  const started = interrupt(start, false), { bank } = brief(started);
  assert.deepEqual(Object.keys(started.league.boardReports), [meeting]);
  assert.equal(started.progression.completedWeeks[key], false);
  const choices = pick(bank);
  const draft = f.postRequest(req(started.version, {version:2, choices}));
  assert.equal(draft.ok, true, JSON.stringify(draft.error));
  assert.deepEqual(brief(draft.data.record).draft.choices, choices);
  const confirm = req(draft.data.record.version, {version:2, choices}, true);
  const concurrent = req(confirm.expectedVersion, {version:2, choices:pick(bank,1)});
  const confirmed = interrupt(confirm, true);
  assert.equal(confirmed.progression.completedWeeks[key], true);
  assert.deepEqual(brief(confirmed).bank, bank);
  assert.deepEqual(brief(confirmed).confirmed.choices, choices);
  assert.equal(brief(confirmed).draft, null);
  assert.equal(f.postRequest(concurrent).error.code, 'CONFLICT');
  const audit = f.jsonTab('_InstructorState').audit;
  assert.equal(audit.filter(a => a.type === event + '-saved').length, 2, 'one start, one draft');
  assert.equal(audit.filter(a => a.type === event + '-confirmed').length, 1);
  const after = f.games(), done = readStored();
  control(false);
  const locked = detail(f, token, old[0]);
  assert.equal(locked.account.loginCount, 0);
  assert.equal(locked.record.league.boardReports, undefined);
  assert.deepEqual(locked.progress.boardReports[meeting].brief, brief(confirmed));
  assert.equal(read().league.boardReports, undefined);
  assert.deepEqual(f.games(), after);
  control(true);
  const reset = f.admin(token, 'admin.accounts.resetWeek', { target:target(detail(f,token,old[0]).account),
    week:key, confirmation:'RESET WEEK ' + week });
  assert.equal(reset.ok, true, JSON.stringify(reset.error));
  const snapshot = f.admin(token, 'admin.backups.download', {backupId:reset.data.backup.backupId}).data.snapshot;
  assert.deepEqual(snapshot.rows[2].state, done);
  assert.deepEqual(clone(f.context.readGameState_(snapshot.gamesImage.values[2])), done);
  assert.deepEqual(readStored().league, state.league, 'earlier decisions, games and editions remain unchanged');
  assert.deepEqual(readStored().retainedPrivate, state.retainedPrivate);
  assert.ok(row.slice(6 + (JSON.parse(row[3]).count || 0)).every(cell => cell === ''));
  assert.deepEqual(f.games().slice(0,3).map(r => r.slice(0,6)), before.slice(0,3).map(r => r.slice(0,6)));
  assert.equal(f.postRequest(confirm).error.code, 'CONFLICT');
  assert.equal(f.postRequest(start).error.code, 'CONFLICT');
});

test('segmented saves preserve unknown columns, reject damage and remain bounded even with Unicode at a split', () => {
  const f = fixture(), base = { gameId: 'league-003', codeHash: hash(CODES[2]), enabled: true };
  const state = { x: 'x'.repeat(39993) + '🏀' + '=1+1'.repeat(14000) };
  const cells = clone(f.context.gameCells_({ ...base, state }, ['extra', '=SUM(1,2)'], 6));
  assert.equal(JSON.parse(cells[3]).format, 'sm400-segments-v1');
  assert.deepEqual(cells.slice(4, 6), ['extra', '=SUM(1,2)']);
  assert.ok(cells.slice(6).every(part => part.length < 49000 && /^sm400:\d+:/.test(part) && !/[\uD800-\uDBFF]$/.test(part)));
  assert.deepEqual(clone(f.context.readGameState_(cells)), state);
  for (const tampered of [cells.slice(0, -1), [...cells.slice(0, 6), ...cells.slice(6).reverse()],
    ['league-002', ...cells.slice(1)], [...cells.slice(0, -1), cells.at(-1).slice(0, -1) + 'z']]) {
    assert.throws(() => f.context.readGameState_(tampered));
  }
  assert.throws(() => f.context.gameCells_({ ...base, state: { x: '1'.repeat(480000) } }), e => e.storageCode === 'CAPACITY');
});

test('journal replays an interrupted segmented Week 5 row, private backup reassembles it, and reset clears the tail', () => {
  const { fixture: board, selection, at } = require('./fixtures/board.cjs');
  const f = fixture(), token = f.login(), sheet = f.sheets.get('Games');
  const row = sheet.cells[3], state = JSON.parse(row[3]);
  const org = { ...state.organization, sport: 'football' };
  const saved = board('football', { branding: org, fullHistory: true });
  state.sport = 'football'; state.organization = org;
  state.league = f.context.LeagueCore.apply(saved.state, org, { type: 'boardReport', meetingId: 'meeting1',
    selection: selection(saved.evidence), confirm: true, recordedAt: at });
  // Match an older, near-capacity record with retained private metadata.
  state.retainedPrivate.history = 'x'.repeat(48500 - JSON.stringify(state).length);
  row[3] = JSON.stringify(state);
  assert.ok(row[3].length < 49000);
  const extras = row.slice(4), earlier = clone(state.league);
  const settings = f.admin(token, 'admin.controls.get').data;
  assert.equal(settings.weeks.week5, false);
  const opened = f.admin(token, 'admin.controls.set', { week: 'week5', enabled: true, expectedFeatureVersion: settings.featureVersion });
  assert.equal(opened.ok, true);
  const request = f.request('student.league.pollAdvance', { accessCode: CODES[2], expectedVersion: state.version, checkpoint: 'opening' });
  f.failNextWrite('Games', 2, 1, 2 * 8 + 7);
  assert.equal(f.postRequest(request).error.code, 'UNAVAILABLE');
  assert.equal(f.jsonTab('_InstructorJournal').complete, undefined);
  const retry = f.postRequest(request);
  assert.equal(retry.ok, true);
  assert.equal(retry.data.replayed, true);
  const record = retry.data.record;
  assert.equal(record.version, state.version + 1);
  assert.equal(record.league.poll.completedGames, 7);
  assert.equal(JSON.parse(row[3]).count, 2);
  assert.ok(JSON.parse(row[3]).length > 50000);
  assert.deepEqual(row.slice(4, 6), extras);
  assert.ok(row.every(cell => String(cell).length < 49000));
  const order = record.league.poll.teams.map(team => team.id);
  const vote = f.request('student.league.ballot', { accessCode: CODES[2], expectedVersion: record.version, order,
    evidenceId: record.league.poll.evidence.find(item => item.teamId === order[0]).id, confirmed: true });
  f.failNextWrite('_InstructorState', 1, 1, 1);
  assert.equal(f.postRequest(vote).error.code, 'UNAVAILABLE');
  const confirmed = f.postRequest(vote);
  assert.equal(confirmed.data.replayed, true);
  assert.equal(confirmed.data.record.league.poll.editions.length, 1);
  const night = f.post('student.league.pollAdvance', { accessCode: CODES[2], expectedVersion: record.version + 1, checkpoint: 'nightOff' });
  assert.equal(night.data.record.league.poll.editions.length, 2);
  const inspected = detail(f, token, 'league-003');
  const reset = f.admin(token, 'admin.accounts.resetWeek', { target: target(inspected.account), week: 'week5', confirmation: 'RESET WEEK 5' });
  assert.equal(reset.ok, true, JSON.stringify(reset.error));
  const snapshot = f.admin(token, 'admin.backups.download', { backupId: reset.data.backup.backupId }).data.snapshot;
  const copy = snapshot.rows.find(item => item.gameId === 'league-003');
  assert.equal(copy.state.league.poll.editions.length, 2);
  assert.deepEqual(clone(f.context.readGameState_(snapshot.gamesImage.values[2])), copy.state);
  assert.deepEqual(JSON.parse(row[3]).league, earlier);
  assert.deepEqual(row.slice(4, 6), extras);
  assert.ok(row.slice(6).every(cell => cell === ''));
  assert.equal(f.postRequest(vote).error.code, 'CONFLICT');
  assert.equal(f.postRequest(request).error.code, 'CONFLICT');
});

test('Week 7 journal restores interrupted calls and a final before any read, keeping all segments through backup and reset', () => {
  const { coachFixture } = require('./fixtures/coach.cjs');
  const f = fixture(), token = f.login(), sheet = f.sheets.get('Games');
  const old = sheet.cells[3], state = JSON.parse(old[3]), extras = old.slice(4);
  state.sport = state.organization.sport = 'football';
  const initial = coachFixture(state.sport, { branding: state.organization, fullHistory: true }).state;
  state.league = initial;
  const row = sheet.cells[3] = clone(f.context.gameCells_({
    gameId: old[0], codeHash: old[1], enabled: old[2], state
  }, extras, 6));
  const prior = f.games().slice(0, 3);
  const settings = f.admin(token, 'admin.controls.get').data;
  assert.equal(settings.weeks.week7, false);
  assert.equal(f.admin(token, 'admin.controls.set', { week: 'week7', enabled: true,
    expectedFeatureVersion: settings.featureVersion }).ok, true);
  const read = () => f.post('student.get', { accessCode: CODES[2] }).data.record;
  let record = read();
  function submit(change, interrupt) {
    const req = f.request('student.league.coach', { accessCode: CODES[2], expectedVersion: record.version, change });
    if (interrupt) {
      if (interrupt === 'Games') f.failNextWrite('Games', 4, 1, 5);
      else f.failNextWrite(interrupt, 1, 1, 1);
      assert.equal(f.postRequest(req).error.code, 'UNAVAILABLE');
      const journal = f.jsonTab('_InstructorJournal');
      assert.equal(journal.requestId, req.requestId);
      assert.notEqual(journal.complete, true);
      assert.equal(journal.schemaVersion, 2);
      assert.equal(journal.image.rowIndex, 4);
      assert.equal(journal.image.values.length, 1);
      const durable = clone(f.context.readGameState_(journal.image.values[0]));
      const recovered = read();
      assert.equal(f.jsonTab('_InstructorJournal').complete, true);
      assert.deepEqual(clone(f.context.readGameState_(row)), durable);
      const replay = f.postRequest(req);
      assert.equal(replay.data.replayed, true);
      assert.deepEqual(replay.data.record, recovered);
      assert.equal(recovered.version, record.version + 1);
      record = recovered;
    } else {
      const res = f.postRequest(req);
      assert.equal(res.ok, true, JSON.stringify(res.error));
      record = res.data.record;
    }
    assert.deepEqual(row.slice(4, 6), extras);
    assert.ok(row.every(cell => String(cell).length < 49000));
    return req;
  }
  submit({ stage: 'pregame', step: 'start', starterIds: record.league.coach.starterIds });
  for (let index = 0; index < 8; index++) {
    const optionId = record.league.coach.game.pending.options[0].id;
    submit({ stage: 'call', step: 'choose', index, eventIndex:index, optionId }, index === 1 && 'Games');
    assert.equal(record.league.coach.game.calls.length, index + 1);
  }
  submit({ stage: 'call', step: 'delegate', scope:'game', plan:1, watch:false, index:8, eventIndex:8, frequency: 0, returnClose: false });
  const finish = submit({ stage: 'finish', step: 'finish' }, '_InstructorState');
  const { practice } = require('./fixtures/film.cjs');
  const film = record.league.coach.film;
  const review = submit(practice(film, film.clips.find(c => c.owner === 'staff'), 1), 'Games');
  assert.equal(record.progression.completedWeeks.week7, true);
  assertStudentProjection(record);
  const done = clone(f.context.readGameState_(row));
  assert.equal(done.league.poll.editions.length, 5);
  assert.deepEqual(done.league.coach.review, record.league.coach.review);
  assert.equal(done.league.coach.review.minutes, 30);
  assert.deepEqual(done.league.coach.review.clips, film.clips);
  assert.equal(done.league.coach.review.emphasisId, review.change.emphasisId);
  const compressed = JSON.parse(row[3]);
  assert.equal(compressed.format, 'sm400-segments-v2');
  assert.ok(compressed.count >= 1 && compressed.length < compressed.original);
  assert.equal(compressed.original, JSON.stringify(done).length);
  const corrupt = clone(row);
  corrupt[compressed.start] += 'x';
  assert.throws(() => f.context.readGameState_(corrupt));
  const inspected = detail(f, token, 'league-003');
  assert.deepEqual(inspected.progress.coach, record.league.coach);
  const reset = f.admin(token, 'admin.accounts.resetWeek', { target: target(inspected.account), week: 'week7',
    confirmation: 'RESET WEEK 7' });
  assert.equal(reset.ok, true, JSON.stringify(reset.error));
  const snapshot = f.admin(token, 'admin.backups.download', { backupId: reset.data.backup.backupId }).data.snapshot;
  assert.deepEqual(clone(f.context.readGameState_(snapshot.gamesImage.values[2])), done);
  assert.deepEqual(snapshot.rows[2].state, done);
  assert.deepEqual(clone(f.context.readGameState_(row)).league, initial);
  assert.ok(row.slice(6 + JSON.parse(row[3]).count).every(cell => cell === ''));
  assert.deepEqual(f.games().slice(0, 3).map(r => r.slice(0, 6)), prior);
  assert.equal(f.postRequest(finish).error.code, 'CONFLICT');
  assert.equal(f.postRequest(review).error.code, 'CONFLICT');
});

test('Thirty queued coaching saves write one verified row each and leave all other archives untouched', () => {
  const {coachFixture} = require('./fixtures/coach.cjs');
  const {apply} = require('../backend/apps_script/Coach.gs');
  const f=fixture(), token=f.login(), sheet=f.sheets.get('Games');
  const settings=f.admin(token,'admin.controls.get').data;
  assert.ok(f.admin(token,'admin.controls.set',{week:'week7',enabled:true,expectedFeatureVersion:settings.featureVersion}).ok);
  const state=JSON.parse(sheet.cells[3][3]);
  state.sport=state.organization.sport='mens-volleyball';
  const input=coachFixture(state.sport,{generatorVersion:4,branding:state.organization});
  const save=change=>apply(input.world,input.state,change);
  save({stage:'pregame',step:'start',starterIds:input.state.gameDay.starterIds});
  const game=()=>input.state.coach.game;
  const choose=index=>({stage:'call',step:'choose',index,optionId:game().pending.options[0].id,
    eventIndex:index});
  for (let index=0;index<8;index++) save(choose(index));
  assert.equal(game().version,3); // Direct coaching remains the default after eight.
  for(let i=8;i<22;i++) save(choose(i));
  state.league=input.state;
  const codes = Array.from({length:30},(_,i)=>hash('mock-class-'+i));
  const start=sheet.cells.length;
  for (const [i,code] of codes.entries()) sheet.cells.push(clone(f.context.gameCells_({
    gameId:'league-'+String(i+start).padStart(3,'0'),codeHash:hash(code),enabled:true,state
  },['private '+i,'=SUM(4,5)'],6)));
  const first=f.post('student.get',{accessCode:codes[0]}).data.record;
  const bits=flags=>Object.keys(flags).sort().map(k=>+flags[k]).join('');
  const coachBase=bits(first.weeks)+'/'+bits(first.features);
  const queued=codes.map(accessCode=>f.request('student.league.coach',{accessCode,coachBase,expectedVersion:state.version,change:choose(22)}));
  f.events.length=0;
  f.reads.length=0;
  const sizes=[];
  for(const [i,req] of queued.entries()) {
    const result=f.postRequest(req);
    assert.ok(result.ok,JSON.stringify(result.error));
    assert.equal(result.data.coachUpdate.delta.calls,22);
    assert.equal(result.data.coachUpdate.delta.game.calls.length,1);
    sizes.push(JSON.stringify(result.data).length);
    const row=sheet.cells[start+i];
    assert.deepEqual(row.slice(4,6),['private '+i,'=SUM(4,5)']);
    assert.equal(f.context.readGameState_(row).league.coach.game.calls.length,23);
  }
  const writes=f.events.filter(e=>e.sheet==='Games' && e.type==='write');
  assert.deepEqual(writes.map(e=>e.row),codes.map((_,i)=>start+i+1));
  assert.ok(writes.every(e=>e.rows===1));
  assert.ok(f.reads.filter(e=>e.sheet==='Games').every(e=>e.columns<=4 || e.rows===1));
  assert.ok(Math.max(...sizes)<JSON.stringify(first).length/5);
  assert.equal(f.postRequest({...queued[0],requestId:crypto.randomUUID()}).error.code,'CONFLICT');
  assert.ok(f.postRequest(queued[0]).data.replayed);
  const batch=f.request('student.league.coach',{accessCode:codes[0],coachBase,expectedVersion:state.version+1,
    change:{stage:'call',step:'batch',syncId:game().syncId,entries:[
      {action:choose(23),nonce:'a'.repeat(32)},
      {action:choose(24),nonce:'b'.repeat(32)},
      {action:{stage:'call',step:'delegate',index:25,eventIndex:25,scope:'unit',frequency:0,plan:0,
        returnClose:true,watch:false},nonce:'c'.repeat(32)}
    ]}});
  f.failNextWrite('Games',start+1,1,5);
  assert.equal(f.postRequest(batch).error.code,'UNAVAILABLE');
  const after=f.post('student.get',{accessCode:codes[0]}).data.record;
  assert.equal(after.league.coach.game.calls.length,25);
  assert.ok(after.league.coach.game.automaticCount>0);
  assert.ok(f.postRequest(batch).data.replayed);
  const audit=f.jsonTab('_InstructorState').audit.filter(event=>event.requestId===batch.requestId);
  assert.deepEqual(audit.map(event=>event.type),['coach-call','coach-call','coach-control']);
  assert.equal(new Set(audit.map(event=>event.eventId)).size,3);
  assert.ok(!JSON.stringify(audit).includes('a'.repeat(32)));
  while(!game().finished) save(choose(game().calls.length));
  save({stage:'finish',step:'finish'});
  save(require('./fixtures/film.cjs').practice(input.state.coach.film));
  const {save:board,pick}=require('./fixtures/meetings.cjs');
  const {bank}=board(input,8);
  board(input,8,pick(bank),true);
  const packed=clone(f.context.gameCells_({gameId:'league-004',codeHash:hash(codes[0]),enabled:true,state},[],4));
  assert.deepEqual(clone(f.context.readGameState_(packed)),clone(state));
  assert.ok(packed.every(c=>String(c).length<49000));
  console.log('30 sequential mock transactions, delta/full characters',Math.max(...sizes),JSON.stringify(first).length,
    '100% calls, Week 8 raw/packed chars, cells',game().calls.length,JSON.stringify(state).length,JSON.parse(packed[3]).length,packed.length-4);
});

test('Week 9 classroom contention rejects 30 blocked starts and serializes each retry exactly once', {skip:!practiceInstalled}, () => {
  const { posted, schedule } = require('./fixtures/film.cjs');
  const { save, pick } = require('./fixtures/meetings.cjs');
  const f = fixture(), token = f.login(), sheet = f.sheets.get('Games');
  const settings = f.admin(token,'admin.controls.get').data;
  assert.ok(f.admin(token,'admin.controls.set',{week:'week9',enabled:true,expectedFeatureVersion:settings.featureVersion}).ok);
  const state = JSON.parse(sheet.cells[3][3]);
  const league = schedule(posted('softball',{branding:state.organization}));
  save(league,8,pick(save(league,8).bank),true);
  state.league = league.state;
  const practice = f.context.PracticeCore, world = league.world;
  practice.apply(world,state.league,{type:'plan',minutes:[15,15,15,15]});
  const start = sheet.cells.length;
  const codes = Array.from({length:30},(_,i)=>hash('week-nine-class-'+i));
  codes.forEach((code,i) => sheet.cells.push(clone(f.context.gameCells_({
    gameId:'league-'+String(start+i).padStart(3,'0'),codeHash:hash(code),enabled:true,state
  },['private '+i,'=SUM(4,5)'],6))));
  const unchanged = clone(sheet.cells.slice(0,start));
  const reads = [], saves = [], sizes = [];
  const requests = codes.map(accessCode => {
    const t = performance.now();
    const response = f.post('student.get',{accessCode});
    reads.push(performance.now()-t);
    assert.ok(response.ok,JSON.stringify(response.error));
    const {gameId,starterIds} = response.data.record.league.fixtures.next;
    return f.request('student.league.fixture',{accessCode,expectedVersion:state.version,
      change:{stage:'pregame',step:'simulate',gameId,starterIds}});
  });
  // Model a burst during another transaction. A busy mock lock fails
  // immediately. The serial retry timings do not include Apps Script waits.
  const lock = f.context.LockService.getScriptLock();
  assert.ok(lock.tryLock(0));
  f.events.length = f.reads.length = 0;
  try {
    for (const request of requests) {
      const output = f.context.doPost({queryString:null,postData:{type:'text/plain;charset=UTF-8',contents:JSON.stringify(request)}});
      const reply = JSON.parse(output.text);
      assert.equal(reply.error.code,'BUSY');
      assert.equal(reply.error.retryable,true);
    }
    assert.equal(f.reads.length,0);
    assert.equal(f.events.length,0);
  } finally { lock.releaseLock(); }
  f.events.length = 0;
  for (const [i,request] of requests.entries()) {
    const t = performance.now();
    const reply = f.postRequest(request);
    saves.push(performance.now()-t);
    assert.ok(reply.ok,JSON.stringify(reply.error));
    sizes.push(Buffer.byteLength(JSON.stringify(reply)));
    assert.equal(reply.data.record.league.fixtures.results.length,1);
    const row = sheet.cells[start+i], saved = f.context.readGameState_(row);
    assert.equal(saved.version,state.version+1);
    assert.deepEqual(row.slice(4,6),['private '+i,'=SUM(4,5)']);
    assert.equal(saved.league.practice.sessions,undefined);
    assert.deepEqual(clone(saved.league.practice.plan),[15,15,15,15]);
    assert.equal(saved.league.fixtures.finals.length,1);
    assert.equal(saved.league.fixtures.finals[0].gameId,request.change.gameId);
  }
  const writes = () => f.events.filter(e=>e.sheet==='Games' && e.type==='write');
  assert.deepEqual(writes().map(e=>e.row),requests.map((_,i)=>start+i+1));
  assert.ok(writes().every(e=>e.rows===1));
  assert.ok(f.reads.filter(e=>e.sheet==='Games').every(e=>e.columns<=4 || e.rows===1));
  assert.equal(f.events.filter(e=>e.type==='lock').length,30);
  assert.equal(f.events.filter(e=>e.type==='release').length,30);
  assert.ok(f.postRequest(requests[0]).data.replayed);
  assert.equal(f.postRequest({...requests[0],requestId:crypto.randomUUID()}).error.code,'CONFLICT');
  assert.equal(writes().length,30);
  assert.deepEqual(sheet.cells.slice(0,start),unchanged);
  const timing = values => {
    const sorted = values.slice().sort((a,b)=>a-b);
    return {median:Math.round((sorted[14]+sorted[15])/2),p95:Math.round(sorted[28]),
      total:Math.round(values.reduce((a,b)=>a+b,0))};
  };
  console.log('Week 9 mock 30-account burst', {readMs:timing(reads),simulationSaveMs:timing(saves),
    largestReplyBytes:Math.max(...sizes)});
});

test('Week 9 recovers schedules and posted recordings, enforces relocks, preserves both reports and clears only the selected history', {skip:!practiceInstalled}, async () => {
  const { posted, schedule } = require('./fixtures/film.cjs');
  const { save, pick } = require('./fixtures/meetings.cjs');
  const { createSession, validateRecord } = await import('../site/assets/api.js');
  const f = fixture(), token = f.login(), sheet = f.sheets.get('Games');
  const row = sheet.cells[3], state = JSON.parse(row[3]), gameId = row[0], accessCode = CODES[2];
  const league = schedule(posted('softball',{branding:state.organization}));
  save(league,8,pick(save(league,8).bank),true);
  state.league = league.state;
  const cells = sheet.cells[3] = clone(f.context.gameCells_({gameId,codeHash:row[1],enabled:true,state}, row.slice(4),6));
  const stored = () => clone(f.context.readGameState_(cells));
  const read = () => f.post('student.get',{accessCode}).data.record;
  const account = () => detail(f,token,gameId).account;
  const control = (week,enabled) => {
    const reply = f.admin(token,'admin.controls.set',{week,enabled,targets:[target(account())]});
    assert.ok(reply.ok,JSON.stringify(reply.error));
  };
  assert.equal(read().league.practice,undefined);
  assert.equal(f.post('student.league.practice',{accessCode,expectedVersion:state.version,change:{type:'plan',minutes:[0,0,0,60]}}).error.code,'FEATURE_LOCKED');
  control('week9',true);
  const original = stored().league;
  const record = validateRecord(read());
  assert.equal(record.features.practiceFacility,true);
  assert.equal(record.league.coach,undefined);
  assert.equal(record.league.practice.sessions,undefined);
  assert.equal(account().practiceScheduled,false);
  assert.deepEqual(read().league.practice,record.league.practice);
  const api = {makeRequest:f.request,send:async request=>{
    const res = f.postRequest(request);
    if (!res.ok) throw Object.assign(Error(res.error.message),res.error);
    return res.data;
  }};
  const session = createSession(api);
  await session.login(accessCode);
  const retired = {type:'experiment',index:0,setup:require('./fixtures/practice.cjs').proposalSetup(record.league.practice.proposals[0])};
  const scheduleChange = {type:'plan',minutes:[30,0,5,25]};
  const prior = stored();
  assert.equal(f.post('student.league.practice',{accessCode,expectedVersion:state.version,change:retired}).error.code,'VALIDATION');
  assert.deepEqual(stored(),prior);
  f.failNextWrite('Games',4,1,5);
  await assert.rejects(session.savePractice(scheduleChange),{code:'UNAVAILABLE'});
  assert.deepEqual(read().league.practice.plan,scheduleChange.minutes);
  assert.deepEqual((await session.retry()).league.practice,read().league.practice);
  assert.equal(stored().version,prior.version+1);
  assert.equal(account().practiceScheduled,true);
  assert.equal(account().practiceGames,0);
  assert.equal(account().practiceSessions,undefined);
  assert.equal(detail(f,token,gameId).progress.practice.sessions,undefined);
  const first = session.record.league.fixtures.next;
  await session.saveFixture({stage:'pregame',step:'start',gameId:first.gameId,starterIds:first.starterIds});
  const g = session.record.league.fixtures.next.game;
  assert.equal(g.calls.length,0);
  const action = {stage:'call',step:'delegate',scope:'game',plan:0,index:0,eventIndex:0,frequency:0,watch:false,returnClose:false};
  await session.saveFixture({stage:'call',step:'batch',syncId:g.syncId,entries:[{action,nonce:'a'.repeat(32)}]});
  const finish = session.record.league.fixtures.next;
  assert.equal(finish.stage,'finish');
  assert.equal(finish.game.calls.length,0);
  f.failNextWrite('_FixtureFilm',1,1,1);
  await assert.rejects(session.saveFixture({stage:'finish',step:'finish'}),{code:'UNAVAILABLE'});
  assert.equal(read().league.fixtures.results.length,1);
  await session.retry();
  assert.equal(session.record.league.fixtures.results.length,1);
  assert.equal(stored().league.fixtures.recordings[first.gameId].format,'fixture-film-v1');
  const films = () => f.reads.filter(r=>r.sheet==='_FixtureFilm').length;
  const n = films();
  const savedRows = f.games();
  const edit = f.admin(token, 'admin.accounts.changeLeagueId', { target: target(account()), leagueId: 'west-07' });
  assert.equal(edit.data.accounts[0].leagueId, 'west-07');
  assert.deepEqual(f.games(), savedRows);
  await session.refresh();
  assert.equal(films(),n);
  const replay = await session.replayFixture(first.gameId);
  assert.deepEqual(replay.game.events,finish.game.events);
  assert.equal(films(),n+1);
  const second = session.record.league.fixtures.next;
  await session.saveFixture({stage:'pregame',step:'simulate',gameId:second.gameId,starterIds:second.starterIds});
  assert.equal(session.record.progression.completedWeeks.week9,true);
  const result = session.record.league.fixtures;
  assert.equal(result.results.length,2);
  assert.ok(result.summary.metrics.length);
  assertStudentProjection(session.record);
  await session.savePractice({type:'plan',minutes:[0,0,0,60]});
  assert.deepEqual(session.record.league.fixtures,result);
  for (const key of Object.keys(original)) assert.deepEqual(stored().league[key],original[key]);
  control('week9',false);
  assert.equal(read().league.fixtures,undefined);
  assert.equal(f.post('student.replay',{accessCode,fixtureId:first.gameId}).error.code,'FEATURE_LOCKED');
  const stable = f.games(), before = detail(f,token,gameId);
  const filmRequest = {gameId,fixtureId:first.gameId,preview:true};
  assert.equal(f.admin(token,'admin.accounts.recording',filmRequest).error.code,'VALIDATION');
  filmRequest.preview=false;
  assert.equal(f.admin(accessCode,'admin.accounts.recording',filmRequest).error.code,'AUTH_EXPIRED');
  assert.equal(f.admin(token,'admin.accounts.recording',filmRequest).data.replay.game.events.length,replay.game.events.length);
  assert.deepEqual(before.progress.fixtures,result);
  assert.equal(before.account.practiceComplete,true);
  assert.equal(before.account.practiceGames,2);
  assert.equal(before.progress.practice.sessions,undefined);
  assert.equal(before.record.league.practice,undefined);
  assert.deepEqual(f.games(),stable);
  const request = {week:'week9',target:target(before.account)};
  const preview = f.admin(token,'admin.accounts.resetWeekPreview',request);
  assert.equal(preview.data.plan.canReset,true);
  const reset = f.admin(token,'admin.accounts.resetWeek',{...request,confirmation:'RESET WEEK 9'});
  assert.ok(reset.ok,JSON.stringify(reset.error));
  assert.deepEqual(stored().league,original);
  assert.ok(f.sheets.get('_FixtureFilm').cells.every(row=>row.every(x=>!x)));
  const backup = f.jsonTab(f.jsonTab('_InstructorBackups').at(-1).sheetName);
  assert.ok(backup.rows[2].state.league.fixtures.recordings[first.gameId].finished);
  assert.equal(backup.rows[2].state.league.fixtures.finals.length,2);
});

test('Week 10 recovers both coaching breaks, replays the correct fixture, and restores Week 9 on reset',
    {skip:!strategyInstalled}, async () => {
  const {prepared,kickoff,resume,delegate,finish} = require('./fixtures/game-plan.cjs');
  const {createSession,validateRecord} = await import('../site/assets/api.js');
  const f=fixture(), token=f.login(), sheet=f.sheets.get('Games'), row=sheet.cells[3];
  const state=JSON.parse(row[3]), gameId=row[0], accessCode=CODES[2];
  const league=prepared('softball',{branding:state.organization});
  state.league=league.state;
  const cells=sheet.cells[3]=clone(f.context.gameCells_({gameId,codeHash:row[1],enabled:true,state},row.slice(4),6));
  const stored=()=>clone(f.context.readGameState_(cells));
  const read=()=>validateRecord(f.post('student.get',{accessCode}).data.record);
  const inspect=()=>detail(f,token,gameId);
  function unlock(enabled) {
    const reply=f.admin(token,'admin.controls.set',{week:'week10',enabled,targets:[target(inspect().account)]});
    assert.ok(reply.ok,JSON.stringify(reply.error));
  }
  const before=stored().league;
  assert.equal(read().features.gamePlan,false);
  assert.equal(read().league.gamePlan,undefined);
  unlock(true);
  const session=createSession({makeRequest:f.request, send:async request=>{
    const res=f.postRequest(request);
    if (!res.ok) throw Object.assign(Error(res.error.message),res.error);
    return res.data;
  }});
  await session.login(accessCode);
  const next=()=>session.record.league.gamePlan.next;
  const save=change=>session.saveFixture(change);
  async function interrupted(change) {
    const version=stored().version;
    f.failNextWrite('Games',4,1,5);
    await assert.rejects(save(change),{code:'UNAVAILABLE'});
    const recovered=read();
    assert.equal(recovered.version,version+1);
    await session.retry();
    assert.deepEqual(session.record.league.gamePlan,recovered.league.gamePlan);
    assert.equal(stored().version,version+1);
  }
  assert.equal(session.record.league.practice,undefined);
  await interrupted(kickoff(next(),'simulate',80));
  assert.equal(next().stage,'break');
  const atBreak=clone(next());
  unlock(false);
  assert.equal(read().league.gamePlan,undefined);
  assert.equal(inspect().progress.gamePlan.next.stage,'break');
  assert.equal(f.post('student.league.fixture',{accessCode,expectedVersion:stored().version,
    change:resume(atBreak,30)}).error.code,'FEATURE_LOCKED');
  unlock(true);
  await session.refresh();
  assert.deepEqual(next(),atBreak);
  await interrupted(resume(next(),30));
  assert.equal(session.record.league.gamePlan.results[0].strategy.current,30);
  const id=next().gameId;
  await save(kickoff(next(),'start',60));
  const batch=letter=>({stage:'call',step:'batch',syncId:next().game.syncId,
    entries:[{action:delegate(next()),nonce:letter.repeat(32)}]});
  await interrupted(batch('d'));
  assert.equal(next().stage,'break');
  await save(resume(next(),60));
  await save(batch('e'));
  assert.equal(next().stage,'finish');
  const game=clone(next().game);
  f.failNextWrite('_FixtureFilm',1,1,1);
  await assert.rejects(save(finish),{code:'UNAVAILABLE'});
  await session.retry();
  assert.ok(session.record.progression.completedWeeks.week10);
  assert.deepEqual((await session.replayFixture(id)).game.events,game.events);
  const finals=session.record.league.gamePlan;
  assert.equal(finals.results.length,2);
  assert.equal(finals.next,null);
  assert.ok(finals.summary);
  assert.equal(stored().league.fixtures.recordings[id].format,'fixture-film-v1');
  unlock(false);
  const stable=f.games(), inspection=inspect();
  assert.equal(inspection.account.seasonGamesPlayed,14);
  assert.equal(inspection.account.practiceGames,2);
  assert.equal(inspection.account.gamePlanGames,2);
  assert.equal(inspection.account.gamePlanComplete,true);
  assert.deepEqual(inspection.progress.gamePlan.results[1].strategy,finals.results[1].strategy);
  assert.equal(inspection.record.league.gamePlan,undefined);
  assert.equal(f.post('student.replay',{accessCode,fixtureId:id}).error.code,'FEATURE_LOCKED');
  assert.equal(f.admin(token,'admin.accounts.recording',{gameId,fixtureId:id,preview:true}).error.code,'VALIDATION');
  assert.equal(f.admin(token,'admin.accounts.recording',{gameId,fixtureId:id,preview:false}).data.replay.game.events.length,game.events.length);
  assert.deepEqual(f.games(),stable);
  const request={week:'week10',target:target(inspection.account)};
  assert.equal(f.admin(token,'admin.accounts.resetWeekPreview',request).data.plan.canReset,true);
  const reset=f.admin(token,'admin.accounts.resetWeek',{...request,confirmation:'RESET WEEK 10'});
  assert.ok(reset.ok,JSON.stringify(reset.error));
  assert.deepEqual(stored().league,before);
  assert.ok(f.sheets.get('_FixtureFilm').cells.every(row=>row.every(x=>!x)));
  const backup=f.jsonTab(f.jsonTab('_InstructorBackups').at(-1).sheetName);
  assert.ok(backup.rows[2].state.league.fixtures.recordings[id].finished);
  assert.equal(backup.rows[2].state.league.fixtures.finals.length,4);
});

test('Week 11 restores each interrupted ticket sale once and resets only its own films and results',
    {skip:!ticketsInstalled}, () => {
  const {prepared,kickoff,resume,delegate,finish,Fixtures}=require('./fixtures/game-plan.cjs');
  const f=fixture(), token=f.login(), sheet=f.sheets.get('Games'), row=sheet.cells[3];
  const state=JSON.parse(row[3]), gameId=row[0], accessCode=CODES[2];
  const club=prepared('softball',{branding:state.organization});
  const tactical=()=>Fixtures.project10(club.world,club.state).next;
  const advance=change=>Fixtures.apply(club.world,club.state,change,10);
  advance(kickoff(tactical(),'simulate',65));
  advance(resume(tactical(),60));
  advance(kickoff(tactical(),'start',45));
  advance(delegate(tactical()));
  advance(resume(tactical(),50));
  advance(delegate(tactical()));
  const priorId=tactical().gameId;
  state.league=club.state;
  const cells=sheet.cells[3]=clone(f.context.gameCells_({gameId,codeHash:row[1],enabled:true,state},row.slice(4),6));
  const saved=()=>clone(f.context.readGameState_(cells));
  const read=()=>f.post('student.get',{accessCode}).data.record;
  const inspect=()=>detail(f,token,gameId);
  function unlock(week) {
    const result=f.admin(token,'admin.controls.set',{week,enabled:true,targets:[target(inspect().account)]});
    assert.ok(result.ok,JSON.stringify(result.error));
  }
  function commit(change,interrupted) {
    const expectedVersion=saved().version;
    const request=f.request('student.league.fixture',{accessCode,expectedVersion,change});
    if(interrupted) {
      if(interrupted==='sale')f.failNextWrite('Games',4,1,5);
      else f.failNextWrite('_FixtureFilm',f.sheets.get('_FixtureFilm').cells.length+1,1,1);
      assert.equal(f.postRequest(request).error.code,'UNAVAILABLE');
      const recovered=read();
      assert.equal(recovered.version,expectedVersion+1);
      const retried=f.postRequest(request);
      assert.equal(retried.data.replayed,true);
      assert.deepEqual(retried.data.record,recovered);
      assert.equal(saved().version,expectedVersion+1);
      return recovered;
    }
    const result=f.postRequest(request);
    assert.ok(result.ok,JSON.stringify(result.error));
    return result.data.record;
  }
  unlock('week10');
  assert.equal(commit(finish).league.ticketOffice,undefined);
  const prior=saved(), earlierFilms=clone(f.sheets.get('_FixtureFilm').cells);
  assert.equal(prior.league.fixtures.recordings[priorId].format,'fixture-film-v1');
  unlock('week11');
  const first=read().league.ticketOffice;
  assert.equal(first.next.home,0);
  const opening={...kickoff(first.next,'start'),price:first.context.max,promotion:'giveaway'};
  const active=commit(opening,'sale').league.ticketOffice;
  const locked=saved().league.fixtures.active.ticket;
  assert.equal(active.context.actual,undefined);
  assert.deepEqual(active.history,first.history);
  const played=commit(delegate(active.next)).league.ticketOffice.next;
  assert.equal(played.stage,'finish');
  const one=commit(finish,'film').league.ticketOffice;
  assert.deepEqual(one.results[0].ticket.actual,locked.actual);
  assert.deepEqual(one.results[0].ticket.history,first.history);
  assert.equal(one.next.home,0);
  const second={...kickoff(one.next,'simulate'),price:one.context.min,promotion:'family'};
  const final=commit(second,'sale');
  assert.equal(final.progression.completedWeeks.week11,true);
  assert.equal(final.league.ticketOffice.results.length,2);
  assertStudentProjection(final);
  const replay=fixtureId=>f.post('student.replay',{accessCode,fixtureId});
  assert.deepEqual(replay(opening.gameId).data.replay.game.events,played.game.events);
  const before=f.games(), checked=inspect();
  assert.equal(checked.account.ticketOfficeGames,2);
  assert.equal(checked.account.gamePlanGames,2);
  assert.deepEqual(checked.progress.ticketOffice,final.league.ticketOffice);
  assert.deepEqual(f.games(),before);
  const fields={week:'week11',target:target(checked.account)};
  assert.equal(f.admin(token,'admin.accounts.resetWeekPreview',fields).data.plan.canReset,true);
  const result=f.admin(token,'admin.accounts.resetWeek',{...fields,confirmation:'RESET WEEK 11'});
  assert.ok(result.ok,JSON.stringify(result.error));
  assert.deepEqual(saved().league,prior.league);
  assert.deepEqual(saved().retainedPrivate,prior.retainedPrivate);
  assert.deepEqual(cells.slice(4,6),row.slice(4,6));
  assert.deepEqual(read().league.ticketOffice,first);
  assert.equal(replay(priorId).data.replay.game.finished,true);
  assert.equal(replay(opening.gameId).error.code,'VALIDATION');
  const films=f.sheets.get('_FixtureFilm').cells;
  assert.deepEqual(films.slice(0,earlierFilms.length),earlierFilms);
  assert.ok(films.slice(earlierFilms.length).every(r=>r.every(v=>!v)));
  const restored=f.jsonTab(f.jsonTab('_InstructorBackups').at(-1).sheetName).rows[2].state.league.fixtures;
  assert.ok(restored.recordings[priorId].finished && restored.recordings[opening.gameId].finished);
  assert.deepEqual(restored.finals[5].ticket,final.league.ticketOffice.results[1].ticket);
});

test('Week 12 saves only the report owner, recovers once, and resets without changing source records',
    {skip:!ticketsInstalled}, () => {
  const f=fixture(), token=f.login(), sheet=f.sheets.get('Games'), row=sheet.cells[3];
  const state=JSON.parse(row[3]), gameId=row[0], accessCode=CODES[2];
  state.league=require('./fixtures/third.cjs').ready('softball',{branding:state.organization}).state;
  const cells=sheet.cells[3]=clone(f.context.gameCells_({gameId,codeHash:row[1],enabled:true,state},row.slice(4),6));
  const saved=()=>clone(f.context.readGameState_(cells));
  const inspect=()=>detail(f,token,gameId);
  const read=()=>f.post('student.get',{accessCode}).data.record;
  const before=clone(sheet.cells);
  const locked=read();
  assert.equal(locked.progression.currentWeek,'week12');
  assert.equal(locked.features.boardThird,false);
  assert.equal(locked.league.boardReports?.meeting3,undefined);
  const unlock=f.admin(token,'admin.controls.set',{week:'week12',enabled:true,targets:[target(inspect().account)]});
  assert.ok(unlock.ok,JSON.stringify(unlock.error));
  assert.deepEqual(saved(),state);
  const initial=read();
  const {bank}=initial.league.boardReports.meeting3.brief;
  assertStudentProjection(initial);
  assert.equal(saved().league.boardReports.meeting3,undefined);
  assert.deepEqual(read().league.boardReports.meeting3.brief.bank,bank);
  const choices=require('./fixtures/meetings.cjs').pick(bank);
  const requests=[];
  const apply=(choices,confirmed)=>{
    const expectedVersion=saved().version;
    const request=f.request('student.league.boardReport',{accessCode,expectedVersion,
      meeting:'meeting3',selection:{version:2,choices},confirmed});
    requests.push(request);
    f.failNextWrite('Games',4,1,5);
    assert.equal(f.postRequest(request).error.code,'UNAVAILABLE');
    const journal=f.jsonTab('_InstructorJournal');
    assert.equal(journal.schemaVersion,2);
    assert.equal(journal.image.rowIndex,4);
    assert.equal(journal.image.values.length,1);
    assert.ok(journal.image.values[0].every(cell=>String(cell).length<50000));
    assert.ok(!JSON.stringify(journal).includes(accessCode));
    const recovered=read();
    assert.equal(recovered.version,expectedVersion+1);
    const retry=f.postRequest(request);
    assert.equal(retry.data.replayed,true);
    assert.deepEqual(retry.data.record,recovered);
    assert.deepEqual(saved().league.fixtures,state.league.fixtures);
    assert.deepEqual(sheet.cells.slice(0,3),before.slice(0,3));
    assert.deepEqual(cells.slice(4,6),row.slice(4,6));
    return recovered;
  };
  const draft=apply({team:choices.team},false);
  assert.equal(draft.progression.completedWeeks.week12,false);
  const posted=apply(choices,true);
  assert.equal(posted.progression.completedWeeks.week12,true);
  assertStudentProjection(posted);
  const image=saved(), checked=inspect();
  assert.equal(checked.account.loginCount,0);
  assert.equal(overview(f,token).summary.thirdReportsConfirmed,1);
  assert.deepEqual(checked.progress.boardReports.meeting3,posted.league.boardReports.meeting3);
  const fields={week:'week12',target:target(checked.account)};
  const plan=f.admin(token,'admin.accounts.resetWeekPreview',fields).data.plan;
  assert.equal(plan.canReset,true);
  assert.deepEqual(plan.affectedWeeks.map(item=>item.key),['week12','week13','week14','week15']);
  assert.deepEqual(saved(),image);
  assert.equal(f.admin(token,'admin.accounts.resetWeek',{...fields,confirmation:'RESET WEEK 11'}).error.code,'CONFIRMATION_REQUIRED');
  assert.deepEqual(saved(),image);
  const reset=f.admin(token,'admin.accounts.resetWeek',{...fields,confirmation:'RESET WEEK 12'});
  assert.ok(reset.ok,JSON.stringify(reset.error));
  assert.deepEqual(saved().league,state.league);
  assert.deepEqual(saved().retainedPrivate,state.retainedPrivate);
  assert.deepEqual(saved().receipts,[]);
  assert.equal(read().progression.completedWeeks.week12,false);
  assert.deepEqual(read().league.boardReports.meeting3.brief.bank,bank);
  for(const request of requests)assert.equal(f.postRequest(request).error.code,'CONFLICT');
  const backup=f.jsonTab(f.jsonTab('_InstructorBackups').at(-1).sheetName);
  assert.deepEqual(backup.rows[2].state.league,image.league);
});

test('Week 13 single-row journal, film recovery, reset, report preservation and read-only inspection',
    {skip:!trainingInstalled},()=>{
  const f=fixture(), token=f.login(), sheet=f.sheets.get('Games'), row=sheet.cells[3];
  const state=JSON.parse(row[3]),gameId=row[0],accessCode=CODES[2];
  const {ready,plan}=require('./fixtures/training.cjs');
  const {kickoff,delegate,finish}=require('./fixtures/game-plan.cjs');
  state.league=ready('softball',{branding:state.organization}).state;
  const cells=sheet.cells[3]=clone(f.context.gameCells_({gameId,codeHash:row[1],enabled:true,state},row.slice(4),6));
  const saved=()=>clone(f.context.readGameState_(cells));
  const read=()=>f.post('student.get',{accessCode}).data.record;
  const inspect=()=>detail(f,token,gameId);
  const earlier=clone(sheet.cells.slice(0,3));
  assert.equal(read().league.trainingRoom,undefined);
  const unlock=f.admin(token,'admin.controls.set',{week:'week13',enabled:true,targets:[target(inspect().account)]});
  assert.ok(unlock.ok,JSON.stringify(unlock.error));
  const initial=read().league.trainingRoom;
  const requests=[];
  function commit(change,fail) {
    const expectedVersion=saved().version;
    const req=f.request('student.league.fixture',{accessCode,change,expectedVersion});
    requests.push(req);
    if(fail) {
      if(fail==='film') f.failNextWrite('_FixtureFilm',1,1,1);
      else f.failNextWrite('Games',4,1,5);
      assert.equal(f.postRequest(req).error.code,'UNAVAILABLE');
      const journal=f.jsonTab('_InstructorJournal');
      assert.equal(journal.image.rowIndex,4);
      assert.equal(journal.image.values.length,1);
      assert.ok(journal.image.values[0].every(s=>String(s).length<50000));
      assert.ok(!JSON.stringify(journal).includes(accessCode));
      const recovered=read();
      assert.equal(recovered.version,expectedVersion+1);
      const replay=f.postRequest(req);
      assert.equal(replay.data.replayed,true);
      assert.deepEqual(replay.data.record,recovered);
    }
    const result=f.postRequest(req);
    assert.ok(result.ok,JSON.stringify(result.error));
    assert.deepEqual(sheet.cells.slice(0,3),earlier);
    assertStudentProjection(result.data.record);
    return result.data.record.league.trainingRoom;
  }
  let room=commit(plan(initial.next,[0,3,1]),'plan');
  room=commit(kickoff(room.next,'start'));
  room=commit(delegate(room.next));
  room=commit(finish,'film');
  assert.equal(room.results.length,1);
  const id=room.results[0].gameId;
  assert.equal(saved().league.fixtures.recordings[id].format,'fixture-film-v1');
  room=commit(plan(room.next));
  room=commit(kickoff(room.next,'simulate'),'final');
  assert.equal(room.summary,true);
  const image=saved(), review=inspect();
  assert.equal(review.account.loginCount,0);
  assert.equal(overview(f,token).summary.trainingRoomCompleted,1);
  assert.deepEqual(review.progress.trainingRoom,room);
  assert.deepEqual(review.record.league.trainingRoom,room);
  const fields={week:'week13',target:target(review.account)};
  const preview=f.admin(token,'admin.accounts.resetWeekPreview',fields).data.plan;
  assert.deepEqual(preview.affectedWeeks.map(w=>w.key),['week13','week14','week15']);
  assert.deepEqual(saved(),image);
  const reset=f.admin(token,'admin.accounts.resetWeek',{...fields,confirmation:'RESET WEEK 13'});
  assert.ok(reset.ok,JSON.stringify(reset.error));
  assert.deepEqual(saved().league,state.league);
  assert.deepEqual(saved().receipts,[]);
  assert.deepEqual(read().league.trainingRoom.players,initial.players);
  assert.ok(f.sheets.get('_FixtureFilm').cells.every(r=>r.every(x=>!x)));
  for(const req of requests) assert.equal(f.postRequest(req).error.code,'CONFLICT');
  const backup=f.jsonTab(f.jsonTab('_InstructorBackups').at(-1).sheetName);
  assert.deepEqual(backup.rows[2].state.league.fixtures.training,image.league.fixtures.training);
  assert.ok(backup.rows[2].state.league.fixtures.recordings[id].finished);
});

test('Week 14 uses the single-row journal and keeps the bracket inspectable through relock and reset',
    {skip:!trainingInstalled},()=>{
  const f=fixture(), token=f.login(), sheet=f.sheets.get('Games'), row=sheet.cells[3];
  const state=JSON.parse(row[3]), gameId=row[0], accessCode=CODES[2];
  const {ready,plan}=require('./fixtures/training.cjs');
  const {Fixtures:F,kickoff}=require('./fixtures/game-plan.cjs');
  const B=require('../site/assets/bracket.js');
  const original=ready('softball',{branding:state.organization});
  const week12=clone(original.state);
  for (let i=0;i<2;i++) {
    const next=()=>F.project13(original.world,original.state).next;
    F.apply(original.world,original.state,plan(next()),13);
    F.apply(original.world,original.state,kickoff(next(),'simulate'),13);
  }
  state.league=original.state;
  sheet.cells[3]=clone(f.context.gameCells_({gameId,codeHash:row[1],enabled:true,state},row.slice(4),6));
  const saved=()=>clone(f.context.readGameState_(sheet.cells[3]));
  const ok=reply=>{assert.ok(reply.ok,JSON.stringify(reply.error));return reply.data;};
  const read=()=>ok(f.post('student.get',{accessCode})).record;
  const inspect=()=>detail(f,token,gameId);
  const earlier=clone(sheet.cells.slice(0,3));
  const unlock=enabled=>ok(f.admin(token,'admin.controls.set',{week:'week14',enabled,targets:[target(inspect().account)]}));
  const initial=read();
  assert.equal(initial.progression.currentWeek,'week14');
  assert.equal(initial.features.playoffs,false);
  assert.equal(initial.league.playoffs,undefined);
  assert.equal(inspect().account.playoffStage,null);
  const requests=[];
  function commit(change,interrupt=false) {
    const expectedVersion=saved().version;
    const unrelated=clone(sheet.cells.slice(0,3));
    const req=f.request('student.league.playoffs',{accessCode,change,expectedVersion});
    requests.push(req);
    f.reads.length=0;
    if (interrupt) {
      f.failNextWrite('Games',4,1,5);
      assert.equal(f.postRequest(req).error.code,'UNAVAILABLE');
      const journal=f.jsonTab('_InstructorJournal');
      assert.equal(journal.image.rowIndex,4);
      assert.equal(journal.image.values.length,1);
      assert.ok(journal.image.values[0].every(s=>String(s).length<50000));
      assert.ok(!JSON.stringify(journal).includes(accessCode));
      assert.equal(read().version,expectedVersion+1);
    } else {
      ok(f.postRequest(req));
      assert.ok(f.reads.filter(e=>e.sheet==='Games').every(e=>e.columns<=4 || e.rows===1));
    }
    const result=read();
    assert.equal(result.version,expectedVersion+1);
    assert.equal(ok(f.postRequest(req)).replayed,true);
    assert.deepEqual(read(),result);
    assertStudentProjection(result);
    assert.deepEqual(sheet.cells.slice(0,3),unrelated);
    assert.deepEqual(sheet.cells[3].slice(4,6),row.slice(4,6));
    return result.league.playoffs;
  }
  unlock(true);
  const empty=read();
  assertStudentProjection(empty);
  assert.equal(empty.league.playoffs.stage,-1);
  assert.equal(empty.league.playoffs.preview.remaining,6);
  assert.equal(saved().league.playoffs,undefined);
  let current=commit({step:'finish',stage:-1},true);
  const first=clone(current);
  assert.equal(current.stage,0);
  assert.equal(inspect().account.seasonGamesPlayed,24);
  const draft=current.picks.slice();
  draft[0]=B.pair(current.field,draft,0)[1];
  current=commit({step:'save',stage:0,picks:draft});
  assert.deepEqual(current.picks,draft);
  assert.equal(inspect().account.playoffPicksRemaining,10);
  for (let stage=0;stage<4;stage++) {
    const picks=current.picks.slice();
    picks.forEach((team,i)=>{if (team===null) picks[i]=B.pair(current.field,picks,i)[i%2];});
    current=commit({step:'simulate',stage,picks},stage===0 || stage===3);
    assert.equal(current.stage,stage+1);
    assert.deepEqual(current.versions[stage],picks);
    assert.equal(current.results.length,[4,8,10,11][stage]);
    const before=clone(f.games());
    const inspection=inspect();
    assert.equal(inspection.readOnly,true);
    assert.equal(inspection.account.playoffStage,stage+1);
    assert.equal(inspection.account.playoffsComplete,stage===3);
    assert.equal(inspection.account.loginCount,0);
    assert.deepEqual(inspection.record.league.playoffs,current);
    assert.equal(inspection.progress.playoffs,undefined,'send only one copy');
    assert.deepEqual(f.games(),before);
  }
  assert.ok(current.recap);
  assert.equal(overview(f,token).summary.playoffsCompleted,1);
  const image=saved();
  unlock(false);
  assert.equal(read().league.playoffs,undefined);
  const closed=inspect();
  assert.equal(closed.record.league.playoffs,undefined);
  assert.deepEqual(closed.progress.playoffs,current);
  assert.equal(closed.account.loginCount,0);
  assert.equal(closed.activity.filter(e=>e.type==='regular-season-finished').length,1);
  assert.equal(closed.activity.filter(e=>e.type==='bracket-saved').length,1);
  assert.equal(closed.activity.filter(e=>e.type==='playoff-round-completed').length,4);
  assert.doesNotMatch(JSON.stringify(closed.activity),/versions|picks|accessCode/);
  const fields={week:'week14',target:target(closed.account)};
  const preview=ok(f.admin(token,'admin.accounts.resetWeekPreview',fields)).plan;
  assert.deepEqual(preview.affectedWeeks.map(w=>w.key),['week14','week15']);
  assert.match(preview.affectedWeeks[0].summary,/11 of 11 tournament results.*recap/);
  assert.deepEqual(saved(),image);
  assert.equal(f.admin(token,'admin.accounts.resetWeek',{...fields,confirmation:'RESET WEEK 13'}).error.code,'CONFIRMATION_REQUIRED');
  ok(f.admin(token,'admin.accounts.resetWeek',{...fields,confirmation:'RESET WEEK 14'}));
  assert.deepEqual(saved().league,state.league);
  assert.deepEqual(saved().receipts,[]);
  assert.equal(read().league.playoffs,undefined);
  assert.equal(inspect().account.playoffStage,null);
  const backup=f.jsonTab(f.jsonTab('_InstructorBackups').at(-1).sheetName);
  assert.deepEqual(backup.rows[2].state.league.playoffs,image.league.playoffs);
  // Admin reset writes a rectangular range. A larger archive may have
  // extended its width, but the other rows must contain only blank padding.
  earlier.forEach((before,i)=>{
    assert.deepEqual(sheet.cells[i].slice(0,before.length),before);
    assert.ok(sheet.cells[i].slice(before.length).every(v=>v===''));
  });
  unlock(true);
  for(const req of requests) assert.equal(f.postRequest(req).error.code,'CONFLICT');
  assert.deepEqual(commit({step:'finish',stage:-1}),first);
  const previous={week:'week13',target:target(inspect().account)};
  const cascade=ok(f.admin(token,'admin.accounts.resetWeekPreview',previous)).plan;
  assert.deepEqual(cascade.affectedWeeks.map(w=>w.key),['week13','week14','week15']);
  ok(f.admin(token,'admin.accounts.resetWeek',{...previous,confirmation:'RESET WEEK 13'}));
  assert.deepEqual(saved().league,week12);
  assert.equal(read().league.playoffs,undefined);
});

test('Week 15 protects the final contracts and board evidence in one-row recoverable saves',
    {skip:!trainingInstalled},()=>{
  const f=fixture(), token=f.login(), sheet=f.sheets.get('Games'), row=sheet.cells[3];
  const state=JSON.parse(row[3]), gameId=row[0], accessCode=CODES[2];
  const {ready,combinations}=require('./fixtures/offseason.cjs');
  const finalSeason=ready('softball',{branding:state.organization}).state;
  state.league=finalSeason;
  sheet.cells[3]=clone(f.context.gameCells_({gameId,codeHash:row[1],enabled:true,state},row.slice(4),6));
  const saved=()=>clone(f.context.readGameState_(sheet.cells[3]));
  const ok=r=>{assert.ok(r.ok,JSON.stringify(r.error));return r.data;};
  const read=()=>ok(f.post('student.get',{accessCode})).record;
  const inspect=()=>detail(f,token,gameId);
  const unlock=enabled=>ok(f.admin(token,'admin.controls.set',{week:'week15',enabled,targets:[target(inspect().account)]}));
  const initial=read();
  assert.equal(initial.progression.currentWeek,'week15');
  assert.equal(initial.features.offseason,false);
  assert.equal(initial.league.offseason,undefined);
  unlock(true);
  const before=read();
  assert.equal(before.weeks.week16,false);
  assert.equal(before.features.boardFinal,false);
  assert.equal(saved().league.offseason,undefined);
  const {picks}=combinations(before.league.offseason).find(c=>c.affordable);
  const requests=[];
  function commit(action,fields) {
    const expectedVersion=saved().version;
    const req=f.request('student.league.'+action,{accessCode,expectedVersion,...fields});
    requests.push(req);
    const unrelated=clone(sheet.cells.slice(0,3));
    f.reads.length=0;
    f.failNextWrite('Games',4,1,5);
    assert.equal(f.postRequest(req).error.code,'UNAVAILABLE');
    const journal=f.jsonTab('_InstructorJournal');
    assert.equal(journal.image.rowIndex,4);
    assert.equal(journal.image.values.length,1);
    assert.ok(journal.image.values[0].every(s=>String(s).length<50000));
    assert.ok(!JSON.stringify(journal).includes(accessCode));
    assert.ok(f.reads.filter(e=>e.sheet==='Games').every(e=>e.columns<=4 || e.rows===1));
    const result=read();
    assert.equal(result.version,expectedVersion+1);
    assert.equal(ok(f.postRequest(req)).replayed,true);
    assert.deepEqual(read(),result);
    assertStudentProjection(result);
    assert.deepEqual(sheet.cells.slice(0,3),unrelated);
    assert.deepEqual(sheet.cells[3].slice(4,6),row.slice(4,6));
    return result;
  }
  commit('offseason',{change:{step:'save',picks:[null,picks[1],null]}});
  assert.equal(inspect().account.offseasonOffers,1);
  const confirmed=commit('offseason',{change:{step:'confirm',picks}});
  assert.ok(confirmed.features.boardFinal);
  assert.equal(confirmed.progression.currentWeek,null);
  const brief=confirmed.league.boardReports.meeting4.brief;
  const choices=Object.fromEntries(brief.bank.groups.map(g=>[g.key,g.options[0].id]));
  const report=commit('boardReport',{meeting:'meeting4',confirmed:true,selection:{version:2,choices}});
  assert.deepEqual(report.league.offseason,confirmed.league.offseason);
  const original=saved();
  unlock(false);
  const closed=inspect();
  assert.ok(closed.account.offseasonComplete && closed.account.finalReportConfirmed);
  assert.equal(closed.account.loginCount,0);
  assert.equal(closed.record.league.offseason,undefined);
  assert.equal(closed.record.league.boardReports?.meeting4,undefined);
  assert.deepEqual(closed.progress.offseason,confirmed.league.offseason);
  assert.deepEqual(closed.progress.boardReports.meeting4,report.league.boardReports.meeting4);
  assert.deepEqual(saved(),original);
  assert.equal(overview(f,token).summary.finalReportsConfirmed,1);
  for(const type of ['offseason-saved','offseason-confirmed','board-final-confirmed'])
    assert.equal(closed.activity.filter(e=>e.type===type).length,1);
  const fields={week:'week15',target:target(closed.account)};
  assert.equal(ok(f.admin(token,'admin.accounts.resetWeekPreview',fields)).plan.confirmation,'RESET WEEK 15');
  ok(f.admin(token,'admin.accounts.resetWeek',{...fields,confirmation:'RESET WEEK 15'}));
  assert.deepEqual(saved().league,finalSeason);
  assert.deepEqual(saved().receipts,[]);
  const backup=f.jsonTab(f.jsonTab('_InstructorBackups').at(-1).sheetName);
  assert.deepEqual(backup.rows[2].state,original);
  unlock(true);
  // The board closes on reset, so its gate rejects the obsolete report
  // before the version check. The open market rejects both old revisions.
  for (const req of requests) assert.equal(f.postRequest(req).error.code,
    req.action==='student.league.boardReport' ? 'FEATURE_LOCKED' : 'CONFLICT');
  assert.deepEqual(read().league.offseason,before.league.offseason);
});

test('league ID editing authenticates, recovers metadata only, and never revives a deleted game', () => {
  const f = fixture(), token = f.login(), gameId = 'league-003', before = f.games();
  const original = f.post('student.get', { accessCode: CODES[2] }).data.record;
  const fields = { target: target(detail(f, token, gameId).account), leagueId: 'LEAGUE-004' };
  const action = 'admin.accounts.changeLeagueId', requestId = crypto.randomUUID();
  assert.equal(f.admin(CODES[0], action, fields).error.code, 'AUTH_EXPIRED');
  f.failNextWrite('_InstructorState', 1, 1);
  assert.equal(f.admin(token, action, fields, requestId).ok, false);
  assert.equal(f.jsonTab('_InstructorJournal').metadataOnly, true);
  assert.equal(detail(f, token, gameId).account.leagueId, fields.leagueId);
  assert.equal(f.admin(token, action, fields, requestId).data.replayed, true);
  assert.deepEqual(f.games(), before);
  assert.deepEqual(f.post('student.get', { accessCode: CODES[2] }).data.record, original);
  const initialize = id => f.post('admin.initialize', { adminToken: MASTER, records: [{ gameId:id, codeHash:hash(CODES[2]), sport:null }] });
  const remove = f.admin(token, 'admin.accounts.change', { operation:'delete', targets:[target(detail(f, token, gameId).account)], confirmation:'DELETE' });
  assert.equal(remove.ok, true);
  assert.equal(f.post('student.get', { accessCode: CODES[2] }).error.code, 'AUTH');
  assert.equal(initialize(gameId).error.code, 'VALIDATION');
  assert.equal(f.jsonTab('_InstructorState').accounts[gameId], undefined);
  assert.deepEqual(f.games(), before.slice(0, 3));
  assert.ok(f.sheets.get('Games').cells[3].every(cell => cell === ''));
  const reused = f.admin(token, action, { target: target(detail(f, token, 'league-001').account), leagueId: 'league-004' });
  assert.equal(reused.ok, true);
  assert.equal(initialize('league-004').error.code, 'VALIDATION');
  assert.equal(create(f, token).accounts[0].leagueId, 'league-001');
});

test('multi-week locks recover together under one authenticated journal without touching Games', () => {
  const f = fixture(), token = f.login(), before = f.games();
  const original = f.admin(token, 'admin.controls.get').data;
  const fields = { weeks:['week2','week4','week15'], enabled: true, expectedFeatureVersion: original.featureVersion };
  assert.equal(f.admin(CODES[0], 'admin.controls.set', fields).error.code, 'AUTH_EXPIRED');
  const request = f.request('admin.controls.set', { sessionToken: token, ...fields });
  f.failNextWrite('_InstructorState', 1, 1);
  assert.equal(f.postRequest(request).error.code, 'UNAVAILABLE');
  assert.equal(f.jsonTab('_InstructorJournal').metadataOnly, true);
  const saved = f.admin(token, 'admin.controls.get').data;
  assert.deepEqual(saved.weeks, {...original.weeks,week2:true,week4:true,week15:true});
  assert.equal(saved.featureVersion, original.featureVersion + 1);
  assert.equal(f.postRequest(request).data.replayed, true);
  assert.equal(f.jsonTab('_InstructorState').audit.filter(e => e.requestId === request.requestId).length, 1);
  assert.equal(f.events.filter(event => event.type === 'write' && event.sheet === 'Games').length, 0);
  assert.deepEqual(f.games(), before);
});
