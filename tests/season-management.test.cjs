'use strict';
// Only pure generated leagues and saved projections. No accounts or service calls.
const test = require('node:test');
const assert = require('node:assert/strict');
const League = require('../backend/apps_script/League.gs');
const Season = require('../backend/apps_script/Season.gs');
const Poll = require('../backend/apps_script/Poll.gs');
const Day = require('../backend/apps_script/GameDay.gs');
const Rank = require('../site/assets/rankings.js');
const { fixture, sports, selection, at } = require('./fixtures/board.cjs');

function course(sport, generatorVersion) {
  const f = fixture(sport, { generatorVersion });
  let state = League.apply(f.state, f.org, { type: 'boardReport', meetingId: 'meeting1',
    selection: selection(f.evidence), recordedAt: at, confirm: true });
  const flags = { currentSeason: true, startingLineup: true, playingTime: true,
    coachesPoll: true, gameDay: true, coach: true };
  const original = structuredClone(state.season.decision);
  const inputs = (({ starterId, reserveId, statisticId }) => ({ starterId, reserveId, statisticId }))(original);
  const world = () => ({ ...f.league, lineup: state.week2, season: state.season });
  const view = () => Season.project(state.season, world(), true);
  const apply = action => { state = League.apply(state, f.org, { recordedAt: at, ...action }); };
  const edit = (adjustment, confirm = true) => {
    const prior = structuredClone(state);
    apply({ type: 'playingTime', decision: { ...inputs, adjustment }, confirm });
    assert.deepEqual(state.season.decision, original);
    assert.deepEqual(state.season.games, prior.season.games);
    assert.deepEqual(state.season.newsPacked, prior.season.newsPacked);
    for (const key of ['poll', 'boardReports', 'gameDay', 'coach']) assert.deepEqual(state[key], prior[key]);
    assert.deepEqual(League.completion(state), League.completion(prior));
    assert.equal(view().decision.adjustment, adjustment);
  };
  const gameDay = (stage, step, data = {}) => apply({ type: 'gameDay', change: { stage, step, ...data } });
  const coach = (stage, step, data = {}) => apply({ type: 'coach', change: { stage, step, ...data } });
  function preview(stage, projected = {}) {
    const next = Season.preview({ ...world(), ...projected }, state, flags);
    assert.equal(next.stage, stage);
    assert.equal(next.fixtures.length, stage === 'opening' ? 4 : 2);
    assert.equal(next.fixtures.filter(g => [g.homeId, g.awayId].includes('student')).length,
      stage === 'opening' ? 2 : stage === 'nightOff' ? 0 : 1);
    assert.ok(next.fixtures.every(g => g.status === 'scheduled' && !('homeScore' in g)));
    return next;
  }
  return { f, get state() { return state; }, world, original, edit, view, apply, gameDay, coach, preview };
}

for (const sport of sports) test(sport + ' · revised plans affect only unstarted games and never undo completed work', () => {
  const c = course(sport, 3);
  c.edit('less');
  c.edit('same', false);
  const opening = c.preview('opening');
  assert.equal(opening.playingTimeDraft, true);
  assert.equal(opening.plan.direction, 'less');
  assert.equal(opening.plan.applies, true);
  c.apply({ type: 'pollAdvance', checkpoint: 'opening' });
  const first = c.state.poll.segments[0];
  assert.deepEqual(first.starterIds, opening.starterIds);
  assert.equal(first.usageAdjustment.direction, 'less');
  assert.equal(c.view().activeDecision.adjustment, 'less');
  const order = c.state.poll.teamIds;
  c.apply({ type: 'ballot', order, evidenceId: 'student:record', confirm: true });
  c.edit('more');
  assert.equal(c.preview('nightOff').plan, null);
  c.gameDay('prepare', 'prepare');
  const day = () => Day.project(c.world(), c.state.poll, c.state.gameDay);
  const firstRound = c.preview('first', { gameDay: day() });
  const match = day().predictions[0];
  const upsetId = match.picks.poll === match.homeId ? match.awayId : match.homeId;
  const starterIds = firstRound.starterIds;
  assert.equal(firstRound.plan.direction, 'more');
  c.gameDay('first', 'simulate', { starterIds, upsetId });
  assert.equal(c.state.poll.segments[2].usageAdjustment.direction, 'more');
  assert.equal(c.state.poll.segments[2].usageAdjustment.effectiveAfterGame, 7);
  c.gameDay('lab', 'lock', { formula: { ...Rank.defaults(sport), name: 'My System' } });
  c.edit('less');
  const second = c.preview('second', { gameDay: day() });
  assert.equal(second.plan.direction, 'less');
  c.gameDay('second', 'simulate', { starterIds });
  assert.equal(c.state.poll.segments[3].usageAdjustment.direction, 'less');
  assert.equal(c.state.poll.segments[3].usageAdjustment.effectiveAfterGame, 8);
  assert.equal(League.completion(c.state).week6, true);
  assert.deepEqual(c.state.poll.editions.at(-1).ballot, c.state.poll.editions[0].ballot);
  c.edit('same');
  const read = () => League.projectCoach(c.state, c.f.league);
  const preview = c.preview('coach', { coach: read() });
  assert.equal(preview.plan.direction, 'same');
  require('./fixtures/coach.cjs').historicalStart({league:c.world(),state:c.state},starterIds);
  const started = read();
  c.edit('more');
  assert.equal(c.view().activeDecision.usageAdjustment.effectiveAfterGame, 10);
  assert.deepEqual(read(), started, 'A call already in progress must keep the original game plan');
  for (let index = 0; index < 8; index++) {
    const optionId = read().game.pending.options[0].id;
    c.coach('call', 'choose', { index, optionId });
  }
  c.coach('call', 'simulate', { index: 8, frequency: 0, returnClose: false });
  c.coach('finish', 'finish');
  c.coach('review', 'review', { defend: 0, reconsider: 1 });
  const final = read();
  assert.equal(c.state.poll.segments.at(-1).usageAdjustment.direction, 'same');
  assert.equal(c.state.poll.segments.at(-1).usageAdjustment.effectiveAfterGame, 9);
  for (const confirmed of [false, true]) {
    c.edit('less', confirmed);
    assert.deepEqual(read(), final);
    assert.equal(c.view().activeDecision.adjustment, confirmed ? 'less' : 'more');
    assert.equal(League.completion(c.state).week7, true);
  }
});

