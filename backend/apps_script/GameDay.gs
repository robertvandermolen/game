/* Game Day is a server-owned sequence. The only source of games is SeasonCore.
 * Rankings use the same versioned arithmetic here and in the student's lab. */
var GameDayCore = (function () {
  'use strict';
  function season() { return typeof SeasonCore !== 'undefined' ? SeasonCore : require('./Season.gs'); }
  function polls() { return typeof PollCore !== 'undefined' ? PollCore : require('./Poll.gs'); }
  function math() { return typeof RankingCore !== 'undefined' ? RankingCore : require('../../site/assets/rankings.js'); }
  function copy(value) { return JSON.parse(JSON.stringify(value)); }
  function fail(message) {
    var error = new Error(message || 'The Game Day record does not match its schedule.');
    error.code = error.leagueCode = 'VALIDATION';
    throw error;
  }
  function fields(value, allowed) {
    if (!value || typeof value !== 'object' || Array.isArray(value) ||
        Object.keys(value).some(function (key) { return allowed.indexOf(key) === -1; })) fail('Choose a supported Game Day action.');
  }
  // A course week must explicitly call the next checkpoint. Never accept
  // a round number, results, private model inputs or rankings from a client.
  var ROUNDS = [
    { checkpoint: 'upset', round: 11, stage: 'first', custom: false },
    { checkpoint: 'forecast', round: 12, stage: 'second', custom: true }
  ];
  function checkFormula(value, sport, locked) {
    fields(value, ['name', 'winPct', 'margin', 'sos', 'elo', 'cap']);
    if (!math().valid(value, sport)) fail('Set at least one positive weight and choose a valid margin cap.');
    var name = typeof value.name === 'string' ? value.name.trim() : null;
    if (name === null || ((name || locked) &&
        (!/^[a-zA-Z .’'&-]{2,40}$/.test(name) || !/[a-zA-Z]/.test(name)))) {
      fail('Use a fictional ranking name of 2–40 letters, spaces or simple punctuation.');
    }
    return { name: name, winPct: value.winPct, margin: value.margin, sos: value.sos, elo: value.elo, cap: value.cap };
  }
  function canPick(predictions, id) {
    return predictions.some(function (p) {
      return (p.homeId === id || p.awayId === id) &&
        [p.picks.poll, p.picks.elo].some(function (favorite) { return favorite && favorite !== id; });
    });
  }
  function start(world, poll) {
    return { version: 2, startCheckpoint: poll.checkpoint, starterIds: (poll.segments[0].starterIds || world.season.starters[0]).slice(),
      upsetId: null, formula: null, locked: null, history: [] };
  }
  function stage(day, poll) {
    if (poll.checkpoint === 'opening') return 'prepare';
    if (!day || !day.history.length) return 'first';
    if (day.history.length === 1) return day.locked ? 'second' : 'lab';
    if (!complete(day, poll)) fail();
    return 'complete';
  }
  function complete(day, poll) {
    // Called after validation of the locked forecasts, starters and finals.
    // Neither an old review flag nor a later ballot is a prerequisite.
    if (!day || !day.upsetId || !day.formula || !day.formula.name || !day.locked ||
        !Array.isArray(day.history) || day.history.length !== 2 || !poll ||
        ['forecast', 'coach'].indexOf(poll.checkpoint) < 0 && !/^fixture(1[4-9]|2[0-9]|30)$/.test(poll.checkpoint)) return false;
    var first = day.history[0], last = day.history[1];
    return !!(first.round === 11 && first.upsetId === day.upsetId && first.score &&
      last.round === 12 && last.formula && last.predictions && last.predictions.length && last.score);
  }
  function snapshot(view, poll, throughRound) {
    return math().snapshot(view, poll.editions, throughRound, polls());
  }
  function forecast(view, poll, rule, formula) {
    var before = snapshot(view, poll, rule.round - 1);
    return { before: before, predictions: math().predict(before, view.schedule, formula) };
  }
  // Every managed round archives its inputs before calling the simulator.
  // The automatic poll is published after play, without rewriting the picks.
  function play(world, next, rule) {
    var day = next.gameDay;
    var frozen = rule.custom ? day.locked : forecast(season().scoreHistory(world, next.poll.segments), next.poll, rule, null);
    if (!frozen || frozen.before.throughRound !== rule.round - 1) fail();
    next.poll = polls().advance(world, next.poll, rule.checkpoint, day.starterIds);
    if (rule.custom) {
      // Includes an older draft or locked system resumed before round 12.
      day.version = 2;
      delete day.reviewed;
    }
    var view = season().scoreHistory(world, next.poll.segments);
    day.history.push({ round: rule.round, before: frozen.before, predictions: frozen.predictions,
      formula: rule.custom ? copy(day.formula) : null, starterIds: day.starterIds.slice(),
      upsetId: rule.custom ? null : day.upsetId, score: math().score(frozen.predictions, view.games),
      after: snapshot(view, next.poll, rule.round) });
  }
  function apply(world, next, action) {
    var poll = next.poll;
    if (!poll || !polls().complete(poll)) fail('Submit the first Coaches Poll ballot before Game Day.');
    var day = next.gameDay || start(world, poll), current = stage(day, poll);
    next.gameDay = day;
    var base = ['stage', 'step'];
    if (!action || action.stage !== current || current === 'complete') fail('This step is closed. Reload your saved Game Day.');
    if (current === 'prepare' && action.step === 'prepare') {
      fields(action, base);
      next.poll = polls().advance(world, poll, 'nightOff');
    } else if ((current === 'first' || current === 'second') && ['draft', 'simulate'].indexOf(action.step) >= 0) {
      fields(action, base.concat(current === 'first' ? ['starterIds', 'upsetId'] : ['starterIds']));
      if (!season().validStarters(world, action.starterIds)) fail('Choose one eligible player for each position. A player may start only once.');
      day.starterIds = action.starterIds.slice();
      var rule = ROUNDS[day.history.length];
      if (current === 'first') {
        var view = season().scoreHistory(world, poll.segments);
        day.upsetId = action.upsetId == null ? null : action.upsetId;
        if ((day.upsetId !== null || action.step === 'simulate') &&
            !canPick(forecast(view, poll, rule, null).predictions, day.upsetId)) fail('Pick one underdog in the upcoming round.');
      }
      if (action.step === 'simulate') play(world, next, rule);
    } else if (current === 'lab' && ['draft', 'lock'].indexOf(action.step) >= 0) {
      fields(action, base.concat('formula'));
      day.formula = checkFormula(action.formula, world.sportKey, action.step === 'lock');
      if (action.step === 'lock') {
        day.locked = forecast(season().scoreHistory(world, poll.segments), poll, ROUNDS[day.history.length], day.formula);
      }
    } else fail('Finish the current Game Day step first.');
    return next;
  }
  function project(world, poll, saved, coach) {
    var day = saved || start(world, poll), current = stage(day, poll);
    var view = season().scoreHistory(world, poll.segments);
    var today = snapshot(view, poll, view.throughRound);
    var predictions = current === 'second' ? day.locked.predictions :
      current === 'first' || current === 'lab' ? math().predict(today, view.schedule, null) : [];
    var later = coach && (poll.checkpoint === 'coach' || /^fixture/.test(poll.checkpoint)) ? coach.history : [];
    return copy({ stage: current, starterIds: day.starterIds, upsetId: day.upsetId,
      formula: day.formula, snapshot: today, predictions: predictions, history: day.history.concat(later) });
  }
  function same(a, b) {
    if (a === b) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
    var keys = Object.keys(b);
    return keys.length === Object.keys(a).length && keys.every(function (key) {
      return Object.prototype.hasOwnProperty.call(a, key) && same(a[key], b[key]);
    });
  }
  function validate(world, poll, day) {
    // Week 6 keeps its original starters, locked picks and two results.
    // CoachCore validates any later entries against the same ranking math.
    if (poll && poll.checkpoint === 'coach') poll = polls().through(poll, 'forecast');
    if (!day || [1, 2].indexOf(day.version) < 0 || !polls().complete(poll) || !Array.isArray(day.history) ||
        ['opening', 'nightOff'].indexOf(day.startCheckpoint) < 0 ||
        day.history.length > ROUNDS.length || poll.segments.length !== day.history.length + 2 ||
        !season().validStarters(world, day.starterIds) ||
        day.version === 1 && (typeof day.reviewed !== 'boolean' || day.reviewed && day.history.length < 2 ||
          !day.reviewed && day.history.length === 2 && (poll.schemaVersion === 1 ? poll.ballot : poll.legacyDraft)) ||
        day.version === 2 && (day.reviewed !== undefined || poll.legacyDraft !== undefined ||
          day.history.length === 2 && poll.schemaVersion !== 2) ||
        !day.history.length && (day.formula || day.locked) || day.history.length >= 2 && !day.locked) fail();
    var view = season().scoreHistory(world, poll.segments);
    if (day.formula && !same(day.formula, checkFormula(day.formula, world.sportKey, !!day.locked))) fail();
    if (day.upsetId !== null || day.history.length) {
      if (!canPick(forecast(view, poll, ROUNDS[0], null).predictions, day.upsetId)) fail();
    }
    if (day.locked && (!day.formula || !same(day.locked, forecast(view, poll, ROUNDS[1], day.formula)))) fail();
    day.history.forEach(function (entry, i) {
      var rule = ROUNDS[i], part = poll.segments[i + 2];
      var frozen = rule.custom ? day.locked : forecast(view, poll, rule, null);
      // v1 recorded round 12 before the poll. Never retrofit a later
      // publication into that snapshot, even on an upgraded legacy save.
      var then = day.version === 1 && rule.custom ?
        { editions: poll.editions.filter(function (e) { return e.round < rule.round; }) } : poll;
      if (!same(entry, { round: rule.round, before: frozen.before, predictions: frozen.predictions,
          formula: rule.custom ? day.formula : null, starterIds: part.starterIds, upsetId: rule.custom ? null : day.upsetId,
          score: math().score(frozen.predictions, view.games), after: snapshot(view, then, rule.round) })) fail();
    });
    if (day.history.length && (day.history.length > 1 || !day.locked) &&
        !same(day.starterIds, day.history[day.history.length - 1].starterIds)) fail();
  }
  return { apply: apply, validate: validate, project: project, complete: complete,
    forecast: forecast, snapshot: snapshot, same: same };
}());
if (typeof module !== 'undefined' && module.exports) module.exports = GameDayCore;
