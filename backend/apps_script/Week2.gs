/* Pure Week 2 calculations and lineup rules. No service calls or player ratings. */
var Week2Core = (function () {
  'use strict';
  var DERIVED = ['ppg', 'rpg', 'apg', 'fgPct', 'threePct', 'ftPct', 'minPerGame', 'turnoversPerGame', 'savePct', 'hitPct', 'avg', 'obp', 'slg', 'era'];
  function copy(v) { return JSON.parse(JSON.stringify(v)); }
  function family(key) { return key.replace(/^(mens|womens)-/, ''); }
  function fail(message) { var e = new Error(message); e.code = e.leagueCode = 'VALIDATION'; throw e; }
  function terms(keys) { return keys.map(function (key) { return typeof key === 'string' ? { key: key, factor: 1 } : key; }); }
  function catalog(sportKey, legacy) {
    var sport = family(sportKey), rates = [];
    function add(id, statistic, denominatorLabel, numerator, denominator, positions, multiplier, format) {
      rates.push({ id: id, label: statistic + ' / ' + denominatorLabel, statistic: statistic, denominatorLabel: denominatorLabel,
        numeratorTerms: terms(numerator), denominatorTerms: terms(denominator), positions: positions,
        multiplier: multiplier || 1, format: format || 'decimal2' });
    }
    function per(keys, denominator, label, positions) {
      keys.forEach(function (pair) { add(pair[0] + ':' + denominator, pair[1], label, [pair[0]], [denominator], positions); });
    }
    var all;
    if (sport === 'basketball') {
      all = ['PG', 'SG', 'SF', 'PF', 'C'];
      var basketball = [['points', 'Points'], ['rebounds', 'Rebounds'], ['assists', 'Assists'], ['steals', 'Steals'], ['blocks', 'Blocks'], ['turnovers', 'Turnovers'], ['fgm', 'Field goals made'], ['threePm', 'Three-pointers made'], ['ftm', 'Free throws made']];
      per(basketball, 'gp', 'game', all); per(basketball, 'minutes', 'minute', all);
      add('fgm:fga', 'Field goals made', 'field-goal attempt', ['fgm'], ['fga'], all, 100, 'percent1');
      add('threePm:threePa', 'Three-pointers made', 'three-point attempt', ['threePm'], ['threePa'], all, 100, 'percent1');
      add('ftm:fta', 'Free throws made', 'free-throw attempt', ['ftm'], ['fta'], all, 100, 'percent1');
    } else if (sport === 'soccer') {
      all = ['GK', 'DEF', 'MID', 'FWD']; var field = ['DEF', 'MID', 'FWD'];
      var soccer = [['goals', 'Goals'], ['assists', 'Assists'], ['shots', 'Shots'], ['shotsOnTarget', 'Shots on target']];
      per(soccer, 'gp', 'match', field); per(soccer, 'minutes', 'minute', field);
      add('goals:shots', 'Goals', 'shot', ['goals'], ['shots'], field, 100, 'percent1');
      add('shotsOnTarget:shots', 'Shots on target', 'shot', ['shotsOnTarget'], ['shots'], field, 100, 'percent1');
      per([['saves', 'Saves'], ['goalsAllowed', 'Goals allowed'], ['cleanSheets', 'Clean sheets']], 'gp', 'match', ['GK']);
      per([['saves', 'Saves'], ['goalsAllowed', 'Goals allowed']], 'minutes', 'minute', ['GK']);
      add('saves:shotsFaced', 'Saves', 'shot faced', ['saves'], ['saves', 'goalsAllowed'], ['GK'], 100, 'percent1');
    } else if (sport === 'volleyball') {
      all = ['S', 'OH', 'OPP', 'MB', 'L'];
      var volleyball = [['kills', 'Kills'], ['assists', 'Assists'], ['aces', 'Service aces'], ['digs', 'Digs'], ['blocks', 'Blocks'], ['attackErrors', 'Attack errors'], ['serviceErrors', 'Service errors']];
      per(volleyball, 'gp', 'match', all); per(volleyball, 'sets', 'set', all);
      add('kills:attacks', 'Kills', 'attack attempt', ['kills'], ['attacks'], all, 100, 'percent1');
      add('hitting:attacks', 'Hitting efficiency', 'attack attempt', ['kills', { key: 'attackErrors', factor: -1 }], ['attacks'], all, 1, 'decimal3');
    } else if (sport === 'football') {
      per([['passYards', 'Passing yards'], ['passTd', 'Passing touchdowns'], ['interceptionsThrown', 'Interceptions thrown']], 'gp', 'game', ['QB']);
      per([['passYards', 'Passing yards'], ['passTd', 'Passing touchdowns'], ['interceptionsThrown', 'Interceptions thrown']], 'passAttempts', 'pass attempt', ['QB']);
      add('passCompletions:passAttempts', 'Pass completions', 'pass attempt', ['passCompletions'], ['passAttempts'], ['QB'], 100, 'percent1');
      per([['rushYards', 'Rushing yards'], ['rushTd', 'Rushing touchdowns']], 'gp', 'game', ['QB', 'RB']);
      per([['rushYards', 'Rushing yards'], ['rushTd', 'Rushing touchdowns']], 'rushAttempts', 'carry', ['QB', 'RB']);
      per([['receptions', 'Receptions'], ['receivingYards', 'Receiving yards'], ['receivingTd', 'Receiving touchdowns']], 'gp', 'game', ['RB', 'WR', 'TE']);
      per([['receivingYards', 'Receiving yards'], ['receivingTd', 'Receiving touchdowns']], 'receptions', 'reception', ['RB', 'WR', 'TE']);
      per([['tackles', 'Tackles'], ['sacks', 'Sacks'], ['interceptions', 'Defensive interceptions']], 'gp', 'game', ['DL', 'LB', 'DB']);
      per([['sacksAllowed', 'Sacks allowed']], 'gp', 'game', ['OL']);
      per([['fgMade', 'Field goals made']], 'gp', 'game', ['K']);
      add('fgMade:fgAttempts', 'Field goals made', 'field-goal attempt', ['fgMade'], ['fgAttempts'], ['K'], 100, 'percent1');
      per([['puntYards', 'Punting yards']], 'punts', 'punt', ['P']);
      per([['punts', 'Punts']], 'gp', 'game', ['P']);
    } else if (sport === 'baseball' || sport === 'softball') {
      var batters = sport === 'softball' ? ['P', 'C', 'IF', 'OF'] : ['C', 'IF', 'OF'];
      var batting = [['hits', 'Hits'], ['hr', 'Home runs'], ['rbi', 'Runs batted in'], ['walks', 'Walks'], ['doubles', 'Doubles'], ['triples', 'Triples']];
      per(batting, 'gp', 'game', batters);
      per([['hits', 'Hits'], ['hr', 'Home runs'], ['rbi', 'Runs batted in']], 'ab', 'at-bat', batters);
      add('battingAverage', 'Batting average', 'at-bat', ['hits'], ['ab'], batters, 1, 'decimal3');
      add('onBase', 'Times on base', 'on-base opportunity', ['hits', 'walks', 'hbp'], ['ab', 'walks', 'hbp', 'sacFlies'], batters, 1, 'decimal3');
      add('slugging', 'Total bases', 'at-bat', ['hits', 'doubles', { key: 'triples', factor: 2 }, { key: 'hr', factor: 3 }], ['ab'], batters, 1, 'decimal3');
      per([['strikeouts', 'Pitching strikeouts'], ['earnedRuns', 'Earned runs']], 'gp', 'appearance', ['P']);
      add('strikeouts:innings', 'Pitching strikeouts', 'inning', ['strikeouts'], ['outs'], ['P'], 3);
      add('era', 'Earned runs', sport === 'softball' ? '7 innings' : '9 innings', ['earnedRuns'], ['outs'], ['P'], sport === 'softball' ? 21 : 27);
    }
    // The original catalog is also used to verify archived evidence byte for
    // byte. Renaming a selector or narrowing eligibility must not alter a save.
    if (legacy) return rates;
    function scaled(key, factor) { return { key: key, factor: factor }; }
    function metric(id, label, opportunity, numerator, denominator, roles, multiplier, format) {
      add(id, label, opportunity, numerator, denominator, roles, multiplier, format);
      rates[rates.length - 1].label = label;
    }
    function pct(id, label, opportunity, made, attempts, roles) {
      metric(id, label, opportunity, [made], [attempts], roles, 100, 'percent1');
    }
    function rename(id, label) {
      var entry = rates.find(function (r) { return r.id === id; });
      entry.label = entry.statistic = label;
    }
    if (sport === 'basketball') {
      metric('astTo', 'AST/TO · Assist-to-turnover ratio', 'turnover', ['assists'], ['turnovers'], all);
      metric('efgPct', 'eFG% · Effective field goal percentage', 'field-goal attempt',
        ['fgm', scaled('threePm', 0.5)], ['fga'], all, 100, 'percent1');
      metric('tsPct', 'TS% · True shooting percentage', 'twice estimated shooting attempts',
        ['points'], [scaled('fga', 2), scaled('fta', 0.88)], all, 100, 'percent1');
      per([['offensiveRebounds', 'Offensive rebounds'], ['defensiveRebounds', 'Defensive rebounds']], 'gp', 'game', all);
      rename('fgm:fga', 'FG% · Field goal percentage');
      rename('threePm:threePa', '3P% · Three-point percentage');
      rename('ftm:fta', 'FT% · Free throw percentage');
    } else if (sport === 'soccer') {
      var defense = ['DEF','MID'];
      pct('passPct', 'Pass completion %', 'pass attempt', 'passCompletions', 'passAttempts', field);
      pct('tacklesWonPct', 'Tackles won %', 'tackle', 'tacklesWon', 'tackles', defense);
      [['interceptions','Interceptions',defense], ['tacklesWon','Tackles won',defense],
       ['clearances','Clearances',['DEF']], ['keyPasses','Key passes',field],
       ['goals','Goals',field], ['assists','Assists',field], ['goalsAllowed','Goals allowed',['GK']]].forEach(function (p) {
        metric(p[0]+'90', p[1]+' per 90 min', 'minutes', [p[0]], ['minutes'], p[2], 90);
      });
      rename('saves:shotsFaced', 'SV% · Save percentage');
      rename('goals:shots', 'Shot conversion %');
      rename('shotsOnTarget:shots', 'Shooting accuracy %');
    } else if (sport === 'volleyball') {
      rates.forEach(function (r) {
        if (/^(kills|attackErrors|blocks|hitting):/.test(r.id)) r.positions = ['OH','OPP','MB'];
        if (/^assists:/.test(r.id)) r.positions = ['S'];
      });
      rename('hitting:attacks', 'HIT% · Hitting percentage');
      pct('receptionErrorPct', 'Serve-receive error %', 'serve received', 'receptionErrors', 'receptions', ['L','OH','OPP']);
      per([['receptions','Serve receptions']], 'sets', 'set', ['L','OH','OPP']);
    } else if (sport === 'football') {
      rates.forEach(function (r) {
        if (r.id === 'sacks:gp') r.positions = ['DL','LB'];
        if (r.id === 'interceptions:gp') r.positions = ['LB','DB'];
      });
      var receivers = ['RB','WR','TE'];
      pct('catchPct', 'Catch %', 'target', 'receptions', 'targets', receivers);
      metric('yardsTarget', 'Receiving yards per target', 'target', ['receivingYards'], ['targets'], receivers);
      pct('sacksAllowedPct', 'Sacks allowed per 100 pass blocks', 'pass-blocking snap', 'sacksAllowed', 'passBlockSnaps', ['OL']);
      metric('tackles100', 'Tackles per 100 snaps', 'defensive snap', ['tackles'], ['snaps'], ['DL','LB','DB'], 100);
      metric('sacks100', 'Sacks per 100 snaps', 'defensive snap', ['sacks'], ['snaps'], ['DL','LB'], 100);
      pct('inside20Pct', 'Punts inside the 20 %', 'punt', 'inside20', 'punts', ['P']);
      pct('xpPct', 'PAT% · Extra-point accuracy', 'kick attempt', 'extraPoints', 'extraPointAttempts', ['K']);
      rename('fgMade:fgAttempts', 'FG% · Field goal percentage');
      rename('passCompletions:passAttempts', 'CMP% · Completion percentage');
    } else if (sport === 'baseball' || sport === 'softball') {
      // Hits/AB is AVG and has exactly the same sample. Keep the old ID
      // only in the archive catalog so it does not appear twice.
      rates = rates.filter(function (r) { return r.id !== 'hits:ab'; });
      rename('battingAverage', 'AVG · Batting average');
      rename('onBase', 'OBP · On-base percentage');
      rename('slugging', 'SLG · Slugging percentage');
      rename('era', 'ERA · Earned run average (' + (sport === 'softball' ? 7 : 9) + ' innings)');
      var obp = rates.find(function (r) { return r.id === 'onBase'; });
      var slg = rates.find(function (r) { return r.id === 'slugging'; });
      var ops = Object.assign({}, obp, { id: 'ops', label: 'OPS · On-base plus slugging',
        denominatorLabel: 'on-base opportunity and at-bat',
        secondNumeratorTerms: slg.numeratorTerms, secondDenominatorTerms: slg.denominatorTerms });
      ops.statistic = ops.label;
      rates.push(ops);
      metric('iso', 'ISO · Isolated power', 'at-bat', ['doubles',scaled('triples',2),scaled('hr',3)], ['ab'], batters, 1, 'decimal3');
      pct('walkRate', 'BB% · Batter walk rate', 'plate appearance', 'walks', 'plateAppearances', batters);
      pct('strikeoutRate', 'K% · Batter strikeout rate', 'plate appearance', 'battingStrikeouts', 'plateAppearances', batters);
      metric('whip', 'WHIP · Walks plus hits per inning pitched', 'pitching outs',
        ['walksAllowed','hitsAllowed'], ['outs'], ['P'], 3);
      pct('pitchingKRate', 'K% · Pitcher strikeout rate', 'batter faced', 'strikeouts', 'battersFaced', ['P']);
      pct('pitchingBBRate', 'BB% · Pitcher walk rate', 'batter faced', 'walksAllowed', 'battersFaced', ['P']);
      metric('fieldingPct', 'FLD% · Fielding percentage', 'fielding chance',
        ['putouts','fieldingAssists'], ['putouts','fieldingAssists','errors'], ['C','IF','OF'], 1, 'decimal3');
      metric('caughtStealingPct', 'CS% · Runners caught stealing', 'steal attempt against catcher',
        ['runnersCaught'], ['runnersCaught','stealsAllowed'], ['C'], 100, 'percent1');
      metric('stealPct', 'SB% · Stolen-base success', 'steal attempt', ['steals'], ['steals','caughtStealing'], batters, 100, 'percent1');
    }
    var first = {
      basketball:['astTo','efgPct','tsPct','threePm:threePa','rebounds:gp','blocks:gp'],
      soccer:['saves:shotsFaced','goalsAllowed90','tacklesWonPct','interceptions90','passPct','keyPasses90','goals90','goals:shots'],
      volleyball:['assists:sets','hitting:attacks','blocks:sets','digs:sets','receptionErrorPct'],
      football:['passCompletions:passAttempts','passYards:passAttempts','rushYards:rushAttempts','catchPct','yardsTarget','sacksAllowedPct','tackles100','sacks100','fgMade:fgAttempts','puntYards:punts'],
      diamond:['era','whip','pitchingKRate','pitchingBBRate','battingAverage','onBase','slugging','ops','iso','walkRate','strikeoutRate','caughtStealingPct','fieldingPct','stealPct']
    };
    var priority = first[sport] || first.diamond;
    rates.forEach(function (r) {
      r.lowerIsBetter = /^(goalsAllowed|turnovers|interceptionsThrown|sacksAllowed|earnedRuns|attackErrors|serviceErrors|era|whip|pitchingBBRate|strikeoutRate|receptionErrorPct)/.test(r.id);
      if ((sport === 'baseball' || sport === 'softball') && r.format === 'decimal3') r.omitLeadingZero = true;
      r.formula = symbolic(r);
    });
    return priority.map(function (id) { return rates.find(function (r) { return r.id === id; }); })
      .filter(Boolean).concat(rates.filter(function (r) { return priority.indexOf(r.id) === -1; }));
  }
  function symbolic(rate) {
    function sum(list) {
      return list.map(function (t, i) {
        return (i ? (t.factor < 0 ? ' − ' : ' + ') : '') + (Math.abs(t.factor) === 1 ? '' : Math.abs(t.factor) + ' × ') +
          t.key.replace(/([A-Z])/g,' $1').toLowerCase();
      }).join('');
    }
    function fraction(n,d) { return '(' + sum(n) + ') / (' + sum(d) + ')'; }
    return fraction(rate.numeratorTerms, rate.denominatorTerms) +
      (rate.secondNumeratorTerms ? ' + ' + fraction(rate.secondNumeratorTerms, rate.secondDenominatorTerms) : '') +
      (rate.multiplier === 1 ? '' : ' × ' + rate.multiplier);
  }
  function calculate(player, rate) {
    var stats = player.stats || {}, selected = {}, invalid = !rate || rate.positions.indexOf(player.position) === -1;
    if (!rate) return null;
    function sum(list) {
      var result = 0;
      list.forEach(function (term) {
        var value = stats[term.key]; selected[term.key] = value === undefined ? null : value;
        if (typeof value !== 'number' || !isFinite(value) || value < 0) invalid = true;
        else result += value * term.factor;
      });
      return result;
    }
    var numerator = sum(rate.numeratorTerms), denominator = sum(rate.denominatorTerms);
    var composite = !!rate.secondNumeratorTerms;
    var n2 = composite && sum(rate.secondNumeratorTerms), d2 = composite && sum(rate.secondDenominatorTerms);
    var value = !invalid && denominator > 0 && (!composite || d2 > 0) ?
      numerator * rate.multiplier / denominator + (composite ? n2 / d2 : 0) : null;
    var places = rate.format === 'decimal3' ? 3 : rate.format === 'percent1' ? 1 : 2;
    var display = value === null ? 'Unavailable' : value.toFixed(places) + (rate.format === 'percent1' ? '%' : '');
    if (rate.omitLeadingZero) display = display.replace(/^0\./, '.');
    function expression(list) { return list.map(function (term, i) { return (i ? (term.factor < 0 ? ' - ' : ' + ') : '') + (Math.abs(term.factor) !== 1 ? Math.abs(term.factor) + ' × ' : '') + String(stats[term.key] === undefined ? 'unavailable' : stats[term.key]); }).join(''); }
    var formula = '(' + expression(rate.numeratorTerms) + ') / (' + expression(rate.denominatorTerms) + ')' + (rate.multiplier !== 1 ? ' × ' + rate.multiplier : '') + ' = ' + display;
    if (composite) formula = '(' + expression(rate.numeratorTerms) + ') / (' + expression(rate.denominatorTerms) +
      ') + (' + expression(rate.secondNumeratorTerms) + ') / (' + expression(rate.secondDenominatorTerms) + ') = ' + display;
    var result = { value: value, numerator: invalid ? null : numerator, denominator: invalid ? null : denominator, multiplier: rate.multiplier, display: display, formula: formula, statistics: selected };
    if (composite) result.components = [{ numerator: result.numerator, denominator: result.denominator },
      { numerator: invalid ? null : n2, denominator: invalid ? null : d2 }];
    return result;
  }
  function lineupConfig(sportKey) {
    var sport = family(sportKey), slots = [], label;
    function add(id, name, position, kind) { slots.push({ id: id, label: name, positions: [position], kind: kind || 'starter' }); }
    if (sport === 'basketball') {
      label = 'Starting five'; [['PG', 'Point guard'], ['SG', 'Shooting guard'], ['SF', 'Small forward'], ['PF', 'Power forward'], ['C', 'Center']].forEach(function (p) { add(p[0], p[1], p[0]); });
    } else if (sport === 'soccer') {
      label = '4–3–3 formation'; add('GK', 'Goalkeeper', 'GK');
      for (var d = 1; d <= 4; d++) add('DEF' + d, 'Defender ' + d, 'DEF');
      for (var m = 1; m <= 3; m++) add('MID' + m, 'Midfielder ' + m, 'MID');
      for (var f = 1; f <= 3; f++) add('FWD' + f, 'Forward ' + f, 'FWD');
    } else if (sport === 'volleyball') {
      label = '5–1 rotation · six starters + libero'; add('S', 'Setter', 'S'); add('OH1', 'Outside hitter 1', 'OH'); add('OH2', 'Outside hitter 2', 'OH'); add('OPP', 'Opposite', 'OPP'); add('MB1', 'Middle blocker 1', 'MB'); add('MB2', 'Middle blocker 2', 'MB'); add('L', 'Libero · back-row replacement', 'L', 'specialist');
    } else if (sport === 'football') {
      label = '11 offense · 4–3 defense · kicking specialists';
      [['QB',1], ['RB',1], ['WR',3], ['TE',1], ['OL',5], ['DL',4], ['LB',3], ['DB',4], ['K',1], ['P',1]].forEach(function (p) { for (var i = 1; i <= p[1]; i++) add(p[0] + (p[1] > 1 ? i : ''), p[0] + (p[1] > 1 ? ' ' + i : ''), p[0], ['K', 'P'].indexOf(p[0]) !== -1 ? 'specialist' : 'starter'); });
    } else if (sport === 'baseball' || sport === 'softball') {
      label = 'Nine-player defensive lineup'; add('P', 'Pitcher', 'P'); add('C', 'Catcher', 'C');
      [['1B', 'First base'], ['2B', 'Second base'], ['3B', 'Third base'], ['SS', 'Shortstop']].forEach(function (p) { add(p[0], p[1], 'IF'); });
      [['LF', 'Left field'], ['CF', 'Center field'], ['RF', 'Right field']].forEach(function (p) { add(p[0], p[1], 'OF'); });
    }
    return { label: label, requiredDecisions: 3, slots: slots };
  }
  function fill(roster, config, decisions) {
    var fixed = new Map(decisions.map(function (choice) { return [choice.slotId, choice.starterId]; }));
    var reserved = new Set(Array.from(fixed.values())), used = new Map();
    // Match remaining eligible players without ranking them. Reserving all
    // student choices first prevents any automatic assignment replacing one.
    function match(slot, seen) {
      var eligible = roster.filter(function (p) { return !reserved.has(p.id) && slot.positions.indexOf(p.position) !== -1; });
      for (var i = 0; i < eligible.length; i++) {
        var player = eligible[i];
        if (seen.has(player.id)) continue;
        seen.add(player.id);
        var oldSlot = used.get(player.id);
        if (!oldSlot || match(oldSlot, seen)) { used.set(player.id, slot); return true; }
      }
      return false;
    }
    config.slots.filter(function (slot) { return !fixed.has(slot.id); }).forEach(function (slot) { match(slot, new Set()); });
    return config.slots.map(function (slot) {
      var assigned = Array.from(used.entries()).filter(function (pair) { return pair[1].id === slot.id; })[0];
      return { slotId: slot.id, playerId: fixed.get(slot.id) || (assigned ? assigned[0] : null), source: fixed.has(slot.id) ? 'student' : 'automatic' };
    });
  }
  function save(league, current, action, validating) {
    var config = lineupConfig(league.sportKey), rates = catalog(league.sportKey), roster = league.roster;
    if (!action || !Array.isArray(action.decisions) || action.decisions.length > 3 || typeof action.confirm !== 'boolean' || typeof action.recordedAt !== 'string' || !isFinite(Date.parse(action.recordedAt))) fail('Choose up to three starting decisions.');
    var slotIds = {}, starterIds = {};
    var choices = action.decisions.map(function (choice, index) {
      if (!choice || Object.keys(choice).some(function (k) { return ['slotId', 'starterId', 'alternativeId', 'rateId'].indexOf(k) === -1; })) fail('Choose a role, starter, alternative and rate for each decision.');
      var slot = config.slots.filter(function (s) { return s.id === choice.slotId; })[0];
      var starter = roster.filter(function (p) { return p.id === choice.starterId; })[0];
      var alternative = roster.filter(function (p) { return p.id === choice.alternativeId; })[0];
      var rate = rates.filter(function (r) { return r.id === choice.rateId; })[0];
      var previous = current && current.decisions && current.decisions.filter(function (d) { return d.slotId === choice.slotId && d.starterId === choice.starterId && d.alternativeId === choice.alternativeId && d.rateId === choice.rateId; })[0];
      var archived = validating && validating.decisions[index] || previous;
      if (archived && (!rate || archived.rateLabel !== rate.label || starter && rate.positions.indexOf(starter.position) < 0)) {
        var old = catalog(league.sportKey, true).find(function (r) { return r.id === choice.rateId; });
        if (old && old.label === archived.rateLabel) rate = old;
      }
      if (!slot || !starter || !alternative || starter.id === alternative.id || slotIds[slot.id] || starterIds[starter.id] || slot.positions.indexOf(starter.position) === -1 || slot.positions.indexOf(alternative.position) === -1 || !rate || rate.positions.indexOf(starter.position) === -1 || rate.positions.indexOf(alternative.position) === -1) fail('Each decision needs a different eligible starter and an eligible alternative in the same role.');
      slotIds[slot.id] = true; starterIds[starter.id] = true;
      var first = calculate(starter, rate), second = calculate(alternative, rate);
      if (first.value === null || second.value === null) fail('Choose a rate with recorded opportunities for both players.');
      function snapshot(player, calculation) { return Object.assign({ id: player.id, name: player.name, position: player.position }, calculation); }
      return previous ? copy(previous) : Object.assign({}, choice, { rateLabel: rate.label, starter: snapshot(starter, first), alternative: snapshot(alternative, second), recordedAt: action.recordedAt });
    });
    if (action.confirm && choices.length !== 3) fail('Complete all three starting decisions before confirming.');
    var assignments = fill(roster, config, choices), unfilled = assignments.filter(function (a) { return !a.playerId; }).map(function (a) { return a.slotId; });
    return { decisions: choices, assignments: assignments, confirmed: action.confirm, updatedAt: action.recordedAt, unfilledSlotIds: unfilled };
  }
  function validateSaved(league, saved) {
    if (!saved || !Array.isArray(saved.decisions) || !Array.isArray(saved.assignments) || typeof saved.confirmed !== 'boolean' || typeof saved.updatedAt !== 'string' || !isFinite(Date.parse(saved.updatedAt))) fail('Saved starting decisions are invalid.');
    var checked = save(league, null, { decisions: saved.decisions.map(function (choice) { return { slotId: choice.slotId, starterId: choice.starterId, alternativeId: choice.alternativeId, rateId: choice.rateId }; }), confirm: saved.confirmed, recordedAt: saved.updatedAt }, saved);
    saved.decisions.forEach(function (choice, i) {
      var expected = checked.decisions[i];
      if (typeof choice.recordedAt !== 'string' || !isFinite(Date.parse(choice.recordedAt)) || choice.rateLabel !== expected.rateLabel || JSON.stringify(choice.starter) !== JSON.stringify(expected.starter) || JSON.stringify(choice.alternative) !== JSON.stringify(expected.alternative)) fail('Saved starting-decision statistics are invalid.');
    });
    var slots = lineupConfig(league.sportKey).slots, seenSlots = {}, seenPlayers = {};
    if (saved.assignments.length !== slots.length) fail('Saved lineup assignments are invalid.');
    saved.assignments.forEach(function (assignment) {
      var slot = slots.filter(function (s) { return s.id === assignment.slotId; })[0];
      var chosen = checked.decisions.filter(function (d) { return d.slotId === assignment.slotId; })[0];
      var player = league.roster.filter(function (p) { return p.id === assignment.playerId; })[0];
      if (!slot || seenSlots[slot.id] || (assignment.playerId !== null && (!player || seenPlayers[player.id] || slot.positions.indexOf(player.position) === -1)) ||
          (chosen ? assignment.source !== 'student' || assignment.playerId !== chosen.starterId : assignment.source !== 'automatic')) fail('Saved lineup assignments are invalid.');
      seenSlots[slot.id] = true; if (player) seenPlayers[player.id] = true;
    });
    var unfilled = saved.assignments.filter(function (a) { return !a.playerId; }).map(function (a) { return a.slotId; });
    if (JSON.stringify(saved.unfilledSlotIds) !== JSON.stringify(unfilled)) fail('Saved lineup assignments are invalid.');
    return copy(saved);
  }
  function decorate(league) {
    var result = copy(league), rates = catalog(result.sportKey);
    result.rates = rates; result.lineupConfig = lineupConfig(result.sportKey);
    function player(p) { p.rateValues = {}; rates.filter(function (r) { return r.positions.indexOf(p.position) !== -1; }).forEach(function (rate) { p.rateValues[rate.id] = calculate(p, rate); }); }
    (result.roster || []).forEach(player); (result.candidates || []).forEach(player);
    (result.recruitingHistory || []).forEach(function (entry) { player(entry.player); });
    if (!result.lineup) result.lineup = { decisions: [], assignments: [], confirmed: false, updatedAt: null, unfilledSlotIds: [] };
    return result;
  }
  function gateLeague(league, allowRates) {
    if (!league) return league;
    var result = decorate(league);
    setTotalColumns(result);
    if (allowRates) return result;
    result.rates = []; result.lineupConfig = null; result.lineup = null;
    function strip(player) {
      delete player.rateValues;
      DERIVED.forEach(function (key) { delete player.stats[key]; });
      // v1 pitcher reports contained ERA. Keep historical innings and totals,
      // while withholding that derived number until Week 2 is available.
      function text(v) {
        if (typeof v === 'string') return v.replace(/, with a [\d.]+ ERA \((?:seven|nine)-inning basis\)/g, ', with ' + player.stats.earnedRuns + ' earned runs');
        if (Array.isArray(v)) return v.map(text);
        if (v && typeof v === 'object') Object.keys(v).forEach(function (k) { v[k] = text(v[k]); });
        return v;
      }
      if (player.report) text(player.report);
    }
    (result.roster || []).forEach(strip); (result.candidates || []).forEach(strip);
    (result.recruitingHistory || []).forEach(function (entry) { strip(entry.player); });
    (result.opponents || []).forEach(function (team) { (team.roster || []).forEach(strip); });
    ['rosterColumns', 'statColumns'].forEach(function (key) { result.config[key] = result.config[key].filter(function (col) { return DERIVED.indexOf(col.key) === -1; }); });
    return result;
  }
  function setTotalColumns(result) {
    result.config.rosterColumns = result.config.rosterColumns.filter(function (col) { return DERIVED.indexOf(col.key) === -1; });
    var extra = family(result.sportKey) === 'basketball' ? [['minutes', 'MIN']] : ['baseball', 'softball'].indexOf(family(result.sportKey)) !== -1 ? [['hbp', 'HBP'], ['sacFlies', 'SF'], ['outs', 'OUTS']] : [];
    extra.forEach(function (p) { if (!result.config.statColumns.some(function (c) { return c.key === p[0]; })) result.config.statColumns.push({ key: p[0], label: p[1] }); });
    // Every sport starts with totals; basketball and diamond formerly defaulted
    // to rates. Include meaningful totals instead of leaving an empty table.
    var totals = {
      basketball: [['gp','GP'], ['points','PTS'], ['rebounds','REB'], ['assists','AST'], ['fgm','FGM'], ['fga','FGA']],
      baseball: [['gp','GP'], ['hits','H'], ['ab','AB'], ['hr','HR'], ['rbi','RBI'], ['earnedRuns','ER'], ['strikeouts','SO']],
      softball: [['gp','GP'], ['hits','H'], ['ab','AB'], ['hr','HR'], ['rbi','RBI'], ['earnedRuns','ER'], ['strikeouts','SO']]
    };
    if (totals[family(result.sportKey)]) result.config.rosterColumns = totals[family(result.sportKey)].map(function (p) { return { key: p[0], label: p[1] }; });
    // Role metadata travels with the columns to keep scouting, profiles,
    // comparisons and the roster in agreement about applicable totals.
    var f = family(result.sportKey), roles = {}, extras = [];
    function group(positions, columns) {
      columns.forEach(function (item) {
        var key = Array.isArray(item) ? item[0] : item;
        roles[key] = positions;
        if (Array.isArray(item)) extras.push(item);
      });
    }
    if (f === 'basketball') {
      group(['PG','SG','SF','PF','C'], [['offensiveRebounds','OREB'],['defensiveRebounds','DREB']]);
    } else if (f === 'soccer') {
      group(['GK'], ['saves','goalsAllowed','cleanSheets','savePct']);
      group(['DEF','MID','FWD'], ['goals','assists','shots','shotsOnTarget',['passAttempts','PASS ATT'],['passCompletions','PASS CMP'],['keyPasses','KP']]);
      group(['DEF','MID'], [['tackles','TKL'],['tacklesWon','TKL W'],['interceptions','INT']]);
      group(['DEF'], [['clearances','CLR']]);
    } else if (f === 'volleyball') {
      group(['OH','OPP','MB'], ['kills','attacks','hitPct','attackErrors','blocks',['blockAssists','BA'],['soloBlocks','BS']]);
      group(['S','OH','OPP','MB','L'], [['serviceErrors','SE']]);
      group(['L','OH','OPP'], [['receptions','REC'],['receptionErrors','RE']]);
    } else if (f === 'football') {
      group(['QB'], ['passCompletions','passAttempts','passYards','passTd','interceptionsThrown']);
      group(['QB','RB'], ['rushYards','rushAttempts','rushTd']);
      group(['RB','WR','TE'], ['receptions','receivingYards','receivingTd',['targets','TGT']]);
      group(['DL','LB','DB'], ['tackles']);
      group(['DL','LB'], ['sacks']);
      group(['LB','DB'], ['interceptions']);
      group(['OL'], ['sacksAllowed',['passBlockSnaps','PB SN']]);
      group(['K'], ['fgAttempts','fgMade',['extraPoints','XP'],['extraPointAttempts','XPA']]);
      group(['P'], ['punts','puntYards',['inside20','IN20']]);
      extras.push(['snaps','SN']);
    } else {
      var batters = f === 'softball' ? ['P','C','IF','OF'] : ['C','IF','OF'];
      group(batters, ['ab','hits','doubles','triples','hr','rbi','walks','avg','obp','slg','hbp','sacFlies',
        ['plateAppearances','PA'],['sacHits','SH'],['battingStrikeouts','K'],['steals','SB'],['caughtStealing','CS']]);
      group(['P'], ['ip','outs','earnedRuns','strikeouts','era',['hitsAllowed','H ALW'],['walksAllowed','BB ALW'],['battersFaced','BF']]);
      group(['C','IF','OF'], [['putouts','PO'],['fieldingAssists','A'],['errors','E']]);
      group(['C'], [['runnersCaught','CS DEF'],['stealsAllowed','SB ALW']]);
    }
    extras.forEach(function (pair) {
      if (result.roster.some(function (p) { return p.stats[pair[0]] !== undefined; })) {
        result.config.statColumns.push({key:pair[0],label:pair[1]});
      }
    });
    result.config.statColumns.concat(result.config.rosterColumns).forEach(function (col) {
      if (roles[col.key]) col.positions = roles[col.key];
    });
    return result;
  }
  return { catalog: catalog, calculate: calculate, lineupConfig: lineupConfig, fill: fill, save: save, validateSaved: validateSaved, decorate: decorate, gateLeague: gateLeague, derivedKeys: DERIVED.slice() };
}());
if (typeof module !== 'undefined' && module.exports) module.exports = Week2Core;
