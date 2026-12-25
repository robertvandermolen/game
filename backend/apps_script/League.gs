/* Versioned fictional league generator and recruitment rules; no service calls. */
var LeagueCore = (function () {
  'use strict';

  var ALIASES = { basketball: 'womens-basketball', soccer: 'womens-soccer', volleyball: 'womens-volleyball' };
  var CONFIGS = {};
  var PORTRAIT_POOLS = {
    'mens-basketball': [
      'mb00', 'mb01', 'mb02', 'mb03', 'mb04', 'mb05', 'mb06', 'mb07', 'mb08', 'mb09', 'mb10', 'mb11',
      'mb12', 'mb13', 'mb14', 'mb15', 'mb16', 'mb17', 'mb18', 'mb19', 'mb20', 'mb21', 'mb22', 'mb23',
      'mb24', 'mb25', 'mb26', 'mb27'
    ],
    'womens-basketball': [
      'wb00', 'wb01', 'wb02', 'wb03', 'wb04', 'wb07', 'wb08', 'wb09', 'wb10', 'wb11', 'wb12', 'wb13',
      'wb17', 'wb18', 'wb21', 'wb22', 'wb23', 'wb26', 'wb27', 'wb28', 'wb34', 'wb37', 'wb38', 'wb39',
      'wb40', 'wb42', 'wb43', 'wb44'
    ],
    'mens-soccer': [
      'ms02', 'ms03', 'ms04', 'ms05', 'ms06', 'ms07', 'ms08', 'ms09', 'ms10', 'ms11', 'ms13', 'ms14',
      'ms15', 'ms16', 'ms17', 'ms19', 'ms20', 'ms21', 'ms22', 'ms23', 'ms24', 'ms26', 'ms27', 'ms28',
      'ms30', 'ms31', 'ms33', 'ms34', 'ms35', 'ms36', 'ms37', 'ms38', 'ms39', 'ms46', 'ms47', 'ms48',
      'ms50', 'ms51', 'ms52', 'ms53'
    ],
    'womens-soccer': [
      'ws02', 'ws03', 'ws04', 'ws05', 'ws06', 'ws07', 'ws08', 'ws09', 'ws10', 'ws11', 'ws12', 'ws13',
      'ws14', 'ws15', 'ws16', 'ws17', 'ws19', 'ws20', 'ws24', 'ws26', 'ws27', 'ws28', 'ws29', 'ws30',
      'ws32', 'ws39', 'ws40', 'ws41', 'ws42', 'ws43', 'ws44', 'ws45', 'ws46', 'ws47', 'ws48', 'ws49',
      'ws50', 'ws51', 'ws52', 'ws53', 'ws54', 'ws55', 'ws56', 'ws57', 'ws58', 'ws59'
    ],
    'mens-volleyball': [
      'mv00', 'mv01', 'mv02', 'mv04', 'mv05', 'mv06', 'mv07', 'mv08', 'mv09', 'mv12', 'mv14', 'mv15',
      'mv16', 'mv17', 'mv18', 'mv19', 'mv20', 'mv21', 'mv22', 'mv23', 'mv24', 'mv25', 'mv40', 'mv42',
      'mv43', 'mv44', 'mv48', 'mv49'
    ],
    'womens-volleyball': [
      'wv00', 'wv01', 'wv02', 'wv03', 'wv04', 'wv05', 'wv06', 'wv07', 'wv08', 'wv09', 'wv10', 'wv11',
      'wv12', 'wv13', 'wv14', 'wv15', 'wv16', 'wv17', 'wv18', 'wv20', 'wv21', 'wv22', 'wv23', 'wv24',
      'wv25', 'wv27', 'wv30', 'wv31', 'wv32', 'wv33', 'wv34'
    ],
    'football': [
      'fb00', 'fb01', 'fb02', 'fb03', 'fb04', 'fb05', 'fb06', 'fb07', 'fb10', 'fb12', 'fb13', 'fb14',
      'fb18', 'fb20', 'fb21', 'fb22', 'fb23', 'fb25', 'fb27', 'fb28', 'fb29', 'fb30', 'fb32', 'fb35',
      'fb36', 'fb37', 'fb38', 'fb39', 'fb40', 'fb41', 'fb42', 'fb43', 'fb44', 'fb46', 'fb51', 'fb54',
      'fb55', 'fb56', 'fb57', 'fb58', 'fb59', 'fb60', 'fb62', 'fb63', 'fb64', 'fb65', 'fb66', 'fb67',
      'fb69', 'fb70', 'fb71', 'fb72', 'fb73', 'fb76', 'fb77', 'fb78', 'fb80', 'fb82', 'fb83', 'fb84',
      'fb85', 'fb86', 'fb90', 'fb91', 'fb93', 'fb94'
    ],
    'softball': [
      'sb00', 'sb01', 'sb02', 'sb03', 'sb04', 'sb05', 'sb06', 'sb07', 'sb08', 'sb09', 'sb10', 'sb11',
      'sb12', 'sb13', 'sb14', 'sb15', 'sb16', 'sb17', 'sb18', 'sb19', 'sb20', 'sb21', 'sb23', 'sb24',
      'sb25', 'sb28', 'sb29', 'sb35', 'sb50', 'sb51', 'sb52', 'sb53'
    ],
    'baseball': [
      'ba02', 'ba03', 'ba04', 'ba05', 'ba06', 'ba07', 'ba08', 'ba09', 'ba10', 'ba11', 'ba13', 'ba14',
      'ba15', 'ba16', 'ba17', 'ba19', 'ba20', 'ba21', 'ba22', 'ba23', 'ba24', 'ba26', 'ba27', 'ba28',
      'ba30', 'ba31', 'ba33', 'ba34', 'ba35', 'ba36', 'ba37', 'ba38', 'ba39', 'ba46', 'ba47', 'ba48',
      'ba50', 'ba51', 'ba52', 'ba53'
    ]
  };
  var KEEPER_PORTRAITS = ['ws28', 'ws29', 'ws40', 'ws41', 'ws42', 'ws43', 'ws44'];
  var FIRST = ['Avery', 'Jordan', 'Morgan', 'Casey', 'Riley', 'Cameron', 'Taylor', 'Quinn', 'Alex', 'Parker', 'Drew', 'Rowan', 'Reese', 'Skyler', 'Hayden', 'Sage', 'Elliot', 'Jamie', 'Robin', 'Emery', 'Marley', 'Finley', 'Dakota', 'Blair', 'Kendall', 'Micah', 'Remy', 'Shiloh', 'Arden', 'Frankie', 'Lane', 'Dallas', 'Devin', 'Sidney', 'Kerry', 'Tatum', 'Charlie', 'Jules', 'Noel', 'River'];
  var LAST = ['Ashford', 'Bellamy', 'Calder', 'Dunford', 'Ellery', 'Fenwick', 'Grantham', 'Hartwell', 'Ivers', 'Jensen', 'Keaton', 'Larkin', 'Merritt', 'North', 'Oakley', 'Perrin', 'Reed', 'Sutton', 'Thorne', 'Underwood', 'Vale', 'Whitmore', 'York', 'Zeller', 'Bennett', 'Castell', 'Dorsey', 'Everett', 'Fletcher', 'Garrison', 'Hollis', 'Irving', 'Kessler', 'Langford', 'Marlow', 'Norwood', 'Prescott', 'Ramsey', 'Sterling', 'Talbot', 'Voss', 'Winfield', 'Briar', 'Corbin', 'Delaney', 'Fairchild', 'Gentry', 'Haven', 'Lennox', 'Monroe', 'Nash', 'Orton', 'Paxton', 'Roswell', 'Selwyn', 'Tanner', 'Vernon', 'Wren', 'Winslow', 'Lowell'];
  var CITIES = ['Briar Falls', 'Cedar Point', 'Lakehaven', 'Northbridge', 'Ash Grove', 'Silver Creek', 'Westhaven', 'Oak Harbor', 'Pine Crossing', 'Maple Ridge', 'Fox Hollow', 'Riverbend'];
  var NICKS = ['Foxes', 'Comets', 'Summit', 'Tempest', 'Wings', 'Breakers', 'Royals', 'Pilots', 'Mustangs', 'Anchors', 'Guardians', 'Inferno'];
  var COLORS = ['#214C78', '#6A304B', '#285749', '#704B20', '#3F3972', '#314E65', '#693B31', '#244D60'];

  function column(key, label, format) {
    var result = { key: key, label: label };
    if (format) result.format = format;
    return result;
  }
  function configure(keys, family, label, positions, needs, budget, basePrice, games, columns, allColumns, money) {
    if (!object(money) || typeof money.currency !== 'string' || !/^[A-Z]{3}$/.test(money.currency) ||
        typeof money.currencyLabel !== 'string' || !money.currencyLabel.trim() || money.currencyLabel.trim().length > 32 ||
        /[\u0000-\u001F\u007F]/.test(money.currencyLabel)) {
      fail('VALIDATION', 'Configure a three-letter uppercase currency and a nonempty label of at most 32 characters.');
    }
    keys.forEach(function (key) {
      CONFIGS[key] = {
        sportKey: key, family: family,
        sportLabel: (key.indexOf('mens-') === 0 ? "Men's " : key.indexOf('womens-') === 0 ? "Women's " : '') + label,
        positions: positions.map(function (p) { return { position: p[0], label: p[1], total: p[2] }; }),
        needs: needs, startingBudget: budget, basePrice: basePrice, games: games,
        currency: money.currency, currencyLabel: money.currencyLabel.trim(),
        totalSpots: positions.reduce(function (sum, p) { return sum + p[2]; }, 0),
        rosterColumns: columns, statColumns: allColumns || columns
      };
    });
  }
  configure(['mens-basketball', 'womens-basketball'], 'basketball', 'Basketball',
    [['PG', 'Point guard', 2], ['SG', 'Shooting guard', 2], ['SF', 'Small forward', 3], ['PF', 'Power forward', 2], ['C', 'Center', 3]],
    ['PG', 'SF', 'C'], 420000, 85000, 30,
    [column('gp', 'GP'), column('ppg', 'PPG', 'decimal1'), column('rpg', 'RPG', 'decimal1'), column('apg', 'APG', 'decimal1'), column('fgPct', 'FG%', 'percent1')],
    [column('gp', 'GP'), column('points', 'PTS'), column('rebounds', 'REB'), column('assists', 'AST'), column('steals', 'STL'), column('blocks', 'BLK'), column('turnovers', 'TO'), column('fgm', 'FGM'), column('fga', 'FGA'), column('threePm', '3PM'), column('threePa', '3PA'), column('ftm', 'FTM'), column('fta', 'FTA'), column('fgPct', 'FG%', 'percent1')], { currency: 'USD', currencyLabel: 'USD' });
  configure(['mens-soccer', 'womens-soccer'], 'soccer', 'Soccer',
    [['GK', 'Goalkeeper', 2], ['DEF', 'Defender', 7], ['MID', 'Midfielder', 7], ['FWD', 'Forward', 6]],
    ['GK', 'DEF', 'MID', 'FWD'], 500000, 80000, 22,
    [column('gp', 'GP'), column('goals', 'G'), column('assists', 'A'), column('shots', 'SH'), column('saves', 'SV'), column('cleanSheets', 'CS')],
    [column('gp', 'GP'), column('minutes', 'MIN'), column('goals', 'G'), column('assists', 'A'), column('shots', 'SH'), column('shotsOnTarget', 'SOT'), column('saves', 'SV'), column('goalsAllowed', 'GA'), column('cleanSheets', 'CS'), column('savePct', 'SV%', 'percent1')], { currency: 'USD', currencyLabel: 'USD' });
  configure(['mens-volleyball', 'womens-volleyball'], 'volleyball', 'Volleyball',
    [['S', 'Setter', 3], ['OH', 'Outside hitter', 4], ['OPP', 'Opposite', 3], ['MB', 'Middle blocker', 4], ['L', 'Libero', 2]],
    ['S', 'OH', 'MB'], 360000, 70000, 30,
    [column('gp', 'GP'), column('kills', 'K'), column('assists', 'AST'), column('digs', 'DIG'), column('blocks', 'BLK'), column('hitPct', 'HIT%', 'decimal3')],
    [column('gp', 'GP'), column('sets', 'SETS'), column('kills', 'K'), column('attackErrors', 'ERR'), column('attacks', 'ATT'), column('hitPct', 'HIT%', 'decimal3'), column('assists', 'AST'), column('aces', 'ACE'), column('digs', 'DIG'), column('blocks', 'BLK')], { currency: 'USD', currencyLabel: 'USD' });
  configure(['football'], 'football', 'Football',
    [['QB', 'Quarterback', 3], ['RB', 'Running back', 4], ['WR', 'Wide receiver', 7], ['TE', 'Tight end', 3], ['OL', 'Offensive line', 8], ['DL', 'Defensive line', 7], ['LB', 'Linebacker', 5], ['DB', 'Defensive back', 6], ['K', 'Kicker', 1], ['P', 'Punter', 1]],
    ['QB', 'WR', 'OL', 'DL', 'DB'], 650000, 80000, 12,
    [column('gp', 'GP'), column('passYards', 'PASS YDS'), column('rushYards', 'RUSH YDS'), column('receptions', 'REC'), column('tackles', 'TKL'), column('sacks', 'SACK')],
    [column('gp', 'GP'), column('passCompletions', 'CMP'), column('passAttempts', 'ATT'), column('passYards', 'PASS YDS'), column('passTd', 'PASS TD'), column('interceptionsThrown', 'INT'), column('rushAttempts', 'RUSH ATT'), column('rushYards', 'RUSH YDS'), column('rushTd', 'RUSH TD'), column('receptions', 'REC'), column('receivingYards', 'REC YDS'), column('receivingTd', 'REC TD'), column('tackles', 'TKL'), column('sacks', 'SACK'), column('interceptions', 'DEF INT'), column('sacksAllowed', 'SACK ALW'), column('fgMade', 'FGM'), column('fgAttempts', 'FGA'), column('punts', 'PUNTS'), column('puntYards', 'PUNT YDS')], { currency: 'USD', currencyLabel: 'USD' });
  var diamondColumns = [column('gp', 'GP'), column('avg', 'AVG', 'decimal3'), column('hr', 'HR'), column('rbi', 'RBI'), column('era', 'ERA', 'decimal2'), column('strikeouts', 'SO')];
  var diamondStats = [column('gp', 'GP'), column('ab', 'AB'), column('hits', 'H'), column('doubles', '2B'), column('triples', '3B'), column('hr', 'HR'), column('rbi', 'RBI'), column('walks', 'BB'), column('avg', 'AVG', 'decimal3'), column('obp', 'OBP', 'decimal3'), column('slg', 'SLG', 'decimal3'), column('ip', 'IP'), column('earnedRuns', 'ER'), column('strikeouts', 'SO'), column('era', 'ERA', 'decimal2')];
  configure(['baseball'], 'baseball', 'Baseball', [['P', 'Pitcher', 12], ['C', 'Catcher', 2], ['IF', 'Infielder', 7], ['OF', 'Outfielder', 5]], ['P', 'C', 'IF', 'OF'], 500000, 80000, 60, diamondColumns, diamondStats, { currency: 'USD', currencyLabel: 'USD' });
  configure(['softball'], 'softball', 'Softball', [['P', 'Pitcher', 6], ['C', 'Catcher', 2], ['IF', 'Infielder', 7], ['OF', 'Outfielder', 5]], ['P', 'C', 'IF', 'OF'], 400000, 65000, 48, diamondColumns, diamondStats, { currency: 'USD', currencyLabel: 'USD' });

  function fail(code, message) {
    var error = new Error(message);
    error.code = code;
    error.leagueCode = code;
    throw error;
  }
  function object(value) { return value !== null && Object.prototype.toString.call(value) === '[object Object]'; }
  function copy(value) { return JSON.parse(JSON.stringify(value)); }
  function sportKeyFor(sport) {
    var key = Object.prototype.hasOwnProperty.call(ALIASES, sport) ? ALIASES[sport] : sport;
    if (!Object.prototype.hasOwnProperty.call(CONFIGS, key)) fail('VALIDATION', 'Choose a supported sport.');
    return key;
  }
  function rng(seed) {
    var h = 2166136261;
    for (var i = 0; i < seed.length; i += 1) h = Math.imul(h ^ seed.charCodeAt(i), 16777619) >>> 0;
    return function () {
      h = (h + 0x6D2B79F5) >>> 0;
      var t = Math.imul(h ^ (h >>> 15), 1 | h);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function integer(random, low, high) { return low + Math.floor(random() * (high - low + 1)); }
  function round(value, places) { var factor = Math.pow(10, places); return Math.round(value * factor) / factor; }
  function shuffle(values, random) {
    var result = values.slice();
    for (var i = result.length - 1; i > 0; i -= 1) {
      var j = integer(random, 0, i); var value = result[i]; result[i] = result[j]; result[j] = value;
    }
    return result;
  }
  function configFor(state) { return CONFIGS[state.sportKey]; }
  function initialRoles(config) {
    var roles = [];
    config.positions.forEach(function (p) {
      var count = p.total - config.needs.filter(function (key) { return key === p.position; }).length;
      for (var i = 0; i < count; i += 1) roles.push(p.position);
    });
    return roles;
  }
  function candidateRoles(config) {
    var roles = config.family === 'football' ? config.needs : config.positions.map(function (p) { return p.position; });
    var result = [];
    for (var i = 0; i < 15; i += 1) result.push(roles[i % roles.length]);
    return result;
  }
  function positionLabel(config, key) { return config.positions.filter(function (p) { return p.position === key; })[0].label; }
  function teamFrom(org) {
    return { name: org.homeCity + ' ' + org.nickname, homeCity: org.homeCity, nickname: org.nickname, logoId: org.logoId, primaryColor: org.primaryColor, secondaryColor: org.secondaryColor };
  }
  function record(random, config) {
    var draws = config.family === 'soccer' ? integer(random, 1, 5) : 0;
    var wins = integer(random, Math.floor(config.games * 0.3), Math.floor(config.games * 0.7));
    var result = { wins: wins, losses: config.games - wins - draws };
    if (config.family === 'soccer') result.draws = draws;
    return result;
  }
  function teamHistory(random, config) {
    return [2025, 2024, 2023].map(function (year) { return Object.assign({ seasonLabel: year + ' season' }, record(random, config)); });
  }
  function balancedHistories(state, config) {
    // Tally fictional results for completed seasons only. Five teams play an
    // equal number of historical games: each pair gets the same base count,
    // plus one meeting on each edge of a five-team ring when two games remain.
    // A result always contributes a win and loss, or two soccer draws. No
    // schedule, game engine, future result or player-performance model is stored.
    if (config.games % 2 !== 0) fail('VALIDATION', 'The configured historical game count must be even.');
    var random = rng(state.seed + '|history-balanced|' + state.sportKey);
    var histories = [[], [], [], [], []];
    var baseMeetings = Math.floor(config.games / 4), extraRing = config.games % 4 === 2;
    [2025, 2024, 2023].forEach(function (year) {
      var records = histories.map(function () {
        var result = { seasonLabel: year + ' season', wins: 0, losses: 0 };
        if (config.family === 'soccer') result.draws = 0;
        return result;
      });
      for (var first = 0; first < 5; first += 1) {
        for (var second = first + 1; second < 5; second += 1) {
          var adjacent = second - first === 1 || (first === 0 && second === 4);
          var meetings = baseMeetings + (extraRing && adjacent ? 1 : 0);
          for (var game = 0; game < meetings; game += 1) {
            if (config.family === 'soccer' && random() < 0.18) {
              records[first].draws += 1; records[second].draws += 1;
            } else {
              var winner = random() < 0.5 ? first : second;
              var loser = winner === first ? second : first;
              records[winner].wins += 1; records[loser].losses += 1;
            }
          }
        }
      }
      records.forEach(function (value, team) { histories[team].push(value); });
    });
    return histories;
  }
  function statsFor(random, config, position, version) {
    // Version 1 is immutable: existing leagues regenerate their original stats.
    // New leagues broaden independent opportunities, without a hidden rating.
    var gp = integer(random, Math.ceil(config.games * (version === 2 ? 0.4 : 0.63)), config.games);
    var s = { gp: gp };
    if (config.family === 'basketball') {
      s.minutes = gp * integer(random, version === 2 ? 8 : 16, 33);
      s.fga = gp * integer(random, version === 2 ? 2 : 5, version === 2 ? Math.min(15, Math.max(4, Math.floor(s.minutes / gp * 0.55))) : 15); s.fgm = Math.round(s.fga * (integer(random, 35, 55) / 100));
      s.threePa = Math.round(s.fga * (position === 'C' ? 0.05 : integer(random, 15, 48) / 100));
      s.threePm = Math.min(s.fgm, Math.round(s.threePa * integer(random, 24, 40) / 100));
      s.fta = gp * integer(random, 1, 5); s.ftm = Math.round(s.fta * integer(random, 62, 90) / 100);
      s.points = 2 * s.fgm + s.threePm + s.ftm;
      s.offensiveRebounds = gp * integer(random, 1, position === 'C' || position === 'PF' ? 3 : 2);
      s.defensiveRebounds = gp * integer(random, 2, position === 'C' || position === 'PF' ? 6 : 4);
      s.rebounds = s.offensiveRebounds + s.defensiveRebounds;
      s.assists = gp * integer(random, 1, position === 'PG' ? 7 : 4);
      s.steals = integer(random, Math.floor(gp / 2), gp * 2); s.blocks = integer(random, 3, position === 'C' ? gp * 2 : gp);
      s.turnovers = gp * integer(random, 1, 3);
      s.ppg = round(s.points / gp, 1); s.rpg = round(s.rebounds / gp, 1); s.apg = round(s.assists / gp, 1);
      s.fgPct = round(100 * s.fgm / s.fga, 1);
    } else if (config.family === 'soccer') {
      s.minutes = gp * integer(random, version === 2 ? 20 : 48, 90);
      s.goals = position === 'GK' ? 0 : integer(random, 0, position === 'FWD' ? 13 : position === 'MID' ? 7 : 3);
      s.assists = position === 'GK' ? 0 : integer(random, 0, position === 'MID' ? 9 : 5);
      s.shotsOnTarget = position === 'GK' ? 0 : s.goals + integer(random, 3, 22);
      s.shots = position === 'GK' ? 0 : s.shotsOnTarget + integer(random, 5, 34);
      s.saves = position === 'GK' ? integer(random, gp * 2, gp * 6) : 0;
      s.goalsAllowed = position === 'GK' ? integer(random, gp, gp * 2) : 0;
      s.cleanSheets = position === 'GK' ? integer(random, 1, Math.floor(gp / 3)) : 0;
      s.savePct = position === 'GK' ? round(100 * s.saves / (s.saves + s.goalsAllowed), 1) : null;
    } else if (config.family === 'volleyball') {
      s.sets = gp * integer(random, version === 2 ? 1 : 3, 4);
      s.attacks = s.sets * integer(random, position === 'L' || position === 'S' ? 1 : 4, position === 'L' || position === 'S' ? 2 : 9);
      s.kills = Math.round(s.attacks * integer(random, 29, 48) / 100);
      s.attackErrors = Math.round(s.attacks * integer(random, 9, 23) / 100);
      s.hitPct = round((s.kills - s.attackErrors) / s.attacks, 3);
      s.assists = position === 'S' ? s.sets * integer(random, 7, 11) : integer(random, 6, 70);
      s.aces = integer(random, 8, 43); s.serviceErrors = integer(random, 10, 57);
      s.digs = s.sets * integer(random, position === 'L' ? 3 : 1, position === 'L' ? 6 : 3);
      s.soloBlocks = position === 'L' ? 0 : integer(random, 4, position === 'MB' ? 27 : 15);
      s.blockAssists = position === 'L' ? 0 : integer(random, 10, position === 'MB' ? 75 : 35);
      s.blocks = s.soloBlocks + s.blockAssists;
    } else if (config.family === 'football') {
      ['passAttempts', 'passCompletions', 'passYards', 'passTd', 'interceptionsThrown', 'rushAttempts', 'rushYards', 'rushTd', 'receptions', 'receivingYards', 'receivingTd', 'tackles', 'sacks', 'interceptions', 'sacksAllowed', 'fgMade', 'fgAttempts', 'punts', 'puntYards'].forEach(function (key) { s[key] = 0; });
      if (position === 'QB') {
        s.passAttempts = gp * integer(random, 19, 33); s.passCompletions = Math.round(s.passAttempts * integer(random, 52, 69) / 100);
        s.passYards = s.passCompletions * integer(random, 9, 14); s.passTd = integer(random, gp, gp * 2);
        s.interceptionsThrown = integer(random, 3, 12);
      }
      if (position === 'QB' || position === 'RB') {
        s.rushAttempts = gp * integer(random, position === 'QB' ? 2 : 9, position === 'QB' ? 7 : 20);
        s.rushYards = Math.round(s.rushAttempts * integer(random, 28, 58) / 10); s.rushTd = integer(random, 1, gp);
      }
      if (['WR', 'TE', 'RB'].indexOf(position) !== -1) {
        s.receptions = gp * integer(random, 2, 6); s.receivingYards = s.receptions * integer(random, 8, 17); s.receivingTd = integer(random, 1, gp);
      }
      if (['DL', 'LB', 'DB'].indexOf(position) !== -1) {
        s.tackles = gp * integer(random, 3, 9); s.sacks = integer(random, 0, position === 'DL' ? 9 : 4); s.interceptions = position === 'DL' ? 0 : integer(random, 0, 5);
      }
      if (position === 'OL') s.sacksAllowed = integer(random, 1, 8);
      if (position === 'K') { s.fgAttempts = integer(random, 12, 25); s.fgMade = s.fgAttempts - integer(random, 2, 6); }
      if (position === 'P') { s.punts = gp * integer(random, 3, 6); s.puntYards = s.punts * integer(random, 37, 45); }
    } else {
      var pitcher = position === 'P';
      s.ab = pitcher && config.family === 'baseball' ? 0 : gp * integer(random, 2, 4);
      s.hits = Math.round(s.ab * integer(random, 21, 34) / 100);
      s.hr = Math.floor(s.hits * integer(random, 3, 18) / 100); s.triples = Math.floor(s.hits * integer(random, 0, 5) / 100);
      s.doubles = Math.floor(s.hits * integer(random, 12, 27) / 100);
      s.rbi = s.ab ? integer(random, s.hr, Math.max(s.hr, Math.floor(s.hits * 0.9))) : 0;
      s.walks = s.ab ? integer(random, 8, 29) : 0; s.hbp = s.ab ? integer(random, 0, 6) : 0; s.sacFlies = s.ab ? integer(random, 0, 4) : 0;
      s.avg = s.ab ? round(s.hits / s.ab, 3) : null;
      s.obp = s.ab ? round((s.hits + s.walks + s.hbp) / (s.ab + s.walks + s.hbp + s.sacFlies), 3) : null;
      s.slg = s.ab ? round((s.hits + s.doubles + 2 * s.triples + 3 * s.hr) / s.ab, 3) : null;
      s.outs = pitcher ? integer(random, config.family === 'softball' ? 120 : 90, config.family === 'softball' ? 420 : 270) : 0;
      s.ip = Math.floor(s.outs / 3) + '.' + (s.outs % 3);
      s.earnedRuns = pitcher ? Math.round(s.outs * integer(random, 23, 49) / 270) : 0;
      s.strikeouts = pitcher ? Math.round(s.outs * integer(random, 20, 37) / 100) : 0;
      s.era = pitcher ? round((config.family === 'softball' ? 21 : 27) * s.earnedRuns / s.outs, 2) : null;
    }
    return s;
  }

  // New totals have their own stream. Existing generations keep the exact
  // original player and report draws and never receive projected new totals.
  function additionalStats(s, sport, position, random) {
    function draw(low, high) { return integer(random, low, high); }
    function share(n, low, high) { return Math.round(n * draw(low, high) / 100); }
    if (sport === 'soccer' && position !== 'GK') {
      var matches = s.minutes / 90;
      s.passAttempts = Math.max(s.assists, Math.round(matches * (position === 'FWD' ? draw(13,36) : draw(28,74))));
      s.passCompletions = Math.max(s.assists, share(s.passAttempts, 61, 93));
      s.keyPasses = Math.min(s.passCompletions-s.assists, Math.round(matches * draw(2, position === 'MID' ? 31 : 17) / 10));
      if (position !== 'FWD') {
        s.tackles = Math.round(matches * draw(14,44) / 10);
        s.tacklesWon = share(s.tackles, 43, 85);
        s.interceptions = Math.round(matches * draw(7,31) / 10);
        if (position === 'DEF') s.clearances = Math.round(matches * draw(14,68) / 10);
      }
    } else if (sport === 'volleyball') {
      if (['L','OH','OPP'].indexOf(position) >= 0) {
        s.receptions = s.sets * (position === 'L' ? draw(4,9) : draw(1,5));
        s.receptionErrors = share(s.receptions, 2, 13);
      }
      if (position === 'L' || position === 'S') {
        // Setters occasionally attack. A libero's rare legal attack occurs
        // below net height and is not used for lineup comparisons.
        s.attacks = Math.max(1, share(s.sets, 3, position === 'S' ? 85 : 12));
        s.kills = share(s.attacks, 0, position === 'S' ? 35 : 15);
        s.attackErrors = share(s.attacks, 2, 20);
        s.hitPct = round((s.kills - s.attackErrors) / s.attacks, 3);
      }
    } else if (sport === 'football') {
      s.snaps = s.gp * draw(28,72);
      if (position === 'QB') s.snaps = Math.max(s.snaps, s.passAttempts + s.rushAttempts);
      if (['RB','WR','TE'].indexOf(position) >= 0) {
        s.targets = Math.ceil(s.receptions * 100 / draw(51,86));
        s.snaps = Math.max(s.snaps,s.targets + s.rushAttempts);
      }
      if (position === 'OL') s.passBlockSnaps = share(s.snaps, 38, 65);
      if (position === 'K') {
        s.extraPointAttempts = s.gp * draw(2,5);
        s.extraPoints = s.extraPointAttempts - draw(0,3);
        s.snaps = s.fgAttempts + s.extraPointAttempts;
      }
      if (position === 'P') {
        s.inside20 = share(s.punts, 16, 51);
        s.snaps = s.punts;
      }
    } else if (sport === 'baseball' || sport === 'softball') {
      if (s.ab) {
        s.sacHits = draw(0, sport === 'softball' ? 8 : 5);
        s.plateAppearances = s.ab + s.walks + s.hbp + s.sacFlies + s.sacHits;
        s.battingStrikeouts = Math.min(s.ab - s.hits, share(s.plateAppearances, 8, 33));
        var attempts = share(s.hits - s.hr + s.walks + s.hbp, 4, 33);
        s.steals = share(attempts, 52, 91);
        s.caughtStealing = attempts - s.steals;
      }
      if (position === 'P') {
        s.hitsAllowed = share(s.outs, 20, 43);
        s.walksAllowed = share(s.outs, 6, 21);
        // BF is generated directly, with other reaches and outs on the bases.
        // It cannot be reconstructed from innings, hits and walks alone.
        s.battersFaced = s.outs + s.hitsAllowed + s.walksAllowed + draw(0,12) - draw(0,8);
      } else {
        s.putouts = s.gp * draw(position === 'C' ? 4 : 1, position === 'C' ? 10 : 3);
        s.fieldingAssists = position === 'OF' ? draw(0,9) : share(s.gp, 35, position === 'C' ? 105 : 260);
        s.errors = share(s.putouts + s.fieldingAssists, 0, position === 'IF' ? 7 : 4);
        if (position === 'C') {
          var tries = share(s.gp, 30, 93);
          s.runnersCaught = share(tries, 13, 54);
          s.stealsAllowed = tries - s.runnersCaught;
        }
      }
    }
  }

  var OBSERVATIONS = {
    PG: ['Called the second action early after the first screen was denied.', 'Two cross-court passes were late against a trapping defense.'],
    SG: ['Relocated to the weak-side corner when the ball entered the post.', 'Needed a second reminder to find the cutter after a switch.'],
    SF: ['Secured the rebound before looking for an outlet pass.', 'The closeout angle gave up a straight drive in two observed possessions.'],
    PF: ['Set a firm screen and kept space for the ball handler.', 'Lost contact with the rebounder while watching the shot.'],
    C: ['Showed both hands as a target on rolls toward the basket.', 'Recovering to the perimeter after a screen took an extra step.'],
    GK: ['Called the defensive line forward before the restart.', 'A low cross produced a second ball in a crowded area.'],
    DEF: ['Checked the far-side runner before stepping to the ball.', 'A hurried clearance returned possession to the opposition.'],
    MID: ['Offered a passing angle behind the first line of pressure.', 'Played a square pass before checking the arriving defender.'],
    FWD: ['Timed a run across the near defender to meet a low cross.', 'The first touch carried away from goal under close pressure.'],
    S: ['Used the middle early before returning to the outside hitter.', 'A pass off the net made the next set easier to read.'],
    OH: ['Kept an approach available after making the first pass.', 'A high outside set drew a swing into the established block.'],
    OPP: ['Closed the block toward the antenna with balanced footwork.', 'A transition approach started before the setter reached the ball.'],
    MB: ['Followed the setter and closed the seam on the outside block.', 'A late first step left space between blockers.'],
    L: ['Held the seam and called the short serve early.', 'A hard serve to the end line pushed the pass off the net.'],
    QB: ['Moved the protection call after the defense shifted.', 'A throw to the flat arrived after the receiver turned upfield.'],
    RB: ['Pressed the initial gap before cutting behind the block.', 'A pickup against an inside rush needed help from the guard.'],
    WR: ['Kept the route depth while working through contact.', 'The release became crowded against a defender aligned inside.'],
    TE: ['Stayed square long enough to help the run block develop.', 'The break in a short route rounded under tight coverage.'],
    OL: ['Reset the base after the rusher changed direction.', 'An outside step opened the inside lane on a pressure snap.'],
    DL: ['Kept the outside arm free while setting the edge.', 'An early rise let the blocker establish contact.'],
    LB: ['Checked the back before passing the crossing route to a teammate.', 'A first step toward the run created space behind the coverage.'],
    DB: ['Stayed over the top of a deep route without losing the sideline.', 'A short double move prompted an early turn of the hips.'],
    K: ['Repeated the same setup after a delayed snap.', 'A longer attempt drifted away from the intended line.'],
    P: ['Placed a directional punt near the coverage lane.', 'A rushed drop shortened the follow-through.'],
    PITCHER: ['Repeated the delivery with a runner on first.', 'A missed location left a two-strike pitch over the plate.'],
    CATCHER: ['Presented a low target and gave the pitcher a clear reset.', 'A blocked ball escaped far enough to advance a runner.'],
    IF: ['Set the feet before transferring the ball for the throw.', 'A slow roller prompted an extra adjustment before release.'],
    OF: ['Took a direct line to a ball into the gap.', 'The first step on a shallow fly was late.']
  };
  var ALTERNATE_OBSERVATIONS = {
    PG: ['Advanced the ball with a pass before the trap reached the sideline.', 'Kept the dribble alive until the return passing lane had closed.'],
    SG: ['Held the corner long enough to give the post player an outlet.', 'The first dribble against pressure carried toward the baseline.'],
    SF: ['Found the outlet after rebounding through contact.', 'An upright closeout made changing direction difficult.'],
    PF: ['Changed the screen angle after the defender went underneath.', 'Turned toward the ball before locating the player to box out.'],
    C: ['Occupied the help defender while rolling into the paint.', 'A wide recovery after the screen left space for a short pass.'],
    GK: ['Set the wall and checked the far post before the free kick.', 'An early step toward a cross made the recovery to the goal line awkward.'],
    DEF: ['Stayed connected to the other defenders while a runner changed channels.', 'A clearance under pressure went into a central passing lane.'],
    MID: ['Checked both shoulders before receiving between two opponents.', 'A forward run left the holding space uncovered after possession changed.'],
    FWD: ['Held the run until the passer could see the channel.', 'A touch across the body let the recovering defender close the angle.'],
    S: ['Returned to the middle after the opponent committed to the outside set.', 'An off-net pass reduced the time to disguise the intended hitter.'],
    OH: ['Recovered from the first pass to offer a full approach.', 'A broken play led to a full swing at a well-formed block.'],
    OPP: ['Pressed the hands over the net while closing the outside block.', 'A late transition left the approach too close to the setter.'],
    MB: ['Waited for the setter before moving to close the outside seam.', 'A quick middle approach was late after moving out of a block.'],
    L: ['Called the seam early and kept the pass available to the setter.', 'A deep serve drew a backward step and an off-net pass.'],
    QB: ['Identified the changed front and reset the protection before the snap.', 'The check-down came after the defender had recovered to the receiver.'],
    RB: ['Waited behind the guard before committing to the cut.', 'A late recognition of the inside rush left the protection short.'],
    WR: ['Finished the stem at the called depth despite contact at the line.', 'An inside shade forced the release away from the intended route landmark.'],
    TE: ['Maintained contact long enough for the back to clear the edge.', 'A rounded break let the defender stay underneath the route.'],
    OL: ['Recovered the hand position after the rusher changed direction.', 'An early reach left the base narrow against an inside move.'],
    DL: ['Stayed square to the line while keeping the outside arm free.', 'A high first step allowed the blocker to turn the shoulders.'],
    LB: ['Passed the crossing route on before closing toward the running back.', 'A step toward the play fake opened the passing lane behind it.'],
    DB: ['Kept depth over a route that bent toward the sideline.', 'A quick turn toward the first break made the second move harder to follow.'],
    K: ['Kept the approach rhythm after the holder adjusted the spot.', 'A long attempt started outside the intended target line.'],
    P: ['Matched the directional kick to the side of the coverage call.', 'Pressure prompted an uneven drop before contact.'],
    PITCHER: ['Kept the delivery tempo with a runner taking a long lead.', 'A pitch intended for the edge stayed over the middle with two strikes.'],
    CATCHER: ['Reset the target after a mound discussion without rushing the pitcher.', 'A low pitch got beyond the body and created an extra recovery step.'],
    IF: ['Moved through the ground ball before setting the feet for the throw.', 'A slow roller left little time after an extra transfer step.'],
    OF: ['Reached the gap on a direct route and set the feet for the relay.', 'A shallow fly prompted a late change from a backward to a forward step.']
  };
  // These are responsibilities and review questions, never ability grades.
  // Each row supplies: requested role, coaching tradeoff, practice focus, and
  // a question for the student's staff. No additional random draws are used.
  var ROLE_REVIEW = {
    PG: ['advancing the ball and calling the second action', 'Early ball movement helped start the second action. Review the outlet decision before committing to a sideline trap; assist totals alone do not explain those late cross-court passes.', 'I want to rehearse recognizing the trap and naming the outlet before the second defender arrives.', 'Would you ask me to attack that pressure or move the ball to an outlet first?'],
    SG: ['spacing around post entries and coming off screens', 'The corner spacing gave the post player a passing target. Discuss how much secondary ball handling this role requires, and review both pressure releases and cutter assignments after switches.', 'I would work on the first dribble against pressure and on calling the cutter when we switch.', 'How much of this role is off-ball spacing, and when would I need to start the offense?'],
    SF: ['rebounding on the wing and making the outlet pass', 'Securing the rebound helped the team begin transition. The closeout approach still needs a clear rule: stopping a drive and contesting a shot require a controlled final step.', 'I would practice the last two closeout steps before joining the rebounding drill.', 'Would I usually guard the ball on the wing or help and recover from the lane?'],
    PF: ['screening and creating room for the ball handler', 'Changing the screen angle opened space for the ball handler. After the shot, locating a body before watching the ball remains a separate assignment; screen work does not settle that rebounding question.', 'I want the next repetition to continue through finding a player to box out after the screen.', 'Do you want me to roll after the screen or stay available for a short pass?'],
    C: ['rolling into the paint and presenting a passing target', 'The roll occupied a help defender and offered a target inside. Discuss the screen coverage before signing: recovering toward the rim and switching onto the perimeter place different demands on the recovery footwork.', 'I would practice the recovery angle after a high screen and check the space left for the short pass.', 'Would your centers normally drop toward the rim or switch onto the ball handler?'],
    GK: ['organizing the defensive line and handling restarts', 'The communication helped establish the line before restarts. Review the decision to claim a cross or hold the line; saves and clean sheets do not describe how securely the first contact was handled.', 'I would review my starting position on crosses and rehearse securing the first contact before distributing.', 'Where would you set my starting position when the team presses high?'],
    DEF: ['tracking runners while keeping the back line connected', 'Checking the far-side runner helped preserve the line. Clearances under pressure sometimes returned the ball centrally, so agree when to clear long and when to use a nearby passing outlet.', 'I would practice checking the outlet before receiving with pressure behind me.', 'Should I look for a short outlet under pressure, or prioritize clearing beyond the first line?'],
    MID: ['offering a passing angle between lines', 'The receiving angles gave teammates a way through pressure. The next action must also protect the holding space: a forward run can leave the team exposed when possession changes.', 'I would pair the shoulder check before receiving with a call about who covers the space if I go forward.', 'Who covers the holding space when I join an attack?'],
    FWD: ['timing runs across a defender into the scoring channel', 'The run timing created a target for low crosses. Review the first touch under contact before deciding how much hold-up play to assign; a shot total does not show whether a touch preserved the shooting angle.', 'I want to receive with a defender close and keep the first touch inside a playable shooting angle.', 'Would you want me running beyond the line or receiving with my back to goal more often?'],
    S: ['distributing the set after reading the middle blocker', 'Using the middle changed the choices available on the outside. An off-net first pass reduced disguise, so discuss the safe setting option when all attackers cannot stay involved.', 'I would repeat off-net sets while calling which attacking options are still available.', 'What is our preferred setting option when the first pass takes me away from the net?'],
    OH: ['staying available to attack after receiving serve', 'Recovering from the first pass kept an approach available. On broken plays the full swing sometimes met an established block; agree when to recycle the ball instead of forcing that attempt.', 'I would practice choosing between a full approach and keeping the ball in play against a settled block.', 'How much serve-receive responsibility would I carry before making the outside approach?'],
    OPP: ['closing the outside block and attacking in transition', 'The outside block benefited from the hand position at the antenna. Transition timing needs attention: leaving too early or arriving too close to the setter limits the next approach.', 'I would connect the blocking repetition to a timed transition approach rather than stop the drill at the net.', 'How do you coordinate my transition with the setter when we defend a short ball?'],
    MB: ['reading the setter and closing the blocking seam', 'Waiting for the setter helped close the outside seam. Returning from that block to a quick approach remains a timing tradeoff; block totals cannot establish whether the middle option stayed available.', 'I would rehearse moving from the outside block directly into a quick middle approach.', 'Do you want me committing to the middle attacker or reading before helping outside?'],
    L: ['calling serve-receive seams and organizing the first pass', 'Early seam calls made responsibility clear. Deep serves still moved the pass off the net; dig totals alone do not tell the staff where the setter could play the next ball.', 'I want repeated deep serves with feedback on the passing target and my first backward step.', 'Which seams would I own, and where should the first pass go when the serve pushes us deep?'],
    QB: ['setting protection and moving through the passing options', 'The protection adjustment addressed the changed defensive front. The outlet throw sometimes came after the defender recovered, so review the timing of the check-down alongside the completion and interception totals.', 'I would review the front before the snap and practice moving to the check-down while the outlet is still open.', 'How much freedom would I have to reset the protection or move to the outlet before the snap?'],
    RB: ['pressing the initial gap and reading the guard', 'Patience behind the guard kept the cut available. Passing-down protection requires another decision: the inside rush must be identified before releasing into a route.', 'I would rehearse the inside-rush pickup before moving into the receiving portion of the drill.', 'What is my protection responsibility before I can release into a route?'],
    WR: ['holding route depth through contact at the line', 'The route stem kept its called depth through contact. An inside shade disrupted some releases; agree whether the receiver can adjust the release or must preserve the original landmark.', 'I would practice the release against an inside alignment while preserving the route depth.', 'When a defender takes away the inside release, can I adjust the stem or must I hold the called landmark?'],
    TE: ['helping the edge block and offering a short passing target', 'The edge block gave the back time to clear the line. Route breaks sometimes rounded under coverage, so discuss the balance between staying in protection and releasing into the short passing game.', 'I would connect the protection step to a square route break without rounding away from the target.', 'How often would I stay in protection rather than release into the short passing game?'],
    OL: ['maintaining the pass-protection base through a change of direction', 'The hand reset helped after the rusher changed direction. Reaching or stepping too far outside opened the inside lane; sacks allowed need film context about help calls and protection assignments.', 'I would practice an inside counter after the first outside step and check that my base stays wide enough to reset.', 'When the rusher counters inside, where should I expect help in your protection call?'],
    DL: ['setting the edge while keeping the outside arm free', 'Keeping the outside arm free supported the edge assignment. A high first step allowed the blocker to turn the shoulders, so discuss when the call permits a pass rush and when containment comes first.', 'I want repetitions that start with a low first step and finish with the assigned outside leverage.', 'Which calls ask me to contain the edge before pursuing the passer?'],
    LB: ['passing crossing routes on and closing toward the back', 'Passing the crossing route on preserved a connection with the next defender. An early step at the play fake opened space behind it; review the coverage key before assigning an aggressive run fit.', 'I would practice reading the coverage key before stepping toward the play fake.', 'What is my coverage key before I commit to the run fit?'],
    DB: ['keeping depth over routes that bend toward the sideline', 'Maintaining depth protected the space over the receiver. An early hip turn made the second move harder to follow; interceptions do not capture the coverage cost of that first reaction.', 'I would work on holding the hip turn through the first break while keeping the receiver in view.', 'Would your call ask me to stay over the receiver or challenge the first break?'],
    K: ['keeping the approach consistent through changes at the spot', 'The approach stayed repeatable after a delayed snap or adjusted spot. Longer attempts changed the target line; review the attempt distances before treating the total makes as a complete account.', 'I would rehearse the same target line after a delayed snap and review each attempt by distance.', 'How do you set the target line and decide the distance for a field-goal attempt?'],
    P: ['matching directional punts to the coverage call', 'The directional kick matched the intended coverage side. Pressure disrupted the drop on another repetition; total punt yards do not describe placement or the time available to coverage players.', 'I would repeat the drop under pressure while keeping the called coverage side as the target.', 'Would you prioritize a directional sideline kick or distance from the middle of the field?'],
    PITCHER: ['keeping the delivery repeatable with runners on base', 'The delivery tempo held with a runner taking a lead. A two-strike miss stayed over the plate; review those locations alongside the innings and strikeouts before assigning a starter or relief role.', 'I would rehearse the intended edge location with two strikes and a runner distracting the delivery.', 'Would I prepare for a scheduled start or for entering with runners already on base?'],
    CATCHER: ['presenting a receiving target and resetting the pitcher', 'The receiving target and reset gave the pitcher a clear next step. Blocking the low pitch still needs review; the batting line does not measure how often runners could advance behind the plate.', 'I would connect receiving drills to a low-pitch block and recovery before making a throw.', 'How do you divide pitch-calling and blocking responsibilities between the catcher and the staff?'],
    IF: ['setting the feet and transferring ground balls into a throw', 'Setting the feet helped finish the routine transfer. A slow roller left less time after an extra adjustment; the batting line cannot answer which side of the infield provides the right defensive assignment.', 'I would repeat the slow roller with one transfer step and check the intended throwing lane.', 'Which infield position and throwing lane would you ask me to prepare for?'],
    OF: ['taking a direct route to the gap and setting up the relay', 'The route into the gap kept the relay available. A shallow fly drew a late first step; review the starting depth and communication rules before choosing an outfield assignment from the batting line.', 'I would practice the first step on shallow flies from the starting depth you want us to use.', 'How deep would you position me, and who makes the call on a shallow fly between fielders?']
  };
  function roleStatLine(config, role, s) {
    if (role === 'DEF' && s.tackles) return s.tacklesWon + ' tackles won from ' + s.tackles + ' tackles, with ' + s.interceptions + ' interceptions.';
    if (role === 'MID' && s.passAttempts) return s.passCompletions + ' completed passes from ' + s.passAttempts + ' attempts, with ' + s.keyPasses + ' key passes and ' + s.assists + ' assists.';
    if (role === 'L' && s.receptions) return s.digs + ' digs and ' + s.receptionErrors + ' reception errors on ' + s.receptions + ' serves received.';
    if (role === 'CATCHER' && s.runnersCaught !== undefined) return s.runnersCaught + ' runners caught stealing and ' + s.stealsAllowed + ' steals allowed, with ' + s.hits + ' hits in ' + s.ab + ' at-bats.';
    if (role === 'OL' && s.passBlockSnaps) return s.sacksAllowed + ' sacks allowed on ' + s.passBlockSnaps + ' pass-blocking snaps.';
    switch (role) {
      case 'PG': return s.assists + ' assists and ' + s.turnovers + ' turnovers in ' + s.gp + ' games.';
      case 'SG': return s.threePm + ' makes from ' + s.threePa + ' three-point attempts, with ' + s.assists + ' assists.';
      case 'SF': return s.rebounds + ' rebounds and ' + s.assists + ' assists in ' + s.gp + ' games.';
      case 'PF': return s.offensiveRebounds + ' offensive rebounds and ' + s.defensiveRebounds + ' defensive rebounds.';
      case 'C': return s.rebounds + ' rebounds and ' + s.blocks + ' blocks in ' + s.gp + ' games.';
      case 'GK': return s.saves + ' saves, ' + s.goalsAllowed + ' goals allowed and ' + s.cleanSheets + ' clean sheets.';
      case 'DEF': return s.minutes + ' minutes, ' + s.goals + ' goals and ' + s.assists + ' assists in ' + s.gp + ' games.';
      case 'MID': return s.assists + ' assists and ' + s.goals + ' goals across ' + s.minutes + ' minutes.';
      case 'FWD': return s.goals + ' goals from ' + s.shots + ' shots, including ' + s.shotsOnTarget + ' on target.';
      case 'S': return s.assists + ' assists across ' + s.sets + ' sets, with ' + s.digs + ' digs.';
      case 'OH': case 'OPP': case 'MB': return s.kills + ' kills and ' + s.attackErrors + ' attack errors from ' + s.attacks + ' attempts, with ' + s.blocks + ' blocks.';
      case 'L': return s.digs + ' digs across ' + s.sets + ' sets, with ' + s.aces + ' service aces.';
      case 'QB': return s.passCompletions + ' completions from ' + s.passAttempts + ' attempts, ' + s.passYards + ' passing yards and ' + s.interceptionsThrown + ' interceptions thrown.';
      case 'RB': return s.rushYards + ' yards on ' + s.rushAttempts + ' rushing attempts, with ' + s.receptions + ' receptions.';
      case 'WR': case 'TE': return s.receptions + ' receptions for ' + s.receivingYards + ' yards and ' + s.receivingTd + ' receiving touchdowns.';
      case 'OL': return s.sacksAllowed + ' sacks allowed across ' + s.gp + ' appearances.';
      case 'DL': return s.tackles + ' tackles and ' + s.sacks + ' sacks in ' + s.gp + ' games.';
      case 'LB': case 'DB': return s.tackles + ' tackles and ' + s.interceptions + ' defensive interceptions in ' + s.gp + ' games.';
      case 'K': return s.fgMade + ' field goals made from ' + s.fgAttempts + ' attempts.';
      case 'P': return s.puntYards + ' yards from ' + s.punts + ' punts.';
      case 'PITCHER': return s.strikeouts + ' strikeouts over ' + s.ip + ' innings, with a ' + s.era.toFixed(2) + ' ERA (' + (config.family === 'softball' ? 'seven' : 'nine') + '-inning basis).';
      default: return s.hits + ' hits in ' + s.ab + ' at-bats, with ' + s.walks + ' walks and ' + s.rbi + ' runs batted in.';
    }
  }
  function reportFor(random, config, player) {
    var role = player.position;
    if (config.family === 'baseball' || config.family === 'softball') role = role === 'P' ? 'PITCHER' : role === 'C' ? 'CATCHER' : role;
    var observed = integer(random, 3, 6);
    var observations = (player.stats.gp + observed) % 2 ? OBSERVATIONS[role] : ALTERNATE_OBSERVATIONS[role];
    var guidance = ROLE_REVIEW[role];
    var statLine = roleStatLine(config, role, player.stats);
    var missed = config.games - player.stats.gp;
    var context = missed === 0 ? 'Appeared in every scheduled game.' : 'Missed ' + missed + ' scheduled games; the fictional season log does not establish a cause.';
    var second = 'Season record: ' + statLine;
    return {
      strengths: [observations[0], second],
      concerns: [observations[1], 'The report covers ' + observed + ' observed games; situations outside those games remain uncertain.'],
      coach: 'Fictional coach’s review: ' + statLine + ' ' + guidance[1],
      availability: { played: player.stats.gp, total: config.games, note: context },
      observedGames: observed,
      interviews: [
        { id: 'role', question: 'What role are you looking for?', answer: 'I would like responsibility for ' + guidance[0] + '. My season log shows ' + statLine + ' ' + guidance[3] },
        { id: 'adjustment', question: 'What are you working on?', answer: 'In the observed clips: ' + observations[1] + ' ' + guidance[2] },
        { id: 'availability', question: 'What should we discuss about your availability?', answer: 'My season log shows ' + player.stats.gp + ' of ' + config.games + ' games. ' + context + ' Please discuss the schedule with me instead of assuming next season will be identical.' }
      ]
    };
  }
  function bodyFor(random, config, position) {
    var male = config.sportKey.indexOf('mens-') === 0 || config.family === 'football' || config.family === 'baseball';
    var height = integer(random, male ? 68 : 64, male ? 76 : 71);
    if (config.family === 'basketball' || config.family === 'volleyball') height += position === 'C' || position === 'MB' ? 7 : position === 'PG' || position === 'L' ? 0 : 3;
    var weight = Math.round(height * (male ? 3.0 : 2.55) - integer(random, 9, 29));
    if (config.family === 'football' && ['OL', 'DL'].indexOf(position) !== -1) { height = integer(random, 73, 79); weight = integer(random, 265, 325); }
    return { heightIn: height, weightLb: weight };
  }
  function playerFor(state, config, firsts, lasts, offset, id, position, team, number, salary) {
    var random = rng(state.seed + '|player|' + id);
    var age = integer(random, 21, 33);
    var player = Object.assign({ id: id, name: firsts[offset % firsts.length] + ' ' + lasts[(offset * 17 + Math.floor(offset / firsts.length)) % lasts.length], position: position, positionLabel: positionLabel(config, position), number: number, age: age }, bodyFor(random, config, position), {
      experience: Math.max(0, age - integer(random, 20, 23)), salary: salary, contractYears: integer(random, 1, 3), team: team,
      stats: statsFor(random, config, position, Math.min(state.generatorVersion, 2)), portraitId: Object.prototype.hasOwnProperty.call(state.portraitAssignments, id) ? state.portraitAssignments[id] : null
    });
    if (state.generatorVersion === 3) additionalStats(player.stats, config.family, position, rng(state.seed + '|opportunities|' + id));
    player.report = reportFor(random, config, player);
    return player;
  }

  function generate(state, organization) {
    var config = configFor(state), random = rng(state.seed + '|league|' + state.sportKey);
    var firsts = shuffle(FIRST, random), lasts = shuffle(LAST, random), cities = shuffle(CITIES, random), nicks = shuffle(NICKS, random);
    var offset = 0;
    var roster = initialRoles(config).map(function (position, i) {
      return playerFor(state, config, firsts, lasts, offset++, 'r-' + (i + 1), position, teamFrom(organization), String(i + 1), config.basePrice + integer(random, 0, 20) * 5000);
    });
    var history = teamHistory(random, config);
    var opponents = [];
    for (var t = 0; t < 4; t += 1) {
      var team = { name: cities[t] + ' ' + nicks[t], homeCity: cities[t], nickname: nicks[t], logoId: nicks[t].toLowerCase(), primaryColor: COLORS[(t + integer(random, 0, 3)) % COLORS.length], secondaryColor: '#F2EBDD' };
      var opponentHistory = teamHistory(random, config), opponentRoster = [];
      config.positions.forEach(function (p) {
        for (var i = 0; i < p.total; i += 1) {
          opponentRoster.push(playerFor(state, config, firsts, lasts, offset++, 'o-' + (t + 1) + '-' + (opponentRoster.length + 1), p.position, team, String(opponentRoster.length + 1), config.basePrice + integer(random, 0, 20) * 5000));
        }
      });
      opponents.push(Object.assign({ id: 'opponent-' + (t + 1), lastSeasonRecord: { wins: opponentHistory[0].wins, losses: opponentHistory[0].losses }, history: opponentHistory, roster: opponentRoster }, team));
      if (config.family === 'soccer') opponents[t].lastSeasonRecord.draws = opponentHistory[0].draws;
    }
    // Price tiers vary independently of performance; the most expensive choices
    // can leave too little money for mandatory roles and are checked below.
    var seenRoles = {};
    var candidates = candidateRoles(config).map(function (position, i) {
      var tier = seenRoles[position] || 0; seenRoles[position] = tier + 1;
      var price = config.basePrice + (tier === 0 ? integer(random, 0, 3) * 5000 : tier === 1 ? integer(random, 8, 18) * 5000 : integer(random, 27, 46) * 5000);
      var formerTeam = opponents[i % opponents.length];
      var team = { name: formerTeam.name, homeCity: formerTeam.homeCity, nickname: formerTeam.nickname, logoId: formerTeam.logoId, primaryColor: formerTeam.primaryColor, secondaryColor: formerTeam.secondaryColor };
      return playerFor(state, config, firsts, lasts, offset++, 'c-' + (i + 1), position, team, String(61 + i), price);
    });
    // Keep the original generation draws above intact: published player IDs,
    // names, statistics, contracts and portrait assignments use that stream.
    // Historical team records use their own independent, balanced stream.
    var balanced = balancedHistories(state, config);
    opponents.forEach(function (opponent, index) {
      opponent.history = balanced[index + 1];
      var last = opponent.history[0];
      opponent.lastSeasonRecord = { wins: last.wins, losses: last.losses };
      if (config.family === 'soccer') opponent.lastSeasonRecord.draws = last.draws;
    });
    return { roster: roster, candidates: candidates, opponents: opponents, history: balanced[0] };
  }
  function decisions(state, generated) {
    var config = configFor(state), counts = {}, spent = 0;
    config.positions.forEach(function (p) { counts[p.position] = 0; });
    generated.roster.forEach(function (p) { counts[p.position] += 1; });
    state.signedIds.forEach(function (id) {
      var player = generated.candidates.filter(function (p) { return p.id === id; })[0];
      if (!player) fail('VALIDATION', 'The saved recruiting decisions are invalid.');
      counts[player.position] += 1; spent += player.salary;
    });
    var needs = {};
    config.positions.forEach(function (p) { needs[p.position] = p.total - counts[p.position]; });
    return { needs: needs, budget: config.startingBudget - spent };
  }
  function minimumCompletion(needs, candidates) {
    var total = 0;
    Object.keys(needs).forEach(function (role) {
      if (needs[role] < 0) { total = Infinity; return; }
      var prices = candidates.filter(function (p) { return p.position === role; }).map(function (p) { return p.salary; }).sort(function (a, b) { return a - b; });
      if (prices.length < needs[role]) { total = Infinity; return; }
      for (var i = 0; i < needs[role]; i += 1) total += prices[i];
    });
    return total;
  }
  function signingProblem(state, generated, playerId) {
    var selected = generated.candidates.filter(function (p) { return p.id === playerId; })[0];
    if (!selected) return ['VALIDATION', 'Choose an available candidate.'];
    if (state.signedIds.indexOf(playerId) !== -1) return ['ALREADY_SIGNED', 'This player has already signed.'];
    var current = decisions(state, generated);
    if (state.signedIds.length === configFor(state).needs.length) return ['ROSTER_FULL', 'Your roster is complete.'];
    if (!current.needs[selected.position]) return ['NO_OPENING', 'There is no remaining opening at ' + selected.positionLabel.toLowerCase() + '.'];
    if (selected.salary > current.budget) return ['INSUFFICIENT_FUNDS', 'This signing costs more than your remaining recruiting budget.'];
    var needs = copy(current.needs); needs[selected.position] -= 1;
    var available = generated.candidates.filter(function (p) { return p.id !== playerId && state.signedIds.indexOf(p.id) === -1; });
    if (minimumCompletion(needs, available) > current.budget - selected.salary) return ['NO_VALID_COMPLETION', 'This signing would leave too little money to fill every remaining required position.'];
    return null;
  }
  function checkOrganization(organization, sportKey) {
    if (!object(organization) || CONFIGS[sportKeyFor(organization.sport)].family !== CONFIGS[sportKey].family ||
        ['homeCity', 'nickname', 'logoId', 'primaryColor', 'secondaryColor'].some(function (key) { return typeof organization[key] !== 'string' || !organization[key]; })) {
      fail('VALIDATION', 'The league does not match the created team.');
    }
  }
  function allPlayers(generated) {
    var players = generated.roster.concat(generated.candidates);
    generated.opponents.forEach(function (team) { players = players.concat(team.roster); });
    return players;
  }
  function completePortraits(state, generated) {
    var pool = PORTRAIT_POOLS[state.sportKey], saved = state.portraitAssignments;
    var players = allPlayers(generated), used = {}, missing = [];
    var womensSoccer = state.sportKey === 'womens-soccer';
    if (Object.keys(saved).length !== players.length) fail('VALIDATION', 'The saved portrait assignments are incomplete.');
    // Every save has a key per player. Older saves used explicit nulls for
    // unfilled slots. Reserve all saved faces before filling any such slot.
    players.forEach(function (player) {
      if (!Object.prototype.hasOwnProperty.call(saved, player.id)) fail('VALIDATION', 'The saved portrait assignments are incomplete.');
      var portrait = saved[player.id], opponent = player.id.indexOf('o-') === 0;
      if (portrait === null) {
        if (!opponent) missing.push(player);
        return;
      }
      if (opponent || pool.indexOf(portrait) === -1 || used[portrait]) fail('VALIDATION', 'The saved portrait assignments are invalid.');
      if (womensSoccer && (player.position === 'GK') !== (KEEPER_PORTRAITS.indexOf(portrait) !== -1))
        fail('VALIDATION', 'Goalkeeper portraits must stay assigned to goalkeeper roles.');
      used[portrait] = true;
    });
    if (!missing.length) return saved;
    // Use the original roster and all 15 candidates, independent of signings,
    // week locks and history visibility. This RNG is isolated from gameplay.
    var result = Object.assign({}, saved), keepers = [], regular = [];
    shuffle(pool, rng(state.seed + '|portraits|' + state.sportKey)).forEach(function (id) {
      if (!used[id]) (KEEPER_PORTRAITS.indexOf(id) !== -1 ? keepers : regular).push(id);
    });
    missing.forEach(function (player) {
      var available = womensSoccer && player.position === 'GK' ? keepers : regular;
      if (!available.length) fail('VALIDATION', 'There are too few eligible portraits for this roster and recruiting class.');
      result[player.id] = available.shift();
    });
    return result;
  }
  function validate(state, organization) {
    if (!object(state) || state.schemaVersion !== 1 || ([1,2,3].indexOf(state.generatorVersion) === -1) ||
        typeof state.seed !== 'string' || state.seed.length < 16 || state.seed.length > 200 ||
        typeof state.leagueId !== 'string' || state.leagueId.length < 8 || state.leagueId.length > 100 ||
        !Object.prototype.hasOwnProperty.call(CONFIGS, state.sportKey) ||
        !Array.isArray(state.signedIds) || !Array.isArray(state.shortlistIds) || !object(state.portraitAssignments)) {
      fail('VALIDATION', 'The saved fictional league is invalid.');
    }
    checkOrganization(organization, state.sportKey);
    var generated = generate(state, organization), ids = generated.candidates.map(function (p) { return p.id; });
    if ([state.signedIds, state.shortlistIds].some(function (list) {
      return list.length > 15 || list.some(function (id, i) { return ids.indexOf(id) === -1 || list.indexOf(id) !== i; });
    }) || state.shortlistIds.some(function (id) { return state.signedIds.indexOf(id) !== -1; })) fail('VALIDATION', 'The saved recruiting decisions are invalid.');
    var portraits = completePortraits(state, generated);
    var current = decisions(state, generated), available = generated.candidates.filter(function (p) { return state.signedIds.indexOf(p.id) === -1; });
    if (state.signedIds.length > configFor(state).needs.length || current.budget < 0 || minimumCompletion(current.needs, available) > current.budget) fail('VALIDATION', 'The saved recruiting decisions cannot complete a legal roster.');
    if (state.recruitingEvents !== undefined && (!Array.isArray(state.recruitingEvents) || state.recruitingEvents.length > 2000 || state.recruitingEvents.some(function (event) {
      return !object(event) || ['sign', 'shortlist', 'interview'].indexOf(event.type) === -1 || ids.indexOf(event.playerId) === -1 || typeof event.recordedAt !== 'string' || !isFinite(Date.parse(event.recordedAt)) ||
        (event.type === 'interview' && ['role', 'adjustment', 'availability'].indexOf(event.questionId) === -1) || (event.type === 'shortlist' && typeof event.selected !== 'boolean');
    }))) fail('VALIDATION', 'Saved recruiting history is invalid.');
    if (state.week2 !== undefined) {
      var savedRoster = generated.roster.concat(state.signedIds.map(function (id) { return generated.candidates.filter(function (p) { return p.id === id; })[0]; }));
      week2Rules().validateSaved({ sportKey: state.sportKey, roster: savedRoster }, state.week2);
    }
    if (state.season !== undefined) {
      var seasonRoster = generated.roster.concat(state.signedIds.map(function (id) { return generated.candidates.filter(function (p) { return p.id === id; })[0]; }));
      seasonRules().validate(state.season, { sportKey: state.sportKey, roster: seasonRoster, opponents: generated.opponents, lineup: state.week2 || null });
    }
    if (state.boardReports !== undefined) boardRules().validate(state.boardReports, state.sportKey);
    if (state.poll !== undefined) {
      if (!state.season) fail('VALIDATION', 'The Coaches Poll needs a recorded opening season.');
      var world = { sportKey: state.sportKey, season: state.season, roster: seasonRoster,
        opponents: generated.opponents, lineup: state.week2 || null };
      pollRules().validate(state.poll, world);
      if (state.gameDay !== undefined) dayRules().validate(world, state.poll, state.gameDay);
      else if (state.poll.segments.length > 2) fail('VALIDATION', 'The saved ranking history is missing.');
    } else if (state.gameDay !== undefined) fail('VALIDATION', 'The saved Game Day needs a Coaches Poll.');
    if (state.coach !== undefined || (state.poll && state.poll.checkpoint === 'coach')) {
      if (!state.gameDay || !state.poll) fail('VALIDATION', 'The coached game requires the ranking archive.');
      coachRules().validate(world, state);
    }
    // Reads (including instructor inspection) only normalize a copy. The next
    // ordinary save persists any filled assignments through the existing journal.
    return copy(Object.assign({}, state, { portraitAssignments: portraits }));
  }
  function create(options) {
    if (!object(options)) fail('VALIDATION', 'League setup is incomplete.');
    var state = { schemaVersion: 1, generatorVersion: 3, seed: options.seed, leagueId: options.leagueId, sportKey: sportKeyFor(options.sport), signedIds: [], shortlistIds: [], portraitAssignments: {}, recruitingEvents: [], recruitingHistoryComplete: true };
    checkOrganization(options.organization, state.sportKey);
    if (typeof state.seed !== 'string' || state.seed.length < 16 || state.seed.length > 200 || typeof state.leagueId !== 'string' || state.leagueId.length < 8 || state.leagueId.length > 100) fail('VALIDATION', 'A private league seed and league ID are required.');
    var generated = generate(state, options.organization);
    allPlayers(generated).forEach(function (p) { state.portraitAssignments[p.id] = null; });
    return validate(state, options.organization);
  }
  function project(state, organization) {
    state = validate(state, organization);
    var config = configFor(state), generated = generate(state, organization), current = decisions(state, generated);
    var roster = generated.roster.slice();
    state.signedIds.forEach(function (id) {
      var player = copy(generated.candidates.filter(function (p) { return p.id === id; })[0]);
      player.team = teamFrom(organization); player.number = String(roster.length + 1); roster.push(player);
    });
    var last = generated.history[0], lastRecord = { wins: last.wins, losses: last.losses };
    if (config.family === 'soccer') lastRecord.draws = last.draws;
    return {
      sportKey: state.sportKey, sportLabel: config.sportLabel, leagueId: state.leagueId, seasonLabel: '2026 recruiting round',
      lastSeasonRecord: lastRecord, roster: roster,
      recruitingHistory: generated.candidates.map(function (player) {
        var events = (state.recruitingEvents || []).filter(function (event) { return event.playerId === player.id; });
        var signed = events.filter(function (event) { return event.type === 'sign'; })[0];
        return { player: copy(player), status: state.signedIds.indexOf(player.id) !== -1 ? 'signed' : state.shortlistIds.indexOf(player.id) !== -1 ? 'shortlisted' : 'available',
          cost: player.salary, signedAt: signed ? signed.recordedAt : null,
          considered: state.signedIds.indexOf(player.id) !== -1 || state.shortlistIds.indexOf(player.id) !== -1 || events.some(function (event) { return event.type === 'shortlist' || event.type === 'interview'; }),
          interviewHistoryAvailable: state.recruitingHistoryComplete === true,
          historyCoverage: state.recruitingHistoryComplete === true ? 'Since team creation' : 'Earlier interview activity unavailable; subsequent recorded activity shown',
          interviewIds: events.filter(function (event) { return event.type === 'interview'; }).map(function (event) { return event.questionId; }),
          interviews: events.filter(function (event) { return event.type === 'interview'; }).map(function (event) { return { questionId: event.questionId, recordedAt: event.recordedAt }; }) };
      }),
      lineup: state.week2 ? copy(state.week2) : null,
      candidates: generated.candidates.filter(function (p) { return state.signedIds.indexOf(p.id) === -1; }).map(function (p) {
        var problem = signingProblem(state, generated, p.id);
        return Object.assign({}, p, { recruitable: problem === null, signingBlockReason: problem ? problem[1] : null });
      }),
      openings: config.positions.filter(function (p) { return current.needs[p.position] > 0; }).map(function (p) { return { position: p.position, label: p.label, count: current.needs[p.position] }; }),
      totalSpots: config.totalSpots, budget: current.budget, startingBudget: config.startingBudget,
      payroll: roster.reduce(function (sum, p) { return sum + p.salary; }, 0), shortlistIds: state.shortlistIds.slice(),
      complete: roster.length === config.totalSpots, opponents: generated.opponents, history: generated.history,
      config: { statsVersion: state.generatorVersion === 3 ? 2 : 1, currency: config.currency, currencyLabel: config.currencyLabel, rosterColumns: copy(config.rosterColumns), statColumns: copy(config.statColumns), positions: copy(config.positions) }
    };
  }
  function apply(state, organization, action, reportUsage) {
    state = validate(state, organization);
    if (object(action) && action.type === 'coach') {
      var done = completion(state);
      if (!done.week1 || !done.week2 || !done.week3 || !done.week4 || !done.week5 || !done.week6)
        fail('VALIDATION', 'Complete Weeks 1–6 before coaching your game.');
      var coachWorld = project(state, organization);
      coachWorld.season = state.season;
      return validate(coachRules().apply(coachWorld, state, action.change), organization);
    }
    if (object(action) && action.type === 'gameDay') {
      if (state.coach) fail('VALIDATION', 'Your Week 6 ballot is already recorded.');
      var prior = completion(state);
      if (!prior.week1 || !prior.week2 || !prior.week3 || !prior.week4 || !prior.week5)
        fail('VALIDATION', 'Finish all five earlier assignments before Game Day.');
      var dayWorld = project(state, organization);
      dayWorld.season = state.season;
      return validate(dayRules().apply(dayWorld, state, action.change), organization);
    }
    if (object(action) && (action.type === 'pollAdvance' || action.type === 'ballot')) {
      if (state.gameDay || action.type === 'pollAdvance' && ['opening', 'nightOff'].indexOf(action.checkpoint) < 0)
        fail('VALIDATION', 'This poll checkpoint is closed. Continue from Game Day.');
      var previous = completion(state);
      if (!previous.week1 || !previous.week2 || !previous.week3 || !previous.week4)
        fail('VALIDATION', 'Confirm your first Board Report and complete Weeks 1–3 before entering the Coaches Poll.');
      var advance = action.type === 'pollAdvance';
      var fields = advance ? ['type', 'checkpoint', 'recordedAt'] : ['type', 'order', 'evidenceId', 'confirm', 'recordedAt'];
      if (Object.keys(action).some(function (key) { return fields.indexOf(key) < 0; })) fail('VALIDATION', 'Choose a supported poll action.');
      var pollNext = copy(state), world = project(state, organization);
      world.season = state.season;
      pollNext.poll = advance ? pollRules().advance(world, state.poll || null, action.checkpoint) :
        pollRules().save(world, state.poll || null, action.order, action.evidenceId, action.confirm);
      return validate(pollNext, organization);
    }
    if (object(action) && action.type === 'boardReport') {
      var facts = completion(state);
      if (!facts.week1 || !facts.week2 || !facts.week3) fail('VALIDATION', 'Complete the first three weeks before preparing a board report.');
      if (Object.keys(action).some(function (key) { return ['type', 'meetingId', 'selection', 'confirm', 'recordedAt'].indexOf(key) === -1; })) fail('VALIDATION', 'Choose a supported report action.');
      if (action.meetingId === 'meeting2' && (!facts.week4 || !facts.week5 || !facts.week6 || !facts.week7))
        fail('VALIDATION', 'Finish the first seven weeks and save your Coaching Review first.');
      var reportNext = copy(state);
      reportNext.boardReports = boardRules().save(state, project(state, organization), action, reportUsage);
      return validate(reportNext, organization);
    }
    if (object(action) && ['seasonAdvance', 'playingTime'].indexOf(action.type) !== -1) {
      var allowed = action.type === 'seasonAdvance' ? ['type', 'recordedAt'] : ['type', 'decision', 'confirm', 'recordedAt'];
      if (Object.keys(action).some(function (key) { return allowed.indexOf(key) === -1; })) fail('VALIDATION', 'Choose a supported current-season action.');
      if (!completion(state).week1 || !completion(state).week2) fail('VALIDATION', 'Complete recruiting and confirm your starting lineup first.');
      var seasonNext = copy(state), seasonLeague = project(state, organization);
      if (action.type === 'seasonAdvance') {
        if (!state.season) {
          seasonNext.season = seasonRules().start(seasonLeague, state.seed + '|season|1');
          // Copy on first edit. While the existing Week 2 snapshot remains
          // unchanged, avoid duplicating it in compact opening records.
          seasonNext.season.boardLineupCurrent = true;
        }
      } else {
        if (!state.season) fail('VALIDATION', 'The opening five games must be recorded first.');
        if (!object(action.decision)) fail('VALIDATION', 'Choose a valid playing-time decision.');
        seasonNext.season = seasonRules().applyDecision(state.season, seasonLeague,
          Object.assign({}, action.decision, { confirm: action.confirm, recordedAt: action.recordedAt }), false, state);
      }
      return validate(seasonNext, organization);
    }
    if (object(action) && action.type === 'lineup') {
      if (Object.keys(action).some(function (key) { return ['type', 'decisions', 'confirm', 'recordedAt'].indexOf(key) === -1; })) fail('VALIDATION', 'Choose a supported lineup action.');
      var rules = week2Rules(), updated = copy(state);
      updated.week2 = rules.save(project(state, organization), state.week2 || null, action);
      // Avoid enlarging an existing season on an unchanged lineup save.
      if (updated.season && updated.season.boardLineupCurrent &&
          JSON.stringify(updated.week2.decisions) !== JSON.stringify(state.week2.decisions)) {
        updated.season.boardLineup = copy(state.week2.decisions);
        delete updated.season.boardLineupCurrent;
      }
      return validate(updated, organization);
    }
    if (!object(action) || ['shortlist', 'sign', 'interview'].indexOf(action.type) === -1 || typeof action.playerId !== 'string' ||
        Object.keys(action).some(function (key) { return (action.type === 'shortlist' ? ['type', 'playerId', 'selected', 'recordedAt'] : action.type === 'interview' ? ['type', 'playerId', 'questionId', 'recordedAt'] : ['type', 'playerId', 'recordedAt']).indexOf(key) === -1; })) fail('VALIDATION', 'Choose a supported recruiting action.');
    var generated = generate(state, organization), next = copy(state);
    if (action.type === 'interview') {
      var interviewed = generated.candidates.filter(function (p) { return p.id === action.playerId; })[0];
      if (!interviewed || !interviewed.report.interviews.some(function (question) { return question.id === action.questionId; })) fail('VALIDATION', 'Choose an available interview question.');
    } else if (action.type === 'shortlist') {
      if (typeof action.selected !== 'boolean' || !generated.candidates.some(function (p) { return p.id === action.playerId; }) || state.signedIds.indexOf(action.playerId) !== -1) fail('VALIDATION', 'Choose an available candidate for the shortlist.');
      next.shortlistIds = next.shortlistIds.filter(function (id) { return id !== action.playerId; });
      if (action.selected) next.shortlistIds.push(action.playerId);
    } else {
      var problem = signingProblem(state, generated, action.playerId);
      if (problem) fail(problem[0], problem[1]);
      next.signedIds.push(action.playerId);
      next.shortlistIds = next.shortlistIds.filter(function (id) { return id !== action.playerId; });
    }
    // Older saves lack observation timestamps: never infer or fabricate them.
    if (action.recordedAt !== undefined) {
      if (typeof action.recordedAt !== 'string' || !isFinite(Date.parse(action.recordedAt))) fail('VALIDATION', 'A valid operation time is required.');
      next.recruitingEvents = next.recruitingEvents || [];
      var event = { type: action.type, playerId: action.playerId, recordedAt: action.recordedAt };
      if (action.type === 'interview') event.questionId = action.questionId;
      if (action.type === 'shortlist') event.selected = action.selected;
      // Preserve first recorded selections. Repeated toggles/views do not grow
      // the compact save; the private activity log separately tracks actions.
      var alreadyRecorded = next.recruitingEvents.some(function (prior) {
        return prior.type === event.type && prior.playerId === event.playerId &&
          (event.type === 'interview' ? prior.questionId === event.questionId : event.type === 'shortlist' ? prior.selected === event.selected : true);
      });
      if (!alreadyRecorded) next.recruitingEvents.push(event);
    }
    return validate(next, organization);
  }
  // Completion is read from compact decisions after normalizeState/validate.
  // Do not regenerate player records just to report course progress.
  function completion(state) {
    if (!object(state) || !CONFIGS[state.sportKey] || !Array.isArray(state.signedIds)) fail('VALIDATION', 'The saved league is invalid.');
    return { week1: state.signedIds.length === configFor(state).needs.length,
      week2: !!(state.week2 && state.week2.confirmed === true),
      // The first confirmed submission survives later plan revisions and drafts.
      week3: !!(state.season && state.season.decision && state.season.decision.confirmed === true),
      week4: !!(state.boardReports && (state.boardReports.meeting1 && state.boardReports.meeting1.confirmed ||
        state.boardReports.briefing1 && state.boardReports.briefing1.confirmed)),
      week5: !!state.poll && pollRules().complete(state.poll),
      week6: !!state.gameDay && dayRules().complete(state.gameDay, state.poll),
      week7: !!state.coach && coachRules().complete(state.coach),
      week8: !!(state.boardReports && state.boardReports.meeting2 && state.boardReports.meeting2.confirmed) };
  }

  function pollRules() {
    if (typeof PollCore !== 'undefined') return PollCore;
    if (typeof require === 'function') return require('./Poll.gs');
    fail('VALIDATION', 'Coaches Poll rules are unavailable.');
  }

  function dayRules() {
    if (typeof GameDayCore !== 'undefined') return GameDayCore;
    if (typeof require === 'function') return require('./GameDay.gs');
    fail('VALIDATION', 'Game Day rules are unavailable.');
  }
  function coachRules() {
    if (typeof CoachCore !== 'undefined') return CoachCore;
    if (typeof require === 'function') return require('./Coach.gs');
    fail('VALIDATION', 'The coaching rules are unavailable.');
  }
  function projectCoach(state, league) {
    return coachRules().project(Object.assign({}, league, { season: state.season }), state);
  }
  function projectGameDay(state, league) {
    return dayRules().project(Object.assign({}, league, { season: state.season }), state.poll, state.gameDay, state.coach);
  }
  function projectPoll(state, league, weekFiveOnly) {
    if (!state.poll) return null;
    var day = state.gameDay;
    var poll = weekFiveOnly && day ? pollRules().through(state.poll, 'nightOff') : state.poll;
    return pollRules().project(Object.assign({}, league, { season: state.season }), poll,
      !weekFiveOnly && day ? day.history.concat(state.coach && state.coach.history || []) : null);
  }

  function boardRules() {
    if (typeof BoardCore !== 'undefined') return BoardCore;
    if (typeof require === 'function') return require('./Board.gs');
    fail('VALIDATION', 'Board report rules are unavailable.');
  }

  function week2Rules() {
    if (typeof Week2Core !== 'undefined') return Week2Core;
    if (typeof require === 'function') return require('./Week2.gs');
    fail('VALIDATION', 'Week 2 rules are unavailable.');
  }

  function seasonRules() {
    if (typeof SeasonCore !== 'undefined') return SeasonCore;
    if (typeof require === 'function') return require('./Season.gs');
    fail('VALIDATION', 'Current-season rules are unavailable.');
  }

  return { create: create, validate: validate, project: project, apply: apply, completion: completion, sportKeyFor: sportKeyFor,
    seasonRules: seasonRules, boardRules: boardRules, pollRules: pollRules, projectPoll: projectPoll, projectGameDay: projectGameDay,
    coachRules: coachRules, projectCoach: projectCoach };
}());
if (typeof module !== 'undefined' && module.exports) module.exports = LeagueCore;
