/* ASPN Coaches Poll. Private votes and philosophies never enter the student
 * projection. All public choices refer to results already on the record. */
var PollCore = (function () {
  'use strict';
  function season() { return typeof SeasonCore !== 'undefined' ? SeasonCore : require('./Season.gs'); }
  function news() { return typeof SeasonNews !== 'undefined' ? SeasonNews : require('./News.gs'); }
  function copy(v) { return JSON.parse(JSON.stringify(v)); }
  function fail(message) {
    var e = new Error(message || 'The saved Coaches Poll is invalid.');
    e.code = e.leagueCode = 'VALIDATION';
    throw e;
  }
  // Only these checkpoints may advance. A later week can register a voting
  // date, an automatic update using the last ballot, or games without a poll.
  // Existing entries and published results are immutable.
  var CHECKPOINTS = [
    { key: 'opening', round: 9, mode: 'vote' },
    { key: 'nightOff', round: 10, mode: 'automatic' },
    { key: 'upset', round: 11, mode: 'automatic', managed: true },
    { key: 'forecast', round: 12, mode: 'automatic', managed: true },
    { key: 'coach', afterRound: 12, mode: 'automatic', managed: true, coached: true }
  ];
  function roundOf(rule) { return rule.coached ? season().nextStudentFixture(rule.afterRound).round : rule.round; }
  function checkpointIndex(key) { return CHECKPOINTS.findIndex(function (rule) { return rule.key === key; }); }
  function nextRound(saved) {
    var rule = CHECKPOINTS[saved ? checkpointIndex(saved.checkpoint) + 1 : 0];
    if (!rule) fail('No further simulation is scheduled.');
    return roundOf(rule);
  }
  function complete(saved) {
    var first = saved && saved.editions && saved.editions[0];
    return !!(first && first.checkpoint === 'opening' && first.ballot && first.ballot.confirmed === true && first.ballot.evidence);
  }
  // Only v1 could publish a second student ballot. Comparing vote orders
  // alone would mistake an unchanged second vote for an automatic carry.
  function voteNumber(saved, edition) {
    return saved.schemaVersion === 1 && edition.round >= 12 ? checkpointIndex('forecast') + 1 : 1;
  }
  function forTeam(games, id) {
    return games.filter(function (g) { return g.homeId === id || g.awayId === id; });
  }
  function opponent(g, id) { return g.homeId === id ? g.awayId : g.homeId; }
  function margin(g, id) { return g.homeId === id ? g.homeScore - g.awayScore : g.awayScore - g.homeScore; }
  function percentage(record) { return record.played ? (record.wins + record.draws / 2) / record.played : null; }
  function record(games, id) {
    var r = { wins: 0, draws: 0, losses: 0, played: games.length, for: 0, against: 0 };
    games.forEach(function (g) {
      var diff = margin(g, id);
      r[diff > 0 ? 'wins' : diff < 0 ? 'losses' : 'draws']++;
      r.for += g.homeId === id ? g.homeScore : g.awayScore;
      r.against += g.homeId === id ? g.awayScore : g.homeScore;
    });
    return r;
  }
  // Pool opportunities. An opponent contributes once for each meeting (or
  // each win), with EVERY direct result removed from every contribution.
  // A full round robin would count both sides of every remaining game equally.
  function pool(games, id, winsOnly) {
    var result = { wins: 0, draws: 0, played: 0, opponents: [] };
    forTeam(games, id).forEach(function (g) {
      if (winsOnly && margin(g, id) <= 0) return;
      var other = opponent(g, id);
      var row = result.opponents.find(function (r) { return r.teamId === other; });
      if (!row) {
        var excluded = [], remaining = forTeam(games, other).filter(function (match) {
          if (opponent(match, other) !== id) return true;
          excluded.push(match.id);
          return false;
        });
        var r = record(remaining, other);
        row = { teamId: other, count: 0, wins: r.wins, draws: r.draws, played: r.played, excluded: excluded };
        result.opponents.push(row);
      }
      row.count++;
      result.wins += row.wins;
      result.draws += row.draws;
      result.played += row.played;
    });
    result.value = percentage(result);
    return result;
  }
  function standings(teams, games, sport) {
    var soccer = /soccer$/.test(sport);
    var table = teams.map(function (t) {
      var r = record(forTeam(games, t.id), t.id);
      return Object.assign(r, { teamId: t.id, name: t.name, winPct: percentage(r),
        points: soccer ? r.wins * 3 + r.draws : r.wins * 2 + r.draws,
        sos: pool(games, t.id, false), qow: pool(games, t.id, true) });
    });
    table.sort(function (a, b) {
      return (soccer ? b.points - a.points : b.winPct - a.winPct) ||
        (b.for - b.against) - (a.for - a.against) || a.teamId.localeCompare(b.teamId);
    });
    table.forEach(function (r, i) { r.rank = i + 1; });
    return table;
  }
  function standingsRule(sport) {
    var unit = /soccer$/.test(sport) ? 'goal' : /volleyball$/.test(sport) ? 'set' :
      /^(baseball|softball)$/.test(sport) ? 'run' : 'point';
    return (unit === 'goal' ? 'Three points for a win, one for a draw, zero for a loss.' :
      'Teams are ordered by winning percentage.') + ' Ties break by ' + unit + ' difference, then team ID.';
  }
  function pct(n) { return (n * 100).toFixed(1) + '%'; }
  function recordText(r) { return r.wins + '–' + r.losses + (r.draws ? '–' + r.draws : ''); }
  function calculation(r) {
    return (r.draws ? '(' + r.wins + ' + ½ × ' + r.draws + ')' : String(r.wins)) + ' ÷ ' +
      r.played + ' = ' + pct(percentage(r));
  }
  function choices(table, games) {
    var evidence = [];
    table.forEach(function (r) {
      var id = r.teamId, own = forTeam(games, id), recent = record(own.slice(-3), id);
      function offer(key, label, detail) {
        evidence.push({ id: id + ':' + key, teamId: id, label: label, detail: detail });
      }
      offer('record', 'Overall record', recordText(r) + ': ' + calculation(r));
      if (r.sos.value !== null) offer('sos', 'Strength of schedule', calculation(r.sos));
      if (r.qow.value !== null) offer('qow', 'Quality of wins', calculation(r.qow));
      offer('recent', 'Last ' + recent.played, recordText(recent) + ': ' + calculation(recent));
      own.slice().reverse().forEach(function (g) {
        var other = table.find(function (t) { return t.teamId === opponent(g, id); });
        var diff = margin(g, id), home = g.homeId === id;
        offer(g.id, 'vs. ' + other.name, (diff > 0 ? 'W ' : diff < 0 ? 'L ' : 'D ') +
          (home ? g.homeScore : g.awayScore) + '–' + (home ? g.awayScore : g.homeScore) + ' · ' + g.date);
      });
    });
    return evidence;
  }
  // Each league draws a different set of persistent emphases. Each coach
  // compares two teams at a time. No shared team rating or training model.
  function hash(text) {
    var h = 2166136261;
    for (var i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0;
    return h;
  }
  function philosophies(seed, ids, profileVersion) {
    var styles = ['record', 'schedule', 'wins', 'series', 'form'];
    styles.sort(function (a, b) { return hash(seed + '|style|' + a) - hash(seed + '|style|' + b); });
    // New leagues give different coaches a persistent emphasis on schedule,
    // strength of defeated opponents and margin. The fourth emphasis varies
    // by league. The old style order and weights remain reproducible.
    if (profileVersion === 1) {
      styles = ['schedule','wins','margin'].concat(styles.filter(function (k) { return k !== 'schedule' && k !== 'wins'; }));
    }
    return ids.filter(function (id) { return id !== 'student'; }).map(function (id, i) {
      var weights = {};
      styles.forEach(function (style, j) {
        weights[style] = (i === j ? (profileVersion === 1 ? 10 : 7) : 1) + hash(seed + '|' + id + '|' + style) % 3;
      });
      return { teamId: id, weights: weights };
    });
  }
  function coachOrder(coach, table, games) {
    var w = coach.weights;
    function compare(a, b) { return a === null || b === null ? 0 : Math.sign(a - b); }
    var choices = table.map(function (r) {
      var own = forTeam(games, r.teamId);
      var recent = percentage(record(own.slice(-3), r.teamId));
      var ahead = 0, tied = 0;
      table.forEach(function (other) {
        if (other === r) return;
        var series = record(forTeam(own, other.teamId), r.teamId);
        var last = record(forTeam(games, other.teamId).slice(-3), other.teamId);
        var preference = w.record * compare(r.winPct, other.winPct) +
          w.schedule * compare(r.sos.value, other.sos.value) + w.wins * compare(r.qow.value, other.qow.value) +
          w.series * compare(series.wins, series.losses) + w.form * compare(recent, percentage(last));
        if (w.margin) preference += w.margin * compare((r.for-r.against)/r.played, (other.for-other.against)/other.played);
        if (preference > 0) ahead++;
        if (preference === 0) tied++;
      });
      return { id: r.teamId, ahead: ahead, tied: tied, standing: r.rank };
    });
    // Pairwise preferences can cycle. Resolve by comparisons won, then
    // comparisons tied, then the recorded standings.
    return choices.sort(function (a, b) {
      return b.ahead - a.ahead || b.tied - a.tied || a.standing - b.standing;
    }).map(function (row) { return row.id; });
  }
  function tally(table, votes, previous) {
    var size = table.length;
    var ranked = table.map(function (r) {
      var counts = Array(size).fill(0), points = 0;
      votes.forEach(function (vote) {
        var index = vote.order.indexOf(r.teamId);
        counts[index]++;
        points += size - index;
      });
      return { teamId: r.teamId, points: points, firstPlaceVotes: counts[0], counts: counts,
        wins: r.wins, losses: r.losses, draws: r.draws, winPct: r.winPct, sos: r.sos.value, qow: r.qow.value };
    });
    ranked.sort(function (a, b) {
      if (a.points !== b.points) return b.points - a.points;
      for (var i = 0; i < size; i++) {
        if (a.counts[i] !== b.counts[i]) return b.counts[i] - a.counts[i];
      }
      return a.teamId.localeCompare(b.teamId);
    });
    ranked.forEach(function (row, i) {
      delete row.counts;
      row.rank = i + 1;
      row.movement = previous ? previous.rankings.find(function (r) { return row.teamId === r.teamId; }).rank - row.rank : null;
    });
    return ranked;
  }
  function publish(league, saved, view) {
    var votes = [{ teamId: 'student', order: saved.ballot.order.slice() }];
    philosophies(league.season.seed, saved.teamIds, league.season.profileVersion).forEach(function (coach) {
      votes.push({ teamId: coach.teamId, order: coachOrder(coach, view.standings, view.games) });
    });
    var count = saved.editions.length;
    saved.editions.push({ number: count + 1, checkpoint: saved.checkpoint, round: view.throughRound,
      ballot: copy(saved.ballot), votes: votes, places: view.standings.map(function (r) { return r.teamId; }),
      rankings: tally(view.standings, votes, saved.editions[count - 1]) });
  }
  // Later checkpoints have a different owner. A round may contain only
  // other clubs or exactly one recorded student fixture. Do not register a
  // general advance action that could bypass the choice of game mode.
  function fixtureRule(round, segments) {
    if (!Number.isInteger(round) || round < 14 || round > 30) fail();
    var fixture = season().nextStudentFixture(round - 1, segments);
    return { key: 'fixture' + round, round: round, mode: 'automatic',
      managed: fixture.round === round, coached: fixture.round === round, afterRound: round - 1 };
  }
  function publishRound(league, saved, starterIds, coached) {
    var round = saved.segments[saved.segments.length - 1].throughRound + 1;
    var rule = fixtureRule(round, saved.segments);
    if (rule.managed !== !!starterIds || rule.coached !== !!coached || !complete(saved)) fail();
    var segment = season().playSegment(league, saved.segments, round, starterIds, coached);
    var next = Object.assign({}, saved, { checkpoint: rule.key, segments: saved.segments.concat(segment),
      editions: saved.editions.slice() });
    var view = season().scoreHistory(league, next.segments);
    view.standings = standings(view.teams, view.games, view.sportKey);
    publish(league, next, view);
    return next;
  }
  function facts(league, saved) {
    var view = season().extendedHistory(league, saved.segments);
    view.standings = standings(view.teams, view.games, view.sportKey);
    view.evidence = choices(view.standings, view.games);
    return view;
  }
  function validOrder(ids, order, required) {
    return Array.isArray(order) && (required ? order.length === ids.length : order.length <= ids.length) &&
      order.every(function (id, index) { return ids.indexOf(id) >= 0 && index === order.indexOf(id); });
  }
  function advance(league, saved, checkpoint, starterIds, coached) {
    var step = checkpointIndex(checkpoint), current = saved ? checkpointIndex(saved.checkpoint) : -1;
    if (step < 0) fail('Choose a scheduled poll checkpoint.');
    if (saved) validate(saved);
    if (step <= current) return copy(saved);
    if (step !== current + 1 || saved && !(saved.ballot && saved.ballot.confirmed)) fail('Submit your ballot before advancing.');
    if (!league.season || !league.season.decision || !league.season.decision.confirmed) fail('Confirm your playing-time decision first.');
    var rule = CHECKPOINTS[step];
    if (!!rule.managed !== Array.isArray(starterIds)) fail('Use Game Day for managed games.');
    if (!!rule.coached !== !!coached) fail('Finish the coached game before recording this round.');
    var next = saved ? copy(saved) : { schemaVersion: 1, modelVersion: 1,
      teamIds: ['student'].concat(league.opponents.map(function (t) { return t.id; })), segments: [], editions: [] };
    next.checkpoint = checkpoint;
    if (checkpoint === 'forecast') next.schemaVersion = 2;
    next.segments.push(season().playSegment(league, next.segments, roundOf(rule), starterIds, coached));
    if (rule.mode === 'vote') next.ballot = null;
    if (rule.mode === 'automatic') publish(league, next, facts(league, next));
    if (checkpoint === 'upset' && league.season.profileVersion === 1) season().scheduleNext(league, next);
    return validate(next);
  }
  function save(league, saved, order, evidenceId, confirmed) {
    if (!saved) fail('Enter the Coaches Poll to start voting.');
    validate(saved);
    if (typeof confirmed !== 'boolean' || !validOrder(saved.teamIds, order, confirmed)) {
      fail('Rank each team exactly once, including your own.');
    }
    if (saved.ballot && saved.ballot.confirmed) {
      if (confirmed && evidenceId === saved.ballot.evidence.id &&
          JSON.stringify(saved.ballot.order) === JSON.stringify(order)) return copy(saved);
      fail('This ballot has been submitted. Its ranking and evidence are preserved.');
    }
    if (CHECKPOINTS[checkpointIndex(saved.checkpoint)].mode !== 'vote') fail('Voting is closed for this edition.');
    var view = facts(league, saved), evidence = null;
    if (evidenceId !== null) {
      evidence = view.evidence.find(function (x) { return x.id === evidenceId && x.teamId === order[0]; });
      if (!evidence) fail('Select an available statistic or result for the team you ranked first.');
    }
    if (confirmed && !evidence) fail('Choose evidence for your number one team before submitting.');
    var next = copy(saved);
    next.ballot = { order: order.slice(), evidence: evidence, confirmed: confirmed };
    if (confirmed) publish(league, next, view);
    return validate(next);
  }
  function same(actual, expected) {
    if (actual === expected) return true;
    if (!actual || !expected || typeof actual !== 'object' || typeof expected !== 'object' ||
        Array.isArray(actual) !== Array.isArray(expected)) return false;
    var keys = Object.keys(expected);
    return keys.length === Object.keys(actual).length && keys.every(function (k) {
      return Object.prototype.hasOwnProperty.call(actual, k) && same(actual[k], expected[k]);
    });
  }
  function checkBallot(ids, b, options) {
    if (!b || typeof b.confirmed !== 'boolean' || !validOrder(ids, b.order, b.confirmed) ||
        Object.keys(b).length !== 3 || b.confirmed && !b.evidence) fail();
    if (b.evidence !== null) {
      var e = b.evidence;
      if (!e || !b.order.length || e.teamId !== b.order[0] || typeof e.id !== 'string' ||
          typeof e.label !== 'string' || typeof e.detail !== 'string' || Object.keys(e).length !== 4 ||
          options && !options.some(function (entry) {
            if (same(e, entry)) return true;
            // An older separator is the only presentation variation allowed.
            return /:(record|recent)$/.test(e.id) && same(e, Object.assign({}, entry, {
              detail: entry.detail.replace(': ', ' · ')
            }));
          })) fail();
    }
  }
  // Read validation can reconcile an archive using its stored ballots and
  // final scores alone. Never regenerate a historical coach's vote.
  function validate(saved, league) {
    if (!saved || [1, 2].indexOf(saved.schemaVersion) < 0 || saved.modelVersion !== 1 ||
        !Array.isArray(saved.teamIds) || saved.teamIds.length !== 5 || saved.teamIds[0] !== 'student' ||
        !validOrder(saved.teamIds, saved.teamIds, true) || !Array.isArray(saved.editions)) fail();
    var ids = saved.teamIds, current = checkpointIndex(saved.checkpoint);
    if (/^fixture(1[4-9]|2[0-9]|30)$/.test(saved.checkpoint)) {
      current = CHECKPOINTS.length + Number(saved.checkpoint.slice(7)) - 14;
    }
    if (current < 0 || !Array.isArray(saved.segments) || saved.segments.length !== current + 1) fail();
    if (saved.schemaVersion === 2 && current < checkpointIndex('forecast') ||
        saved.legacyDraft !== undefined && saved.schemaVersion !== 2) fail();
    season().validateSegments(saved.segments, league);
    var history;
    if (league) {
      history = season().scoreHistory(league, saved.segments);
      if (!same(ids, history.teams.map(function (t) { return t.id; }))) fail();
    }
    var count = 0, active = null;
    saved.segments.forEach(function (part, i) {
      var rule = CHECKPOINTS[i] || fixtureRule(14 + i - CHECKPOINTS.length, saved.segments);
      var round = rule.round || roundOf(rule);
      // New openings persist the lineup reviewed for Games 6–7. Earlier
      // openings have no starterIds and retain the season's original slots.
      var hasLineup = !!rule.managed || rule.key === 'opening' && part.engineVersion === 2;
      if (part.throughRound !== round || hasLineup !== Array.isArray(part.starterIds) ||
          !!rule.coached !== !!part.coachedGameId) fail();
      var games, table;
      if (history) {
        games = history.games.filter(function (g) { return g.round <= round; });
        table = standings(history.teams, games, history.sportKey);
      }
      var edition = saved.editions[count];
      if (rule.key === 'forecast' && saved.legacyDraft !== undefined) {
        checkBallot(ids, saved.legacyDraft, history && choices(table, games));
        if (saved.legacyDraft.confirmed) fail();
      }
      if (rule.mode === 'vote' || rule.key === 'forecast' && saved.schemaVersion === 1) {
        active = edition ? edition.ballot : saved.ballot;
        if (!edition && i !== current) fail();
        if (active !== null) checkBallot(ids, active, history && choices(table, games));
        if (!edition && !(active && active.confirmed)) return;
      }
      if (rule.mode === 'hold') return;
      if (!edition || edition.number !== count + 1 || edition.checkpoint !== rule.key || edition.round !== round ||
          !active || !active.confirmed || !same(edition.ballot, active) ||
          !Array.isArray(edition.votes) || edition.votes.length !== ids.length ||
          !Array.isArray(edition.rankings) || edition.rankings.length !== ids.length ||
          !edition.votes.every(function (v, j) {
            return v && v.teamId === ids[j] && validOrder(ids, v.order, true);
          }) || !same(edition.votes[0].order, active.order)) fail();
      if (history && (!same(edition.places, table.map(function (r) { return r.teamId; })) ||
          !same(edition.rankings, tally(table, edition.votes, saved.editions[count - 1])))) fail();
      count++;
    });
    if (saved.editions.length !== count || !same(saved.ballot, active)) fail();
    return saved;
  }
  // A legacy student could stop after both finals, before voting. Normalize
  // only that unpublished checkpoint, on a copy of the validated archive.
  // Earlier published votes, the historical draft and all scores stay exact.
  function standingVote(league, saved) {
    if (saved.checkpoint !== 'forecast' || saved.schemaVersion !== 1 || saved.editions.length !== checkpointIndex('forecast')) return saved;
    var next = copy(saved);
    if (next.ballot) next.legacyDraft = next.ballot;
    next.schemaVersion = 2;
    next.ballot = copy(next.editions[0].ballot);
    publish(league, next, facts(league, next));
    return validate(next, league);
  }
  // Each reset or relock restores the corresponding already-published
  // checkpoint and its actual ballot, without recasting a vote.
  function through(saved, key) {
    var count = checkpointIndex(key) + 1;
    if (['opening', 'nightOff', 'forecast'].indexOf(key) < 0 || !saved.editions[count - 1] ||
        saved.editions[count - 1].checkpoint !== key) fail();
    var prior = Object.assign({}, saved, { checkpoint: key, segments: saved.segments.slice(0, count),
      editions: saved.editions.slice(0, count), ballot: copy(saved.editions[count - 1].ballot) });
    if (key !== 'forecast') {
      prior.schemaVersion = 1;
      delete prior.legacyDraft;
    }
    return prior;
  }
  function project(league, saved, history) {
    if (!saved) return null;
    validate(saved);
    var view = facts(league, saved);
    var editions = saved.editions.map(function (e) {
      var entry = { number: e.number, checkpoint: e.checkpoint, round: e.round,
        ballot: copy(e.ballot), rankings: copy(e.rankings) };
      var source = voteNumber(saved, e);
      if (source !== e.number) entry.carriedFrom = source;
      return entry;
    });
    return { schemaVersion: 1, sportKey: view.sportKey, checkpoint: saved.checkpoint,
      completedGames: view.completedGames, throughRound: view.throughRound, teams: view.teams,
      schedule: view.schedule, games: view.games.slice(league.season.games.length),
      standings: view.standings, standingsRule: standingsRule(view.sportKey), evidence: view.evidence,
      ballot: copy(saved.ballot), editions: editions, impact: season().usageHistory(view, saved.segments[0]),
      media: history && history.length ? news().gameDayEdition(view, history, saved.editions) : news().pollEdition(view, saved.editions) };
  }
  return { through: through, nextRound: nextRound, advance: advance, save: save, project: project, complete: complete, validate: validate,
    standingVote: standingVote, voteNumber: voteNumber, standings: standings, tally: tally, philosophies: philosophies,
    publishRound: publishRound, standingsRule: standingsRule };
}());
if (typeof module !== 'undefined' && module.exports) module.exports = PollCore;
