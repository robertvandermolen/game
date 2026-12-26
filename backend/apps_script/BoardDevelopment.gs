/* Board Meeting 2. Every exhibit reads a posted result, a published edition or
 * a recorded decision. The working bank never includes a replay tape, formula
 * name, simulated ballots, a future fixture or a private simulation input. */
var BoardDevelopment = (function () {
  'use strict';
  function season() { return typeof SeasonCore !== 'undefined' ? SeasonCore : require('./Season.gs'); }
  function polls() { return typeof PollCore !== 'undefined' ? PollCore : require('./Poll.gs'); }
  function math() { return typeof RankingCore !== 'undefined' ? RankingCore : require('../../site/assets/rankings.js'); }
  function rates() { return typeof Week2Core !== 'undefined' ? Week2Core : require('./Week2.gs'); }
  function coach() { return typeof CoachCore !== 'undefined' ? CoachCore : require('./Coach.gs'); }
  function copy(x) { return JSON.parse(JSON.stringify(x)); }
  function str(n) { return n == null ? 'Unavailable' : String(n); }
  function signed(n) { return (n > 0 ? '+' : '') + n; }
  function day(round) { return 'Season Day ' + (round * 7); }
  function pct(n, digits) {
    if (!Number.isFinite(n)) return 'Unavailable';
    var places = digits || 1, rounded = Number((100 * n).toFixed(places));
    if (n > 0 && !rounded) return '<' + Math.pow(10, -places) + '%';
    if (n < 1 && rounded === 100) return '>' + (100 - Math.pow(10, -places)) + '%';
    return rounded + '%';
  }
  function table(title, headers, rows) {
    return { title: title, headers: headers, rows: rows.map(function (row) { return row.map(str); }) };
  }
  function chart(type, title, categories, series, format) {
    return { type: type, title: title, categories: categories, format: format || 'integer',
      series: series.map(function (s) { return { name: s[0], values: s[1] }; }) };
  }
  function prep(title, source, task, question, tables) {
    return { title: title, source: source, task: task, question: question, tables: tables };
  }
  function option(id, angle, label, detail, panel, fan) {
    var row = { id: id, angle: angle, label: label, detail: detail, panel: panel };
    if (fan) row.fan = fan;
    return row;
  }
  function ours(g) { return g.homeId === 'student' || g.awayId === 'student'; }
  function opponent(g) { return g.homeId === 'student' ? g.awayId : g.homeId; }
  function points(g) { return g.homeId === 'student' ? g.homeScore : g.awayScore; }
  function allowed(g) { return g.homeId === 'student' ? g.awayScore : g.homeScore; }
  function unitLabel(c) { return c.unit.slice(0,-1); }
  function difference(g) { return points(g) - allowed(g); }
  function result(g) { return (difference(g) > 0 ? 'W ' : difference(g) < 0 ? 'L ' : 'D ') + points(g) + '–' + allowed(g); }
  function record(matches, soccer) {
    var w = 0, l = 0, d = 0;
    matches.forEach(function (g) { if (difference(g) > 0) w++; else if (difference(g) < 0) l++; else d++; });
    return w + '–' + l + (soccer || d ? '–' + d : '');
  }
  function sum(xs, fn) { return xs.reduce(function (total, x) { return total + fn(x); }, 0); }
  function pctSeries(options, key) { return options.map(function (o) { return o[key] * 100; }); }
  function teamRow(rows, id) { return rows.find(function (row) { return row.teamId === id; }); }
  function ownBox(g) { return teamRow(g.boxScores || [], 'student'); }
  function portrait(p, role) {
    return { id: p.id, name: p.name, number: str(p.number), position: p.position, portraitId: p.portraitId || null, role: role };
  }

  // Only the opportunities measured by both engines are eligible. The same
  // role filters, multipliers and numerator terms drive the roster tools.
  var SPORTS = {
    basketball: {
      fields: [['fgm','Field goals'],['fga','Shots'],['threePm','Threes'],['points','Points']],
      rates: [['fgm:fga','Shooting from the floor','Field goals made / attempts'],
        ['threePm:threePa','Shooting from deep','Threes made / attempts']],
      prompt: 'Compare field goals and attempts. How much scoring came from beyond the arc?'
    },
    soccer: {
      fields: [['shots','Shots'],['shotsOnTarget','On target'],['goals','Goals'],['assists','Assists']],
      rates: [['shotsOnTarget:shots','Finding the target','Shots on target / shots'],
        ['goals:shots','Finishing chances','Goals / shots']],
      prompt: 'Compare shots on target with goals. How many shots on target did the keeper face?'
    },
    volleyball: {
      fields: [['kills','Kills'],['attackErrors','Errors'],['attacks','Attempts'],['blocks','Blocks']],
      rates: [['hitting:attacks','Hitting efficiency','(Kills − errors) / attacks'],
        ['kills:attacks','Finishing attacks','Kills / attacks']],
      prompt: 'Compare kills and errors on the available attempts. Which set had the narrowest margin?'
    },
    football: {
      fields: [['passCompletions','Completions'],['passAttempts','Passes'],['passYards','Pass yards'],['passTd','Pass TD']],
      rates: [['passCompletions:passAttempts','Completing passes','Completions / attempts'],
        ['passYards:passAttempts','Yards through the air','Passing yards / pass attempts']],
      prompt: 'Compare completions and passing yards. What changes when you count attempts?'
    },
    baseball: {
      fields: [['hitsAllowed','Hits allowed'],['walksAllowed','Walks'],['outs','Pitching outs'],['strikeouts','Strikeouts']],
      rates: [['whip','Keeping runners off base','(Hits + walks allowed) × 3 / outs'],
        ['battingAverage','Finding hits','Hits / at-bats']],
      prompt: 'Compare hits and walks allowed with pitching outs. Which half-inning changed the margin most?'
    },
    softball: {
      fields: [['hits','Hits'],['ab','At-bats'],['walks','Walks'],['runs','Runs']],
      rates: [['battingAverage','Batting average','Hits / at-bats'],
        ['whip','Keeping runners off base','(Hits + walks allowed) × 3 / outs']],
      prompt: 'Compare hits, walks and runs. Who reached base, and which inning changed the margin most?'
    }
  };
  function boxSources(c, game) {
    var fields = c.spec.fields, ours = ownBox(game);
    if (!ours || !game.boxScores || game.boxScores.length !== 2) return { tables: [], player: null };
    var rows = [ours, teamRow(game.boxScores, opponent(game))];
    var headers = ['Team / player'].concat(fields.map(function (f) { return f[1]; }));
    function cells(stats) { return fields.map(function (f) { return stats[f[0]]; }); }
    var players = ours.players.filter(function (p) {
      if (!p.participated || !cells(p.stats).every(Number.isFinite)) return false;
      if (c.family === 'volleyball') return ['OH','OPP','MB'].indexOf(p.position) >= 0;
      if (c.soccer) return p.position !== 'GK';
      return true;
    }).sort(function (a, b) {
      var key = fields[c.family === 'volleyball' || c.family === 'baseball' ? 2 : c.soccer ? 0 : 1][0];
      return b.stats[key] - a.stats[key];
    }).slice(0, 3);
    c.sources.finalBox = table(game.date + ' · ' + result(game) + ' vs. ' + c.name(opponent(game)) + ' · our players below the totals',
      headers, rows.map(function (b) { return [c.name(b.teamId)].concat(cells(b.totals)); })
        .concat(players.map(function (p) { return [p.name + ' · ' + p.position].concat(cells(p.stats)); })));
    var keys = ['finalBox'], details = game.details || {}, line = details.lineScore;
    if (line || details.sets) {
      var label = line ? 'Inning' : 'Set';
      c.sources.lines = table(game.date + ' · ' + (line ? 'Runs by inning · – means no turn at bat' : 'Points by set'),
        [label, c.name(game.awayId) + ' (away)', c.name(game.homeId) + ' (home)'],
        line ? line.away.map(function (runs, i) { return [i + 1, runs == null ? '–' : runs, line.home[i] == null ? '–' : line.home[i]]; }) :
          details.sets.map(function (pair, i) { return [i + 1, pair[1], pair[0]]; }));
      keys.push('lines');
    }
    return { tables: keys, player: players.length && players[0].name };
  }
  function pooled(games, rate) {
    var stats = {}, keys = rate.numeratorTerms.concat(rate.denominatorTerms).map(function (t) { return t.key; })
      .filter(function (k, i, a) { return a.indexOf(k) === i; });
    if (!games.every(function (g) {
      var box = ownBox(g);
      if (!box) return false;
      var players = box.players.filter(function (p) { return p.participated && rate.positions.indexOf(p.position) !== -1; });
      return players.length && players.every(function (p) {
        return keys.every(function (k) {
          if (!Number.isFinite(p.stats[k])) return false;
          stats[k] = (stats[k] || 0) + p.stats[k];
          return true;
        });
      });
    })) return null;
    var calc = rates().calculate({ position: rate.positions[0], stats: stats }, rate);
    return calc && Number.isFinite(calc.value) ? calc : null;
  }
  function updates(c) {
    var games = c.own, first = games.slice(0, 5), recent = games.slice(5), final = c.final, answer = [];
    var sample = ['Games 1–5', 'Games 6–' + games.length], periods = [first, recent], unit = c.unit;
    var old = record(first, c.soccer), now = record(recent, c.soccer);
    var contrast = sample[0] + ' · ' + old + '   /   ' + sample[1] + ' · ' + now;
    var last = 'Coached final ' + (final.homeId === 'student' ? 'vs. ' : 'at ') + c.name(opponent(final)) + ' · ' + result(final);
    var match = c.soccer || c.family === 'volleyball' ? 'match' : 'game';
    var mean = function (fn) { return periods.map(function (p) { return sum(p, fn) / p.length; }); };
    var box = boxSources(c, final);
    c.sources.results = table('Posted results through ' + final.date + ' · our score first',
      ['Game','Season day','Opponent','Result','Margin (' + unit + ')'], games.map(function (g, i) {
        return [i + 1, g.round * 7, (g.homeId === 'student' ? 'vs. ' : 'at ') + c.name(opponent(g)), result(g), signed(difference(g))];
      }));
    var investigate = prep('Look inside the coached final', 'Game Day → Schedule → Previous games → ' + final.date + ' · ' + c.name(opponent(final)),
      'Find the ' + result(final) + ' result. ' + (box.player ? 'Check both totals and ' + box.player + '’s line. ' + c.spec.prompt :
        'Check both scores and the margin. Individual observations are unavailable here.'),
      'Find one fact missing from the handout. What would you need to know before attributing the result to a single call?',
      ['results'].concat(box.tables));
    function add(id, title, detail, exhibit, note, task, question, extra) {
      answer.push(option(id, id, title, detail, { title: title, subtitle: contrast + '   /   ' + last,
        chart: exhibit, caption: note, prep: [investigate, prep('Explain the change aloud',
          'First meeting → ' + final.date + ' · ' + exhibit.title, task, question, extra || ['results'])] }));
    }
    var baseline = mean(difference);
    add('scoring', 'Scoring before and after the first meeting',
      unit + ' per ' + match + ' · ' + mean(points).map(function (x) { return x.toFixed(1); }).join(' vs. ') + ' scored',
      chart('column', unit + ' per ' + match, sample, [['Scored', mean(points)], ['Allowed', mean(allowed)]], 'decimal1'),
      'Our average ' + unitLabel(c).toLowerCase() + ' differential went from ' + signed(baseline[0].toFixed(1)) + ' to ' + signed(baseline[1].toFixed(1)) + ' per ' + match + '.',
      'Read the scoring and prevention bars for each period. Trace the two heights to total ' + unit.toLowerCase() + ' and games played.',
      'Which side of the score changed more? Which result contributes most to that change?');
    add('margins', 'Margins since the first meeting',
      recent.map(result).join(' · '),
      chart('column', unit + ' scored minus ' + unit.toLowerCase() + ' allowed',
        recent.map(function (g, i) { return 'G' + (6 + i) + ' · ' + c.name(opponent(g)); }),
        [['Margin', recent.map(difference)]]),
      'In the first five we averaged ' + signed(baseline[0].toFixed(1)) + ' per ' + match + '. Since then our average margin is ' + signed(baseline[1].toFixed(1)) + '.',
      'Point to two games. Explain the sign and size of each margin, then compare the games with our opening average.',
      'How much would the story change without the largest margin?');
    var series = games.filter(function (g) { return opponent(g) === opponent(final); });
    if (series.length > 1 && first.indexOf(series[0]) >= 0) {
      add('rematch', 'Our meetings with ' + c.name(opponent(final)), series.map(result).join(' · '),
        chart('column', unit + ' by game · season order', series.map(function (g) { return 'Game ' + (games.indexOf(g) + 1); }),
          [[c.name('student'), series.map(points)], [c.name(opponent(final)), series.map(allowed)]]),
        'All ' + series.length + ' meetings · ' + record(series, c.soccer) + '. Our opening margin against them was ' + signed(difference(series[0])) + '.',
        'Compare ' + series[0].date + ' with ' + final.date + '. Identify both teams’ scores and the change in margin.',
        'How representative are those meetings of the rest of our schedule?');
    }
    var catalog = rates().catalog(c.sport);
    c.spec.rates.forEach(function (item) {
      var rate = catalog.find(function (r) { return r.id === item[0]; });
      if (!rate) return;
      var data = periods.map(function (p) { return pooled(p, rate); });
      if (!data.every(Boolean)) return;
      var key = 'rate' + item[0].replace(':','-');
      c.sources[key] = table(rate.label + ' · ' + rate.positions.join(', ') + ' · ' + item[2],
        ['Period', 'Pooled calculation'], data.map(function (calc, i) { return [sample[i], calc.formula]; }));
      var inputs = data.map(function (d) { return d.numerator + (d.multiplier === 3 ? ' × 3' : '') + ' / ' + d.denominator; });
      var detail = data.map(function (d, i) { return d.display + ' (' + inputs[i] + ')'; }).join(' vs. ');
      var note = item[2] + ' · ' + inputs.join(' then ') + '. Average ' + unit.toLowerCase() + ' scored · ' +
        mean(points).map(function (n) { return n.toFixed(1); }).join(' then ') + ' per ' + match + '.';
      add('production-' + item[0], item[1], detail,
        chart('bar', rate.label, sample, [[rate.statistic, data.map(function (d) { return d.value; })]], rate.format),
        note, 'Read both bars and their samples. Compare ' + inputs.join(' with ') + ' using ' + item[2].toLowerCase() + '.',
        'Would averaging the individual game rates give each opportunity the same weight? What does the score add?', [key, 'results']);
    });
    return answer;
  }

  // Consult the edition named on the saved prediction. In particular the
  // vote published after round 12 was not available to the round 12 model.
  var FACTORS = ['winPct','margin','sos','elo'];
  var LABELS = { winPct: 'Win rate', margin: 'Margin', sos: 'Schedule', elo: 'Elo' };
  function pollKey(e) { return 'edition' + e.number; }
  function pollSource(c, e) {
    var ballot = e.ballot, evidence = ballot.evidence;
    var heading = 'Coaches Poll ' + e.number + ' · ' + day(e.round);
    var source = polls().voteNumber(c.state.poll, e);
    heading += ' · ' + (e.number === source ? 'Our vote' : 'Our vote carried from edition ' + source);
    if (evidence) heading += ' · ' + c.name(ballot.order[0]) + ' · ' + evidence.label + ' · ' +
      evidence.detail.replace(/^(\d+–\d+(?:–\d+)?) · (?=[(\d].* ÷ )/, '$1: ');
    c.sources[pollKey(e)] = table(heading, ['Club','Our vote','Poll rank','Points / 25','Firsts / 5'],
      e.rankings.map(function (r) { return [c.name(r.teamId), ballot.order.indexOf(r.teamId) + 1, r.rank, r.points, r.firstPlaceVotes]; }));
  }
  function scoreLine(c, g) { return c.name(g.awayId) + ' ' + g.awayScore + '–' + g.homeScore + ' ' + c.name(g.homeId); }
  function chances(c, g) {
    return 'Elo win ' + pct(g.awayWin) + ' / ' + pct(g.homeWin) + (c.soccer ? ' · draw ' + pct(g.draw) : '');
  }
  function rankSources(c, entry) {
    var games = entry.score.games, number = entry.before.pollNumber, f = entry.formula;
    var fields = ['Final · away first','Poll ' + number,'Elo',f ? 'Locked system' : 'Our upset pick','Elo win · away / home'];
    if (c.soccer) fields.push('Draw');
    c.sources['picks' + entry.round] = table(day(entry.round) + ' · Round ' + entry.round + ' · Picks before play' +
      (f ? ' · tied ranks give no pick' : ' · no locked system yet'), fields, games.map(function (g) {
        var upset = [g.homeId, g.awayId].indexOf(entry.upsetId) >= 0 ? c.name(entry.upsetId) : '–';
        var values = [scoreLine(c, g), c.name(g.picks.poll), c.name(g.picks.elo), f ? c.name(g.picks.custom) : upset,
          pct(g.awayWin) + ' / ' + pct(g.homeWin)];
        if (c.soccer) values.push(pct(g.draw));
        return values;
      }));
    if (!f) return;
    var rows = math().rank(entry.before, f), total = sum(FACTORS, function (k) { return f[k]; });
    var weights = FACTORS.map(function (k) { return LABELS[k] + ' ' + f[k]; }).join(', ');
    c.sources.formula = table('Locked before Round ' + entry.round + ' · ' + weights + ' · cap ±' + f.cap + ' ' + c.unit.toLowerCase() +
      ' · group scores scaled to 0–100 before weighting',
      ['Team','Record','Win rate','Capped margin / game','Schedule','Elo','Model score','Rank'],
      rows.map(function (r) { return [c.name(r.teamId), r.wins + '–' + r.losses + (c.soccer ? '–' + r.draws : ''),
        pct(r.winPct), r.margin == null ? 'Unavailable' : r.margin.toFixed(2), pct(r.sos), r.elo.toFixed(2), r.score.toFixed(2), r.rank]; }));
    c.sources.contributions = table('Contributions · scaled value × weight / ' + total + ' · before Round ' + entry.round,
      ['Club','Win rate','Margin','Schedule','Elo','Total'], rows.map(function (r) {
        return [c.name(r.teamId)].concat(FACTORS.map(function (k) { return r.contributions[k].toFixed(2); }), [r.score.toFixed(2)]);
      }));
    return rows;
  }
  function ranking(c) {
    var choices = [], history = c.state.gameDay.history;
    var first = history.find(function (h) { return h.round === 11; });
    var locked = history.find(function (h) { return h.round === 12 && h.formula && h.before.throughRound === 11; });
    var original = c.editions.find(function (e) { return e.checkpoint === 'opening'; });
    var latest = c.editions.find(function (e) { return e.checkpoint === 'forecast'; });
    var name = c.name;
    c.editions.forEach(function (e) { if (e.round <= 12) pollSource(c, e); });
    var rows = locked && rankSources(c, locked), f = locked && locked.formula;
    var games = locked ? locked.score.games : [], g = games.find(ours) || games[0];
    var pre = locked && c.editions.find(function (e) { return e.number === locked.before.pollNumber; });
    var frozen = g && 'Round 12 · ' + scoreLine(c, g) + '. ' + (g.picks.custom ?
      'Our system picked ' + name(g.picks.custom) + '.' : 'Our system made no pick.');
    var audit = g && prep('Check the locked prediction', 'Game Day → Round 12 results',
      'On ' + day(locked.round) + ', find ' + name(g.awayId) + ' at ' + name(g.homeId) +
      '. Compare the three picks with the result. Trace one weighted score to the pregame inputs.',
      'Which assumption matters most? What additional matchups would you want before judging the system?',
      ['picks12','formula','contributions']);
    function add(id, angle, label, detail, title, subtitle, exhibit, caption, task, fan) {
      var panel = { title: title, subtitle: subtitle, caption: caption, prep: audit ? [task, audit] : [task] };
      if (exhibit.series) panel.chart = exhibit;
      else panel.tables = [exhibit];
      choices.push(option(id, angle, label, detail, panel, fan));
    }
    function pickTitle(game) {
      if (!game.winnerId) return 'A draw in Round 12';
      if (!game.picks.custom || !game.picks.elo || !game.picks.poll) return 'A missing pick in Round 12';
      if (game.disagree) return 'A split forecast in Round 12';
      return game.picks.custom === game.winnerId ? 'All three picks matched the result' : 'One favorite, three missed picks';
    }
    function pollPrep(e, task, extra) {
      return prep('Reopen Coaches Poll ' + e.number, 'Coaches Poll → Edition ' + e.number + ' · ' + day(e.round), task,
        'What fact outside the handout could challenge the order? Check how much support the first choice received.',
        [pollKey(e)].concat(extra || []));
    }
    if (first && first.upsetId) {
      rankSources(c, first);
      var under = first.upsetId;
      var upset = first.score.games.find(function (match) { return [match.homeId, match.awayId].indexOf(under) >= 0; });
      var then = c.editions.find(function (e) { return e.number === first.before.pollNumber; });
      if (upset && then) {
        var contestants = [upset.awayId, upset.homeId];
        var upsetChart = chart('bar', 'Elo forecast · before Round 11', contestants.map(name).concat(c.soccer ? ['Draw'] : []),
          [['Chance', [upset.awayWin * 100, upset.homeWin * 100].concat(c.soccer ? [upset.draw * 100] : [])]], 'percent1');
        add('upset', 'upset-' + (!upset.winnerId ? 'draw' : upset.winnerId === under ? 'win' : 'loss'),
          'Our upset pick · ' + name(under), 'Round 11 · ' + scoreLine(c, upset) + ' · ' + chances(c, upset),
          'Our Round 11 upset pick',
          'We picked ' + name(under) + '. Poll ' + then.number + ' favored ' + name(upset.picks.poll) +
          '. ' + (upset.picks.elo ? 'Elo favored ' + name(upset.picks.elo) + '.' : 'Elo ranks were tied.'),
          upsetChart, scoreLine(c, upset) + ' · final. The locked system started in Round 12.',
          pollPrep(then, 'Compare both ranks and the Elo chances for ' + name(under) + ' on ' + day(first.round) +
            '. Which system made this an upset pick?', ['picks11']),
          'You backed ' + name(under) + ' before the game. What did you see that made the upset worth picking?');
      }
    }
    if (g && pre) {
      var ids = [g.awayId, g.homeId], labels = ids.map(name), pair = ids.map(function (id) { return teamRow(rows, id); });
      var weight = sum(FACTORS, function (k) { return f[k]; });
      var meaningful = FACTORS.filter(function (k) { return f[k] > 0; }).sort(function (a, b) {
        function gap(k) { return Math.abs(pair[0].contributions[k] - pair[1].contributions[k]); }
        return gap(b) - gap(a);
      });
      var factor = meaningful[0], factorLabel = LABELS[factor];
      var input = factorLabel + ' weight ' + f[factor] + ' / ' + weight;
      games.forEach(function (game) {
        var title = pickTitle(game), sides = [game.awayId, game.homeId], angle = !game.winnerId ? 'draw' :
          !game.picks.custom || !game.picks.elo || !game.picks.poll ? 'no-pick' : game.disagree ? 'split' :
            game.winnerId === game.picks.elo ? 'agreement' : 'upset';
        var ranks = table('Pregame ranks · lower is better · ' + input,
          ['Club', 'Poll ' + pre.number, 'Elo rank', 'Our system', 'Elo win chance'], sides.map(function (id) {
            var row = teamRow(rows,id);
            return [name(id), row.pollRank, row.eloRank, row.rank, pct(id === game.awayId ? game.awayWin : game.homeWin)];
          }));
        var result = scoreLine(c, game), caveat = '';
        if (!game.picks.elo || !game.picks.custom) caveat = 'Tied ranks yield no pick.';
        else if (!game.winnerId) caveat = 'A draw is excluded from pick accuracy.';
        else if (game.disagree) caveat = 'The pregame systems disagreed.';
        add('picks-' + game.id, 'forecast-' + angle, title, result + ' · Poll ' + name(game.picks.poll) + ' · Elo ' + name(game.picks.elo) +
          ' · Locked ' + name(game.picks.custom), title,
          'Round 12 · Poll ' + pre.number + ' pick · ' + name(game.picks.poll) + '   /   Elo · ' + name(game.picks.elo) +
          '   /   Locked system · ' + name(game.picks.custom),
          ranks, 'Final · ' + result + '.' + (c.soccer ? ' Elo draw chance ' + pct(game.draw) + '.' : '') +
            (caveat ? ' ' + caveat : ''),
          pollPrep(pre, 'Find ' + name(game.awayId) + ' and ' + name(game.homeId) + '. Compare their votes and pregame ranks with the final on ' +
            day(locked.round) + '.', ['picks12']),
          'I watched ' + (ours(game) ? 'us play ' + name(opponent(game)) : name(game.awayId) + ' at ' + name(game.homeId)) + '. Would one ' + game.awayScore + '–' + game.homeScore +
          ' result change how we rank them?');
      });
      if (meaningful.length > 1) {
        // Apply just one hypothetical weighting to the same *prior* games.
        // No hypothetical game, score or advance vote is produced or credited.
        var alternative = Object.assign({}, f);
        alternative[factor] = 0;
        var lab = math().rank(locked.before, alternative);
        var oldScores = pair.map(function (row) { return row.score; });
        var newScores = ids.map(function (id) { return teamRow(lab, id).score; });
        if (oldScores.some(function (n, i) { return n.toFixed(1) !== newScores[i].toFixed(1); })) {
          c.sources.testWeight = table('Hypothetical only · same pregame data, zero ' + factorLabel.toLowerCase() + ' weight',
            ['Club','Locked score','Locked rank','Trial score','Trial rank'], pair.map(function (r) {
              var trial = teamRow(lab, r.teamId);
              return [name(r.teamId),r.score.toFixed(2),r.rank,trial.score.toFixed(2),trial.rank];
            }));
          add('weight', 'weight-' + factor, 'Test the ' + factorLabel.toLowerCase() + ' weight',
            input + ' · ' + labels.join(' vs. ') + ' · change one weight', 'How much did ' + factorLabel.toLowerCase() + ' matter?',
            'Before Round 12 · ' + input + '. The hypothetical comparison removes this factor only.',
            chart('column','Ranking score out of 100 · higher is better',labels,
              [['Locked',oldScores],['Hypothetical',newScores]],'decimal1'), frozen,
            pollPrep(pre, 'Compare the original and trial scores for ' + labels.join(' and ') +
              '. Would the order switch, tie or hold?', ['testWeight']),
            'What if we had dropped the ' + factorLabel.toLowerCase() + ' weight? Would that change whom we backed?');
        }
      }
      if (pair.every(function (r) { return Number.isFinite(r.winPct) && Number.isFinite(r.sos); })) {
        var prior = polls().standings(c.teams, c.games.filter(function (game) { return game.round <= locked.before.throughRound; }), c.sport);
        var samples = pair.map(function (r) { return teamRow(prior, r.teamId); });
        c.sources.schedule = table('Through Round 11 · all direct meetings removed from each opponent record, counted once per meeting',
          ['Team','Wins','Draws','Games','Opponent wins','Draws','Games'], samples.map(function (r) {
            return [name(r.teamId), r.wins, r.draws, r.played, r.sos.wins, r.sos.draws, r.sos.played];
          }));
        add('schedule', 'schedule', 'Records versus schedule strength',
          samples.map(function (r) { return name(r.teamId) + ' · ' + pct(r.winPct) + ' / ' + pct(r.sos.value); }).join(' vs. '),
          'Who faced the stronger schedule?',
          'Through Round 11 · opponent records exclude direct meetings.' + (c.soccer ? ' Draws count as half a win.' : '') +
          ' Schedule weight ' + f.sos + ' / ' + weight + '.',
          chart('bar','Pooled win rates before Round 12',labels,[['Team',pctSeries(pair,'winPct')],['Opponents',pctSeries(pair,'sos')]],'percent1'),
          frozen, pollPrep(pre,'Compare the two schedules for ' + labels.join(' and ') +
            '. Count opportunities in each pool before comparing percentages.', ['schedule']),
          'We played ' + name(opponent(g)) + '. How much should their opponents count when we size them up?');
      }
      var common = math().compare([locked.score]).totals, n = common.poll.attempts;
      if (n) {
        add('accuracy','common-sample','Test all three on the same games', n + ' of ' + games.length + ' Round 12 games qualified',
          'How often did the picks hold up?',
          'Round 12 · ' + n + ' of ' + games.length + ' finals had a winner and picks from all three systems. Draws and missing picks are excluded.',
          chart('stacked','Round 12 · ' + n + ' eligible ' + (n === 1 ? 'forecast' : 'forecasts') + ' per system',
            ['Poll ' + pre.number,'Elo','Our system'],[
              ['Correct', [common.poll.correct,common.elo.correct,common.custom.correct]],
              ['Missed', [n - common.poll.correct,n - common.elo.correct,n - common.custom.correct]]
            ]),
          frozen, pollPrep(pre, 'For each Round 12 game, mark a winner only if all three systems made a pick. Check the shared sample of ' + n + '.', ['picks12']),
          'Only ' + n + (n === 1 ? ' game counted' : ' games counted') + ' in that comparison. How much confidence should we put in it?');
      }
    }
    if (original && pre && g) {
      var leader = original.ballot.order[0], top = teamRow(rows,leader);
      add('systems','systems-' + (top.rank === 1 ? 'held' : 'moved'), 'Our first vote and the locked rankings',
        name(leader) + ' · Our No. 1 in Poll 1 · No. ' + top.rank + ' in our system before Round 12',
        'One ballot, three ranking systems',
        'We put ' + name(leader) + ' first in Week 5. Before Round 12, the poll ranked them No. ' + top.pollRank +
          ', Elo No. ' + top.eloRank + ' and our system No. ' + top.rank + '.',
        table('Ranks before Round 12 · 1 is highest', ['Club', 'Our vote', 'Poll ' + pre.number, 'Elo rank', 'Locked rank'],
          rows.map(function (r) { return [name(r.teamId), original.ballot.order.indexOf(r.teamId) + 1, r.pollRank, r.eloRank, r.rank]; })),
        frozen, pollPrep(pre, 'Compare the Week 5 evidence for ' + name(leader) + ' with the three pregame ranks.',
          [pollKey(original)]), 'We backed ' + name(leader) + ' in the first poll. How did the rest of the league look under our formula?');
    }
    if (latest && original && g && polls().voteNumber(c.state.poll, latest) === latest.number) {
      var ballot = latest.ballot, pick = ballot.order[0], winner = latest.rankings[0].teamId;
      add('votes','ballot-' + (pick === winner ? 'match' : 'split'), 'Our two submitted ballots',
        'First choice · ' + name(original.ballot.order[0]) + ' then ' + name(pick) + ' · Poll ' + latest.number + ' chose ' + name(winner),
        'Our first and updated ballots',
        'After Round 12 we put ' + name(pick) + ' first. Poll ' + latest.number + ' placed them No. ' + teamRow(latest.rankings,pick).rank +
          '. Votes earn 5, 4, 3, 2 or 1 point.',
        table('Positions on each ballot · ordered by the updated poll', ['Club', 'Our vote ' + original.number, 'Our vote ' + latest.number,
          'Poll ' + latest.number, 'Points / 25'], latest.rankings.map(function (r) {
          return [name(r.teamId), original.ballot.order.indexOf(r.teamId) + 1, ballot.order.indexOf(r.teamId) + 1, r.rank, r.points];
        })), frozen, pollPrep(latest, 'Read the evidence attached to ' + name(pick) + ' and compare the vote with ' +
          day(original.round) + '. Which result since then puts the strongest pressure on the choice?', [pollKey(original)]),
        'You put ' + name(pick) + ' first. Which result mattered more than the points they got in the poll?');
    }
    return choices;
  }

  // These questions belong to real Week 7 option sets. Avoid converting a
  // conversion rate, a safe advance, or an ace into a chance to win the game.
  function issue(c, call) {
    if (c.continuous) return ['playbook','What did the alternatives change about '+call.metric.toLowerCase()+' in that situation?',
      'Compare the projected outcomes with the next five similar decisions.'];
    var ids = call.options.map(function (o) { return o.id; });
    function has(id) { return ids.indexOf(id) >= 0; }
    var score = call.event.scoreBefore;
    // A modern option can describe a contingency. For example, a coach can
    // send a runner on a single even if the actual play ends in a strikeout.
    // Ask only about the choice available before that outcome.
    if (c.modern) {
      var defense = call.event.side === 1;
      if (c.family === 'basketball') {
        if (has('foul')) return ['clock','How much time was worth trading for two free throws?',
          'Track the clock and points conceded on our next late fouls.'];
        if (defense) return ['pressure','How did the chance of a clean stop compare with the risk of a second shot?',
          'Count turnovers, missed shots and second chances over our next ten defensive possessions.'];
        if (has('wing')) return ['wing','How did a fresh wing change the choice of shot?',
          'Compare shot attempts and points for both wings in their next shifts.'];
        return ['shot','How did the time left affect the value of a three?',
          'Compare makes and attempts inside and outside the arc before our next late possession.'];
      }
      if (c.soccer) {
        if (call.event.isCorner) return defense ?
          ['marking','How did our coverage affect the chance of conceding from this corner?',
            'Count shots and goals allowed on the next five corners.'] :
          ['corner','How did the delivery affect our chance of a goal and our chance of a draw?',
            'Track shots on target and goals from our next five corners.'];
        return defense ?
          ['cover','How much room could we give their attack at that score?',
            'Track shots on target allowed in the next match under similar pressure.'] :
          ['attack','How much counterattack risk could we take at that score?',
            'Compare our shots and the counters we concede on our next ten attacks.'];
      }
      if (c.family === 'volleyball') {
        if (has('power')) return ['serve','How did serve placement change the risks of an ace and a fault?',
          'Count aces, service errors and points won on our next ten serves.'];
        return defense ?
          ['block','How did we balance blocking the first attack with covering a second swing?',
            'Track blocks and points allowed on the next ten opposing attacks.'] :
          ['attack','How did the chance of a first-swing kill compare with winning the rally?',
            'Compare kills and errors per attack over our next two sets.'];
      }
      if (c.family === 'football') {
        if (call.event.tryPoint) return defense ?
          ['deny','How did our coverage affect the chance of giving up two points?',
            'Review the yardage and coverage on the next two conversion attempts we face.'] :
          ['conversion','How did the score affect our conversion choice?',
            'Compare the score gap and time left with the available tries after our next touchdown.'];
        if (defense) return ['coverage','How much yardage could we risk to get a stop?',
          'Compare short gains and first downs allowed on the next ten defensive snaps.'];
        if (has('punt') || has('fieldGoal')) return ['kick','How did a kick compare with keeping the drive alive?',
          'Review field position, yards to go and the score on our next three kicking decisions.'];
        return ['distance','How much was an extra yard worth at this spot on the field?',
          'Track yards gained and first downs on our next ten plays at this distance.'];
      }
      if (has('relief')) return ['bullpen','How did a fresh pitcher compare with keeping the current pitcher?',
        'Compare hits and walks per inning for both pitchers after two more outings.'];
      if (defense) return ['pitch','How did the chance of a walk compare with the risk of an extra-base hit?',
        'Count walks and extra-base hits allowed over the next ten batters.'];
      if (has('send')) return ['tag','If the batter singled, how much was a chance to score worth?',
        'Review the next five singles with a runner on second, including outs and runs scored.'];
      if (has('steal')) return ['advance','What was reaching second worth at the risk of an out?',
        'Track advances and outs on our next five chances with a runner on first.'];
      if (has('drag')) return ['short-game','How did a bunt compare with swinging for extra bases?',
        'Compare chances to reach base on bunts and full swings in the next two games.'];
      return ['power','How did we balance reaching base with a chance at extra bases?',
        'Compare times on base and extra-base hits in our next two games.'];
    }
    if (c.family === 'basketball') {
      if (has('press')) return ['pressure','How much was a possible steal worth if they broke the trap?',
        'Compare steals and points allowed over our next ten defensive possessions.'];
      if (!has('drive')) return ['wing','How did a two from the starter compare with a three from the bench?',
        'Compare both wings’ shot attempts and points on their next shifts.'];
      if (/A two ties/.test(call.situation)) return ['overtime','What was a chance to force overtime worth on the last possession?',
        'Check the two-point and three-point attempts before our next end-of-game call.'];
      return ['shot','How did the score and the clock affect the value of a three?',
        'Compare makes and attempts inside and outside the arc before our next late possession.'];
    }
    if (c.soccer) {
      if (has('near')) return ['corner','Which delivery offered the best chance of a goal, and how did that change the draw chance?',
        'Track shots on target and goals from our next five corners.'];
      if (score[0] === score[1]) return ['draw','Was an extra runner worth the risk of giving up a draw?',
        'Count our shots and the counters we concede in the next tied match.'];
      return ['shape','How would an extra runner affect the chance of a goal at either end?',
        'Track shots on target for both sides the next time we change shape.'];
    }
    if (c.family === 'volleyball') {
      if (has('power')) return ['serve','What did the extra pace buy us in aces, and what did it risk in faults?',
        'Count aces and faults over the next ten serves of each type.'];
      return [has('fresh') ? 'substitution' : 'attack','How did the risk of an error compare with the chance to finish the rally?',
        'Compare kills and errors per attack in the next two sets.'];
    }
    if (c.family === 'football') {
      if (has('extra')) return ['conversion','How did the score change the value of the extra point versus two?',
        'Before the next try, compare the score gap and time left with our conversion rates.'];
      if (has('punt')) return ['field-position','What field position would make a punt worth giving up a chance to convert?',
        'Compare distance to go and starting field position on the next three fourth downs.'];
      if (has('fieldGoal')) return ['kick','How much was a shot at three worth against keeping the drive alive?',
        'Check kick distance and yards to go on our next fourth down in range.'];
      return ['distance','What was an extra yard worth beyond the first-down marker?',
        'Compare yards gained and first downs on our next ten plays at this distance.'];
    }
    if (has('relief')) return ['bullpen','Which pitcher was more likely to give up a walk with the bases empty?',
      'Compare hits and walks per inning for both pitchers after two more outings.'];
    if (has('send')) return ['tag','Was a shot at a run worth risking an out at the plate?',
      'Review the next five singles with a runner on second, including outs and runs scored.'];
    if (has('steal')) return ['advance',has('bunt') ? 'Would a bunt have been worth an out to move the runner?' :
      'With two outs, what was getting to second worth against the risk of ending the inning?',
      'Track advances and outs on the next five chances with a runner on first.'];
    return ['power','With two outs, what was an extra base worth against a better chance of a hit?',
      'Compare hits and extra bases per at-bat in our next two games.'];
  }
  function situation(c, call) {
    if (c.continuous) return call.event.period+' · '+call.event.clock+' · '+call.event.scoreBefore.join('–');
    var e = call.event, p = e.period.toLowerCase(), score = e.scoreBefore.join('–');
    if (c.family === 'volleyball') return e.period + ' · points ' + score + ' · sets ' + e.clock;
    if (e.bases) {
      var positions = e.bases.map(function (id, i) { return id && ['1st','2nd','3rd'][i]; }).filter(Boolean);
      return e.period.replace('BOT ', 'Bottom ').replace('TOP ', 'Top ') + ' · ' + e.outs + (e.outs === 1 ? ' out' : ' outs') +
        ' · ' + (positions.length ? 'on ' + positions.join(' + ') : 'bases empty') + ' · ' + score;
    }
    if (c.family === 'football') {
      var spot = e.tryPoint || call.options.some(function (o) { return o.id === 'extra'; }) ? 'try from the 3' :
        e.down + ['', 'st', 'nd', 'rd', 'th'][e.down] + ' & ' + (e.toGo === e.yard ? 'goal' : e.toGo) + ' · ' + call.contextValue;
      return (/^ot/.test(p) ? e.period : p + ' quarter') + ' · ' + e.clock + ' · ' + spot + ' · ' + score;
    }
    if (/^ot/.test(p)) return e.period + ' · ' + e.clock + ' left · ' + score;
    return p + (c.sport === 'womens-basketball' ? ' quarter' : ' half') + ' · ' + e.clock + ' left · ' + score;
  }
  function model(c, win, draw) {
    return pct(win) + ' win' + (c.soccer ? ', ' + pct(draw) + ' draw' : '');
  }
  function playOutcome(c, call) {
    // Jersey numbers repeat across clubs. Clarify who took the shot or
    // fielded the ball while preserving the archive text in the evidence.
    var text = call.outcome;
    if (c.modern) return text;
    if (c.family === 'basketball' && call.event.side === 1 && text.indexOf('steals') < 0) return 'Their ' + text;
    if (c.soccer && text.indexOf('gathers') >= 0) return 'Their keeper ' + text;
    if (call.event.bases && call.event.side === 1) return 'Their batter ' + text;
    if (c.family === 'volleyball' && text.indexOf('shuts down') >= 0) return 'Their ' + text;
    return text;
  }
  function immediateLabel(option) {
    var compact = { hold:'Safe at third', swing:'Runner advances', bunt:'Advance on bunt', steal:'Safe at second',
      press:'Steal or miss', zone:'Steal or miss', send:'Score a run' };
    return compact[option.id] || option.branches.filter(function (b) { return b.success; }).map(function (b) { return b.label; }).join(' or ');
  }
  function fanQuestion(c, call, selected, concern) {
    var score = call.event.scoreBefore.join('–'), lead = 'At ' + score + ', ';
    var play = selected.id;
    if (c.modern) return lead + concern.replace(/^./,function (s) { return s.toLowerCase(); });
    if (c.family === 'volleyball') {
      lead = 'At ' + score + ' in ' + call.event.period.toLowerCase() + ', ';
      if (play === 'serve') return lead + 'why float it in? Was a jump serve really that risky?';
      if (play === 'power') return lead + 'was an ace worth the chance of serving it out?';
    }
    if (c.soccer && call.event.isCorner) {
      return lead + 'why aim for the ' + selected.label.toLowerCase() + '? What would another target do to our chances of a draw?';
    }
    if (play === 'press') return lead + 'why gamble on a steal? What if their guard gets through the trap?';
    if (play === 'zone') return lead + 'why give their guard a look from three instead of trapping the ball?';
    if (play === 'punt') return lead + 'why give the ball back? How much field position was that punt worth?';
    if (play === 'send') return lead + 'why send that runner home? What were our chances with a runner on third?';
    if (play === 'hold') return lead + 'why stop at third? How good was our shot at beating the throw?';
    if (play === 'steal') return lead + 'why risk an out trying to steal second instead of letting the batter swing?';
    return lead + concern.replace(/^./,function (s) { return s.toLowerCase(); });
  }
  function objection(call, selected, other, fallback) {
    var lead = call.event.scoreBefore.join('–'), played = selected.label, reserve = other.label;
    if (call.afterWin - call.win > 0.001 && other.win - selected.win > 0.001) {
      return 'Our chances went up after “' + played + '.” Why pick it at ' + lead + ' when “' + reserve + '” had the higher win estimate?';
    }
    if (call.win - call.afterWin > 0.001 && selected.win >= other.win) {
      return 'I saw our win chance fall from ' + pct(call.win) + ' to ' + pct(call.afterWin) + '. Would you still take “' + played + '” over “' + reserve + '”?';
    }
    return fallback;
  }
  function diagram(c, call, selected) {
    var e = call.event, active = {};
    ['side','active','bases','batterId','callIndex','clock','defenderId','hit','isCorner','passerId','playerId',
      'scoreBefore','targets','yard','toGo','down','outs','route','server','receiver','tryPoint'].forEach(function (k) {
      if (e[k] !== undefined) active[k] = e[k];
    });
    var selection = { play: selected.play, playerId: selected.playerId };
    if (c.modern) {
      selection.side = selected.side;
      if (selected.gain !== undefined) selection.gain = selected.gain;
    }
    return { sportKey: c.sport, teams: c.clubs.map(function (t) {
      return { name: t.name, nickname: t.nickname, primaryColor: t.primaryColor, secondaryColor: t.secondaryColor };
    }), players: c.rosters.map(function (rows, side) {
      return rows.filter(function (p) { return active.active[side].indexOf(p.id) >= 0 || selected.playerId === p.id ||
        (e.bases || []).indexOf(p.id) >= 0; }).map(function (p) { return { id: p.id, number: p.number }; });
    }), home: c.state.coach.game.home, event: active, selection: selection };
  }
  function rehearsal(c, key, call, picked, problem, index, context) {
    var source = 'Coaching Review → Replay call ' + (index + 1) + ' · ' + c.final.date + ' vs. ' + c.name(opponent(c.final));
    var stage = key + 'Stage', facts = key + 'Facts', risks = key + 'Risks';
    var kinds = ['Point in time','Win estimate'].concat(c.soccer ? ['Draw','Loss'] : []);
    function odds(w, d) { return [pct(w, 2)].concat(c.soccer ? [pct(d, 2),pct(Math.max(0, 1 - w - d), 2)] : []); }
    c.sources[stage] = table(context + ' · our score first · ' + call.situation + ' ' + call.contextLabel + ' · ' + call.contextValue,
      kinds, [['Before play'].concat(odds(call.win, call.draw)),
        ['Forecast · ' + picked.label].concat(odds(picked.win, picked.draw)),
        ['After play · ' + call.outcome].concat(odds(call.afterWin, call.afterDraw))]);
    var branchRows = [];
    c.sources[facts] = table('Before play · estimates for each option · only ' + picked.label + ' was played',
      ['Call','Player',call.metric].concat(kinds.slice(1)), call.options.map(function (o) {
        var player = c.rosters[o.side].find(function (p) { return p.id === o.playerId; });
        o.branches.forEach(function (b) {
          branchRows.push([o.label, b.label, o.display ? 'Fixed' : pct(b.chance, 2)].concat(odds(b.win,b.draw)));
        });
        return [o.label, player ? '#' + player.number + ' ' + player.name : c.continuous ? 'Team' : 'Unavailable',o.display || pct(o.chance, 2)].concat(odds(o.win,o.draw));
      }));
    c.sources[risks] = table('Before play · win estimates conditional on each possible outcome',
      ['Call','If this happened','Event chance'].concat(kinds.slice(1)), branchRows);
    var cue = prep((key === 'defend' ? 'Defend' : 'Reconsider') + ' call ' + (index + 1) + ' · ' + picked.label, source,
      'Pause at ' + context + '. Compare ' + picked.label + ' with another play before checking the result. ' + problem[1],
      'Which branch mattered most? Weigh its chance against the win estimate if it happened. What could change your view before a similar call?',
      [stage, facts, risks]);
    cue.replay = { gameId: c.state.coach.gameId, eventIndex: call.eventIndex };
    return cue;
  }
  function callOptions(c, key) {
    var choices = [], defend = key === 'defend', saved = c.state.coach;
    var index = saved.review[key], call = saved.game.calls[index], options = call.options;
    var selected = options.find(function (o) { return o.id === call.selection; });
    var player = c.rosters[selected.side].find(function (p) { return p.id === selected.playerId; });
    var context = situation(c, call), problem = issue(c, call);
    var cue = rehearsal(c, key, call, selected, problem, index, context);
    var label = (defend ? 'Defend' : 'Reconsider') + ' · Call ' + (index + 1) + ' · ' + selected.label;
    var subtitle = context + ' · Before play ' + model(c,call.win,call.draw) + (player ? ' · #' + player.number + ' ' + player.name : '');
    var outcome = playOutcome(c,call) + ' After play ' + model(c,call.afterWin,call.afterDraw) + '. Final · ' + result(c.final) + '.';
    var names = options.map(function (o) { return o.label; });
    var fan = fanQuestion(c,call,selected,problem[1]);
    var compare = !selected.display && ['Play success','Play succeeds','Convert or kick'].indexOf(call.metric) < 0;
    var metric = {'Chance of a stop':'Stop','Chance to make':'Make','Chance of a goal':'Goal','Chance of an ace':'Ace',
      'Kill chance':'Kill','Chance to convert':'Convert','Chance of a hit':'Hit','Chance of an out':'Out',
      'Runner stays safe':'Safe','Reach second':'To second','Clean stop':'Stop','Score':'Score',
      'Score a goal':'Goal','Prevent a goal':'Stop','Win the point':'Point','Deny conversion':'Stop',
      'Convert':'Convert','Stop or short gain':'Stop or short gain','Reach base':'Reach','Record an out':'Out',
      'Reach without a tag':'Reach safely'}[call.metric] || (c.continuous ? call.metric : 'Success');
    function offer(id, title, detail, exhibit, extra, question, concern) {
      var panel = { title: label, subtitle: subtitle, caption: (extra ? extra + ' ' : '') + outcome,
        prep: [Object.assign({}, cue, { question: question + ' What evidence would change your plan?' })] };
      if (exhibit.series) panel.chart = exhibit;
      else panel.tables = [exhibit];
      if (defend && player && selected.side === 0) panel.portraits = [portrait(player, selected.label)];
      if (!defend && !c.continuous) panel.diagram = diagram(c,call,selected);
      choices.push(option(id, problem[0] + '-' + id, title, detail, panel, concern || fan));
    }
    var predicted = options.map(function (o) { return pct(o.win,2); }).join(' / ');
    var summary = names.join(' / ') + ' · ' + predicted;
    var winTitle = 'Projected win chance by play';
    var ranges = options.map(function (o) {
      var wins = o.branches.map(function (b) { return b.win; });
      return [Math.min.apply(null, wins), Math.max.apply(null, wins)];
    });
    if (defend) {
      var alternate = options.filter(function (o) { return o.id !== selected.id; }).sort(function (a,b) { return b.win - a.win; })[0];
      if (compare) {
        offer('immediate',call.metric, names.join(' / ') + ' · ' + options.map(function (o) { return pct(o.chance); }).join(' / '),
          chart('bar',call.metric + ' · before the play', names,[['Event chance',pctSeries(options,'chance')]],'percent1'),
          'Projected ' + model(c,selected.win,selected.draw) + '.',
          'Which play had the higher immediate chance? Does the same ordering hold for projected wins?');
      }
      offer('forecast', c.soccer ? 'Winning or drawing' : winTitle, summary,
        chart('bar',c.soccer ? 'Projected wins and draws by play' : winTitle,names,
          [['Win',pctSeries(options,'win')]].concat(c.soccer ? [['Draw',pctSeries(options,'draw')]] : []),'percent1'), '',
        'Point to the chance before the decision and the estimate for each option. What was known before the result?',
        objection(call,selected,alternate,fan));
      var changes = options.map(function (o) { return 100 * (o.win - call.win); });
      if (Math.max.apply(null,changes) - Math.min.apply(null,changes) > 0.1) {
        offer('change','Expected change in win chance', names.join(' / ') + ' · ' +
          changes.map(function (x) { return signed(Number(x.toFixed(2))); }).join(' / ') + ' percentage points',
          chart('column','Projected change in win chance · percentage points',names,
            [['Change',changes]],'decimal2'),
          'Projected ' + model(c,selected.win,selected.draw) + '.',
          'Trace the change from the original estimate to the chosen forecast. How does that compare with the actual change after the play?');
      }
      if (!c.soccer && ranges.some(function (r) { return pct(r[0]) !== pct(r[1]); })) {
        offer('branches','How wide was the range?',selected.label + ' · conditional win estimates ' +
          ranges[options.indexOf(selected)].map(function (n) { return pct(n,2); }).join(' to '),
          chart('column','Win chance across modeled outcomes', names,
            [['Lowest',ranges.map(function (r) { return 100 * r[0]; })],['Highest',ranges.map(function (r) { return 100 * r[1]; })]],'percent1'),
          'Projected ' + pct(selected.win) + ' win.', 'Which branch produced each extreme? How likely was it?');
      }
    } else {
      var heading = ['Option'].concat(compare ? [metric] : []).concat(c.soccer ? ['Win','Draw','Loss'] : ['Win']);
      var rows = options.map(function (o) {
        return [o.label].concat(compare ? [pct(o.chance,2)] : []).concat([pct(o.win,2)]).concat(c.soccer ?
          [pct(o.draw,2),pct(Math.max(0,1-o.win-o.draw),2)] : []);
      });
      offer('forecast', 'Compare all projections',summary,table('Before play · projected chances by option',heading,rows),'',
        'What argument could someone make for the other play using only the pre-call evidence?');
      options.forEach(function (other) {
        if (other.id === selected.id) return;
        var pair = [selected,other];
        var immediate = pair.map(function (o) {
          if (c.continuous) return o.display || call.metric;
          if (!c.modern) return immediateLabel(o);
          if (compare) return call.metric;
          if (o.play === 'punt') return 'Punt ' + o.gain + ' yd';
          if (o.play === 'fieldGoal') return 'Field goal';
          return 'Gain ≥ ' + o.gain + ' yd';
        });
        var cells = pair.map(function (o, i) {
          return [o.label,immediate[i],o.display ? 'Fixed' : pct(o.chance,2),pct(o.win,2)].concat(c.soccer ? [pct(o.draw,2)] : []);
        });
        var headers = ['Play','Immediate event','Chance','Win'].concat(c.soccer ? ['Draw'] : []);
        offer('compare-' + other.id,'Weigh ' + other.label,selected.label + ' vs. ' + other.label + ' · win estimates ' +
          pct(selected.win,2) + ' / ' + pct(other.win,2),
          table('Played and unplayed options · pre-call estimates', headers, cells),'',
          'Where does ' + other.label + ' change the tradeoff? Which forecast is most sensitive to the assumptions?',
          objection(call,selected,other,fan));
      });
    }
    return choices;
  }
  function plans(c, reconsider) {
    var review = c.state.coach.review, call = c.state.coach.game.calls[review.reconsider];
    var result = [], next = issue(c, call)[2];
    reconsider.forEach(function (choice) {
      call.options.forEach(function (o) {
        var keep = o.id === call.selection;
        if (choice.id !== 'forecast' && !keep && choice.id !== 'compare-' + o.id) return;
        var view = (keep ? 'Keep' : 'Switch to') + ' “' + o.label + '”';
        result.push({ id: choice.id + '-' + o.id, angle: keep ? 'retain' : 'change-' + o.id, dependsOn: choice.id,
          label: view, detail: next, text: 'Today I’d ' + (keep ? 'keep' : 'choose') + ' “' + o.label + '.” ' +
            (next.indexOf('Before') === 0 ? next.replace(', compare', ', we’ll compare') : 'We’ll ' + next.charAt(0).toLowerCase() + next.slice(1)) });
      });
    });
    return result;
  }

  // Freeze the graph once, independently of both the recording and the
  // evidence choices. Point 0 is the published pregame estimate. Each
  // subsequent point is the estimate after that numbered event.
  function filmGraph(c, clip, number) {
    var saved = c.state.coach, tape = saved.game.tape;
    if (!tape.length) return null;
    var prediction = saved.forecast.predictions.find(function (p) { return p.id === saved.gameId; });
    var win = saved.game.home === 0 ? prediction.homeWin : prediction.awayWin;
    return { win: [win].concat(tape.map(function (r) { return r.win; })),
      draw: c.soccer ? [prediction.draw].concat(tape.map(function (r) { return r.draw; })) : null,
      marker: clip.anchor === null ? null : clip.anchor + 1, number: number };
  }
  function filmFacts(c, clip) {
    var score = clip.score.join('–');
    if (clip.origin === 'totals') return 'Team totals · Final ' + score + ' · ' + clip.outcome;
    var caller = clip.owner === 'staff' ? 'Staff call' : 'Your call';
    var context = clip.context.replace(/^You pitch\b/,'Pitching').replace(/^You bat\b/,'Batting').replace(/^You field\b/,'Fielding');
    var sameName = c.clubs[0].nickname.toLowerCase() === c.clubs[1].nickname.toLowerCase();
    var us = !sameName ? 'us' : c.final.homeId === 'student' ? 'home' : 'away';
    return [clip.phase, score + ' before play (' + us + ' first)', context, caller + ' · ' + clip.action]
      .filter(Boolean).join(' · ') + '. ' + clip.outcome;
  }
  function frequency(clip) {
    if (!(clip.n > 0 && clip.total >= clip.n)) return '';
    return 'Our coaching team chose “' + clip.action + '” on ' + clip.n + ' of ' + clip.total +
      ' matching opportunities. This counts calls by the head coach and staff, regardless of outcome.';
  }
  function filmCue(c, clip, number, task, question) {
    var saved = c.state.coach, totals = clip.origin === 'totals';
    var label = totals ? 'Team totals' : 'Clip ' + number + ' · ' + clip.phase;
    var source = 'Week 7 → Film Room → ' + label + ' · ' + c.final.date + ' vs. ' + c.name(opponent(c.final));
    var sources = [table(label, ['Evidence','Game detail'], [
      ['Situation',filmFacts(c, clip)], ['Practice',clip.drill], ['Technique',clip.help]
    ])];
    if (totals) {
      if (c.sources.finalBox) sources.push('finalBox');
    } else {
      var after = saved.game.tape[clip.anchor];
      var headers = ['Game estimate','Win'].concat(c.soccer ? ['Draw'] : []);
      function row(label, point) { return [label,pct(point.win,2)].concat(c.soccer ? [pct(point.draw,2)] : []); }
      sources.push(table('Estimated final result at this point', headers,
        [row('Before this call',clip),row('After this play',after)]));
      if (clip.options.length) sources.push(table(
        (clip.origin === 'reconstructed' ? 'Reconstructed estimates from the replay' : 'Recorded estimates') +
          ' · only “' + clip.action + '” was played',
        ['Play','Immediate target','Chance'], clip.options.map(function (o) {
          return [o.label, o.target || clip.metric, o.display || pct(o.chance,2)];
        })));
      if (frequency(clip)) sources.push(table('Calls by you and staff · matching options and targets',
        ['Play','Times called','Opportunities'], [[clip.action,clip.n,clip.total]]));
    }
    var cue = prep(label + ' · ' + clip.title, source, task, question, sources);
    if (!totals) cue.replay = {gameId:saved.gameId, eventIndex:clip.anchor,
      start:clip.start, end:clip.end, clipId:clip.id};
    return cue;
  }
  function filmPanels(c, bank) {
    var saved = c.state.coach, review = saved.review;
    var clip = review.clips.find(function (item) { return item.id === review.clipId; });
    var number = review.clips.indexOf(clip) + 1, totals = clip.origin === 'totals';
    var emphasis = clip.emphases.find(function (item) { return item.id === review.emphasisId; });
    var final = 'Final vs. ' + c.name(opponent(c.final)) + ' · ' + result(c.final);
    var evidence = [], alternatives = [];
    bank.variant = 'film-v1';
    bank.practice = review.minutes + ' minutes · ' + clip.drill + ' · ' + emphasis.label;
    bank.timeline = filmGraph(c, clip, number);
    var visual = bank.timeline, title = totals ? 'Team totals' : 'Clip ' + number + ' · ' + clip.title;
    var read = visual ? 'Read game progress from pregame through each play. The vertical axis shows our win probability' +
      (c.soccer ? ' and draw probability separately' : '') + '. ' +
      (totals ? 'The plan uses totals, so no play is marked.' : 'The marker shows the estimate just after play ' + visual.marker + '.') :
      'Compare the final scores with the team totals.';
    var credited;
    if (!totals) {
      // Only show a roster portrait for an observed contribution to the
      // marked play. Floor time and participation do not identify an actor.
      var delta = saved.game.tape[clip.anchor].deltas.find(function (entry) {
        return entry[0] === 0 && Object.keys(entry[2]).some(function (key) {
          return !/^(gp|minutes|snaps|sets|passBlockSnaps)$/.test(key) && entry[2][key];
        });
      });
      var player = delta && c.rosters[0].find(function (p) { return p.id === delta[1]; });
      if (player) {
        credited = portrait(player,player.positionLabel || player.position);
        if (/^c-/.test(player.id)) credited.number = str(c.rosters[0].indexOf(player)+1);
      }
    }
    function support(id, label, fact, question) {
      var panel = {title:title, subtitle:filmFacts(c,clip), caption:fact,
        prep:[filmCue(c,clip,number,read,question)]};
      if (credited) panel.portraits = [credited];
      if (!visual) panel.tables = [table('Final score',['Us',c.name(opponent(c.final))], [clip.score])];
      evidence.push(option(id,id,label,fact,panel,question));
    }
    if (totals) {
      support('score','Final score',final,'What does the final score leave out about our practice priority?');
      support('record','Season record', 'Our record through this final was ' + record(c.own,c.soccer) + '.',
        'Which team total helps explain where we should spend 30 minutes?');
    } else {
      var after = saved.game.tape[clip.anchor];
      support('context','Game situation', final + '. Before this call · ' + model(c,clip.win,clip.draw) +
        '. After the play · ' + model(c,after.win,after.draw) + '.',
        'What does the ' + clip.score.join('–') + ' score in clip ' + number + ' tell us that the final alone cannot?');
      if (frequency(clip)) support('calls','How often we used this play',frequency(clip),
        'We called ‘' + clip.action + '’ ' + clip.n + ' of ' + clip.total + ' times here. What else would tell us how well it worked?');
      else support('result','Score and final',final + '. The marker follows “' + clip.action + '”.',
        'Why did “' + clip.action + '” deserve practice time in this game?');
    }

    // Use a common scale only when the recording supports one immediate
    // target. Otherwise chart calls, or show a factual box-score comparison.
    function exhibit(panel) {
      if (clip.comparable && clip.options.length >= 2 && clip.options.every(function (o) {
        return !o.display && Number.isFinite(o.chance);
      })) {
        panel.chart = chart('bar','Clip ' + number + ' · ' + clip.metric + ' · ' +
          (clip.origin === 'reconstructed' ? 'reconstructed estimates' : 'pre-play estimates'),
          clip.options.map(function (o) { return o.label; }), [['Chance',pctSeries(clip.options,'chance')]],'percent1');
        panel.caption = 'Only “' + clip.action + '” was played. ' + emphasis.detail;
      } else if (frequency(clip)) {
        panel.chart = chart('bar','Clip ' + number + ' · Calls by you and staff · ' + clip.total + ' matching opportunities',
          [clip.action,'Other choices'],[['Times called',[clip.n,clip.total - clip.n]]]);
        panel.caption = 'The bars count choices, regardless of outcome. ' + emphasis.detail;
      } else {
        panel.tables = [table('Coached final · ' + c.unit, ['Us',c.name(opponent(c.final))],
          [[points(c.final),allowed(c.final)]])];
        panel.caption = emphasis.detail;
      }
    }
    function competing(other, index) {
      var name = 'Clip ' + (index+1) + ' · ' + other.drill;
      var question = clip.drill === other.drill ?
        'For ‘' + clip.drill + '’, why rehearse clip ' + number + ' instead of clip ' + (index+1) + '?' :
        'Why spend 30 minutes on ‘' + clip.drill + '’ instead of ‘' + other.drill + '’ from clip ' + (index+1) + '?';
      var panel = {title:'Practice · ' + clip.drill, subtitle:'Alternative · ' + name + '. ' + filmFacts(c,other),
        prep:[filmCue(c,other,index+1,'Compare this sequence with “' + clip.title + '”. Describe what the team would rehearse in each drill.', question)]};
      exhibit(panel);
      alternatives.push(option(other.id,other.skill,name,filmFacts(c,other),panel,question));
    }
    review.clips.forEach(function (other,index) { if (other.id !== clip.id) competing(other,index); });
    if (!alternatives.length) {
      // With only one reliable situation, weigh a different emphasis using
      // the recorded final. Never promote a second clip or invent a call.
      clip.emphases.forEach(function (other) {
        if (other.id === emphasis.id) return;
        var question = 'Why devote the session to ‘' + emphasis.label + '’ instead of ‘' + other.label + '’?';
        var panel = {title:'Practice · ' + clip.drill, subtitle:'Another emphasis · ' + other.label + '. ' + other.detail,
          prep:[prep('Compare two ways to run this drill',final + ' · Team totals',
            'Use one team total to explain your choice. Consider what a different emphasis would change.',
            question,c.sources.finalBox ? ['finalBox'] : ['results'])]};
        exhibit(panel);
        alternatives.push(option('emphasis-' + other.id,other.id,other.label,other.detail,panel,question));
      });
      // A positive opportunity count in the official box can support a
      // second real drill. No comparison to an unobserved rate is implied.
      var box = ownBox(c.final), family = /^(softball|baseball)$/.test(c.family) ? 'diamond' : c.family;
      var candidates = {
        diamond:[['pitch','pitches','pitches'],['bat','ab','at-bats']],
        basketball:[['putback','offensiveRebounds','offensive rebounds'],['shot','fga','shots from the field'],['handle','turnovers','turnovers']],
        soccer:[['keeper','shotsFaced','shots faced'],['pass','passAttempts','pass attempts'],['finish','shots','shots']],
        volleyball:[['serve','serves','serves'],['attack','attacks','attacks'],['receive','receptions','receptions']],
        football:[['snap','rushAttempts','rushing attempts'],['read','passAttempts','pass attempts'],['stop','tackles','tackles']]
      }[family];
      var source = box && candidates.find(function (row) {
        var n = box.totals[row[1]];
        return clip.skill !== family + '-' + row[0] && Number.isSafeInteger(n) && n > 0;
      });
      if (source) {
        var catalog = typeof FilmRoom !== 'undefined' ? FilmRoom : require('./FilmRoom.gs');
        var skill = family + '-' + source[0], drill = catalog.drill(skill), n = box.totals[source[1]];
        var fact = 'Team totals · ' + source[2] + ' · ' + n;
        var question = 'Why spend 30 minutes on ‘' + clip.drill + '’ instead of ‘' + drill + '’?';
        var panel = {title:'Practice · ' + clip.drill, subtitle:'Alternative · ' + drill + '. ' + fact,
          prep:[prep('A competing drill · ' + drill,final + ' · Team totals',
            'Compare the recorded total with the evidence for the scheduled practice.',question,
            [table('Coached final',['Team',source[2]],[[c.name('student'),n]])])]};
        exhibit(panel);
        alternatives.push(option('totals-' + skill,skill,drill,fact,panel,question));
      }
    }
    bank.groups.push({key:'film', label:totals ? 'Team totals' : 'Game film', options:evidence},
      {key:'tradeoff',label:'Practice tradeoff',options:alternatives});
  }
  function build(state, league) {
    if (!state || !league || !state.season || !state.poll || !state.gameDay || !coach().complete(state.coach)) return null;
    var end = state.coach.history[0].round;
    var segments = state.poll.segments.filter(function (part) { return part.throughRound <= end; });
    if (!segments.length) return null;
    var view = season().extendedHistory(Object.assign({}, league, { season: state.season }), segments);
    var games = view.games.filter(function (g) { return g.round <= end; });
    var own = games.filter(ours), final = own[own.length - 1];
    if (own.length <= 5 || !final || final.id !== state.coach.gameId) return null;
    var opponents = league.opponents;
    function club(id) { return opponents.find(function (t) { return t.id === id; }); }
    var nickname = league.roster[0].team.nickname;
    if (nickname.length > 16 || opponents.some(function (t) { return t.homeCity.toLowerCase() === nickname.toLowerCase(); })) nickname = 'our team';
    function name(id) { return id === 'student' ? nickname : !id ? 'No pick' : club(id).homeCity; }
    var standing = teamRow(polls().standings(view.teams,games,league.sportKey), 'student');
    var soccer = /soccer$/.test(league.sportKey), family = league.sportKey.replace(/^(mens|womens)-/, '');
    var c = { state: state, games: games, own: own, final: final, family: family, soccer: soccer,
      modern: state.coach.game.version >= 2, continuous: state.coach.game.version === 3,
      sport: league.sportKey, spec: SPORTS[family], unit: math().limits(league.sportKey).unit.replace(/^./,function (s) { return s.toUpperCase(); }),
      name: name, teams: view.teams, clubs: [league.roster[0].team,club(opponent(final))],
      rosters: [league.roster,club(opponent(final)).roster], sources: {},
      editions: state.poll.editions.filter(function (e) { return e.round <= end; }) };
    var bank = {
      metrics: [{ label: soccer ? 'Overall W–L–D' : 'Overall record', value: record(own,soccer) },
        { label: 'Games 6–' + own.length, value: record(own.slice(5),soccer) },
        { label: unitLabel(c) + ' differential', value: str(signed(sum(own,difference))) },
        { label: 'Standings · ' + final.date, value: 'No. ' + standing.rank }],
      groups: [{ key: 'team', label: 'Since Meeting 1', options: updates(c) },
        { key: 'ranking', label: 'Rankings and predictions', options: ranking(c) }],
      sources: c.sources
    };
    if (state.coach.review.version === 'film-v1') filmPanels(c,bank);
    else {
      var reconsider = callOptions(c,'reconsider');
      bank.groups.push(
        { key: 'defend', label: 'Defend · Call ' + (state.coach.review.defend + 1), options: callOptions(c,'defend') },
        { key: 'reconsider', label: 'Reconsider · Call ' + (state.coach.review.reconsider + 1), options: reconsider },
        { key: 'plan', label: 'What would you do today?', options: plans(c,reconsider) });
    }
    return copy(bank);
  }
  return { build: build };
}());
if (typeof module !== 'undefined' && module.exports) module.exports = BoardDevelopment;
