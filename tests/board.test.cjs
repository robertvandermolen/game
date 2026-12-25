'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { fixture, sports, selection, at } = require('./fixtures/board.cjs');
const League = require('../backend/apps_script/League.gs');
const Week2 = require('../backend/apps_script/Week2.gs');
const Season = require('../backend/apps_script/Season.gs');
const Board = require('../backend/apps_script/Board.gs');
const copy = value => JSON.parse(JSON.stringify(value));
const report = (selection, confirm = true) => ({ type: 'boardReport', meetingId: 'meeting1', selection, confirm, recordedAt: at });
const invalid = fn => assert.throws(fn, error => error.leagueCode === 'VALIDATION');
const comparable = ({ numerator, denominator, value, display, formula, components }) => ({ numerator, denominator, value, display, formula, ...(components ? { components } : {}) });

test('Board Meeting 1 uses actual signings, personal Week 2 choices and recorded observations across all sports', () => {
  for (const sport of sports) {
    const { state, league, evidence } = fixture(sport);
    const original = copy(state);
    const season = Season.project(state.season, league, true);
    const record = season.standings.find(row => row.teamId === 'student');
    assert.equal(evidence.record.wins, record.wins);
    assert.equal(evidence.record.losses, record.losses);
    assert.equal(evidence.record.draws ?? 0, record.draws);
    assert.deepEqual(evidence.recruits.map(player => player.id).sort(), [...state.signedIds].sort());
    for (const p of evidence.recruits) {
      const signed = league.recruitingHistory.find(entry => entry.player.id === p.id);
      assert.equal(signed.status, 'signed');
      assert.equal(p.cost, signed.cost);
      assert.equal(p.strength, signed.player.report.strengths[0]);
      assert.equal(p.concern, signed.player.report.concerns[0]);
      assert.equal('Season record: ' + p.history, signed.player.report.strengths[1]);
      assert.equal(p.openings, evidence.recruits.filter(item => item.position === p.position).length);
      for (const alt of p.alternatives) {
        assert.equal(alt.position, p.position);
        assert.ok(!state.signedIds.includes(alt.id));
        assert.ok(alt.cost <= league.budget + p.cost);
      }
    }
    assert.equal(evidence.lineups.length, 3);
    for (const choice of evidence.lineups) {
      const saved = state.week2.decisions.find(item => item.slotId === choice.slotId);
      assert.equal(saved.starterId, choice.starter.id);
      assert.equal(saved.alternativeId, choice.alternative.id);
      assert.ok(choice.rates.length);
      for (const rate of choice.rates) {
        const definition = Week2.catalog(sport).find(item => item.id === rate.id);
        for (const side of ['starter', 'alternative']) {
          const player = league.roster.find(item => item.id === choice[side].id);
          assert.deepEqual(rate[side], comparable(Week2.calculate(player, definition)));
          if (rate.id === saved.rateId) assert.deepEqual(rate[side], comparable(saved[side]));
        }
        if (definition.denominatorTerms[0].key === 'outs') assert.equal(rate.opportunityLabel, 'Pitching outs');
      }
    }
    const d = evidence.decision;
    assert.equal(d.starter.id, state.season.decision.starterId);
    assert.equal(d.reserve.id, state.season.decision.reserveId);
    assert.equal(d.adjustment, state.season.decision.adjustment);
    assert.ok(d.statistics.length, sport);
    for (const stat of d.statistics) {
      const definition = season.statistics.find(item => item.id === stat.id);
      assert.ok(definition.positions.includes(d.starter.position));
      assert.equal(stat.lowerIsBetter, definition.lowerIsBetter);
      for (const side of ['starter', 'reserve']) {
        const player = season.players.find(item => item.id === d[side].id);
        const actual = stat[side], expected = player.analyses[stat.id];
        assert.deepEqual(actual.participated, player.logs.map(log => log.participated));
        for (const key of ['values', 'opportunities', 'n', 'average', 'sampleSD', 'highest', 'lowest', 'range']) {
          assert.deepEqual(actual[key], expected[key], [sport, stat.id, side, key].join(' '));
        }
        assert.equal(actual.total, expected.rate ? null : expected.total);
        assert.deepEqual(actual.rate, expected.rate ? comparable(expected.rate) : null);
        if (stat.kind === 'total') assert.equal(stat.opportunityLabel, expected.opportunityLabel);
      }
      const s = { ...selection(evidence, 'comparison', 'target'), statisticId: stat.id, target: -0.125 };
      const boardReports = copy(Board.save(state, league, report(s)));
      const view = Board.project({ ...state, boardReports }, league).meeting1;
      const frozen = view.confirmed.evidence;
      assert.deepEqual(view.confirmed.selection, s);
      assert.deepEqual(frozen.decision.statistics, [stat]);
      assert.deepEqual(frozen.lineups[0].rates, evidence.lineups[0].rates.filter(rate => rate.id === s.rateId));
      assert.equal(frozen.recruits.length, 1);
      assert.deepEqual(frozen.recruits[0].alternatives.map(item => item.id), [s.alternativeId]);
      assert.equal(frozen.lineups.length, 1);
      assert.equal(view.draft, null);
      assert.doesNotMatch(JSON.stringify(view), /"(?:seed|leagueId|organizationId|snapshot|receipts|considered|interviews|gameId|audit|accessCode|usageAdjustment|playerId|portraitAssignments|opponents|recommended)"/);
    }
    assert.deepEqual(state, original);
  }
});

