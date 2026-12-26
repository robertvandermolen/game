/* Nonplayable fictional domain and rendering fixtures. No server or live accounts. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { validateSeason, createSession, ApiError, DEFAULT_FEATURES } from '../site/assets/api.js';
import { featuresForProgress, routeAllowed } from '../site/assets/management.js';
import { targetFrequency, dotPlot, bindSeasonEvents, openingResults, renderOpeningFive, bindOpeningReveal, seasonStatHeading, normalizeSeasonView, renderSeasonHome, renderSeasonAnalysis, renderSeasonResults, renderPlayerSeason } from '../site/assets/season.js';
import { click, controllerHarness } from "./fixtures/controller.mjs";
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
  assert.match(home, /CURRENT SEASON/); assert.match(home, /Sports Central/i); assert.doesNotMatch(home, /LEAGUE STANDINGS|League position|Coaches Poll/);
  const later = renderSeasonHome({ ...league, season: { ...season, completedGames: 7 }, poll: {} });
  assert.match(later, /LEAGUE STANDINGS/);
  assert.match(later, /League position/);
  const games = season.games.filter(g => [g.homeId, g.awayId].includes('student'));
  const rows = openingResults(league), snapshot = structuredClone(season);
  const reveal = renderOpeningFive(league, {}, { reveal: true });
  const summary = renderOpeningFive(league);
  assert.deepEqual(rows.map(r => r.id), games.map(g => g.id));
  assert.equal(rows.length, 5);
  let wins = 0, losses = 0, draws = 0;
  for (const [i, g] of games.entries()) {
    const home = g.homeId === 'student', our = home ? g.homeScore : g.awayScore, their = home ? g.awayScore : g.homeScore;
    const opponent = season.teams.find(t => t.id === (home ? g.awayId : g.homeId));
    if (our === their) draws++;
    else if (our > their) wins++;
    else losses++;
    const record = wins + "–" + losses + (sport.includes("soccer") ? "–" + draws : "");
    assert.equal(rows[i].record, record);
    assert.ok(reveal.includes('data-record="' + record + '"'));
    assert.equal(rows[i].outcome, our === their ? 'Draw' : our > their ? 'Win' : 'Loss');
    for (const markup of [reveal, summary]) {
      assert.ok(markup.includes(our + "–" + their + (sport.includes("volleyball") ? " sets" : "")));
      assert.ok(markup.includes('data-logo-id="' + opponent.logoId + '"'));
      assert.ok(markup.includes(opponent.name));
      assert.ok(markup.includes('Game ' + (i + 1) + ' · ' + (home ? 'Home' : 'Away')));
    }
  }
  assert.deepEqual([...summary.matchAll(/data-season-game="([^"]+)"/g)].map(m => m[1]), rows.map(r => r.id));
  assert.match(reveal, /data-skip-opening/);
  assert.doesNotMatch(reveal, /data-season-game|Adjust Playing Time|data-broadcast-slide/);
  assert.doesNotMatch(summary, /data-skip-opening|undefined|\bNaN\b|League position|Coaches Poll|standings|data-save-playing-time/i);
  assert.match(summary, /Adjust Playing Time/);
  assert.match(summary, /data-broadcast-slide/);
  assert.match(summary, /data-sports-ticker/);
  assert.match(summary, /data-opening-sort="gp"/);
  assert.match(summary, /data-stat-help/);
  assert.equal((summary.match(/data-player-tab="overview"/g) || []).length, league.roster.length);
  assert.match(summary, /Compare players and view graphs/);
  assert.ok(season.media.stories.every(s => !['standings', 'race'].includes(s.category)));
  const laterPoll = { completedGames: 10, throughRound: 13, games: [{ id:"later" }], media: { stories: [{headline:"Later poll"}] } };
  assert.equal(renderOpeningFive({ ...league, poll: laterPoll }), summary);
  assert.deepEqual(season, snapshot);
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
    for (const page of ['season-analysis', 'playing-time', 'results', 'opening-five']) assert.equal(routeAllowed({ page }, features), false);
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

test("the reveal runs once, in order, for 3.5 seconds or stops immediately on skip, reduced motion or disposal", () => {
  function start(reduced = false) {
    let time = 0, finished = 0, queued;
    const rows = ["0–0–1","1–0–1","2–0–1","2–1–1","2–2–1"].map(record => ({ hidden: true, dataset: { record } }));
    const label = {};
    const control = { addEventListener(type, fn) { this[type] = fn; }, removeEventListener(type) { delete this[type]; } };
    const motion = { ...control, matches: reduced };
    const root = {
      ownerDocument: { defaultView: {
        matchMedia: () => motion, setTimeout(fn, ms) { queued = {fn, ms}; return 1; }, clearTimeout() { queued = null; }
      } },
      querySelector: key => key === "[data-skip-opening]" ? control : label,
      querySelectorAll: () => rows
    };
    const dispose = bindOpeningReveal(root, () => finished++);
    return { rows, label, control, motion, dispose, tick() { time += queued.ms; queued.fn(); },
      get finished() { return finished; }, get time() { return time; }, get queued() { return queued; } };
  }
  const run = start();
  for (const [i, row] of run.rows.entries()) {
    assert.equal(run.rows.filter(r => !r.hidden).length, i + 1);
    assert.equal(run.label.textContent, row.dataset.record);
    assert.equal(run.finished, 0);
    run.tick();
  }
  assert.equal(run.time, 3500);
  assert.equal(run.finished, 1);
  const skip = start(), stop = start(), reduced = start(true), change = start();
  skip.tick(); skip.control.click();
  stop.tick(); stop.dispose();
  change.motion.matches = true; change.motion.change();
  for (const example of [run, skip, stop, reduced, change]) {
    assert.equal(example.finished, example === stop ? 0 : 1);
    assert.ok(!example.queued && !example.control.click && !example.motion.change);
  }
  assert.equal(reduced.time, 0);
});

test("the opening route stays read-only across box scores, sorting, position changes, profile visits and reload", async () => {
  const { league, org } = fixture("football"), writes = [];
  const record = { gameId: "league-001", version: 21, organization: org, league,
    features: { currentSeason: true, performanceAnalysis: true, gameLog: true, playingTime: true },
    progression: { unlockedWeeks: {week3:true}, completedWeeks: {week1:true,week2:true,week3:true}, availableWeeks: {week3:true} } };
  const env = controllerHarness(record, 375, { hash:"#/opening-five", methods: {
    ensureSeason: () => writes.push("season"), savePlayingTime: () => writes.push("save")
  } });
  const find = key => env.root.querySelector(key);
  const first = () => find('[data-player-tab="overview"]').dataset.seasonPlayer;
  try {
    assert.ok(find(".opening-five"));
    assert.ok(!find("[data-skip-opening]"));
    assert.ok(find('[data-week-complete="3"]'));
    click(env, find("[data-season-game]"));
    assert.equal(env.location.hash, "#/results");
    const back = find(".season-box-score").querySelector('[data-route="opening-five"]');
    assert.ok(back);
    click(env, back);
    assert.ok(!find("[data-skip-opening]"));
    click(env, find('[data-opening-sort="name"]'));
    const players = [...league.season.players].sort((a, b) => a.name.localeCompare(b.name));
    assert.equal(first(), players[0].id);
    click(env, find('[data-opening-sort="name"]'));
    assert.equal(first(), players.at(-1).id);
    const position = find("[data-opening-position]");
    position.value = "QB"; position.trigger("change");
    assert.ok(!find('[data-opening-sort="tackles"]'));
    assert.ok(find('[data-opening-sort="snaps"]'));
    assert.ok(find('[data-opening-sort="passYards"]'));
    click(env, find('[data-opening-sort="passYards"]'));
    const quarterbacks = players.filter(p => p.position === "QB");
    assert.equal(env.root.querySelectorAll('[data-player-tab="overview"]').length, quarterbacks.length);
    assert.equal(quarterbacks.find(q => q.id === first()).analyses.passYards.total,
      Math.max(...quarterbacks.map(q => q.analyses.passYards.total)));
    click(env, find('[data-player-tab="overview"]'));
    assert.match(env.location.hash, /roster\/player\/.*tab=overview/);
    env.navigate("#/opening-five");
    click(env, find('.player-log-link'));
    assert.match(env.location.hash, /roster\/player\/.*tab=game-log/);
    env.navigate("#/opening-five");
    await env.controller.testing.reload();
    assert.ok(!find('[data-skip-opening]'));
    click(env, find('.opening-task').querySelector('[data-route="playing-time"]'));
    assert.ok(find('[data-save-playing-time="confirm"]'));
    assert.deepEqual(writes, []);
    assert.deepEqual(env.session.record.league, league);
  } finally { env.controller.dispose(); }
});
