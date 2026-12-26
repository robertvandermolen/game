/* Pure, shared display and selection rules for recorded performances.
 * The server supplies role eligibility, observations and rate denominators.
 * No player identity, preferred direction or result enters the ordering. */
var PerformanceOptions = (function () {
  'use strict';
  var roles = {
    basketball:{
      PG:'assists turnovers points rate:assists:minutes rate:astTo rate:fgm:fga rebounds steals',
      SG:'points rate:efgPct assists turnovers rate:points:minutes rate:threePm:threePa rebounds steals',
      SF:'points rebounds assists turnovers rate:points:minutes rate:fgm:fga steals',
      PF:'rebounds offensiveRebounds points blocks rate:rebounds:minutes rate:fgm:fga turnovers',
      C:'rebounds blocks points rate:rebounds:minutes rate:fgm:fga turnovers offensiveRebounds'
    },
    soccer:{
      GK:'saves goalsAllowed rate:saves:shotsFaced rate:goalsAllowed90 shotsFaced cleanSheets',
      DEF:'tacklesWon interceptions clearances rate:passPct rate:tacklesWonPct rate:interceptions90 rate:clearances90',
      MID:'keyPasses assists rate:passPct tacklesWon interceptions rate:keyPasses90 shots',
      FWD:'goals shots shotsOnTarget assists rate:goals90 rate:shotsOnTarget:shots keyPasses rate:goals:shots'
    },
    volleyball:{
      S:'assists rate:assists:sets digs aces serviceErrors rate:digs:sets',
      OH:'kills rate:hitting:attacks digs rate:kills:sets receptionErrors blocks aces',
      OPP:'kills blocks rate:hitting:attacks rate:kills:sets attackErrors digs aces',
      MB:'blocks rate:blocks:sets kills rate:hitting:attacks attackErrors rate:kills:sets',
      L:'digs rate:digs:sets receptions receptionErrors rate:receptionErrorPct rate:receptions:sets'
    },
    football:{
      QB:'passYards rate:passCompletions:passAttempts passTd interceptionsThrown rate:passYards:passAttempts passAttempts',
      RB:'rushYards rate:rushYards:rushAttempts rushAttempts rushTd receptions receivingYards rate:catchPct',
      WR:'receivingYards receptions targets rate:catchPct rate:yardsTarget receivingTd',
      TE:'receptions receivingYards rate:receivingYards:receptions rate:catchPct targets receivingTd',
      OL:'sacksAllowed rate:sacksAllowedPct passBlockSnaps snaps',
      DL:'tackles sacks rate:tackles100 rate:sacks100 snaps',
      LB:'tackles rate:tackles100 sacks interceptions rate:sacks100 snaps',
      DB:'tackles rate:tackles100 interceptions snaps',
      K:'fgMade rate:fgMade:fgAttempts fgAttempts extraPoints rate:xpPct',
      P:'punts rate:puntYards:punts inside20 rate:inside20Pct puntYards'
    },
    diamond:{
      P:'strikeouts earnedRuns rate:era rate:whip rate:pitchingKRate walksAllowed hitsAllowed rate:strikeouts:innings',
      C:'hits rate:onBase rate:ops runnersCaught rate:caughtStealingPct putouts walks battingStrikeouts',
      IF:'hits rate:onBase rate:ops fieldingAssists rate:fieldingPct walks battingStrikeouts rate:slugging',
      OF:'hits rate:slugging rate:ops rate:onBase putouts steals walks battingStrikeouts'
    }
  };
  function select(sport, players, statistics, minimum) {
    var family = (sport || '').replace(/^(mens|womens)-/, '');
    var position = players[0].position;
    var priority = ((roles[family] || roles.diamond)[position] || '').split(' ');
    var candidates = [];
    statistics.forEach(function (s) {
      if (s.positions.indexOf(position) < 0) return;
      var samples = players.map(function (p) { return p.analyses[s.id]; });
      if (samples.some(function (a) { return !a || a.n < minimum; })) return;
      // Per-game counts duplicate the raw dots. Per-90 replaces the same
      // numerator per minute when the catalog offers both.
      var duplicate = /^rate:(\w+):gp$/.exec(s.id);
      if (duplicate && players[0].analyses[duplicate[1]]) return;
      if (family === 'soccer' && /:minutes$/.test(s.id) && players[0].analyses[s.id.replace(':minutes','90')]) return;
      var values = [], n = Infinity;
      for (var i = 0; i < samples.length; i++) {
        var a = samples[i], valid = 0;
        for (var j = 0; j < a.values.length; j++) {
          if (!Number.isFinite(a.values[j])) continue;
          if (s.kind === 'rate' && (!a.opportunities || !(a.opportunities[j] > 0) ||
              (a.atBats || s.id === 'rate:ops') && !(a.atBats && a.atBats[j] > 0))) return;
          values.push(a.values[j]);
          valid++;
        }
        if (valid < minimum) return;
        n = Math.min(n,valid);
      }
      // A flat line for one player is evidence. Two identical flat lines
      // belong in the full logs, where zero remains distinct from absence.
      if (values.every(function (v) { return v === values[0]; })) return;
      var order = priority.indexOf(s.id);
      candidates.push({id:s.id, n:n, order:order < 0 ? priority.length : order});
    });
    candidates.sort(function (a,b) {
      return Number(b.n >= 3) - Number(a.n >= 3) || a.order-b.order || b.n-a.n || a.id.localeCompare(b.id);
    });
    var ids = candidates.map(function (item) { return item.id; });
    return {statisticIds:ids, primaryStatisticIds:ids.slice(0,6)};
  }
  return {select:select};
}());
if (typeof globalThis !== 'undefined') globalThis.PerformanceOptions = PerformanceOptions;
if (typeof module !== 'undefined' && module.exports) module.exports = PerformanceOptions;
