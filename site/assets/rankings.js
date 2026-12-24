/* One version of the public ranking math for Apps Script and the slider preview.
 * The server supplies the standings function and official editions. The browser
 * only needs a bounded snapshot, with no coach votes, player data or seeds.
 */
var RankingCore = (function () {
  'use strict';
  var FACTORS = ['winPct', 'margin', 'sos', 'elo'];
  var SYSTEMS = ['poll', 'elo', 'custom'];
  function fail(message) {
    var e = new Error(message || 'Check the recorded ranking history.');
    e.leagueCode = e.code = 'VALIDATION';
    throw e;
  }
  function limits(sport) {
    switch (sport.replace(/^(mens|womens)-/, '')) {
      case 'basketball': return { unit: 'points', cap: 15, max: 40 };
      case 'football': return { unit: 'points', cap: 21, max: 49 };
      case 'soccer': return { unit: 'goals', cap: 2, max: 6 };
      case 'volleyball': return { unit: 'sets', cap: 2, max: 3 };
      case 'baseball':
      case 'softball': return { unit: 'runs', cap: 5, max: 15 };
      default: fail('Choose a supported sport.');
    }
  }
  function defaults(sport) {
    return { name: '', winPct: 25, margin: 25, sos: 25, elo: 25, cap: limits(sport).cap };
  }
  function valid(formula, sport) {
    return !!formula && Number.isInteger(formula.cap) && formula.cap >= 1 && formula.cap <= limits(sport).max &&
      FACTORS.every(function (k) { return Number.isInteger(formula[k]) && formula[k] >= 0 && formula[k] <= 100; }) &&
      FACTORS.some(function (k) { return formula[k] > 0; });
  }
  function expected(team, opponent) {
    return 1 / (1 + Math.pow(10, (opponent - team) / 400));
  }
  // Ignore floating-point noise for comparisons only. The unrounded Elo
  // rating carries forward. Ties share a place, with the next rank skipped.
  function comparable(value) { return Math.round(value * 1e9); }
  function place(rows, key, rankKey) {
    rows.sort(function (a, b) {
      return comparable(b[key]) - comparable(a[key]) || a.teamId.localeCompare(b.teamId);
    });
    rows.forEach(function (row, i) {
      row[rankKey] = i && comparable(rows[i - 1][key]) === comparable(row[key]) ? rows[i - 1][rankKey] : i + 1;
    });
  }
  function team(rows, id) {
    var row = rows.find(function (r) { return r.teamId === id; });
    if (!row) fail();
    return row;
  }
  function finalScore(g) {
    return Number.isInteger(g.homeScore) && g.homeScore >= 0 &&
      Number.isInteger(g.awayScore) && g.awayScore >= 0;
  }
  // The earlier fictional seasons have aggregate records only. Begin at
  // 1500 before the first recorded game, then replay only known final scores.
  function snapshot(view, editions, throughRound, pollCore) {
    if (!Number.isInteger(throughRound) || throughRound < 0 || throughRound > view.throughRound) fail();
    var games = view.games.filter(function (g) { return g.round <= throughRound; })
      .sort(function (a, b) { return a.round - b.round; });
    var latest = editions.filter(function (e) { return e.round <= throughRound; })
      .sort(function (a, b) { return b.round - a.round || b.number - a.number; })[0];
    var standings = pollCore.standings(view.teams, games, view.sportKey);
    var rows = view.teams.map(function (t) {
      var r = team(standings, t.id);
      var poll = latest && latest.rankings.find(function (p) { return p.teamId === t.id; });
      return { teamId: t.id, wins: r.wins, losses: r.losses, draws: r.draws, played: r.played,
        winPct: r.winPct, sos: r.sos.value, margins: [],
        pollRank: poll && Number.isInteger(poll.rank) && poll.rank > 0 ? poll.rank : null,
        elo: 1500, previousElo: 1500 };
    });
    var seen = Object.create(null);
    games.forEach(function (g) {
      if (!finalScore(g) || g.homeId === g.awayId || !Number.isInteger(g.round) || g.round < 1 || seen[g.id]) fail();
      seen[g.id] = true;
      var home = team(rows, g.homeId), away = team(rows, g.awayId);
      var margin = g.homeScore - g.awayScore, actual = margin > 0 ? 1 : margin < 0 ? 0 : 0.5;
      var change = 20 * (actual - expected(home.elo, away.elo));
      home.elo += change;
      away.elo -= change;
      home.margins.push(margin);
      away.margins.push(-margin || 0);
      if (g.round < throughRound) {
        home.previousElo = home.elo;
        away.previousElo = away.elo;
      }
    });
    place(rows.slice(), 'previousElo', 'previousEloRank');
    place(rows.slice(), 'elo', 'eloRank');
    return { version: 1, sportKey: view.sportKey, throughRound: throughRound,
      pollNumber: latest ? latest.number : null, teams: rows };
  }
  function rank(snap, formula) {
    if (snap.version !== 1 || !valid(formula, snap.sportKey)) fail('Set at least one weight and a valid margin cap.');
    var weight = FACTORS.reduce(function (n, k) { return n + formula[k]; }, 0);
    var rows = snap.teams.map(function (r) {
      var margin = r.margins.length ? r.margins.reduce(function (n, m) {
        return n + Math.max(-formula.cap, Math.min(formula.cap, m));
      }, 0) / r.margins.length : null;
      return Object.assign({}, r, { margin: margin, normalized: {}, contributions: {}, score: 0 });
    });
    // Scale each column within this snapshot only. A missing opportunity
    // or a constant column contributes the midpoint, never a hidden tiebreak.
    FACTORS.forEach(function (k) {
      var values = rows.map(function (r) { return r[k]; }).filter(Number.isFinite);
      var min = Math.min.apply(null, values), max = Math.max.apply(null, values);
      rows.forEach(function (r) {
        var scaled = Number.isFinite(r[k]) && comparable(max) !== comparable(min) ?
          100 * ((r[k] - min) / (max - min)) : 50;
        r.normalized[k] = scaled;
        r.contributions[k] = scaled * formula[k] / weight;
        r.score += r.contributions[k];
      });
    });
    place(rows, 'score', 'rank');
    return rows;
  }
  function favorite(home, away, key) {
    var a = home[key], b = away[key];
    if (!Number.isInteger(a) || !Number.isInteger(b) || a < 1 || b < 1 || a === b) return null;
    return a < b ? home.teamId : away.teamId;
  }
  function predict(snap, fixtures, formula) {
    if (snap.version !== 1) fail();
    var teams = formula ? rank(snap, formula) : snap.teams;
    // The soccer draw estimate uses earlier results plus one prior draw
    // in five games. Each league game counts twice across the team records.
    var drawRate = /soccer$/.test(snap.sportKey) ?
      teams.reduce(function (n, r) { return n + r.draws; }, 2) /
      teams.reduce(function (n, r) { return n + r.played; }, 10) : 0;
    return fixtures.filter(function (g) { return g.round === snap.throughRound + 1; }).map(function (g) {
      var home = team(teams, g.homeId), away = team(teams, g.awayId);
      var e = expected(home.elo, away.elo), draw = Math.min(drawRate, 2 * e, 2 * (1 - e));
      // All result fields are deliberately omitted even if the caller supplies
      // a completed schedule to test a formula against an earlier round.
      return { id: g.id, round: g.round, homeId: g.homeId, awayId: g.awayId,
        expected: e, homeWin: e - draw / 2, awayWin: 1 - e - draw / 2, draw: draw,
        picks: { poll: favorite(home, away, 'pollRank'), elo: favorite(home, away, 'eloRank'),
          custom: formula ? favorite(home, away, 'rank') : null } };
    });
  }
  function count(games, sharedOnly) {
    var totals = {};
    SYSTEMS.forEach(function (key) {
      var n = 0, hits = 0;
      games.forEach(function (g) {
        if (!g.winnerId || !g.picks[key] || sharedOnly && SYSTEMS.some(function (k) { return !g.picks[k]; })) return;
        n++;
        if (g.picks[key] === g.winnerId) hits++;
      });
      totals[key] = { correct: hits, attempts: n, accuracy: n ? hits / n : null, upsets: n - hits, skipped: games.length - n };
    });
    return totals;
  }
  function score(predictions, finals) {
    var seen = Object.create(null);
    var games = predictions.map(function (p) {
      var matches = finals.filter(function (g) { return g.id === p.id; }), g = matches[0];
      if (seen[p.id] || matches.length !== 1 || !finalScore(g) || p.round !== g.round ||
          p.homeId !== g.homeId || p.awayId !== g.awayId || p.homeId === p.awayId) fail();
      seen[p.id] = true;
      var winner = g.homeScore === g.awayScore ? null : g.homeScore > g.awayScore ? p.homeId : p.awayId;
      var picks = SYSTEMS.map(function (k) { return p.picks[k]; });
      if (picks.some(function (id) { return id !== null && id !== p.homeId && id !== p.awayId; })) fail();
      return Object.assign({}, p, { homeScore: g.homeScore, awayScore: g.awayScore, winnerId: winner,
        disagree: picks.indexOf(p.homeId) >= 0 && picks.indexOf(p.awayId) >= 0 });
    });
    return { games: games, totals: count(games, false) };
  }
  function pooled(results, sharedOnly) {
    return count(results.reduce(function (all, result) { return all.concat(result.games); }, []), sharedOnly);
  }
  function aggregate(results) { return pooled(results, false); }
  function compare(results) {
    // Judge head-to-head performance only where all systems made a pick.
    var totals = pooled(results, true);
    var best = Math.max.apply(null, SYSTEMS.map(function (key) { return totals[key].correct; }));
    var winners = SYSTEMS.filter(function (key) { return totals[key].attempts && totals[key].correct === best; });
    return { totals: totals, winners: winners };
  }
  return { limits: limits, defaults: defaults, valid: valid, expected: expected, snapshot: snapshot,
    rank: rank, predict: predict, score: score, aggregate: aggregate, compare: compare };
}());
if (typeof globalThis !== 'undefined') globalThis.RankingCore = RankingCore;
if (typeof module !== 'undefined' && module.exports) module.exports = RankingCore;
