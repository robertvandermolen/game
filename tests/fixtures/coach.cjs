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
  Day.apply(world, state, { stage: 'results', step: 'review' });
  const order = first.teamIds.slice().reverse();
  Day.apply(world, state, { stage: 'ballot', step: 'ballot', order, evidenceId: order[0] + ':record', confirmed: true });
  return { org, league, state: League.validate(state, org), world };
}
module.exports = { coachFixture, sports };
