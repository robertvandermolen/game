// Pure fictional records, with no transport, browser, or sheet access.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { validatePoll } from '../site/assets/api.js';
const require = createRequire(import.meta.url);
const Poll = require('../backend/apps_script/Poll.gs');
const Season = require('../backend/apps_script/Season.gs');
const { fixture, sports, at } = require('./fixtures/board.cjs');

const teams = ['A', 'B', 'C', 'D'].map(id => ({ id, name: id }));
const game = (id, homeId, awayId, homeScore, awayScore) => ({ id, homeId, awayId, homeScore, awayScore });
const schedule = [
  game('1', 'A', 'B', 3, 0), game('2', 'B', 'A', 2, 1), game('3', 'A', 'C', 2, 0),
  game('4', 'B', 'C', 1, 1), game('5', 'B', 'D', 2, 0), game('6', 'D', 'B', 0, 1), game('7', 'C', 'D', 1, 5)
];
test('pooled denominators, all rematches excluded, draws, unequal records and missing data', () => {
  const table = Poll.standings(teams, schedule, 'mens-soccer');
  const a = table.find(t => t.teamId === 'A');
  assert.deepEqual(a.sos, { wins: 4, draws: 3, played: 8, value: 5.5 / 8, opponents: [
    { teamId: 'B', count: 2, wins: 2, draws: 1, played: 3, excluded: ['1', '2'] },
    { teamId: 'C', count: 1, wins: 0, draws: 1, played: 2, excluded: ['3'] },
  ] });
  assert.equal(a.qow.value, 3 / 5);
  assert.deepEqual(a.qow.opponents[0], { ...a.sos.opponents[0], count: 1 });
  assert.notEqual(a.qow.value, (2.5 / 3 + .5 / 2) / 2);
  assert.equal(table[0].teamId, 'B');
  assert.equal(table[0].points, 10);
  assert.equal(table[0].winPct, 3.5 / 5);
  assert.equal(table.find(r => r.teamId === 'C').qow.value, null);
  const short = Poll.standings(teams, schedule.slice(0, 2), 'football');
  assert.ok(short.every(r => r.sos.value === null && r.qow.value === null));
  assert.equal(short.find(r => r.teamId === 'D').winPct, null);
});

test('balanced round robin collapses pooled SOS to .500, including draws', () => {
  const all = teams.flatMap((a, i) => teams.slice(i + 1).map((b, j) => game(a.id + b.id, a.id, b.id, i, j)));
  for (const r of Poll.standings(teams, all, 'womens-soccer')) assert.equal(r.sos.value, .5);
});

test('point ties break by count of higher places, then stable team ID', () => {
  const table = Poll.standings(teams, schedule, 'womens-soccer');
  const votes = ['ABCD', 'ABCD', 'BACD', 'CDBA'].map(order => ({ order: [...order] }));
  const top = Poll.tally(table, votes);
  assert.equal(top[0].points, top[1].points);
  assert.equal(top[0].teamId, 'A');
  assert.equal(top[0].firstPlaceVotes, 2);
  const equal = ['BCDA', 'ABCD', 'CDAB', 'DABC'].map(order => ({ order: [...order] }));
  assert.deepEqual(Poll.tally(table, equal).map(r => r.teamId), ['A', 'B', 'C', 'D']);
});

test('coach priorities persist within leagues and vary among leagues', () => {
  const ids = ['student', 'a', 'b', 'c', 'd'];
  const coaches = Poll.philosophies('independent one', ids);
  assert.deepEqual(coaches, Poll.philosophies('independent one', ids));
  assert.notDeepEqual(coaches, Poll.philosophies('independent two', ids));
  const priorities = coaches.map(c => Object.keys(c.weights).sort((a, b) => c.weights[b] - c.weights[a])[0]);
  assert.equal(new Set(priorities).size, 4);
});

function checkTally(saved, edition) {
  const votes = saved.editions[edition.number - 1].votes;
  assert.equal(votes.length, 5);
  assert.equal(new Set(votes.map(v => v.teamId)).size, 5);
  assert.ok(votes.every(v => new Set(v.order).size === 5 && v.order.every(team => saved.teamIds.includes(team))));
  assert.deepEqual(edition.ballot.order, votes[0].order);
  for (const r of edition.rankings) {
    assert.equal(r.points, votes.reduce((total, v) => total + (5 - v.order.indexOf(r.teamId)), 0));
    assert.equal(r.firstPlaceVotes, votes.filter(v => v.order[0] === r.teamId).length);
    const old = saved.editions[edition.number - 2]?.rankings.find(x => x.teamId === r.teamId);
    assert.equal(r.movement, old ? old.rank - r.rank : null);
  }
  assert.equal(edition.rankings.reduce((sum, r) => sum + r.points, 0), 75);
}
function checkCoverage(view) {
  const { media, editions } = view;
  assert.equal(new Set(media.stories.map(s => s.id)).size, media.stories.length);
  assert.ok(media.featuredIds[0].includes('poll'));
  assert.ok(media.ticker.some(item => item.storyId?.includes('poll')));
  for (const edition of editions) {
    const lead = media.stories.find(s => s.category === 'pollLeader' && s.round === edition.round);
    assert.equal(lead.teamId, edition.rankings[0].teamId);
    assert.equal(lead.graphic.label, 'Coaches Poll · ' + edition.rankings[0].points + ' pts');
    assert.ok(lead.summary.includes(edition.rankings[0].firstPlaceVotes + ' first-place'));
    for (const s of media.stories.filter(s => s.category.startsWith('poll') && s.round === edition.round)) {
      const r = edition.rankings.find(t => t.teamId === s.teamId);
      assert.equal(s.graphic.value, '#' + r.rank);
      assert.deepEqual(s.graphic.records[0], { teamId: r.teamId, wins: r.wins, losses: r.losses, draws: r.draws });
      assert.equal(s.date, 'Season Day ' + s.round * 7);
    }
  }
  if (editions.length > 1) assert.equal(media.stories.filter(s => s.category === 'pollNight').length, 1);
}

