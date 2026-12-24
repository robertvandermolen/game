'use strict';
// Nonplayable ranking checks. All leagues, fixtures and results are fictional.
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../site/assets/rankings.js');
const Poll = require('../backend/apps_script/Poll.gs');
const Season = require('../backend/apps_script/Season.gs');
const { fixture, sports } = require('./fixtures/board.cjs');

function game(round, homeId, awayId, homeScore, awayScore) {
  return { id: [round, homeId, awayId].join('-'), round, homeId, awayId, homeScore, awayScore };
}
function edition(round, order) {
  return { number: round, round, rankings: order.map((teamId, i) => ({ teamId, rank: i + 1 })) };
}
function world(sportKey, games) {
  return { sportKey, teams: ['A', 'B', 'C', 'D'].map(id => ({ id, name: id })), games,
    throughRound: Math.max(0, ...games.map(g => g.round)) };
}
function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-10, actual + ' should equal ' + expected);
}
const rejected = e => e.leagueCode === 'VALIDATION';
const weight = key => ({ name: 'North Star', winPct: 0, margin: 0, sos: 0, elo: 0, cap: 4, [key]: 100 });
const row = (rows, id) => rows.find(r => r.teamId === id);

test('Elo replays finals chronologically with K = 20, including a draw, a bye and movement', () => {
  const view = world('mens-soccer', [game(3, 'B', 'C', 2, 0), game(2, 'A', 'B', 1, 1), game(1, 'A', 'B', 1, 0)]);
  assert.equal(R.expected(1500, 1500), 0.5);
  near(R.expected(1700, 1300), 10 / 11);
  const start = R.snapshot(view, [], 0, Poll);
  assert.ok(start.teams.every(r => r.elo === 1500 && r.eloRank === 1 && r.pollRank === null));
  const first = R.snapshot(view, [], 1, Poll);
  assert.deepEqual(first.teams.map(r => [r.elo, r.eloRank, r.previousEloRank]),
    [[1510, 1, 1], [1490, 4, 1], [1500, 2, 1], [1500, 2, 1]]);
  const second = R.snapshot(view, [], 2, Poll);
  const delta = 20 * (0.5 - 1 / (1 + 10 ** (-20 / 400)));
  near(second.teams[0].elo, 1510 + delta);
  near(second.teams[1].elo, 1490 - delta);
  assert.deepEqual(second.teams[0].margins, [1, 0]);
  assert.equal(second.teams[0].winPct, 0.75);
  assert.equal(second.teams[1].winPct, 0.25);
  const third = R.snapshot(view, [], 3, Poll);
  assert.equal(third.teams[0].previousElo, third.teams[0].elo);
  assert.equal(third.teams[1].previousEloRank, 4);
  assert.equal(third.teams[1].eloRank, 2);
  near(third.teams.reduce((n, r) => n + r.elo, 0), 6000);
  assert.equal(view.games[0].round, 3);
  assert.throws(() => R.snapshot(view, [], 4, Poll), rejected);
});

test('pregame forecast ignores later polls, outcomes, players and fixtures', () => {
  const baseline = [game(1, 'A', 'B', 1, 0), game(1, 'C', 'D', 1, 1)];
  const future = [game(2, 'A', 'C', 0, 20), game(3, 'B', 'D', 7, 7)];
  const poll = edition(1, ['C', 'D', 'B', 'A']);
  const view = world('womens-soccer', [...baseline, ...future]);
  const before = R.snapshot(world(view.sportKey, baseline), [poll], 1, Poll);
  const restored = R.snapshot(view, [edition(3, ['B', 'D']), poll, edition(2, ['A', 'B'])], 1, Poll);
  assert.deepEqual(restored, before);
  const formula = weight('winPct');
  const predictions = R.predict(restored, [...baseline, ...future], formula);
  assert.equal(predictions.length, 1);
  const p = predictions[0];
  assert.deepEqual(p.picks, { poll: 'C', elo: 'A', custom: 'A' });
  assert.equal('homeScore' in p || 'winnerId' in p, false);
  near(p.expected, p.homeWin + p.draw / 2);
  near(p.draw, 2 / 7);
  near(p.homeWin + p.awayWin + p.draw, 1);
  assert.deepEqual(R.predict(restored, [{ ...future[0], homeScore: 42, awayScore: 0, boxScores: [] }], formula), predictions);
  const result = R.score(predictions, view.games);
  assert.equal(result.games[0].winnerId, 'C');
  assert.deepEqual(result.games[0].picks, p.picks);
  assert.equal(result.totals.elo.upsets, 1);
  // Retesting with the finals as fixture identities must predict the same way.
  assert.deepEqual(R.predict(before, result.games, formula), predictions);
  assert.deepEqual(R.compare([result]).winners, ['poll']);
  assert.throws(() => R.score(predictions, [future[0], future[0]]), rejected);
  assert.throws(() => R.score(predictions, [{ ...future[0], awayId: 'D' }]), rejected);
  assert.throws(() => R.score([...predictions, ...predictions], future), rejected);
});