test('only bounded identifiers and meaningful selections can be confirmed, including in independently regenerated v1 leagues', () => {
  const { state, league, evidence } = fixture('mens-basketball', { generatorVersion: 1 });
  const s = selection(evidence, 'comparison', 'target');
  assert.equal(league.recruitingHistory[0].signedAt, null);
  assert.equal(league.recruitingHistory[0].interviewHistoryAvailable, false);
  assert.doesNotMatch(JSON.stringify(evidence), /signedAt|interviewIds|considered|shortlist/);
  for (const key of Object.keys(s)) invalid(() => Board.save(state, league, report({ ...s, [key]: null })));
  for (const extra of [
    { recruitId: s.alternativeId }, { alternativeId: s.recruitId }, { alternativeId: evidence.recruits[1].alternatives[0].id },
    { slotId: 'automatic' }, { rateId: 'unknown' }, { statisticId: 'rate:era' }, { statisticId: ['points'] },
    { recruiting: 'cost' }, { recruiting: 'toString' }, { playingTime: 'spread' }, { adjustment: 'less' },
    { evidence: { fake: true } }, { text: 'presentation' }, { target: '0' }, { target: 1.1234 }, { target: 1000001 },
    { target: NaN }, { target: Infinity }, { target: {} }
  ]) invalid(() => Board.save(state, league, report({ ...s, ...extra }, false)));
  for (const extra of [{ meetingId: 'meeting2' }, { meetingId: '__proto__' }, { confirm: 1 }, { recordedAt: 'invalid' }, { raw: [] }]) {
    invalid(() => Board.save(state, league, { ...report(s), ...extra }));
  }
  const partial = Board.save(state, league, report({ recruitId: s.recruitId }, false));
  assert.equal(partial.meeting1.confirmed, null);
  assert.equal(partial.meeting1.draft.selection.recruitId, s.recruitId);
  assert.equal(partial.meeting1.draft.selection.slotId, null);
  const saved = Board.save(state, league, report({ ...s, target: 0 }));
  assert.equal(saved.meeting1.confirmed.selection.target, 0);
  for (const mutate of [
    report => { report.version++; },
    report => { report.confirmed.snapshot.pop(); },
    report => { report.confirmed.snapshot[4][0]++; },
    report => { report.confirmed.selection.rateId = 'not-in-archive'; },
    report => { report.confirmed.evidence = {}; },
  ]) {
    const corrupted = copy(saved);
    mutate(corrupted.meeting1);
    invalid(() => Board.validate(corrupted));
  }
  for (const mutate of [s => { s.week2.confirmed = false; }, s => { s.season.decision.confirmed = false; },
    s => { delete s.season; }]) {
    const locked = copy(state);
    mutate(locked);
    assert.equal(Board.project(locked, league).meeting1.evidence, null);
    invalid(() => Board.save(locked, league, report(s, false)));
  }
});

