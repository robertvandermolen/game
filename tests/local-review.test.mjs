import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';

// Explicit opt-in: this test completes only the disposable league-802 fixture.
// It neither reads production configuration nor changes the main review team.
const enabled = process.env.SM400_LOCAL_REVIEW_INTEGRATION === '1';
const require = createRequire(import.meta.url);
const League = require('../backend/apps_script/League.gs');
const storeURL = new URL('../.local/recruiting-review/store.json', import.meta.url);
const base = 'http://127.0.0.1:8765';

test('isolated review HTTP API persists a distinct league and handles duplicate and stale recruiting requests', { skip: !enabled }, async () => {
  const readStore = async () => JSON.parse(await readFile(storeURL, 'utf8'));
  const initialStore = await readStore();
  assert.equal(initialStore.localReviewOnly, true, 'Only the isolated review store is permitted');
  const fixture = initialStore.codes.find(item => item.gameId === 'league-802');
  assert.ok(fixture && fixture.variant === 'womens-basketball', 'The designated disposable fixture must exist');
  const accessCode = fixture.accessCode;
  const payload = (action, fields = {}, requestId = randomUUID()) => ({ apiVersion: 1, requestId, action, ...fields });
  const send = async request => {
    const response = await fetch(base + '/__local/api', {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body: JSON.stringify(request)
    });
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /^application\/json/);
    const result = await response.json();
    assert.equal(result.requestId, request.requestId);
    assert.equal(result.apiVersion, 1);
    return result;
  };
  const student = (action, fields = {}, requestId) => send(payload(action, { accessCode, ...fields }, requestId));
  const get = async () => {
    const result = await student('student.get'); assert.equal(result.ok, true);
    assert.equal(result.data.record.gameId, 'league-802');
    return result.data.record;
  };
  const publicOnly = record => {
    assert.equal(record.saveSchemaVersion, 3);
    assert.equal(record.stage, 'team-home');
    assert.ok(record.organization && record.league);
    const serialized = JSON.stringify(record);
    for (const value of [accessCode, initialStore.adminToken, ...initialStore.rows.map(row => row.codeHash)]) assert.equal(serialized.includes(value), false, 'Credentials and hashes must be absent');
    for (const key of ['seed', 'receipts', 'portraitAssignments', 'codeHash', 'serverOnly', 'potential', 'futureAbility']) assert.equal(serialized.includes('"' + key + '"'), false, 'Private state must be absent');
    assert.deepEqual(Object.keys(record).sort(), ['gameId', 'sport', 'version', 'updatedAt', 'saveSchemaVersion', 'stage', 'teamDraft', 'organization', 'league', 'features'].sort());
    assert.ok(record.league.opponents.every(opponent => !('roster' in opponent) && !('history' in opponent) && Number.isSafeInteger(opponent.rosterCount)));
    for (const flag of ['traditionalScouting', 'teamStats', 'advancedAnalytics', 'gameLog']) assert.equal(typeof record.features[flag], 'boolean');
    assert.equal(record.features.traditionalScouting, true);
  };
  const persisted = async record => {
    const disk = await readStore();
    assert.equal(disk.localReviewOnly, true);
    const row = disk.rows.find(item => item.gameId === 'league-802');
    assert.equal(row.state.version, record.version);
    const compact = League.validate(row.state.league, row.state.organization);
    const projection = League.project(compact, row.state.organization);
    assert.equal(JSON.stringify(projection.roster), JSON.stringify(record.league.roster));
    assert.equal(JSON.stringify(projection.candidates), JSON.stringify(record.league.candidates));
    assert.equal(projection.budget, record.league.budget);
    assert.equal(projection.payroll, record.league.payroll);
    assert.equal(projection.leagueId, record.league.leagueId);
    const main = disk.rows.find(item => item.gameId === 'league-801');
    if (main.state.league) {
      assert.ok(compact.seed !== main.state.league.seed, 'Same-sport records need independent private seeds');
      assert.ok(compact.leagueId !== main.state.league.leagueId, 'Same-sport records need independent league IDs');
      const other = League.project(main.state.league, main.state.organization);
      assert.ok(JSON.stringify(other.roster.map(p => p.name)) !== JSON.stringify(projection.roster.map(p => p.name)), 'Same-sport fictional rosters must differ');
    }
    return row.state;
  };

  const health = await send(payload('health'));
  assert.equal(health.ok, true);
  let record = await get();
  if (!record.league) {
    const initialized = await student('student.league.initialize', { expectedVersion: record.version });
    assert.equal(initialized.ok, true);
    record = initialized.data.record;
  }
  publicOnly(record);
  await persisted(record);
  const alreadyInitialized = await student('student.league.initialize', { expectedVersion: record.version });
  assert.equal(alreadyInitialized.ok, true);
  assert.equal(alreadyInitialized.data.record.version, record.version);
  const forged = await student('student.get', { gameId: 'league-801' });
  assert.equal(forged.ok, false);
  assert.equal(forged.error.code, 'VALIDATION');
  const originalBudget = record.league.budget;
  const originalRosterLength = record.league.roster.length;
  const originalState = await persisted(record);
  let signingCount = 0;
  while (!record.league.complete) {
    const candidate = record.league.candidates.filter(player => player.recruitable).sort((a, b) => a.salary - b.salary)[0];
    assert.ok(candidate, 'A legal affordable candidate must remain');
    const shortlisted = await student('student.league.shortlist', { expectedVersion: record.version, playerId: candidate.id, selected: true });
    assert.equal(shortlisted.ok, true);
    record = shortlisted.data.record;
    assert.ok(record.league.shortlistIds.includes(candidate.id));
    const before = record;
    const request = payload('student.league.sign', { accessCode, expectedVersion: before.version, playerId: candidate.id });
    const signed = await send(request);
    assert.equal(signed.ok, true);
    record = signed.data.record;
    signingCount += 1;
    assert.equal(record.version, before.version + 1);
    assert.equal(record.league.budget, before.league.budget - candidate.salary);
    assert.equal(record.league.payroll, before.league.payroll + candidate.salary);
    assert.equal(record.league.roster.length, before.league.roster.length + 1);
    assert.equal(record.league.candidates.some(player => player.id === candidate.id), false);
    assert.equal(record.league.shortlistIds.includes(candidate.id), false);
    const joined = record.league.roster.find(player => player.id === candidate.id);
    for (const key of ['portraitId', 'name', 'stats', 'report', 'salary', 'position']) assert.equal(JSON.stringify(joined[key]), JSON.stringify(candidate[key]));
    assert.equal(joined.team.name, record.organization.homeCity + ' ' + record.organization.nickname);
    const replay = await send(request);
    assert.equal(replay.ok, true);
    assert.equal(replay.data.replayed, true);
    assert.equal(replay.data.record.version, record.version);
    assert.equal(replay.data.record.league.budget, record.league.budget);
    const stale = await student('student.league.sign', { expectedVersion: before.version, playerId: candidate.id });
    assert.equal(stale.ok, false);
    assert.equal(stale.error.code, 'CONFLICT');
    const duplicate = await student('student.league.sign', { expectedVersion: record.version, playerId: candidate.id });
    assert.equal(duplicate.ok, false);
    assert.equal(duplicate.error.code, 'ALREADY_SIGNED');
    assert.equal(JSON.stringify((await persisted(record)).league.portraitAssignments), JSON.stringify(originalState.league.portraitAssignments));
    publicOnly(record);
    const reread = await get();
    assert.equal(JSON.stringify(reread), JSON.stringify(record), 'A separate HTTP read must restore confirmed progress');
  }
  assert.equal(record.league.roster.length, record.league.totalSpots);
  assert.equal(record.league.roster.length, originalRosterLength + signingCount);
  assert.ok(record.league.budget <= originalBudget);
  assert.deepEqual(record.league.openings, []);
  assert.equal(record.league.candidates.length, 15 - originalState.league.signedIds.length - signingCount);

  const remaining = record.league.candidates.slice(0, 2);
  const competing = await Promise.all(remaining.map(player => student('student.league.shortlist', { expectedVersion: record.version, playerId: player.id, selected: true })));
  assert.equal(competing.filter(result => result.ok).length, 1);
  assert.equal(competing.filter(result => !result.ok && result.error.code === 'CONFLICT').length, 1);
  const completed = await get();
  assert.equal(completed.league.budget, record.league.budget);
  assert.equal(completed.version, record.version + 1);
  await persisted(completed);
  for (const pathname of ['/game/.local/config.json', '/game/.local/recruiting-review/store.json', '/game/SM400-Portraits-v3/README.md', '/game/review-only/index.mjs', '/game/sources/ws28.webp']) {
    assert.equal((await fetch(base + pathname)).status, 404, 'Unpublished files must remain unavailable');
  }
});
