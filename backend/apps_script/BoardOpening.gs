/* Board Meeting 1. Read only the opening segment and the original coaching
 * submission. All student choices refer to these exhibits by ID. */
var BoardOpening = (function () {
  'use strict';
  function season() { return typeof SeasonCore !== 'undefined' ? SeasonCore : require('./Season.gs'); }
  function week2() { return typeof Week2Core !== 'undefined' ? Week2Core : require('./Week2.gs'); }
  function byId(list, id) { return list.find(function (p) { return p.id === id; }); }
  function sum(xs) { return xs.reduce(function (n, x) { return n + x; }, 0); }
  function signed(n) { return (n > 0 ? '+' : '') + n; }
  function money(n, code) {
    return (code === 'USD' ? '$' : code + ' ') + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function cap(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  function counts(n, unit) {
    return n + ' ' + (n === 1 ? unit : ({carry:'carries', pass:'passes', match:'matches'})[unit] || unit + 's');
  }
  function inSentence(s) { return /^[A-Z]{2}|^[a-z]/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1); }
  function last(p) { return p.name.split(' ').slice(-1)[0]; }
  function shortNames(pair) {
    var names = pair.map(last);
    return names[0] === names[1] ? pair.map(function (p) { return p.name; }) : names;
  }
  function portrait(player, role) {
    return { id: player.id, name: player.name, position: player.position, portraitId: player.portraitId,
      number: String(player.number), role: role };
  }
  function table(title, headers, rows) {
    return { title: title, headers: headers, rows: rows.map(function (row) {
      return row.map(function (v) { return v == null ? '—' : String(v); });
    }) };
  }
  function prep(title, source, task, question, tables) {
    return { title: title, source: source, task: task, question: question, tables: tables };
  }
  function series(name, values) { return { name: name, values: values }; }
  function chart(type, title, categories, data, format) {
    return { type: type, title: title, categories: categories, series: data, format: format || 'integer' };
  }
  function option(id, angle, label, detail, panel, fan) {
    var item = { id: id, angle: angle, label: label, detail: detail, panel: panel };
    if (fan) item.fan = fan;
    return item;
  }
  function group(key, label, options) { return { key: key, label: label, options: options }; }
  function decimal(n) { return Number(n.toFixed(3)); }
  function fraction(calc) {
    return (calc.components || [calc]).map(function (c) {
      return decimal(c.numerator) + '/' + decimal(c.denominator);
    }).join(' + ');
  }
  function rateName(rate) {
    var terms = rate.label.split(' · ');
    return terms.length > 1 ? terms[0] : terms[0].replace(' / ', ' per ');
  }
  function rateUnit(r) {
    if (r.id === 'ops') return 'On-base chances + at-bats';
    if (r.id === 'onBase') return 'On-base chances';
    if (r.id === 'saves:shotsFaced') return 'Shots faced on target';
    if (r.denominatorTerms[0].key === 'outs') return 'Pitching outs';
    if (r.id === 'tsPct') return '2 × FGA + 0.88 × FTA';
    return { gp:'Games', snaps:'Snaps', sets:'Sets', minutes:'Minutes', ab:'At-bats', fga:'Shots',
      plateAppearances:'Plate appearances', battersFaced:'Batters faced' }[r.denominatorTerms[0].key] || cap(r.denominatorLabel);
  }
  function measure(r) {
    var meaning = { astTo:'Assists per turnover', efgPct:'(Shots made + 0.5 × threes made) / attempts',
      tsPct:'Points / (2 × field goal attempts + 0.88 × free throw attempts)', 'fgm:fga':'Field goals made / attempts',
      'threePm:threePa':'Threes made / attempted', 'ftm:fta':'Free throws made / attempted',
      'saves:shotsFaced':'Saves / (saves + goals allowed)', 'goals:shots':'Goals / shots',
      'shotsOnTarget:shots':'Shots on target / shots', 'hitting:attacks':'(Kills − attack errors) / attempts',
      'passCompletions:passAttempts':'Completed passes / attempts', 'fgMade:fgAttempts':'Field goals made / attempts',
      battingAverage:'Hits / at-bats', onBase:'Times on base / on-base chances', slugging:'Total bases / at-bats',
      ops:'On-base percentage + slugging', iso:'Extra bases from hits / at-bats',
      era:'Earned runs × ' + r.multiplier + ' / pitching outs', whip:'(Walks + hits allowed) × 3 / pitching outs',
      fieldingPct:'(Putouts + assists) / fielding chances', stealPct:'Steals / attempts',
      caughtStealingPct:'Runners caught / steal attempts', walkRate:'Walks / plate appearances',
      strikeoutRate:'Batting strikeouts / plate appearances', pitchingKRate:'Strikeouts / batters faced',
      pitchingBBRate:'Walks allowed / batters faced', receptionErrorPct:'Receive errors / serves received',
      passPct:'Completed passes / attempts', tacklesWonPct:'Tackles won / tackles',
      catchPct:'Catches / targets', xpPct:'Extra points made / attempts', inside20Pct:'Punts inside the 20 / punts' };
    return meaning[r.id] || rateName(r);
  }
  function boxGames(league, view) {
    return view.games.filter(function (g) { return g.homeId === 'student' || g.awayId === 'student'; })
      .slice(0, 5).map(function (g, i) {
        var home = g.homeId === 'student', team = byId(league.opponents, home ? g.awayId : g.homeId);
        var us = home ? g.homeScore : g.awayScore, them = home ? g.awayScore : g.homeScore;
        var score = us + '–' + them;
        return { number: i + 1, id: g.id, date: g.date, team: team, city: team.homeCity, home: home,
          us: us, them: them, diff: us - them, score: score, result: (us > them ? 'W ' : us < them ? 'L ' : 'D ') + score,
          own: g.boxScores[home ? 0 : 1], other: g.boxScores[home ? 1 : 0], details: g.details };
      });
  }
  var boxRoute = 'Game Day → Schedule → Previous games → Final · Box score';
  function teamOptions(c) {
    var games = c.games, unit = c.unit, other = games.map(function (g) { return g.them; });
    var us = games.map(function (g) { return g.us; }), diff = games.map(function (g) { return g.diff; });
    var labels = games.map(function (g) { return g.city + '\n' + g.result; });
    var widest = games.slice().sort(function (a, b) { return Math.abs(b.diff) - Math.abs(a.diff); })[0];
    var tight = games.filter(function (g) { return Math.abs(g.diff) === 1; }).length;
    var first = games[0], lastGame = games[4], rematch = first.team.id === lastGame.team.id;
    var score = sum(us) + ' ' + unit + 's ' + (unit === 'set' ? 'won' : 'scored') + ', ' +
      sum(other) + ' ' + (unit === 'set' ? 'lost' : 'allowed');
    var headline = 'We went ' + c.record + ' in five ' + (c.event === 'match' ? 'matches' : 'games');
    var contrast = rematch ? 'Against ' + first.city + ', we ' + resultPhrase(first) + ' in Game 1 and ' +
      resultPhrase(lastGame) + ' in Game 5.' : 'We ' + resultPhrase(first) + ' in Game 1 and ' + resultPhrase(lastGame) + ' in Game 5.';
    var context = tight ? counts(tight, c.event) + ' came down to one ' + unit + '.' :
      'Our widest margin was ' + signed(widest.diff) + ' in Game ' + widest.number + ' against ' + widest.city + '.';
    var a = widest, b = a.number === 5 ? first : lastGame;
    c.sources.schedule = table('Opening results · our score first', ['Game','Date','Opponent','Result',cap(unit) + ' margin'],
      games.map(function (g) { return [g.number, g.date, (g.home ? 'vs. ' : 'at ') + g.team.name, g.result, signed(g.diff)]; }));
    function teamPrep(p, q, task, question) {
      return [prep('Rehearse the opening graph', boxRoute, 'Find ' + p.city + ' on ' + p.date + ' and ' + q.city +
        ' on ' + q.date + '. Name the axes and units aloud. ' + task, question, ['schedule'])];
    }
    var running = diff.map(function (_, i) { return sum(diff.slice(0, i + 1)); });
    return [
      option('scores', 'scoring', cap(unit) + 's by opponent', contrast, {
        title: headline, subtitle: score, caption: contrast,
        chart: chart('column', cap(unit) + 's by opponent', labels,
          [series(c.nickname, us), series('Opponent', other)]),
        prep: teamPrep(first, lastGame, 'Compare both teams’ scores in the first and last games.',
          'Which changed more, our scoring or the opponent’s? What might that comparison miss?') }),
      option('margins', 'close-games', 'Winning and losing margins', context, {
        title: headline, subtitle: score, caption: context,
        chart: chart('column', 'Our ' + unit + 's minus the opponent’s', labels, [series(cap(unit) + ' margin', diff)]),
        prep: teamPrep(a, b, 'Subtract the opponent’s score from ours for each game.',
          'What would happen to the overall difference if you left out Game ' + a.number + '?') }),
      option('running', 'cumulative-margin', 'Running ' + unit + ' differential', 'We ' + resultPhrase(first) + ' in Game 1' +
        '. Across five games the total margin was ' + signed(running[4]) + '.', {
        title: headline, subtitle: score, caption: 'Each point adds one game’s margin to the previous total. ' + context,
        chart: chart('line', 'Cumulative ' + unit + ' differential', labels, [series('Running difference', running)]),
        prep: teamPrep(a, b, 'Compare two running totals. Use the score to check the change after Game ' + a.number + '.',
          'Which change came from one game? What does the final total leave out about the other four?') })
    ];
  }
  function resultPhrase(g) { return (g.diff > 0 ? 'won ' : g.diff < 0 ? 'lost ' : 'drew ') + g.score; }
  function nameRate(r) {
    return r.label.split(' · ').slice(-1)[0].replace(' / ', ' per ');
  }
  function fanEvidence(name, m, stats, position) {
    var r = m.rate, calc = week2().calculate({position:position,stats:stats}, r);
    var a = calc.numerator, b = calc.denominator;
    var values = {
      battingAverage:'went ' + a + ' for ' + b, onBase:'reached base ' + a + ' times in ' + counts(b, 'chance'),
      slugging:'had ' + counts(a,'total base') + ' in ' + counts(b,'at-bat'),
      era:'gave up ' + counts(a,'earned run') + ' in ' + counts(b,'out'),
      whip:'allowed ' + a + ' hits and walks combined in ' + counts(b,'out'),
      astTo:'had ' + counts(a,'assist') + ' and ' + counts(b,'turnover'),
      'fgm:fga':'made ' + a + ' of ' + counts(b,'shot'), 'threePm:threePa':'made ' + a + ' of ' + b + ' from deep',
      passPct:'completed ' + a + ' of ' + counts(b,'pass'), tacklesWonPct:'won ' + a + ' of ' + counts(b,'tackle'),
      'goals:shots':'scored ' + counts(a,'goal') + ' on ' + counts(b,'shot'),
      'shotsOnTarget:shots':'put ' + a + ' of ' + counts(b,'shot') + ' on target',
      'hitting:attacks':'had ' + counts(stats.kills,'kill') + ' and ' + counts(stats.attackErrors,'error') + ' on ' + counts(b,'swing'),
      'assists:sets':'had ' + counts(a,'assist') + ' in ' + counts(b,'set'),
      'passCompletions:passAttempts':'completed ' + a + ' of ' + counts(b,'pass'),
      catchPct:'caught ' + a + ' of ' + counts(b,'pass'), 'rushYards:rushAttempts':'ran for ' + counts(a,'yard') + ' on ' + counts(b,'carry'),
      tackles100:'made ' + counts(a,'tackle') + ' in ' + counts(b,'snap')
    };
    return name + ' ' + (values[r.id] || 'finished at ' + calc.display + ' for ' + inSentence(nameRate(r)));
  }
  // Each role lists the actual counts a presenter can check in this box score.
  // Additional counters at the end of a row stay in the private rehearsal.
  var fields = {
    minutes:'Minutes', points:'Points', assists:'Assists', turnovers:'Turnovers', steals:'Steals', blocks:'Blocks',
    fga:'Shots', fgm:'Made', offensiveRebounds:'Offensive boards', defensiveRebounds:'Defensive boards', rebounds:'Rebounds',
    shots:'Shots', shotsOnTarget:'On target', goals:'Goals', saves:'Saves', shotsFaced:'Faced', goalsAllowed:'Allowed',
    sets:'Sets', kills:'Kills', attackErrors:'Errors', attacks:'Attempts', digs:'Digs', aces:'Aces', serviceErrors:'Serve errors',
    receptions:'Catches', receivingYards:'Yards', receivingTd:'Scores', targets:'Targets', passYards:'Pass yards',
    passAttempts:'Passes', passCompletions:'Complete', interceptionsThrown:'Picks thrown', passTd:'Pass TD',
    rushYards:'Rush yards', rushAttempts:'Carries', rushTd:'Rush TD', snaps:'Snaps', tackles:'Tackles', sacks:'Sacks',
    outs:'Outs', hitsAllowed:'Hits allowed', walksAllowed:'Walks', earnedRuns:'Earned runs', strikeouts:'Strikeouts',
    ab:'At-bats', hits:'Hits', walks:'Walks', hr:'Home runs', runs:'Runs', rbi:'Runs batted in', doubles:'Doubles'
  };
  function fact(stats, key) {
    if (key === 'hitting') return stats.attacks > 0 ?
      ((stats.kills - stats.attackErrors) / stats.attacks).toFixed(3).replace(/^0\./, '.') : '—';
    if (key === 'ypc') return stats.rushAttempts > 0 ? (stats.rushYards / stats.rushAttempts).toFixed(2) : '—';
    return stats[key];
  }
  function statTable(title, first, rows, keys) {
    var present = keys.filter(function (key) { return rows.some(function (row) { return fact(row.stats, key) != null; }); });
    return table(title, [first].concat(present.map(function (k) {
      return k === 'hitting' ? 'Hit %' : k === 'ypc' ? 'Yards/carry' : fields[k];
    })), rows.map(function (row) { return [row.name].concat(present.map(function (k) { return fact(row.stats, k); })); }));
  }
  var totalsKeys = {
    basketball:['fgm','fga','assists','turnovers','offensiveRebounds','steals','blocks'],
    soccer:['shots','shotsOnTarget','goals','saves','assists'],
    volleyball:['kills','attackErrors','attacks','hitting','aces','serviceErrors','blocks','digs'],
    football:['rushYards','rushAttempts','passYards','passAttempts','interceptionsThrown','sacks','tackles'],
    diamond:['ab','hits','walks','hr','runs','strikeouts']
  };
  // No false zero for a skipped bottom half. Long extras are grouped only
  // in print. The rehearsal retains every half-inning separately.
  function lineScore(c, g, full) {
    var set = g.details.sets, runs = g.details.lineScore;
    if (!set && !runs) return null;
    var rows = runs ? [runs.away, runs.home] : [0, 1].map(function (i) {
      return set.map(function (pair) { return pair[i]; });
    });
    var ownFirst = runs ? !g.home : g.home;
    var names = ownFirst ? [c.nickname, g.city] : [g.city, c.nickname];
    var titles = [runs ? 'Inning' : 'Set'], values = names.map(function (n) { return [n]; });
    var start = full ? 0 : Math.max(0, rows[0].length - 10);
    if (start) {
      titles.push('1–' + (start + 1));
      rows.forEach(function (r, i) { values[i].push(sum(r.slice(0, start + 1))); });
      start++;
    }
    for (var k = start; k < rows[0].length; k++) {
      titles.push(String(k + 1));
      rows.forEach(function (r, i) { values[i].push(r[k]); });
    }
    titles.push(runs ? 'Final' : 'Sets');
    values[0].push(ownFirst ? g.us : g.them);
    values[1].push(ownFirst ? g.them : g.us);
    return table((runs ? 'Runs by inning · visitors first' : 'Points by set') +
      (runs && runs.home.indexOf(null) >= 0 ? ' · — did not bat' : ''), titles, values);
  }
  // Locate a real scoring half, preserving visitor/home order even when
  // the home team did not need its final turn at bat.
  function inning(c, g) {
    var scores = g.details.lineScore;
    if (!scores) return null;
    var home = g.home ? g.diff > 0 : g.diff < 0;
    var line = home ? scores.home : scores.away;
    var runs = Math.max.apply(null, line), i = line.indexOf(runs);
    if (runs <= 0) return null;
    var part = (home ? 'bottom' : 'top') + ' of inning ' + (i + 1);
    return { runs:runs, part:part,
      text:(g.diff > 0 ? 'We' : g.city) + ' scored ' + counts(runs,'run') + ' in the ' + part + '.',
      task:'Add each side’s runs just before the ' + part + '. What was the score then? ' +
        'Check each pitcher’s hits and walks allowed per inning.' };
  }
  // Match each investigation to a game that actually illustrates it. Keep
  // at least one option for all five games, including quiet or scoreless ones.
  function cases(c) {
    var left = c.games.slice(), entries = [];
    function choose(kind, metric) {
      var pick = left.slice().sort(function (a,b) { return metric(b) - metric(a); })[0];
      entries.push([pick,kind]);
      left.splice(left.indexOf(pick),1);
    }
    function gap(key) { return function (g) { return Math.abs(g.own.totals[key] - g.other.totals[key]); }; }
    if (c.family === 'basketball') {
      choose(0, gap('turnovers'));
      choose(1, gap('offensiveRebounds'));
      choose(2, function (g) { return g.own.totals.fga; });
    } else if (c.family === 'soccer') {
      choose(0, function (g) { return g.own.totals.shotsFaced; });
      choose(1, function (g) { return g.own.totals.shotsOnTarget - g.us; });
      choose(2, gap('assists'));
    } else if (c.family === 'volleyball') {
      choose(0, function (g) {
        return g.details.sets ? -Math.min.apply(null,g.details.sets.map(function (s) { return Math.abs(s[0]-s[1]); })) : -Infinity;
      });
      choose(1, function (g) { return g.own.totals.assists; });
      choose(2, function (g) { return g.own.totals.digs; });
    } else if (c.family === 'football') {
      choose(0, function (g) { return g.own.totals.rushAttempts; });
      choose(1, function (g) { return g.own.totals.interceptionsThrown; });
      choose(2, function (g) { return g.own.totals.receivingYards; });
      choose(3, gap('sacks'));
    } else {
      choose(0, function (g) { return -g.diff; });
      choose(1, function (g) { return g.own.totals.hits + g.own.totals.walks - g.us; });
      choose(2, function (g) { return g.own.totals.hr; });
    }
    left.forEach(function (g) {
      var a = g.own.totals, b = g.other.totals;
      var lens = { basketball:a.turnovers > b.turnovers ? 0 : 2, soccer:a.shots > b.shots ? 1 : 0,
        volleyball:a.digs > b.digs ? 2 : 0, football:a.passAttempts > a.rushAttempts ? 1 : 0,
        diamond:g.diff < 0 ? 0 : 1 }[c.family];
      entries.push([g,lens]);
    });
    return entries;
  }

  function focus(c, g, kind) {
    var t = g.own.totals, o = g.other.totals;
    function story(id, title, roles, order, keys, task, question, fan) {
      var players = g.own.players.filter(function (row) {
        if (!row.participated || roles && roles.indexOf(row.position) < 0) return false;
        var s = row.stats;
        if (c.family === 'diamond') return roles ? s.outs + s.hitsAllowed + s.walksAllowed > 0 : s.plateAppearances > 0;
        return true;
      }).sort(function (a, b) { return b.stats[order] - a.stats[order]; });
      if (!players.length) return null;
      var leader = players[0], name = last(leader), s = leader.stats;
      var playerFact = leader.name + ' ' + ({
        minutes:'played ' + counts(s.minutes,'minute'), outs:'recorded ' + counts(s.outs,'out'),
        offensiveRebounds:'grabbed ' + counts(s.offensiveRebounds,'offensive rebound'),
        fga:'attempted ' + counts(s.fga,'shot'), saves:'made ' + counts(s.saves,'save'),
        shots:'took ' + counts(s.shots,'shot'), digs:'had ' + counts(s.digs,'dig'),
        attacks:'took ' + counts(s.attacks,'swing'), assists:'had ' + counts(s.assists,'assist'),
        rushAttempts:'had ' + counts(s.rushAttempts,'carry'), passAttempts:'threw ' + counts(s.passAttempts,'pass'),
        receptions:'caught ' + counts(s.receptions,'pass'), snaps:'played ' + counts(s.snaps,'snap'),
        hits:'went ' + s.hits + ' for ' + s.ab, rbi:'drove in ' + counts(s.rbi,'run')
      })[order];
      return { id: id, title: title, players: players, keys: keys, task: task, question: question,
        fan: fan(name, s), fact: playerFact };
    }
    if (c.family === 'basketball') {
      if (kind === 0) return story('guard-play', 'Who took care of the ball?', ['PG','SG'], 'minutes',
        ['minutes','assists','turnovers','points','steals'],
        'Compare team turnovers. Check the guards’ minutes before comparing assists and giveaways.',
        'Would the picture change if you compared turnovers per minute?',
        function (n, s) { return 'We gave it away ' + counts(t.turnovers, 'time') + '. How much of that falls on our guards? ' +
          n + ' played ' + counts(s.minutes, 'minute') + '.'; });
      if (kind === 1) return story('second-chances', 'Who kept possessions alive?', ['PF','C','SF'], 'offensiveRebounds',
        ['minutes','offensiveRebounds','defensiveRebounds','points','blocks'],
        'Compare offensive rebounds and missed field goals. Separate the two kinds of rebounds.',
        'Can the box score tell you how many points came on a second chance?',
        function (n, s) { return n + ' grabbed ' + counts(s.offensiveRebounds, 'offensive rebound') +
          '. How often did we get another chance after a miss?'; });
      return story('shot-volume', 'Who got the shots?', null, 'fga', ['minutes','fgm','fga','points','assists','turnovers'],
        'Compare makes and attempts for both teams. Check whether our busiest shooter was also the most accurate.',
        'How could free throws and three-pointers change a points comparison?',
        function (n, s) { return n + ' took ' + counts(s.fga, 'shot') + ' against ' + g.city +
          '. Was anyone else making a stronger case for those shots?'; });
    }
    if (c.family === 'soccer') {
      if (kind === 0) return story('keeper-load', 'How busy was our goalkeeper?', ['GK'], 'saves',
        ['minutes','shotsFaced','saves','goalsAllowed'], 'Compare their shots on target with our saves and goals allowed. Check both keepers’ workloads.',
        'What can shot counts tell you about the difficulty of each save?',
        function (n, s) { return n + ' faced ' + counts(s.shotsFaced, 'shot') +
          ' on target. How much pressure was there at the other end?'; });
      if (kind === 1) return story('finishing', 'Did more shots mean more goals?', ['FWD'], 'shots',
        ['minutes','shots','shotsOnTarget','goals','assists'], 'Compare both teams’ shots, shots on target and goals. Check our forwards’ minutes.',
        'Can you tell how difficult the chances were?',
        function (n, s) { return n + ' took ' + counts(s.shots, 'shot') + '. Who else was getting efforts on target?'; });
      return story('chance-creation', 'Chances from midfield', ['MID'], 'minutes',
        ['minutes','assists','shotsOnTarget','goals','shots'], 'Compare each side’s goals and assists. Find one midfielder’s total minutes.',
        'Could a pass create a chance without counting as an assist?',
        function (n, s) { return 'I watched ' + n + ' for ' + counts(s.minutes, 'minute') +
          '. Was our midfield creating chances or taking them?'; });
    }
    if (c.family === 'volleyball') {
      var set = g.details.sets;
      var closest = set && set.reduce(function (best, row, i) {
        return Math.abs(row[0] - row[1]) < Math.abs(set[best][0] - set[best][1]) ? i : best;
      }, 0);
      if (kind === 1) return story('setter-load', 'Who ran the offense?', ['S'], 'assists',
        ['sets','assists','digs','aces','serviceErrors'], 'Compare teams’ kills and attacks. Check the setters’ assists per set.',
        'Does the box score show which setter was on court at set point?',
        function (n, s) { return n + ' had ' + counts(s.assists, 'assist') +
          '. Who else could carry that load when a set is tight?'; });
      if (kind === 2) return story('back-row', 'How much work fell to the back row?', ['L','OH','OPP'], 'digs',
        ['sets','digs','aces','serviceErrors'], 'Compare team digs and service errors. Find the libero and compare digs per set.',
        'How much of the difference could come from more chances to dig?',
        function (n, s) { return n + ' had ' + counts(s.digs, 'dig') + '. Did anyone else keep as many attacks in play per set?'; });
      return story('hitting', 'What separated the hitters?', ['OH','OPP','MB'], 'attacks',
        ['kills','attackErrors','attacks','hitting','sets'], 'Find the tightest set. Subtract attack errors from kills, then divide by attempts for each hitter.',
        'Can these match totals identify who won the key rallies?',
        function (n, s) { return (set ? 'Set ' + (closest + 1) + ' finished ' + set[closest][g.home ? 0 : 1] +
          '–' + set[closest][g.home ? 1 : 0] + '. ' : '') + n + ' took ' + counts(s.attacks, 'swing') +
          ' in the match. Did we spread the chances around?'; });
    }
    if (c.family === 'football') {
      if (kind === 0) return story('ground-game', 'Who gained more on each carry?', ['RB'], 'rushAttempts',
        ['rushAttempts','rushYards','ypc','rushTd','snaps'], 'Compare the teams’ rushing totals, then divide yards by carries for each back.',
        'How much would a single long run affect a back with fewer carries?',
        function (n, s) { return n + ' got ' + counts(s.rushAttempts, 'carry') +
          '. What did our other backs do with their chances?'; });
      if (kind === 1) return story('pass-risk', 'What did we get for taking to the air?', ['QB'], 'passAttempts',
        ['passAttempts','passCompletions','passYards','interceptionsThrown','passTd'],
        'Check passing yards against attempts for both teams. Compare quarterback completions and interceptions.',
        'Can we tell from these numbers how often a receiver dropped the ball?',
        function (n, s) { return n + ' threw ' + counts(s.passAttempts, 'pass') +
          '. Were we getting enough yards to justify the risk?'; });
      if (kind === 2) return story('receivers', 'Which receivers moved the ball?', ['WR','TE'], 'receptions',
        ['snaps','targets','receptions','receivingYards','receivingTd'], 'Compare receiving yards with catches. Check targets if they were recorded, then snaps.',
        'What would you need to know before giving a receiver more routes?',
        function (n, s) { return n + ' caught ' + counts(s.receptions, 'pass') +
          '. Who else turned catches into yards?'; });
      return story('pass-rush', 'Who reached the quarterback?', ['DL','LB'], 'snaps',
        ['snaps','tackles','sacks'], 'Compare sacks with opponents’ pass attempts. Check defensive snaps by player.',
        'Would you expect the same tackle totals for a lineman and a linebacker?',
        function (n, s) { return 'I counted ' + counts(t.sacks, 'sack') + ' against ' + g.city +
          '. How much of that pass rush came from our line?'; });
    }
    if (kind === 0) return story('inning-swing', 'When did the score change?', ['P'], 'outs',
      ['outs','hitsAllowed','walksAllowed','earnedRuns','strikeouts'],
      'Add the runs after each half-inning. Compare hits and walks allowed with each pitcher’s outs. Three outs make an inning.',
      'How close was the game before the biggest inning? Can you tell whether a pitcher was tired?',
      function (n, s) { return 'We gave up ' + counts(o.hits, 'hit') + ' and ' + counts(o.walks, 'walk') +
        '. How much of that came during ' + n + '’s ' + counts(s.outs, 'out') + '?'; });
    if (kind === 1) return story('getting-home', 'Who got on base and who scored?', null, 'hits',
      ['ab','hits','walks','runs','rbi','hr'], 'Compare both teams’ hits and walks. Find who scored and who drove in a run if either team scored.',
      'Can you establish the batting sequence from these totals?',
      function (n, s) { return 'I saw ' + n + ' go ' + s.hits + ' for ' + s.ab + '. What did those chances turn into on the scoreboard?'; });
    return story('power', 'Getting on base or hitting for power?', null, 'rbi',
      ['ab','hits','hr','rbi','walks','doubles'], 'Compare walks and home runs for each side. Check our hitters’ at-bats and runs driven in.',
      'What would you need to know about the runners on base?',
      function () { return 'We hit ' + counts(t.hr, 'home run') + ' against ' + g.city +
        '. How often were we putting runners on base?'; });
  }
  function gameOptions(c) {
    var all = [], games = c.games;
    function add(g, kind, paired) {
      var f = focus(c, g, kind);
      if (!f) return;
      var key = 'g' + g.number, keys = totalsKeys[c.family];
      var sides = [{ name:c.nickname, stats:g.own.totals }, { name:g.city, stats:g.other.totals }];
      var sources = c.sources, refs = [key];
      sources[key] = statTable(g.date + ' · ' + g.team.name + ' · ' + g.result, 'Team', sides, keys);
      var lines = lineScore(c, g, false);
      if (lines) {
        refs.push(key + 'line');
        sources[key + 'line'] = lineScore(c, g, true);
      }
      var leader = f.players[0], playerKey = key + f.id;
      var roles = { S:'Setter', L:'Libero', OH:'Outside hitter', OPP:'Opposite', MB:'Middle blocker' };
      var players = f.players.slice(0, 3);
      if (f.id === 'back-row') {
        var libero = f.players.find(function (p) { return p.position === 'L'; });
        if (libero && players.indexOf(libero) < 0) players[players.length - 1] = libero;
      }
      sources[playerKey] = statTable('Game ' + g.number + ' · player lines', 'Player', f.players.map(function (p) {
        return { name:p.name + ' · ' + (c.family === 'volleyball' ? roles[p.position] : p.position), stats:p.stats };
      }), f.keys);
      refs.push(playerKey);
      var comparison = lines || statTable('Team totals', 'Team', sides, keys.slice(0, 5));
      var playerTable = statTable(c.nickname + ' · Game ' + g.number, 'Player', players, f.keys.slice(0, 4));
      var caption = '', task = f.task, title = f.title;
      if (c.family === 'diamond') {
        var pitch = f.id === 'inning-swing', second = focus(c, g, pitch ? 1 : 0);
        if (second) {
          var alt = key + second.id;
          sources[alt] = statTable('Game ' + g.number + (pitch ? ' · batting' : ' · pitching'), 'Player', second.players, second.keys);
          refs.push(alt);
        }
        var swing = pitch && inning(c,g);
        if (swing) {
          caption = swing.text + ' Three outs make one inning.';
          task = swing.task;
          title = g.diff < 0 ? 'When did the game get away from us?' : 'When did we put runs on the board?';
        } else if (f.id === 'getting-home') {
          // Include a scorer or run producer in the public rows when one
          // was recorded, even when the player had fewer hits.
          var scorer = f.players.find(function (p) { return p.stats.runs > 0; });
          var driver = f.players.find(function (p) { return p.stats.rbi > 0; });
          var shown = [leader,scorer,driver].concat(players).filter(function (p,i,arr) { return p && arr.indexOf(p) === i; });
          playerTable = statTable(c.nickname + ' · Game ' + g.number, 'Hitter', shown.slice(0, 3), f.keys.slice(0, 5));
          caption = g.us ? 'We scored ' + counts(g.us,'run') + ' on ' + counts(g.own.totals.hits,'hit') +
            '. ' + g.city + ' had ' + counts(g.other.totals.hits,'hit') + '.' :
            'We finished scoreless with ' + counts(g.own.totals.hits,'hit') + ' and ' + counts(g.own.totals.walks,'walk') + '.';
        } else {
          caption = 'We drew ' + counts(g.own.totals.walks, 'walk') + '. ' + g.city + ' drew ' + g.other.totals.walks + '.';
        }
      } else if (c.family === 'volleyball') {
        caption = f.id === 'hitting' ? 'Hitting percentage is kills minus attack errors, divided by attempts. Figures cover the full match.' :
          'We made ' + counts(g.own.totals.serviceErrors, 'service error') + ' and ' + g.city + ' made ' + g.other.totals.serviceErrors + '.';
      } else if (c.family === 'basketball') {
        caption = 'We had ' + counts(g.own.totals.steals, 'steal') + ' and ' + counts(g.own.totals.blocks, 'block') +
          '. ' + g.city + ' had ' + g.other.totals.steals + ' and ' + g.other.totals.blocks + '.';
      } else if (c.family === 'soccer') {
        caption = 'Our goalkeeper faced ' + counts(g.own.totals.shotsFaced, 'shot') + ' on target. ' +
          g.city + ' faced ' + g.other.totals.shotsFaced + '.';
      } else {
        caption = 'We made ' + counts(g.own.totals.tackles, 'tackle') + ' and ' + counts(g.own.totals.sacks, 'sack') +
          '. ' + g.city + ' made ' + g.other.totals.tackles + ' and ' + g.other.totals.sacks + '.';
      }
      var angle = f.id, extra = '';
      if (paired) {
        var same = g.team.id === paired.team.id;
        angle = same ? 'rematch' : 'narrow-games';
        title = same ? 'What changed against ' + g.city + '?' : 'Two games decided by one ' + c.unit;
        var display = [g, paired].map(function (p) {
          return { name:'G' + p.number + ' · ' + p.result, stats:p.own.totals };
        });
        comparison = statTable('Our totals in both games', 'Game', display, keys.slice(0, 4));
        caption = 'We ' + resultPhrase(paired) + ' against ' + paired.city + ' in Game ' + paired.number +
          '. ' + f.fact + ' in Game ' + g.number + '.';
        extra = ' Check ' + paired.city + ' on ' + paired.date + ' too.';
        refs.push('g' + paired.number);
        if (sources['g' + paired.number + 'line']) refs.push('g' + paired.number + 'line');
      }
      var sub = 'Game ' + g.number + (g.home ? ' vs. ' : ' at ') + g.team.name + ' · ' + g.date + ' · ' + g.result;
      all.push(option(angle + '-' + g.number, angle, 'Game ' + g.number + ' · ' + title,
        g.city + ' · ' + g.result + ' · ' + f.fact, {
          title: title, subtitle: sub, caption: caption, tables: [comparison, playerTable],
          prep: [prep('Open Game ' + g.number + ' · ' + g.city, boxRoute,
            'Find ' + leader.name + ' on ' + g.date + '. ' + task + extra,
            f.question + ' Keep one extra number for a follow-up.', refs)]
        }, f.fan));
    }
    cases(c).forEach(function (entry) { add(entry[0], entry[1]); });
    if (c.family === 'diamond' && !all.some(function (o) { return o.angle === 'inning-swing' && o.id === 'inning-swing-1'; })) add(games[0], 0);
    if (games[0].team.id === games[4].team.id) add(games[0], 0, games[4]);
    var close = games.filter(function (g) { return Math.abs(g.diff) === 1; });
    if (close.length >= 2 && close[0].team.id !== close[1].team.id) add(close[0], 1, close[1]);
    return all;
  }

  function signingOptions(c, e) {
    var out = [];
    e.recruits.forEach(function (p, i) {
      var key = 'recruit' + i, price = money(p.cost, e.currency);
      var signed = byId(c.view.players, p.id), used = signed.logs.filter(function (g) { return g.participated; }).length;
      var roster = [p].concat(p.alternatives);
      var entries = roster.map(function (x) { return c.league.recruitingHistory.find(function (h) { return h.player.id === x.id; }).player; });
      var rate = c.rates.find(function (r) {
        return r.positions.indexOf(p.position) >= 0 && entries.every(function (a) { return week2().calculate(a, r).value !== null; });
      });
      var rates = rate ? entries.map(function (a) { return week2().calculate(a, rate); }) : [];
      var extra = c.league.discretionary && c.league.discretionary.playerId === p.id;
      var label = (extra ? 'Additional spot · ' : '') + p.name + ' · ' + p.position;
      c.sources[key] = table('Week 1 · ' + p.positionLabel + ' · prior season',
        ['Player','Status','Cost','Games'].concat(rate ? [rate.label,'Calculation'] : ['Production']),
        roster.map(function (row, j) { return [row.name, j ? 'Available' : 'Signed', money(row.cost, e.currency),
          row.played + '/' + row.scheduled].concat(rate ? [rates[j].display, rates[j].formula] : [row.history]); }));
      c.sources[key + 'usage'] = table(p.name + ' · first five games', ['Date','Role','Appearance'], signed.logs.map(function (g, index) {
        return [c.games[index].date, signed.starter ? 'Opening starter' : 'Reserve', g.participated ? 'Played' : 'Did not play'];
      }));
      function add(id, angle, title, intro, task, question) {
        out.push({ id:p.id + '-' + id, angle:angle, label:label + ' · ' + title, detail:intro, intro:intro,
          prep:[prep('Check the signing price', 'Front Office → Board Reports → Recruiting',
            'Find ' + p.name + ' at ' + price + '. ' + task, question, [key, key + 'usage'])] });
      }
      var paid = (extra ? 'Additional spot · ' : 'We signed ') + p.name + ' (' + p.position + ') for ' + price + '. ';
      add('use', 'cost-and-use', 'Cost and opportunity', paid + (used ? last(p) + ' played in ' + used + ' of 5 games.' : 'No appearances yet.'),
        'Compare ' + p.played + ' of ' + p.scheduled + ' games last season with actual use from ' + c.games[0].date +
        ' to ' + c.games[4].date + '.', 'How much evidence do we have about the return on this signing?');
      if (p.played < p.scheduled) {
        add('availability', 'availability', 'Prior availability', paid + last(p) + ' played in ' + p.played + ' of ' + p.scheduled + ' games last season.',
          'Check the sample behind last season’s production and our first five games.',
          'Can those counts tell you why a game was missed or what will happen this season?');
      }
      p.alternatives.forEach(function (a, j) {
        add(a.id, 'price-comparison', 'vs. ' + a.name, paid + a.name + ' was available for ' + money(a.cost, e.currency) + '.',
          'Compare the cost and prior production with ' + a.name + (rate ? ' using ' + rate.label : '') + '.',
          'Which change in opportunity or cost could shift your view of these two players?');
      });
      if (!extra) return;
      // Removing just this signing still covers every required position.
      // Keep the other contracts fixed and use only the original unsigned
      // pool. Unlike same-role comparisons, compare costs and role-specific
      // totals without pretending that different jobs share a common rate.
      var otherRoles = c.league.recruitingHistory.filter(function (h) {
        return h.status !== 'signed' && h.player.position !== p.position && h.cost <= p.cost + c.league.budget;
      });
      if (!otherRoles.length) return;
      var source = key + 'depth';
      c.sources[source] = table('Additional spot · affordable swaps with other signings unchanged',
        ['Player','Position','Cost','Games','Prior production','Funds left'],
        [[p.name,p.position,price,p.played + '/' + p.scheduled,p.history,money(c.league.budget,e.currency)]]
        .concat(otherRoles.map(function (h) {
          var report = h.player.report;
          return [h.player.name, h.player.position, money(h.cost,e.currency),
            report.availability.played + '/' + report.availability.total,
            report.strengths[1].replace(/^Season record: /, ''), money(c.league.budget + p.cost - h.cost,e.currency)];
        })));
      otherRoles.forEach(function (h) {
        var a = h.player;
        var intro = 'Additional spot · ' + p.name + ' (' + p.position + ') at ' + price +
          ' instead of ' + a.name + ' (' + a.position + ') at ' + money(h.cost,e.currency) + '.';
        out.push({id:p.id + '-depth-' + a.id, angle:'roster-depth', label:label + ' vs. ' + a.name + ' · ' + a.position,
          intro:intro, detail:intro, prep:[prep('Where to add depth', 'Front Office → Board Reports → Recruiting',
            'Compare the two roles, prior totals and funds left. Check how often ' + p.name + ' appeared in the first five games.',
            'Why use the additional spot at ' + p.position + ' instead of ' + a.position + '?', [source,key + 'usage'])]});
      });
    });
    return out;
  }
  function supported(c, pair) {
    return c.rates.filter(function (r) {
      return pair.every(function (p) { return r.positions.indexOf(p.position) >= 0 && week2().calculate(p, r).value !== null; });
    });
  }
  // These priorities organize available subjects, never the players. Older
  // records may lack some counters, so only reorder eligible observations.
  function roleOrder(list, sport, pos, kind) {
    var subjects = {
      basketball:{
        PG:['assists turnovers steals','astTo assists:minutes turnovers:minutes'],
        SG:['points assists turnovers','efgPct threePm:threePa fgm:fga'],
        SF:['points rebounds assists','points:minutes rebounds:minutes efgPct'],
        PF:['offensiveRebounds rebounds blocks','rebounds:minutes blocks:minutes efgPct'],
        C:['rebounds blocks offensiveRebounds','rebounds:minutes fgm:fga blocks:minutes']
      },
      soccer:{
        GK:['saves goalsAllowed','saves:shotsFaced goalsAllowed90'],
        DEF:['tacklesWon clearances interceptions shots','tacklesWonPct interceptions90 clearances90 passPct'],
        MID:['keyPasses assists shots','keyPasses90 passPct assists90'],
        FWD:['goals shotsOnTarget shots','goals:shots shotsOnTarget:shots goals90']
      },
      volleyball:{
        S:['assists digs aces','assists:sets digs:sets aces:sets'],
        MB:['blocks kills attackErrors','blocks:sets hitting:attacks kills:sets'],
        L:['digs receptionErrors','digs:sets receptionErrorPct']
      },
      football:{
        QB:['passYards interceptionsThrown passTd','passCompletions:passAttempts passYards:passAttempts interceptionsThrown:passAttempts'],
        RB:['rushYards rushTd receptions','rushYards:rushAttempts catchPct yardsTarget'],
        WR:['receivingYards receptions targets','catchPct yardsTarget receivingYards:receptions'],
        TE:['receivingYards receptions targets','yardsTarget catchPct receivingYards:receptions'],
        DL:['sacks tackles','sacks100 tackles100'],
        LB:['tackles sacks interceptions','tackles100 sacks100'],
        DB:['tackles interceptions','tackles100 interceptions:gp']
      },
      diamond:{
        P:['strikeouts earnedRuns walksAllowed','era whip pitchingKRate'],
        C:['hits walks runnersCaught','battingAverage caughtStealingPct onBase']
      }
    }[sport][pos];
    if (!subjects) return list;
    var keys = subjects[kind].split(' ');
    function order(m) {
      var index = keys.indexOf(kind ? m.rate.id : m.stat.id);
      return index === -1 ? keys.length : index;
    }
    return list.sort(function (a,b) { return order(a) - order(b); });
  }
  function lineupOptions(c, state) {
    var slots = week2().lineupConfig(c.sport).slots;
    var frozen = state.season.boardLineup || (state.season.boardLineupCurrent ? state.week2.decisions : null);
    var out = [];
    (frozen || state.week2.decisions).forEach(function (choice, i) {
      var slot = byId(slots, choice.slotId).label.split(' · ')[0];
      var pair = [choice.starter, choice.alternative];
      var roster = pair.map(function (a) { return byId(c.league.roster, a.id); });
      var names = shortNames(pair), key = 'slot' + i, rates = supported(c, roster);
      var original = byId(rates, choice.rateId) || byId(week2().catalog(c.sport, true), choice.rateId);
      var prior = original || byId(c.rates, choice.rateId);
      var title = frozen ? choice.starter.name + ' started at ' + inSentence(slot) : slot + ' · saved Week 2 choice';
      var recorded = (frozen ? 'Week 2' : 'Saved Week 2') + ' · We chose ' + names[0] + ' over ' + names[1] +
        ' on last season’s ' + inSentence(rateName(prior)) + ', ' + pair[0].display + ' to ' + pair[1].display + '.';
      var portraits = [portrait(roster[0], 'Selected'), portrait(roster[1], 'Alternative')];
      var why = 'Which fact makes the strongest case for ' + pair[1].name + '? What else would you want to see?';
      var evidence = rates.map(function (r) {
        return { rate:r, results:roster.map(function (p) { return week2().calculate(p, r); }) };
      }).filter(function (x) { return x.rate.id !== choice.rateId; });
      // Apply the same role priorities regardless of which player leads.
      var alternative = roleOrder(evidence.filter(function (x) {
        return x.results.some(function (r) { return r.value !== 0; });
      }), c.family, pair[0].position, 1)[0];
      var profile = [{rate:prior, results:pair}];
      if (alternative) profile.push(alternative);
      if (c.family === 'diamond') ['onBase','slugging'].forEach(function (id) {
        var hit = evidence.find(function (x) { return x.rate.id === id; });
        if (hit && hit !== alternative) profile.push(hit);
      });
      c.sources[key] = table('Last season · ' + slot + (frozen ? ' · opening comparison' : ' · earlier revisions unavailable'),
        ['Rate',pair[0].name + ' · selected', pair[1].name + ' · alternative'], profile.map(function (d, j) {
          return [(j ? 'Review · ' : 'Week 2 selection · ') + d.rate.label, d.results[0].formula, d.results[1].formula];
        }));
      var seasons = roster.map(function (p) { return byId(c.view.players, p.id); });
      c.sources[key + 'roles'] = table('First five games · actual roles', ['Player','Opening role','Dates played'],
        seasons.map(function (p) {
          return [p.name,p.starter ? 'Starter' : 'Reserve',p.logs.filter(function (log) {
            return log.participated;
          }).map(function (log) { return log.date; }).join(', ') || 'Did not play'];
        }));
      function add(angle, label, exhibit, caption, task, fan) {
        var detail = recorded + ' ' + caption;
        out.push(option(choice.slotId + '-' + angle, angle, slot + ' · ' + label, detail, {
          title:title, subtitle:recorded, caption:caption, chart:exhibit, portraits:portraits,
          prep:[prep('Check the Week 2 selection', 'Front Office → Board Reports → Starting lineup',
            'Find ' + pair[0].name + ' and ' + pair[1].name + ' at ' + slot.toLowerCase() + '. ' + task +
            (frozen ? '' : ' The original comparison may have changed. Check which players actually started.'), why,
            [key, key + 'roles'])]
        }, fan));
      }
      function bars(d, selected) {
        var r = d.rate, a = d.results;
        if (!selected && !a.some(function (x) { return x.value !== 0; })) return;
        var compare = selected ? 'Week 2 selection' : 'Retrospective';
        var caption = measure(r) + '. ' + names[0] + ' ' + fraction(a[0]) + ', ' + names[1] + ' ' + fraction(a[1]) + '.';
        var fan = 'We picked ' + names[0] + ' over ' + names[1] + '. Would we make the same call if we focused on ' +
          (selected && alternative ? inSentence(rateName(alternative.rate)) + ' instead' : 'how many chances each had') + '?';
        add(selected ? 'prior-rate' : 'second-measure', rateName(r),
          chart('bar', compare + ' · ' + r.label + ' last season', [pair[0].name,pair[1].name],
            [series(rateName(r), a.map(function (calc) { return calc.value; }))], r.format),
          caption, 'Verify ' + r.label + ' from both calculations. Compare the denominators before interpreting the bars.', fan);
      }
      // Keep a superseded identifier in its saved calculation only. New
      // comparisons use the current position-aware definitions.
      if (byId(rates, choice.rateId) || choice.rateId === 'hits:ab') bars(profile[0], true);
      if (alternative) bars(alternative, false);
      var contact = byId(rates, 'onBase'), power = byId(rates, 'slugging');
      if (contact && power && roster[0].position !== 'P') {
        var on = roster.map(function (p) { return week2().calculate(p, contact); });
        var slg = roster.map(function (p) { return week2().calculate(p, power); });
        add('on-base-power', 'Reaching base vs. power',
          chart('column', 'Last season · retrospective', pair.map(function (p) { return p.name; }),
            [series('On-base percentage', on.map(function (a) { return a.value; })),
             series('Slugging', slg.map(function (a) { return a.value; }))], 'decimal3'),
          'Times on base per chance and total bases per at-bat. ' + names.map(function (n, j) {
            return n + ' ' + fraction(on[j]) + ' and ' + fraction(slg[j]);
          }).join(', ') + '.', 'Compare the two denominators for each hitter. Which measure better fits this job?',
          names[1] + ' slugged ' + slg[1].display + ' last year. How much did power count when we chose ' + names[0] + '?');
      } else {
        var countsPrior = roster.map(function (p) { return p.stats.gp; });
        add('prior-sample', 'Prior playing opportunities',
          chart('bar', 'Games played last season', pair.map(function (p) { return p.name; }), [series('Games',countsPrior)]),
          measure(prior) + '. ' + names[0] + ' ' + fraction(pair[0]) + ', ' + names[1] + ' ' + fraction(pair[1]) + '.',
          'Compare games played with the actual sample for ' + rateName(prior) + '.',
          names[1] + ' played ' + counts(countsPrior[1], 'game') + ' last season. How much experience did we pass over for this spot?');
      }
    });
    return out;
  }

  function usageOptions(c, d) {
    var pair = [d.snapshot.starter, d.snapshot.reserve], names = shortNames(pair);
    var pos = pair[0].position, players = pair.map(function (p) {
      return { position:pos, logs:p.logs.map(function (row) {
        return { participated:row.participated, stats:row.statistics };
      }) };
    });
    var stats = season().statistics(c.sport);
    var original = d.snapshot.statistic;
    var plan = d.adjustment === 'same' ? 'keep the split' : 'give ' + names[1] + (d.adjustment === 'more' ? ' more time' : ' less time');
    var picked = original.rateId && byId(c.rates, original.rateId);
    var saved = 'Week 3 · ' + names[0] + ' starts. We chose to ' + plan + ' based on ' +
      inSentence(picked ? rateName(picked) : original.label) + '.';
    var portraits = pair.map(function (p, i) { return portrait(byId(c.league.roster, p.id), i ? 'Reserve' : 'Starter'); });
    var out = [], logs = [], rates = [], totals = [];
    var menu = c.view.pairs.find(function (p) {
      return p.starterId === d.starterId && p.reserveId === d.reserveId;
    });
    var source = 'My Team → Performances · Board Reports → Playing time → Game by game';
    c.sources.decision = table('Original Week 3 plan · ' + original.label, ['Player','Opening role','First five','Decision'], pair.map(function (p, i) {
      var a = p.analysis;
      return [p.name, i ? 'Reserve' : 'Starter', a.rate ? a.rate.formula : a.total + ' in ' + counts(a.n, 'game'),
        i ? ({more:'More time',less:'Less time',same:'Same share'})[d.adjustment] : 'Keep starting'];
    }));
    stats.forEach(function (s) {
      if (s.positions.indexOf(pos) < 0) return;
      var r = s.rateId && byId(c.rates, s.rateId);
      // A new exhibit uses the same useful comparisons as Playing Time.
      // Preserve the original choice even for a retired or flat series.
      if (menu && s.id !== d.statisticId && (menu.statisticIds.indexOf(s.id) < 0 ||
          (menu.savedStatisticIds || []).indexOf(s.id) >= 0)) return;
      var data = players.map(function (p) { return season().analysis(p, s, c.sport, false, c.rates, c.previousSamples); });
      if (data.some(function (a) { return !a.n || r && (!a.rate || a.rate.value === null); })) return;
      var row = { stat:s, rate:r, data:data, label:r ? rateName(r) : s.label, format:r ? r.format : 'integer' };
      (r ? rates : totals).push(row);
    });
    function available(list) {
      return list.filter(function (s) { return s.data.some(function (a) { return a.values.some(function (v) { return !!v; }); }); });
    }
    var first = rates.concat(totals).find(function (row) { return row.stat.id === d.statisticId; });
    var observed = roleOrder(available(totals), c.family, pos, 0);
    var useful = roleOrder(available(rates), c.family, pos, 1);
    var total = observed[0] || totals[0], rate = useful[0] || rates[0];
    if (c.family === 'diamond' && pos !== 'P' && useful.some(function (r) { return r.rate.id === 'battingAverage'; })) {
      rate = useful.find(function (r) { return r.rate.id === 'battingAverage'; });
    }
    function history(m) {
      var key = 'usage' + stats.indexOf(m.stat);
      if (c.sources[key]) return key;
      var unit = m.rate ? rateUnit(m.rate) : m.data[0].opportunityLabel;
      c.sources[key] = table(m.stat.label + ' · ' + unit + ' · — means unavailable',
        ['Date','Opponent',pair[0].name,pair[1].name], c.games.map(function (g, i) {
          return [g.date, g.city].concat(players.map(function (p, j) {
            var log = p.logs[i], a = m.data[j];
            if (!log.participated) return 'Did not play';
            if (a.opportunities[i] == null) return 'No recorded sample';
            if (m.rate) {
              var value = week2().calculate({position:pos,stats:log.stats}, m.rate);
              return value.value === null ? fraction(value) + ' · no rate' : value.formula;
            }
            return a.values[i] + ' · ' + a.opportunities[i] + ' ' + unit.toLowerCase();
          }));
        }));
      return key;
    }
    function figures(m) {
      return m.data.map(function (a) { return m.rate ? a.rate.value : a.total; });
    }
    function samples(m) {
      return names.map(function (n, j) {
        var a = m.data[j];
        return n + ' ' + (m.rate ? fraction(a.rate) : a.total + ' in ' + counts(a.n, 'game'));
      }).join(', ');
    }
    function fan(m) {
      var a = m.data[1], sample = counts(a.n, c.event);
      if (m.rate) return names[1] + ' posted ' + a.rate.display + ' (' + m.label + ') in ' + sample +
        '. Can we really judge the split on that sample?';
      var label = a.total === 1 ? inSentence(m.label).replace(/s$/, '') : inSentence(m.label);
      return names[1] + ' recorded ' + a.total + ' ' + label + ' in ' + sample + '. Is that enough to ' + plan + '?';
    }
    function add(m, angle, title, exhibit, caption, task, question, comment) {
      var second = [first,rate,total].concat(useful,observed).find(function (s) { return s && s !== m; });
      var refs = [history(m), 'decision'];
      if (second) refs.push(history(second));
      var values = samples(m);
      out.push(option(angle + '-' + m.stat.id, angle, title, caption.indexOf(values) >= 0 ? caption : values + '. ' + caption, {
        title:title, subtitle:saved, caption:caption, chart:exhibit, portraits:portraits,
        prep:[prep('Rehearse the playing-time decision', source,
          'Compare ' + pair[0].name + ' and ' + pair[1].name + ' on ' + m.stat.label + ' from ' +
          c.games[0].date + ' to ' + c.games[4].date + '. ' + task,
          question + (second ? ' Cross-check ' + second.label + ' before defending the plan.' : ''), refs)]
      }, comment || fan(m)));
    }
    function games(m) {
      var units = m.rate ? rateUnit(m.rate) : m.data[0].opportunityLabel;
      var chances = m.data.map(function (a) { return a.opportunities.map(function (n, i) {
        return n == null ? '—' : decimal(n) + (a.atBats ? '+' + a.atBats[i] : '');
      }).join(', '); });
      var caption = units + ' in Games 1–5. ' + names[0] + ' ' + chances[0] + '. ' + names[1] + ' ' + chances[1] + '.';
      if (chances.join('').indexOf('—') >= 0) caption += ' — means no sample.';
      var id = m.rate ? 'game-rates' : 'game-totals';
      add(m, id, m.label + ' by game',
        chart('column', (m.rate ? measure(m.rate) : m.label) + ' · Games 1–5',
          c.games.map(function (g) { return 'Game ' + g.number; }),
          names.map(function (n, i) { return series(n, m.data[i].values); }), m.format), caption,
        'Choose two values on the graph and count the chances for each. Distinguish a zero from a missing observation.',
        'Which game most challenges the split?');
    }
    // A per-game rate shown one game at a time duplicates that game's total.
    var byChance = useful.filter(function (m) { return m.rate.denominatorTerms[0].key !== 'gp'; });
    [first, total, rate].concat(byChance.slice(0, 3), observed.slice(0, 2)).forEach(function (m) {
      if (m && logs.indexOf(m) < 0 && logs.length < 4) {
        if (m.rate && m.rate.denominatorTerms[0].key === 'gp' &&
            logs.some(function (t) { return t.stat.key === m.rate.numeratorTerms[0].key; })) return;
        if (!m.rate && logs.some(function (t) { return t.stat.rateId === m.stat.key + ':gp'; })) return;
        logs.push(m);
        games(m);
      }
    });
    if (total && total.data.every(function (a) { return a.opportunities.some(function (v) { return v > 0; }); })) {
      var unit = total.data[0].opportunityLabel;
      var opportunity = total.data.map(function (a) { return sum(a.opportunities); });
      var load = names.map(function (n,i) { return n + ' ' + opportunity[i] + ' ' + unit.toLowerCase(); });
      add(total, 'workload', 'How the playing time was split',
        chart('column', unit + ' by game', c.games.map(function (g) { return 'Game ' + g.number; }),
          names.map(function (n,i) { return series(n, total.data[i].opportunities); })),
        total.label + ' in Games 1–5 · ' + names[0] + ' ' + total.data[0].total + ', ' + names[1] + ' ' +
        total.data[1].total + '.' + (total.data.some(function (a) { return a.opportunities.indexOf(null)>=0; }) ?
          ' A dash marks a missing sample.' : ''),
        'Add each player’s ' + unit.toLowerCase() + '. Compare the totals with ' + inSentence(total.label) + '.',
        'Which comparison changes when you allow for playing time?',
        'The split was ' + load[0] + ' and ' + load[1] + '. Are we seeing enough of each player to tell?');
    }
    if (rate) {
      add(rate, 'pooled', 'Five-game ' + inSentence(nameRate(rate.rate)),
        chart('bar', rate.stat.label + ' · pooled opportunities', pair.map(function (p) { return p.name; }),
          [series(rate.label, figures(rate))], rate.format),
        measure(rate.rate) + '. ' + samples(rate) + '.',
        'Pool both sets of raw counts across the five games. Compare the denominators.',
        'Would treating each appearance equally give you a different picture?');
      // Leave out the same game for both players. Compare pooled counts, never
      // averages of game rates. Include the two complete fractions for OPS.
      var scenarios = c.games.map(function (g, i) {
        var subset = players.map(function (p) {
          return season().analysis({position:pos, logs:p.logs.filter(function (_, k) { return k !== i; })},
            rate.stat, c.sport, false, c.rates, c.previousSamples);
        });
        if (!rate.data.every(function (a) { return a.values[i] != null; }) ||
            !subset.every(function (a) { return a.n && a.rate.value !== null; })) return null;
        var change = sum(subset.map(function (a, j) { return Math.abs(a.rate.value - rate.data[j].rate.value); }));
        return { g:g, data:subset, change:change };
      }).filter(function (s) { return s && s.change > 0.000001; });
      scenarios.sort(function (a,b) { return b.change - a.change; }).slice(0, 2).forEach(function (s) {
        var g = s.g;
        var counts = names.map(function (n, i) {
          return n + ' ' + fraction(rate.data[i].rate) + ' to ' + fraction(s.data[i].rate);
        }).join(', ');
        var title = nameRate(rate.rate) + ' with and without Game ' + g.number;
        add(rate, 'without-' + g.number, title.length > 55 ? rate.label + ' with and without Game ' + g.number : title,
          chart('bar', rate.stat.label + ' · ' + g.city, pair.map(function (p) { return p.name; }),
            [series('All five games', figures(rate)), series('Without Game ' + g.number,
              s.data.map(function (a) { return a.rate.value; }))], rate.format),
          measure(rate.rate) + '. Omit ' + g.date + ' for both. ' + counts + '.',
          'Remove ' + g.city + ' on ' + g.date + ' from both sets of counts. Recalculate each rate.',
          'How many chances remain for each player? What can one game change?',
          fanEvidence(names[1], rate, players[1].logs[g.number - 1].stats, pos) +
          ' against ' + g.city + '. Would you ' + plan + ' without that game?');
        out[out.length - 1].angle = 'sensitivity';
      });
    }
    var ratio = useful.find(function (m) {
      return ['fgm:fga','shotsOnTarget:shots','saves:shotsFaced','kills:attacks','passCompletions:passAttempts',
        'catchPct','battingAverage','tacklesWonPct','passPct'].indexOf(m.rate.id) >= 0 &&
        m.data.every(function (a) { return a.rate.numerator <= a.rate.denominator; });
    });
    if (ratio) {
      var text = { 'fgm:fga':['Makes','Misses'], 'shotsOnTarget:shots':['On target','Other shots'],
        'saves:shotsFaced':['Saves','Goals allowed'], 'kills:attacks':['Kills','Other attacks'],
        'passCompletions:passAttempts':['Completions','Other passes'], catchPct:['Catches','Other targets'],
        battingAverage:['Hits','Other at-bats'], tacklesWonPct:['Won','Other tackles'], passPct:['Completions','Other passes'] }[ratio.rate.id];
      add(ratio, 'opportunity-mix', 'How the opportunities broke down',
        chart('stacked', measure(ratio.rate) + ' · Games 1–5', pair.map(function (p) { return p.name; }), [
          series(text[0], ratio.data.map(function (a) { return a.rate.numerator; })),
          series(text[1], ratio.data.map(function (a) { return a.rate.denominator - a.rate.numerator; }))]),
        samples(ratio) + '. The full bar counts all chances.',
        'Point to both parts of a bar. Compare the totals and the share each player converted.',
        'Which comparison is more sensitive to the number of chances?');
    }
    var spread = observed.find(function (m) {
      return m.data.every(function (a) { return a.n >= 2; }) && m.data.some(function (a) { return a.sampleSD > 0; });
    });
    if (spread) {
      var desc = spread.data.map(function (a, i) { return names[i] + ' ' + counts(a.n, 'game'); }).join(', ');
      add(spread, 'consistency', 'How steady was the production?',
        chart('column', spread.label + ' per appearance · Games 1–5', pair.map(function (p) { return p.name; }),
          [series('Average', spread.data.map(function (a) { return a.average; })),
           series('Sample SD', spread.data.map(function (a) { return a.sampleSD; }))], 'decimal2'),
        desc + '. Sample standard deviation measures spread around the average using n − 1.',
        'Compare the highs, lows and opportunities in games with an appearance. Explain both bars in the same units.',
        'Can a player be consistent simply because their opportunities were limited?');
      var target = Math.ceil(sum(spread.data.map(function (a) { return a.total; })) / sum(spread.data.map(function (a) { return a.n; })));
      var met = spread.data.map(function (a) { return season().summary(a.values, target, spread.stat.lowerIsBetter).achieved; });
      var goal = (spread.stat.lowerIsBetter ? 'At most ' : 'At least ') + target + ' · ' + spread.label;
      add(spread, 'threshold', 'How often did each hit the target?',
        chart('stacked', goal + ' per appearance · Games 1–5', pair.map(function (p) { return p.name; }),
          [series('Met target', met), series('Other games played', spread.data.map(function (a, j) { return a.n - met[j]; }))]),
        desc + '. Only appearances count. Past frequency cannot guarantee the next result.',
        'Count games meeting the target of ' + target + '. Check the direction and remove nonappearances.',
        'How would shifting the target by one change the comparison?');
    }
    return out;
  }
  function plans(c, decision) {
    var pos = decision.snapshot.starter.position;
    var focus = {
      basketball:{ PG:'assists and turnovers per minute', SG:'shot attempts and shooting accuracy',
        SF:'points and rebounds per minute', PF:'offensive rebounds per minute', C:'rebounds and blocks per minute' },
      soccer:{ DEF:c.league.config.statsVersion === 2 ? 'tackles won and clearances per 90 minutes' : 'shots and minutes',
        MID:'assists and shots per minute', FWD:'goals and shots on target', GK:'saves and shots faced' },
      volleyball:{ S:'assists per set', L:'digs per set', OH:'kills and errors per attack', MB:'blocks and kills per set', OPP:'kills and errors per attack' },
      football:{ QB:'completions and interceptions per attempt', RB:'yards per carry', WR:'catches and yards per catch', TE:'catches and yards per catch',
        K:'made kicks and attempts', P:'punt yards and punts inside the 20',
        OL:'sacks allowed and snaps', DL:'tackles and sacks per snap', LB:'tackles and sacks per snap', DB:'tackles per snap' },
      diamond:{ P:'walks and hits per inning', IF:'extra-base hits and at-bats', OF:'hits and walks per plate appearance', C:'hits and at-bats' }
    }[c.family][pos] || 'opportunities and appearances';
    var names = shortNames([decision.snapshot.starter, decision.snapshot.reserve]);
    function plan(id, label, text) { return {id:id, angle:id, label:label, detail:text, text:text}; }
    return [
      plan('two-games', 'Recheck after two games', 'After two more games, compare ' + focus + ' before revisiting the split.'),
      plan('shared-sample', 'Wait for a shared sample', 'Once both players have two more appearances, review ' + focus + ' for each.'),
      plan('small-sample', 'Watch for limited use', 'If ' + names[1] + ' sits out twice, review the split and ' + names[0] + '’s ' + focus + '.')
    ];
  }
  function build(state, league, evidence, view) {
    if (!evidence || !state.season || !state.season.decision || !state.season.decision.confirmed) return null;
    var sport = league.sportKey, family = sport.replace(/^(mens|womens)-/, '');
    if (family === 'baseball' || family === 'softball') family = 'diamond';
    view = view || season().project(state.season, league, true);
    var games = boxGames(league, view);
    if (games.length !== 5) return null;
    var scored = sum(games.map(function (g) { return g.us; })), allowed = sum(games.map(function (g) { return g.them; }));
    var w = games.filter(function (g) { return g.diff > 0; }).length, l = games.filter(function (g) { return g.diff < 0; }).length;
    var record = w + '–' + l + (family === 'soccer' ? '–' + (5 - w - l) : '');
    var unit = {volleyball:'set',soccer:'goal',diamond:'run'}[family] || 'point';
    var c = { sport:sport, family:family, previousSamples:state.season.profileVersion !== 1, unit:unit, event:family === 'soccer' || family === 'volleyball' ? 'match' : 'game',
      record:record, nickname:league.roster[0].team.nickname, games:games, view:view, league:league, sources:{}, rates:week2().catalog(sport) };
    if (c.nickname.length > 16 || league.opponents.some(function (t) {
      return t.homeCity.toLowerCase() === c.nickname.toLowerCase();
    })) c.nickname = 'Our team';
    return { metrics:[{label:family === 'soccer' ? 'Record (W–L–D)' : 'Record',value:record},
      {label:cap(unit) + 's ' + (unit === 'set' ? 'won' : 'scored'),value:String(scored)},
      {label:cap(unit) + 's ' + (unit === 'set' ? 'lost' : 'allowed'),value:String(allowed)},
      {label:cap(unit) + ' differential',value:signed(scored - allowed)}],
      groups:[group('team','Team results',teamOptions(c)),group('game','Game investigation',gameOptions(c)),
        group('signing','Recruiting',signingOptions(c,evidence)),group('lineup','Starting lineup',lineupOptions(c,state)),
        group('usage','Playing time',usageOptions(c,state.season.decision)),group('plan','What to watch',plans(c,state.season.decision))],
      sources:c.sources };
  }
  return { build:build };
}());
if (typeof module !== 'undefined' && module.exports) module.exports = BoardOpening;