test('confirmation stays frozen after edits, new drafts and later results; only reconfirmation replaces it', () => {
  const { state, league, org, evidence } = fixture('womens-basketball');
  const s = selection(evidence, 'history', 'target');
  let edited = League.apply(state, org, report(s));
  const original = Board.project(edited, league).meeting1.confirmed;
  const revision = { ...s, recruiting: 'cost' };
  edited = League.apply(edited, org, report(revision, false));
  assert.equal(League.completion(edited).week4, true);
  const choices = edited.week2.decisions.map(({ slotId, starterId, alternativeId, rateId }) =>
    ({ slotId, starterId, alternativeId, rateId }));
  [choices[0].starterId, choices[0].alternativeId] = [choices[0].alternativeId, choices[0].starterId];
  edited = League.apply(edited, org, { type: 'lineup', decisions: choices, confirm: true, recordedAt: at });
  const { starterId, reserveId, statisticId } = state.season.decision;
  edited = League.apply(edited, org, { type: 'playingTime', decision: { starterId, reserveId, statisticId,
    adjustment: 'less' }, confirm: true, recordedAt: at });
  const renamed = { ...org, nickname: 'Another Team' };
  const newer = League.project(edited, renamed);
  const before = copy(edited);
  const result = Board.project(edited, newer).meeting1;
  assert.deepEqual(result.confirmed.evidence, original.evidence);
  assert.deepEqual(result.confirmed.selection, s);
  assert.deepEqual(result.confirmed.staleSections, ['lineup', 'decision']);
  assert.deepEqual(result.draft.staleSections, ['lineup', 'decision']);
  assert.equal(result.draft.selection.recruiting, 'cost');
  assert.equal(result.draft.selection.slotId, null);
  assert.equal(result.draft.selection.statisticId, null);
  assert.deepEqual(edited, before);
  assert.deepEqual(state.season.games, edited.season.games);
  const future = copy(edited);
  future.season.games.push([8, 0, 1, 200, 30]);
  const laterRoster = copy(newer);
  laterRoster.roster.forEach(player => { player.name = 'Later roster'; player.stats.points += 120; });
  laterRoster.roster = laterRoster.roster.filter(player => player.id !== choices[0].starterId);
  assert.deepEqual(Board.project(future, laterRoster).meeting1.confirmed.evidence, original.evidence);
  const updated = League.apply(edited, renamed, report(revision));
  const final = Board.project(updated, newer).meeting1;
  assert.equal(final.draft, null);
  assert.equal(final.confirmed.evidence.team.name, 'Terre Haute Another Team');
  assert.equal(final.confirmed.evidence.decision.adjustment, 'less');
  assert.equal(final.confirmed.evidence.lineups[0].starter.id, choices[0].starterId);
});

test('one observed performance, a zero, missing attempts and no appearance remain distinct', () => {
  const { state, league } = fixture('mens-basketball');
  const decision = state.season.decision;
  const altered = decision.snapshot.reserve.logs;
  // Synthetic rare usage case, isolated from the persisted engine and its
  // validation. Only one reserve game has shooting attempts.
  altered.forEach((log, i) => {
    log.participated = i !== 2;
    log.statistics.fgm = 0;
    log.statistics.fga = i === 3 ? 4 : 0;
  });
  const { evidence } = Board.project(state, league).meeting1;
  const stat = evidence.decision.statistics.find(s => s.id === 'rate:fgm:fga');
  assert.deepEqual(stat.reserve.values, [null, null, null, 0, null]);
  assert.deepEqual(stat.reserve.opportunities, [0, 0, null, 4, 0]);
  assert.deepEqual(stat.reserve.participated, [true, true, false, true, true]);
  assert.equal(stat.reserve.rate.display, '0.0%');
  assert.equal(stat.reserve.average, 0);
  assert.equal(stat.reserve.n, 1);
  assert.equal(stat.reserve.sampleSD, null);
  const s = { ...selection(evidence, 'scouting', 'spread'), statisticId: stat.id };
  const boardReports = Board.save(state, league, report(s));
  assert.deepEqual(Board.project({ ...state, boardReports }, league).meeting1.confirmed.evidence.decision.statistics, [stat]);
  altered[3].statistics.fga = 0;
  assert.ok(!Board.project(state, league).meeting1.evidence.decision.statistics.some(item => item.id === stat.id));
  invalid(() => Board.save(state, league, report(s)));
  assert.deepEqual(Board.project({ ...state, boardReports }, league).meeting1.confirmed.evidence.decision.statistics, [stat]);
});

