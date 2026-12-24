/* Nonplayable service and markup tests. No network, browser, or real accounts. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { fixture, selection, sports, at } from './fixtures/board.cjs';
import { escapeText } from '../site/assets/athletic-type.js';
import { filteredAccounts, accountTargets, localDate } from '../site/assets/admin-api.js';

const require = createRequire(import.meta.url);
const League = require('../backend/apps_script/League.gs');
const Reset = require('../backend/apps_script/WeekReset.gs');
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
function service(sport, report = true) {
  const { org, state, evidence } = fixture(sport);
  const league = report ? League.apply(state, org, { type: 'boardReport', meetingId: 'meeting1',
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
      const next = rows.map(item => item.gameId === row.gameId ? { ...item, state: nextState } : item);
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
  assert.ok(controls.weekCatalog.slice(5).every(entry => !entry.implemented));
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

function publish(f) {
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
  assert.deepEqual(plan.affectedWeeks.map(entry => entry.key), ['week5']);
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
  assert.deepEqual(f.db.meta.audit.at(-1).details.affectedWeeks, ['week5']);
  const reset = f.detail();
  assert.equal(reset.progress.poll, null);
  assert.equal(reset.account.pollConfirmed, false);
  assert.equal(reset.record.progression.currentWeek, 'week5');
  assert.equal(reset.account.boardReportConfirmed, true);
  assert.equal(reset.account.seasonGamesPlayed, 5);
});

async function portal() {
  const { featuresForProgress } = await import('../site/assets/management.js');
  const { renderPoll } = await import('../site/assets/poll.js');
  const { currentLeague, renderSeasonHome, renderSeasonResults } = await import('../site/assets/season.js');
  const { renderPressRow } = await import('../site/assets/press-row.js');
  const { createAdminSession } = await import('../site/assets/admin-api.js');
  const js = source('site/assets/admin.js').replace(/^import .+;\n/gm, '');
  const context = vm.createContext({
    document: { getElementById: () => ({}) }, createAssetLoader: () => () => {}, SPORT_IDS: sports,
    featuresForProgress, renderPoll, currentLeague, renderSeasonHome, renderSeasonResults, renderPressRow,
    esc: escapeText, money: String, localDate
  });
  vm.runInContext(js.slice(0, js.lastIndexOf('\nif (!isAdminLocation(location.href))')) + `
    session={authenticated:true,hasPending:false};
    globalThis.show=(data, tab, student=false) => {
      detail=data; detailTab=tab; preview=student; pollView={};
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

test('instructor markup and View as Student isolate saved poll history, media and drafts at each checkpoint', async () => {
  const ui = await portal();
  assert.match(ui.settings(), /data-global-week="week5"/);
  assert.doesNotMatch(ui.settings(), /data-global-week="week6"/);
  const f = service('womens-soccer');
  f.override('week5', true);
  const ready = await ui.read(f.detail());
  const noActions = /data-(?:poll-open|poll-night|save-ballot|poll-add|reset-week|account-operation|rename-team)/;
  assert.match(ui.show(ready, 'overview', true), /data-week-assignment="week5"/);
  const empty = ui.show(ready, 'coaches-poll', true);
  assert.match(empty, /preview cannot advance/i);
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
