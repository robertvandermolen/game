/* Week 7. Only explicit student changes can start a segment, advance past a
 * call, or post its result. Reads assemble the saved game and pregame facts. */
var CoachCore = (function () {
  'use strict';
  function season() { return typeof SeasonCore !== 'undefined' ? SeasonCore : require('./Season.gs'); }
  function polls() { return typeof PollCore !== 'undefined' ? PollCore : require('./Poll.gs'); }
  function day() { return typeof GameDayCore !== 'undefined' ? GameDayCore : require('./GameDay.gs'); }
  function math() { return typeof RankingCore !== 'undefined' ? RankingCore : require('../../site/assets/rankings.js'); }
  function live() { return typeof ContinuousCoach !== 'undefined' ? ContinuousCoach : require('./Continuous.gs'); }
  function filmRules() { return typeof FilmRoom !== 'undefined' ? FilmRoom : require('./FilmRoom.gs'); }
  function engine(game) { if (game && game.version === 3) return live(); return typeof CoachEngine !== 'undefined' ? CoachEngine : require('./CoachEngine.gs'); }
  function copy(value) { return JSON.parse(JSON.stringify(value)); }
  function fail(message) {
    var error = new Error(message || 'The coached game does not match its saved season.');
    error.code = error.leagueCode = 'VALIDATION';
    throw error;
  }
  function fields(value, names) {
    if (!value || typeof value !== 'object' || Array.isArray(value) ||
        Object.keys(value).length !== names.length ||
        names.some(function (key) { return !Object.prototype.hasOwnProperty.call(value, key); })) {
      fail('Submit only the choices for the current step.');
    }
  }
  function throughWeek6(state) {
    var prior = Object.assign({}, state);
    if (state.poll && state.poll.checkpoint === 'coach') prior.poll = polls().through(state.poll, 'forecast');
    delete prior.coach;
    return prior;
  }
  function stage(saved) {
    if (!saved || !saved.game) return 'pregame';
    if (!saved.game.finished) return 'call';
    if (!saved.history.length) return 'finish';
    return saved.review ? 'complete' : 'review';
  }
  // A reset creates a new sync ID even when it reproduces the same fixture.
  // Recordings from before background saves retain their original opening.
  function recording(game) {
    return (game.syncId || 'original-' + game.opening.slice(0, 3).join('-')) + '-' + game.tape.length;
  }
  function shortlist(saved, input) {
    return { version: 'film-v1', gameId: saved.gameId, recording: recording(saved.game), selector: 1,
      catalog: 1, clips: filmRules().select(saved.game, input) };
  }
  function validFilm(saved, film, sport, allowUnavailable) {
    return !!(saved.game && saved.game.version === 3 && saved.game.finished && saved.history.length &&
      film && film.version === 'film-v1' && film.selector === 1 && film.catalog === 1 &&
      film.gameId === saved.gameId && film.recording === recording(saved.game) &&
      // An unverifiable shortlist must never prevent posting a real final.
      // It cannot complete the week or supply practice evidence.
      ((allowUnavailable && Array.isArray(film.clips) && !film.clips.length) ||
        filmRules().valid(saved.game, film.clips, sport)));
  }
  function selection(film, action) {
    if (!film || !action || action.version !== film.version || action.gameId !== film.gameId ||
        action.recording !== film.recording) return null;
    return film.clips.find(function (clip) {
      return clip.id === action.clipId && clip.emphases.some(function (e) { return e.id === action.emphasisId; });
    });
  }
  function validReview(saved, review, sport) {
    var game = saved.game;
    function index(i) { return Number.isInteger(i) && i >= 0 && i < game.calls.length; }
    if (!game || !game.finished || !Array.isArray(game.calls) || !review ||
        !(game.version >= 2 ? game.calls.length >= 8 : game.version === 1 && game.calls.length === 3)) return false;
    if (review.version === 'film-v1') {
      if (review.minutes !== 30 || !validFilm(saved, review, sport)) return false;
      var chosen = selection(review, review);
      return !!chosen && chosen.skill === review.skill;
    }
    return review.version === undefined && index(review.defend) && index(review.reconsider) && review.defend !== review.reconsider;
  }
  function complete(saved) {
    return !!(saved && [1, 2, 3, 4].indexOf(saved.version) >= 0 && saved.history && saved.history.length &&
      validReview(saved, saved.review));
  }
  function gamePlan(world, saved, played) {
    if (!saved || !saved.game) return season().activePlan(world, played);
    // Games started by the old client used the then-immutable Week 3
    // submission. Keep that plan even if a later management edit is saved.
    if (saved.version === 1) return season().planSnapshot(world.season.decision);
    season().validatePlan(world, saved.plan, played);
    return saved.plan;
  }
  // The original league generator gave recruits recruiting numbers. Once
  // signed, their numbers continue the roster, including on validation reads.
  function players(roster, includeStats) {
    return roster.map(function (p, i) {
      var row = { id: p.id, name: p.name, number: /^c-/.test(p.id) ? String(i + 1) : p.number,
        position: p.position, positionLabel: p.positionLabel };
      if (includeStats) {
        if (p.form) row.form = p.form.slice();
        if (p.workload !== undefined) row.workload = p.workload;
        row.stats = {};
        Object.keys(p.stats).forEach(function(k) {
          if (typeof p.stats[k]==='number') row.stats[k]=p.stats[k];
        });
      }
      return row;
    });
  }
  function slots(world) {
    return world.season.starters[0].map(function (id) {
      var original = world.roster.find(function (p) { return p.id === id; });
      return { position: original.position, positionLabel: original.positionLabel,
        eligibleIds: world.roster.filter(function (p) { return p.position === original.position; })
          .map(function (p) { return p.id; }) };
    });
  }
  function clubs(world, opponent) {
    return [world.roster[0].team, opponent].map(function (team, i) {
      return { id: i ? opponent.id : 'student', name: team.name, nickname: team.nickname,
        logoId: team.logoId, primaryColor: team.primaryColor, secondaryColor: team.secondaryColor };
    });
  }
  // Compare rates per game against all five teams. These are a club's
  // relative high and low ranks, never a suggestion about which play to call.
  function scouting(view, teamId) {
    var units = { basketball: 'points', soccer: 'goals', volleyball: 'sets',
      baseball: 'runs', softball: 'runs', football: 'points' };
    var extra = {
      basketball: [['rebounds', 'rebounds'], ['turnovers', 'turnovers', true], ['assists', 'assists']],
      soccer: [['shotsOnTarget', 'shots on target'], ['shotsFaced', 'shots faced', true]],
      volleyball: [['aces', 'aces'], ['blocks', 'blocks'], ['serviceErrors', 'service errors', true]],
      football: [['rushYards', 'rushing yards'], ['sacks', 'sacks'], ['passYards', 'passing yards']],
      baseball: [['hits', 'hits'], ['walksAllowed', 'walks allowed', true], ['strikeouts', 'pitching strikeouts']]
    };
    var family = view.sportKey.replace(/^(mens|womens)-/, ''), unit = units[family];
    var metrics = [['for', unit + ' scored'], ['against', unit + ' allowed', true]]
      .concat(extra[family === 'softball' ? 'baseball' : family]);
    var totals = view.teams.map(function (team) {
      var facts = { id: team.id, n: 0, for: 0, against: 0 };
      view.games.forEach(function (g) {
        if (team.id !== g.homeId && team.id !== g.awayId) return;
        facts.n++;
        facts.for += team.id === g.homeId ? g.homeScore : g.awayScore;
        facts.against += team.id === g.homeId ? g.awayScore : g.homeScore;
        var box = g.boxScores.find(function (b) { return b.teamId === team.id; });
        metrics.slice(2).forEach(function (m) { facts[m[0]] = (facts[m[0]] || 0) + (box.totals[m[0]] || 0); });
      });
      return facts;
    });
    var own = totals.find(function (t) { return t.id === teamId; });
    var rows = metrics.map(function (m) {
      var key = m[0], delta = m[2] ? -1 : 1;
      var rank = 1 + totals.filter(function (t) { return delta * (t[key] * own.n - own[key] * t.n) > 0; }).length;
      return { rank: rank, text: (own[key] / own.n).toFixed(1) + ' ' + m[1] + ' per game (No. ' + rank + ')' };
    }).sort(function (a, b) { return a.rank - b.rank; });
    return { strength: rows[0].text, weakness: rows[rows.length - 1].text };
  }
  function context(world, state, starterIds, includeScouting) {
    var prior = throughWeek6(state);
    if (!prior.poll || prior.poll.checkpoint !== 'forecast' || !day().complete(prior.gameDay, prior.poll)) {
      fail('Finish both Week 6 rounds with your locked rankings before coaching this game.');
    }
    var view = includeScouting ? season().extendedHistory(world, prior.poll.segments) : season().scoreHistory(world, prior.poll.segments);
    var fixture = season().nextStudentFixture(view.throughRound, prior.poll.segments);
    var forecast = day().forecast(view, prior.poll, fixture, prior.gameDay.formula);
    return matchup(world, starterIds, view, fixture, forecast, gamePlan(world, state.coach, view.completedGames));
  }
  // The original coached fixture and each subsequent choice of game mode
  // share venue, roster order, player participation and scouting inputs.
  function matchup(world, starterIds, view, fixture, forecast, frozen) {
    var prediction = forecast.predictions.find(function (p) { return p.id === fixture.id; });
    if (!prediction) fail('The next matchup needs a pregame forecast.');
    var home = fixture.home === 0 ? 0 : 1, index = fixture.home || fixture.away;
    var opponent = world.opponents[index - 1];
    var plan = season().lineupPlan(starterIds, frozen.usageAdjustment);
    var input = { sportKey: world.sportKey, seed: world.season.seed + '|coach|1|' + fixture.id,
      teams: clubs(world, opponent), players: [players(world.roster, true), players(opponent.roster, true)],
      starters: [starterIds.slice(), world.season.starters[index].slice()], home: home,
      usageAdjustment: plan.applies ? copy(frozen.usageAdjustment) : null,
      win: home === 0 ? prediction.homeWin : prediction.awayWin, draw: prediction.draw };
    return { view: view, plan: plan, frozen: frozen, input: input, fixture: fixture, forecast: forecast };
  }
  function project(world, state) {
    var saved = state.coach || null, ids = saved ? saved.starterIds : state.gameDay.starterIds;
    return broadcast(world, state, saved, ids, context(world, state, ids, true), stage(saved));
  }
  function broadcast(world, state, saved, ids, c, current) {
    var input = c.input, before = c.forecast.before;
    var ranking = math().rank(before, state.gameDay.formula);
    var teams = input.teams.map(function (team) {
      var row = ranking.find(function (r) { return r.teamId === team.id; });
      return Object.assign({}, team, { wins: row.wins, losses: row.losses, draws: row.draws, played: row.played,
        form: row.margins.slice(-5).map(function (n) { return n > 0 ? 'W' : n < 0 ? 'L' : 'D'; }).join(' '),
        pollRank: row.pollRank, customRank: row.rank, elo: row.elo, eloRank: row.eloRank },
        scouting(c.view, team.id));
    });
    var view = { version: 1, stage: current, sportKey: input.sportKey, gameId: c.fixture.id,
      round: c.fixture.round, date: 'Season Day ' + c.fixture.round * 7, home: input.home,
      teams: teams, players: input.players.map(function (roster) { return players(roster, !!(saved && saved.game && saved.game.version === 3)); }),
      starterIds: ids, starters: input.starters, slots: slots(world), plan: c.plan,
      win: input.win, draw: input.draw, rankingName: state.gameDay.formula.name, pollNumber: before.pollNumber,
      game: saved && saved.game ? engine(saved.game).project(input, saved.game) : null,
      review: saved && saved.review || null };
    // Older posted finals have no stored shortlist. Derive their evidence
    // without writing to the account. Saved reviews always carry their own.
    if (view.stage === 'review' && saved.game.version === 3) view.film = saved.film || shortlist(saved, input);
    return copy(view);
  }
  // During a play the rest of the league is unchanged. Use projections
  // of newly committed events only, including the next unresolved choice.
  function delta(world,state,events,calls) {
    var saved=state.coach, input=saved.game.version === 3 ? null : context(world,state,saved.starterIds).input;
    return {gameId:saved.gameId,stage:stage(saved),events:events,calls:calls,
      game:engine(saved.game).project(input,saved.game,events,calls)};
  }
  // Store rankings as of this round, leaving both earlier Game Day
  // snapshots and the student's last submitted ballot strictly unchanged.
  function history(world, poll, formula, saved) {
    var view = season().scoreHistory(world, poll.segments), round = view.throughRound;
    return [{ round: round, before: saved.forecast.before, predictions: saved.forecast.predictions,
      formula: copy(formula), starterIds: saved.starterIds.slice(), upsetId: null,
      score: math().score(saved.forecast.predictions, view.games), after: day().snapshot(view, poll, round) }];
  }
  // Both normal league mutations and the compact append path submit
  // decisions only. No event, score or player total comes from a client.
  function resolveCall(input, game, action) {
    return action.step === 'batch' ? live().batch(input, game, action) : live().apply(input, game, action);
  }
  function apply(world, state, action) {
    var saved = state.coach, current = stage(saved), base = ['stage', 'step'];
    if (!action || action.stage !== current || current === 'complete') {
      fail('This step is closed. Reload your saved game.');
    }
    if (current === 'pregame' && (action.step === 'draft' || action.step === 'start')) {
      fields(action, base.concat('starterIds'));
      if (!season().validStarters(world, action.starterIds)) fail('Choose one distinct eligible player for each position.');
      var start = context(world, state, action.starterIds);
      state.coach = { version: 4, gameId: start.fixture.id, starterIds: action.starterIds.slice(),
        forecast: start.forecast, game: action.step === 'start' ? live().start(start.input) : null,
        history: [], review: null };
      if (state.coach.game) state.coach.plan = start.frozen;
    } else if (current === 'call' && saved.game.version === 3) {
      saved.game = resolveCall(context(world,state,saved.starterIds).input,saved.game,action);
    } else if (current === 'call' && action.step === 'choose') {
      var adjust = saved.game.version === 2 && saved.game.calls.length >= 8;
      fields(action, base.concat(['index', 'optionId'], adjust ? ['frequency','returnClose'] : []));
      if (action.index !== saved.game.calls.length || typeof action.optionId !== 'string' ||
          !saved.game.pending.options.some(function (o) { return o.id === action.optionId; })) {
        fail('Choose an available play for this call.');
      }
      var play = context(world, state, saved.starterIds);
      saved.game = engine().choose(play.input, saved.game, action.optionId, adjust ? action : undefined);
    } else if (current === 'call' && (action.step === 'continue' || action.step === 'simulate')) {
      fields(action,base.concat(['index','frequency','returnClose']));
      if (action.index !== saved.game.calls.length || saved.game.version !== 2 ||
          (action.step === 'simulate' ? action.frequency !== 0 : !saved.game.awaitingControls || !action.frequency))
        fail('Choose a valid coaching frequency for this checkpoint.');
      saved.game = engine().control(context(world,state,saved.starterIds).input, saved.game, action);
    } else if (current === 'finish' && action.step === 'finish') {
      fields(action, base);
      var final = context(world, state, saved.starterIds);
      state.poll = polls().advance(world, state.poll, 'coach', saved.starterIds,
        { id: final.fixture.id, result: engine(saved.game).result(final.input, saved.game), plan: final.frozen });
      saved.history = history(world, state.poll, state.gameDay.formula, saved);
      // Work only on the official posted result, never on play or sync.
      if (saved.game.version === 3) saved.film = shortlist(saved, final.input);
    } else if (current === 'review' && action.step === 'review' && saved.game.version === 3) {
      fields(action, base.concat(['version', 'gameId', 'recording', 'clipId', 'emphasisId']));
      var film = saved.film || shortlist(saved, context(world, state, saved.starterIds).input);
      var clip = selection(film, action);
      if (!clip || !validFilm(saved, film, world.sportKey)) {
        fail('Open the saved final and choose a practice emphasis for one of its situations.');
      }
      saved.review = Object.assign({}, film, { clipId: clip.id, skill: clip.skill,
        emphasisId: action.emphasisId, minutes: 30 });
      delete saved.film;
    } else if (current === 'review' && action.step === 'review') {
      fields(action, base.concat(['defend', 'reconsider']));
      if (!validReview(saved, action)) fail('Select one call to defend and a different call to reconsider.');
      // These references point into the game's immutable archive of choices,
      // estimates and outcomes. Future meetings never depend on later games.
      saved.review = { defend: action.defend, reconsider: action.reconsider };
    } else fail('Finish the current step first.');
    return state;
  }
  function validate(world, state, coaching) {
    var saved = state.coach;
    if (!saved || [1, 2, 3, 4].indexOf(saved.version) < 0 || !state.gameDay || !state.poll ||
        !season().validStarters(world, saved.starterIds) || !Array.isArray(saved.history)) fail();
    var allowed = ['version', 'gameId', 'starterIds', 'forecast', 'game', 'history', 'review'];
    var filmFields = ['version','gameId','recording','selector','catalog','clips'];
    if (saved.film !== undefined) {
      fields(saved.film, filmFields);
      if (saved.review !== null || !validFilm(saved, saved.film, world.sportKey, true)) fail(
        'The recording and team totals could not be verified. Reload the saved final or contact your instructor.');
      allowed.push('film');
    }
    if (saved.game && saved.game.version !== (saved.version >= 3 ? saved.version - 1 : 1)) fail();
    if (saved.version >= 2 && saved.game) {
      fields(saved.plan, ['statisticId', 'usageAdjustment']);
      allowed.push('plan');
    }
    fields(saved, allowed);
    var c = context(world, state, saved.starterIds);
    if (saved.gameId !== c.fixture.id || !day().same(saved.forecast, c.forecast)) fail();
    if (saved.game !== null) engine(saved.game).validate(c.input, saved.game);
    if (state.poll.checkpoint === 'coach') {
      if (!saved.game || !saved.game.finished || !day().same(saved.history,
          history(world, state.poll, state.gameDay.formula, saved))) fail();
      var part = state.poll.segments[state.poll.segments.length - 1];
      var vector = season().coachedVector(world, c.fixture, engine(saved.game).result(c.input, saved.game));
      var stored = part.games.find(function (g) { return g[1] === 0 || g[2] === 0; });
      if (!day().same(stored, vector) || !day().same(part.starterIds, saved.starterIds) ||
          !day().same(c.frozen, season().planSnapshot(part))) fail();
      if (saved.review !== null) {
        fields(saved.review, saved.review.version === 'film-v1' ?
          filmFields.concat(['clipId','skill','minutes','emphasisId']) : ['defend', 'reconsider']);
        if (!validReview(saved, saved.review, world.sportKey)) fail();
      }
    } else if (saved.history.length || saved.review !== null) fail();
    // Reuse the validated, private inputs for this one locked request only.
    if (coaching && saved.version === 4 && stage(saved) === 'call') coaching.input = c.input;
    return saved;
  }
  function append(input, state, action) {
    if (action.stage !== 'call' || stage(state.coach) !== 'call' || state.coach.game.version !== 3) fail();
    var game = resolveCall(input, state.coach.game, action);
    live().validate(input, game);
    return Object.assign({},state,{coach:Object.assign({},state.coach,{game:game})});
  }
  return { append: append, apply: apply, delta: delta, project: project, validate: validate, complete: complete,
    throughWeek6: throughWeek6, matchup: matchup, broadcast: broadcast, history: history, resolveCall: resolveCall };
}());
if (typeof module !== 'undefined' && module.exports) module.exports = CoachCore;