test('only role-applicable volleyball statistics are selectable even for legacy broad catalog rates', () => {
  const { state, league, evidence } = fixture('womens-volleyball');
  assert.equal(evidence.decision.starter.position, 'S');
  for (const stat of evidence.decision.statistics) assert.doesNotMatch(stat.id, /kills|attackErrors|blocks|hitting/);
  const players = league.roster.filter(player => player.position === 'L');
  const decisions = state.week2.decisions.slice(1).map(({ slotId, starterId, alternativeId, rateId }) =>
    ({ slotId, starterId, alternativeId, rateId }));
  decisions.unshift({ slotId: 'L', starterId: players[0].id, alternativeId: players[1].id, rateId: 'blocks:gp' });
  invalid(() => Week2.save(league, null, { decisions, confirm: true, recordedAt: at }));
  const old = Week2.catalog(league.sportKey, true).find(r => r.id === 'blocks:gp');
  const frozen = player => ({ id:player.id, name:player.name, position:player.position, ...Week2.calculate(player, old) });
  const archived = { ...decisions[0], rateLabel:old.label, starter:frozen(players[0]), alternative:frozen(players[1]), recordedAt:at };
  const lineup = Week2.save(league, { decisions:[archived] }, { decisions, confirm: true, recordedAt: at });
  assert.deepEqual(Week2.validateSaved(league, lineup), lineup);
  const view = Board.project({ ...state, week2: lineup }, { ...league, lineup }).meeting1.evidence;
  assert.ok(view.lineups[0].rates.some(rate => rate.id === 'digs:sets'));
  assert.ok(!view.lineups[0].rates.some(rate => /kills|attackErrors|blocks|hitting/.test(rate.id)));
});

test('signed efficiency, lower-preferred errors and percentage thresholds retain their distinct scales', () => {
  const { state, league } = fixture('mens-volleyball');
  const pair = Season.project(state.season, league, true).pairs.find(item => item.position === 'OH');
  // Set up this synthetic observation as the original assignment snapshot.
  state.season = Season.applyDecision({ ...state.season, decision: null }, league, { starterId: pair.starterId, reserveId: pair.reserveId,
    statisticId: 'digs', adjustment: 'same', confirm: true, recordedAt: at });
  const logs = state.season.decision.snapshot.reserve.logs;
  for (const log of logs) {
    if (log.participated) Object.assign(log.statistics, { kills: 1, attackErrors: 2, attacks: 4 });
  }
  const evidence = Board.project(state, league).meeting1.evidence;
  const get = id => evidence.decision.statistics.find(stat => stat.id === 'rate:' + id);
  const efficiency = get('hitting:attacks'), percentage = get('kills:attacks'), errors = get('attackErrors:sets');
  assert.equal(efficiency.reserve.rate.value, -0.25);
  assert.equal(percentage.reserve.rate.value, 25);
  assert.equal(percentage.format, 'percent1');
  assert.equal(errors.lowerIsBetter, true);
  assert.equal(efficiency.lowerIsBetter, false);
  assert.equal(Season.summary(efficiency.reserve.values, -0.25, false).achieved, efficiency.reserve.n);
  assert.equal(Season.summary(errors.reserve.values, 0, true).achieved, 0);
  const s = { ...selection(evidence, 'history', 'target'), statisticId: efficiency.id, target: -0.25 };
  const boardReports = Board.save(state, league, report(s));
  const archived = Board.project({ ...state, boardReports }, league).meeting1.confirmed;
  assert.equal(archived.selection.target, -0.25);
  assert.deepEqual(archived.evidence.decision.statistics, [efficiency]);
});