test('Games 6 and 7 use the re-confirmed lineup and pause a conflicting reserve plan', () => {
  const c = course('mens-basketball', 2);
  const published = Season.project(c.state.season, c.world()).media;
  c.edit('less');
  c.edit('same', false);
  assert.deepEqual(Season.project(c.state.season, c.world()).media, published);
  const decisions = c.state.week2.decisions.map(({ slotId, starterId, alternativeId, rateId }) =>
    ({ slotId, starterId, alternativeId, rateId }));
  const choice = decisions.find(d => d.starterId === c.original.starterId);
  choice.alternativeId = choice.starterId;
  choice.starterId = c.original.reserveId;
  c.apply({ type: 'lineup', decisions, confirm: true });
  const preview = c.preview('opening');
  assert.ok(!preview.plan.applies);
  assert.ok(preview.starterIds.includes(choice.starterId));
  c.apply({ type: 'pollAdvance', checkpoint: 'opening' });
  const recorded = Poll.project(c.world(), c.state.poll);
  assert.equal(recorded.impact.applies, false);
  assert.deepEqual(recorded.games.map(g => g.id), preview.fixtures.map(g => g.id));
  for (const box of recorded.games.flatMap(g => g.boxScores).filter(b => b.teamId === 'student')) {
    assert.deepEqual(box.players.filter(p => p.starter).map(p => p.playerId).sort(), [...preview.starterIds].sort());
  }
  const saved = structuredClone(c.state.poll);
  [choice.starterId, choice.alternativeId] = [choice.alternativeId, choice.starterId];
  c.apply({ type: 'lineup', decisions, confirm: true });
  assert.deepEqual(c.state.poll, saved);
  assert.deepEqual(Poll.project(c.world(), c.state.poll), recorded);
  const damaged = structuredClone(c.state);
  damaged.poll.segments[0].usageAdjustment.reserveMultiplier = 4;
  assert.throws(() => League.validate(damaged, c.f.org), e => e.code === 'VALIDATION');
});

test('legacy Week 5 and in-progress Week 7 use the old saved inputs after a management revision', () => {
  const { coachFixture } = require('./fixtures/coach.cjs');
  const f = coachFixture('mens-basketball', { generatorVersion: 2 });
  const { org, league } = f;
  const starters = f.state.gameDay.starterIds;
  const pregame = require('./fixtures/coach.cjs').legacyStart(f, starters);
  const legacy = structuredClone(pregame);
  const first = legacy.poll.segments[0];
  first.engineVersion = 1;
  delete first.starterIds;
  legacy.coach.version = 1;
  delete legacy.coach.plan;
  const before = League.projectCoach(legacy, league);
  const { starterId, reserveId, statisticId } = legacy.season.decision;
  const revise = { type: 'playingTime', confirm: true, recordedAt: at,
    decision: { starterId, reserveId, statisticId, adjustment: 'less' } };
  const revised = League.apply(legacy, org, revise);
  assert.deepEqual(League.projectCoach(revised, league), before);
  assert.deepEqual(revised.poll, legacy.poll);
  assert.deepEqual(revised.coach, legacy.coach);
  const invalid = structuredClone(pregame);
  delete invalid.coach.plan;
  assert.throws(() => League.validate(invalid, org), e => e.code === 'VALIDATION');
});
