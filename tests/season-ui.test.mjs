/* Nonplayable fictional domain and rendering fixtures. No server or live accounts. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { validateSeason, createSession, ApiError, DEFAULT_FEATURES } from '../site/assets/api.js';
import { featuresForProgress, routeAllowed } from '../site/assets/management.js';
import { targetFrequency, dotPlot, bindSeasonEvents, seasonStatHeading, normalizeSeasonView, renderSeasonHome, renderSeasonAnalysis, renderSeasonResults, renderPlayerSeason } from '../site/assets/season.js';
const require = createRequire(import.meta.url);
const League = require('../backend/apps_script/League.gs');
const Week2 = require('../backend/apps_script/Week2.gs');
const Season = require('../backend/apps_script/Season.gs');
const sports = ['mens-basketball', 'womens-basketball', 'mens-soccer', 'womens-soccer', 'mens-volleyball', 'womens-volleyball', 'football', 'baseball', 'softball'];
function fixture(sport) {
  const org = { sport, homeCity: 'Fictional Bay', nickname: 'Foxes', logoId: 'foxes', primaryColor: '#183D82', secondaryColor: '#78C5FC' };
  let state = League.create({ sport, organization: org, seed: 'season-ui-fictional-0001-' + sport, leagueId: 'fictional-league' });
  while (!League.completion(state).week1) {
    const candidate = League.project(state, org).candidates.find(player => player.recruitable);
    assert.ok(candidate);
    state = League.apply(state, org, { type: 'sign', playerId: candidate.id, recordedAt: '2026-12-23T18:00:00Z' });
  }
  let league = League.project(state, org);
  const decisions = [], used = new Set();
  for (const slot of Week2.lineupConfig(sport).slots) {
    const available = league.roster.filter(player => slot.positions.includes(player.position));
    const starter = available.find(player => !used.has(player.id));
    const alternative = available.find(player => player.id !== starter?.id);
    const rate = Week2.catalog(sport).find(rate => starter && alternative && Week2.calculate(starter, rate)?.value != null && Week2.calculate(alternative, rate)?.value != null);
    if (!starter || !alternative || !rate) continue;
    decisions.push({ slotId: slot.id, starterId: starter.id, alternativeId: alternative.id, rateId: rate.id }); used.add(starter.id);
    if (decisions.length === 3) break;
  }
  state = League.apply(state, org, { type: 'lineup', decisions, confirm: true, recordedAt: '2026-12-23T18:00:00Z' });
  league = League.project(state, org);
  const saved = Season.start(league, 'fictional-private-season-seed-' + sport);
  league.season = validateSeason({ ...Season.project(saved, league), seed: 'must-not-copy', hiddenAttributes: { answer: 1 } });
  return { league, saved, org };
}

test('historical target frequencies preserve zeros, omit unavailable observations and support lower values', () => {
  const a = [9, 11, 10, 9, 11], b = [4, 12, 14, 8, 12];
  for (const [target, first, second] of [[9, 5, 3], [12, 0, 3]]) {
    assert.deepEqual(targetFrequency(a, target), { successes: first, observations: 5 });
    assert.deepEqual(targetFrequency(b, target), { successes: second, observations: 5 });
  }
  assert.deepEqual(targetFrequency([0, null, 2, undefined, 0], 0, true), { successes: 2, observations: 3 });
  assert.deepEqual(targetFrequency([-.2, 0, .4, null], -.1, true), { successes: 1, observations: 3 });
});

test('shared-scale dot plot stacks repeated values and includes negative rates', () => {
  const players = [{ name: 'Player A', analyses: { sample: { values: [-.2, 0, 0, 0, .4] } } }, { name: 'Player B', analyses: { sample: { values: [0, .1, .2, null, .4] } } }];
  const svg = dotPlot(players, { id: 'sample', label: 'Hitting efficiency' }, -.1);
  assert.equal((svg.match(/<circle /g) || []).length, 9);
  const points = [...svg.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)"/g)].map(match => [Number(match[1]), Number(match[2])]);
  assert.equal(points[1][0], points[2][0]); assert.equal(points[2][0], points[3][0]);
  assert.notEqual(points[1][1], points[2][1]);
  assert.ok(points[0][0] >= 190 && points[0][0] < points[1][0]);
  assert.match(svg, /Target -0.1/);
});

for (const sport of sports) test(sport + ': public season contracts render home, comparison, box scores, logs and saved decision', () => {
  const { league, saved } = fixture(sport), season = league.season, pair = season.pairs[0];
  assert.ok(pair, 'every valid roster offers a starter/reserve comparison');
  assert.equal(season.seed, undefined); assert.equal(season.hiddenAttributes, undefined);
  const home = renderSeasonHome(league, '<section data-assignment-week="3">Who deserves more playing time?</section>');
  assert.match(home, /CURRENT SEASON/); assert.match(home, /Sports Central/i); assert.match(home, /LEAGUE STANDINGS/);
  assert.match(home, /Previous seasons and recruiting statistics/);
  assert.doesNotMatch(home, /Season Day Season Day|undefined|NaN/);
  const view = { starterId: pair.starterId, reserveId: pair.reserveId, statisticId: pair.statisticIds[0], adjustment: 'same', target: 9 };
  const comparison = renderSeasonAnalysis(league, view, { assignment: true });
  assert.match(comparison, /WHO DESERVES MORE PLAYING TIME/); assert.match(comparison, /Average/); assert.match(comparison, /Sample SD/);
  assert.match(comparison, /n − 1/); assert.match(comparison, /not guaranteed future probabilities/);
  assert.doesNotMatch(comparison, /\bMean\b|>undefined<|NaN/);
  assert.match(comparison, /data-save-playing-time="confirm"/);
  const readonly = renderSeasonAnalysis(league, { ...view }, { assignment: true, readOnly: true });
  assert.doesNotMatch(readonly, /data-save-playing-time=/);
  assert.match(readonly, /Read-only student preview/);
  const game = season.games.find(game => [game.homeId, game.awayId].includes('student'));
  const results = renderSeasonResults(league, game.id);
  assert.match(results, /GAME RESULT/); assert.match(results, /Team total/);
  assert.match(results, /DNP = did not participate/); assert.doesNotMatch(results, /undefined|NaN/);
  if (sport.includes('volleyball')) assert.match(results, /SET SCORES/);
  assert.match(renderPlayerSeason(league, pair.starterId), /CURRENT-SEASON PERFORMANCES/);
  const decision = Season.applyDecision(saved, league, { starterId: pair.starterId, reserveId: pair.reserveId, statisticId: pair.statisticIds[0], adjustment: 'more', confirm: true, recordedAt: '2026-12-23T18:00:00Z' });
  const confirmed = validateSeason(Season.project(decision, league));
  assert.equal(confirmed.decision.confirmed, true);
  assert.equal(confirmed.decision.usageAdjustment.effectiveAfterGame, 5);
  assert.ok(confirmed.decision.snapshot.starter.logs.length === 5);
  const editable = renderSeasonAnalysis({ ...league, season: confirmed }, { ...confirmed.decision }, { assignment: true });
  assert.match(editable, /WEEK 3 COMPLETE.*stays editable/s);
  assert.match(editable, /data-save-playing-time="draft"/);
  assert.ok(editable.indexOf("WEEK 3 COMPLETE") < editable.indexOf("season-comparison-controls"));
  const catchUp = renderSeasonAnalysis(league, { ...view }, { assignment: true, week5Open: true });
  assert.doesNotMatch(catchUp, /decision is final/);
  assert.doesNotMatch(catchUp, /WEEK 3 COMPLETE/);
  assert.match(catchUp, /data-save-playing-time="confirm"/);
  const draft = Season.applyDecision(decision, league, { starterId: pair.starterId, reserveId: pair.reserveId, statisticId: pair.statisticIds[0], adjustment: 'less', confirm: false, recordedAt: '2026-12-25T18:00:00Z' });
  const revised = validateSeason(Season.project(draft, league));
  assert.equal(revised.decision.confirmed, false);
  assert.equal(revised.activeDecision.adjustment, 'more');
  assert.equal(revised.originalDecision.adjustment, 'more');
  for (const checkpoint of ["opening", "nightOff", "forecast", "coach"]) {
    const markup = renderSeasonAnalysis({ ...league, poll: { checkpoint }, season: revised },
      { ...revised.decision }, { assignment: true, completedWeeks: { week3: true } });
    assert.match(markup, /WEEK 3 COMPLETE.*Draft saved.*Confirmed plan/s);
    assert.match(markup, /data-save-playing-time="confirm"/);
    assert.match(markup, /<fieldset>.*value="less" data-season-adjustment checked/s);
    assert.doesNotMatch(markup, /reopens Week 3|final for Week 5|<select data-season-field="[^"]+"[^>]* disabled/);
    assert.match(markup, /data-season-target/);
  }
  const rateId = pair.statisticIds.find(id => id.startsWith('rate:'));
  if (rateId) {
    const rates = renderSeasonAnalysis(league, { ...view, statisticId: rateId });
    assert.match(rates, /Total production:/); assert.doesNotMatch(rates, /<dt>Total<\/dt>/);
  }
});

test('all Week 3 tools fail closed until prior completion; independently relocked Week 2 preserves access from completion facts', () => {
  const flags = { currentSeason: true, performanceAnalysis: true, playingTime: true, gameLog: true };
  for (const league of [{ complete: false }, { complete: true }, { complete: true, lineup: { confirmed: false } }]) {
    const features = featuresForProgress(league, flags);
    for (const key of Object.keys(flags)) assert.equal(features[key], false);
    for (const page of ['season-analysis', 'playing-time', 'results']) assert.equal(routeAllowed({ page }, features), false);
  }
  const withFacts = featuresForProgress({ complete: true }, flags, { completedWeeks: { week1: true, week2: true } });
  assert.equal(withFacts.currentSeason, true);
  assert.equal(withFacts.playingTime, true);
  assert.equal(routeAllowed({ page: 'playing-time' }, flags, { complete: true }, { completedWeeks: { week1: true, week2: true } }), true);
});


test('season advancement and coaching saves retain exact requests after response loss and skip completed simulation', async () => {
  const { league, org } = fixture('mens-basketball');
  const createdAt = '2026-12-23T18:00:00Z';
  const publicLeague = Week2.gateLeague(league, true);
  publicLeague.opponents = league.opponents.map(opponent => ({ id: opponent.id, team: opponent, lastSeasonRecord: opponent.lastSeasonRecord, rosterCount: opponent.roster.length }));
  const base = { gameId: 'league-001', version: 17, sport: 'mens-basketball', updatedAt: createdAt, saveSchemaVersion: 3, stage: 'team-home',
    organization: { ...org, organizationId: 'fictional-organization', creationStatus: 'created', createdAt }, teamDraft: org,
    league: { ...publicLeague, season: null }, features: { ...DEFAULT_FEATURES, currentSeason: true, performanceAnalysis: true, playingTime: true },
    progression: { unlockedWeeks: {}, availableWeeks: {}, completedWeeks: {}, currentWeek: 'week3', behind: false } };
  for (let i = 1; i <= 16; i++) for (const field of ['unlockedWeeks', 'availableWeeks', 'completedWeeks']) base.progression[field]['week' + i] = field === 'completedWeeks' ? i < 3 : i <= 3;
  let loaded = structuredClone(base), loseResponse = true;
  const requests = [];
  const session = createSession({ makeRequest: (action, fields) => ({ action, requestId: String(requests.length + 1), ...fields }),
    send: async request => {
      requests.push(request);
      if (request.action === 'student.league.seasonAdvance') {
        assert.equal(request.confirmed, true);
        loaded = { ...base, version: 18, league: publicLeague };
        if (loseResponse) { loseResponse = false; throw new ApiError('TRANSPORT', 'Fictional lost response', { uncertain: true }); }
      }
      if (request.action === 'student.league.playingTime') {
        assert.deepEqual(Object.keys(request.decision).sort(), ['adjustment', 'reserveId', 'starterId', 'statisticId']);
        loaded = { ...loaded, version: 19 };
      }
      return { record: loaded };
    } });
  await session.login('fictional-memory-only-code');
  await assert.rejects(session.ensureSeason(), { code: 'TRANSPORT' });
  assert.equal(session.hasPendingSave, true);
  await session.retry();
  assert.equal(requests[1], requests[2], 'Retry retains the exact original advance request');
  assert.equal(session.record.version, 18);
  const before = requests.length;
  await session.ensureSeason();
  assert.equal(requests.length, before, 'A stored season never requests another simulation');
  const pair = league.season.pairs[0];
  await session.savePlayingTime({ starterId: pair.starterId, reserveId: pair.reserveId, statisticId: pair.statisticIds[0], adjustment: 'same', untrusted: 'discarded' }, true);
  assert.equal(requests.at(-1).action, 'student.league.playingTime');
  assert.equal(requests.at(-1).expectedVersion, 18);
  assert.equal(requests.at(-1).confirmed, true);
  assert.equal(session.record.version, 19);
});


test('moving the target updates the shared plot and frequencies without replacing the active range control', () => {
  const statistic = { id: 'points', label: 'Points', lowerIsBetter: false, positions: ['PG'] };
  const season = { pairs: [{ starterId: 'a', reserveId: 'b', statisticIds: ['points'] }], statistics: [statistic], players: [
    { id: 'a', name: 'Player A', position: 'PG', analyses: { points: { n: 5, values: [9, 11, 10, 9, 11] } } },
    { id: 'b', name: 'Player B', position: 'PG', analyses: { points: { n: 5, values: [4, 12, 14, 8, 12] } } }
  ] };
  const slider = { value: '12', min: '0', max: '20', addEventListener(_event, callback) { this.move = callback; } }, exact = { value: '9', addEventListener() {} };
  const plot = {}, frequencies = {}, output = {};
  const elements = { '[data-season-target]': slider, '[data-season-target-number]': exact, '[data-season-plot]': plot, '.target-frequencies': frequencies, '#season-target-value': output };
  const root = { querySelector: selector => elements[selector], querySelectorAll: selector => selector === '[data-season-target], [data-season-target-number]' ? [slider, exact] : [] };
  const view = { starterId: 'a', reserveId: 'b', statisticId: 'points', target: 9 };
  let rerenders = 0;
  bindSeasonEvents(root, view, () => rerenders++, null, season);
  slider.move();
  assert.equal(view.target, 12); assert.equal(rerenders, 0);
  assert.equal(root.querySelector('[data-season-target]'), slider);
  assert.equal(output.textContent, '12'); assert.equal(exact.value, 12);
  assert.match(plot.innerHTML, /Target 12/);
  assert.match(frequencies.innerHTML, /0 of 5 games/); assert.match(frequencies.innerHTML, /3 of 5 games/);
});


test('general analysis permits any two comparable players; assignment retains backend starter-reserve eligibility', () => {
  const values = [1, 2, 3, 4, 5];
  const player = (id, starter, position = 'PG') => ({ id, name: id, starter, position, logs: [], analyses: { points: { n: 5, values, opportunities: values } } });
  const season = { players: [player('firstStarter', true), player('secondStarter', true), player('firstReserve', false), player('secondReserve', false), player('center', true, 'C')],
    statistics: [{ id: 'points', positions: ['PG', 'C'], label: 'Points', kind: 'total', lowerIsBetter: false }],
    pairs: [{ starterId: 'firstStarter', reserveId: 'firstReserve', statisticIds: ['points'] }] };
  for (const view of [{ starterId: 'firstStarter', reserveId: 'secondStarter', statisticId: 'points' }, { starterId: 'firstReserve', reserveId: 'secondReserve', statisticId: 'points' }]) {
    assert.ok(normalizeSeasonView(season, view).pair);
    assert.equal(normalizeSeasonView(season, view, true).pair, undefined);
    const markup = renderSeasonAnalysis({ season }, { ...view });
    assert.match(markup, /Player one/); assert.match(markup, /Player two/); assert.match(markup, /season-distribution/);
  }
  assert.equal(normalizeSeasonView(season, { starterId: 'firstStarter', reserveId: 'center', statisticId: 'points' }).pair, undefined);
});

test('box-score and team-production headings use shared current-season help controls', () => {
  const heading = seasonStatHeading('gp', 'soccer');
  assert.match(heading, /data-stat-help/); assert.match(heading, /data-stat-info/); assert.match(heading, /tabindex="0"/);
  assert.doesNotMatch(heading, /last season|last-season/i);
  assert.match(heading, /matches/);
});
