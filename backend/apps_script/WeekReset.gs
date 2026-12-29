/* Pure instructor week-reset rules. Authorization, revisions, verified backups
 * and persistence remain in Admin/Core and the existing shared journal.
 */
var WeekResetCore = (function () {
  'use strict';
  var KEYS = Array.from({ length: 16 }, function (_, index) { return 'week' + (index + 1); });
  function copy(value) { return JSON.parse(JSON.stringify(value)); }
  function object(value) { return value !== null && Object.prototype.toString.call(value) === '[object Object]'; }
  function fail(message) { var error = new Error(message); error.code = error.leagueCode = 'VALIDATION'; throw error; }
  function leagueRules() {
    if (typeof LeagueCore !== 'undefined') return LeagueCore;
    if (typeof require === 'function') return require('./League.gs');
    fail('League reset rules are unavailable.');
  }
  function weekRules() {
    if (typeof SportsStorage !== 'undefined') return SportsStorage.weekRules();
    if (typeof require === 'function') return require('./Core.gs').weekRules();
    fail('Course week rules are unavailable.');
  }
  // Every new implemented week must register its own progress fact and clear
  // function. Missing handlers block resets of that week and earlier weeks so
  // unknown dependent progress cannot survive a rewind of its inputs.
  var HANDLERS = {
    week1: {
      label: 'Week 1 · Recruiting',
      description: 'Recruiting signings, shortlist and recorded interviews.',
      hasProgress: function (league) { return league.signedIds.length > 0 || league.shortlistIds.length > 0 || (league.recruitingEvents || []).length > 0; },
      clear: function (league) {
        var hadActivity = HANDLERS.week1.hasProgress(league);
        league.signedIds = []; league.shortlistIds = [];
        if (league.recruitingEvents !== undefined) league.recruitingEvents = [];
        if (hadActivity) league.recruitingHistoryComplete = false;
      }
    },
    week2: {
      label: 'Week 2 · Overrated?',
      description: 'Starting lineup draft, confirmation and saved comparison snapshots.',
      hasProgress: function (league) { return league.week2 !== undefined; },
      clear: function (league) { delete league.week2; }
    },
    week3: {
      label: 'Week 3 · Boom or Bust?',
      description: 'Opening games, player performances, standings, published news and playing-time decisions.',
      hasProgress: function (league) { return league.season !== undefined; },
      clear: function (league) { delete league.season; }
    },
    week4: {
      label: 'Week 4 · The Board Meeting',
      description: 'Board Meeting 1 draft, confirmation and saved evidence.',
      hasProgress: function (league) { return !!(league.boardReports && (league.boardReports.meeting1 || league.boardReports.briefing1)); },
      clear: function (league) {
        if (!league.boardReports) return;
        delete league.boardReports.meeting1;
        delete league.boardReports.briefing1;
        if (!Object.keys(league.boardReports).length) delete league.boardReports;
      }
    },
    week5: {
      label: "Week 5 · Who's Number One?",
      description: 'Additional games, results and news, ballot drafts and confirmations, selected evidence and all Coaches Poll editions.',
      hasProgress: function (league) { return !!league.poll; },
      // The opening season remains intact in league.season. All later
      // results, including the optional night off, belong to the poll.
      clear: function (league) { delete league.poll; }
    },
    week6: {
      label: 'Week 6 · Can You Beat the Experts?',
      description: 'Clear Game Day lineups, simulations, upset pick, formula, predictions, results, later poll editions and any historical Week 6 ballot or draft. Restore the prior Week 5 checkpoint.',
      hasProgress: function (league) { return !!league.gameDay; },
      clear: function (league) {
        if (!league.gameDay) return;
        league.poll = leagueRules().pollRules().through(league.poll, league.gameDay.startCheckpoint);
        delete league.gameDay;
      }
    },
    week7: {
      label: 'Week 7 · Do You Play It Safe?',
      description: 'Clear the game lineup, calls, results, news, rankings and Film Room plan or earlier Coaching Review. Restore the last Week 6 standings and poll.',
      hasProgress: function (league) { return !!league.coach; },
      clear: function (league) {
        if (!league.coach) return;
        league.poll = leagueRules().coachRules().throughWeek6(league).poll;
        delete league.coach;
      }
    },
    week8: {
      label: 'Week 8 · Board Meeting 2',
      description: 'Board Meeting 2 story order, drafts, confirmation and evidence. Preserve the coached final and Film Room plan or earlier Coaching Review.',
      hasProgress: function (league) { return !!(league.boardReports && league.boardReports.meeting2); },
      clear: function (league) {
        if (!league.boardReports) return;
        delete league.boardReports.meeting2;
        if (!Object.keys(league.boardReports).length) delete league.boardReports;
      }
    },
    week9: {
      label: 'Week 9 · Did It Actually Work?',
      description: 'Clear the practice archive, schedule, later games, recordings and performance report. Keep the original coached final, review and both board reports.',
      hasProgress: function (league) { return !!(league.practice || league.fixtures); },
      clear: function (league) { delete league.fixtures; delete league.practice; }
    },
    week10: {
      label: 'Week 10 · Pick Your Poison',
      description: 'Clear both Game Plan fixtures, recordings, coaching breaks and tactical report. Restore the Week 9 standings, polls and rankings. Preserve practice and its two results.',
      hasProgress: function (league) { return !!league.fixtures && leagueRules().fixtureRules().has10(league); },
      clear: function (league) { if (league.fixtures) leagueRules().fixtureRules().clear10(league); }
    },
    week11: {
      label: 'Week 11 · Fill the Seats',
      description: 'Clear pricing, promotions, both home games and their recordings, financial results and comparison. Restore the Week 10 standings, polls and rankings. Preserve both Game Plan results.',
      hasProgress: function (league) { return !!league.fixtures && leagueRules().fixtureRules().has11(league); },
      clear: function (league) { if (league.fixtures) leagueRules().fixtureRules().clear11(league); }
    },
    week12: {
      label: 'Week 12 · The Third Board Meeting',
      description: 'Clear the third report, draft, graph choices and frozen evidence. Keep games through Week 11, earlier reports, practice, game plans and ticket sales.',
      hasProgress: function (league) { return !!(league.boardReports && league.boardReports.meeting3); },
      clear: function (league) {
        if (!league.boardReports) return;
        delete league.boardReports.meeting3;
        if (!Object.keys(league.boardReports).length) delete league.boardReports;
      }
    },
    week13: {
      label: 'Week 13 · Running on Empty',
      description: 'Clear Training Room evidence, plans, both games, recordings and report. Restore the standings after Week 11 and keep the third board report.',
      hasProgress: function (league) { return !!(league.fixtures && league.fixtures.training); },
      clear: function (league) { if (league.fixtures) leagueRules().fixtureRules().clear13(league); }
    },
    week14: {
      label: 'Week 14 · Can We Make the Playoffs?',
      description: 'Clear the regular-season finish, final standings, bracket, predictions, tournament results and recap. Keep the Training Room report and all earlier games.',
      hasProgress: function (league) { return !!league.playoffs; },
      clear: function (league) { delete league.playoffs; }
    },
    week15: {
      label: 'Week 15 · Is It Worth It?',
      description: 'Clear offseason offers, the proposed roster, contracts and final board meeting drafts and reports. Keep the completed season, bracket and earlier meetings.',
      hasProgress: function (league) { return !!(league.offseason || league.boardReports && league.boardReports.meeting4); },
      clear: function (league) {
        delete league.offseason;
        if (!league.boardReports) return;
        delete league.boardReports.meeting4;
        if (!Object.keys(league.boardReports).length) delete league.boardReports;
      }
    }
  };
  function normalizedRules(rules) {
    rules = rules === undefined ? weekRules() : rules;
    if (!Array.isArray(rules)) fail('Supply the authoritative course week registry.');
    var found = {};
    rules.forEach(function (rule) {
      if (!object(rule) || KEYS.indexOf(rule.key) === -1 || found[rule.key] || typeof rule.implemented !== 'boolean') fail('The course week registry is invalid.');
      found[rule.key] = rule;
    });
    return KEYS.map(function (key) { return { key: key, implemented: !!(found[key] && found[key].implemented) }; });
  }
  function supported(handler) { return !!handler && typeof handler.hasProgress === 'function' && typeof handler.clear === 'function'; }
  function catalog(rules) {
    var entries = normalizedRules(rules);
    return entries.map(function (rule, index) {
      var missing = entries.slice(index).filter(function (later) { return later.implemented && !supported(HANDLERS[later.key]); })[0];
      return { key: rule.key, label: HANDLERS[rule.key] ? HANDLERS[rule.key].label : 'Week ' + (index + 1),
        implemented: rule.implemented, resettable: rule.implemented && !missing,
        description: HANDLERS[rule.key] ? HANDLERS[rule.key].description : 'Reset behavior must be registered with this week.',
        unavailableReason: !rule.implemented ? 'This week has not been implemented.' : missing ? 'Reset behavior is not registered for ' + missing.key.replace('week', 'Week ') + '.' : null };
    });
  }
  function plan(league, organization, week, rules) {
    var entries = catalog(rules), selected = entries.filter(function (entry) { return entry.key === week; })[0];
    if (!selected || !selected.resettable) fail(selected ? selected.unavailableReason : 'Choose an implemented course week.');
    var source = leagueRules().validate(league, organization), affected = entries.slice(KEYS.indexOf(week)).filter(function (entry) { return entry.implemented; });
    var later = affected.slice(1).filter(function (entry) { return HANDLERS[entry.key].hasProgress(source); }).map(function (entry) { return entry.key; });
    return { week: week, label: selected.label, affectedWeeks: affected.map(function (entry) { return entry.key; }),
      laterProgressWeeks: later, changed: HANDLERS[week].hasProgress(source) || later.length > 0,
      preservesOpeningGames: affected.every(function (entry) { return entry.key !== 'week3'; }),
      summary: affected.map(function (entry) { return { week: entry.key, label: entry.label,
        hasProgress: HANDLERS[entry.key].hasProgress(source), description: entry.description }; }) };
  }
  function resetFrom(league, organization, week, rules) {
    var planned = plan(league, organization, week, rules), next = copy(league);
    // Clear dependents first. Only the final result is validated: removing a
    // recruited player before clearing a saved lineup would be inconsistent.
    planned.affectedWeeks.slice().reverse().forEach(function (key) { HANDLERS[key].clear(next); });
    return { league: leagueRules().validate(next, organization), plan: planned };
  }
  return { catalog: catalog, plan: plan, resetFrom: resetFrom };
}());
if (typeof module !== 'undefined' && module.exports) module.exports = WeekResetCore;
