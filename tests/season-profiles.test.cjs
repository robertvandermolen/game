'use strict';
// No transport. Exercise the actual adapter, saved schedule and projections.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { sports, worldFor } = require('./calibrate-week6.cjs');
const Season = require('../backend/apps_script/Season.gs');
const Poll = require('../backend/apps_script/Poll.gs');
const Day = require('../backend/apps_script/GameDay.gs');
const Rank = require('../site/assets/rankings.js');

// Fingerprints of complete opening game arrays (all scores and both player
// vectors), generated once from b9a1f6a with the same fictional seed index 3.
const legacyOpening = [
  '72932c22a41cda8be87bfa9223a9220c57f8f36e9cc0a6570b868172f0f5cf71',
  'f4c8435f2c534d2eced3a50761e642278dd3727f8c1a2afc430876c9d5454f5d',
  '2935bc68d0219c363e749274344185fe56b7216220292d21501e984ad9fe8939',
  '9786ab37502ade15202198c52faa76127806dccc12bf64054d310905635d90a8',
  'df145d01d53e3c61254dca2ea0b4e2758c17ad206288c6a68a99593dc9d3c680',
  '22a95672f611768ee9e94cc212c52b4d9d74058c6cea22df8771c46c47c01d34',
  '351cd92770a2177cfe56457ebc50debef7b3fe2d93a42193878fe1479ea1f146',
  '02624b4c2bbb1e3938589c9049d31d25dbaeac0f771e130fbf2fc7006fd701c4',
  'cfb1e4375591f974c1012ec6752dc68170828ae88d7852a756e93ca0ead407f3'
];
const identity = g => [g.id,g.round,g.homeId,g.awayId];
function balance(view) {
  assert.equal(view.schedule.length,60);
  assert.equal(new Set(view.schedule.map(g => g.id)).size,60);
  for (const team of view.teams) for (const other of view.teams) {
    if (team === other) continue;
    assert.equal(view.schedule.filter(g => g.homeId === team.id && g.awayId === other.id).length,3);
  }
  for (let round=1; round<=30; round++) {
    const games = view.schedule.filter(g => g.round === round);
    assert.equal(games.length,2);
    assert.equal(new Set(games.flatMap(g => [g.homeId,g.awayId])).size,4);
  }
  for (const g of view.schedule) if (g.round > view.throughRound) {
    assert.equal(g.status,'scheduled');
    assert.ok(!Object.hasOwn(g,'homeScore') && !Object.hasOwn(g,'awayScore'));
  }
}
function pregame(world) {
  const opening = Poll.advance(world,null,'opening');
  const published = Poll.save(world,opening,opening.teamIds,'student:record',true);
  return Poll.advance(world,published,'nightOff');
}
function first(world,poll,i) {
  const next = { poll };
  const {predictions,starterIds} = Day.project(world,poll,null);
  const match = predictions[i];
  const upsetId = match.picks.poll === match.homeId ? match.awayId : match.homeId;
  Day.apply(world,next,{stage:'first',step:'simulate',upsetId,starterIds});
  return next;
}