test('cap applies to each signed result before averaging; no scale dominates by its units', () => {
  const view = world('football', [game(1, 'A', 'B', 45, 0), game(2, 'B', 'A', 6, 3), game(1, 'C', 'D', 21, 20)]);
  const snap = R.snapshot(view, [], 2, Poll);
  const frozen = structuredClone(snap);
  const first = R.rank(snap, weight('margin'));
  assert.equal(row(first, 'A').margin, 0.5);
  assert.equal(row(first, 'B').margin, -0.5);
  assert.equal(row(first, 'A').normalized.margin, 75);
  assert.equal(row(first, 'A').score, 75);
  assert.equal(first[0].teamId, 'C');
  assert.equal(R.rank(snap, { ...weight('margin'), cap: 21 })[0].teamId, 'A');
  const balanced = R.rank(snap, R.defaults(view.sportKey));
  for (const r of balanced) {
    assert.equal(r.sos, null);
    assert.equal(r.normalized.sos, 50);
    assert.equal(r.contributions.sos, 12.5);
    near(Object.values(r.contributions).reduce((n, c) => n + c, 0), r.score);
    for (const key of Object.keys(r.normalized)) near(r.contributions[key], r.normalized[key] / 4);
  }
  assert.deepEqual(R.rank(snap, weight('sos')).map(r => r.rank), [1, 1, 1, 1]);
  assert.deepEqual(snap, frozen);
  for (const formula of [null, {}, { ...weight('elo'), elo: 0 }, { ...weight('elo'), elo: 101 },
    { ...weight('elo'), cap: 0 }, { ...weight('elo'), cap: 2.2 }, { ...weight('elo'), sos: '2' }]) {
    assert.equal(R.valid(formula, view.sportKey), false);
    assert.throws(() => R.rank(snap, formula), rejected);
  }
});

test('draws, no picks, equal ranks and unranked teams never count as upsets or correct predictions', () => {
  const view = world('mens-soccer', [game(1, 'A', 'B', 2, 2), game(1, 'C', 'D', 0, 0)]);
  const snap = R.snapshot(view, [edition(1, ['A', 'C'])], 1, Poll);
  const finals = [game(2, 'A', 'B', 3, 0), game(2, 'C', 'D', 2, 0)];
  const p = R.predict(snap, finals, weight('winPct'));
  assert.ok(p.every(g => Object.values(g.picks).every(pick => pick === null)));
  const results = R.score(p, finals);
  assert.deepEqual(results.totals.custom, { correct: 0, attempts: 0, accuracy: null, skipped: 2, upsets: 0 });
  assert.deepEqual(R.compare([results]).winners, []);
  assert.ok(results.games.every(g => !g.disagree));
  const tied = R.score([{ ...p[0], picks: { poll: 'A', elo: 'B', custom: 'B' } }], [game(2, 'A', 'B', 1, 1)]);
  assert.equal(tied.games[0].disagree, true);
  assert.equal(tied.games[0].winnerId, null);
  assert.ok(Object.values(tied.totals).every(t => t.accuracy === null && t.skipped === 1 && !t.upsets));
});