test('maximal Week 1 history, rate decisions, 16 receipts, confirmed archive and another draft fit the save guard', () => {
  const sizes = {};
  for (const sport of sports) {
    const { state, org, league } = fixture(sport, { seed: 'season-max-history-' + sport, fullHistory: true,
      branding: { homeCity: 'M'.repeat(48), nickname: 'W'.repeat(32) } });
    assert.equal(state.recruitingEvents.filter(event => event.type === 'interview').length, 45);
    const { starterId, reserveId } = state.season.decision;
    const pair = Season.project(state.season, league, true).pairs.find(p => p.starterId === starterId && p.reserveId === reserveId);
    const statisticId = pair.statisticIds.includes('rate:passCompletions:passAttempts') ?
      'rate:passCompletions:passAttempts' : pair.statisticIds.filter(id => id.startsWith('rate:')).at(-1);
    state.season = Season.applyDecision(state.season, league, { starterId, reserveId, statisticId, adjustment: 'more',
      confirm: true, recordedAt: at });
    const evidence = Board.project(state, league).meeting1.evidence;
    for (const stat of evidence.decision.statistics.filter(item => item.kind === 'total')) {
      const expected = /basketball|soccer/.test(sport) ? 'Minutes' : /volleyball/.test(sport) ? 'Sets played' :
        sport === 'football' ? 'Snaps' : 'Pitching outs';
      assert.equal(stat.opportunityLabel, expected, sport + ' totals use their own units after an earlier rate decision');
    }
    const s = selection(evidence, 'comparison', 'target');
    if (!evidence.decision.statistics.some(stat => stat.id === s.statisticId)) s.statisticId = evidence.decision.statistics.at(-1).id;
    s.rateId = evidence.lineups[0].rates.at(-1).id;
    if (sport === 'football') s.rateId = 'passCompletions:passAttempts';
    s.target = 999999.999;
    state.boardReports = Board.save(state, league, report(s));
    state.boardReports = Board.save(state, league, report(s, false));
    assert.ok(JSON.stringify(state.boardReports).length < 3000, sport + ' selected archive plus draft');
    const sheet = { saveSchemaVersion: 3, sport, stage: 'team-home', version: 250, updatedAt: at, teamDraft: org,
      organization: { ...org, organizationId: '00000000-0000-4000-8000-000000000001', creationStatus: 'created', createdAt: at },
      league: state, receipts: Array.from({ length: 16 }, (_, i) => ({ requestId: '00000000-0000-4000-8000-' +
        String(i).padStart(12, '0'), fingerprint: 'f'.repeat(64), version: 235 + i })) };
    sizes[sport] = JSON.stringify(sheet).length;
    assert.ok(sizes[sport] < 49000, sport + ' full Sheet cell ' + sizes[sport]);
  }
  console.log('Week 4 full-history state characters', sizes);
});

test('identical selections in two independent leagues publish only their own facts', () => {
  const a = fixture('womens-soccer', { seed: 'fictional-board-isolation-0001', branding: { homeCity: 'Lakeview' } });
  const b = fixture('womens-soccer', { seed: 'fictional-board-isolation-0002', branding: { homeCity: 'Elm Grove' } });
  const s = selection(a.evidence, 'scouting', 'games');
  // Role IDs and evidence type are common to both. Resolve the statistic
  // against each pair because different positions can have different logs.
  const confirm = ({ state, league, evidence }) => {
    const selection = { ...s, statisticId: evidence.decision.originalStatisticId };
    const boardReports = Board.save(state, league, report(selection));
    return Board.project({ ...state, boardReports }, league).meeting1.confirmed.evidence;
  };
  const first = confirm(a), second = confirm(b);
  assert.equal(first.team.name, 'Lakeview Mustangs');
  assert.equal(second.team.name, 'Elm Grove Mustangs');
  assert.equal(first.recruits[0].name, a.evidence.recruits[0].name);
  assert.equal(second.recruits[0].name, b.evidence.recruits[0].name);
  assert.notDeepEqual(first.lineups, second.lineups);
  assert.notDeepEqual(first.decision, second.decision);
  assert.deepEqual(first, confirm(a));
});
