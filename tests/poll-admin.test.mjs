/* Nonplayable service and markup tests. No network, browser, or real accounts. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import vm from 'node:vm';
import { fixture, selection, sports, at } from './fixtures/board.cjs';
import { coachFixture } from './fixtures/coach.cjs';
import { legacy } from './fixtures/legacy-poll.cjs';
import { escapeText } from '../site/assets/athletic-type.js';
import { createSession, validateRecord } from '../site/assets/api.js';
import { filteredAccounts, accountTargets, localDate } from '../site/assets/admin-api.js';

const require = createRequire(import.meta.url);
const League = require('../backend/apps_script/League.gs');
const Reset = require('../backend/apps_script/WeekReset.gs');
const Ranking = require('../site/assets/rankings.js');
const source = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const runtime = vm.createContext({ LeagueCore: League, WeekResetCore: Reset,
  Week2Core: require('../backend/apps_script/Week2.gs') });
for (const file of ['Core.gs', 'Admin.gs']) {
  vm.runInContext(source('backend/apps_script/' + file), runtime, { filename: file });
}
const { SportsStorage: Storage, AdminCore: Admin } = runtime;
const hash = value => createHash('sha256').update(value).digest('hex');
const gameId = 'league-001', accessCode = 'fictional-ballot-account', sessionToken = 'I'.repeat(43);
const instructor = { authorized: true, subjectHash: hash('fictional instructor') };
const copy = value => JSON.parse(JSON.stringify(value));

// Begin with a pre-poll record and feature configuration. Calls go through the
// shared lock, role checks, activity tracking and instructor transaction hooks.
function service(sport, report = true, prepared = null) {
  const { org, state, evidence } = prepared || fixture(sport);
  const league = report && !prepared ? League.apply(state, org, { type: 'boardReport', meetingId: 'meeting1',
    selection: selection(evidence), recordedAt: at, confirm: true }) : state;
  const organization = { ...org, organizationId: randomUUID(), createdAt: at, creationStatus: 'created' };
  const first = { gameId, enabled: true, codeHash: hash(accessCode), state: Storage.normalizeState({
    league, sport, organization, version: 17, updatedAt: at, receipts: [], privateData: 'retained'
  }) };
  const other = { gameId: 'league-002', enabled: true, codeHash: hash('other fixture'),
    state: { version: 0, updatedAt: at, sport: null, receipts: [] } };
  const db = { rows: copy([first, other]), meta: copy(Admin.normalizeMeta(null, [first, other], at)),
    features: { featureVersion: 2, features: { traditionalScouting: true, recruiting: true },
      weeks: { week1: true, week2: true, week3: true, week4: true }, receipts: [] }, backups: [], events: [] };
  let locked = false;
  function read(value) { assert.ok(locked); return copy(value); }
  const common = { now: () => at, hash, newId: randomUUID, readFeatureState: () => read(db.features) };
  const admin = Admin.createService({
    ...common, fail: Storage.fail, normalizeState: Storage.normalizeState, projectRecord: Storage.publicRecord,
    readAdminMeta: () => read(db.meta),
    backup(reason, snapshot) {
      db.backups.push(read(snapshot));
      db.events.push('backup');
      return { backupId: randomUUID(), reason, createdAt: at, count: snapshot.rows.length };
    },
    commitAdminTransaction(plan) {
      db.rows = read(plan.rows);
      db.meta = read(plan.nextMeta);
      if (plan.nextFeatureState) db.features = read(plan.nextFeatureState);
      db.events.push('commit');
    }
  });
  const storage = Storage.createService({
    ...common, isConfigured: () => locked, flush() { assert.ok(locked); },
    lock: { tryLock() { assert.equal(locked, false); locked = true; return true; }, releaseLock() { locked = false; } },
    repository: { readAll: () => read(db.rows) },
    handleDashboard(request, rows) {
      if (request.sessionToken !== sessionToken) Storage.fail('AUTH', 'Instructor session required.', false);
      return admin.handle(request, rows, instructor);
    },
    effectiveFeatures: (row, flags) => Admin.effectiveFeatures(db.meta, row.gameId, flags),
    recordStudentActivity(row, request, rows, nextState) {
      // A successful login or logout changes account metadata only.
      const next = rows.map(item => nextState && item.gameId === row.gameId ? { ...item, state: nextState } : item);
      db.meta = read(Admin.recordStudentEvent(db.meta, row, request, at, nextState, next));
      db.rows = read(next);
    }
  });
  function send(action, fields = {}, requestId = randomUUID()) {
    const result = copy(storage.handle({ apiVersion: 1, action, requestId, ...fields }));
    assert.equal(locked, false);
    return result;
  }
  function data(response) {
    assert.equal(response.ok, true, JSON.stringify(response.error));
    return response.data;
  }
  const teacher = (action, fields, requestId) => data(send('admin.' + action, { sessionToken, ...fields }, requestId));
  const write = (action, fields) => data(send('student.league.' + action,
    { accessCode, expectedVersion: db.rows[0].state.version, ...fields })).record;
  const detail = () => teacher('accounts.detail', { gameId });
  const target = () => ({ gameId, expectedVersion: db.meta.accounts[gameId].accountVersion,
    expectedRecordVersion: db.rows[0].state.version });
  const override = (week, enabled) => teacher('controls.set', { targets: [target()], week, enabled });
  return { db, teacher, send, write, detail, target, override, opening: copy(first.state.league) };
}

test('legacy class settings, per-league overrides and read-only inspection respect the Board Report prerequisite', () => {
  const f = service('football', false);
  const snapshot = copy(f.db.rows);
  const controls = f.teacher('controls.get');
  assert.equal(controls.weeks.week5, false);
  assert.equal(controls.features.coachesPoll, false);
  assert.match(controls.weekCatalog[4].label, /Who.s Number One\?/);
  assert.equal(controls.weeks.week6, false);
  assert.equal(controls.features.gameDay, false);
  assert.match(controls.weekCatalog[5].label, /Can You Beat the Experts\?/);
  assert.equal(controls.weeks.week7, false);
  assert.equal(controls.features.coach, false);
  assert.match(controls.weekCatalog[6].label, /Do You Play It Safe\?/);
  assert.equal(controls.weeks.week8, false);
  assert.equal(controls.features.boardFollowUp, false);
  assert.ok(controls.weekCatalog[7].implemented);
  assert.equal(controls.weeks.week9,false);
  assert.equal(controls.features.practiceFacility,false);
  assert.ok(controls.weekCatalog[8].implemented);
  assert.ok(controls.weekCatalog[9].implemented);
  assert.equal(controls.weeks.week10,false);
  assert.equal(controls.features.gamePlan,false);
  assert.ok(controls.weekCatalog[10].implemented);
  assert.equal(controls.weeks.week11,false);
  assert.equal(controls.features.ticketOffice,false);
  assert.ok(controls.weekCatalog[11].implemented);
  assert.equal(controls.weeks.week12,false);
  assert.equal(controls.features.boardThird,false);
  assert.equal(controls.weeks.week13,false);
  assert.equal(controls.features.trainingRoom,false);
  assert.equal(controls.weeks.week14,false);
  assert.equal(controls.features.playoffs,false);
  assert.ok(controls.weekCatalog[13].implemented);
  assert.equal(controls.weeks.week15,false);
  assert.deepEqual(Array.from(controls.weekCatalog[14].features),['offseason','boardFinal']);
  assert.ok(controls.weekCatalog.slice(15).every(entry => !entry.implemented));
  for (const action of ['admin.accounts.detail', 'admin.accounts.resetWeekPreview', 'admin.accounts.resetWeek']) {
    assert.equal(f.send(action, { sessionToken: accessCode, gameId }).error.code, 'AUTH');
  }
  f.teacher('controls.set', { week: 'week5', enabled: true, expectedFeatureVersion: controls.featureVersion });
  const waiting = f.detail();
  assert.equal(waiting.record.progression.currentWeek, 'week4');
  assert.equal(waiting.record.progression.behind, true);
  assert.equal(waiting.record.features.coachesPoll, false);
  assert.equal(waiting.record.league.poll, undefined);
  assert.equal(waiting.progress.poll, null);
  assert.equal(f.send('student.league.pollAdvance', { accessCode, expectedVersion: 17, checkpoint: 'opening' }).error.code, 'FEATURE_LOCKED');
  f.override('week5', false);
  const accounts = f.teacher('controls.get').accounts;
  assert.equal(accounts[0].effectiveWeeks.week5, false);
  assert.equal(accounts[1].effectiveWeeks.week5, true);
  f.override('week5', null);
  assert.equal(f.detail().account.effectiveWeeks.week5, true);
  assert.deepEqual(f.db.rows, snapshot);
});

function publish(f, playNight = true) {
  f.override('week5', true);
  const opened = f.write('pollAdvance', { checkpoint: 'opening' });
  const order = opened.league.poll.teams.map(team => team.id).reverse();
  const evidence = opened.league.poll.evidence.find(item => item.teamId === order[0]);
  assert.ok(evidence);
  const ballot = { order, evidenceId: evidence.id };
  f.write('ballot', { ...ballot, confirmed: false });
  const draft = f.detail();
  assert.equal(draft.account.pollStarted, true);
  assert.equal(draft.account.pollDraft, true);
  assert.equal(draft.account.pollConfirmed, false);
  assert.equal(draft.progress.poll.editions.length, 0);
  const submitted = f.write('ballot', { ...ballot, confirmed: true });
  assert.equal(submitted.progression.completedWeeks.week5, true);
  assert.equal(submitted.league.poll.editions.length, 1);
  if (!playNight) return { submitted, draft, poll: submitted.league.poll, order, evidence };
  const nightOff = f.write('pollAdvance', { checkpoint: 'nightOff' });
  assert.deepEqual(nightOff.league.poll.editions[0], submitted.league.poll.editions[0]);
  return { submitted, draft, poll: nightOff.league.poll, order, evidence };
}

for (const sport of sports) test(sport + ' · inspect relocked ballot, actual evidence, both editions, then rewind only Week 5', () => {
  const f = service(sport);
  const { poll, order, evidence } = publish(f);
  f.override('week5', false);
  const before = copy(f.db);
  const detail = f.detail();
  assert.equal(detail.readOnly, true);
  assert.equal(detail.account.pollConfirmed, true);
  assert.equal(detail.account.seasonGamesPlayed, 7);
  assert.equal(detail.account.pollDraft, false);
  assert.equal(detail.account.loginCount, 0);
  assert.equal(detail.record.features.coachesPoll, false);
  assert.equal(detail.record.league.poll, undefined);
  assert.equal(detail.record.league.season.completedGames, 5);
  assert.deepEqual(detail.progress.poll, poll);
  assert.deepEqual(detail.progress.poll.ballot.order, order);
  assert.deepEqual(detail.progress.poll.ballot.evidence, evidence);
  assert.equal(detail.progress.poll.editions.length, 2);
  assert.doesNotMatch(JSON.stringify(detail.progress.poll), /codeHash|seed|sessionToken|requestId|philosoph|coachBallots/i);
  assert.deepEqual(detail.activity.filter(event => event.actor === 'student').map(event => event.type),
    ['poll-night-off', 'ballot-confirmed', 'ballot-saved', 'poll-started']);
  assert.doesNotMatch(JSON.stringify(detail.activity), /evidenceId|codeHash|sessionToken/);
  const dashboard = f.teacher('dashboard.overview');
  assert.equal(dashboard.summary.pollsConfirmed, 1);
  assert.deepEqual(filteredAccounts(dashboard.accounts, { poll: 'confirmed' }).map(item => item.gameId), [gameId]);
  assert.deepEqual(filteredAccounts(dashboard.accounts, { poll: 'pending' }).map(item => item.gameId), ['league-002']);
  const [target] = accountTargets([detail.account]);
  const { plan } = f.teacher('accounts.resetWeekPreview', { week: 'week5', target });
  assert.equal(plan.canReset, true);
  assert.deepEqual(plan.affectedWeeks.map(entry => entry.key), ['week5', 'week6', 'week7', 'week8', 'week9', 'week10', 'week11', 'week12', 'week13', 'week14','week15']);
  assert.match(plan.affectedWeeks[0].summary, /submitted ballot.*2 Coaches Poll editions/);
  assert.deepEqual(f.db, before, 'inspection, dashboard and reset preview never write');
  for (let week = 1; week < 5; week++) {
    const { league, plan: cascade } = Reset.resetFrom(before.rows[0].state.league, before.rows[0].state.organization, 'week' + week);
    assert.equal(league.poll, undefined);
    assert.ok(cascade.laterProgressWeeks.includes('week5'));
    assert.equal(league.boardReports, undefined);
    if (week === 4) assert.deepEqual(league.season, f.opening.season);
  }
  const fields = { week: 'week5', target, confirmation: 'RESET WEEK 5' }, requestId = randomUUID();
  assert.equal(f.send('admin.accounts.resetWeek', { sessionToken, ...fields, confirmation: 'RESET WEEK 4' }).error.code, 'CONFIRMATION_REQUIRED');
  f.teacher('accounts.resetWeek', fields, requestId);
  assert.equal(f.teacher('accounts.resetWeek', fields, requestId).replayed, true);
  assert.deepEqual(f.db.events.slice(-2), ['backup', 'commit']);
  assert.deepEqual(f.db.backups.map(snapshot => snapshot.rows[0]), [before.rows[0]]);
  assert.deepEqual(f.db.rows[0].state.league, f.opening);
  assert.deepEqual(f.db.rows[0].state.receipts, []);
  assert.equal(f.db.rows[0].codeHash, before.rows[0].codeHash);
  assert.equal(f.db.rows[0].state.privateData, 'retained');
  assert.deepEqual(f.db.rows[1], before.rows[1]);
  assert.deepEqual(f.db.features, before.features);
  assert.deepEqual(f.db.meta.accounts[gameId].weekOverrides, before.meta.accounts[gameId].weekOverrides);
  assert.deepEqual(f.db.meta.audit.at(-1).details.affectedWeeks, ['week5', 'week6', 'week7', 'week8', 'week9', 'week10', 'week11', 'week12', 'week13', 'week14','week15']);
  const reset = f.detail();
  assert.equal(reset.progress.poll, null);
  assert.equal(reset.account.pollConfirmed, false);
  assert.equal(reset.record.progression.currentWeek, 'week5');
  assert.equal(reset.account.boardReportConfirmed, true);
  assert.equal(reset.account.seasonGamesPlayed, 5);
});

function rejectedDay(f, change, code = 'VALIDATION') {
  const before = copy(f.db);
  const response = f.send('student.league.gameDay', { accessCode, change, expectedVersion: f.target().expectedRecordVersion });
  assert.equal(response.error?.code, code, JSON.stringify(response.error));
  assert.deepEqual(f.db, before);
}

test('Week 6 requires both effective access and Week 5 confirmation, including earlier relocks', () => {
  const f = service('mens-soccer');
  f.teacher('controls.set', { week: 'week6', enabled: true, expectedFeatureVersion: 2 });
  const change = { stage: 'prepare', step: 'prepare' };
  const waiting = f.detail();
  assert.equal(waiting.account.effectiveWeeks.week6, true);
  assert.equal(waiting.account.availableWeeks.week6, false);
  assert.equal(waiting.record.progression.currentWeek, 'week5');
  assert.equal(waiting.record.progression.behind, true);
  assert.equal(waiting.record.features.gameDay, false);
  assert.equal(waiting.record.league.gameDay, undefined);
  rejectedDay(f, change, 'FEATURE_LOCKED');
  f.override('week5', true);
  const opening = f.write('pollAdvance', { checkpoint: 'opening' });
  const order = opening.league.poll.teams.map(t => t.id);
  const ballot = { order, evidenceId: order[0] + ':record' };
  f.write('ballot', { ...ballot, confirmed: false });
  rejectedDay(f, change, 'FEATURE_LOCKED');
  f.override('week6', false);
  const confirmed = f.write('ballot', { ...ballot, confirmed: true });
  assert.equal(confirmed.league.gameDay, undefined);
  rejectedDay(f, change, 'FEATURE_LOCKED');
  f.override('week6', null);
  f.override('week5', false);
  f.override('week3', false);
  const before = copy(f.db);
  const ready = f.detail();
  assert.equal(ready.record.features.gameDay, true);
  assert.equal(ready.record.features.coachesPoll, false);
  assert.equal(ready.record.league.gameDay.stage, 'prepare');
  assert.equal(ready.account.gameDayStarted, false);
  assert.equal(ready.record.league.season, undefined);
  assert.deepEqual(f.db, before);
  const prepared = f.write('gameDay', { change });
  assert.deepEqual(validateRecord(prepared).league.gameDay, prepared.league.gameDay);
  assert.equal(prepared.league.gameDay.stage, 'first');
  assert.equal(prepared.league.poll.games, undefined);
  assert.equal(prepared.league.poll.media, undefined);
  assert.equal(prepared.league.gameDay.snapshot.throughRound, 10);
  assert.equal(prepared.league.gameDay.predictions.length, 2);
  rejectedDay(f, change);
  f.override('week6', false);
  assert.equal(f.detail().record.league.gameDay, undefined);
  assert.equal(f.detail().record.league.poll, undefined);
  rejectedDay(f, { stage: 'first', step: 'simulate' }, 'FEATURE_LOCKED');
});

// A dropped response resends the original mutation. A second browser has a
// different request ID and stale revision. Neither path can play a game twice.
function simulateOnce(f, stage, choices) {
  const action = 'student.league.gameDay', requestId = randomUUID();
  const change = { stage, step: 'simulate', ...choices };
  const request = { accessCode, change, expectedVersion: f.target().expectedRecordVersion };
  const first = f.send(action, request, requestId);
  assert.equal(first.ok, true, JSON.stringify(first.error));
  const committed = copy(f.db);
  const replay = f.send(action, request, requestId);
  assert.equal(replay.data.replayed, true);
  assert.deepEqual(replay.data.record, first.data.record);
  assert.equal(first.data.record.version, request.expectedVersion + 1);
  assert.equal(f.send(action, request).error.code, 'CONFLICT');
  assert.equal(f.send(action, { ...request, change: { ...change, step: 'draft' } }, requestId).error.code, 'VALIDATION');
  assert.deepEqual(f.db, committed);
  rejectedDay(f, change);
  return first.data.record;
}

function roundCheck(record, round, starterIds, before) {
  const { poll, gameDay } = record.league;
  assert.deepEqual(validateRecord(record).league.gameDay, gameDay);
  const entry = gameDay.history.at(-1);
  assert.equal(entry.round, round);
  assert.deepEqual(entry.starterIds, starterIds);
  assert.deepEqual(entry.before, before.snapshot);
  assert.deepEqual(entry.predictions, before.predictions);
  assert.deepEqual(entry.score, Ranking.score(before.predictions, poll.games));
  assert.equal(entry.score.games.length, 2);
  assert.deepEqual(entry.after, gameDay.snapshot);
  assert.equal(poll.games.filter(g => g.round === round).length, 2);
  assert.equal(poll.schedule.filter(g => g.status === 'final').length, 2 * round);
  assert.ok(poll.schedule.filter(g => g.round > round).every(g => !('homeScore' in g) && !('awayScore' in g)));
  const own = poll.games.filter(g => g.round === round).flatMap(g => g.boxScores).find(b => b.teamId === 'student');
  assert.deepEqual(own.players.filter(p => p.starter).map(p => p.playerId).sort(), [...starterIds].sort());
  assert.equal(poll.standings.find(s => s.teamId === 'student').played, round - 3);
  assert.equal(record.progression.completedWeeks.week6, round === 12);
}

for (const [index, sport] of sports.entries()) test(sport + ' · Game Day across sessions, locked forecasts, instructor inspection and cascading reset', () => {
  const f = service(sport);
  const { poll } = publish(f, index % 2 === 0);
  const original = copy(f.db.rows[0]);
  assert.equal(f.detail().record.league.gameDay, undefined);
  f.override('week6', true);
  const day = (stage, step, fields) => f.write('gameDay', { change: { stage, step, ...fields } });
  const login = () => f.send('student.login', { accessCode }).data.record;
  const logout = () => assert.equal(f.send('student.logout', { accessCode }).data.loggedOut, true);
  const initial = login();
  assert.equal(initial.progression.currentWeek, 'week6');
  assert.deepEqual(f.db.rows[0], original);
  const ready = poll.checkpoint === 'opening' ? day('prepare', 'prepare') : initial;
  const first = ready.league.gameDay;
  assert.equal(first.stage, 'first');
  assert.equal(first.snapshot.throughRound, 10);
  assert.equal(first.history.length, 0);
  assert.ok(first.predictions.every(g => !('homeScore' in g) && !('winnerId' in g) && g.picks.custom === null));
  const g = first.predictions.find(p => p.homeId !== 'student' && p.awayId !== 'student');
  const upsetId = g.picks.poll === g.homeId ? g.awayId : g.homeId;
  const { starterId, reserveId } = f.opening.season.decision;
  const starterIds = first.starterIds.map(id => id === starterId ? reserveId : id);
  assert.notDeepEqual(starterIds, first.starterIds);
  rejectedDay(f, { stage: 'first', step: 'simulate', starterIds, upsetId: null });
  rejectedDay(f, { stage: 'first', step: 'draft', starterIds: starterIds.map(() => starterIds[0]), upsetId });
  const draft = day('first', 'draft', { starterIds, upsetId });
  logout();
  assert.deepEqual(login(), draft);
  assert.deepEqual(f.send('student.get', { accessCode }).data.record, draft);
  assert.equal(f.detail().account.loginCount, 2);
  const lab = simulateOnce(f, 'first', { starterIds, upsetId });
  roundCheck(lab, 11, starterIds, first);
  assert.equal(lab.league.gameDay.stage, 'lab');
  assert.equal(lab.league.gameDay.history[0].upsetId, upsetId);
  assert.equal(lab.league.gameDay.history[0].formula, null);
  assert.deepEqual(lab.league.poll.editions.slice(0, poll.editions.length), poll.editions);
  const formula = { ...Ranking.defaults(sport), name: 'North Star Index', winPct: 60, sos: 10 };
  rejectedDay(f, { stage: 'lab', step: 'lock', formula: { ...formula, name: '' } });
  rejectedDay(f, { stage: 'lab', step: 'lock', formula, predictions: [] });
  const trial = day('lab', 'draft', { formula });
  logout();
  assert.deepEqual(login(), trial);
  const locked = day('lab', 'lock', { formula });
  const second = locked.league.gameDay;
  assert.equal(second.stage, 'second');
  assert.deepEqual(second.predictions, Ranking.predict(second.snapshot, locked.league.poll.schedule, formula));
  assert.deepEqual(second.starterIds, starterIds);
  assert.deepEqual(second.formula, formula);
  assert.equal(second.history.length, 1);
  assert.equal(second.predictions.length, 2);
  assert.ok(second.predictions.every(g => g.round === 12 && !('homeScore' in g)));
  rejectedDay(f, { stage: 'lab', step: 'lock', formula: { ...formula, winPct: 50 } });
  const restored = day('second', 'draft', { starterIds: first.starterIds });
  assert.deepEqual(restored.league.gameDay.predictions, second.predictions);
  const results = simulateOnce(f, 'second', { starterIds: first.starterIds });
  roundCheck(results, 12, first.starterIds, second);
  assert.equal(results.league.gameDay.stage, 'complete');
  assert.deepEqual(results.league.gameDay.history[0], second.history[0]);
  assert.deepEqual(results.league.gameDay.history[1].formula, formula);
  assert.deepEqual(results.league.poll.ballot, poll.editions[0].ballot);
  const order = [...poll.ballot.order].reverse(), evidenceId = order[0] + ':record';
  const ballot = { order, evidenceId, confirmed: true };
  rejectedDay(f, { stage: 'ballot', step: 'ballot', ...ballot });
  assert.equal(f.send('student.league.ballot', { ...ballot, accessCode, expectedVersion: results.version }).error.code, 'VALIDATION');
  rejectedDay(f, { stage: 'results', step: 'review' });
  rejectedDay(f, { stage: 'ballot', step: 'ballot', ...ballot, evidenceId: null });
  rejectedDay(f, { stage: 'ballot', step: 'ballot', ...ballot, confirmed: false });
  assert.equal(results.progression.completedWeeks.week5, true);
  const complete = f.send('student.get', { accessCode }).data.record;
  assert.deepEqual(validateRecord(complete).league.gameDay, complete.league.gameDay);
  assert.equal(complete.progression.completedWeeks.week6, true);
  assert.equal(complete.league.gameDay.stage, 'complete');
  assert.deepEqual(complete.league.gameDay.history, results.league.gameDay.history);
  assert.deepEqual(complete.league.poll.editions.map(e => e.round), [9, 10, 11, 12]);
  assert.deepEqual(complete.league.poll.editions.at(-1).ballot, poll.editions[0].ballot);
  assert.equal(complete.league.poll.editions.at(-1).carriedFrom, 1);
  assert.deepEqual(f.db.rows[0].state.league.season, f.opening.season);
  assert.deepEqual(f.db.rows[0].state.league.boardReports, f.opening.boardReports);
  assert.doesNotMatch(JSON.stringify(complete.league.gameDay), /codeHash|seed|sessionToken|requestId|philosoph|coachBallots/i);
  rejectedDay(f, { stage: 'lab', step: 'draft', formula });
  rejectedDay(f, { stage: 'complete', step: 'simulate', starterIds });
  logout();
  assert.deepEqual(login(), complete);
  f.override('week6', false);
  const before = copy(f.db);
  const detail = f.detail();
  assert.equal(detail.readOnly, true);
  assert.equal(detail.account.gameDayStarted, true);
  assert.equal(detail.account.gameDayComplete, true);
  assert.equal(detail.account.seasonGamesPlayed, 9);
  assert.equal(detail.record.league.gameDay, undefined);
  assert.equal(detail.record.league.poll.throughRound, 10);
  assert.deepEqual(detail.progress.gameDay, complete.league.gameDay);
  assert.deepEqual(detail.progress.poll.editions, complete.league.poll.editions);
  assert.equal(detail.activity.filter(a => a.type === 'round-played').length, 2);
  assert.equal(detail.activity.some(a => ['results-reviewed', 'updated-ballot'].includes(a.type)), false);
  assert.equal(detail.account.loginCount, 4);
  assert.equal(f.teacher('dashboard.overview').summary.gameDaysCompleted, 1);
  const target = f.target();
  const { plan } = f.teacher('accounts.resetWeekPreview', { week: 'week6', target });
  assert.equal(plan.canReset, true);
  assert.deepEqual(plan.affectedWeeks.map(w => w.key), ['week6', 'week7', 'week8', 'week9', 'week10', 'week11', 'week12', 'week13', 'week14','week15']);
  assert.deepEqual(f.db, before);
  for (const key of ['expectedVersion', 'expectedRecordVersion']) {
    assert.equal(f.send('admin.accounts.resetWeek', { sessionToken, week: 'week6', confirmation: 'RESET WEEK 6',
      target: { ...target, [key]: target[key] - 1 } }).error.code, 'CONFLICT');
  }
  const state = before.rows[0].state;
  const cascade = Reset.resetFrom(state.league, state.organization, 'week5');
  assert.deepEqual(cascade.league, f.opening);
  assert.ok(cascade.plan.laterProgressWeeks.includes('week6'));
  f.teacher('accounts.resetWeek', { target, week: 'week6', confirmation: 'RESET WEEK 6' });
  assert.deepEqual(f.db.events.slice(-2), ['backup', 'commit']);
  assert.deepEqual(f.db.backups.at(-1).rows[0], before.rows[0]);
  assert.deepEqual(f.db.rows[0].state.league, original.state.league);
  assert.deepEqual(f.db.rows[0].state.receipts, []);
  assert.equal(f.db.rows[0].codeHash, original.codeHash);
  assert.deepEqual(f.db.rows[1], before.rows[1]);
  assert.equal(f.detail().account.gameDayComplete, false);
});

test('a dropped Game Day response blocks double clicks, retries the original request and restores after logout', async () => {
  const f = service('womens-volleyball');
  publish(f);
  f.override('week6', true);
  const sent = [];
  const student = createSession({
    makeRequest: (action, fields) => ({ action, requestId: randomUUID(), ...fields }),
    send({ action, requestId, ...fields }) {
      const response = f.send(action, fields, requestId);
      assert.equal(response.ok, true, JSON.stringify(response.error));
      if (action === 'student.league.gameDay') {
        sent.push({ requestId, ...fields });
        if (sent.length === 1) throw new Error('Fictional lost response after commit');
      }
      return response.data;
    }
  });
  const first = (await student.login(accessCode)).league.gameDay;
  const g = first.predictions[0];
  const change = { stage: 'first', step: 'simulate', starterIds: first.starterIds,
    upsetId: g.picks.poll === g.homeId ? g.awayId : g.homeId };
  const request = student.saveGameDay(change);
  await Promise.all([
    assert.rejects(request, /lost response/),
    assert.rejects(student.saveGameDay(change), { code: 'BUSY' })
  ]);
  assert.equal(student.hasPendingSave, true);
  assert.deepEqual(student.record.league.gameDay, first);
  await assert.rejects(student.saveGameDay(change), { code: 'PENDING' });
  change.starterIds = [];
  const archived = await student.retry();
  assert.equal(archived.league.gameDay.stage, 'lab');
  assert.equal(student.hasPendingSave, false);
  assert.deepEqual(sent[0], sent[1]);
  assert.equal(sent.length, 2);
  assert.equal((await student.refresh()).league.gameDay.history.length, 1);
  student.logout();
  assert.equal(student.record, null);
  await assert.rejects(student.refresh(), { code: 'AUTH' });
  assert.deepEqual(await student.login(accessCode), archived);
  const detail = f.detail();
  assert.equal(detail.account.loginCount, 2);
  assert.equal(detail.activity.filter(a => a.type === 'round-played').length, 1);
  // An altered response cannot replace a saved pick or claim a fabricated score.
  const forged = copy(detail.record);
  const prediction = forged.league.gameDay.history[0].predictions[0];
  prediction.picks.poll = prediction.picks.poll === prediction.homeId ? prediction.awayId : prediction.homeId;
  assert.throws(() => validateRecord(forged), { code: 'TRANSPORT' });
  const invalid = copy(f.db.rows[0].state.league);
  invalid.gameDay.history[0].score.totals.poll.correct++;
  assert.throws(() => League.validate(invalid, f.db.rows[0].state.organization), { code: 'VALIDATION' });
});

async function portal(renderCoach) {
  const { featuresForProgress } = await import('../site/assets/management.js');
  const { renderPoll, renderPollEvidence } = await import('../site/assets/poll.js');
  const { renderGameDay } = await import('../site/assets/game-day.js');
  const { renderTicketOffice } = await import('../site/assets/ticket-office.js');
  const { renderMeeting } = await import('../site/assets/meeting.js');
  const { currentLeague, renderSeasonHome, renderSeasonResults } = await import('../site/assets/season.js');
  const { renderPressRow } = await import('../site/assets/press-row.js');
  const { createAdminSession } = await import('../site/assets/admin-api.js');
  const js = source('site/assets/admin.js').replace(/^import .+;\n/gm, '');
  const context = vm.createContext({
    document: { getElementById: () => ({}) }, createAssetLoader: () => () => {}, SPORT_IDS: sports,
    featuresForProgress, renderPoll, renderPollEvidence, renderGameDay, renderCoach, RankingCore: Ranking, currentLeague, renderSeasonHome, renderSeasonResults, renderPressRow,
    renderTicketOffice, renderMeeting, esc: escapeText, money: String, localDate
  });
  vm.runInContext(js.slice(0, js.lastIndexOf('\nif (!isAdminLocation(location.href))')) + `
    session={authenticated:true,hasPending:false};
    globalThis.show=(data, tab, student=false) => {
      detail=data; detailTab=tab; preview=student; pollView={}; dayView={};
      return accountDetail();
    };
    globalThis.settings=() => controlsPage();`, context);
  let response;
  const transport = {
    makeRequest: action => ({ action }),
    send: request => {
      if (request.action === 'admin.auth.finish') return { sessionToken, expiresAt: '2026-12-24T00:00:00.000Z' };
      assert.equal(request.action, 'admin.accounts.detail');
      return copy(response);
    }
  };
  const session = createAdminSession('', { now: () => Date.parse(at), transport });
  await session.googleFinish({});
  return { ...context, async read(data) { response = data; return session.call('admin.accounts.detail', { gameId }); } };
}

test('Ticket Office inspection and student preview stay read-only through relocking', {
  skip:!['PracticeModel','StrategyModel','TicketModel'].every(name=>existsSync(
    new URL('../.local/deployment/'+name+'.gs',import.meta.url)))
},async()=>{
  const {ready,kickoff}=require('./fixtures/tickets.cjs');
  const ui=await portal(),sport='mens-volleyball';
  const f=service(sport,false,ready(sport));
  const noEdits=/data-to="(?:start|simulate)"|data-reset-week|data-account-operation/;
  const view=async()=>{
    const snapshot=copy(f.db);
    const item=await ui.read(f.detail());
    assert.equal(item.account.loginCount,0);
    const inspect=ui.show(item,'ticket-office');
    const preview=ui.show(item,'ticket-office',true);
    assert.doesNotMatch(inspect,noEdits);
    assert.doesNotMatch(preview,noEdits);
    assert.deepEqual(f.db,snapshot);
    return {item,inspect,preview};
  };
  f.override('week11',true);
  let current=await view();
  for(const html of [current.inspect,current.preview]) {
    assert.match(html,/id="to-price"[^>]*disabled/);
    assert.match(html,/Ticket history/);
  }
  for(const promotion of ['giveaway','family']) {
    const {context,next}=current.item.record.league.ticketOffice;
    f.write('fixture',{change:{...kickoff(next,'simulate'),promotion,price:context.initial}});
    current=await view();
  }
  for(const html of [current.inspect,current.preview]) assert.match(html,/Week 11 complete/);
  f.override('week11',false);
  const locked=await view();
  assert.match(locked.inspect,/Week 11 complete/);
  assert.match(locked.preview,/currently locked/);
  assert.doesNotMatch(locked.preview,/Ticket history|Week 11 complete|data-detail-tab="ticket-office"/);
});

test('instructor markup and View as Student isolate saved poll history, media and drafts at each checkpoint', async () => {
  const ui = await portal();
  assert.match(ui.settings(), /data-global-week="week5"/);
  assert.match(ui.settings(), /data-global-week="week6"/);
  assert.match(ui.settings(), /data-global-week="week7"/);
  assert.match(ui.settings(), /data-global-week="week8"/);
  assert.match(ui.settings(), /data-global-week="week9"/);
  assert.match(ui.settings(), /data-global-week="week10"/);
  assert.match(ui.settings(), /data-global-week="week11"/);
  assert.match(ui.settings(), /data-global-week="week12"/);
  assert.match(ui.settings(), /data-global-week="week13"/); assert.match(ui.settings(), /data-global-week="week14"/);
  assert.match(ui.settings(), /data-global-week="week15"/);
  assert.doesNotMatch(ui.settings(), /data-global-week="week16"/);
  const f = service('womens-soccer');
  f.override('week5', true);
  const ready = await ui.read(f.detail());
  const noActions = /data-(?:poll-open|poll-night|save-ballot|poll-add|reset-week|account-operation|rename-team)/;
  assert.match(ui.show(ready, 'overview', true), /data-week-assignment="week5"/);
  const empty = ui.show(ready, 'coaches-poll', true);
  assert.match(empty, /Read-only preview\. Only the student can start play/i);
  assert.match(empty, /Your team · 2 games/);
  assert.match(empty, /Elsewhere in the league · 2 games/);
  assert.doesNotMatch(empty, noActions);
  assert.deepEqual(f.db.rows[0].state.league, f.opening);

  const { draft, submitted, poll, evidence } = publish(f);
  const draftView = await ui.read(draft);
  const draftPreview = ui.show(draftView, 'coaches-poll', true);
  assert.match(draftPreview, /Draft/);
  assert.ok(draftPreview.includes(escapeText(evidence.detail)));
  assert.doesNotMatch(draftPreview, noActions);
  assert.match(ui.show(draftView, 'coaches-poll'), /Saved draft/);
  const first = ui.show({ ...draftView, record: submitted }, 'coaches-poll', true);
  assert.match(first, /Official rankings/);
  assert.doesNotMatch(first, noActions);

  const finished = await ui.read(f.detail());
  const history = ui.show(finished, 'coaches-poll');
  assert.match(history, /Submitted ballot/);
  assert.ok(history.includes(escapeText(evidence.detail)));
  assert.match(history, /Win % = \(wins \+ ½ × draws\) ÷ matches played/);
  assert.match(history, /Through round 9/);
  assert.match(history, /Edition 2 · Night off/);
  assert.match(history, /Edition 1 · Round/);
  assert.match(history, /Movement/);
  assert.ok(history.indexOf('Edition 2') < history.indexOf('Edition 1'));
  for (const rank of poll.editions[1].rankings) {
    const change = rank.movement ? (rank.movement > 0 ? '↑ ' : '↓ ') + Math.abs(rank.movement) : 'No change';
    assert.ok(history.includes('<td>' + rank.rank + '</td><td>' + change + '</td>'));
  }
  assert.doesNotMatch(history, noActions);
  assert.match(ui.show(finished, 'overview', true), /7 games completed/);
  assert.doesNotMatch(ui.show(finished, 'overview', true), /data-week-assignment=/);
  assert.match(ui.show(finished, 'coaches-poll', true), /data-poll-edition/);
  assert.doesNotMatch(ui.show(finished, 'coaches-poll', true), noActions);

  f.override('week3', false);
  const seasonLocked = await ui.read(f.detail());
  assert.ok(!seasonLocked.record.league.poll.media && !seasonLocked.record.league.poll.games);
  assert.ok(seasonLocked.progress.poll.media && seasonLocked.progress.poll.games);
  assert.match(ui.show(seasonLocked, 'coaches-poll', true), /Official rankings/);
  assert.match(ui.show(seasonLocked, 'season'), /7 games completed/);
  assert.doesNotMatch(ui.show(seasonLocked, 'overview', true), /7 games completed|data-detail-tab="press-row"/);
  f.override('week3', true);
  f.override('week5', false);
  const before = copy(f.db), relocked = await ui.read(f.detail());
  assert.equal(relocked.record.league.poll, undefined);
  assert.match(ui.show(relocked, 'coaches-poll'), /Edition 2 · Night off/);
  assert.match(ui.show(relocked, 'season'), /7 games completed/);
  assert.match(ui.show(relocked, 'overview', true), /5 games completed/);
  assert.doesNotMatch(ui.show(relocked, 'overview', true), /coaches-poll|7 games completed/);
  assert.doesNotMatch(ui.show(relocked, 'coaches-poll', true), /data-poll-edition|Submitted ballot|Official rankings/);
  assert.deepEqual(f.db, before);
  const invalid = copy(relocked);
  invalid.progress.poll.editions[0].rankings[0].teamId = 'unknown-team';
  await assert.rejects(ui.read(invalid));
});

test('Week 6 instructor markup exposes the submitted work while preview respects access and cannot simulate', async () => {
  const ui = await portal();
  const f = service('softball');
  publish(f);
  const noActions = /data-(?:day-save|save-ballot|reset-week|account-operation|rename-team)/;
  const hidden = await ui.read(f.detail());
  assert.doesNotMatch(ui.show(hidden, 'overview', true), /data-detail-tab="game-day"/);
  f.override('week6', true);
  const ready = await ui.read(f.detail());
  assert.match(ui.show(ready, 'overview', true), /data-week-assignment="week6"/);
  assert.match(ui.show(ready, 'game-day', true), /Your matchup/);
  assert.doesNotMatch(ui.show(ready, 'game-day', true), noActions);
  assert.equal(f.db.rows[0].state.league.gameDay, undefined);
  const { starterIds, predictions } = ready.record.league.gameDay;
  const g = predictions[0], upsetId = g.homeId === g.picks.poll ? g.awayId : g.homeId;
  const day = (stage, step, fields) => f.write('gameDay', { change: { stage, step, ...fields } });
  day('first', 'simulate', { starterIds, upsetId });
  day('lab', 'lock', { formula: { ...Ranking.defaults('softball'), name: 'Prairie Index', margin: 17 } });
  day('second', 'simulate', { starterIds });
  f.override('week6', false);
  const before = copy(f.db);
  const info = await ui.read(f.detail());
  const admin = ui.show(info, 'game-day');
  assert.match(admin, /Complete · Read only/);
  assert.match(admin, /Prairie Index · Locked/);
  assert.match(admin, /Margin 17/);
  assert.match(admin, /Standing ballot · Carried from Poll 1/);
  assert.doesNotMatch(admin, /Updated ballot · Submitted/);
  assert.match(admin, /Final results/i);
  assert.ok(admin.includes('Upset prediction · ' + escapeText(info.progress.poll.teams.find(t => t.id === upsetId).name)));
  assert.doesNotMatch(admin, noActions);
  assert.doesNotMatch(ui.show(info, 'game-day', true), /Which system won|Prairie Index|data-day-save/);
  assert.doesNotMatch(ui.show(info, 'overview', true), /data-week-assignment=|data-detail-tab="game-day"/);
  assert.deepEqual(f.db, before);
});

test('Week 7 stays gated with earlier work missing, even if the instructor unlocks it', () => {
  const f = service('baseball');
  f.override('week7', true);
  const original = copy(f.db), detail = f.detail();
  assert.equal(detail.account.effectiveWeeks.week7, true);
  assert.equal(detail.account.availableWeeks.week7, false);
  assert.equal(detail.record.progression.currentWeek, 'week5');
  assert.equal(detail.record.progression.behind, true);
  assert.equal(detail.record.features.coach, false);
  assert.equal(detail.record.league.coach, undefined);
  assert.equal(f.send('student.league.coach', { accessCode, expectedVersion: 17,
    change: { stage: 'pregame', step: 'start', starterIds: f.opening.season.starters[0] } }).error.code, 'FEATURE_LOCKED');
  assert.deepEqual(f.db, original);
});

function coachService(sport) {
  const f = service(sport, true, coachFixture(sport));
  f.db.features.weeks.week5 = f.db.features.weeks.week6 = true;
  return f;
}

test('Legacy unsubmitted vote · instructor, preview, login and refresh recognize the finals without writing', async () => {
  const ui = await portal();
  const old = legacy('baseball','draft');
  const f = coachService('baseball');
  f.db.features.weeks.week7 = true;
  // Inject the old row *after* fixture setup so only the service normalizes it.
  f.db.rows[0].state.league = copy(old.state);
  const rows = copy(f.db.rows), unchanged = copy(f.db);
  const detail = await ui.read(f.detail());
  assert.equal(detail.account.gameDayComplete,true);
  assert.equal(detail.record.progression.currentWeek,'week7');
  assert.equal(detail.record.league.coach.stage,'pregame');
  assert.match(ui.show(detail,'game-day'),/Standing ballot · Carried from Poll 1/);
  assert.match(ui.show(detail,'overview',true),/data-week-assignment="week7"/);
  assert.deepEqual(f.db,unchanged);
  const read = () => validateRecord(f.send('student.get',{ accessCode }).data.record);
  const ready = read();
  assert.deepEqual(read(),ready);
  assert.deepEqual(validateRecord(f.send('student.login',{ accessCode }).data.record),ready);
  assert.equal(ready.league.gameDay.stage,'complete');
  assert.deepEqual(ready.league.poll.ballot,old.state.poll.editions[0].ballot);
  assert.equal('legacyDraft' in ready.league.poll,false);
  assert.deepEqual(f.db.rows,rows);
  f.write('coach',{change:{stage:'pregame',step:'draft',starterIds:ready.league.coach.starterIds}});
  const saved = f.db.rows[0].state.league;
  assert.deepEqual(saved.poll.legacyDraft,old.state.poll.ballot);
  assert.equal(saved.poll.legacyDraft.confirmed,false);
  assert.deepEqual(saved.gameDay,old.state.gameDay);
  assert.deepEqual(saved.poll.segments,old.state.poll.segments);
  assert.deepEqual(saved.poll.editions.slice(0,3),old.state.poll.editions);
  assert.equal(saved.poll.editions.length,4);
  assert.deepEqual(f.db.rows[1],rows[1]);
  assert.equal(f.detail().activity.some(a => a.type === 'updated-ballot'),false);
});

for (const [idx, sport] of sports.entries()) test(sport + ' · Week 7 transport, receipts, read-only inspection and reset', () => {
  const f = coachService(sport), action = 'student.league.coach';
  const get = () => validateRecord(f.send('student.get', { accessCode }).data.record);
  const starterIds = f.opening.gameDay.starterIds;
  const start = { stage: 'pregame', step: 'start', starterIds };
  const version = () => f.db.rows[0].state.version;
  function reject(change, code, expectedVersion = version(), id = randomUUID()) {
    const rows = copy(f.db.rows);
    assert.equal(f.send(action, { accessCode, change, expectedVersion }, id).error?.code, code);
    assert.deepEqual(f.db.rows, rows);
  }
  function commit(change, testRetry) {
    const expectedVersion = version(), id = randomUUID();
    const request = { accessCode, change, expectedVersion };
    const response = f.send(action, request, id);
    assert.equal(response.ok, true, JSON.stringify(response.error));
    const record = validateRecord(response.data.record);
    assert.equal(record.version, expectedVersion + 1);
    if (testRetry) {
      const saved = copy(f.db);
      const retry = f.send(action, request, id);
      assert.equal(retry.data.replayed, true);
      assert.deepEqual(validateRecord(retry.data.record), record);
      reject({ ...change, step: 'draft' }, 'VALIDATION', expectedVersion, id);
      reject(change, 'CONFLICT', expectedVersion);
      assert.deepEqual(f.db, saved, 'retry and stale tabs cannot post a second change');
    }
    return record;
  }
  assert.equal(get().league.coach, undefined);
  reject(start, 'FEATURE_LOCKED');
  f.override('week7', true);
  const ready = get();
  assert.equal(ready.league.coach.stage, 'pregame');
  assert.equal(ready.progression.currentWeek, 'week7');
  assert.equal(ready.progression.completedWeeks.week7, false);
  assert.equal(f.db.features.weeks.week7, undefined);
  assert.deepEqual(f.db.rows[0].state.league, f.opening, 'opening pregame cannot save');
  let record = commit(start, idx === 0);
  assert.equal(record.league.coach.stage, 'call');
  for (let i = 0; i < 8; i++) {
    const game = record.league.coach.game;
    const optionId = game.pending.options[(idx + i) % game.pending.options.length].id;
    const change = { stage: 'call', step: 'choose', index: i, eventIndex:i, optionId };
    if (i === 1 && idx === 0) {
      f.override('week7', false);
      reject(change, 'FEATURE_LOCKED');
      const before = copy(f.db), detail = f.detail();
      assert.equal(detail.record.league.coach, undefined);
      assert.equal(detail.progress.coach.game.calls.length, 1);
      assert.equal(detail.account.seasonGamesPlayed, 9);
      assert.deepEqual(f.db, before);
      f.override('week7', true);
      f.override('week6', false);
      f.override('week3', false);
      const relocked = get();
      assert.equal(relocked.league.gameDay, undefined);
      assert.equal(relocked.league.season, undefined);
      assert.equal(relocked.league.poll.games, undefined);
      assert.equal(relocked.league.poll.media, undefined);
      assert.deepEqual(relocked.league.coach, record.league.coach);
    }
    record = commit(change, i === 1 && idx === 0);
    assert.equal(record.league.coach.game.calls.length, i + 1);
    assert.equal(record.league.coach.game.calls[i].selection, optionId);
    if (i === 1) {
      assert.equal(f.send('student.logout', { accessCode }).data.loggedOut, true);
      const restored = f.send('student.login', { accessCode }).data.record;
      assert.deepEqual(validateRecord(restored), record);
    }
  }
  record = commit({ stage: 'call', step: 'delegate', scope:'game', plan:1, watch:false, index: 8, eventIndex:8, frequency: 0, returnClose: false });
  assert.equal(record.league.coach.stage, 'finish');
  assert.equal(f.db.rows[0].state.league.poll.checkpoint, 'forecast');
  if (idx === 0) {
    f.override('week3', true);
    f.override('week6', true);
  }
  const posted = commit({ stage: 'finish', step: 'finish' }, idx === 0);
  assert.equal(posted.league.coach.stage, 'review');
  assert.equal(posted.progression.completedWeeks.week7, false);
  assert.equal(posted.league.poll.completedGames, 10);
  assert.equal(posted.league.poll.editions.length, 5);
  assert.equal(posted.league.gameDay.history.length, 3);
  assert.deepEqual(posted.league.gameDay.history.slice(0, 2), ready.league.gameDay.history);
  const film = posted.league.coach.film;
  const practice = require('./fixtures/film.cjs').practice(film);
  if (idx === 0) {
    f.override('week7', false);
    reject(practice, 'FEATURE_LOCKED');
    const locked = get(), before = copy(f.db);
    assert.equal(locked.league.coach, undefined);
    assert.deepEqual(f.detail().progress.coach.film, film);
    assert.deepEqual(f.db, before);
    f.override('week7', true);
  }
  const complete = commit(practice, idx === 0);
  assert.equal(complete.progression.completedWeeks.week7, true);
  assert.equal(complete.progression.availableWeeks.week8, false);
  assert.equal(complete.league.coach.stage, 'complete');
  assert.deepEqual(complete.league.coach.review, { ...film, clipId:practice.clipId, skill:film.clips[0].skill,
    emphasisId:practice.emphasisId, minutes:30 });
  assert.deepEqual(complete.league.coach.game, posted.league.coach.game);
  f.override('week7', false);
  if (idx === 0) {
    const relocked = get();
    assert.equal(relocked.league.coach, undefined);
    assert.deepEqual(relocked.league.poll, ready.league.poll);
    assert.deepEqual(relocked.league.gameDay, ready.league.gameDay);
    f.override('week7', true);
    const reopened = get();
    assert.deepEqual(reopened.league.coach, complete.league.coach);
    assert.deepEqual(reopened.league.poll, complete.league.poll);
    assert.deepEqual(reopened.league.gameDay, complete.league.gameDay);
    f.override('week7', false);
  }
  const before = copy(f.db), detail = f.detail();
  assert.equal(detail.readOnly, true);
  assert.equal(detail.account.coachStarted, true);
  assert.equal(detail.account.coachComplete, true);
  assert.equal(detail.account.loginCount, 1);
  assert.equal(detail.account.seasonGamesPlayed, 10);
  assert.equal(detail.record.league.coach, undefined);
  assert.equal(detail.record.league.poll.throughRound, 12);
  assert.equal(detail.record.league.gameDay.history.length, 2);
  assert.equal(detail.progress.poll.throughRound, 13);
  assert.equal(detail.progress.coach.stage, 'complete');
  assert.deepEqual(detail.progress.coach.review, complete.league.coach.review);
  assert.equal(detail.activity.filter(e => e.type === 'coach-call').length, 8);
  assert.equal(detail.activity.filter(e => e.type === 'coach-final').length, 1);
  assert.equal(f.teacher('dashboard.overview').summary.coachReviewsCompleted, 1);
  const target = f.target();
  const { plan } = f.teacher('accounts.resetWeekPreview', { week: 'week7', target });
  assert.equal(plan.canReset, true);
  assert.deepEqual(plan.affectedWeeks.map(w => w.key), ['week7', 'week8', 'week9', 'week10', 'week11', 'week12', 'week13', 'week14','week15']);
  assert.deepEqual(f.db, before);
  f.teacher('accounts.resetWeek', { target, week: 'week7', confirmation: 'RESET WEEK 7' });
  assert.deepEqual(f.db.events.slice(-2), ['backup', 'commit']);
  assert.deepEqual(f.db.backups.at(-1).rows[0], before.rows[0]);
  assert.deepEqual(f.db.rows[0].state.league, f.opening);
  assert.deepEqual(f.db.rows[0].state.receipts, []);
  assert.equal(f.db.rows[0].codeHash, before.rows[0].codeHash);
  assert.deepEqual(f.db.rows[1], before.rows[1]);
  assert.equal(f.detail().account.coachComplete, false);
});

test('Week 7 lost response retry, View as Student and instructor inspection never duplicate calls', async () => {
  const f = coachService('womens-basketball'), sent = [];
  const { renderCoach } = await import('../site/assets/coach.js');
  const ui = await portal(renderCoach);
  f.override('week7', true);
  const student = createSession({
    makeRequest: (action, fields) => ({ action, requestId: randomUUID(), ...fields }),
    send({ action, requestId, ...fields }) {
      const response = f.send(action, fields, requestId);
      assert.equal(response.ok, true, JSON.stringify(response.error));
      if (action === 'student.league.coach' && fields.change.step === 'choose') {
        sent.push({ requestId, ...fields });
        if (sent.length === 1) throw new Error('Fictional lost response after commit');
      }
      return response.data;
    }
  });
  const starterIds = (await student.login(accessCode)).league.coach.starterIds;
  const initial = await student.saveCoach({ stage: 'pregame', step: 'start', starterIds });
  const optionId = initial.league.coach.game.pending.options[0].id;
  const action = { stage: 'call', step: 'choose', index: 0, eventIndex:0, optionId };
  await Promise.all([assert.rejects(student.saveCoach(action), /lost response/),
    assert.rejects(student.saveCoach(action), { code: 'BUSY' })]);
  assert.equal(student.hasPendingSave, true);
  assert.deepEqual(student.record, initial);
  const restored = await student.retry();
  assert.deepEqual(sent[0], sent[1]);
  assert.equal(restored.league.coach.game.calls.length, 1);
  const snapshot = copy(f.db), inspected = await ui.read(f.detail());
  assert.equal(inspected.account.loginCount, 1);
  assert.equal(inspected.progress.coach.game.calls.length, 1);
  for (const preview of [true, false]) {
    const html = ui.show(inspected, 'coach', preview);
    assert.match(html, /Read only/);
    assert.doesNotMatch(html, /data-coach-save|data-reset-week|data-account-operation/);
  }
  assert.deepEqual(f.db, snapshot);
  f.override('week7', false);
  const locked = await ui.read(f.detail());
  assert.doesNotMatch(ui.show(locked, 'coach', true), /data-coach-save|class="c7"/);
  assert.match(ui.show(locked, 'coach'), /Saved coaching decisions/);
});

const meetings = require('./fixtures/meetings.cjs');
for (const week of [4,8]) test('Week ' + week + ' · meeting access, idempotency, revisions, archives and isolated instructor reset', () => {
  const f = service('football', false, meetings.ready('football', week));
  const meeting = week === 4 ? 'meeting1' : 'meeting2', key = 'week' + week;
  const action = 'student.league.boardReport';
  const get = () => validateRecord(f.send('student.get', {accessCode}).data.record);
  const send = (selection, confirmed=false, expectedVersion=f.db.rows[0].state.version, id=randomUUID()) =>
    f.send(action, {accessCode, expectedVersion, meeting, selection, confirmed}, id);
  const start = {version:2, start:true};
  const before = copy(f.db.rows);
  f.override(key,false);
  assert.equal(get().league.boardReports?.[meeting],undefined);
  assert.equal(send(start).error.code,'FEATURE_LOCKED');
  if (week === 4) {
    f.override('week8',true);
    assert.equal(get().league.boardReports?.meeting2,undefined);
    assert.equal(f.send(action,{accessCode, expectedVersion:17, meeting:'meeting2',selection:start,confirmed:false}).error.code,'FEATURE_LOCKED');
  } else f.override('week4',false);
  f.override(key,true);
  const unopened = get();
  assert.equal(unopened.league.boardReports[meeting].brief.bank,null);
  assert.equal(unopened.league.coach,undefined);
  assert.equal(unopened.league.poll,undefined);
  f.detail();
  assert.deepEqual(f.db.rows,before);
  const id = randomUUID();
  const response = send(start,false,17,id);
  assert.ok(response.ok,JSON.stringify(response.error));
  const report = record => validateRecord(record).league.boardReports[meeting].brief;
  const {bank} = report(response.data.record);
  assert.ok(send(start,false,17,id).data.replayed);
  assert.equal(send(start,false,17).error.code,'CONFLICT');
  assert.equal(send(start).error.code,'VALIDATION');
  assert.equal(send({version:2,choices:{}},true).error.code,'VALIDATION');
  const choices = meetings.pick(bank), draft = {version:2,choices};
  assert.equal(send({...draft, bank}).error.code,'VALIDATION');
  assert.equal(send({version:2,choices:{...choices,team:'missing'}}).error.code,'VALIDATION');
  assert.deepEqual(report(send(draft).data.record).draft.choices,choices);
  assert.equal(get().progression.completedWeeks[key],false);
  const saved = send(draft,true).data.record;
  assert.equal(saved.progression.completedWeeks[key],true);
  const confirmed = report(saved).confirmed;
  const edits = {version:2,choices:meetings.pick(bank,1)};
  const revised = send(edits).data.record;
  assert.deepEqual(report(revised).confirmed,confirmed);
  assert.deepEqual(report(revised).draft.choices,edits.choices);
  assert.deepEqual(report(revised).bank,bank);
  assert.equal(revised.progression.completedWeeks[key],true);
  assert.deepEqual(report(send(edits,true).data.record).confirmed.choices,edits.choices);
  f.override(key,false);
  const locked = get(), snapshot = copy(f.db);
  assert.equal(locked.league.boardReports?.[meeting],undefined);
  assert.equal(send(draft).error.code,'FEATURE_LOCKED');
  const inspection = f.detail();
  assert.equal(inspection.record.league.boardReports?.[meeting],undefined);
  assert.deepEqual(inspection.progress.boardReports[meeting].brief.bank,bank);
  const target = f.target();
  const {plan} = f.teacher('accounts.resetWeekPreview',{week:key,target});
  assert.equal(plan.affectedWeeks.at(-1).key,'week15');
  assert.deepEqual(f.db,snapshot);
  if (week === 8) {
    for (const earlier of ['week4','week5','week6','week7']) {
      const rewind = Reset.resetFrom(f.db.rows[0].state.league,f.db.rows[0].state.organization,earlier).league;
      assert.ok(!rewind.boardReports?.meeting2);
      assert.equal(League.completion(rewind).week8,false);
    }
  }
  f.teacher('accounts.resetWeek',{target,week:key,confirmation:'RESET WEEK '+week});
  assert.deepEqual(f.db.events.slice(-2),['backup','commit']);
  assert.deepEqual(f.db.backups.at(-1).rows[0],snapshot.rows[0]);
  assert.deepEqual(f.db.rows[0].state.league,f.opening);
  assert.deepEqual(f.db.rows[1],before[1]);
  assert.deepEqual(f.db.rows[0].state.receipts,[]);
});

test('Coaching append responses match a full reload, recover under contention and fall back on permission changes', async () => {
  const f = coachService('womens-soccer'), wire = [];
  f.override('week7',true);
  let blocked = true;
  const session = createSession({
    makeRequest: (action,fields) => ({action,requestId:randomUUID(),...fields}),
    send({action,requestId,...fields}) {
      if (fields.coachBase && blocked) {
        blocked = false;
        throw Object.assign(new Error('Another account holds the script lock'),{code:'BUSY'});
      }
      const result=f.send(action,fields,requestId);
      assert.ok(result.ok,JSON.stringify(result.error));
      if (fields.coachBase) wire.push(result.data);
      return result.data;
    }
  });
  const starterIds=(await session.login(accessCode)).league.coach.starterIds;
  let record=await session.saveCoach({stage:'pregame',step:'start',starterIds});
  for (let index=0;index<=8;index++) {
    const previous=record.league.coach.game;
    if (index===3) f.override('week3',false);
    record=await session.saveCoach(index<8 ? {stage:'call',step:'choose',index,eventIndex:index,optionId:previous.pending.options[0].id} :
      {stage:'call',step:'delegate',scope:'game',plan:1,watch:false,frequency:0,returnClose:false,index,eventIndex:index});
    if (index===3) assert.ok(wire[index].record && !record.league.season);
    else {
      const {delta}=wire[index].coachUpdate;
      assert.equal(delta.events,previous.events.length);
      assert.equal(delta.calls,index);
      assert.ok(!wire[index].record && !delta.game.cursor && !delta.game.seed);
    }
    assert.deepEqual(record,validateRecord(f.send('student.get',{accessCode}).data.record));
  }
  assert.equal(record.league.coach.stage,'finish');
});

test('Week 12 shows the instructor both editions after relock and keeps student preview read-only', {
  skip:!['PracticeModel','StrategyModel','TicketModel'].every(name=>existsSync(
    new URL('../.local/deployment/'+name+'.gs',import.meta.url)))
},async()=>{
  const {ready}=require('./fixtures/third.cjs');
  const {pick}=require('./fixtures/meetings.cjs');
  const ui=await portal(),sport='womens-volleyball';
  const f=service(sport,false,ready(sport));
  const page='board-meeting-3';
  const review=async()=>{
    const before=copy(f.db);
    const item=await ui.read(f.detail());
    const inspect=ui.show(item,page), preview=ui.show(item,page,true);
    for(const html of [inspect,preview]) {
      assert.doesNotMatch(html,/data-save-report|data-bm-start|data-bm-option|data-reset-week|data-account-operation|data-rename-team/);
    }
    assert.equal(item.account.loginCount,0);
    assert.deepEqual(f.db,before);
    return {item,inspect,preview};
  };
  f.override('week12',true);
  const initial=await review();
  assert.match(initial.inspect,/No Week 12 draft/);
  assert.match(ui.show(initial.item,'overview',true),/data-week-assignment="week12"/);
  const {bank}=initial.item.record.league.boardReports.meeting3.brief;
  const save=(choices,confirmed=false)=>f.write('boardReport',{meeting:'meeting3',selection:{version:2,choices},confirmed});
  const choices=pick(bank), revision=pick(bank,1);
  save({team:choices.team});
  const draft=await review();
  assert.equal(draft.item.account.thirdReportDraft,true);
  assert.match(draft.inspect,/Saved draft/);
  save(choices,true);
  const saved=await review();
  assert.doesNotMatch(ui.show(saved.item,'overview',true),/data-week-assignment="week12"/);
  for(const html of [saved.inspect,saved.preview]) {
    assert.match(html,/Week 12 complete/);
    assert.match(html,/data-bm-export="downloadReport"/);
    assert.match(html,/data-bm-export="downloadSlides"/);
  }
  save(revision);
  f.override('week12',false);
  const locked=await review();
  assert.match(locked.inspect,/Week 12 complete/);
  assert.match(locked.inspect,/data-bm-switch/);
  assert.match(locked.preview,/currently locked/);
  assert.doesNotMatch(locked.preview,/data-detail-tab="board-meeting-3"|data-bm-export/);
  assert.equal(locked.item.record.league.boardReports.meeting3,undefined);
  const brief=locked.item.progress.boardReports.meeting3.brief;
  assert.deepEqual(brief.confirmed.choices,choices);
  assert.deepEqual(brief.draft.choices,revision);
});

test('Week 14 admin API keeps the saved bracket and later season separate from relocked student preview', {
  skip:!['PracticeModel','StrategyModel','TicketModel','TrainingModel'].every(name=>existsSync(
    new URL('../.local/deployment/'+name+'.gs',import.meta.url)))
},async()=>{
  const {ready,plan}=require('./fixtures/training.cjs');
  const {Fixtures:F,kickoff}=require('./fixtures/game-plan.cjs');
  const B=require('../site/assets/bracket.js');
  const ui=await portal(),sport='mens-soccer';
  const sample=ready(sport);
  for(let i=0;i<2;i++) {
    const next=()=>F.project13(sample.world,sample.state).next;
    F.apply(sample.world,sample.state,plan(next()),13);
    F.apply(sample.world,sample.state,kickoff(next(),'simulate'),13);
  }
  const f=service(sport,false,sample);
  const review=async()=>{
    const before=copy(f.db);
    const item=await ui.read(f.detail());
    const inspect=ui.show(item,'playoffs'), preview=ui.show(item,'playoffs',true);
    for(const html of [inspect,preview]) {
      assert.doesNotMatch(html,/data-reset-week|data-account-operation|data-rename-team|data-save/);
    }
    assert.equal(item.account.loginCount,0);
    assert.deepEqual(f.db,before);
    return {item,inspect,preview};
  };
  const locked=await review();
  assert.match(locked.inspect,/No Week 14 results/);
  assert.match(locked.preview,/currently locked/);
  f.override('week14',true);
  const initial=await review();
  assert.match(ui.show(initial.item,'overview',true),/data-week-assignment="week14"/);
  assert.equal(initial.item.account.playoffStage,null);
  assert.equal(initial.item.record.league.playoffs.stage,-1);
  f.write('playoffs',{change:{step:'finish',stage:-1}});
  const opening=await review();
  assert.match(opening.inspect,/Opening round · 0\/11 picks/);
  const {field,picks}=opening.item.record.league.playoffs;
  picks.forEach((_,i)=>{picks[i]=B.pair(field,picks,i)[0];});
  f.write('playoffs',{change:{step:'simulate',stage:0,picks}});
  const posted=await review();
  assert.match(posted.inspect,/League finals/);
  assert.match(posted.preview,/data-bracket-inspection/);
  assert.deepEqual(posted.item.record.league.playoffs.versions,[picks]);
  assert.equal(posted.item.record.league.playoffs.results.length,4);
  f.override('week14',false);
  const archived=await review();
  assert.equal(archived.item.record.league.playoffs,undefined);
  assert.deepEqual(archived.item.progress.playoffs,posted.item.record.league.playoffs);
  assert.match(archived.inspect,/League finals/);
  assert.doesNotMatch(archived.preview,/data-detail-tab="playoffs"|data-bracket-inspection/);
  assert.match(archived.preview,/currently locked/);
});
