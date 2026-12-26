'use strict';
// A fictional Week 6 completion for pure tests. No accounts or network.
const { fixture, sports, selection, at } = require('./board.cjs');
const League = require('../../backend/apps_script/League.gs');
const Day = require('../../backend/apps_script/GameDay.gs');
const Poll = require('../../backend/apps_script/Poll.gs');
const Rank = require('../../site/assets/rankings.js');

function coachFixture(sport, options) {
  const f = fixture(sport, options), { org, league } = f;
  const state = League.apply(f.state, org, { type: 'boardReport', meetingId: 'meeting1',
    selection: selection(f.evidence), recordedAt: at, confirm: true });
  const world = { ...league, season: state.season };
  const first = Poll.advance(world, null, 'opening');
  state.poll = Poll.save(world, first, first.teamIds, 'student:record', true);
  Day.apply(world, state, { stage: 'prepare', step: 'prepare' });
  const opening = Day.project(world, state.poll, state.gameDay);
  const game = opening.predictions[0];
  const upsetId = game.picks.poll === game.homeId ? game.awayId : game.homeId;
  const starterIds = opening.starterIds;
  Day.apply(world, state, { stage: 'first', step: 'simulate', starterIds, upsetId });
  const formula = { ...Rank.defaults(sport), name: 'Sycamore Index' };
  Day.apply(world, state, { stage: 'lab', step: 'lock', formula });
  Day.apply(world, state, { stage: 'second', step: 'simulate', starterIds });
  return { org, league, state: League.validate(state, org), world };
}
module.exports = { coachFixture, sports };

// Only the test VM supplies the original start function. Every subsequent
// projection, decision, posting and reset goes through the normal dispatcher.
function historicalStart(f, starterIds = f.state.gameDay.starterIds, version = 2) {
  const vm = require('node:vm'), fs = require('node:fs');
  const engine = require('../../backend/apps_script/CoachEngine.gs');
  const scope = { SeasonCore:require('../../backend/apps_script/Season.gs'), PollCore:Poll, GameDayCore:Day,
    RankingCore:Rank, CoachEngine:engine,
    ContinuousCoach:{start:version === 1 ? engine.startLegacy : engine.start} };
  vm.runInNewContext(fs.readFileSync(require.resolve('../../backend/apps_script/Coach.gs'),'utf8'),scope);
  const world = {...f.league,season:f.state.season};
  scope.CoachCore.apply(world,f.state,{stage:'pregame',step:'start',starterIds});
  f.state.coach = JSON.parse(JSON.stringify(f.state.coach));
  f.state.coach.version = version + 1;
  return f.state;
}
function legacyStart(f, starterIds) {
  return historicalStart(f, starterIds, 1);
}
module.exports.historicalStart = historicalStart;
module.exports.legacyStart = legacyStart;