test('pool season attempts, keep results separate and compare decisive games on common picks', () => {
  const scored = (round, picks) => R.score(picks.map((pick, i) => ({
    ...game(round, i ? 'B' : 'A', i ? 'D' : 'C'), picks: pick
  })), [game(round, 'A', 'C', 2, 1), game(round, 'B', 'D', 0, 1)]);
  const first = scored(1, [{ poll: 'A', elo: 'A', custom: null }, { poll: 'B', elo: 'D', custom: null }]);
  const second = scored(2, [{ poll: 'C', elo: 'A', custom: 'A' }, { poll: 'D', elo: null, custom: 'B' }]);
  const third = scored(3, [{ poll: 'A', elo: 'C', custom: 'A' }]);
  const results = [first, second, third];
  assert.deepEqual(R.aggregate(results).custom, { correct: 2, attempts: 3, accuracy: 2 / 3, upsets: 1, skipped: 2 });
  assert.deepEqual(R.compare([first]).winners, []);
  assert.deepEqual(R.compare([second]).winners, ['elo', 'custom']);
  const headToHead = R.compare(results);
  assert.deepEqual(headToHead.winners, ['custom']);
  assert.equal(headToHead.totals.custom.accuracy, 1);
  assert.equal(headToHead.totals.elo.attempts, 2);
  assert.equal(headToHead.totals.poll.accuracy, 0.5);
});

for (const sport of sports) test(sport + ' retains the Week 5 archive and forecasts every remaining round', () => {
  const f = fixture(sport);
  const league = { ...f.league, season: f.state.season };
  const opening = Poll.advance(league, null, 'opening');
  const poll = Poll.advance(league, Poll.save(league, opening, opening.teamIds, 'student:record', true), 'nightOff');
  const view = Season.extendedHistory(league, poll.segments);
  const archive = JSON.stringify(poll);
  const formula = R.defaults(sport);
  const { max, unit } = R.limits(sport);
  assert.equal(R.valid(formula, sport), true);
  assert.equal(R.valid({ ...formula, cap: max + 1 }, sport), false);
  if (sport.endsWith('volleyball')) assert.deepEqual([max, unit], [3, 'sets']);
  const results = [];
  for (let round = 11; round <= 30; round++) {
    const snap = R.snapshot(view, poll.editions, round - 1, Poll);
    assert.equal(snap.pollNumber, 2);
    assert.equal(snap.teams.length, 5);
    near(snap.teams.reduce((n, r) => n + r.elo, 0), 7500);
    const predictions = R.predict(snap, view.schedule, formula);
    assert.equal(predictions.length, 2);
    for (const p of predictions) {
      assert.ok(p.homeWin >= 0 && p.awayWin >= 0 && p.draw >= 0);
      near(p.homeWin + p.awayWin + p.draw, 1);
      assert.equal(p.draw > 0, sport.endsWith('soccer'));
      assert.ok(p.picks.poll);
    }
    for (const r of R.rank(snap, formula)) {
      assert.ok(r.score >= 0 && r.score <= 100);
      assert.equal(r.margins.length, r.played);
      assert.ok(Math.abs(r.margin) <= formula.cap);
    }
    // Synthetic final scores exercise calendar length without any additional simulation.
    const finals = predictions.map((p, i) =>
      ({ ...p, homeScore: i ? 3 : 1, awayScore: i ? 1 : 3 }));
    results.push(R.score(predictions, finals));
    view.games.push(...finals);
    view.throughRound = round;
    assert.deepEqual(R.snapshot(view, poll.editions, round - 1, Poll), snap);
    const after = R.snapshot(view, poll.editions, round, Poll);
    for (const r of after.teams) {
      assert.equal(r.previousElo, row(snap.teams, r.teamId).elo);
      assert.equal(r.previousEloRank, row(snap.teams, r.teamId).eloRank);
    }
  }
  assert.equal(R.aggregate(results).poll.attempts, 40);
  assert.equal(JSON.stringify(poll), archive);
});
