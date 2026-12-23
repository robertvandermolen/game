'use strict';
/* Pure, nonplayable controller fixtures. Never opens a server or a live account. */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ctx = vm.createContext({});
for (const file of ['Week2.gs', 'News.gs', 'Season.gs', 'League.gs', 'Core.gs', 'Admin.gs']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../backend/apps_script', file), 'utf8'), ctx, { filename: file });
const { SportsStorage: Storage, LeagueCore: League, Week2Core: Week2, SeasonCore: Season, AdminCore: Admin } = ctx;
const clone = value => JSON.parse(JSON.stringify(value));
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const at = '2026-12-23T18:00:00.000Z', code = 'fictional-week3-test-code', session = 'F'.repeat(43);
const sports = ['mens-basketball', 'womens-basketball', 'mens-soccer', 'womens-soccer', 'mens-volleyball', 'womens-volleyball', 'baseball', 'softball', 'football'];
const branding = { homeCity: 'Fixture Bay', nickname: 'Foxes', primaryColor: '#183D82', secondaryColor: '#78C5FC', logoId: 'foxes' };
function buildRow(sport, { recruited = true, confirmed = true, generatorVersion = 2, variant = 1 } = {}) {
  const organization = { ...branding, organizationId: '10000000-0000-4000-8000-000000000001', sport, creationStatus: 'created', createdAt: at };
  let league = League.create({ sport, organization, seed: 'week3-controller-fixture-' + variant + '-' + sport, leagueId: 'fixture-league-' + variant });
  if (generatorVersion === 1) league.generatorVersion = 1;
  if (recruited) {
    while (!League.completion(league).week1) {
      const candidate = League.project(league, organization).candidates.find(player => player.recruitable);
      assert.ok(candidate, sport + ' must retain a viable recruiting completion');
      league = League.apply(league, organization, { type: 'sign', playerId: candidate.id, recordedAt: at });
    }
  }
  if (recruited && confirmed) {
    const full = League.project(league, organization), choices = [], used = new Set();
    for (const slot of Week2.lineupConfig(full.sportKey).slots) {
      const eligible = full.roster.filter(player => slot.positions.includes(player.position));
      const starter = eligible.find(player => !used.has(player.id));
      const alternative = eligible.find(player => player.id !== starter?.id);
      const rate = Week2.catalog(full.sportKey).find(rate => starter && alternative && Week2.calculate(starter, rate)?.value != null && Week2.calculate(alternative, rate)?.value != null);
      if (!starter || !alternative || !rate) continue;
      choices.push({ slotId: slot.id, starterId: starter.id, alternativeId: alternative.id, rateId: rate.id }); used.add(starter.id);
      if (choices.length === 3) break;
    }
    assert.equal(choices.length, 3, sport + ' must support its Week 2 decisions');
    league = League.apply(league, organization, { type: 'lineup', decisions: choices, confirm: true, recordedAt: at });
  }
  return { gameId: 'league-001', codeHash: hash(code), enabled: true, state: Storage.normalizeState({ sport, organization, stage: 'team-home', teamDraft: branding, league, version: 17, updatedAt: at, receipts: [], privateFixture: 'not public' }) };
}
function fixture(sport = 'mens-basketball', options) {
  const db = { rows: [clone(buildRow(sport, options))], meta: null, held: false, commits: 0, pending: null, interrupt: false, flushFailure: false,
    features: { featureVersion: 0, features: { traditionalScouting: true, recruiting: true }, weeks: { week1: true, week2: true, week3: true }, receipts: [] } };
  function applyPlan(plan) { assert.equal(db.held, true); db.rows = clone(plan.rows); db.meta = clone(plan.nextMeta); if (plan.nextFeatureState) db.features = clone(plan.nextFeatureState); db.pending = null; db.commits++; }
  function commit(plan) { assert.equal(db.held, true); db.pending = clone(plan); if (db.interrupt) { db.interrupt = false; throw Error('Fictional interrupted durable transaction'); } applyPlan(db.pending); }
  const dependencies = {
    adminTokenHash: hash('Z'.repeat(43)), hash, now: () => at, newId: () => crypto.randomUUID(), isConfigured: () => { assert.equal(db.held, true); return true; },
    lock: { tryLock() { if (db.held) return false; db.held = true; return true; }, releaseLock() { db.held = false; } },
    flush() { assert.equal(db.held, true); if (db.flushFailure) { db.flushFailure = false; throw Error('Fictional lost flush confirmation'); } },
    readFeatureState: () => { assert.equal(db.held, true); return clone(db.features); },
    writeFeatureState: value => { assert.equal(db.held, true); db.features = clone(value); },
    effectiveFeatures: (row, flags) => Admin.effectiveFeatures(db.meta, row.gameId, flags),
    repository: { readAll() { assert.equal(db.held, true); return clone(db.rows); }, writeState(row, state) { assert.equal(db.held, true); db.rows.find(item => item.gameId === row.gameId).state = clone(state); db.commits++; } },
    recover() { assert.equal(db.held, true); if (db.pending) applyPlan(db.pending); },
    recordStudentActivity(row, request, rows, nextState) {
      const updated = rows.map(item => item.gameId === row.gameId && nextState ? { ...item, state: nextState } : item);
      const nextMeta = Admin.recordStudentEvent(db.meta, row, request, at, nextState, updated);
      commit({ rows: updated, nextMeta });
    }
  };
  const admin = Admin.createService({ now: () => at, newId: () => crypto.randomUUID(), newToken: () => 'Q'.repeat(43), hash,
    normalizeState: Storage.normalizeState, projectRecord: Storage.publicRecord,
    readAdminMeta: () => clone(db.meta), readFeatureState: () => clone(db.features), commitAdminTransaction: commit,
    fail: Storage.fail });
  dependencies.handleDashboard = (request, rows) => {
    if (request.sessionToken !== session) Storage.fail('AUTH', 'Fictional instructor authorization required.', false);
    return admin.handle(request, rows, { authorized: true, subjectHash: hash('fictional instructor') });
  };
  const service = Storage.createService(dependencies);
  const send = (action, fields = {}, requestId = crypto.randomUUID()) => clone(service.handle({ apiVersion: 1, action, requestId, ...fields }));
  const get = () => { const result = send('student.get', { accessCode: code }); assert.equal(result.ok, true, JSON.stringify(result)); return result.data.record; };
  const advance = (record = get(), id) => send('student.league.seasonAdvance', { accessCode: code, expectedVersion: record.version }, id);
  return { db, send, get, advance };
}
function firstDecision(season) {
  const pair = season.pairs[0];
  assert.ok(pair, 'A valid roster must offer an eligible starter/reserve comparison');
  return { starterId: pair.starterId, reserveId: pair.reserveId, statisticId: pair.statisticIds[0], adjustment: 'more' };
}

test('Week 3 starts locked; independent instructor unlocks never bypass any earlier completion', () => {
  const defaults = clone(Storage.normalizeFeatures(null));
  assert.equal(defaults.weeks.week3, false); assert.equal(defaults.features.currentSeason, false);
  for (const options of [{ recruited: false, confirmed: false }, { recruited: true, confirmed: false }]) {
    const f = fixture('mens-basketball', options), before = clone(f.db.rows), record = f.get();
    assert.equal(record.weeks.week3, true); assert.equal(record.progression.availableWeeks.week3, false);
    for (const key of ['currentSeason', 'performanceAnalysis', 'playingTime', 'gameLog']) assert.equal(record.features[key], false, key);
    assert.equal(record.league.season, undefined);
    assert.equal(f.advance(record).error.code, 'FEATURE_LOCKED');
    assert.equal(f.send('student.league.playingTime', { accessCode: code, expectedVersion: record.version, decision: { starterId: 'fake', reserveId: 'fake2', statisticId: 'points', adjustment: 'more' }, confirmed: true }).error.code, 'FEATURE_LOCKED');
    assert.deepEqual(f.db.rows, before); assert.equal(f.db.commits, 0);
    for (let n = 4; n <= 16; n++) assert.equal(record.weeks['week' + n], false);
  }
});

test('all nine sports persist exactly five independent opening games and a valid Week 3 decision without changing historical player data', () => {
  for (const sport of sports) {
    const f = fixture(sport), original = f.get(), historical = clone(original.league.roster), id = crypto.randomUUID();
    assert.equal(original.league.season, null);
    const result = f.advance(original, id); assert.equal(result.ok, true, sport + ': ' + JSON.stringify(result));
    const record = result.data.record, season = record.league.season;
    assert.equal(season.completedGames, 5, sport);
    assert.deepEqual(record.league.roster, historical, sport + ': recruiting history and rates remain historical');
    assert.equal(record.progression.completedWeeks.week3, false);
    const raw = JSON.stringify(f.db.rows[0].state.league.season), version = record.version;
    assert.equal(f.advance(original, id).data.replayed, true);
    assert.equal(f.advance(original).data.replayed, true, 'second device does not reroll');
    assert.equal(f.get().version, version);
    assert.equal(JSON.stringify(f.db.rows[0].state.league.season), raw);
    const decision = firstDecision(season);
    const draft = f.send('student.league.playingTime', { accessCode: code, expectedVersion: version, decision, confirmed: false });
    assert.equal(draft.ok, true, sport + ': ' + JSON.stringify(draft)); assert.equal(draft.data.record.progression.completedWeeks.week3, false);
    const confirmed = f.send('student.league.playingTime', { accessCode: code, expectedVersion: draft.data.record.version, decision, confirmed: true });
    assert.equal(confirmed.ok, true, sport + ': ' + JSON.stringify(confirmed));
    assert.equal(confirmed.data.record.progression.completedWeeks.week3, true);
    assert.equal(confirmed.data.record.league.season.decision.confirmed, true);
    assert.deepEqual(confirmed.data.record.league.season.games, season.games, sport + ': no Game 6 or replay');
    assert.ok(confirmed.data.record.league.season.decision.snapshot);
    assert.ok(confirmed.data.record.league.season.decision.usageAdjustment);
    const serialized = JSON.stringify(confirmed.data.record);
    for (const privateValue of ['week3-controller-fixture', 'privateFixture', 'codeHash', '"seed"', '"receipts"', '"profiles"']) assert.equal(serialized.includes(privateValue), false, sport + ': ' + privateValue);
    assert.ok(JSON.stringify(f.db.rows[0].state).length < 49000, sport + ': Google Sheets cell capacity');
  }
});

test('independent same-sport leagues differ while refresh, login and a busy concurrent request preserve completed outcomes', () => {
  const first = fixture('womens-soccer', { variant: 1 }), second = fixture('womens-soccer', { variant: 2 });
  const before = first.get(); first.db.held = true;
  assert.equal(first.send('student.league.seasonAdvance', { accessCode: code, expectedVersion: before.version }).error.code, 'BUSY');
  first.db.held = false; assert.equal(first.db.commits, 0);
  const a = first.advance(before).data.record, b = second.advance().data.record;
  assert.notDeepEqual(a.league.season.games, b.league.season.games);
  const saved = clone(first.db.rows[0].state.league.season);
  const login = first.send('student.login', { accessCode: code }); assert.equal(login.ok, true);
  assert.deepEqual(login.data.record.league.season, a.league.season);
  assert.deepEqual(first.get().league.season, a.league.season);
  assert.deepEqual(first.db.rows[0].state.league.season, saved);
  assert.equal(first.db.meta.accounts['league-001'].loginCount, 1);
});

test('an interrupted durable advance resumes before reading and retries cannot duplicate games, news or activity', () => {
  const f = fixture(), before = f.get(), id = crypto.randomUUID(); f.db.interrupt = true;
  assert.equal(f.advance(before, id).error.code, 'UNAVAILABLE'); assert.ok(f.db.pending); assert.equal(f.db.rows[0].state.version, before.version);
  const pendingSeason = clone(f.db.pending.rows[0].state.league.season);
  const read = f.get(); assert.equal(read.version, before.version + 1); assert.equal(read.league.season.completedGames, 5);
  assert.deepEqual(f.db.rows[0].state.league.season, pendingSeason);
  const replay = f.advance(before, id); assert.equal(replay.ok, true); assert.equal(replay.data.replayed, true);
  assert.equal(f.db.commits, 1);
  const events = f.db.meta.audit.filter(event => event.requestId === id); assert.equal(events.length, 1);
  assert.equal(events[0].type, 'season-started');
  assert.equal(f.db.meta.accounts['league-001'].loginCount, 0);
});

test('confirmed decisions survive relocks and expired receipts, reject stale writes and never reroll after lineup edits', () => {
  const f = fixture(); let record = f.advance().data.record, decision = firstDecision(record.league.season), id = crypto.randomUUID();
  const fields = { accessCode: code, expectedVersion: record.version, decision, confirmed: true };
  const saved = f.send('student.league.playingTime', fields, id); assert.equal(saved.ok, true, JSON.stringify(saved)); record = saved.data.record;
  const season = clone(f.db.rows[0].state.league.season);
  assert.equal(f.send('student.league.playingTime', fields, id).data.replayed, true);
  assert.equal(f.send('student.league.playingTime', { ...fields, decision: { ...decision, adjustment: 'less' } }, id).error.code, 'VALIDATION');
  assert.equal(f.send('student.league.playingTime', { ...fields, decision: { ...decision, adjustment: 'less' } }).error.code, 'CONFLICT');
  f.db.features.weeks.week3 = false;
  const locked = f.get(); assert.equal(locked.features.currentSeason, false); assert.equal(locked.league.season, undefined);
  assert.equal(f.send('student.league.playingTime', { ...fields, expectedVersion: record.version }).error.code, 'FEATURE_LOCKED');
  assert.deepEqual(f.db.rows[0].state.league.season, season);
  f.db.features.weeks.week3 = true;
  assert.deepEqual(f.get().league.season, record.league.season);
  f.db.features.weeks.week2 = false;
  const priorRelock = f.get(); assert.equal(priorRelock.league.lineup, null); assert.equal(priorRelock.features.currentSeason, true); assert.equal(priorRelock.progression.completedWeeks.week2, true); assert.deepEqual(priorRelock.league.season, record.league.season);
  f.db.features.weeks.week2 = true;
  const choices = record.league.lineup.decisions.map(({ slotId, starterId, alternativeId, rateId }) => ({ slotId, starterId, alternativeId, rateId }));
  const lineup = f.send('student.league.lineup', { accessCode: code, expectedVersion: record.version, decisions: choices, confirmed: true }); assert.equal(lineup.ok, true, JSON.stringify(lineup));
  assert.deepEqual(f.db.rows[0].state.league.season, season);
  f.db.rows[0].state.receipts = [];
  assert.equal(f.advance(f.get()).data.replayed, true); assert.deepEqual(f.db.rows[0].state.league.season, season);
});

test('saved generation-v1 and v2 leagues remain byte-stable on reads and instructor inspection never starts or advances games', () => {
  for (const generatorVersion of [1, 2]) {
    const f = fixture('mens-basketball', { generatorVersion }), before = clone(f.db);
    const inspect = () => f.send('admin.accounts.detail', { sessionToken: session, gameId: 'league-001' });
    const detail = inspect(); assert.equal(detail.ok, true, JSON.stringify(detail)); assert.equal(detail.data.readOnly, true);
    assert.equal(detail.data.progress.season, null);
    assert.equal(f.get().league.season, null);
    assert.deepEqual(f.db, before, 'eligible inspection and refresh remain read only');
    const record = f.advance().data.record, saved = clone(f.db.rows), metadata = clone(f.db.meta), writes = f.db.commits;
    f.db.features.weeks.week3 = false;
    const locked = inspect(); assert.equal(locked.ok, true, JSON.stringify(locked));
    assert.equal(locked.data.record.league.season, undefined);
    assert.deepEqual(locked.data.progress.season, record.league.season);
    assert.deepEqual(f.db.rows, saved); assert.deepEqual(f.db.meta, metadata); assert.equal(f.db.commits, writes);
    assert.equal(f.send('admin.accounts.detail', { sessionToken: code, gameId: 'league-001' }).error.code, 'AUTH');
  }
});


test('saved season validation rejects corrupted role references, performance rows and server-derived decision snapshots', () => {
  const f = fixture(), record = f.advance().data.record, decision = firstDecision(record.league.season);
  const save = f.send('student.league.playingTime', { accessCode: code, expectedVersion: record.version, decision, confirmed: true }); assert.equal(save.ok, true, JSON.stringify(save));
  const original = clone(f.db.rows[0].state.league), org = f.db.rows[0].state.organization;
  const mutations = [
    season => { season.sportKey = 'womens-basketball'; },
    season => { season.games[0][3] += 1; },
    season => { season.starters[0][0] = 'foreign-player-id'; },
    season => { season.games[0][6][0][0] = 9999; },
    season => { season.games[0][6][0][1].pop(); },
    season => { season.games[0][6][0][1][0] = -1; },
    season => { season.decision.reserveId = season.decision.starterId; },
    season => { season.decision.snapshot.starter.analysis.average += 1; },
    season => { season.decision.snapshot.starter.logs[0].statistics.points += 1; },
    season => { season.decision.snapshot.comparison.reserve.sampleSD += 1; },
    season => { season.decision.usageAdjustment.reserveMultiplier = 5; },
  ];
  for (const mutate of mutations) {
    const corrupted = clone(original); mutate(corrupted.season);
    assert.throws(() => League.validate(corrupted, org), error => error.leagueCode === 'VALIDATION');
  }
  assert.deepEqual(clone(League.validate(original, org)), original);
  assert.deepEqual(f.db.rows[0].state.league, original);
});
