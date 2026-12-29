'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const context = vm.createContext({});
for (const name of ['Week2.gs', 'League.gs', 'Core.gs', 'Admin.gs']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../backend/apps_script', name), 'utf8'), context);
const Admin = context.AdminCore, Storage = context.SportsStorage, League = context.LeagueCore;
const clone = value => JSON.parse(JSON.stringify(value));
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const actor = { authorized: true, subjectHash: hash('synthetic-instructor-subject') };
const at = '2026-12-20T18:00:00.000Z';
function request(action, fields = {}, requestId = crypto.randomUUID()) { return { apiVersion: 1, action, requestId, ...fields }; }
function fixture(quantity = 3) {
  const db = { rows: [], meta: null, features: { featureVersion: 0, features: { traditionalScouting: true, teamStats: false, advancedAnalytics: false, gameLog: false }, receipts: [] }, commits: [], backups: [], pending: null, failAfterJournal: false };
  for (let i = 1; i <= quantity; i++) db.rows.push({ gameId: 'league-' + String(i).padStart(3, '0'), codeHash: hash('synthetic-issued-code-' + i), enabled: true, state: { sport: null, version: 4 + i, updatedAt: '2026-12-19T00:00:00.000Z', receipts: [], serverOnly: { preserved: i } } });
  const deps = {
    now: () => at, newId: () => crypto.randomUUID(), newToken: () => crypto.randomBytes(32).toString('base64url'), hash,
    normalizeState: Storage.normalizeState, projectRecord: Storage.publicRecord, adminTokenHash: hash('Z'.repeat(43)),
    readAdminMeta: () => clone(db.meta), readFeatureState: () => clone(db.features),
    commitAdminTransaction(plan) {
      db.pending = clone(plan);
      if (db.failAfterJournal) { db.failAfterJournal = false; throw Error('Synthetic uncertain transaction'); }
      apply(plan);
    },
    backup(reason, options) {
      const entry = { id: 'backup-' + crypto.randomUUID(), createdAt: at, reason, accountCount: db.rows.length };
      db.backups.push({ ...entry, snapshot: { rows: clone(db.rows), meta: clone(db.meta), features: clone(db.features) }, options: clone(options) });
      return entry;
    },
    listBackups: () => db.backups.map(({ snapshot, options, ...entry }) => ({ ...entry, sheetName: 'private-sheet-should-not-be-exposed' })),
    downloadBackup: id => clone(db.backups.find(item => item.id === id).snapshot),
    fail(code, message) { throw Object.assign(Error(message), { code }); }
  };
  function apply(plan) { db.rows = clone(plan.rows); db.meta = clone(plan.nextMeta); if (plan.nextFeatureState) db.features = clone(plan.nextFeatureState); db.commits.push(clone(plan)); db.pending = null; }
  let service = Admin.createService(deps);
  function send(action, fields = {}, id) { return clone(service.handle(request(action, fields, id), clone(db.rows), actor)); }
  function overview() { return send('admin.dashboard.overview'); }
  function targets(ids) { return overview().accounts.filter(account => ids.includes(account.gameId)).map(account => ({ gameId: account.gameId, expectedVersion: account.accountVersion, expectedRecordVersion: account.recordVersion })); }
  function recover() { if (db.pending) apply(db.pending); service = Admin.createService(deps); }
  return { db, deps, send, overview, targets, recover, service };
}
function rejects(code, callback) { assert.throws(callback, error => error.code === code); }
function finalize(f, id = 'league-001') {
  const row = f.db.rows.find(item => item.gameId === id);
  const branding = { homeCity: 'Fictional Grove', nickname: 'Mustangs', primaryColor: '#0D2C6C', secondaryColor: '#61AEE1', logoId: 'mustangs' };
  const organization = { ...branding, organizationId: crypto.randomUUID(), sport: 'basketball', creationStatus: 'created', createdAt: at };
  row.state = Storage.normalizeState({ ...row.state, sport: 'basketball', organization, stage: 'team-home', teamDraft: branding });
  row.state.league = League.create({ sport: 'basketball', organization, seed: crypto.randomUUID(), leagueId: crypto.randomUUID() });
  const candidate = League.project(row.state.league, organization).candidates.find(player => player.recruitable);
  row.state.league = League.apply(row.state.league, organization, { type: 'sign', playerId: candidate.id });
  return row;
}

test('instructor renaming preserves league decisions, code and branding while advancing both revisions and supporting replay', () => {
  const f = fixture(); finalize(f);
  const before = clone(f.db.rows), id = crypto.randomUUID();
  const fields = { target: f.targets(['league-001'])[0], homeCity: 'Fictional Harbor', nickname: 'Comets' };
  const changed = f.send('admin.accounts.rename', fields, id);
  const row = f.db.rows[0];
  assert.equal(row.codeHash, before[0].codeHash);
  assert.equal(row.enabled, before[0].enabled);
  assert.deepEqual(row.state.league, before[0].state.league);
  assert.deepEqual(row.state.receipts, before[0].state.receipts);
  assert.equal(row.state.organization.organizationId, before[0].state.organization.organizationId);
  for (const key of ['sport', 'primaryColor', 'secondaryColor', 'logoId']) assert.equal(row.state.organization[key], before[0].state.organization[key]);
  assert.equal(row.state.organization.homeCity, fields.homeCity);
  assert.equal(row.state.teamDraft.nickname, fields.nickname);
  assert.equal(row.state.version, before[0].state.version + 1);
  assert.equal(changed.accounts[0].accountVersion, 1);
  assert.equal(changed.accounts[0].teamName, 'Fictional Harbor Comets');
  assert.deepEqual(f.db.rows.slice(1), before.slice(1));
  assert.deepEqual(f.db.backups[0].snapshot.rows, before);
  assert.equal(f.send('admin.accounts.rename', fields, id).replayed, true);
  assert.equal(f.db.backups.length, 1);
  rejects('CONFLICT', () => f.send('admin.accounts.rename', { ...fields, nickname: 'Another Name' }));
  const detail = f.send('admin.accounts.detail', { gameId: row.gameId });
  assert.equal(detail.record.organization.nickname, 'Comets');
  assert.ok(detail.record.league.roster.every(player => player.team.nickname === 'Comets'));
});

test('instructor renaming rejects invalid names and uncreated teams and requires a verified private backup', () => {
  const uncreated = fixture();
  rejects('VALIDATION', () => uncreated.send('admin.accounts.rename', { target: uncreated.targets(['league-001'])[0], homeCity: 'Fictional Harbor', nickname: 'Comets' }));
  const f = fixture(); finalize(f);
  const fields = { target: f.targets(['league-001'])[0], homeCity: 'Fictional Harbor', nickname: 'Comets' }, before = clone(f.db.rows);
  for (const nickname of ['', '<script>', 'X'.repeat(33), null]) rejects('VALIDATION', () => f.send('admin.accounts.rename', { ...fields, nickname }));
  assert.equal(f.db.backups.length, 0);
  f.deps.backup = () => { throw Error('Synthetic backup failure'); };
  assert.throws(() => f.send('admin.accounts.rename', fields));
  assert.deepEqual(clone(f.db.rows), before); assert.equal(f.db.commits.length, 0);
});

test('chosen codes create distinct hash-only accounts and replay never persists or reissues plaintext', () => {
  const f = fixture(), before = clone(f.db.rows), id = crypto.randomUUID();
  const codes = ['1', 'Fixture-Alpha-2027', 'Fixture-alpha-2027', ' Space !?É ', 'L' + 'x'.repeat(80), 'Line\nbreak'];
  const fields = { quantity: codes.length, accessCodes: codes, expectedAdminVersion: 0 };
  const created = f.send('admin.accounts.create', fields, id);
  assert.deepEqual(created.issued.map(item => item.accessCode), codes);
  assert.deepEqual(f.db.rows.slice(0, before.length), before);
  created.issued.forEach((item, index) => assert.equal(f.db.rows.find(row => row.gameId === item.gameId).codeHash, hash(codes[index])));
  assert.ok(codes.every(code => !JSON.stringify(f.db.commits).includes(JSON.stringify(code))));
  const replay = f.send('admin.accounts.create', fields, id);
  assert.equal(replay.replayed, true); assert.equal(replay.codesUnavailable, true); assert.deepEqual(replay.issued, []);
  assert.equal(f.db.rows.length, before.length + codes.length);
});

test('chosen codes reject duplicates, reserved keys, malformed values and count mismatches atomically', () => {
  for (const codes of [[], [''], ['Fixture-Code2027', 'Fixture-Code2027'], ['Z'.repeat(43)], [null], Array.from({ length: 31 }, (_, index) => String(index))]) {
    const f = fixture(), before = clone(f.db.rows);
    rejects('VALIDATION', () => f.send('admin.accounts.create', { quantity: Math.max(1, codes.length), accessCodes: codes, expectedAdminVersion: 0 }));
    assert.deepEqual(f.db.rows, before); assert.equal(f.db.commits.length, 0); assert.equal(f.db.backups.length, 0);
  }
  const f = fixture();
  f.send('admin.accounts.create', { quantity: 1, accessCodes: ['Fixture-Code2027'], expectedAdminVersion: 0 });
  rejects('VALIDATION', () => f.send('admin.accounts.create', { quantity: 1, accessCodes: ['Fixture-Code2027'], expectedAdminVersion: f.overview().adminVersion }));
  rejects('VALIDATION', () => f.send('admin.accounts.create', { quantity: 2, accessCodes: ['Another-Code2027'], expectedAdminVersion: f.overview().adminVersion }));
});

test('changing a chosen code backs up first, revokes the old hash and preserves all game progress and other accounts', () => {
  const f = fixture(); finalize(f);
  const before = clone(f.db.rows), id = crypto.randomUUID();
  const fields = { operation: 'set-code', targets: f.targets(['league-001']), accessCode: '1', confirmation: 'CHANGE CODE' };
  rejects('CONFIRMATION_REQUIRED', () => f.send('admin.accounts.change', { ...fields, confirmation: '' }));
  assert.equal(f.db.backups.length, 0);
  const changed = f.send('admin.accounts.change', fields, id);
  assert.deepEqual(f.db.rows[0].state, before[0].state);
  assert.deepEqual(f.db.rows.slice(1), before.slice(1));
  assert.equal(f.db.rows[0].codeHash, hash(fields.accessCode));
  assert.equal(changed.accounts[0].accountVersion, 1);
  assert.equal(f.db.backups.length, 1);
  assert.deepEqual(f.db.backups[0].snapshot.rows, before);
  assert.ok(!JSON.stringify(f.db.commits).includes(JSON.stringify(fields.accessCode)));
  assert.equal(f.send('admin.accounts.change', fields, id).replayed, true);
  assert.equal(f.db.backups.length, 1);
  rejects('CONFLICT', () => f.send('admin.accounts.change', { ...fields, accessCode: 'Different-Code2027' }));
  rejects('VALIDATION', () => f.send('admin.accounts.change', { ...fields, targets: f.targets(['league-002', 'league-003']) }));
});

test('chosen code changes enforce uniqueness for disabled accounts and stop if the private backup fails', () => {
  const f = fixture(), code = 'Existing-Fixture2027';
  f.db.rows[1].codeHash = hash(code); f.db.rows[1].enabled = false;
  const fields = { operation: 'set-code', targets: f.targets(['league-001']), accessCode: code, confirmation: 'CHANGE CODE' };
  const before = clone(f.db.rows);
  rejects('VALIDATION', () => f.send('admin.accounts.change', fields));
  assert.equal(f.db.backups.length, 0);
  rejects('VALIDATION', () => f.send('admin.accounts.change', { operation: 'disable', targets: fields.targets, accessCode: 'Ignored-Fixture2027' }));
  f.deps.backup = () => { throw Error('Synthetic backup failure'); };
  assert.throws(() => f.send('admin.accounts.change', { ...fields, accessCode: 'Different-Fixture2027' }));
  assert.deepEqual(f.db.rows, before); assert.equal(f.db.commits.length, 0);
});

test('all instructor actions require verified private auth context and reject forged credential fields', () => {
  const f = fixture();
  for (const action of Object.keys(Admin.fields)) {
    rejects('AUTH', () => f.service.handle(request(action), clone(f.db.rows), null));
    rejects('AUTH', () => f.service.handle(request(action, { accessCode: 'A'.repeat(43) }), clone(f.db.rows), { authorized: false, subjectHash: actor.subjectHash }));
  }
  rejects('VALIDATION', () => f.send('admin.dashboard.overview', { studentCode: 'A'.repeat(43) }));
  rejects('VALIDATION', () => f.service.handle({ ...request('admin.dashboard.overview'), apiVersion: 2 }, clone(f.db.rows), actor));
  assert.equal(f.db.commits.length, 0);
});

test('overview and read-only account inspection preserve every raw legacy state and explicitly mark unknown history', () => {
  const f = fixture(); finalize(f);
  const before = clone(f.db.rows);
  const overview = f.overview();
  assert.equal(overview.summary.total, 3);
  assert.equal(overview.summary.unknownLoginHistory, 3);
  assert.equal(overview.summary.neverLoggedIn, 0);
  assert.equal(overview.summary.teamsCreated, 1);
  const detail = f.send('admin.accounts.detail', { gameId: 'league-001' });
  assert.equal(detail.readOnly, true);
  assert.equal(detail.account.createdAt, null);
  assert.equal(detail.account.firstLoginAt, null);
  assert.equal(detail.account.loginCount, 0);
  assert.equal(detail.record.league.roster.length, 10);
  assert.equal(detail.decisionHistory.signedPlayerIds.length, 1);
  assert.equal(detail.instructorOnly.available, false);
  for (const forbidden of ['codeHash', 'seed', 'portraitAssignments', 'serverOnly', 'receipts']) assert.equal(JSON.stringify(detail).includes('"' + forbidden + '"'), false, forbidden);
  assert.deepEqual(clone(f.db.rows), before);
  assert.equal(f.db.meta, null, 'Reading does not migrate or rewrite metadata');
  assert.equal(f.db.commits.length, 0);
});

test('single and batch issuance produce unique hash-only durable state and safe request replay', () => {
  const f = fixture();
  const id = crypto.randomUUID();
  const fields = { quantity: 3, batchId: null, expectedAdminVersion: 0 };
  const created = f.send('admin.accounts.create', fields, id);
  assert.equal(created.issued.length, 3);
  assert.equal(new Set(created.issued.map(item => item.accessCode)).size, 3);
  assert.equal(created.adminVersion, 1);
  for (const issued of created.issued) {
    assert.equal(issued.accessCode.length, 43);
    assert.equal(f.db.rows.find(row => row.gameId === issued.gameId).codeHash, hash(issued.accessCode));
    assert.equal(JSON.stringify(f.db.commits).includes(issued.accessCode), false, 'Plaintext codes never enter transaction journals, receipts or audit');
  }
  const replay = f.send('admin.accounts.create', fields, id);
  assert.equal(replay.replayed, true);
  assert.equal(replay.codesUnavailable, true);
  assert.deepEqual(replay.issued, []);
  assert.equal(f.db.rows.length, 6);
  assert.equal(f.db.commits.length, 1);
  rejects('VALIDATION', () => f.send('admin.accounts.create', { ...fields, quantity: 2 }, id));
  rejects('CONFLICT', () => f.send('admin.accounts.create', fields));
  rejects('VALIDATION', () => f.send('admin.accounts.create', { quantity: 31, expectedAdminVersion: 1 }));
});

test('account changes validate both current versions and every target before any commit or backup', () => {
  const f = fixture();
  const targets = f.targets(['league-001', 'league-002']);
  f.db.rows[1].state.version++;
  rejects('CONFLICT', () => f.send('admin.accounts.change', { operation: 'reset', targets, confirmation: 'RESET' }));
  assert.equal(f.db.commits.length, 0); assert.equal(f.db.backups.length, 0);
  rejects('VALIDATION', () => f.send('admin.accounts.change', { operation: 'disable', targets: [targets[0], targets[0]] }));
  rejects('VALIDATION', () => f.send('admin.accounts.change', { operation: 'disable', targets: [{ gameId: 'league-001', expectedVersion: 0 }] }));
});

test('disable/reactivate and archive/restore preserve progress, hashes and student versions', () => {
  const f = fixture(); finalize(f);
  const original = clone(f.db.rows[0]);
  for (const operation of ['disable', 'reactivate', 'archive', 'restore']) {
    f.send('admin.accounts.change', { operation, targets: f.targets(['league-001']) });
    assert.deepEqual(f.db.rows[0].state, original.state);
    assert.equal(f.db.rows[0].codeHash, original.codeHash);
    assert.equal(f.overview().accounts[0].status, operation === 'disable' ? 'disabled' : operation === 'archive' ? 'archived' : 'active');
  }
  f.send('admin.accounts.change', { operation: 'disable', targets: f.targets(['league-001']) });
  f.send('admin.accounts.change', { operation: 'archive', targets: f.targets(['league-001']) });
  f.send('admin.accounts.change', { operation: 'restore', targets: f.targets(['league-001']) });
  assert.equal(f.db.rows[0].enabled, false, 'Restoring an archived disabled account does not silently reactivate it');
});

test('regeneration requires confirmation and a verified backup, invalidates only the code, and never persists plaintext', () => {
  const f = fixture(); finalize(f);
  const original = clone(f.db.rows[0]);
  const target = f.targets(['league-001']);
  rejects('CONFIRMATION_REQUIRED', () => f.send('admin.accounts.change', { operation: 'regenerate', targets: target }));
  assert.equal(f.db.backups.length, 0);
  const id = crypto.randomUUID(), fields = { operation: 'regenerate', targets: target, confirmation: 'REGENERATE' };
  const changed = f.send('admin.accounts.change', fields, id);
  assert.equal(f.db.backups.length, 1);
  assert.ok(changed.backup.backupId);
  assert.deepEqual(f.db.rows[0].state, original.state);
  assert.notEqual(f.db.rows[0].codeHash, original.codeHash);
  assert.equal(f.db.rows[0].codeHash, hash(changed.issued[0].accessCode));
  assert.equal(JSON.stringify(f.db.commits).includes(changed.issued[0].accessCode), false);
  assert.equal(f.send('admin.accounts.change', fields, id).replayed, true);
  assert.equal(f.db.backups.length, 1);
});

test('reset preserves issued hashes and unrelated fields; bulk deletion requires an exact typed count and retains ID tombstones', () => {
  const f = fixture(); finalize(f);
  const hashBefore = f.db.rows[0].codeHash, versionBefore = f.db.rows[0].state.version;
  f.send('admin.accounts.change', { operation: 'reset', targets: f.targets(['league-001']), confirmation: 'RESET' });
  assert.equal(f.db.rows[0].codeHash, hashBefore);
  assert.equal(f.db.rows[0].state.version, versionBefore + 1);
  assert.equal(f.db.rows[0].state.sport, null);
  assert.equal(f.db.rows[0].state.league, null);
  assert.deepEqual(f.db.rows[0].state.serverOnly, { preserved: 1 });
  const targets = f.targets(['league-001', 'league-002']);
  rejects('CONFIRMATION_REQUIRED', () => f.send('admin.accounts.change', { operation: 'delete', targets, confirmation: 'DELETE' }));
  const removed = f.send('admin.accounts.change', { operation: 'delete', targets, confirmation: 'DELETE 2' });
  assert.deepEqual(removed.deletedIds, ['league-001', 'league-002']);
  assert.equal(f.db.rows.length, 1);
  const created = f.send('admin.accounts.create', { quantity: 1, expectedAdminVersion: removed.adminVersion });
  assert.equal(created.issued[0].gameId, 'league-004', 'Deleted identifiers cannot be confused with a new student account');
});

test('global controls, individual overrides and clearing overrides commit recoverably and remain instructor-only', () => {
  const f = fixture();
  const globals = f.send('admin.controls.set', { feature: 'teamStats', enabled: true, expectedFeatureVersion: 0 });
  assert.equal(globals.featureVersion, 1);
  assert.equal(f.db.commits.at(-1).nextFeatureState.features.teamStats, true);
  f.send('admin.controls.set', { feature: 'teamStats', enabled: false, targets: f.targets(['league-001']) });
  assert.equal(Admin.effectiveFeatures(f.db.meta, 'league-001', f.db.features).teamStats, false);
  assert.equal(Admin.effectiveFeatures(f.db.meta, 'league-002', f.db.features).teamStats, true);
  f.send('admin.controls.set', { feature: 'teamStats', enabled: null, targets: f.targets(['league-001']) });
  assert.equal(Admin.effectiveFeatures(f.db.meta, 'league-001', f.db.features).teamStats, true);
  rejects('CONFLICT', () => f.send('admin.controls.set', { feature: 'teamStats', enabled: false, expectedFeatureVersion: 0 }));
  rejects('VALIDATION', () => f.send('admin.controls.set', { feature: 'futurePerformance', enabled: true, expectedFeatureVersion: 1 }));
  assert.equal(f.db.rows[0].state.version, 5, 'Feature changes do not change student game versions');
});

test('semester batches protect archived progress and reject membership/version changes before bulk operations', () => {
  const f = fixture();
  const batch = f.send('admin.batches.create', { name: 'Fall 2027', expectedAdminVersion: 0 }).batch;
  const created = f.send('admin.accounts.create', { quantity: 2, batchId: batch.batchId, expectedAdminVersion: 1 });
  const ids = created.issued.map(item => item.gameId);
  const currentBatch = f.send('admin.batches.list').batches.find(item => item.batchId === batch.batchId);
  const targets = f.targets(ids);
  rejects('CONFLICT', () => f.send('admin.batches.change', { batchId: batch.batchId, expectedBatchVersion: currentBatch.version, operation: 'archive', targets: targets.slice(0, 1) }));
  f.send('admin.batches.change', { batchId: batch.batchId, expectedBatchVersion: currentBatch.version, operation: 'archive', targets });
  assert.ok(f.db.rows.filter(row => ids.includes(row.gameId)).every(row => !row.enabled));
  assert.equal(f.db.rows[0].enabled, true, 'Other semester accounts remain unchanged');
  assert.equal(f.db.backups.length, 1, 'Bulk archival creates a private backup first');
});

test('login/activity hooks count only explicit logins, deduplicate requests and never retain credentials', () => {
  const f = fixture();
  const id = crypto.randomUUID();
  const login = request('student.login', { accessCode: 'A'.repeat(43) }, id);
  const meta = Admin.recordStudentEvent(null, f.db.rows[0], login, at, undefined, f.db.rows);
  assert.equal(Object.keys(meta.accounts).length, 3);
  assert.equal(meta.accounts['league-001'].loginCount, 1);
  assert.equal(meta.accounts['league-001'].firstLoginAt, at);
  assert.equal(meta.accounts['league-002'].firstLoginAt, null);
  assert.deepEqual(clone(Admin.recordStudentEvent(meta, f.db.rows[0], login, at, undefined, f.db.rows)), clone(meta));
  assert.equal(JSON.stringify(meta).includes('A'.repeat(43)), false);
  const logout = Admin.recordStudentEvent(meta, f.db.rows[0], request('student.logout'), at, undefined, f.db.rows);
  assert.equal(logout.accounts['league-001'].loginCount, 1);
  assert.equal(logout.audit.at(-1).type, 'logout');
  assert.throws(() => Admin.recordStudentEvent(meta, f.db.rows[0], request('student.get'), at, undefined, f.db.rows));
  const reset = Admin.recordStudentEvent(logout, f.db.rows[0], request('admin.resetTeam'), at, f.db.rows[0].state, f.db.rows);
  assert.equal(reset.audit.at(-1).actor, 'instructor');
  assert.equal(reset.accounts['league-001'].loginCount, 1);
});

test('recoverable commit retries cannot create duplicate accounts after an interrupted response', () => {
  const f = fixture();
  const id = crypto.randomUUID(), fields = { quantity: 2, expectedAdminVersion: 0 };
  f.db.failAfterJournal = true;
  assert.throws(() => f.send('admin.accounts.create', fields, id), /Synthetic uncertain/);
  assert.equal(f.db.rows.length, 3);
  assert.equal(JSON.stringify(f.db.pending).includes('accessCode'), false, 'The durable redo plan contains only credential hashes');
  f.recover();
  const replay = f.send('admin.accounts.create', fields, id);
  assert.equal(replay.replayed, true);
  assert.equal(replay.codesUnavailable, true);
  assert.equal(f.db.rows.length, 5);
  assert.equal(f.db.commits.length, 1);
});

test('account/activity pagination, searches and private backup metadata stay bounded and allowlisted', () => {
  const f = fixture(65);
  const first = f.send('admin.accounts.list');
  assert.equal(first.accounts.length, 50); assert.equal(first.nextCursor, '50'); assert.equal(first.total, 65);
  const second = f.send('admin.accounts.list', { cursor: first.nextCursor });
  assert.equal(second.accounts.length, 15); assert.equal(second.nextCursor, null);
  const found = f.send('admin.accounts.list', { query: 'league-065' });
  assert.equal(found.accounts.length, 1);
  rejects('VALIDATION', () => f.send('admin.accounts.list', { limit: 51 }));
  const backup = f.send('admin.backups.create', { expectedAdminVersion: 0 });
  assert.ok(backup.backup.backupId);
  assert.equal(f.send('admin.backups.list').backups[0].count, 65);
  assert.equal(JSON.stringify(f.send('admin.backups.list')).includes('sheetName'), false);
  assert.equal(f.send('admin.backups.download', { backupId: backup.backup.backupId }).snapshot.rows.length, 65);
  rejects('VALIDATION', () => f.send('admin.backups.download', { backupId: '../private' }));
  assert.equal(f.send('admin.activity.list', { eventType: 'backups.create' }).activity.length, 1);
  assert.equal(f.send('admin.activity.list', { from: '2030-01-01T00:00:00Z' }).activity.length, 0);
});

test('bulk audit entries remain discoverable by each affected account and its recorded sport', () => {
  const f = fixture(); finalize(f);
  f.send('admin.accounts.change', { operation: 'disable', targets: f.targets(['league-001', 'league-002']) });
  assert.equal(f.send('admin.activity.list', { gameId: 'league-001', eventType: 'account-disable' }).activity.length, 1);
  assert.equal(f.send('admin.activity.list', { gameId: 'league-002', eventType: 'account-disable' }).activity.length, 1);
  assert.equal(f.send('admin.activity.list', { gameId: 'league-003', eventType: 'account-disable' }).activity.length, 0);
  assert.equal(f.send('admin.activity.list', { sport: 'basketball', eventType: 'account-disable' }).activity.length, 1);
  assert.equal(f.send('admin.accounts.detail', { gameId: 'league-001' }).activity.length, 1);
});

test('all immutable stored records are validated before any account mutation or destructive backup', () => {
  const f = fixture();
  const target = f.targets(['league-001']);
  f.db.rows[2].state.version = -1;
  assert.throws(() => f.send('admin.accounts.change', { operation: 'reset', targets: target, confirmation: 'RESET' }));
  assert.equal(f.db.commits.length, 0);
  assert.equal(f.db.backups.length, 0);
  assert.equal(f.db.rows[0].state.version, 5);
});

test('code source collisions and malformed tokens fail without changing any account', () => {
  const f = fixture();
  f.db.rows[0].codeHash = hash('A'.repeat(43));
  f.deps.newToken = () => 'A'.repeat(43);
  rejects('UNAVAILABLE', () => f.send('admin.accounts.create', { quantity: 1, expectedAdminVersion: 0 }));
  f.deps.newToken = () => 'invalid';
  rejects('UNAVAILABLE', () => f.send('admin.accounts.create', { quantity: 1, expectedAdminVersion: 0 }));
  assert.equal(f.db.commits.length, 0);
  assert.equal(f.db.rows.length, 3);
});

test('an aged-out issuance receipt cannot recreate accounts because its global admin version is stale', () => {
  const f = fixture();
  const id = crypto.randomUUID(), fields = { quantity: 1, expectedAdminVersion: 0 };
  f.send('admin.accounts.create', fields, id);
  for (let version = 0; version < 64; version++) f.send('admin.controls.set', { feature: 'teamStats', enabled: version % 2 === 0, expectedFeatureVersion: version });
  assert.equal(f.db.meta.receipts.length, 64);
  rejects('CONFLICT', () => f.send('admin.accounts.create', fields, id));
  assert.equal(f.db.rows.length, 4);
});

test('activity retention is bounded, reports dropped history, and preserves recorded-since context', () => {
  const f = fixture();
  const meta = clone(Admin.normalizeMeta(null, f.db.rows, at));
  meta.audit = Array.from({ length: Admin.auditRetention }, (_, index) => ({ eventId: 'event-' + index, requestId: crypto.randomUUID(), at: '2026-12-19T00:00:00.000Z', type: 'login', gameId: 'league-001', sport: null, actor: 'student', details: {} }));
  const updated = Admin.recordStudentEvent(meta, f.db.rows[0], request('student.login', { accessCode: 'A'.repeat(43) }), at, undefined, f.db.rows);
  assert.equal(updated.audit.length, 20000);
  assert.equal(updated.activityDroppedBefore, '2026-12-19T00:00:00.000Z');
  assert.equal(updated.trackingSince, at);
  assert.equal(updated.audit.at(-1).type, 'login');
  assert.equal(updated.accounts['league-001'].loginCount, 1);
});

test('100 maximum-sized versioned targets fit the existing API body limit and larger batches are rejected', () => {
  const maximum = Admin.maxTargets;
  assert.equal(maximum, 100);
  const targets = Array.from({ length: maximum }, (_, index) => ({ gameId: 'league-' + String(index + 1).padStart(3, '0'), expectedVersion: Number.MAX_SAFE_INTEGER, expectedRecordVersion: Number.MAX_SAFE_INTEGER }));
  const payload = { ...request('admin.batches.change', { batchId: crypto.randomUUID(), expectedBatchVersion: Number.MAX_SAFE_INTEGER, operation: 'delete', confirmation: 'DELETE ' + maximum, targets }), sessionToken: 'A'.repeat(43) };
  assert.ok(Buffer.byteLength(JSON.stringify(payload), 'utf8') < Storage.maxBodyBytes, 'The largest supported numeric revisions still fit the request envelope');
  const f = fixture(maximum + 1);
  const all = f.db.rows.map(row => ({ gameId: row.gameId, expectedVersion: 0, expectedRecordVersion: row.state.version }));
  rejects('VALIDATION', () => f.send('admin.accounts.change', { operation: 'disable', targets: all }));
  assert.equal(f.db.commits.length, 0);
  assert.equal(f.send('admin.accounts.change', { operation: 'disable', targets: all.slice(0, maximum) }).accounts.length, maximum);
});

test('deleting an entire custom semester removes its empty batch while preserving the legacy batch', () => {
  const f = fixture();
  const batch = f.send('admin.batches.create', { name: 'Temporary verification semester', expectedAdminVersion: 0 }).batch;
  const created = f.send('admin.accounts.create', { quantity: 2, batchId: batch.batchId, expectedAdminVersion: 1 });
  const ids = created.issued.map(item => item.gameId);
  const current = f.send('admin.batches.list').batches.find(item => item.batchId === batch.batchId);
  const removed = f.send('admin.batches.change', { batchId: batch.batchId, expectedBatchVersion: current.version, operation: 'delete', targets: f.targets(ids), confirmation: 'DELETE 2' });
  assert.equal(removed.deletedBatchId, batch.batchId);
  const batches = f.send('admin.batches.list').batches;
  assert.equal(batches.some(item => item.batchId === batch.batchId), false);
  assert.equal(batches.some(item => item.batchId === 'legacy'), true);
  assert.deepEqual(f.db.rows.map(row => row.gameId), ['league-001', 'league-002', 'league-003']);
});

test('new dashboard issuance resamples numeric/hyphen prefixes for lossless CSV while preserving legacy credentials', () => {
  const f = fixture();
  const legacy = '-1' + 'A'.repeat(41);
  f.db.rows[0].codeHash = hash(legacy);
  const existing = clone(f.db.rows);
  const candidates = ['1'.repeat(43), '-1' + 'b'.repeat(41), 'C'.repeat(43)];
  let attempts = 0;
  f.deps.newToken = () => candidates[attempts++];
  const result = f.send('admin.accounts.create', { quantity: 1, expectedAdminVersion: 0 });
  assert.equal(attempts, 3, 'Nonletter-leading random tokens are resampled, not modified');
  const issued = result.issued[0];
  assert.match(issued.accessCode, /^[A-Za-z][A-Za-z0-9_-]{42}$/);
  assert.equal(issued.accessCode, 'C'.repeat(43));
  assert.equal(f.db.rows.find(row => row.gameId === issued.gameId).codeHash, hash(issued.accessCode));
  assert.equal(JSON.stringify(f.db.commits).includes(issued.accessCode), false);
  assert.deepEqual(f.db.rows.slice(0, existing.length), existing, 'Existing minus-leading credentials and saved progress remain unchanged');
  const exhausted = fixture();
  let rejectedAttempts = 0;
  exhausted.deps.newToken = () => { rejectedAttempts++; return '-1' + 'D'.repeat(41); };
  rejects('UNAVAILABLE', () => exhausted.send('admin.accounts.create', { quantity: 1, expectedAdminVersion: 0 }));
  assert.equal(rejectedAttempts, 8, 'The existing bounded allocation loop is retained');
  assert.equal(exhausted.db.commits.length, 0);
  assert.equal(exhausted.db.backups.length, 0);
  assert.equal(exhausted.db.rows.length, 3);
});

test('weekly controls migrate legacy access, remain independent, and preserve every saved league', () => {
  const f = fixture(); finalize(f);
  f.db.features.features.recruiting = false;
  f.db.features.features.teamStats = true;
  const before = clone(f.db.rows);
  let controls = f.send('admin.controls.get');
  assert.equal(controls.weeks.week1, false); assert.equal(controls.weeks.week2, false);
  assert.equal(controls.features.teamStats, true);
  assert.equal(controls.weekCatalog.length, 16); assert.equal(controls.weekCatalog[2].implemented, true); assert.equal(controls.weekCatalog[3].implemented, true);
  assert.equal(controls.weekCatalog[4].implemented, true); assert.equal(controls.weekCatalog[5].implemented, true); assert.equal(controls.weekCatalog[6].implemented, true); assert.equal(controls.weekCatalog[7].implemented, true); assert.equal(controls.weekCatalog[8].implemented, true); assert.equal(controls.weeks.week9, false); assert.equal(controls.weekCatalog[9].implemented, true); assert.equal(controls.weeks.week10, false); assert.equal(controls.weekCatalog[10].implemented, true); assert.equal(controls.weeks.week11, false); assert.equal(controls.weekCatalog[11].implemented, true); assert.equal(controls.weeks.week12, false); assert.equal(controls.weekCatalog[12].implemented, true);
  assert.equal(controls.weeks.week13, false); assert.equal(controls.weekCatalog[13].implemented, true);
  assert.equal(controls.weeks.week14,false);
  assert.equal(controls.features.playoffs,false);
  assert.equal(controls.weeks.week15,false);
  assert.deepEqual(Array.from(controls.weekCatalog[14].features),['offseason','boardFinal']);
  assert.ok(controls.weekCatalog.slice(15).every(entry=>!entry.implemented));
  assert.equal(controls.weeks.week5, false); assert.equal(controls.features.coachesPoll, false);
  assert.equal(controls.weeks.week4, false);
  assert.equal(controls.features.boardReports, false);
  const id = crypto.randomUUID();
  const fields = { week: 'week2', enabled: true, expectedFeatureVersion: controls.featureVersion };
  const changed = f.send('admin.controls.set', fields, id);
  assert.equal(changed.weeks.week1, false); assert.equal(changed.weeks.week2, true);
  assert.equal(f.send('admin.controls.set', fields, id).replayed, true);
  assert.deepEqual(f.db.rows, before, 'Class locks must never rewrite student leagues');
  rejects('CONFLICT', () => f.send('admin.controls.set', { ...fields, enabled: false }));
  rejects('VALIDATION', () => f.send('admin.controls.set', { week: 'week16', enabled: true, expectedFeatureVersion: changed.featureVersion }));
  const unlocked = f.send('admin.controls.set', { week: 'week14', enabled: true, expectedFeatureVersion: changed.featureVersion });
  assert.equal(unlocked.weeks.week14,true);
  assert.equal(unlocked.weeks.week13,false);
  assert.equal(unlocked.features.playoffs,true);
  const waiting = f.send('admin.accounts.detail', { gameId:'league-001' });
  assert.equal(waiting.account.availableWeeks.week14,false);
  assert.equal(waiting.record.features.playoffs,false);
  assert.equal(waiting.record.league.playoffs,undefined);
  const opened = f.send('admin.controls.set', { week: 'week4', enabled: true, expectedFeatureVersion: unlocked.featureVersion });
  assert.equal(opened.weeks.week4, true); assert.equal(opened.weeks.week3, false); assert.equal(opened.features.boardReports, true);
  const locked = f.send('admin.controls.set', { week: 'week4', enabled: false, targets: f.targets(['league-001']) });
  assert.equal(locked.accounts[0].effectiveWeeks.week4, false);
  assert.equal(locked.accounts[0].weekOverrides.week4, false);
  assert.equal(Admin.effectiveFeatures(f.db.meta, 'league-002', f.db.features).boardReports, true);
  const inherited = f.send('admin.controls.set', { week: 'week4', enabled: null, targets: f.targets(['league-001']) });
  assert.equal(inherited.accounts[0].effectiveWeeks.week4, true);
  assert.equal(inherited.accounts[0].availableWeeks.week4, false);
  const individual = f.send('admin.controls.set', { week: 'week2', enabled: false, targets: f.targets(['league-001']) });
  assert.equal(individual.accounts[0].effectiveWeeks.week2, false);
  assert.equal(individual.accounts[0].weekOverrides.week2, false);
  assert.equal(Admin.effectiveFeatures(f.db.meta, 'league-002', f.db.features).statisticalRates, true);
  f.send('admin.controls.set', { week: 'week2', enabled: null, targets: f.targets(['league-001']) });
  assert.equal(Admin.effectiveFeatures(f.db.meta, 'league-001', f.db.features).statisticalRates, true);
  assert.deepEqual(f.db.rows, before);
});

test('legacy league recruiting override survives weekly migration and explicit weekly override supersedes it', () => {
  const f = fixture();
  f.send('admin.controls.set', { feature: 'recruiting', enabled: false, targets: f.targets(['league-001']) });
  f.send('admin.controls.set', { week: 'week2', enabled: true, expectedFeatureVersion: 0 });
  let league = f.send('admin.accounts.detail', { gameId: 'league-001' }).account;
  assert.equal(league.effectiveWeeks.week1, false); assert.equal(league.effectiveWeeks.week2, true);
  f.send('admin.controls.set', { week: 'week1', enabled: true, targets: f.targets(['league-001']) });
  league = f.send('admin.accounts.detail', { gameId: 'league-001' }).account;
  assert.equal(league.effectiveWeeks.week1, true); assert.equal(league.featureOverrides.recruiting, undefined);
  f.send('admin.controls.set', { week: 'week1', enabled: null, targets: f.targets(['league-001']) });
  assert.equal(Admin.effectiveFeatures(f.db.meta, 'league-001', f.db.features).recruiting, true);
});

test('custom league IDs follow an account without changing the game, code, login history or weekly access', () => {
  const f = fixture(); finalize(f);
  const gameId = 'league-001';
  f.db.meta = clone(Admin.recordStudentEvent(null, f.db.rows[0], request('student.login'), at, undefined, f.db.rows));
  f.send('admin.controls.set', { week: 'week3', enabled: true, targets: f.targets([gameId]) });
  const before = clone(f.db.rows), target = f.targets([gameId])[0], requestId = crypto.randomUUID();
  const fields = { target, leagueId: 'West-07' };
  const result = f.send('admin.accounts.changeLeagueId', fields, requestId);
  assert.equal(result.accounts[0].leagueId, 'West-07');
  assert.equal(result.accounts[0].accountVersion, target.expectedVersion + 1);
  assert.equal(result.accounts[0].recordVersion, target.expectedRecordVersion);
  assert.equal(result.accounts[0].loginCount, 1);
  assert.equal(result.accounts[0].weekOverrides.week3, true);
  assert.deepEqual(f.db.rows, before);
  assert.equal(f.db.commits.at(-1).metadataOnly, true);
  assert.equal(f.send('admin.accounts.changeLeagueId', fields, requestId).replayed, true);
  assert.equal(f.send('admin.accounts.list', { query: 'west-07' }).accounts[0].gameId, gameId);
  assert.equal(f.send('admin.accounts.list', { query: gameId }).total, 0);
  const detail = f.send('admin.accounts.detail', { gameId });
  assert.ok(detail.activity.every(event => event.leagueId === 'West-07'));
  assert.equal(detail.activity[0].details.previousLeagueId, gameId);
  assert.equal(detail.activity[0].details.newLeagueId, 'West-07');
  assert.equal(JSON.stringify(detail.record).includes('West-07'), false);
  rejects('CONFLICT', () => f.send('admin.accounts.changeLeagueId', { target, leagueId: 'other' }));
  rejects('CONFLICT', () => f.send('admin.accounts.changeLeagueId', { target: { ...f.targets([gameId])[0], expectedRecordVersion: 0 }, leagueId: 'other' }));
  rejects('VALIDATION', () => f.send('admin.accounts.changeLeagueId', { ...fields, leagueId: 'other' }, requestId));
});

test('league IDs are anonymous, unique across statuses and released only on rename or permanent deletion', () => {
  const f = fixture(), change = (id, leagueId) => f.send('admin.accounts.changeLeagueId', { target: f.targets([id])[0], leagueId });
  for (const value of ['', 'league-001', 'LEAGUE-002', 'a'.repeat(25), 'a b', 'a@b', '<id>', '=NOW()', '__proto__', null, ['ok'], 'synthetic-issued-code-3'])
    rejects('VALIDATION', () => change('league-001', value));
  assert.equal(f.db.commits.length, 0);
  change('league-001', 'west-07');
  for (const operation of ['disable', 'archive']) {
    f.send('admin.accounts.change', { operation, targets: f.targets(['league-001']) });
    rejects('VALIDATION', () => change('league-002', 'WEST-07'));
  }
  const created = f.send('admin.accounts.create', { quantity: 2, expectedAdminVersion: f.overview().adminVersion });
  assert.deepEqual(created.accounts.map(a => a.leagueId), ['league-001', 'league-004']);
  f.db.meta = clone(Admin.recordStudentEvent(f.db.meta, f.db.rows[1], request('student.login'), at, undefined, f.db.rows));
  const targets = f.targets(['league-001','league-002']);
  f.send('admin.accounts.change', { operation: 'delete', targets, confirmation: 'DELETE 2' });
  assert.equal(f.db.meta.accounts['league-001'], undefined);
  assert.equal(f.db.meta.accounts['league-002'], undefined);
  assert.ok(f.db.meta.audit.some(event => event.type === 'login'));
  assert.equal(f.send('admin.activity.list', { eventType: 'login' }).total, 0);
  const renamed = change('league-003', 'West-07').accounts[0];
  assert.equal(renamed.loginCount, 0);
  assert.deepEqual(f.send('admin.activity.list', { gameId: renamed.gameId }).activity.map(e => e.type), ['accounts.changeLeagueId']);
  assert.deepEqual(f.overview().recentActivity.find(e => e.type === 'account-delete').leagueIds, ['west-07 (deleted)', 'league-002 (deleted)']);
  const next = f.send('admin.accounts.create', { quantity: 1, expectedAdminVersion: f.overview().adminVersion });
  assert.equal(next.accounts[0].leagueId, 'league-002');
  assert.notEqual(next.accounts[0].gameId, 'league-002');
  rejects('NOT_FOUND', () => f.send('admin.accounts.changeLeagueId', { target: targets[1], leagueId: 'stray' }));
});

test('a multi-week class change commits once, respects prerequisites and leaves overrides and games intact', () => {
  const f = fixture(); finalize(f);
  const games = clone(f.db.rows);
  f.send('admin.controls.set', { targets: f.targets(['league-001']), week: 'week2', enabled: false });
  const accounts = clone(f.db.meta.accounts);
  const fields = { weeks: ['week2','week3','week15'], expectedFeatureVersion: 0, enabled: true };
  const id = crypto.randomUUID(), start = f.db.commits.length;
  const result = f.send('admin.controls.set', fields, id);
  assert.equal(result.featureVersion, 1);
  assert.equal(result.weeks.week4, false);
  for (const key of ['statisticalRates','playingTime','offseason','boardFinal']) assert.equal(result.features[key], true);
  assert.deepEqual(result.selectedWeeks, fields.weeks);
  assert.deepEqual(f.db.meta.audit.at(-1).details.weeks, fields.weeks);
  assert.equal(f.db.meta.audit.at(-1).details.enabled, true);
  assert.equal(f.db.commits.at(-1).metadataOnly, true);
  assert.equal(f.send('admin.controls.set', fields, id).replayed, true);
  rejects('CONFLICT', () => f.send('admin.controls.set', { ...fields, enabled: false }));
  assert.equal(f.db.commits.length, start + 1);
  const view = f.send('admin.controls.get');
  assert.equal(view.accounts[0].effectiveWeeks.week2, false);
  assert.equal(view.accounts[1].effectiveWeeks.week2, true);
  assert.equal(view.accounts[0].availableWeeks.week3, false);
  const all = view.weekCatalog.filter(week => week.implemented).map(week => week.key);
  const locked = f.send('admin.controls.set', { weeks: all, expectedFeatureVersion: 1, enabled: false });
  assert.equal(locked.featureVersion, 2);
  assert.ok(Object.values(locked.weeks).every(value => !value));
  assert.deepEqual(f.db.meta.accounts, accounts);
  assert.deepEqual(f.db.rows, games);
});

test('multi-week changes reject invalid or ambiguous selections before writing any changes', () => {
  const f = fixture();
  const base = { weeks: ['week1','week4'], enabled: true, expectedFeatureVersion: 0 };
  for (const invalid of [{ weeks: [] }, { weeks: 'week1' }, { weeks: null }, { weeks: ['week1','week1'] },
    { weeks: ['week1','week16'] }, { weeks: ['week4','future'] }, { weeks: ['week1',null] },
    { week:'week3' }, { feature:'recruiting' }, { targets: f.targets(['league-001']) }])
    rejects('VALIDATION', () => f.send('admin.controls.set', { ...base, ...invalid }));
  rejects('CONFLICT', () => f.send('admin.controls.set', { ...base, enabled: null }));
  assert.equal(f.db.commits.length, 0);
  assert.equal(f.db.meta, null);
});

test('multi-week league overrides change only the selected accounts and weeks, including restoring defaults', () => {
  const f = fixture(), ids = ['league-001','league-003'], before = clone(f.db.rows);
  f.send('admin.controls.set', { targets:f.targets(ids), feature:'recruiting', enabled:false });
  const global = clone(f.db.features), targets = f.targets(ids), weeks = ['week2','week15'];
  const changed = f.send('admin.controls.set', { targets, weeks, enabled:true });
  assert.deepEqual(changed.affectedIds, ids);
  for (const account of changed.accounts) {
    assert.deepEqual(account.weekOverrides, {week2:true,week15:true});
    assert.equal(account.accountVersion, 2);
    assert.equal(account.effectiveWeeks.week1, false);
  }
  const stale = f.targets(ids);
  stale[1].expectedRecordVersion++;
  rejects('CONFLICT', () => f.send('admin.controls.set', {targets:stale, weeks, enabled:false}));
  assert.deepEqual(f.db.meta.accounts['league-001'].weekOverrides, {week2:true,week15:true});
  const reset = f.send('admin.controls.set', {targets:f.targets(ids), weeks:['week1',...weeks], enabled:null});
  for (const account of reset.accounts) {
    assert.deepEqual(account.weekOverrides, {});
    assert.equal(account.effectiveWeeks.week1, true);
    assert.equal(account.effectiveWeeks.week2, false);
    assert.equal(account.featureOverrides.recruiting, undefined);
  }
  assert.deepEqual(f.db.meta.accounts['league-002'].weekOverrides, {});
  assert.deepEqual(f.db.features, global);
  assert.deepEqual(f.db.rows, before);
});