for (const [index,sport] of sports.entries()) {
  test(sport + ' retains each legacy opening box and its original fixed calendar', () => {
    const world = worldFor(sport,3,true);
    assert.equal(world.season.profileVersion,undefined);
    assert.equal(createHash('sha256').update(JSON.stringify(world.season.games)).digest('hex'),legacyOpening[index]);
    const poll = pregame(world), next = first(world,poll,1);
    const prior = Poll.project(world,poll);
    balance(prior);
    assert.equal(next.poll.segments.at(-1).fixtureOrder,undefined);
    assert.deepEqual(Poll.project(world,next.poll).schedule.map(identity),prior.schedule.map(identity));
  });

  test(sport + ' schedules the flex round from observed play, independent of predictions and future scores', () => {
    const world = worldFor(sport,3);
    assert.equal(world.season.profileVersion,1);
    assert.equal(JSON.stringify(Season.project(world.season,world)).includes('profileVersion'),false);
    const poll = pregame(world), prior = Poll.project(world,poll);
    assert.equal(prior.schedule.length,22);
    assert.ok(prior.schedule.every(g => g.round <= 11));
    const next = first(world,poll,0), other = first(world,poll,1);
    assert.notEqual(next.gameDay.upsetId,other.gameDay.upsetId);
    assert.deepEqual(next.poll,other.poll);
    assert.deepEqual(Poll.through(next.poll,'nightOff'),poll);
    assert.deepEqual(Poll.project(world,Poll.through(next.poll,'nightOff')),prior);
    const view = Poll.project(world,next.poll);
    balance(view);
    assert.deepEqual(view.schedule.slice(0,22).map(identity),prior.schedule.map(identity));
    assert.equal(view.schedule.find(g => g.round === 13 && [g.homeId,g.awayId].includes('student')).id,
      Season.nextStudentFixture(12).id);
    assert.doesNotMatch(JSON.stringify(view),/"profileVersion"|"fixtureOrder"|\|profiles|\|flex\||"weights"|"votes"/);
    assert.throws(() => Season.scheduleNext(world,next.poll),/checkpoint/);
    const saved = structuredClone(next);
    const corrupt = structuredClone(next.poll);
    corrupt.segments[2].fixtureOrder = [0,1,2,3,3];
    assert.throws(() => Poll.validate(corrupt,world),/draw/);
    delete corrupt.segments[2].fixtureOrder;
    assert.throws(() => Poll.validate(corrupt,world),/draw/);
    for (const [value,result] of [[10,next],[98,other]]) {
      const formula = { ...Rank.defaults(sport), name:'River Index', margin:value };
      Day.apply(world,result,{stage:'lab',step:'lock',formula});
      const day = Day.project(world,result.poll,result.gameDay);
      const preview = Season.preview({...world,gameDay:day}, {season:world.season,poll:result.poll}, {gameDay:true});
      assert.deepEqual(preview.fixtures.map(identity),day.predictions.map(identity));
      Day.apply(world,result,{stage:'second',step:'simulate',starterIds:day.starterIds});
      assert.deepEqual(result.gameDay.history[1].predictions,day.predictions);
      assert.deepEqual(Poll.project(world,result.poll).schedule.map(identity),view.schedule.map(identity));
      Day.validate(world,result.poll,result.gameDay);
      Poll.validate(result.poll,world);
    }
    assert.deepEqual(next.poll.segments,other.poll.segments);
    assert.deepEqual(saved.poll.segments,next.poll.segments.slice(0,3));
    const starters = world.season.starters[0], changed = starters.slice();
    const decision = world.season.decision;
    changed[changed.indexOf(decision.starterId)] = decision.reserveId;
    const without = Season.playSegment(world,poll.segments,11,changed);
    const before = saved.poll.segments[2];
    assert.notDeepEqual(before.games[0],without.games[0]);
    assert.deepEqual(before.games[1],without.games[1]);
    const {starterId,reserveId,statisticId} = decision;
    const revision = Season.applyDecision(world.season,world,{starterId,reserveId,statisticId,
      adjustment:'less',confirm:true,recordedAt:'2026-12-24T20:00:00Z'});
    const reduced = Season.playSegment({...world,season:revision},poll.segments,11,starters);
    assert.notDeepEqual(before.games[0],reduced.games[0]);
    assert.deepEqual(before.games[1],reduced.games[1]);
  });
}

test('all 24 orientations preserve three games at each venue against every opponent', () => {
  const world = worldFor('football',0), poll = first(world,pregame(world),0).poll;
  function permute(order,remaining) {
    if (!remaining.length) {
      poll.segments[2].fixtureOrder = order;
      balance(Season.scoreHistory(world,poll.segments));
    }
    for (const n of remaining) permute([...order,n],remaining.filter(k => k !== n));
  }
  permute([0],[1,2,3,4]);
});