const rejection = e => e.leagueCode === 'VALIDATION';
for (const sport of sports) test(sport + ' preserves the opening archive, supports voting and advances the league through a student bye', () => {
  const f = fixture(sport);
  const l = { ...f.league, season: f.state.season };
  const snapshot = structuredClone(l);
  const original = Season.project(l.season, l);
  const open = Poll.advance(l, null, 'opening');
  assert.deepEqual(Poll.advance(l, open, 'opening'), open);
  assert.deepEqual(Poll.advance(l, null, 'opening'), open);
  assert.equal(Poll.complete(open), false);
  assert.throws(() => Poll.advance(l, open, 'nightOff'), rejection);
  assert.throws(() => Poll.advance(l, null, 'future'), rejection);
  const view = Poll.project(l, open);
  assert.equal(view.ballot, null);
  assert.equal(view.editions.length, 0);
  assert.equal(view.games.length, 4);
  assert.equal(view.throughRound, 9);
  assert.equal(view.completedGames, 7);
  assert.equal(view.schedule.length, 60);
  assert.equal(view.schedule.filter(g => g.status === 'scheduled' && [g.homeId, g.awayId].includes('student')).length, 17);
  assert.deepEqual(view.schedule.slice(0, 14), original.schedule.slice(0, 14));
  assert.deepEqual(view.schedule.slice(14, 20).map(g => g.id), original.schedule.slice(14).map(g => g.id),
    'The opening calendar already includes the correct bye and opponents');
  assert.ok(!view.media.stories.some(s => s.category.startsWith('poll')));
  assert.ok(view.schedule.filter(g => g.status === 'scheduled').every(g => !Object.hasOwn(g, 'homeScore') && !Object.hasOwn(g, 'awayScore')));
  assert.ok(new Set(view.standings.map(r => r.sos.value)).size > 1);
  for (const t of view.teams) {
    assert.equal(view.schedule.filter(g => g.homeId === t.id).length, 12);
    assert.equal(view.schedule.filter(g => g.awayId === t.id).length, 12);
  }
  for (let round = 1; round <= 30; round++) {
    const entries = view.schedule.filter(g => g.round === round);
    assert.equal(entries.length, 2);
    assert.equal(new Set(entries.flatMap(g => [g.homeId, g.awayId])).size, 4);
  }
  const decision = l.season.decision, plan = decision.usageAdjustment;
  assert.deepEqual(open.segments[0].usageAdjustment, plan);
  const other = { ...l, season: Season.applyDecision(l.season, l, { starterId: decision.starterId,
    reserveId: decision.reserveId, statisticId: decision.statisticId, adjustment: 'same', confirm: true, recordedAt: at }) };
  const unchanged = Poll.advance(other, null, 'opening');
  assert.notDeepEqual(unchanged.segments[0].games, open.segments[0].games);
  const less = { ...l, season: Season.applyDecision(l.season, l, { starterId: decision.starterId,
    reserveId: decision.reserveId, statisticId: decision.statisticId, adjustment: 'less', confirm: true, recordedAt: at }) };
  const reduced = Poll.project(less, Poll.advance(less, null, 'opening'));
  const usage = p => p.impact.players[1].logs.slice(5).reduce((n, log) => n + (log.usage || 0), 0);
  const regular = usage(Poll.project(other, unchanged));
  assert.ok(usage(view) >= regular && usage(reduced) <= regular && usage(view) > usage(reduced));
  assert.deepEqual(Poll.project(other, open).impact, view.impact);
  for (const player of view.impact.players) {
    assert.equal(player.logs.length, 7);
    for (const log of player.logs) {
      const game = [...original.games, ...view.games].find(g => g.id === log.gameId);
      const p = game.boxScores.find(b => b.teamId === 'student').players.find(p => p.playerId === player.id);
      assert.equal(log.participated, p.participated);
      assert.equal(log.usage, p.participated ? p.stats[plan.unit] : null);
    }
  }
  if (sport.endsWith('soccer')) {
    for (const game of [...view.games, ...reduced.games]) for (const b of game.boxScores) {
      assert.equal(b.totals.minutes, 990);
      assert.ok(b.players.every(p => p.stats.minutes <= 90));
    }
  }
  const ids = view.teams.map(t => t.id).reverse();
  const proof = view.evidence.find(e => e.teamId === ids[0] && e.id.endsWith(':sos'));
  const draft = Poll.save(l, open, ids.slice(0, 2), proof.id, false);
  assert.equal(Poll.complete(draft), false);
  assert.deepEqual(Poll.project(l, draft).ballot.evidence, proof);
  for (const [order, id, confirm] of [
    [ids.slice(1), proof.id, true], [[ids[0], ...ids.slice(0, 4)], proof.id, true],
    [ids.slice().reverse(), proof.id, false], [ids, 'made-up', true], [ids, null, true],
    [['student', 'unknown'], null, false], [ids, proof.id, 'true']
  ]) assert.throws(() => Poll.save(l, draft, order, id, confirm), rejection);
  const confirmed = Poll.save(l, draft, ids, proof.id, true);
  const result = Poll.project(l, confirmed);
  assert.equal(Poll.complete(confirmed), true);
  assert.equal(Poll.complete({ ...confirmed, ballot: null }), true);
  assert.deepEqual(Poll.save(l, confirmed, ids, proof.id, true), confirmed);
  assert.throws(() => Poll.save(l, confirmed, [], null, false), rejection);
  checkCoverage(result);
  assert.equal(result.editions.length, 1);
  const done = Poll.advance(l, confirmed, 'nightOff');
  assert.deepEqual(Poll.advance(l, done, 'nightOff'), done);
  assert.deepEqual(Poll.advance(l, done, 'opening'), done);
  assert.deepEqual(Poll.save(l, done, ids, proof.id, true), done);
  Poll.validate(done, l);
  assert.equal(done.segments.length, 2);
  assert.deepEqual(done.segments[0], open.segments[0]);
  assert.ok(JSON.stringify(done).length < 16000);
  assert.ok(done.segments.every(s => JSON.stringify(s).length < 10000));
  const current = Poll.project(l, done);
  assert.equal(current.editions.length, 2);
  assert.deepEqual(current.editions[0], result.editions[0]);
  assert.deepEqual(current.editions[1].ballot, result.ballot);
  assert.deepEqual(current.ballot, result.ballot);
  assert.deepEqual(current.impact, result.impact);
  assert.equal(current.games.length, 6);
  assert.ok(current.games.slice(4).every(g => g.round === 10 && ![g.homeId, g.awayId].includes('student')));
  const before = view.standings.find(r => r.teamId === 'student');
  const after = current.standings.find(r => r.teamId === 'student');
  for (const key of ['wins', 'losses', 'draws', 'winPct', 'played']) assert.equal(before[key], after[key]);
  current.editions.forEach(e => checkTally(done, e));
  checkCoverage(current);
  assert.deepEqual(current.media.stories.filter(s => s.round === 9 && s.category.startsWith('poll')),
    result.media.stories.filter(s => s.category.startsWith('poll')));
  assert.doesNotMatch(JSON.stringify(current), /usageAdjustment|seed|philosophies|weights|"votes"|modelVersion|"segments"/);
  validatePoll(current, sport, original);
  assert.deepEqual(l, snapshot);
  assert.deepEqual(Season.project(l.season, l), original);
  for (const alter of [
    bad => { bad.editions[0].rankings[0].points++; },
    bad => { bad.editions[1].votes[0].order.reverse(); },
    bad => { bad.ballot.evidence.detail = 'made-up'; },
    bad => { bad.segments[0].games[0][3]++; },
    bad => { bad.segments[1].games.pop(); },
  ]) {
    const bad = structuredClone(done);
    alter(bad);
    assert.throws(() => Poll.validate(bad, l), rejection);
  }
});

