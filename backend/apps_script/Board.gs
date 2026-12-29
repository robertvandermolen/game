/* Board reporting. Pure selection, evidence and versioned historical snapshots.
 * No credentials, transaction state, live simulation or PDF generation here.
 */
var BoardCore = (function () {
  'use strict';
  function week2() { return typeof Week2Core !== 'undefined' ? Week2Core : require('./Week2.gs'); }
  function season() { return typeof SeasonCore !== 'undefined' ? SeasonCore : require('./Season.gs'); }
  function copy(value) { return JSON.parse(JSON.stringify(value)); }
  function object(value) { return value !== null && Object.prototype.toString.call(value) === '[object Object]'; }
  function owns(value, key) { return Object.prototype.hasOwnProperty.call(value, key); }
  function fail(message) {
    var error = new Error(message || 'The saved board report is invalid.');
    error.code = error.leagueCode = 'VALIDATION';
    throw error;
  }
  function fields(value, keys) {
    if (!object(value) || Object.keys(value).some(function (key) { return keys.indexOf(key) < 0; })) {
      fail('Only board report selections can be saved.');
    }
  }
  function find(list, id, key) { return list.find(function (item) { return item[key || 'id'] === id; }); }
  function person(player) { return { id: player.id, name: player.name, position: player.position }; }
  function calculation(result) {
    if (!result) return null;
    var row = { numerator: result.numerator, denominator: result.denominator, value: result.value,
      display: result.display, formula: result.formula };
    if (result.components) row.components = copy(result.components);
    return row;
  }

  // Only historical extracts needed by this assignment are public. Never
  // imply an interview, shortlist action or consideration from availability.
  function recruitingEvidence(league) {
    var signed = league.recruitingHistory.filter(function (entry) { return entry.status === 'signed'; });
    function profile(entry) {
      var p = entry.player, report = p.report;
      return Object.assign(person(p), { cost: entry.cost, played: report.availability.played,
        scheduled: report.availability.total, history: report.strengths[1].replace(/^Season record: /, '') });
    }
    return signed.map(function (entry) {
      var player = entry.player, report = player.report;
      // These swaps could have filled the same opening within the original
      // recruiting budget, holding every other actual signing fixed.
      var alternatives = league.recruitingHistory.filter(function (other) {
        return other.status !== 'signed' && other.player.position === player.position &&
          other.cost <= entry.cost + league.budget;
      }).map(profile);
      return Object.assign(profile(entry), { positionLabel: player.positionLabel,
        openings: signed.filter(function (p) { return p.player.position === player.position; }).length,
        observedGames: report.observedGames, strength: report.strengths[0], concern: report.concerns[0],
        alternatives: alternatives });
    });
  }

  function opportunity(rate) {
    // ERA and strikeouts per inning both count outs, with different scaling.
    if (rate.id === 'ops') return 'OBP chances · AB';
    if (rate.id === 'tsPct') return '2 × (FGA + .44 × FTA)';
    if (rate.denominatorTerms[0].key === 'minutes') return 'Minutes';
    if (rate.denominatorTerms[0].key === 'snaps') return 'Snaps';
    return rate.denominatorTerms[0].key === 'outs' ? 'Pitching outs' : rate.denominatorLabel;
  }
  function numerator(rate) {
    var names = { tacklesWon90: 'Tackles won', clearances90: 'Clearances', assists90: 'Assists',
      'fgm:fga': 'Field goals made', 'threePm:threePa': 'Threes made', 'ftm:fta': 'Free throws made',
      'saves:shotsFaced': 'Saves', 'goals:shots': 'Goals', 'shotsOnTarget:shots': 'Shots on target',
      'fgMade:fgAttempts': 'Field goals made', 'passCompletions:passAttempts': 'Completions',
      onBase: 'Times on base', slugging: 'Total bases', ops: 'On base · bases', iso: 'Extra bases',
      walkRate: 'Walks', strikeoutRate: 'Batting strikeouts', whip: 'Walks + hits', pitchingKRate: 'Strikeouts',
      pitchingBBRate: 'Walks allowed', era: 'Earned runs', efgPct: 'FGM + ½ × 3PM', tsPct: 'Points',
      fieldingPct: 'Putouts + assists', caughtStealingPct: 'Runners caught', stealPct: 'Steals',
      astTo: 'Assists', tacklesWonPct: 'Tackles won', passPct: 'Passes completed', goals90: 'Goals',
      goalsAllowed90: 'Goals allowed', interceptions90: 'Interceptions', keyPasses90: 'Key passes',
      receptionErrorPct: 'Receive errors', catchPct: 'Catches', sacksAllowedPct: 'Sacks allowed',
      tackles100: 'Tackles', sacks100: 'Sacks', yardsTarget: 'Receiving yards', inside20Pct: 'Inside 20', xpPct: 'Extra points' };
    if (names[rate.id]) return names[rate.id];
    if (rate.id === 'battingAverage') return 'Hits';
    if (rate.id === 'hitting:attacks') return 'Kills minus errors';
    return rate.statistic;
  }
  function roleRate(sport, position, rate, current) {
    if (rate.positions.indexOf(position) < 0) return false;
    var key = rate.numeratorTerms[0].key;
    // Restrict structurally unavailable statistics in the historical
    // generator and the opening-game adapters, even for broad legacy rates.
    if (sport === 'football') return !(key === 'interceptions' && position === 'DL' ||
      key === 'sacks' && current && position === 'DB');
    if (/volleyball$/.test(sport)) {
      if (position === 'L' && ['kills', 'attackErrors', 'blocks'].indexOf(key) >= 0) return false;
      if (current && position === 'S' && ['kills', 'attackErrors', 'blocks'].indexOf(key) >= 0) return false;
      if (current && key === 'assists' && position !== 'S') return false;
    }
    return true;
  }
  function lineupEvidence(league, rates, stats) {
    var roles = week2().lineupConfig(league.sportKey).slots;
    return league.lineup.decisions.map(function (choice) {
      var a = find(league.roster, choice.starterId), b = find(league.roster, choice.alternativeId);
      var comparisons = [];
      rates.forEach(function (rate) {
        if (!roleRate(league.sportKey, choice.starter.position, rate, false) ||
            !roleRate(league.sportKey, choice.alternative.position, rate, false)) return;
        // Use the original decision snapshot for its saved rate. Other rates
        // use the league's versioned historical totals, never season results.
        var original = rate.id === choice.rateId;
        if (!original && (!a || !b)) return;
        var first = original ? choice.starter : week2().calculate(a, rate);
        var second = original ? choice.alternative : week2().calculate(b, rate);
        if (first.value == null || second.value == null) return;
        comparisons.push({ id: rate.id, label: rate.label, statistic: rate.statistic,
          numeratorLabel: numerator(rate), denominatorLabel: rate.denominatorLabel,
          opportunityLabel: opportunity(rate), multiplier: rate.multiplier, format: rate.format,
          lowerIsBetter: find(stats, 'rate:' + rate.id).lowerIsBetter,
          starter: calculation(first), alternative: calculation(second) });
      });
      return { slotId: choice.slotId, label: find(roles, choice.slotId).label,
        starter: person(choice.starter), alternative: person(choice.alternative),
        originalRateId: choice.rateId, rates: comparisons };
    });
  }

  function analysisData(values, opportunities, participated, rate) {
    var summary = season().summary(values);
    return { n: summary.n, total: rate ? null : summary.total, average: summary.average,
      lowest: summary.lowest, highest: summary.highest, range: summary.range, sampleSD: summary.sampleSD,
      values: summary.values, opportunities: opportunities.slice(), participated: participated.slice(), rate: rate };
  }
  function decisionEvidence(sportKey, decision, rates, stats, previousSamples) {
    var a = decision.snapshot.starter, b = decision.snapshot.reserve, comparisons = [];
    // Use only the two saved decision logs. Never simulate or accumulate
    // observations from games played after this assignment.
    function analysisFor(player) {
      var logs = player.logs.map(function (log) { return { stats: log.statistics, participated: log.participated }; });
      return function (stat) {
        return stat.id === decision.statisticId ? player.analysis :
          season().analysis({ position: player.position, logs: logs }, stat, sportKey, false, rates, previousSamples);
      };
    }
    function extract(player, data) {
      var out = analysisData(data.values, data.opportunities, player.logs.map(function (log) { return log.participated; }),
        calculation(data.rate));
      if (data.atBats) out.atBats = data.atBats.slice();
      return out;
    }
    var analyzeStarter = analysisFor(a), analyzeReserve = analysisFor(b);
    stats.forEach(function (stat) {
      if (stat.positions.indexOf(a.position) < 0 || stat.positions.indexOf(b.position) < 0) return;
      var rate = stat.kind === 'rate' ? find(rates, stat.rateId) : null;
      if (rate && !roleRate(sportKey, a.position, rate, true)) return;
      var first = analyzeStarter(stat), second = analyzeReserve(stat);
      // A single observation supports production comparisons, but SD remains
      // unavailable. A zero denominator is never counted as a zero result.
      if (!first.n || !second.n) return;
      comparisons.push({ id: stat.id, label: stat.label, kind: stat.kind, lowerIsBetter: stat.lowerIsBetter,
        numeratorLabel: rate ? numerator(rate) : stat.label,
        opportunityLabel: rate ? opportunity(rate) : first.opportunityLabel,
        multiplier: rate ? rate.multiplier : 1, format: rate ? rate.format : 'integer',
        starter: extract(a, first), reserve: extract(b, second) });
    });
    return { starter: person(a), reserve: person(b), adjustment: decision.adjustment,
      originalStatisticId: decision.statisticId, statistics: comparisons };
  }
  function firstEvidence(state, league, view) {
    // A confirmed edition is self-contained. Never rebuild editable evidence
    // against a later incomplete roster or treat it as the recorded lineup.
    if (!league.complete || league.roster.length !== league.totalSpots ||
        !state.week2 || !state.week2.confirmed || !state.season ||
        !state.season.decision || !state.season.decision.confirmed) return null;
    var rates = week2().catalog(league.sportKey), stats = season().statistics(league.sportKey);
    var team = league.roster[0].team, record = { wins: 0, losses: 0 };
    if (/soccer$/.test(league.sportKey)) record.draws = 0;
    state.season.games.filter(function (game) { return game[1] === 0 || game[2] === 0; }).slice(0, 5).forEach(function (game) {
      var difference = game[1] === 0 ? game[3] - game[4] : game[4] - game[3];
      if (difference === 0) record.draws = (record.draws || 0) + 1;
      else if (difference > 0) record.wins++;
      else record.losses++;
    });
    return { team: { name: team.name, logoId: team.logoId, primaryColor: team.primaryColor, secondaryColor: team.secondaryColor },
      sportKey: league.sportKey, sportLabel: league.sportLabel, seasonLabel: '2026 season', record: record,
      currency: league.config.currency, startingBudget: league.startingBudget,
      recruits: recruitingEvidence(league), lineups: lineupEvidence(league, rates, stats),
      decision: decisionEvidence(league.sportKey, state.season.currentPlan ?
        (view || season().project(state.season, league, true)).activeDecision : state.season.decision, rates, stats, state.season.profileVersion !== 1) };
  }

  var FIRST_KEYS = ['recruitId', 'recruiting', 'alternativeId', 'slotId', 'rateId', 'statisticId', 'playingTime', 'target'];
  function identifier(value) { return typeof value === 'string' && /^[A-Za-z0-9:_-]{1,64}$/.test(value); }
  function firstSelection(input, confirm, evidence) {
    fields(input, FIRST_KEYS);
    var selected = {};
    FIRST_KEYS.forEach(function (key) {
      var value = owns(input, key) ? input[key] : null;
      if (key !== 'target' && value !== null && !identifier(value)) fail('Choose an available evidence option.');
      selected[key] = value;
    });
    if ([null, 'scouting', 'history', 'cost', 'comparison'].indexOf(selected.recruiting) < 0 ||
        [null, 'games', 'spread', 'distribution', 'target'].indexOf(selected.playingTime) < 0) {
      fail('Choose one evidence format for each report section.');
    }
    if (selected.alternativeId && (!selected.recruitId || selected.recruiting !== 'comparison')) {
      fail('Select a signing and a recruiting comparison before choosing an alternative.');
    }
    if (selected.rateId && !selected.slotId) fail('Choose your starting decision before its rate.');
    if (selected.target !== null && (selected.playingTime !== 'target' || !Number.isFinite(selected.target) ||
        Math.abs(selected.target) > 1000000 || Number(selected.target.toFixed(3)) !== selected.target)) {
      fail('Use a numeric threshold from -1,000,000 to 1,000,000 with up to three decimal places.');
    }
    if (confirm && (!selected.recruitId || !selected.recruiting ||
        (selected.recruiting === 'comparison' && !selected.alternativeId) ||
        !selected.slotId || !selected.rateId || !selected.statisticId || !selected.playingTime ||
        (selected.playingTime === 'target' && selected.target === null))) {
      fail('Complete recruiting, starting lineup and playing-time evidence before confirming.');
    }
    if (evidence) {
      var recruit = find(evidence.recruits, selected.recruitId);
      var slot = find(evidence.lineups, selected.slotId, 'slotId');
      if (selected.recruitId && !recruit || selected.alternativeId && !find(recruit.alternatives, selected.alternativeId)) {
        fail('Choose a signed recruit and an available alternative at the same position.');
      }
      if (selected.slotId && !slot || selected.rateId && !find(slot.rates, selected.rateId)) {
        fail('Choose one of your confirmed starting decisions and a recorded comparison.');
      }
      if (selected.statisticId && !find(evidence.decision.statistics, selected.statisticId)) {
        fail('Choose a recorded statistic for your confirmed playing-time decision.');
      }
    }
    return selected;
  }

  // Version 1 stores just the selected facts as ordered vectors. Persist the
  // labels too: a future roster, new team name, revised decision or subsequent
  // game cannot silently change the meaning of an archived report. The same
  // schema allowlists fields on the way out. Arrays specify item type and
  // inclusive min/max item counts. Summaries derive only from frozen values.
  var PLAYER = { id: 'id', name: 'text', position: 'id' };
  var RECRUIT = Object.assign({}, PLAYER, { cost: 'number', played: 'number', scheduled: 'number', history: 'text' });
  var CALC = { numerator: 'number', denominator: 'number', value: 'number', display: 'text', formula: 'text' };
  var ANALYSIS = { values: ['observation', 5, 5], opportunities: ['observation', 5, 5],
    participated: ['boolean', 5, 5], rate: 'optionalRate' };
  var RATE = { id: 'id', label: 'text', numeratorLabel: 'text', opportunityLabel: 'text',
    multiplier: 'number', format: 'id', lowerIsBetter: 'boolean' };
  var ARCHIVE_1 = {
    team: { name: 'text', logoId: 'id', primaryColor: 'color', secondaryColor: 'color' },
    sportKey: 'id', sportLabel: 'text', seasonLabel: 'text',
    record: { wins: 'number', losses: 'number', draws: 'draws' }, currency: 'id', startingBudget: 'number',
    recruits: [Object.assign({}, RECRUIT, { positionLabel: 'text', openings: 'number', observedGames: 'number',
      strength: 'text', concern: 'text', alternatives: [RECRUIT, 0, 1] }), 1, 1],
    lineups: [{ slotId: 'id', label: 'text', starter: PLAYER, alternative: PLAYER, originalRateId: 'id',
      rates: [Object.assign({}, RATE, { statistic: 'text', denominatorLabel: 'text', starter: CALC, alternative: CALC }), 1, 1] }, 1, 1],
    decision: { starter: PLAYER, reserve: PLAYER, adjustment: 'id', originalStatisticId: 'id',
      statistics: [Object.assign({}, RATE, { kind: 'id', starter: ANALYSIS, reserve: ANALYSIS }), 1, 1] }
  };
  function archive(value, schema, reading) {
    if (Array.isArray(schema)) {
      if (!Array.isArray(value) || value.length < schema[1] || value.length > schema[2]) fail();
      return value.map(function (item) { return archive(item, schema[0], reading); });
    }
    if (object(schema)) {
      var keys = Object.keys(schema), result = reading ? {} : [];
      if (reading ? !Array.isArray(value) || value.length !== keys.length : !object(value)) fail();
      keys.forEach(function (key, index) {
        var output = archive(value[reading ? index : key], schema[key], reading);
        if (output !== undefined) result[reading ? key : index] = output;
      });
      return result;
    }
    if (schema === 'optionalRate') return value === null ? null : archive(value, CALC, reading);
    if (schema === 'draws' && value == null) return reading ? undefined : null;
    if (schema === 'observation' && value === null) return null;
    if (schema === 'id' && !identifier(value) ||
        schema === 'text' && (typeof value !== 'string' || !value || value.length > 512) ||
        schema === 'color' && (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value)) ||
        schema === 'boolean' && typeof value !== 'boolean' ||
        ['number', 'draws', 'observation'].indexOf(schema) >= 0 && !Number.isFinite(value)) fail();
    return value;
  }
  function firstArchive(evidence, selected) {
    var recruit = find(evidence.recruits, selected.recruitId), lineup = find(evidence.lineups, selected.slotId, 'slotId');
    var reduced = Object.assign({}, evidence, {
      recruits: [Object.assign({}, recruit, { alternatives: selected.alternativeId ?
        [find(recruit.alternatives, selected.alternativeId)] : [] })],
      lineups: [Object.assign({}, lineup, { rates: [find(lineup.rates, selected.rateId)] })],
      decision: Object.assign({}, evidence.decision, { statistics: [find(evidence.decision.statistics, selected.statisticId)] })
    });
    // Preserve the v1 array layout for every single-fraction report. OPS
    // adds one bounded, versioned supplement with its second fraction.
    var packed = archive(reduced, ARCHIVE_1, false);
    var rate = reduced.lineups[0].rates[0], stat = reduced.decision.statistics[0];
    function second(row) { return [row.components[1].numerator, row.components[1].denominator]; }
    if (rate.id === 'ops' || stat.id === 'rate:ops') {
      packed.push([2, rate.id === 'ops' ? [second(rate.starter), second(rate.alternative)] : null,
        stat.id === 'rate:ops' ? [stat.starter, stat.reserve].map(function (row) { return [second(row.rate), row.atBats]; }) : null]);
    }
    return packed;
  }
  function firstRestore(snapshot) {
    var fieldsCount = Object.keys(ARCHIVE_1).length;
    var extra = Array.isArray(snapshot) && snapshot.length === fieldsCount + 1 ? snapshot[fieldsCount] : undefined;
    var evidence = archive(extra === undefined ? snapshot : snapshot.slice(0, fieldsCount), ARCHIVE_1, true), lineup = evidence.lineups[0], decision = evidence.decision;
    var rate = lineup.rates[0], stat = decision.statistics[0], record = evidence.record;
    if (record.wins + record.losses + (record.draws || 0) !== 5 ||
        lineup.starter.id === lineup.alternative.id || lineup.starter.position !== lineup.alternative.position ||
        decision.starter.id === decision.reserve.id || decision.starter.position !== decision.reserve.position ||
        ['more', 'same', 'less'].indexOf(decision.adjustment) < 0 || ['total', 'rate'].indexOf(stat.kind) < 0) fail();
    var lineupOPS = rate.id === 'ops', seasonOPS = stat.id === 'rate:ops';
    if (lineupOPS || seasonOPS) {
      if (!Array.isArray(extra) || extra.length !== 3 || extra[0] !== 2) fail();
      if (lineupOPS) archive(extra[1], [['number', 2, 2], 2, 2], true);
      else if (extra[1] !== null) fail();
      if (seasonOPS) archive(extra[2], [{ second: ['number', 2, 2], atBats: ['observation', 5, 5] }, 2, 2], true);
      else if (extra[2] !== null) fail();
    } else if (extra !== undefined) fail();
    function check(calc, multiplier, second) {
      if (calc.denominator <= 0 || multiplier <= 0) fail();
      var expected = calc.numerator * multiplier / calc.denominator;
      if (second) {
        if (second[0] < 0 || second[1] <= 0) fail();
        expected += second[0] / second[1];
        calc.components = [{ numerator: calc.numerator, denominator: calc.denominator }, { numerator: second[0], denominator: second[1] }];
      }
      if (calc.value !== expected) fail();
    }
    check(rate.starter, rate.multiplier, lineupOPS && extra[1][0]);
    check(rate.alternative, rate.multiplier, lineupOPS && extra[1][1]);
    ['starter', 'reserve'].forEach(function (side, sideIndex) {
      var data = stat[side];
      if (!!data.rate !== (stat.kind === 'rate')) fail();
      if (data.rate) check(data.rate, stat.multiplier, seasonOPS && extra[2][sideIndex][0]);
      data.values.forEach(function (value, i) {
        if (!data.participated[i] && (value !== null || data.opportunities[i] !== null) ||
            value !== null && data.rate && !(data.opportunities[i] > 0)) fail();
      });
      stat[side] = analysisData(data.values, data.opportunities, data.participated, data.rate);
      if (seasonOPS) {
        var atBats = extra[2][sideIndex][1];
        atBats.forEach(function (n, i) {
          if (n != null && (!Number.isInteger(n) || n < 0 || !data.participated[i]) || data.values[i] != null && !(n > 0)) fail();
        });
        stat[side].atBats = atBats;
      }
      if (!stat[side].n) fail();
    });
    return evidence;
  }

  // Detect revised decisions even if the same slot/statistic still exists.
  // Keep the saved draft intact, clearing only affected choices in the view.
  function firstSource(selected, evidence) {
    var lineup = find(evidence.lineups, selected.slotId, 'slotId'), decision = evidence.decision;
    return [lineup ? [lineup.starter.id, lineup.alternative.id, lineup.originalRateId] : null,
      [decision.starter.id, decision.reserve.id, decision.adjustment, decision.originalStatisticId]];
  }
  function checkFirstSource(selected, source) {
    if (!Array.isArray(source) || source.length !== 2) fail();
    if (selected.slotId) archive(source[0], ['id', 3, 3], true);
    else if (source[0] !== null) fail();
    archive(source[1], ['id', 4, 4], true);
  }
  function firstChanges(selected, source, evidence, clear) {
    var changes = [];
    if (!evidence) return changes;
    var current = firstSource(selected, evidence);
    if (JSON.stringify(current[0]) !== JSON.stringify(source[0])) {
      changes.push('lineup');
      if (clear) selected.slotId = selected.rateId = null;
    }
    if (JSON.stringify(current[1]) !== JSON.stringify(source[1])) {
      changes.push('decision');
      if (clear) selected.statisticId = selected.playingTime = selected.target = null;
    }
    return changes;
  }
  var DEFINITIONS = {
    meeting1: { version: 1, evidence: firstEvidence, selection: firstSelection, pack: firstArchive,
      restore: firstRestore, source: firstSource, checkSource: checkFirstSource, changes: firstChanges }
  };
  function validDate(value) { return typeof value === 'string' && isFinite(Date.parse(value)); }
  // The v2 archive freezes a bounded evidence bank once, before any choices.
  // Drafts and confirmations retain independent IDs into the same immutable
  // bank, including the exact prep sources, artwork and option order.
  function data() { return typeof MeetingData !== 'undefined' ? MeetingData : require('../../site/assets/meeting-data.js'); }
  function storageKey(id) { return id === 'meeting1' ? 'briefing1' : id; }
  function meetingWeek(key) { return key === 'meeting4' ? 15 : key === 'meeting3' ? 12 : key === 'meeting2' ? 8 : 4; }
  // Unlike the class-balanced starts in weeks 4 and 8, each later meeting
  // uses only this league's recorded facts and deterministic ordering. A
  // projection is disposable until a revision-checked first save freezes it.
  function evidenceBank(state, league, week) {
    var builder = week === 15
      ? (typeof BoardFinal !== 'undefined' ? BoardFinal : require('./BoardFinal.gs'))
      : (typeof BoardThird !== 'undefined' ? BoardThird : require('./BoardThird.gs'));
    var bank = builder.build(state, league);
    if (!bank) fail('Finish the earlier assignments first.');
    data().validate(bank, week, state.sportKey);
    return bank;
  }
  function usage(rows, sport, id) {
    var counts = Object.create(null);
    rows.forEach(function (row) {
      var league = row.state && row.state.league;
      if (!league || league.sportKey !== sport || !league.boardReports) return;
      var saved = league.boardReports[storageKey(id)];
      if (!saved) return;
      function count(key) { counts[key] = (counts[key] || 0) + 1; }
      count('topic:' + saved.bank.featured);
      saved.bank.groups.forEach(function (g) { count(g.key + ':' + g.options[0].angle); });
    });
    return counts;
  }
  function begin(state, league, week, counts) {
    var bank, team = league.roster[0].team;
    if (week === 4) {
      var opening = typeof BoardOpening !== 'undefined' ? BoardOpening : require('./BoardOpening.gs');
      var seasonState = Object.assign({}, state.season);
      if (seasonState.boardLineupCurrent) seasonState.boardLineup = state.week2.decisions;
      var historical = Object.assign({}, state, { season: seasonState });
      var roster = Object.assign({}, league, { lineup: Object.assign({}, league.lineup, {
        decisions: seasonState.boardLineup || state.week2.decisions }) });
      var view = season().project(seasonState, roster, true);
      var earlier = firstEvidence(historical, roster, { activeDecision: seasonState.decision });
      bank = opening.build(historical, roster, earlier, view);
    } else {
      var development = typeof BoardDevelopment !== 'undefined' ? BoardDevelopment : require('./BoardDevelopment.gs');
      bank = development.build(state, league);
    }
    if (!bank) fail('Finish the earlier assignments first.');
    var film = bank.variant === 'film-v1';
    bank = copy(Object.assign({ version: 2, week: week, sportKey: league.sportKey, sportLabel: league.sportLabel,
      team: { name: team.name, nickname: team.nickname, logoId: team.logoId,
        primaryColor: team.primaryColor, secondaryColor: team.secondaryColor },
      metrics: bank.metrics, groups: bank.groups, sources: bank.sources || {} },
      film ? {variant:bank.variant, practice:bank.practice, timeline:bank.timeline} : {}));
    // Include definitions only for metrics that appear in this bank.
    var labels = JSON.stringify(bank).toLowerCase().replace(/ \/ /g, ' per ');
    bank.rates = week2().catalog(league.sportKey).filter(function (r) {
      return r.label.split(' · ').some(function (label) { return labels.indexOf(label.toLowerCase().replace(/ \/ /g, ' per ')) >= 0; });
    });
    // Stable league-specific tie breaks. Never permute numeric comparisons,
    // chart categories, game order, ranks or evidence inside an option.
    counts = counts || {};
    var seed = state.seed + '|briefing|' + week;
    function order(key) {
      var n = 2166136261, value = seed + '|' + key;
      for (var i = 0; i < value.length; i++) n = Math.imul(n ^ value.charCodeAt(i), 16777619);
      n ^= n >>> 16; n = Math.imul(n, 0x7feb352d); n ^= n >>> 15;
      return n >>> 0;
    }
    function less(a, b) { return (counts[a] || 0) - (counts[b] || 0) || order(a) - order(b); }
    var topics = week === 4 ? ['game', 'lineup', 'usage'] :
      film ? ['ranking','film','tradeoff'] : ['ranking', 'defend', 'reconsider'];
    bank.featured = topics.sort(function (a, b) { return less('topic:' + a, 'topic:' + b); })[0];
    bank.groups.forEach(function (g) {
      if (film && g.key === 'tradeoff') return; // Keep numbered clips in game order.
      g.options.sort(function (a, b) {
        return less(g.key + ':' + a.angle, g.key + ':' + b.angle) || order(g.key + a.id) - order(g.key + b.id);
      });
    });
    return bank;
  }
  function checkBrief(saved, week, sport) {
    fields(saved, ['version', 'bank', 'draft', 'confirmed', 'startedAt']);
    if (saved.version !== 2 || !validDate(saved.startedAt) || !object(saved.bank) || (!saved.draft && !saved.confirmed) ||
        JSON.stringify(saved.bank).length > 150000) fail();
    data().validate(saved.bank, week, sport || saved.bank.sportKey);
    ['draft','confirmed'].forEach(function (key) {
      var item = saved[key];
      if (item === null) return;
      fields(item, ['choices','updatedAt']);
      if (!validDate(item.updatedAt)) fail();
      data().resolve(saved.bank, item.choices, key === 'confirmed');
    });
  }
  function saveBrief(state, league, action, counts) {
    var next = copy(state.boardReports || {}), key = storageKey(action.meetingId);
    var week = meetingWeek(key), saved = next[key], input = action.selection;
    if (week === 15 && !(state.offseason && state.offseason.confirmed && state.offseason.snapshot))
      fail('Confirm next season’s roster before preparing the final board report.');
    if (input.start === true) {
      fields(input, ['version','start']);
      if (week >= 12 || action.confirm || saved) fail('This meeting has already started. Reload your saved report.');
      saved = { version: 2, bank: begin(state, league, week, counts), startedAt: action.recordedAt, confirmed: null };
    } else {
      fields(input, ['version','choices']);
      if (week >= 12 && !saved) {
        saved = { version: 2, bank: evidenceBank(state, league, week), startedAt: action.recordedAt, confirmed: null };
      }
      if (!saved || !object(input.choices)) fail('Start this report before saving your selections.');
      data().resolve(saved.bank, input.choices, action.confirm);
    }
    var item = { choices: copy(input.choices || {}), updatedAt: action.recordedAt };
    if (action.confirm) { saved.confirmed = item; saved.draft = null; }
    else saved.draft = item;
    checkBrief(saved, week, state.sportKey);
    next[key] = saved;
    return next;
  }
  function briefView(state, key, week) {
    var saved = state.boardReports && state.boardReports[key];
    if (!saved) return { week: week, version: 2, bank: null, draft: null, confirmed: null };
    return { week: week, version: 2, bank: copy(saved.bank), draft: copy(saved.draft), confirmed: copy(saved.confirmed) };
  }
  function validate(reports, sport) {
    if (reports == null) return;
    fields(reports, ['meeting1', 'briefing1', 'meeting2', 'meeting3', 'meeting4']);
    Object.keys(reports).forEach(function (id) {
      if (id !== 'meeting1') return checkBrief(reports[id], meetingWeek(id), sport);
      var stored = reports[id], definition = DEFINITIONS[id];
      fields(stored, ['version', 'draft', 'confirmed']);
      if (stored.version !== definition.version || !stored.draft && !stored.confirmed) fail();
      var draft = stored.draft, confirmed = stored.confirmed;
      if (draft !== null) {
        fields(draft, ['selection', 'updatedAt', 'source']);
        if (!validDate(draft.updatedAt)) fail();
        definition.checkSource(definition.selection(draft.selection, false), draft.source);
      }
      if (confirmed !== null) {
        fields(confirmed, ['selection', 'updatedAt', 'snapshot']);
        if (!validDate(confirmed.updatedAt)) fail();
        definition.selection(confirmed.selection, true, definition.restore(confirmed.snapshot));
      }
    });
  }
  function project(state, league, seasonView, flags) {
    var result = {};
    Object.keys(DEFINITIONS).forEach(function (id) {
      if (flags && !flags.boardReports) return;
      var definition = DEFINITIONS[id], evidence = definition.evidence(state, league, seasonView);
      var stored = state.boardReports && state.boardReports[id], view = { evidence: evidence, draft: null, confirmed: null };
      if (stored && stored.draft) {
        var draft = stored.draft, selection = definition.selection(draft.selection, false);
        view.draft = { selection: selection, updatedAt: draft.updatedAt,
          staleSections: definition.changes(selection, draft.source, evidence, true) };
      }
      if (stored && stored.confirmed) {
        var report = stored.confirmed, frozen = definition.restore(report.snapshot);
        var original = definition.selection(report.selection, true, frozen);
        view.confirmed = { selection: original, updatedAt: report.updatedAt, evidence: frozen,
          staleSections: definition.changes(original, definition.source(original, frozen), evidence, false) };
      }
      view.brief = briefView(state, 'briefing1', 4);
      result[id] = view;
    });
    if (flags ? flags.boardFollowUp : state.boardReports && state.boardReports.meeting2)
      result.meeting2 = { brief: briefView(state, 'meeting2', 8) };
    if (flags ? flags.boardThird : state.boardReports && state.boardReports.meeting3) {
      var brief = briefView(state, 'meeting3', 12);
      if (!brief.bank) brief.bank = evidenceBank(state, league, 12);
      result.meeting3 = { brief: brief };
    }
    if (state.offseason && state.offseason.confirmed && state.offseason.snapshot && (!flags || flags.boardFinal)) {
      var finalBrief = briefView(state, 'meeting4', 15);
      if (!finalBrief.bank) finalBrief.bank = evidenceBank(state, league, 15);
      result.meeting4 = { brief: finalBrief };
    }
    return result;
  }
  function save(state, league, action, counts) {
    fields(action, ['type', 'meetingId', 'selection', 'confirm', 'recordedAt']);
    var id = action.meetingId;
    if (action.type !== undefined && action.type !== 'boardReport' || ['meeting1','meeting2','meeting3','meeting4'].indexOf(id) < 0 ||
        typeof action.confirm !== 'boolean' || !validDate(action.recordedAt)) fail('Choose an available board meeting.');
    if (object(action.selection) && action.selection.version === 2) return saveBrief(state, league, action, counts);
    if (id !== 'meeting1' || state.boardReports && state.boardReports.briefing1)
      fail('Use the new Board Reports builder to revise this meeting.');
    var definition = DEFINITIONS[id], evidence = definition.evidence(state, league);
    if (!evidence) fail('Complete the earlier decisions before preparing this report.');
    var selected = definition.selection(action.selection, action.confirm, evidence);
    var next = copy(state.boardReports || {}), item = { selection: selected, updatedAt: action.recordedAt };
    var report = next[id] || { version: definition.version, draft: null, confirmed: null };
    if (action.confirm) {
      item.snapshot = definition.pack(evidence, selected);
      report.confirmed = item;
      report.draft = null;
    } else {
      item.source = definition.source(selected, evidence);
      report.draft = item;
    }
    next[id] = report;
    validate(next);
    return next;
  }
  return { project: project, save: save, validate: validate, usage: usage };
}());
if (typeof module !== 'undefined' && module.exports) module.exports = BoardCore;
