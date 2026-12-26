'use strict';
/* Pure, nonplayable controller fixtures. Never opens a server or a live account. */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { fixture: reportFixture, selection: reportSelection } = require('./fixtures/board.cjs');
const { createFixtureLeague } = require('./fixtures/league.cjs');
const ctx = vm.createContext({});
for (const file of ['Week2.gs', 'News.gs', '../../site/assets/performance-options.js', 'Season.gs', 'Board.gs', 'Poll.gs', 'League.gs', 'WeekReset.gs', 'Core.gs', 'Admin.gs']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../backend/apps_script', file), 'utf8'), ctx, { filename: file });
const { SportsStorage: Storage, LeagueCore: League, Week2Core: Week2, SeasonCore: Season, AdminCore: Admin } = ctx;
const clone = value => JSON.parse(JSON.stringify(value));
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const at = '2026-12-23T18:00:00.000Z', code = 'fictional-week3-test-code', session = 'F'.repeat(43);
const sports = ['mens-basketball', 'womens-basketball', 'mens-soccer', 'womens-soccer', 'mens-volleyball', 'womens-volleyball', 'baseball', 'softball', 'football'];
const branding = { homeCity: 'Fixture Bay', nickname: 'Foxes', primaryColor: '#183D82', secondaryColor: '#78C5FC', logoId: 'foxes' };
function buildRow(sport, { recruited = true, confirmed = true, generatorVersion = 2, variant = 1 } = {}) {
  const organization = { ...branding, organizationId: '10000000-0000-4000-8000-000000000001', sport, creationStatus: 'created', createdAt: at };
  let league = createFixtureLeague(League, { sport, organization, seed: 'week3-controller-fixture-' + variant + '-' + sport, leagueId: 'fixture-league-' + variant }, generatorVersion);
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
  let repositoryReads = 0;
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
    repository: { readAll() { assert.equal(db.held, true); repositoryReads++; return clone(db.rows); }, writeState(row, state) { assert.equal(db.held, true); db.rows.find(item => item.gameId === row.gameId).state = clone(state); db.commits++; } },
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
  const advance = (record = get(), id) => send('student.league.seasonAdvance', { accessCode: code, confirmed: true, expectedVersion: record.version }, id);
  return { db, send, get, advance, reads: () => repositoryReads };
}
function firstDecision(season) {
  const pair = season.pairs[0];
  assert.ok(pair, 'A valid roster must offer an eligible starter/reserve comparison');
  return { starterId: pair.starterId, reserveId: pair.reserveId, statisticId: pair.statisticIds[0], adjustment: 'more' };
}

const reportAction = 'student.league.boardReport';
function reportRequest(record, selection, confirmed = true, accessCode = code) {
  return { accessCode, expectedVersion: record.version, meeting: 'meeting1', selection, confirmed };
}
function success(result) {
  assert.equal(result.ok, true, JSON.stringify(result.error));
  return result.data;
}
function expectError(result, reason) {
  assert.equal(result.ok, false);
  assert.equal(result.error.code, reason);
  assert.equal(result.data, undefined);
}
function reportReady(sport = 'mens-basketball', generatorVersion = 2) {
  const f = fixture(sport, { recruited: false, confirmed: false });
  f.db.rows[0].state.league = reportFixture(sport, { branding, generatorVersion }).state;
  f.db.features.weeks.week4 = true;
  return f;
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

test('all nine sports persist exactly five opening games, a Week 3 decision and a Week 4 confirmation without changing historical data', () => {
  for (const sport of sports) {
    const f = fixture(sport);
    f.db.features.weeks.week4 = true;
    const original = f.get(), historical = clone(original.league.roster), id = crypto.randomUUID();
    assert.equal(original.league.season, null);
    const preview = original.league.simulation;
    assert.equal(preview.stage, 'season');
    assert.equal(preview.fixtures.length, 14);
    assert.equal(preview.fixtures.filter(g => g.homeId === 'student' || g.awayId === 'student').length, 5);
    assert.deepEqual(preview.starterIds, original.league.lineup.assignments.map(a => a.playerId));
    assert.ok(preview.fixtures.every(g => g.status === 'scheduled' && !('homeScore' in g)));
    const result = f.advance(original, id); assert.equal(result.ok, true, sport + ': ' + JSON.stringify(result));
    const record = result.data.record, season = record.league.season;
    assert.equal(season.completedGames, 5, sport);
    assert.deepEqual(season.games.map(g => g.id), preview.fixtures.map(g => g.id));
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
    assert.equal(draft.data.record.league.boardReports, undefined);
    assert.equal(draft.data.record.progression.behind, true);
    expectError(f.send(reportAction, reportRequest(draft.data.record, {}, false)), 'FEATURE_LOCKED');
    const confirmed = f.send('student.league.playingTime', { accessCode: code, expectedVersion: draft.data.record.version, decision, confirmed: true });
    assert.equal(confirmed.ok, true, sport + ': ' + JSON.stringify(confirmed));
    assert.equal(confirmed.data.record.progression.completedWeeks.week3, true);
    assert.equal(confirmed.data.record.league.season.decision.confirmed, true);
    assert.deepEqual(confirmed.data.record.league.season.games, season.games, sport + ': no Game 6 or replay');
    assert.ok(confirmed.data.record.league.season.decision.snapshot);
    assert.ok(confirmed.data.record.league.season.decision.usageAdjustment);
    const serialized = JSON.stringify(confirmed.data.record);
    for (const privateValue of ['week3-controller-fixture', 'privateFixture', 'codeHash', '"seed"', '"receipts"', '"profiles"']) assert.equal(serialized.includes(privateValue), false, sport + ': ' + privateValue);
    const ready = confirmed.data.record, before = clone(f.db.rows[0].state.league);
    assert.equal(ready.progression.currentWeek, 'week4');
    assert.equal(ready.progression.behind, false);
    assert.equal(ready.features.boardReports, true);
    assert.equal(ready.league.recruitingHistory, undefined);
    assert.deepEqual(ready.league.candidates, []);
    const selected = reportSelection(ready.league.boardReports.meeting1.evidence);
    const report = success(f.send(reportAction, reportRequest(ready, selected))).record;
    assert.deepEqual(report.league.boardReports.meeting1.confirmed.selection, selected, sport);
    assert.equal(report.progression.completedWeeks.week4, true);
    assert.equal(report.progression.currentWeek, 'week5');
    assert.equal(report.league.season.completedGames, 5);
    const { boardReports, ...earlier } = f.db.rows[0].state.league;
    assert.ok(boardReports.meeting1.confirmed);
    assert.deepEqual(earlier, before, sport);
    assert.ok(JSON.stringify(f.db.rows[0].state).length < 49000, sport + ': Google Sheets cell capacity');
  }
});

test('independent same-sport leagues differ while refresh, login and a busy concurrent request preserve completed outcomes', () => {
  const first = fixture('womens-soccer', { variant: 1 }), second = fixture('womens-soccer', { variant: 2 });
  const before = first.get(); first.db.held = true;
  assert.equal(first.send('student.league.seasonAdvance', { accessCode: code, confirmed: true, expectedVersion: before.version }).error.code, 'BUSY');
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

test('season preview cannot advance the season through an old or unconfirmed client request', () => {
  const f = fixture(), record = f.get(), before = clone(f.db);
  for (const flags of [{}, { confirmed: false }])
    expectError(f.send('student.league.seasonAdvance', { accessCode: code, expectedVersion: record.version, ...flags }), 'VALIDATION');
  assert.equal(f.get().league.season, null);
  assert.deepEqual(f.db, before);
});

test('Week 5 unlock permits drafts and revisions, even before the report is complete', async () => {
  const { validateRecord } = await import('../site/assets/api.js');
  const f = reportReady(), initial = f.get(), action = 'student.league.playingTime';
  const original = clone(initial.league.season.decision);
  const decision = { ...firstDecision(initial.league.season), adjustment: 'less' };
  const request = { accessCode: code, expectedVersion: initial.version, confirmed: true, decision };
  const id = crypto.randomUUID();
  const edited = success(f.send(action, request, id)).record;
  assert.equal(edited.league.season.decision.adjustment, 'less');
  assert.deepEqual(edited.league.season.originalDecision, original);
  f.db.meta.accounts[edited.gameId].weekOverrides.week5 = true;
  const before = clone(f.db), ready = f.get();
  assert.equal(ready.progression.unlockedWeeks.week5, true);
  assert.equal(ready.features.coachesPoll, false);
  assert.equal(ready.features.playingTime, true);
  assert.equal(ready.league.season.completedGames, 5);
  assert.equal(ready.league.poll, undefined);
  const replay = success(f.send(action, request, id));
  assert.equal(replay.replayed, true);
  assert.deepEqual(f.db, before);
  let current = ready;
  for (const confirmed of [false, true]) {
    current = success(f.send(action, { ...request, expectedVersion: current.version, confirmed,
      decision: { ...decision, adjustment: 'same' } })).record;
    assert.equal(current.league.season.decision.confirmed, confirmed);
    assert.equal(current.league.season.activeDecision.adjustment, confirmed ? 'same' : 'less');
    assert.equal(current.progression.completedWeeks.week3, true);
    assert.deepEqual(current.league.season.originalDecision, original);
    assert.deepEqual(validateRecord(current).league.season, validateRecord(f.get()).league.season);
  }
});

test('a catch-up confirmation after Week 5 opens stays complete when a new draft is saved', () => {
  const f = fixture();
  f.db.features.weeks.week4 = f.db.features.weeks.week5 = true;
  const initial = success(f.advance()).record;
  const decision = firstDecision(initial.league.season);
  const save = (record, confirmed) => f.send('student.league.playingTime',
    { accessCode: code, expectedVersion: record.version, decision, confirmed });
  const draft = success(save(initial, false)).record;
  assert.equal(draft.league.season.activeDecision, null);
  assert.equal(draft.progression.currentWeek, 'week3');
  const ready = success(save(draft, true)).record;
  assert.equal(ready.progression.currentWeek, 'week4');
  const later = success(save(ready, false)).record;
  assert.equal(later.progression.currentWeek, 'week4');
  assert.equal(later.progression.completedWeeks.week3, true);
  assert.deepEqual(later.league.season.games, initial.league.season.games);
  assert.deepEqual(later.league.season.activeDecision, ready.league.season.decision);
  assert.equal(f.db.rows[0].state.league.poll, undefined);
});

test('relocking Week 5 after its opening checkpoint leaves Playing Time editable and results unchanged', () => {
  const f = reportReady(), initial = f.get();
  const selection = reportSelection(initial.league.boardReports.meeting1.evidence);
  const report = success(f.send(reportAction, reportRequest(initial, selection))).record;
  f.db.features.weeks.week5 = true;
  const opened = success(f.send('student.league.pollAdvance',
    { accessCode: code, expectedVersion: report.version, checkpoint: 'opening' })).record;
  assert.equal(opened.league.poll.completedGames, 7);
  f.db.features.weeks.week5 = false;
  const before = clone(f.db.rows[0].state.league), record = f.get();
  assert.equal(record.progression.unlockedWeeks.week5, false);
  assert.equal(record.league.poll, undefined);
  const updated = success(f.send('student.league.playingTime', { accessCode: code, expectedVersion: record.version,
    confirmed: true, decision: { ...firstDecision(record.league.season), adjustment: 'less' } })).record;
  assert.equal(updated.league.season.activeDecision.adjustment, 'less');
  assert.deepEqual(f.db.rows[0].state.league.poll, before.poll);
  assert.deepEqual(f.db.rows[0].state.league.boardReports, before.boardReports);
  assert.deepEqual(f.db.rows[0].state.league.season.decision, before.season.decision);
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

test('Week 4 fails closed before every prerequisite, including when the earlier week is locked', () => {
  const defaults = Storage.normalizeFeatures(null);
  assert.equal(defaults.weeks.week4, false);
  assert.equal(defaults.features.boardReports, false);
  for (const [currentWeek, prerequisites] of [
    ['week1', { recruited: false, confirmed: false }],
    ['week2', { recruited: true, confirmed: false }],
    ['week3', { recruited: true, confirmed: true }]
  ]) {
    const f = fixture('mens-soccer', prerequisites);
    f.db.features.weeks.week4 = true;
    f.db.features.weeks[currentWeek] = false;
    const before = clone(f.db), record = f.get();
    assert.equal(record.weeks.week4, true);
    assert.equal(record.progression.currentWeek, currentWeek);
    assert.equal(record.progression.behind, true);
    assert.equal(record.progression.availableWeeks.week4, false);
    assert.equal(record.features.boardReports, false);
    assert.equal(record.league.boardReports, undefined);
    for (const confirmed of [true, false]) {
      expectError(f.send(reportAction, reportRequest(record, {}, confirmed)), 'FEATURE_LOCKED');
    }
    assert.deepEqual(f.db, before);
  }
});

test('a saved Week 4 draft and confirmation survive logout, login, relocks and revision on a legacy league', () => {
  const f = reportReady('womens-soccer', 1);
  const raw = clone(f.db.rows[0].state.league), first = f.get();
  assert.equal(raw.generatorVersion, 1);
  assert.equal(raw.recruitingEvents, undefined);
  assert.equal(raw.boardReports, undefined);
  const evidence = first.league.boardReports.meeting1.evidence;
  const chosen = reportSelection(evidence, 'history', 'target');
  const partial = { recruitId: chosen.recruitId, recruiting: chosen.recruiting };
  expectError(f.send(reportAction, reportRequest(first, partial)), 'VALIDATION');
  const draft = success(f.send(reportAction, reportRequest(first, partial, false))).record;
  assert.equal(draft.progression.completedWeeks.week4, false);
  assert.equal(draft.league.boardReports.meeting1.draft.selection.slotId, null);
  const returnToGame = () => {
    assert.ok(success(f.send('student.logout', { accessCode: code })).loggedOut);
    return success(f.send('student.login', { accessCode: code })).record;
  };
  const restored = returnToGame();
  assert.deepEqual(restored.league.boardReports, draft.league.boardReports);
  const saved = success(f.send(reportAction, reportRequest(restored, chosen))).record;
  assert.equal(saved.league.boardReports.meeting1.draft, null);
  const reprint = returnToGame();
  assert.deepEqual(reprint.league.boardReports.meeting1.confirmed, saved.league.boardReports.meeting1.confirmed);
  assert.equal(f.db.meta.accounts['league-001'].loginCount, 2);
  const revision = { ...chosen, target: 0 };
  const working = success(f.send(reportAction, reportRequest(reprint, revision, false))).record;
  assert.equal(working.progression.completedWeeks.week4, true);
  assert.deepEqual(working.league.boardReports.meeting1.confirmed, saved.league.boardReports.meeting1.confirmed);
  assert.deepEqual(working.league.boardReports.meeting1.draft.selection, revision);
  const inspect = () => success(f.send('admin.accounts.detail', { sessionToken: session, gameId: 'league-001' }));
  const override = enabled => {
    const { gameId, accountVersion, recordVersion } = inspect().account;
    return success(f.send('admin.controls.set', { sessionToken: session, week: 'week4', enabled,
      targets: [{ gameId, expectedVersion: accountVersion, expectedRecordVersion: recordVersion }] }));
  };
  const beforeLock = clone(f.db.rows);
  override(false);
  const locked = f.get();
  assert.equal(locked.features.boardReports, false);
  assert.equal(locked.league.boardReports, undefined);
  assert.equal(locked.progression.completedWeeks.week4, true);
  expectError(f.send(reportAction, reportRequest(locked, revision)), 'FEATURE_LOCKED');
  const beforeRead = clone(f.db);
  const detail = inspect();
  assert.equal(detail.readOnly, true);
  assert.equal(detail.account.boardReportConfirmed, true);
  assert.equal(detail.account.boardReportDraft, true);
  assert.equal(detail.record.league.boardReports, undefined);
  assert.deepEqual(detail.progress.boardReports, working.league.boardReports);
  expectError(f.send('admin.accounts.detail', { sessionToken: code, gameId: 'league-001' }), 'AUTH');
  assert.deepEqual(f.db, beforeRead);
  override(null);
  assert.deepEqual(f.db.rows, beforeLock);
  const reopened = f.get();
  assert.deepEqual(reopened.league.boardReports, working.league.boardReports);
  const revised = success(f.send(reportAction, reportRequest(reopened, revision))).record;
  assert.deepEqual(revised.league.boardReports.meeting1.confirmed.selection, revision);
  assert.equal(revised.league.boardReports.meeting1.draft, null);
  assert.doesNotMatch(JSON.stringify(revised.league.boardReports), /"(?:seed|snapshot|signedAt|interviews|considered|receipts|organizationId|gameId|leagueId|privateFixture|codeHash|sessionToken|usageAdjustment|source)"/);
  assert.doesNotMatch(JSON.stringify(f.db.meta), /recruitId|statisticId|fictional-week3-test-code/);
  const { boardReports, ...earlier } = f.db.rows[0].state.league;
  assert.deepEqual(earlier, raw);
});

test('only authenticated, current, well-formed report selections commit and a full cell fails before journaling', () => {
  const f = reportReady('football'), initial = f.get();
  const fields = reportRequest(initial, reportSelection(initial.league.boardReports.meeting1.evidence));
  const before = clone(f.db);
  expectError(f.send(reportAction, { ...fields, accessCode: 'fictional-wrong-code' }), 'AUTH');
  expectError(f.send(reportAction, { ...fields, accessCode: session }), 'AUTH');
  for (const extra of [{ meeting: 'meeting2' }, { confirmed: 1 }, { evidence: {} }, { gameId: 'league-002' },
    { selection: { ...fields.selection, starterId: 'foreign' } }, { selection: { ...fields.selection, snapshot: {} } },
    { selection: { ...fields.selection, recruitId: 'not-signed' } }]) {
    expectError(f.send(reportAction, { ...fields, ...extra }), 'VALIDATION');
  }
  expectError(f.send(reportAction, { ...fields, expectedVersion: initial.version - 1 }), 'CONFLICT');
  assert.deepEqual(f.db, before);
  f.db.rows[0].enabled = false;
  expectError(f.send(reportAction, fields), 'AUTH');
  f.db.rows[0].enabled = true;
  const state = f.db.rows[0].state;
  state.retainedPrivateField = '';
  state.retainedPrivateField = 'x'.repeat(48990 - JSON.stringify(state).length);
  assert.equal(JSON.stringify(state).length, 48990);
  const full = clone(f.db);
  expectError(f.send(reportAction, fields), 'CAPACITY');
  assert.deepEqual(f.db, full);
});

test('report recovery, lost responses and exact retries do not duplicate a save, expose a relocked report or restore a stale draft', () => {
  const f = reportReady(), record = f.get();
  const request = reportRequest(record, reportSelection(record.league.boardReports.meeting1.evidence));
  const id = crypto.randomUUID();
  f.db.interrupt = true;
  expectError(f.send(reportAction, request, id), 'UNAVAILABLE');
  assert.equal(f.db.commits, 0);
  const pending = clone(f.db.pending.rows[0].state);
  assert.ok(pending.league.boardReports.meeting1.confirmed);
  const read = f.get();
  assert.equal(read.version, record.version + 1);
  assert.deepEqual(f.db.rows[0].state, pending);
  const replay = success(f.send(reportAction, request, id));
  assert.ok(replay.replayed);
  assert.deepEqual(replay.record.league.boardReports, read.league.boardReports);
  expectError(f.send(reportAction, { ...request, confirmed: false }, id), 'VALIDATION');
  expectError(f.send(reportAction, { ...request, selection: { ...request.selection, recruiting: 'cost' } }, id), 'VALIDATION');
  expectError(f.send(reportAction, { ...request, confirmed: false }), 'CONFLICT');
  f.db.features.weeks.week4 = false;
  const redacted = success(f.send(reportAction, request, id));
  assert.ok(redacted.replayed);
  assert.equal(redacted.record.league.boardReports, undefined);
  assert.equal(f.db.commits, 1);
  f.db.features.weeks.week4 = true;
  const draft = reportRequest(read, { recruiting: 'history' }, false), draftId = crypto.randomUUID();
  f.db.flushFailure = true;
  expectError(f.send(reportAction, draft, draftId), 'UNAVAILABLE');
  assert.equal(f.db.commits, 2);
  assert.equal(success(f.send(reportAction, draft, draftId)).replayed, true);
  const latest = success(f.send(reportAction, request, id)).record;
  assert.equal(latest.version, read.version + 1);
  assert.ok(latest.league.boardReports.meeting1.draft);
  assert.deepEqual(latest.league.boardReports.meeting1.confirmed, read.league.boardReports.meeting1.confirmed);
  assert.equal(f.db.commits, 2);
  assert.deepEqual(f.db.meta.audit.map(item => item.type), ['board-report-confirmed', 'board-report-saved']);
});

test('earlier edits temporarily withhold Week 4 and leave the confirmed edition and first five games intact', () => {
  const f = reportReady(), record = f.get();
  const selected = reportSelection(record.league.boardReports.meeting1.evidence);
  const confirmed = success(f.send(reportAction, reportRequest(record, selected))).record;
  const frozen = clone(confirmed.league.boardReports.meeting1.confirmed.evidence);
  const draft = success(f.send(reportAction, reportRequest(confirmed, selected, false))).record;
  const decisions = draft.league.lineup.decisions.map(({ slotId, starterId, alternativeId, rateId }) =>
    ({ slotId, starterId, alternativeId, rateId }));
  [decisions[0].starterId, decisions[0].alternativeId] = [decisions[0].alternativeId, decisions[0].starterId];
  const lineup = (prior, confirmed) => success(f.send('student.league.lineup',
    { accessCode: code, expectedVersion: prior.version, decisions, confirmed })).record;
  const coaching = (prior, confirmed) => success(f.send('student.league.playingTime', {
    accessCode: code, expectedVersion: prior.version, confirmed,
    decision: { ...firstDecision(record.league.season), adjustment: 'less' }
  })).record;
  const interrupted = lineup(draft, false);
  assert.equal(interrupted.progression.currentWeek, 'week2');
  assert.equal(interrupted.league.boardReports, undefined);
  assert.equal(interrupted.league.season, undefined);
  expectError(f.send(reportAction, reportRequest(interrupted, selected)), 'FEATURE_LOCKED');
  const afterLineup = lineup(interrupted, true);
  assert.deepEqual(afterLineup.league.boardReports.meeting1.confirmed.evidence, frozen);
  const editing = coaching(afterLineup, false);
  assert.equal(editing.progression.currentWeek, 'week5');
  assert.equal(editing.progression.completedWeeks.week3, true);
  assert.deepEqual(editing.league.boardReports.meeting1.confirmed.evidence, frozen);
  assert.deepEqual(editing.league.season.activeDecision, afterLineup.league.season.decision);
  const afterCoaching = coaching(editing, true);
  assert.deepEqual(afterCoaching.league.season.games, record.league.season.games);
  const meeting = afterCoaching.league.boardReports.meeting1;
  assert.deepEqual(meeting.confirmed.evidence, frozen);
  assert.deepEqual(meeting.confirmed.staleSections, ['lineup', 'decision']);
  assert.deepEqual(meeting.draft.staleSections, ['lineup', 'decision']);
  assert.equal(meeting.draft.selection.rateId, null);
  assert.equal(meeting.draft.selection.statisticId, null);
  const revised = success(f.send(reportAction, reportRequest(afterCoaching, reportSelection(meeting.evidence)))).record;
  const latest = revised.league.boardReports.meeting1.confirmed;
  assert.equal(latest.evidence.decision.adjustment, 'less');
  assert.equal(latest.evidence.lineups[0].starter.id, decisions[0].starterId);
  assert.deepEqual(latest.staleSections, []);
  assert.deepEqual(revised.league.season.games, record.league.season.games);
});

test('a 30-account class retries contended report saves without lost updates, extra reads while busy or cross-league data', t => {
  const f = fixture('mens-basketball', { recruited: false, confirmed: false });
  f.db.features.weeks = { week1: false, week2: false, week3: false, week4: true };
  const students = Array.from({ length: 30 }, (_, i) => {
    const sport = sports[i % sports.length], suffix = String(i + 1).padStart(3, '0');
    const team = { ...branding, homeCity: 'Fixture ' + suffix };
    const organization = { ...team, sport, organizationId: crypto.randomUUID(), creationStatus: 'created', createdAt: at };
    const { state, evidence } = reportFixture(sport, { branding: team, seed: 'fictional-classroom-league-' + suffix });
    state.leagueId = 'independent-fixture-' + suffix;
    const accessCode = 'fictional-classroom-code-' + suffix;
    const row = { gameId: 'league-' + suffix, enabled: true, codeHash: hash(accessCode),
      state: { ...f.db.rows[0].state, sport, organization, teamDraft: team, league: state } };
    const request = reportRequest(row.state, { ...reportSelection(evidence, 'cost', 'target'), target: i }, true, accessCode);
    return { row, request, id: crypto.randomUUID(), evidence };
  });
  f.db.rows = clone(students.map(item => item.row));
  const submit = item => f.send(reportAction, item.request, item.id);
  // Synchronous lock contention and exact retries simulate the service protocol,
  // without claiming a Google execution-time or quota benchmark.
  f.db.held = true;
  for (const item of students) {
    const busy = submit(item);
    expectError(busy, 'BUSY');
    assert.equal(busy.error.retryable, true);
  }
  assert.equal(f.reads(), 0);
  assert.equal(f.db.commits, 0);
  f.db.held = false;
  for (const item of students.slice().reverse()) {
    const result = success(submit(item));
    assert.equal(result.replayed, false);
    const { record } = result;
    assert.equal(record.gameId, item.row.gameId);
    assert.equal(record.league.season, undefined);
    assert.equal(record.league.lineup, null);
    assert.equal(record.league.recruitingHistory, undefined);
    assert.deepEqual(record.league.candidates, []);
    assert.deepEqual(record.league.rates, []);
    assert.ok(record.league.roster.every(player => player.report.interviews.length === 0));
    const saved = record.league.boardReports.meeting1.confirmed;
    assert.deepEqual(saved.selection, item.request.selection);
    assert.deepEqual(saved.evidence.team, item.evidence.team);
    assert.deepEqual(saved.evidence.record, item.evidence.record);
    assert.deepEqual(saved.evidence.decision.starter, item.evidence.decision.starter);
    assert.equal(saved.evidence.recruits[0].name, item.evidence.recruits[0].name);
  }
  assert.equal(f.reads(), 30);
  assert.equal(f.db.commits, 30);
  assert.equal(f.db.meta.audit.length, 30);
  for (const [index, row] of f.db.rows.entries()) {
    assert.equal(row.state.version, students[index].row.state.version + 1);
    assert.equal(row.state.league.boardReports.meeting1.confirmed.selection.target, index);
    assert.equal(row.state.receipts[0].requestId, students[index].id);
    assert.deepEqual(row.state.league.season, students[index].row.state.league.season);
    assert.equal(f.db.meta.accounts[row.gameId].loginCount, 0);
  }
  const largest = Math.max(...f.db.rows.map(row => JSON.stringify(row.state).length));
  assert.ok(largest < 49000);
  t.diagnostic('30 simulated saves after lock contention. Largest state in this class was ' + largest + ' characters.');
});

test('one student progresses from open recruiting to a confirmed report using only the four weekly APIs', () => {
  const f = fixture('womens-basketball', { recruited: false, confirmed: false });
  f.db.features.weeks.week4 = true;
  let record = success(f.send('student.login', { accessCode: code })).record;
  const submit = (operation, data = {}) => {
    record = success(f.send('student.league.' + operation, { accessCode: code, expectedVersion: record.version, ...data })).record;
  };
  const assertWeek = week => {
    assert.equal(record.progression.currentWeek, week);
    assert.equal(record.progression.behind, ['week1', 'week2', 'week3'].includes(week));
    assert.equal(record.features.boardReports, week === 'week4' || week === 'week5');
  };
  assertWeek('week1');
  for (let i = 0; i < 3; i++) {
    const recruit = record.league.candidates.find(player => player.recruitable);
    submit('sign', { playerId: recruit.id });
  }
  assertWeek('week2');
  assert.deepEqual(record.league.candidates, []);
  const decisions = record.league.lineupConfig.slots.slice(0, 3).map(slot => {
    const [a, b] = record.league.roster.filter(player => slot.positions.includes(player.position));
    const rate = record.league.rates.find(item => a.rateValues[item.id]?.value != null && b.rateValues[item.id]?.value != null);
    return { slotId: slot.id, starterId: a.id, alternativeId: b.id, rateId: rate.id };
  });
  submit('lineup', { decisions, confirmed: true });
  assertWeek('week3');
  assert.equal(record.league.season, null);
  submit('seasonAdvance', { confirmed: true });
  const opening = clone(record.league.season.games);
  submit('playingTime', { decision: firstDecision(record.league.season), confirmed: true });
  assertWeek('week4');
  const selection = reportSelection(record.league.boardReports.meeting1.evidence, 'comparison', 'games');
  expectError(f.send('student.league.shortlist', { accessCode: code, expectedVersion: record.version,
    playerId: selection.alternativeId, selected: true }), 'FEATURE_LOCKED');
  submit('boardReport', { meeting: 'meeting1', selection, confirmed: false });
  assertWeek('week4');
  submit('boardReport', { meeting: 'meeting1', selection, confirmed: true });
  assertWeek('week5');
  assert.deepEqual(record.league.season.games, opening);
  assert.deepEqual(record.league.boardReports.meeting1.confirmed.selection, selection);
  assert.equal(f.db.meta.accounts[record.gameId].loginCount, 1);
});

for (const sport of sports) test(sport + ': confirmed board unlocks voting, publishing and the optional night off exactly once', async () => {
  const { validateRecord } = await import('../site/assets/api.js');
  const f = reportReady(sport, sport === 'baseball' ? 1 : 2);
  const poll = 'student.league.pollAdvance', ballot = 'student.league.ballot';
  const send = (key, fields, id, version = record.version) => f.send(key, { accessCode: code, expectedVersion: version, ...fields }, id);
  const open = { checkpoint: 'opening' }, night = { checkpoint: 'nightOff' };
  let record = f.get();
  assert.equal(record.features.coachesPoll, false);
  f.db.features.weeks.week5 = true;
  record = f.get();
  assert.equal(record.progression.behind, true);
  expectError(send(poll, open), 'FEATURE_LOCKED');
  const selections = reportSelection(record.league.boardReports.meeting1.evidence);
  record = success(f.send(reportAction, reportRequest(record, selections, false))).record;
  expectError(send(poll, open), 'FEATURE_LOCKED');
  record = success(f.send(reportAction, reportRequest(record, selections))).record;
  assert.equal(record.progression.currentWeek, 'week5');
  assert.equal(record.features.coachesPoll, true);
  assert.equal(f.get().league.poll, undefined);
  assert.equal(record.league.simulation.stage, 'opening');
  assert.equal(record.league.simulation.fixtures.length, 4);
  assert.equal(record.league.simulation.fixtures.filter(g => g.homeId === 'student' || g.awayId === 'student').length, 2);
  assert.ok(record.league.simulation.plan.applies);
  const before = clone(f.db.rows[0].state.league);
  expectError(send(poll, night), 'VALIDATION');
  const id = crypto.randomUUID(), v = record.version;
  f.db.interrupt = true;
  expectError(send(poll, open, id), 'UNAVAILABLE');
  const recovered = success(send(poll, open, id));
  assert.equal(recovered.replayed, true);
  record = validateRecord(recovered.record);
  const p = record.league.poll;
  assert.equal(p.completedGames, 7);
  assert.equal(p.editions.length, 0);
  assert.equal(p.ballot, null);
  assert.equal(success(send(poll, open, undefined, v)).replayed, true);
  expectError(send(poll, night), 'VALIDATION');
  const order = p.teams.map(team => team.id).reverse();
  const evidenceId = p.evidence.find(item => item.teamId === order[0]).id;
  const vote = { order, evidenceId, confirmed: true };
  expectError(send(ballot, { ...vote, order: order.slice(1) }), 'VALIDATION');
  expectError(send(ballot, { ...vote, evidenceId: null }), 'VALIDATION');
  expectError(send(ballot, { ...vote, order: [...order].reverse() }), 'VALIDATION');
  expectError(send(ballot, { ...vote, ratings: [] }), 'VALIDATION');
  record = validateRecord(success(send(ballot, { order: order.slice(0, 2), evidenceId, confirmed: false })).record);
  assert.equal(record.progression.completedWeeks.week5, false);
  assert.deepEqual(f.get().league.poll.ballot.order, order.slice(0, 2));
  const receipt = crypto.randomUUID(), revision = record.version;
  record = validateRecord(success(send(ballot, vote, receipt)).record);
  assert.equal(record.progression.completedWeeks.week5, true);
  assert.equal(record.progression.currentWeek, 'week6');
  assert.equal(success(send(ballot, vote, receipt, revision)).replayed, true);
  expectError(send(ballot, { ...vote, confirmed: false }, receipt, revision), 'VALIDATION');
  const first = record.league.poll.editions[0];
  assert.deepEqual(first.ballot.order, order);
  const rest = f.get().league.simulation;
  assert.equal(rest.stage, 'nightOff');
  assert.equal(rest.fixtures.length, 2);
  assert.ok(rest.fixtures.every(g => g.homeId !== 'student' && g.awayId !== 'student'));
  assert.equal(rest.plan, null);
  const after = validateRecord(success(send(poll, night)).record);
  assert.deepEqual(after.league.poll.editions[0], first);
  assert.deepEqual(after.league.poll.editions[1].ballot, first.ballot);
  assert.equal(after.league.poll.completedGames, 7);
  assert.equal(success(send(poll, night)).replayed, true);
  assert.deepEqual(validateRecord(f.get()), after);
  const { poll: saved, ...opening } = f.db.rows[0].state.league;
  assert.deepEqual(opening, before);
  assert.equal(saved.editions.length, 2);
  assert.equal(saved.segments.length, 2);
  assert.doesNotMatch(JSON.stringify(after), /"seed"|"weights"|"votes"|"segments"|"modelVersion"|"receipts"/);
  f.db.features.weeks.week3 = false;
  const relocked = validateRecord(f.get());
  assert.deepEqual(relocked.league.poll.editions, after.league.poll.editions);
  assert.equal(relocked.league.season, undefined);
  assert.equal(relocked.league.poll.media, undefined);
  f.db.features.weeks.week5 = false;
  assert.equal(f.get().league.poll, undefined);
  assert.equal(f.get().progression.completedWeeks.week5, true);
  expectError(send(poll, open), 'FEATURE_LOCKED');
  assert.equal(success(send(ballot, vote, receipt, revision)).record.league.poll, undefined);
});
