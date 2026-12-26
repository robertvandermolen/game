// Recreate v1 checkpoint shapes using only the fictional test league's own
// final scores, pregame snapshots, student evidence and simulated votes.
const { coachFixture } = require('./coach.cjs');
const Poll = require('../../backend/apps_script/Poll.gs');
const Day = require('../../backend/apps_script/GameDay.gs');
const Season = require('../../backend/apps_script/Season.gs');

function legacy(sport, status) {
  const f = coachFixture(sport);
  const { poll, gameDay } = f.state;
  gameDay.version = poll.schemaVersion = 1;
  gameDay.reviewed = !['locked', 'results'].includes(status);
  const edition = poll.editions.pop();
  const old = e => ({ ...e, detail: e.detail.replace(': ', ' · ') });
  for (const e of poll.editions) e.ballot.evidence = old(e.ballot.evidence);
  poll.ballot = null;
  if (status === 'locked') {
    gameDay.history.pop();
    poll.segments.pop();
    poll.checkpoint = 'upset';
    poll.ballot = structuredClone(poll.editions.at(-1).ballot);
    return f;
  }
  const view = Season.scoreHistory(f.world, poll.segments);
  gameDay.history.at(-1).after = Day.snapshot(view, poll, 12);
  if (status === 'results' || status === 'reviewed') return f;
  const order = [...poll.teamIds].reverse();
  const evidence = old(Poll.project(f.world,poll).evidence.find(e => e.id === order[0]+':recent'));
  const confirmed = status === 'confirmed';
  poll.ballot = { order: confirmed ? order : order.slice(0,2), evidence, confirmed };
  if (confirmed) {
    edition.ballot = structuredClone(poll.ballot);
    edition.votes[0].order = order.slice();
    const table = Poll.standings(view.teams, view.games, sport);
    edition.rankings = Poll.tally(table, edition.votes, poll.editions.at(-1));
    poll.editions.push(edition);
  }
  return f;
}
module.exports = { legacy };