for (const sport of ['baseball', 'softball']) test(sport + ' batting-order changes survive later substitutions and preserve the chosen rate', () => {
  const f = fixture(sport), l = { ...f.league, season: f.state.season };
  const pair = Season.project(l.season, l, true).pairs.find(p => p.position !== 'P' && p.statisticIds.some(s => s.startsWith('rate:')));
  const statisticId = pair.statisticIds.find(s => s.startsWith('rate:'));
  for (const adjustment of ['more', 'less']) {
    const league = { ...l, season: Season.applyDecision(l.season, l, { starterId: pair.starterId,
      reserveId: pair.reserveId, statisticId, adjustment, confirm: true, recordedAt: at }) };
    const view = Poll.project(league, Poll.advance(league, null, 'opening'));
    assert.equal(view.impact.unitLabel, 'Plate appearances');
    const latest = Season.project(league.season, league).activeDecision;
    assert.equal(view.impact.statisticLabel, latest.snapshot.statistic.label);
    const logs = view.impact.players[1].logs;
    assert.deepEqual(logs.slice(0, 5).map(log => log.value), latest.snapshot.reserve.analysis.values);
    assert.ok(logs.slice(5).every(log => adjustment === 'more' ? log.usage > 0 : log.value === null && log.usage === null));
  }
});
