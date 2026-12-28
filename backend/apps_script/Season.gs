/* Permanent season domain, versioned sport adapters and statistical analysis.
 * Pure functions only. Completed events are stored; no future result is generated.
 */
var SeasonCore = (function () {
  'use strict';
  var VERSION = 1;
  var GAME_DAY_VERSION = 2;
  function copy(v) { return JSON.parse(JSON.stringify(v)); }
  function family(s) { return s.replace(/^(mens|womens)-/, ''); }
  function fail(message) { var e = new Error(message); e.code = e.leagueCode = 'VALIDATION'; throw e; }
  function rules() { if (typeof Week2Core !== 'undefined') return Week2Core; return require('./Week2.gs'); }
  function options() { return typeof PerformanceOptions !== 'undefined' ? PerformanceOptions : require('../../site/assets/performance-options.js'); }
  function newsRules() { if (typeof SeasonNews !== 'undefined') return SeasonNews; return require('./News.gs'); }
  function rng(seed) {
    var h = 2166136261;
    for (var i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619) >>> 0;
    return function () { h = (h + 0x6D2B79F5) >>> 0; var t = Math.imul(h ^ h >>> 15, 1 | h); t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  function integer(r, a, b) { return a + Math.floor(r() * (b - a + 1)); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function sum(a) { return a.reduce(function (t,v) { return t+v; },0); }
  function binomial(r,n,p) { var v=0; for(var i=0;i<n;i++) if(r()<clamp(p,0,1))v++; return v; }
  function shuffle(a,r) { a=a.slice(); for(var i=a.length-1;i>0;i--){var j=integer(r,0,i),v=a[i];a[i]=a[j];a[j]=v;}return a; }
  function ratio(p,key,den,fallback) { var s=p.stats||{}; return typeof s[key]==='number' && s[den]>0 ? s[key]/s[den] : fallback; }
  // Allocation is opportunity-weighted, never a public combined player rating.
  function weighted(r,players,weight) {
    if(!players.length)return null; var weights=players.map(function(p){return Math.max(0,weight(p)||0);}),total=sum(weights);
    if(!total)return players[integer(r,0,players.length-1)];var v=r()*total;
    for(var i=0;i<players.length;i++){v-=weights[i];if(v<0)return players[i];}return players[players.length-1];
  }
  function assign(r,players,total,weight,callback) { for(var i=0;i<total;i++){var p=weighted(r,players,weight);if(p)callback(p);} }
  var KEYS = {
    basketball:{all:['gp','minutes','points','rebounds','assists','steals','blocks','turnovers','fgm','fga','threePm','threePa','ftm','fta','offensiveRebounds','defensiveRebounds']},
    soccer:{all:['gp','minutes','goals','assists','shots','shotsOnTarget','saves','goalsAllowed','cleanSheets','shotsFaced']},
    volleyball:{all:['gp','sets','kills','attackErrors','attacks','assists','aces','digs','blocks','serviceErrors']},
    football:{QB:['gp','snaps','passCompletions','passAttempts','passYards','passTd','interceptionsThrown','rushAttempts','rushYards','rushTd'],RB:['gp','snaps','rushAttempts','rushYards','rushTd','receptions','receivingYards','receivingTd'],WR:['gp','snaps','receptions','receivingYards','receivingTd'],TE:['gp','snaps','receptions','receivingYards','receivingTd'],OL:['gp','snaps','sacksAllowed'],DL:['gp','snaps','tackles','sacks'],LB:['gp','snaps','tackles','sacks','interceptions'],DB:['gp','snaps','tackles','interceptions'],K:['gp','snaps','fgMade','fgAttempts','extraPoints','extraPointAttempts'],P:['gp','snaps','punts','puntYards']},
    baseball:{P:['gp','outs','earnedRuns','strikeouts','hitsAllowed','walksAllowed'],all:['gp','plateAppearances','ab','hits','doubles','triples','hr','rbi','walks','runs','hbp','sacFlies']},
    softball:{P:['gp','outs','earnedRuns','strikeouts','hitsAllowed','walksAllowed','plateAppearances','ab','hits','doubles','triples','hr','rbi','walks','runs','hbp','sacFlies'],all:['gp','plateAppearances','ab','hits','doubles','triples','hr','rbi','walks','runs','hbp','sacFlies']}
  };
  function statKeys(sport, position, coached, statsVersion) {
    var f = family(sport), k = KEYS[f], keys = k[position] || k.all;
    // Never reinterpret an earlier vector or fill its missing history with
    // zero. A version belongs to a game, including when histories are joined.
    if (coached && statsVersion === 4) {
      // The continuous game observes additional outcomes. Older vectors use
      // their original column order and do not acquire inferred observations.
      var full = statKeys(sport,position,false,2);
      if (f === 'basketball') return full.concat(['fouls','travels','doubleDribbles','charges','shotClockViolations','outOfBounds','heldBalls']);
      if (f === 'volleyball') return Array.from(new Set(full.concat(['receptions','receptionErrors','ballHandlingErrors','netViolations','rotationFaults','footFaults','serves'])));
      if (f === 'soccer') return position === 'GK' ? full : Array.from(new Set(full.concat(['ownGoals','fouls','yellowCards','redCards','offsides','corners','blockedShots','tackles','interceptions','clearances'])));
      if (f === 'football') {
        var extra = {RB:['fumbles','puntReturns','puntReturnYards','kickReturns','kickReturnYards'],K:['kickoffs']}[position] || [];
        if (['LB','DL','DB'].includes(position)) extra = ['returnYards','defensiveTd','recoveries','blockedKicks','safeties','defensiveTries','interceptions','sacks'];
        return Array.from(new Set(full.concat(extra,['penalties','penaltyYards'])));
      }
      full=full.filter(function(k){return !['hbp','sacFlies','sacHits','caughtStealing','steals','stealsAllowed','runnersCaught'].includes(k);});
      if (position === 'P') return full.concat(['pitches','wildPitches','putouts','fieldingAssists','errors']);
      return position === 'C' ? full.concat(['passedBalls']) : full;
    }
    if (statsVersion === 2 || coached && statsVersion === 3) {
      if (f === 'soccer' && position !== 'GK') {
        keys = keys.concat(['passAttempts','passCompletions','keyPasses']);
        if (position !== 'FWD') keys = keys.concat(['tackles','tacklesWon','interceptions']);
        if (position === 'DEF') keys = keys.concat(['clearances']);
      } else if (f === 'volleyball' && ['L','OH','OPP'].indexOf(position) >= 0) {
        keys = keys.concat(['receptions','receptionErrors']);
      } else if (f === 'football') {
        if (['RB','WR','TE'].indexOf(position) >= 0) keys = keys.concat(['targets']);
        if (position === 'OL') keys = keys.concat(['passBlockSnaps']);
        if (position === 'P') keys = keys.concat(['inside20']);
      } else if (f === 'baseball' || f === 'softball') {
        if (position === 'P') keys = keys.concat(['battersFaced','unearnedRuns']);
        if (position !== 'P' || f === 'softball') keys = keys.concat(['battingStrikeouts','steals','caughtStealing','sacHits']);
        if (position !== 'P') keys = keys.concat(['putouts','fieldingAssists','errors']);
        if (position === 'C') keys = keys.concat(['stealsAllowed','runnersCaught']);
      }
      // An unmodeled play is not a measured zero. Exclude its inputs from
      // the coached box and all pooled rates, retaining every legacy vector.
      if (coached) {
        var unsupported = {
          basketball:statsVersion===3 ? ['blocks'] : ['ftm','fta','blocks','offensiveRebounds'],
          football:statsVersion===3 ? ['sacks','sacksAllowed'] : ['sacks','sacksAllowed','interceptions','interceptionsThrown'],
          baseball:['errors','unearnedRuns','hbp','sacFlies'],
          softball:['errors','unearnedRuns','hbp','sacFlies']
        }[f] || [];
        if (f === 'football' && position === 'QB') unsupported = unsupported.concat(['rushAttempts','rushYards','rushTd']);
        if (f === 'football' && position === 'RB') unsupported = unsupported.concat(['targets','receptions','receivingYards','receivingTd']);
        keys = keys.filter(function (key) { return unsupported.indexOf(key) < 0; });
      }
    } else if (coached && (sport === 'softball' || sport === 'baseball' && position !== 'P')) {
      keys = keys.concat(['steals', 'sacHits']);
    }
    return keys;
  }
  function empty(sport, p, coached, statsVersion) {
    var out = {};
    statKeys(sport, p.position, coached, statsVersion).forEach(function (k) { out[k] = 0; });
    return out;
  }
  function unit(sport,position) {var f=family(sport);return f==='basketball'||f==='soccer'?{key:'minutes',label:'Minutes'}:f==='volleyball'?{key:'sets',label:'Sets played'}:f==='football'?{key:'snaps',label:'Snaps'}:position==='P'?{key:'outs',label:'Pitching outs'}:{key:'plateAppearances',label:'Plate appearances'};}
  function totals(rows) {var t={};rows.forEach(function(row){Object.keys(row.stats).forEach(function(k){if(k!=='gp')t[k]=(t[k]||0)+row.stats[k];});});return t;}
  // External Week 14 games persist team summaries only. Start those totals
  // with the measured keys of a freshly simulated v2 box, just as encode()
  // and decode() do for North. A game without a reception error is observed
  // even when the event allocator never needed to set a player's error key.
  function regionalTotals(sport, rows) {
    var result = totals(rows), roles = {};
    rows.forEach(function (row) {
      var position = row.player.position;
      if (roles[position]) return;
      roles[position] = true;
      statKeys(sport,position,false,2).forEach(function (key) {
        if (key !== 'gp' && result[key] === undefined) result[key] = 0;
      });
    });
    return result;
  }
  // Compact integer vectors retain exact completed statistics. Older v1
  // records used number arrays; both encodings are accepted indefinitely.
  // A v2 vector packs two small counts per code unit. Single larger values
  // remain exact. This leaves room for full recruiting activity, both plans
  // and an original evidence snapshot for expanded football rosters.
  function numbers(vector, version) {
    if (version === 4) return vector;
    var data = vector.length === 1 && typeof vector[0] === 'string' ?
      Array.from(vector[0]).map(function (c) { return c.charCodeAt(0) - 256; }) : vector;
    if (version !== 2 && version !== 3) return data;
    var out = [];
    for (var i = 0; i < data.length; i++) {
      var n = data[i];
      if (n === 32768) out.push(data[++i]);
      else if (n >= 16384 && n < 32768) out.push(Math.floor((n - 16384)/128), n % 128);
      else out.push(n);
    }
    return out;
  }
  function packedNumbers(vector, version) {
    if (version === 4 && vector.every(Number.isSafeInteger)) return vector;
    if (!vector.every(function (v) { return Number.isInteger(v) && v >= 0 && v < 54000; }))
      fail('A completed statistic exceeds the season encoding limit.');
    var data = [];
    for (var i = 0; i < vector.length; i++) {
      var n = vector[i];
      if ((version === 2 || version === 3) && n < 128 && vector[i+1] < 128) data.push(16384 + 128*n + vector[++i]);
      else {
        if ((version === 2 || version === 3) && n >= 16384) data.push(32768);
        data.push(n);
      }
    }
    return [data.map(function (v) { return String.fromCharCode(v+256); }).join('')];
  }
  function encode(sport, roster, rows, coached, statsVersion) {
    return rows.filter(function (row) { return row.stats.gp > 0; }).map(function (row) {
      var keys = statKeys(sport, row.player.position, coached, statsVersion);
      return [roster.indexOf(row.player), packedNumbers(keys.map(function (k) { return row.stats[k] || 0; }), statsVersion)];
    });
  }
  function decode(sport, roster, encoded, starters, coached, statsVersion) {
    var values = {};
    encoded.forEach(function (entry) { values[entry[0]] = numbers(entry[1],statsVersion); });
    return roster.map(function (p, i) {
      var vector = values[i], stats = empty(sport, p, coached, statsVersion);
      if (vector) statKeys(sport, p.position, coached, statsVersion).forEach(function (key, j) { stats[key] = vector[j]; });
      return { player: p, playerId: p.id, name: p.name, position: p.position, starter: starters.indexOf(p.id) !== -1,
        participated: !!vector, stats: stats };
    });
  }
  function rowsFor(sport,roster) {return roster.map(function(p){return {player:p,stats:empty(sport,p)};});}
  function get(rows,p){return rows.filter(function(row){return row.player.id===p.id;})[0].stats;}
  function lineup(roster,sport,fixed){return fixed&&fixed.length?fixed.slice():rules().fill(roster,rules().lineupConfig(sport),[]).filter(function(a){return a.playerId;}).map(function(a){return a.playerId;});}
  function schedule(cycles) {
    var circle=[0,1,2,3,4,-1],out=[];
    for(var cycle=0;cycle<(cycles||2);cycle++)for(var round=0;round<5;round++){
      for(var i=0;i<3;i++){var a=circle[i],b=circle[5-i];if(a!==-1&&b!==-1){if((round+i+cycle)%2){var x=a;a=b;b=x;}out.push({id:'g-'+(cycle*5+round+1)+'-'+Math.min(a,b)+'-'+Math.max(a,b),round:cycle*5+round+1,home:a,away:b});}}
      circle.splice(1,0,circle.pop());
    }
    return out;
  }
  function participation(sport,roster,starters,r,gameIndex,adjustment,profileVersion){
    var f=family(sport),rows=rowsFor(sport,roster),commonSnaps=integer(r,58,73),config=rules().lineupConfig(sport),units={},selected=roster.filter(function(p){return starters.indexOf(p.id)!==-1;}),slotsByPosition={};
    config.slots.forEach(function(s){var pos=s.positions[0];slotsByPosition[pos]=(slotsByPosition[pos]||0)+1;});
    Object.keys(slotsByPosition).forEach(function(pos){
      var group=roster.filter(function(p){return p.position===pos;}),main=group.filter(function(p){return starters.indexOf(p.id)!==-1;}),reserve=group.filter(function(p){return starters.indexOf(p.id)===-1;});
      if(f==='basketball'){
        main.forEach(function(p){units[p.id]=integer(r,27,34);});var remaining=slotsByPosition[pos]*40-sum(main.map(function(p){return units[p.id];}));
        reserve.forEach(function(p,i){var n=i===reserve.length-1?remaining:Math.floor(remaining/(reserve.length-i));units[p.id]=n;remaining-=n;});if(!reserve.length&&main.length)units[main[0].id]+=remaining;
      }else if(f==='soccer')main.forEach(function(p){units[p.id]=90;});
      else if(f==='volleyball'){
        main.forEach(function(p){units[p.id]=0;});reserve.forEach(function(p){units[p.id]=0;});
      }else if(f==='football'){
        var count=slotsByPosition[pos],snaps=commonSnaps,share=pos==='QB'?0.94:pos==='OL'?0.87:pos==='K'||pos==='P'?1:0.72;
        main.forEach(function(p){units[p.id]=Math.round(snaps*share);});var left=count*snaps-sum(main.map(function(p){return units[p.id];}));
        reserve=shuffle(reserve,r);reserve.forEach(function(p,i){var n=i===reserve.length-1?left:Math.floor(left/(reserve.length-i));units[p.id]=n;left-=n;});if(!reserve.length&&main.length)units[main[0].id]+=left;
      }
    });
    if(f==='soccer'){
      // Five one-way substitutions, always within an eligible field position.
      var options=shuffle(selected.filter(function(p){return p.position!=='GK'&&roster.some(function(q){return q.position===p.position&&starters.indexOf(q.id)===-1;});}),r),used=[];
      // If the selected reserve normally replaces a different starter,
      // pair them first. This keeps transfers within one 90-minute role.
      var plan = adjustment && gameIndex >= adjustment.effectiveAfterGame ? adjustment : null;
      var pair = plan && plan.direction === 'more';
      if (pair) {
        var index = options.findIndex(function (p) { return p.id === adjustment.starterId; });
        if (index >= 0) options.unshift(options.splice(index, 1)[0]);
      }
      if (profileVersion === 1) {
        // Rotate each field unit. In three of five matches reserve one of
        // the five changes for a keeper. Both face only their own shots.
        var keeper = selected.find(function (p) { return p.position === 'GK'; });
        var backups = roster.filter(function (q) { return q.position === 'GK' && q !== keeper; });
        var keeperPlan = plan && keeper && keeper.id === plan.starterId;
        if (keeper && backups.length && (keeperPlan && plan.direction === 'more' ||
            [1,2,4].indexOf(gameIndex % 5) >= 0 && !(keeperPlan && plan.direction === 'less'))) {
          var backup = keeperPlan ? backups.find(function (p) { return p.id === plan.reserveId; }) : backups[0];
          var keeperMinutes = keeperPlan && plan.direction === 'more' ? 45 : integer(r,25,35);
          units[keeper.id] -= keeperMinutes;
          units[backup.id] = keeperMinutes;
          used.push(backup.id);
        }
        var groups = [];
        options.forEach(function (p) {
          if (!groups.some(function (q) { return q.position === p.position; })) groups.push(p);
        });
        options = groups.concat(options.filter(function (p) { return groups.indexOf(p) < 0; }));
      }
      options.slice(0,5-used.length).forEach(function(p){
        var alternatives=roster.filter(function(q){return q.position===p.position&&starters.indexOf(q.id)===-1&&used.indexOf(q.id)===-1;});
        if (!alternatives.length) return;
        var sub = pair && p.id === adjustment.starterId && alternatives.find(function (q) { return q.id === adjustment.reserveId; });
        if (!sub) sub=alternatives[profileVersion === 1 ? Math.floor(gameIndex/3)%alternatives.length :
          (gameIndex+used.length)%alternatives.length];
        var minutes=integer(r,15,32);
        if (plan && sub.id === plan.reserveId) {
          if (plan.direction === 'more') minutes = Math.round(35 + (minutes - 15) / 2);
          if (plan.direction === 'less') minutes = Math.round(minutes / 2);
        }
        units[p.id]-=minutes;units[sub.id]=minutes;used.push(sub.id);
      });
    }
    if(f!=='soccer'&&adjustment&&gameIndex>=adjustment.effectiveAfterGame){
      // Future rounds transfer a bounded share within the chosen role only.
      var from=adjustment.direction==='more'?adjustment.starterId:adjustment.reserveId,to=adjustment.direction==='more'?adjustment.reserveId:adjustment.starterId;
      if(adjustment.direction!=='same'&&units[from]>0&&units[to]!==undefined){var transfer=Math.max(1,Math.round(units[from]*0.15));units[from]-=transfer;units[to]+=transfer;}
    }
    rows.forEach(function(row){var u=unit(sport,row.player.position);if(units[row.player.id]>0){row.stats.gp=1;row.stats[u.key]=units[row.player.id];}});
    return rows;
  }
  function basketball(a,b,sa,sb,r,gameIndex,adjustment,sport,awayAdjustment,managed,statsVersion,profileVersion,formShift){
    var home=participation(sport,a,sa,r,gameIndex,adjustment),away=participation(sport,b,sb,r,gameIndex,awayAdjustment);
    function offense(rows,opponent){
      var active=rows.filter(function(row){return row.stats.gp;}),defense=opponent.reduce(function(t,p){return t+ratio(p,'blocks','minutes',0.03);},0)/opponent.length;
      if (managed) defense = (rows === home ? away : home).reduce(function (n, row) {
        return n + row.stats.minutes * ratio(row.player, 'blocks', 'minutes', 0.03);
      }, 0) / 200;
      active.forEach(function(row){var p=row.player,s=row.stats,form=0.55+r()*0.9,volume=clamp(ratio(p,'fga','minutes',0.38),0.15,0.62);
        // A team's finite possessions temper individual shot volume. Keep
        // each shooter's rate and minutes in both opportunities and conversion.
        if (profileVersion === 1) {
          volume = 0.28 + (volume - 0.28) * 0.55;
          form = 1 + (form - 1) * 0.8 + formShift[rows === home ? 0 : 1] * 0.09;
        }
        s.fga=Math.max(0,Math.round(s.minutes*volume*form));s.threePa=binomial(r,s.fga,clamp(ratio(p,'threePa','fga',0.25),0,0.65));s.threePm=binomial(r,s.threePa,clamp(ratio(p,'threePm','threePa',0.31)*form,0.16,0.55));s.fgm=s.threePm+binomial(r,s.fga-s.threePa,clamp(ratio(p,'fgm','fga',0.44)*form+0.08-defense,0.22,0.72));s.fta=binomial(r,Math.round(s.minutes*0.22),0.65);s.ftm=binomial(r,s.fta,ratio(p,'ftm','fta',0.75));s.points=2*s.fgm+s.threePm+s.ftm;s.turnovers=binomial(r,s.minutes,clamp(ratio(p,'turnovers','minutes',0.07),0.015,0.14));});
      var made=sum(active.map(function(row){return row.stats.fgm;}));assign(r,active,binomial(r,made,0.6),function(row){return row.stats.minutes*clamp(ratio(row.player,'assists','minutes',0.1),0.03,0.35);},function(row){row.stats.assists++;});
    }
    offense(home,b);offense(away,a);
    function rebound(rows,other){var active=rows.filter(function(row){return row.stats.gp;}),opp=other.filter(function(row){return row.stats.gp;}),misses=sum(rows.map(function(row){return row.stats.fga-row.stats.fgm;}));assign(r,active,Math.round(misses*0.25),function(row){return row.stats.minutes*ratio(row.player,'rebounds','minutes',0.15);},function(row){row.stats.offensiveRebounds++;});assign(r,opp,Math.round(misses*0.7),function(row){return row.stats.minutes*ratio(row.player,'rebounds','minutes',0.15);},function(row){row.stats.defensiveRebounds++;});assign(r,opp,Math.min(sum(rows.map(function(row){return row.stats.turnovers;})),integer(r,3,9)),function(row){return row.stats.minutes;},function(row){row.stats.steals++;});assign(r,opp,Math.min(misses,integer(r,1,6)),function(row){return row.stats.minutes*ratio(row.player,'blocks','minutes',0.02);},function(row){row.stats.blocks++;});}
    rebound(home,away);rebound(away,home);var hs=sum(home.map(function(row){return row.stats.points;})),as=sum(away.map(function(row){return row.stats.points;})),ot=0;
    while(hs===as){ot++;[home,away].forEach(function(rows){rows.filter(function(row){return (rows===home?sa:sb).indexOf(row.player.id)!==-1;}).forEach(function(row){row.stats.minutes+=5;var made=binomial(r,2,0.45);row.stats.fga+=2;row.stats.fgm+=made;row.stats.points+=2*made;});});hs=sum(home.map(function(row){return row.stats.points;}));as=sum(away.map(function(row){return row.stats.points;}));}
    home.concat(away).forEach(function(row){row.stats.rebounds=row.stats.offensiveRebounds+row.stats.defensiveRebounds;});return {home:home,away:away,homeScore:hs,awayScore:as,details:{regulationMinutes:40,overtimes:ot}};
  }
  function soccer(a,b,sa,sb,r,gameIndex,adjustment,sport,awayAdjustment,managed,statsVersion,profileVersion,formShift){
    var home=participation(sport,a,sa,r,gameIndex,adjustment,profileVersion),away=participation(sport,b,sb,r,gameIndex,awayAdjustment,profileVersion);
    function offense(rows,defenders){var active=rows.filter(function(row){return row.stats.gp&&row.player.position!=='GK';}),keeper=defenders.filter(function(row){return row.stats.gp&&row.player.position==='GK';})[0];
      var keepers = defenders.filter(function (row) { return row.stats.gp && row.player.position === 'GK'; });
      function goalChance(goalie, player) {
        var history = goalie.player.stats;
        var skill = clamp((history.saves || 0)/Math.max(1,(history.saves || 0)+(history.goalsAllowed || 0)),0.5,0.9);
        if (profileVersion === 1) {
          var conversion = clamp(ratio(player,'goals','shotsOnTarget',0.25),0.05,0.65);
          return clamp((1-skill)*(0.58 + conversion * 1.6)*(0.7+r()*0.7 + 0.22*formShift[rows === home ? 0 : 1]),0.05,0.5);
        }
        return clamp((1-skill)*(0.6+clamp(ratio(player,'goals','shotsOnTarget',0.25),0.05,0.65)*2)*(0.7+r()*0.7),0.05,0.55);
      }
      active.forEach(function(row){var p=row.player,s=row.stats;s.shots=binomial(r,Math.round(s.minutes/5),clamp(ratio(p,'shots','minutes',0.02)*5*(0.5+r()),0.025,0.33));s.shotsOnTarget=binomial(r,s.shots,clamp(ratio(p,'shotsOnTarget','shots',0.4),0.2,0.65));
        if (keepers.length === 1) s.goals = binomial(r,s.shotsOnTarget,goalChance(keeper,p));
        else for (var shot = 0; shot < s.shotsOnTarget; shot++) {
          var faced = weighted(r,keepers,function (q) { return q.stats.minutes; });
          faced.stats.shotsFaced++;
          if (r() < goalChance(faced,p)) { s.goals++; faced.stats.goalsAllowed++; }
          else faced.stats.saves++;
        }
      });
      var goals=sum(active.map(function(row){return row.stats.goals;})),sot=sum(active.map(function(row){return row.stats.shotsOnTarget;}));active.forEach(function(scorer){for(var i=0;i<scorer.stats.goals;i++)if(r()<0.65){var assister=weighted(r,active.filter(function(row){return row!==scorer;}),function(row){return row.stats.minutes*ratio(row.player,'assists','minutes',0.005);});if(assister)assister.stats.assists++;}});if(keepers.length===1){keeper.stats.shotsFaced=sot;keeper.stats.goalsAllowed=goals;keeper.stats.saves=sot-goals;keeper.stats.cleanSheets=goals===0?1:0;}return goals;
    }
    var hs=offense(home,away),as=offense(away,home);return {home:home,away:away,homeScore:hs,awayScore:as,details:{regulationMinutes:90,substitutions:5}};
  }
  function volleyball(a,b,sa,sb,r,gameIndex,adjustment,sport,awayAdjustment,managed,statsVersion,profileVersion,formShift){
    var home=rowsFor(sport,a),away=rowsFor(sport,b),score=[0,0],sets=[];
    function skill(roster){return roster.reduce(function(t,p){return t+ratio(p,'kills','attacks',0.32)-ratio(p,'attackErrors','attacks',0.14);},0)/roster.length;}
    var chance=clamp(0.5+(skill(a)-skill(b))*0.8,0.25,0.75);
    function usage(row,side){var selected=side===0?adjustment:awayAdjustment;if(!selected||gameIndex<selected.effectiveAfterGame)return 1;return row.player.id===selected.starterId?selected.starterMultiplier:row.player.id===selected.reserveId?selected.reserveMultiplier:1;}
    // Game Day computes a rally chance for each actual rotation. A substitute
    // affects that set only. Setting and digging use their own opportunities.
    function rotation(active, side) {
      var starts = side === 0 ? sa : sb, opportunities = 0, production = 0;
      active.forEach(function (row) {
        var player = row.player, weight = usage(row, side) * (starts.indexOf(player.id) < 0 ? 0.35 : 1);
        var contribution = ratio(player, 'kills', 'attacks', 0.32) - ratio(player, 'attackErrors', 'attacks', 0.14);
        if (player.position === 'S') contribution = ratio(player, 'assists', 'sets', 9) / 40;
        if (player.position === 'L') contribution = ratio(player, 'digs', 'sets', 4) / 20;
        opportunities += weight;
        production += weight * contribution;
      });
      return production / opportunities;
    }
    while(score[0]<3&&score[1]<3){var index=sets.length,limit=index===4?15:25,h=0,v=0,activeSides=[];
      [home,away].forEach(function(rows,side){var starts=side===0?sa:sb,sideAdjustment=side===0?adjustment:awayAdjustment,active=[],positions={};rows.forEach(function(row){var pos=row.player.position;if(!positions[pos])positions[pos]=[];positions[pos].push(row);});
        Object.keys(positions).forEach(function(pos){var g=positions[pos],main=g.filter(function(row){return starts.indexOf(row.player.id)!==-1;}),res=g.filter(function(row){return starts.indexOf(row.player.id)===-1;});if (profileVersion === 1 && pos === 'L' && res.length) {
            // One libero per set, with the starter taking the first set.
            var plan = sideAdjustment && gameIndex >= sideAdjustment.effectiveAfterGame &&
              sideAdjustment.starterId === main[0].player.id ? sideAdjustment : null;
            var libero = plan ? res.find(function (q) { return q.player.id === plan.reserveId; }) : res[gameIndex % res.length];
            var use = plan && plan.direction === 'more' ? index > 0 : index === 1 && !(plan && plan.direction === 'less');
            active.push(use ? libero : main[0]);
            return;
          }
          main.forEach(function(row){active.push(row);});
          // Reserves enter rotations within sets; liberos replace back-row players.
          if(res.length&&pos!=='L'&&(index+gameIndex)%2===0) {
            var alternate = res[(gameIndex+(profileVersion === 1 ? Math.floor(index/2) : index))%res.length];
            var fewer = sideAdjustment && gameIndex >= sideAdjustment.effectiveAfterGame &&
              sideAdjustment.direction === 'less' && sideAdjustment.reserveId === alternate.player.id;
            if (!fewer || (gameIndex + index) % 4 === 0) active.push(alternate);
          }
          if(sideAdjustment&&gameIndex>=sideAdjustment.effectiveAfterGame&&sideAdjustment.direction==='more'){var target=res.filter(function(row){return row.player.id===sideAdjustment.reserveId;})[0];if(target&&active.indexOf(target)===-1)active.push(target);}
        });active.forEach(function(row){row.stats.gp=1;row.stats.sets++;});activeSides[side]=active;
      });
      if (managed) chance = clamp(0.5 + (rotation(activeSides[0], 0) - rotation(activeSides[1], 1)) * 0.8, 0.25, 0.75);
      if (profileVersion === 1) chance = clamp(0.5 + 0.7*(chance-0.5) + (formShift[0]-formShift[1])*0.035,0.32,0.68);
      while ((h < limit && v < limit) || Math.abs(h - v) < 2) {
        if (r() < chance) h++; else v++;
      }
      score[h > v ? 0 : 1]++;
      sets.push([h, v]);
      [h,v].forEach(function(points,side){var active=activeSides[side],opponent=activeSides[1-side],attackers=active.filter(function(row){return ['OH','OPP','MB'].indexOf(row.player.position)!==-1;}),setters=active.filter(function(row){return row.player.position==='S';}),otherAttackers=opponent.filter(function(row){return ['OH','OPP','MB'].indexOf(row.player.position)!==-1;});
        // Every scored rally has one category. Own kills/aces/blocks plus
        // opponent attack/service errors exactly reconcile the set score.
        for(var rally=0;rally<points;rally++){var category=r();if(category<0.60){var hitter=weighted(r,attackers,function(row){return clamp(ratio(row.player,'kills','sets',2.4),0.5,5)*usage(row,side);});hitter.stats.kills++;hitter.stats.attacks++;var setter=weighted(r,setters,function(row){return usage(row,side);});if(setter)setter.stats.assists++;}
          else if(category<0.67)assign(r,active,1,function(row){return (row.player.position==='L'?0.2:1)*usage(row,side);},function(row){row.stats.aces++;});
          else if(category<0.75)assign(r,attackers,1,function(row){return (row.player.position==='MB'?3:1)*usage(row,side);},function(row){row.stats.blocks++;});
          else if(category<0.94)assign(r,otherAttackers,1,function(row){return usage(row,1-side);},function(row){row.stats.attackErrors++;row.stats.attacks++;});
          else assign(r,opponent,1,function(row){return row.player.position==='L'?0.2:usage(row,1-side);},function(row){row.stats.serviceErrors++;});
        }
        assign(r,active,integer(r,10,20),function(row){return (row.player.position==='L'?4:row.player.position==='S'?1.5:1)*usage(row,side);},function(row){row.stats.digs++;});assign(r,attackers,integer(r,8,18),function(row){return usage(row,side);},function(row){row.stats.attacks++;});
      });
    }
    return {home:home,away:away,homeScore:score[0],awayScore:score[1],details:{sets:sets,format:'Best of five; 25 points, fifth set 15, win by two'}};
  }
  function football(a,b,sa,sb,r,gameIndex,adjustment,sport,awayAdjustment,managed,statsVersion,profileVersion,formShift){
    var home=participation(sport,a,sa,r,gameIndex,adjustment),away=participation(sport,b,sb,r,gameIndex,awayAdjustment);
    function plays(rows){return sum(rows.filter(function(row){return row.player.position==='QB';}).map(function(row){return row.stats.snaps;}));}
    function defensiveBudget(rows,n){['DL','LB','DB'].forEach(function(pos){var group=rows.filter(function(row){return row.player.position===pos&&row.stats.gp;}),old=sum(group.map(function(row){return row.stats.snaps;})),total=n*(pos==='DL'||pos==='DB'?4:3),left=total;group.forEach(function(row,i){var count=i===group.length-1?left:Math.round(total*row.stats.snaps/old);row.stats.snaps=count;left-=count;});});}
    defensiveBudget(home,plays(away));defensiveBudget(away,plays(home));
    function offense(rows,opposition){var active=rows.filter(function(row){return row.stats.gp;}),qbs=active.filter(function(row){return row.player.position==='QB';}),receivers=active.filter(function(row){return ['RB','WR','TE'].indexOf(row.player.position)!==-1;}),runners=active.filter(function(row){return ['QB','RB'].indexOf(row.player.position)!==-1;}),oline=active.filter(function(row){return row.player.position==='OL';}),def=opposition.filter(function(row){return row.stats.gp&&['DL','LB','DB'].indexOf(row.player.position)!==-1;}),used={};
      var defense = def.reduce(function (t, row) { return t + ratio(row.player, 'tackles', 'gp', 5); }, 0) / Math.max(1, def.length);
      var pressure = (defense - 5) * 0.02;
      if (managed) {
        function perGame(group, key, fallback) {
          var snaps = sum(group.map(function (row) { return row.stats.snaps; }));
          return snaps ? sum(group.map(function (row) {
            return row.stats.snaps * ratio(row.player, key, 'gp', fallback);
          })) / snaps : fallback;
        }
        // Protection, coverage and pressure reflect who is actually taking snaps.
        pressure = (perGame(def, 'tackles', 5) - 5) * 0.02 +
          (perGame(oline, 'sacksAllowed', 0.5) - 0.5) * 0.04 -
          (perGame(receivers, 'receptions', 4) - 4) * 0.01;
      }
      if (profileVersion === 1) pressure -= 0.04 * formShift[rows === home ? 0 : 1];
      pressure = clamp(pressure, -0.06, 0.07);
      var n=plays(rows),sacks=binomial(r,n,clamp(0.035+pressure*0.4,0.015,0.08)),passAttempts=Math.round((n-sacks)*(0.43+r()*0.14)),rushAttempts=n-sacks-passAttempts,passTd=0,rushTd=0;
      function available(group){return group.filter(function(row){return (used[row.player.id]||0)<row.stats.snaps;});}
      function claim(group){var selected=weighted(r,available(group),function(row){return row.stats.snaps-(used[row.player.id]||0);});if(selected)used[selected.player.id]=(used[selected.player.id]||0)+1;return selected;}
      for(var pass=0;pass<passAttempts;pass++){var qb=claim(qbs),s=qb.stats,p=qb.player;s.passAttempts++;if(r()<clamp(ratio(p,'interceptionsThrown','passAttempts',0.03)+pressure*0.2,0.01,0.09)){s.interceptionsThrown++;assign(r,def.filter(function(row){return ['LB','DB'].indexOf(row.player.position)!==-1;}),1,function(row){return row.stats.snaps;},function(row){row.stats.interceptions++;});}else if(r()<clamp(ratio(p,'passCompletions','passAttempts',0.6)*(0.8+r()*0.4)-pressure,0.35,0.8)){var rec=weighted(r,receivers.filter(function(row){return row.stats.receptions<row.stats.snaps;}),function(row){return row.stats.snaps*clamp(ratio(row.player,'receptions','gp',3),0.3,8);}),yds=integer(r,2,19);s.passCompletions++;s.passYards+=yds;rec.stats.receptions++;rec.stats.receivingYards+=yds;if(r()<clamp(ratio(p,'passTd','passCompletions',0.07)-pressure*0.2,0.025,0.16)){s.passTd++;rec.stats.receivingTd++;passTd++;}}}
      for(var rush=0;rush<rushAttempts;rush++){var runner=weighted(r,available(runners),function(row){return (row.stats.snaps-(used[row.player.id]||0))*(row.player.position==='RB'?4:0.2);});used[runner.player.id]=(used[runner.player.id]||0)+1;runner.stats.rushAttempts++;runner.stats.rushYards+=integer(r,0,Math.max(5,9-Math.round(pressure*25)));if(r()<clamp(ratio(runner.player,'rushTd','rushAttempts',0.035)-pressure*0.1,0.015,0.1)){runner.stats.rushTd++;rushTd++;}}
      assign(r,def.filter(function(row){return ['DL','LB'].indexOf(row.player.position)!==-1;}),sacks,function(row){return row.stats.snaps;},function(row){row.stats.sacks++;});assign(r,oline,sacks,function(row){return row.stats.snaps;},function(row){row.stats.sacksAllowed++;});assign(r,def,Math.min(n,integer(r,42,64)),function(row){return row.stats.snaps*(row.player.position==='LB'?1.5:1);},function(row){row.stats.tackles++;});
      var k=active.filter(function(row){return row.player.position==='K';})[0],punt=active.filter(function(row){return row.player.position==='P';})[0],td=passTd+rushTd;
      if (profileVersion === 1) {
        // A second specialist shares actual kicks. No kick means no snap.
        var starts = rows === home ? sa : sb, plan = rows === home ? adjustment : awayAdjustment;
        function specialist(pos) {
          var unit = rows.filter(function (row) { return row.player.position === pos; });
          var first = unit.find(function (row) { return starts.indexOf(row.player.id) >= 0; });
          var extra = unit.find(function (row) { return row !== first; });
          unit.forEach(function (q) { q.stats.gp = q.stats.snaps = 0; });
          var split = extra && plan && gameIndex >= plan.effectiveAfterGame && plan.reserveId === extra.player.id ?
            {more:0.65,same:0.35,less:0.1}[plan.direction] : 0.35;
          return function () {
            var row = extra && r() < split ? extra : first;
            row.stats.gp = 1;
            row.stats.snaps++;
            return row;
          };
        }
        var kick = specialist('K'), boot = specialist('P'), attempts = integer(r,0,4), points = 6*td;
        for (var tryNo = 0; tryNo < attempts + td; tryNo++) {
          var kicker = kick(), fieldGoal = tryNo < attempts;
          kicker.stats[fieldGoal ? 'fgAttempts' : 'extraPointAttempts']++;
          var accuracy = fieldGoal ? clamp(ratio(kicker.player,'fgMade','fgAttempts',0.7),0.45,0.9) :
            clamp(ratio(kicker.player,'extraPoints','extraPointAttempts',0.97),0.75,0.99);
          if (r() < accuracy) {
            kicker.stats[fieldGoal ? 'fgMade' : 'extraPoints']++;
            points += fieldGoal ? 3 : 1;
          }
        }
        var punts = integer(r,2,7);
        for (var j = 0; j < punts; j++) {
          var punter = boot();
          punter.stats.punts++;
          punter.stats.puntYards += integer(r,35,48);
        }
        return points;
      }
      k.stats.fgAttempts=integer(r,0,4);k.stats.fgMade=binomial(r,k.stats.fgAttempts,clamp(ratio(k.player,'fgMade','fgAttempts',0.7),0.45,0.9));k.stats.extraPointAttempts=td;k.stats.extraPoints=binomial(r,td,0.97);punt.stats.punts=integer(r,2,7);punt.stats.puntYards=punt.stats.punts*integer(r,35,48);k.stats.snaps=k.stats.fgAttempts+td;punt.stats.snaps=punt.stats.punts;return td*6+k.stats.fgMade*3+k.stats.extraPoints;
    }
    var hs=offense(home,away),as=offense(away,home),ot=0;
    while(hs===as){ot++;var side=r()<0.5?home:away,runner=side.filter(function(row){return row.stats.gp&&row.player.position==='RB';})[0];runner.stats.rushAttempts++;runner.stats.rushYards+=5;runner.stats.rushTd++;side.filter(function(row){return ['QB','RB','WR','TE','OL'].indexOf(row.player.position)!==-1&&row.stats.gp;}).forEach(function(row){row.stats.snaps++;});var kicker=side.find(function(row){return row.player.position==='K' && (side===home?sa:sb).indexOf(row.player.id)!==-1;});kicker.stats.gp=1;kicker.stats.extraPoints++;kicker.stats.extraPointAttempts++;kicker.stats.snaps++;if(side===home)hs+=7;else as+=7;}
    return {home:home,away:away,homeScore:hs,awayScore:as,details:{quarters:4,overtimes:ot,scoring:'Touchdowns, extra points and field goals'}};
  }
  function diamond(a,b,sa,sb,r,gameIndex,adjustment,sport,awayAdjustment,managed,statsVersion,profileVersion,formShift){
    var f=family(sport),innings=f==='softball'?7:9,home=rowsFor(sport,a),away=rowsFor(sport,b),scores=[0,0],lineScores=[[],[]],orders=[],pitchers=[],batIndex=[0,0];
    var fielders = [];
    if (statsVersion === 2) home.concat(away).forEach(function (row) { row.stats = empty(sport,row.player,false,2); });
    [home,away].forEach(function(rows,side){var starts=side===0?sa:sb,sideAdjustment=side===0?adjustment:awayAdjustment,all=rows.filter(function(row){return starts.indexOf(row.player.id)!==-1;});var batting=all.filter(function(row){return f==='softball'||row.player.position!=='P';});
      fielders[side] = all.filter(function (row) { return row.player.position !== 'P'; });
      var plan = sideAdjustment && gameIndex >= sideAdjustment.effectiveAfterGame ? sideAdjustment : null;
      var less = plan && plan.direction === 'less', more = plan && plan.direction === 'more';
      if (f === 'baseball') {
        var dh = rows.find(function (row) {
          return starts.indexOf(row.player.id) === -1 && row.player.position !== 'P' && !(less && row.player.id === plan.reserveId);
        });
        if (managed && more && plan.unit !== 'outs') dh = rows.find(function (row) { return row.player.id === plan.reserveId; });
        if (dh) batting.push(dh);
      }
      if (more && plan.unit !== 'outs') {
        var reserve = rows.find(function (row) { return row.player.id === plan.reserveId; });
        var slot = batting.findIndex(function (row) { return row.player.id === plan.starterId; });
        // A reserve already in the order as DH can move up the order. The
        // other hitters take their regular turn, without duplicating a slot.
        if (reserve && batting.indexOf(reserve) >= 0) {
          batting.splice(batting.indexOf(reserve), 1);
          batting.unshift(reserve);
        } else if (!managed && reserve && slot >= 0) batting[slot] = reserve;
      }
      orders[side] = batting;
      var ps = rows.filter(function (row) { return row.player.position === 'P'; });
      var chosen = ps.find(function (row) { return starts.indexOf(row.player.id) !== -1; }) || ps[0];
      var rotation = [chosen].concat(ps.filter(function (row) { return row !== chosen; }));
      if (less && plan.unit === 'outs') rotation = rotation.filter(function (row) { return row.player.id !== plan.reserveId; });
      // An explicit Game Day starter always takes the mound first.
      var first = managed ? chosen : rotation[gameIndex % Math.min(f === 'softball' ? 3 : 4, rotation.length)];
      var relief = rotation.filter(function (row) { return row !== first; });
      pitchers[side] = [first, relief[(gameIndex+1)%relief.length], relief[(gameIndex+2)%relief.length]].filter(Boolean);
      if (profileVersion === 1 && gameIndex < 5) {
        // A regular relief role in games 1, 3 and 5, while retaining other
        // bullpen work. A missed bottom inning never counts as an appearance.
        var setup = relief[gameIndex % 2];
        var closer = relief[2 + gameIndex % 2];
        pitchers[side] = [first,setup,closer];
      }
      if ((more || less) && plan.unit === 'outs') {
        var target = more ? plan.reserveId : plan.starterId;
        var selected = ps.find(function (row) { return row.player.id === target; });
        if (selected) { pitchers[side][1] = selected; pitchers[side][2] = selected; }
      }
    });
    function half(side,inning){var rows=side===0?home:away,other=side===0?away:home,defSide=1-side,pitchAdjustment=defSide===0?adjustment:awayAdjustment,reliefAt=pitchAdjustment&&gameIndex>=pitchAdjustment.effectiveAfterGame&&pitchAdjustment.unit==='outs'&&pitchAdjustment.direction!=='same'?4:5,pitcher=pitchers[defSide][inning<reliefAt?0:inning<7?1:2]||pitchers[defSide][0],bases=[null,null,null],outs=0,scored=0,order=orders[side];pitcher.stats.gp=1;
      // Late defensive replacements/pinch hitters use the same eligible role;
      // replacement is permanent within this game. Starters otherwise retained.
      if (inning === 4) {
        var usage = side === 0 ? adjustment : awayAdjustment;
        var plan = usage && gameIndex >= usage.effectiveAfterGame && usage.unit !== 'outs' ? usage : null;
        var candidates = rows.filter(function (row) {
          return row.player.position !== 'P' && order.indexOf(row) === -1 &&
            !(plan && plan.direction === 'less' && row.player.id === plan.reserveId);
        });
        var replacement = candidates.length ? candidates[gameIndex % Math.min(2, candidates.length)] : null;
        if (managed && plan && plan.direction === 'more') {
          var preferred = candidates.find(function (row) { return row.player.id === plan.reserveId; });
          if (preferred) replacement = preferred;
        }
        var replacements = [replacement];
        if (profileVersion === 1) {
          // Two late replacements. Rotate which role rests and keep the
          // defensive alignment synchronized with the batting order.
          var roles = ['C','IF','OF'];
          if (plan && plan.direction === 'more') roles = [plan.position].concat(roles.filter(function (p) { return p !== plan.position; }));
          else roles = roles.slice(gameIndex % 3).concat(roles.slice(0,gameIndex % 3));
          replacements = roles.slice(0,2).map(function (pos) {
            if (plan && plan.direction === 'more' && replacement && replacement.player.position === pos) return replacement;
            return candidates.find(function (q) { return q.player.position === pos; });
          });
        }
        replacements.filter(Boolean).forEach(function (replacement) {
          var ix = order.findIndex(function (row) {
            return row.player.position === replacement.player.position && !(plan &&
              (plan.direction === 'more' && row.player.id === plan.reserveId ||
               plan.direction === 'less' && row.player.id === plan.starterId));
          });
          if (ix !== -1) {
            var fieldIndex = fielders[side].indexOf(order[ix]);
            if (fieldIndex >= 0) fielders[side][fieldIndex] = replacement;
            order[ix] = replacement;
          }
        });
      }
      if (statsVersion === 2) {
        // The DH never takes a defensive chance. The softball relief pitcher
        // takes over the same batting slot, including in extra innings.
        var defenders = fielders[defSide];
        if (f === 'softball') {
          var mound = orders[defSide].findIndex(function (row) { return row.player.position === 'P'; });
          orders[defSide][mound] = pitcher;
        }
        var catcher = defenders.find(function (row) { return row.player.position === 'C'; });
        var infield = defenders.filter(function (row) { return row.player.position === 'IF'; });
        var outfield = defenders.filter(function (row) { return row.player.position === 'OF'; });
        defenders.forEach(function (row) { row.stats.gp = 1; });
        var missedOuts = 0, errorRunners = [];
        function retire(fielder, assist) {
          outs++; pitcher.stats.outs++; fielder.stats.putouts++;
          if (assist && assist !== fielder) assist.stats.fieldingAssists++;
        }
        function score(row, batter) {
          scores[side]++; scored++; row.stats.runs++; batter.stats.rbi++;
          if (outs + missedOuts < 3 && errorRunners.indexOf(row) < 0) pitcher.stats.earnedRuns++;
          else pitcher.stats.unearnedRuns++;
        }
        function takeBase(batter) {
          if (bases[0]) {
            if (bases[1]) {
              if (bases[2]) score(bases[2], batter);
              bases[2] = bases[1];
            }
            bases[1] = bases[0];
          }
          bases[0] = batter;
        }
        while (outs < 3) {
          var runner = bases[0], cs = catcher.stats, ps = pitcher.stats;
          if (runner && !bases[1] && r() < (f === 'softball' ? 0.19 : 0.13)) {
            var rs = runner.player.stats, defense = catcher.player.stats;
            var steal = (rs.steals + 4) / (rs.steals + rs.caughtStealing + 6);
            var stop = (defense.runnersCaught + 2) / (defense.runnersCaught + defense.stealsAllowed + 6);
            bases[0] = null;
            if (r() < (steal + 1 - stop) / 2) {
              runner.stats.steals++; cs.stealsAllowed++; bases[1] = runner;
            } else {
              runner.stats.caughtStealing++; cs.runnersCaught++; retire(infield[1], catcher);
              if (outs === 3) break;
            }
          }
          var batter = order[batIndex[side]++ % order.length], s = batter.stats, p = batter.player;
          s.gp = 1; s.plateAppearances++; ps.battersFaced++;
          var walk = (ratio(p,'walks','plateAppearances',0.09) + ratio(pitcher.player,'walksAllowed','battersFaced',0.08)) / 2;
          var roll = r();
          if (roll < walk) {
            s.walks++; ps.walksAllowed++; takeBase(batter);
          } else if (roll < walk + 0.012) {
            s.hbp++; takeBase(batter);
          } else if (bases[0] && !bases[1] && !bases[2] && outs < 2 && r() < (f === 'softball' ? 0.1 : 0.04)) {
            s.sacHits++; bases[1] = bases[0]; bases[0] = null; retire(infield[0], infield[2]);
          } else {
            var skill = ratio(p,'hits','ab',0.26), pitch = ratio(pitcher.player,'earnedRuns','outs',0.13);
            var hit = clamp(skill + (pitch-0.13)*0.4 + 0.04*formShift[side], 0.15, 0.43);
            var strike = (ratio(p,'battingStrikeouts','plateAppearances',0.19) + ratio(pitcher.player,'strikeouts','battersFaced',0.20)) / 2;
            var outcome = r();
            if (outcome < hit) {
              var kind = r(), hr = clamp(ratio(p,'hr','hits',0.09),0.015,0.24);
              var base = kind < hr ? 4 : kind < hr+0.025 ? 3 : kind < hr+0.23 ? 2 : 1;
              s.ab++; s.hits++; ps.hitsAllowed++;
              if (base === 4) s.hr++;
              if (base === 3) s.triples++;
              if (base === 2) s.doubles++;
              for (var bx=2; bx>=0; bx--) if (bases[bx]) {
                var on = bases[bx]; bases[bx] = null;
                if (bx+base >= 3) score(on,batter); else bases[bx+base] = on;
              }
              if (base === 4) score(batter,batter); else bases[base-1] = batter;
            } else if (outcome < hit + strike / (1-walk-0.012)) {
              s.ab++; s.battingStrikeouts++; ps.strikeouts++; retire(catcher);
            } else {
              var fly = r() < 0.42, fielder = fly ? outfield[integer(r,0,2)] : infield[integer(r,0,3)];
              var prior = fielder.player.stats;
              // Model a routine chance with nobody on. Reconstruct the clean
              // inning by counting that missed out before crediting later ER.
              var error = (prior.errors+1)/(prior.putouts+prior.fieldingAssists+prior.errors+30);
              if (!bases.some(Boolean) && r() < error) {
                s.ab++; fielder.stats.errors++; missedOuts++; errorRunners.push(batter); bases[0] = batter;
              } else if (fly && outs < 2 && bases[2] && r() < 0.55) {
                s.sacFlies++; score(bases[2],batter); bases[2] = null; retire(fielder);
              } else {
                s.ab++; retire(fly ? fielder : infield[0], fly ? null : fielder);
              }
            }
          }
          if (side === 0 && inning >= innings-1 && scores[0] > scores[1]) break;
        }
        lineScores[side].push(scored);
        return;
      }
      function scoreRunner(row,batter){scores[side]++;scored++;row.stats.runs++;batter.stats.rbi++;pitcher.stats.earnedRuns++;}
      while(outs<3){var batter=order[batIndex[side]%order.length];batIndex[side]++;var s=batter.stats,p=batter.player,skill=clamp(ratio(p,'hits','ab',0.26),0.18,0.38),pitch=clamp(ratio(pitcher.player,'earnedRuns','outs',0.13),0.04,0.26),roll=r(),walkChance=clamp(ratio(p,'walks','ab',0.09),0.04,0.16);s.gp=1;s.plateAppearances++;
        if(roll<walkChance){s.walks++;pitcher.stats.walksAllowed++;if(bases[0]){if(bases[1]){if(bases[2])scoreRunner(bases[2],batter);bases[2]=bases[1];}bases[1]=bases[0];}bases[0]=batter;}
        else{s.ab++;if(r()<clamp(skill+(pitch-0.13)*0.4+(r()-0.5)*0.12,0.15,0.43)){
          var kind=r(),hr=clamp(ratio(p,'hr','hits',0.09),0.015,0.24),base=kind<hr?4:kind<hr+0.025?3:kind<hr+0.23?2:1;s.hits++;pitcher.stats.hitsAllowed++;if(base===4)s.hr++;if(base===3)s.triples++;if(base===2)s.doubles++;
          for(var bx=2;bx>=0;bx--)if(bases[bx]){var runner=bases[bx];bases[bx]=null;if(bx+base>=3)scoreRunner(runner,batter);else bases[bx+base]=runner;}
          if(base===4)scoreRunner(batter,batter);else bases[base-1]=batter;
        }else{outs++;pitcher.stats.outs++;if(r()<clamp(ratio(pitcher.player,'strikeouts','outs',0.28),0.12,0.5))pitcher.stats.strikeouts++;}}
        if(side===0&&inning>=innings-1&&scores[0]>scores[1])break;
      }
      lineScores[side].push(scored);
    }
    var inning=0;while(true){half(1,inning);if(inning>=innings-1&&scores[0]>scores[1]){lineScores[0].push(null);break;}half(0,inning);if(inning>=innings-1&&scores[0]!==scores[1])break;inning++;if(inning>40)fail('The game could not finish. Retry this deterministic season with maintenance support.');}
    return {home:home,away:away,homeScore:scores[0],awayScore:scores[1],details:{regulationInnings:innings,innings:inning+1,lineScore:{home:lineScores[0],away:lineScores[1]},designatedHitter:f==='baseball'}};
  }
  // Allocate only within actual appearances. All events are drawn before
  // persistence, never inferred while reading a box score or a legacy save.
  function recordOpportunities(result, sport, r) {
    var f = family(sport), teams = [result.home, result.away];
    teams.forEach(function (rows, side) {
      var active = rows.filter(function (row) { return row.stats.gp; });
      var against = teams[1-side], own = totals(active), other = totals(against);
      function role(positions) { return active.filter(function (row) { return positions.indexOf(row.player.position) >= 0; }); }
      if (f === 'soccer') {
        var field = role(['DEF','MID','FWD']);
        field.forEach(function (row) {
          var s = row.stats, p = row.player;
          s.passAttempts = Math.max(s.assists, binomial(r, s.minutes, ratio(p, 'passAttempts', 'minutes', 0.42)));
          s.passCompletions = s.assists + binomial(r, s.passAttempts - s.assists, ratio(p, 'passCompletions','passAttempts',0.75));
          s.keyPasses = 0;
          if (p.position === 'FWD') return;
          s.tackles = binomial(r, s.minutes, ratio(p, 'tackles','minutes',0.03));
          s.tacklesWon = binomial(r, s.tackles, ratio(p, 'tacklesWon','tackles',0.62));
          if (p.position === 'DEF') s.clearances = binomial(r, s.minutes, ratio(p, 'clearances','minutes',0.04));
        });
        // A last pass before a non-scoring shot is distinct from an assist.
        field.forEach(function (shooter) {
          for (var i = shooter.stats.goals; i < shooter.stats.shots; i++) {
            if (r() >= 0.72) continue;
            var source = weighted(r, field.filter(function (row) {
              return row !== shooter && row.stats.assists + row.stats.keyPasses < row.stats.passCompletions;
            }), function (row) { return row.stats.minutes * ratio(row.player,'keyPasses','minutes',0.02); });
            if (source) source.stats.keyPasses++;
          }
        });
        var passes = totals(field);
        assign(r, against.filter(function (row) { return row.stats.gp && ['DEF','MID'].indexOf(row.player.position) >= 0; }),
          binomial(r, passes.passAttempts-passes.passCompletions, 0.19),
          function (row) { return row.stats.minutes * ratio(row.player,'interceptions','minutes',0.02); },
          function (row) { row.stats.interceptions = (row.stats.interceptions || 0) + 1; });
      } else if (f === 'volleyball') {
        // A terminal block is both a point and an attack error for the
        // other side. Do not count that same point twice in reconciliation.
        assign(r, role(['OH','OPP','MB']), other.blocks, function (row) { return row.stats.sets; },
          function (row) { row.stats.attacks++; row.stats.attackErrors++; });
        var receivers = role(['L','OH','OPP']);
        // Every rally after the opening serve is served by the prior winner.
        // Remove each set's last point, which has no following serve.
        var serves = result.details.sets.reduce(function (n, set, i) {
          return n + set[1-side] - Number(set[1-side] > set[side]) + Number(i%2 === 1-side);
        }, 0);
        var attempts = Math.max(other.aces, serves - other.serviceErrors);
        for (var reception = 0; reception < attempts; reception++) {
          var receiver = weighted(r, receivers, function (row) {
            var volume = row.stats.sets * ratio(row.player,'receptions','sets',3);
            return reception < other.aces ? volume * ratio(row.player,'receptionErrors','receptions',0.07) : volume;
          });
          receiver.stats.receptions = (receiver.stats.receptions || 0) + 1;
          if (reception < other.aces) receiver.stats.receptionErrors = (receiver.stats.receptionErrors || 0) + 1;
        }
      } else if (f === 'football') {
        var targets = role(['WR','TE','RB']);
        targets.forEach(function (row) { row.stats.targets = row.stats.receptions; });
        for (var pass = own.passCompletions; pass < own.passAttempts; pass++) {
          var target = weighted(r, targets.filter(function (row) { return row.stats.targets < row.stats.snaps; }),
            function (row) { return row.stats.snaps * (1 - ratio(row.player,'receptions','targets',0.65)); });
          if (target) target.stats.targets++;
        }
        var line = role(['OL']);
        line.forEach(function (row) { row.stats.passBlockSnaps = row.stats.sacksAllowed; });
        var blocks = (own.passAttempts + own.sacksAllowed) * 5 - own.sacksAllowed;
        for (var i = 0; i < blocks; i++) {
          var blocker = weighted(r, line.filter(function (row) {
            return row.stats.passBlockSnaps < Math.min(row.stats.snaps, own.passAttempts + own.sacksAllowed);
          }), function (row) { return row.stats.snaps - row.stats.passBlockSnaps; });
          if (blocker) blocker.stats.passBlockSnaps++;
        }
        role(['P']).forEach(function (row) {
          row.stats.inside20 = binomial(r, row.stats.punts, ratio(row.player,'inside20','punts',0.32));
        });
      }
    });
  }
  var ADAPTERS={basketball:basketball,soccer:soccer,volleyball:volleyball,football:football,baseball:diamond,softball:diamond};
  // Versioned preseason profiles control the spread and timing of team form.
  // The same private seed assigns styles before any decisions or results. A
  // fixture draws its own conditions only when that fixture is played. Neither
  // a team's position in the table nor any vote or forecast enters this stream.
  function fixtureForm(version, seed, game) {
    if (version !== 1) return null;
    var profiles = shuffle(['steady', 'variable', 'surge', 'slump', 'streak'], rng(seed + '|profiles'));
    function form(team) {
      var draw = rng(seed + '|form|' + team + '|' + game.round), n = draw() * 2 - 1;
      switch (profiles[team]) {
        case 'steady': return n * 0.25;
        case 'variable': return n;
        // Opposite, mean-zero shapes. Occasional exceptional nights can
        // separate average scoring margin from consistency across games.
        case 'surge': return (draw() < 0.25 ? 0.75 : -0.25) + n * 0.25;
        case 'slump': return (draw() < 0.25 ? -0.75 : 0.25) + n * 0.25;
        case 'streak':
          var phase = rng(seed + '|phase|' + team + '|' + Math.floor((game.round-1)/3));
          return (phase() - 0.5) * 1.4 + n * 0.3;
      }
    }
    return [form(game.home), form(game.away)];
  }
  // Reusable pure event adapter. This does not advance or persist a league;
  // future weeks must supply their own gated transactional advancement action.
  function simulateGame(input){
    if(!input||!ADAPTERS[family(input.sportKey||'')]||!input.home||!input.away||!Array.isArray(input.home.roster)||!Array.isArray(input.away.roster)||!Array.isArray(input.home.starters)||!Array.isArray(input.away.starters)||typeof input.seed!=='string'||!Number.isInteger(input.gameIndex)||input.gameIndex<0)fail('A valid sport, rosters, frozen lineups and game context are required.');
    if (input.engineVersion !== undefined && [VERSION, GAME_DAY_VERSION].indexOf(input.engineVersion) < 0) {
      fail('This simulation engine is unavailable.');
    }
    var result = ADAPTERS[family(input.sportKey)](input.home.roster, input.away.roster, input.home.starters,
      input.away.starters, rng(input.seed), input.gameIndex, input.usageAdjustment || input.home.usageAdjustment || null,
      input.sportKey, input.awayUsageAdjustment || input.away.usageAdjustment || null, input.engineVersion === GAME_DAY_VERSION, input.statsVersion, input.profileVersion, input.formShift || [0, 0]);
    if (input.statsVersion === 2) {
      result.details.statsVersion = 2;
      recordOpportunities(result, input.sportKey, rng(input.seed + '|opportunities'));
    }
    return result;
  }
  function start(league,seed,profileVersion){
    if (profileVersion !== undefined && profileVersion !== 1) fail('This season profile is unavailable.');
    if(!league||!league.complete||!league.lineup||!league.lineup.confirmed||typeof seed!=='string'||seed.length<8)fail('Complete recruiting and confirm your starting lineup before the season.');
    var teams=[{id:'student',name:league.roster[0].team.name,roster:league.roster}].concat(league.opponents),starters=teams.map(function(t,i){return lineup(t.roster,league.sportKey,i===0?league.lineup.assignments.filter(function(a){return a.playerId;}).map(function(a){return a.playerId;}):null);});
    var expanded = league.config && league.config.statsVersion === 2;
    var saved={schemaVersion:1,engineVersion:VERSION,sportKey:league.sportKey,seed:seed,starters:starters,games:[],throughRound:0,decision:null,news:[]},count=0,fixtures=schedule();
    if (profileVersion === 1) saved.profileVersion = 1;
    for(var round=1;round<=10&&count<5;round++){
      fixtures.filter(function (g) { return g.round === round; }).forEach(function (g) {
        var result = simulateGame({ sportKey: league.sportKey, profileVersion: profileVersion,
          formShift: fixtureForm(profileVersion, seed, g), statsVersion: expanded ? 2 : 1,
          engineVersion: expanded ? GAME_DAY_VERSION : VERSION,
          home: { roster: teams[g.home].roster, starters: starters[g.home] },
          away: { roster: teams[g.away].roster, starters: starters[g.away] },
          seed: seed + '|game|' + g.id, gameIndex: count });
        saved.games.push([g.round, g.home, g.away, result.homeScore, result.awayScore, result.details,
          encode(league.sportKey,teams[g.home].roster,result.home,false,result.details.statsVersion),
          encode(league.sportKey,teams[g.away].roster,result.away,false,result.details.statsVersion)]);
        if (g.home === 0 || g.away === 0) count++;
      });
      saved.throughRound = round;
    }
    saved.newsPacked=newsRules().pack(newsRules().publish(project(saved,league,true),seed));
    return validate(saved);
  }
  function summary(values,target,lowerIsBetter){
    values=values.map(function(v){return typeof v==='number'&&isFinite(v)?v:null;});var valid=values.filter(function(v){return v!==null;}),n=valid.length,total=sum(valid),avg=n?total/n:null,lo=n?Math.min.apply(null,valid):null,hi=n?Math.max.apply(null,valid):null,variance=n>1?valid.reduce(function(t,v){return t+Math.pow(v-avg,2);},0)/(n-1):null;
    return {n:n,total:n?total:null,average:avg,highest:hi,lowest:lo,range:n?hi-lo:null,sampleSD:variance===null?null:Math.sqrt(variance),values:values,achieved:typeof target==='number'?valid.filter(function(v){return lowerIsBetter?v<=target:v>=target;}).length:null,target:typeof target==='number'?target:null};
  }
  function statistics(sport,legacy){var f=family(sport),catalog=[],raw={
    basketball:[['points','Points'],['rebounds','Rebounds'],['assists','Assists'],['steals','Steals'],['blocks','Blocks'],['turnovers','Turnovers',true]],
    soccer:[['goals','Goals',false,['DEF','MID','FWD']],['assists','Assists',false,['DEF','MID','FWD']],['shots','Shots',false,['DEF','MID','FWD']],['shotsOnTarget','Shots on target',false,['DEF','MID','FWD']],['saves','Saves',false,['GK']],['goalsAllowed','Goals allowed',true,['GK']]],
    volleyball:[['kills','Kills',false,['OH','OPP','MB']],['assists','Assists',false,['S']],['digs','Digs'],['blocks','Blocks',false,['OH','OPP','MB']],['aces','Service aces'],['attackErrors','Attack errors',true,['OH','OPP','MB']]],
    football:[['passYards','Passing yards',false,['QB']],['passTd','Passing touchdowns',false,['QB']],['interceptionsThrown','Interceptions thrown',true,['QB']],['rushYards','Rushing yards',false,['QB','RB']],['rushTd','Rushing touchdowns',false,['QB','RB']],['receptions','Receptions',false,['RB','WR','TE']],['receivingYards','Receiving yards',false,['RB','WR','TE']],['receivingTd','Receiving touchdowns',false,['RB','WR','TE']],['tackles','Tackles',false,['DL','LB','DB']],['sacks','Sacks',false,['DL','LB']],['interceptions','Defensive interceptions',false,['LB','DB']],['sacksAllowed','Sacks allowed',true,['OL']],['fgMade','Field goals made',false,['K']],['puntYards','Punting yards',false,['P']]],
    baseball:[['hits','Hits',false,['C','IF','OF']],['hr','Home runs',false,['C','IF','OF']],['rbi','Runs batted in',false,['C','IF','OF']],['runs','Runs',false,['C','IF','OF']],['strikeouts','Pitching strikeouts',false,['P']],['earnedRuns','Earned runs',true,['P']]],
    softball:[['hits','Hits',false,['C','IF','OF']],['hr','Home runs',false,['C','IF','OF']],['rbi','Runs batted in',false,['C','IF','OF']],['runs','Runs',false,['C','IF','OF']],['strikeouts','Pitching strikeouts',false,['P']],['earnedRuns','Earned runs',true,['P']]]};
    if (!legacy) {
      if (f === 'basketball') raw[f].push(['offensiveRebounds','Offensive rebounds'],['defensiveRebounds','Defensive rebounds']);
      if (f === 'soccer') raw[f].push(
        ['keyPasses','Key passes',false,['MID','FWD','DEF']], ['passCompletions','Completed passes',false,['MID','FWD','DEF']],
        ['tacklesWon','Tackles won',false,['DEF','MID']], ['interceptions','Interceptions',false,['DEF','MID']],
        ['clearances','Clearances',false,['DEF']], ['cleanSheets','Clean sheets',false,['GK']], ['shotsFaced','Shots on target faced',false,['GK']]);
      if (f === 'volleyball') raw[f].push(['receptionErrors','Serve-receive errors',true,['L','OH','OPP']],
        ['receptions','Serves received',false,['L','OH','OPP']], ['serviceErrors','Service errors',true]);
      if (f === 'football') raw[f].push(['targets','Targets',false,['RB','WR','TE']], ['inside20','Punts inside the 20',false,['P']],
        ['extraPoints','Extra points',false,['K']], ['fgAttempts','Field goal attempts',false,['K']],
        ['passAttempts','Pass attempts',false,['QB']], ['rushAttempts','Carries',false,['RB']],
        ['snaps','Snaps',false,['OL','DL','LB','DB']], ['passBlockSnaps','Pass-blocking snaps',false,['OL']],
        ['punts','Punts',false,['P']]);
      if (f === 'baseball' || f === 'softball') {
        var bats = f === 'softball' ? ['C','IF','OF','P'] : ['C','IF','OF'];
        if (f === 'softball') raw[f].slice(0,4).forEach(function (row) { row[3] = bats; });
        raw[f].push(['battingStrikeouts','Batting strikeouts',true,bats],['walks','Walks',false,bats],
          ['steals','Stolen bases',false,bats], ['caughtStealing','Caught stealing',true,bats],
          ['putouts','Putouts',false,['C','IF','OF']], ['fieldingAssists','Fielding assists',false,['C','IF','OF']],
          ['runnersCaught','Runners caught stealing',false,['C']], ['errors','Fielding errors',true,['C','IF','OF']],
          ['hitsAllowed','Hits allowed',true,['P']],['walksAllowed','Walks allowed',true,['P']]);
      }
    }
    var all=rules().lineupConfig(sport).slots.reduce(function(a,s){s.positions.forEach(function(p){if(a.indexOf(p)===-1)a.push(p);});return a;},[]);
    raw[f].forEach(function(s){catalog.push({id:s[0],key:s[0],label:s[1],lowerIsBetter:!!s[2],positions:s[3]||all,kind:'total',opportunityKey:null,opportunityLabel:'Playing opportunities'});});
    if (!legacy) {
      rules().catalog(sport).forEach(function (r) {
        var key = r.denominatorTerms.length === 1 ? r.denominatorTerms[0].key : null;
        var labels = {outs:'Pitching outs',minutes:'Minutes',snaps:'Snaps',passBlockSnaps:'Pass-blocking snaps',
          battersFaced:'Batters faced',plateAppearances:'Plate appearances',gp:'Appearances',sets:'Sets played',ab:'At-bats'};
        catalog.push({id:'rate:'+r.id,label:r.label,positions:r.positions,lowerIsBetter:r.lowerIsBetter,
          kind:'rate',rateId:r.id,opportunityKey:key,opportunityLabel:labels[key] || r.denominatorLabel,
          format:r.format,formula:r.formula});
      });
      return catalog;
    }
    rules().catalog(sport,true).forEach(function(rate){var lower=/goalsAllowed|turnovers|interceptionsThrown|sacksAllowed|earnedRuns|attackErrors|serviceErrors|^era$/.test(rate.id);catalog.push({id:'rate:'+rate.id,label:rate.label,positions:rate.positions,lowerIsBetter:lower,kind:'rate',rateId:rate.id,opportunityKey:rate.denominatorTerms.length===1?rate.denominatorTerms[0].key:null,opportunityLabel:rate.denominatorLabel,formula:rate.numeratorTerms.map(function(t){return (t.factor===-1?'- ':'')+t.key;}).join(' + ')+' / '+rate.denominatorTerms.map(function(t){return t.key;}).join(' + ')+(rate.multiplier!==1?' × '+rate.multiplier:'')});});return catalog;
  }
  function legacyAnalysis(player,stat,sport){var rate=stat.kind==='rate'?rules().catalog(sport,true).filter(function(r){return r.id===stat.rateId;})[0]:null,u=unit(sport,player.position),values=[],opportunities=[],applicable=[];
    var diamondSport=['baseball','softball'].indexOf(family(sport))!==-1,pitching=diamondSport&&player.position==='P'&&(stat.kind==='total'?['strikeouts','earnedRuns'].indexOf(stat.key)!==-1:stat.rateId==='era'||/^strikeouts:|^earnedRuns:/.test(stat.rateId));
    function observed(log){if(!log.participated)return false;if(diamondSport&&player.position==='P'){return pitching?((log.stats.outs||0)+(log.stats.hitsAllowed||0)+(log.stats.walksAllowed||0)+(log.stats.earnedRuns||0)>0):(log.stats.plateAppearances||0)>0;}return true;}
    player.logs.forEach(function(log){var did=observed(log),stats=Object.assign({},log.stats,{gp:did?1:0}),calc=rate&&did?rules().calculate({position:player.position,stats:stats},rate):null;applicable.push(did);values.push(!did?null:rate?calc.value:typeof stats[stat.key]==='number'?stats[stat.key]:null);opportunities.push(!did?null:rate?calc.denominator:stats[u.key]===undefined?null:stats[u.key]);});
    var aggregate={gp:applicable.filter(Boolean).length};player.logs.forEach(function(log,i){if(applicable[i])Object.keys(log.stats).forEach(function(k){if(k!=='gp')aggregate[k]=(aggregate[k]||0)+log.stats[k];});});
    return Object.assign(summary(values),{rate:rate?rules().calculate({position:player.position,stats:aggregate},rate):null,opportunities:opportunities,opportunityKey:rate?stat.opportunityKey:u.key,opportunityLabel:rate?stat.opportunityLabel:u.label});
  }
  function analysis(player, stat, sport, legacy, catalog, previousSamples) {
    if (legacy) return legacyAnalysis(player, stat, sport);
    var rate = stat.kind === 'rate' ? (catalog || rules().catalog(sport)).find(function (r) { return r.id === stat.rateId; }) : null;
    if (stat.kind === 'rate' && !rate) return legacyAnalysis(player, stat, sport);
    var diamond = ['baseball','softball'].indexOf(family(sport)) >= 0;
    var pitcher = diamond && player.position === 'P';
    var pitching = pitcher && (stat.kind === 'total' ?
      ['strikeouts','earnedRuns','hitsAllowed','walksAllowed'].indexOf(stat.key) >= 0 :
      /^(era$|whip$|pitching|strikeouts:|earnedRuns:)/.test(stat.rateId));
    var fielding = diamond && /^(putouts|fieldingAssists|errors|runnersCaught|fieldingPct|caughtStealingPct)$/.test(stat.rateId || stat.key);
    var unitInfo = pitcher && !pitching ? {key:'plateAppearances',label:'Plate appearances'} : unit(sport, player.position);
    if (fielding) unitInfo = {key:null,label:stat.key === 'runnersCaught' ? 'Steal attempts against catcher' : 'Fielding chances'};
    var values = [], opportunities = [], atBats = [], aggregate = {gp:0};
    player.logs.forEach(function (log) {
      var stats = log.stats, observed = !!log.participated;
      if (observed && pitcher) {
        observed = pitching ? (stats.battersFaced || stats.outs || stats.hitsAllowed || stats.walksAllowed || stats.earnedRuns || 0) > 0 :
          (stats.plateAppearances || 0) > 0;
      }
      // A late fielding appearance need not include a trip to the plate.
      // Older snapshots retain the exact sample under which they were made.
      if (!previousSamples && diamond && !pitching && !fielding && stats.plateAppearances === 0) observed = false;
      // A shared goalkeeper appearance has no full-match clean sheet
      // opportunity. Its saves and goals allowed still count, including 0.
      if (!previousSamples && (stat.key === 'cleanSheets' || stat.rateId === 'cleanSheets:gp') && stats.minutes < 90)
        observed = false;
      var calc = observed && rate && rules().calculate({position:player.position,stats:stats},rate);
      var available = observed && (rate ? calc.denominator !== null : Number.isFinite(stats[stat.key]));
      var count = stats[unitInfo.key];
      if (fielding) count = stat.key === 'runnersCaught' ? stats.runnersCaught + stats.stealsAllowed :
        stats.putouts + stats.fieldingAssists + stats.errors;
      if (!previousSamples && fielding && !rate && !(count > 0)) available = false;
      values.push(!available ? null : rate ? calc.value : stats[stat.key]);
      opportunities.push(!available ? null : rate ? calc.denominator : Number.isFinite(count) ? count : null);
      if (rate && rate.secondNumeratorTerms) atBats.push(available ? calc.components[1].denominator : null);
      // Exclude unrecorded inputs as a group. Keep valid zeros, even games
      // with a zero rate denominator (e.g. walks in a game with zero AB).
      if (available) {
        aggregate.gp++;
        Object.keys(stats).forEach(function (k) {
          if (k !== 'gp' && Number.isFinite(stats[k])) aggregate[k] = (aggregate[k] || 0) + stats[k];
        });
      }
    });
    var out = Object.assign(summary(values), {
      rate:rate ? rules().calculate({position:player.position,stats:aggregate},rate) : null,
      opportunities:opportunities, opportunityKey:rate ? stat.opportunityKey : unitInfo.key,
      opportunityLabel:rate ? stat.opportunityLabel : unitInfo.label
    });
    if (atBats.length) out.atBats = atBats;
    return out;
  }
  function seasonTeams(league) { return [{id:'student',name:league.roster[0].team.name,logoId:league.roster[0].team.logoId,primaryColor:league.roster[0].team.primaryColor,secondaryColor:league.roster[0].team.secondaryColor,roster:league.roster}].concat(league.opponents); }
  function teamList(sources) { return sources.map(function(t){return {id:t.id,name:t.name,logoId:t.logoId,primaryColor:t.primaryColor,secondaryColor:t.secondaryColor||'#FFFFFF'};}); }
  function fixtureList(sources,fixtures,games) { return fixtures.map(function(g){var result=games.filter(function(p){return p.id===g.id;})[0],out={id:g.id,round:g.round,date:'Season Day '+(g.round*7),homeId:sources[g.home].id,awayId:sources[g.away].id,status:result?'final':'scheduled'};if(result){out.homeScore=result.homeScore;out.awayScore=result.awayScore;}return out;}); }
  function decodeGames(saved, sources, fixtures, recorded, scoresOnly) {
    return recorded.map(function (g) {
      var fixture = fixtures.find(function (s) { return s.round === g[0] && s.home === g[1] && s.away === g[2]; });
      var result = { id: fixture.id, round: g[0], date: 'Season Day ' + (g[0] * 7), homeId: sources[g[1]].id,
        awayId: sources[g[2]].id, homeScore: g[3], awayScore: g[4] };
      if (scoresOnly) return result;
      result.details = copy(g[5]);
      result.boxScores = [g[1], g[2]].map(function (team, i) {
        var rows = decode(saved.sportKey, sources[team].roster, g[6 + i], saved.starters[team], saved.coachedGameId === fixture.id, g[5].statsVersion);
        // These rows and their stats were just decoded. Exclude the roster
        // reference directly, without serializing every private player report.
        rows.forEach(function (row) { delete row.player; });
        return { teamId: sources[team].id, players: rows, totals: totals(rows) };
      });
      return result;
    });
  }
  // The full student view and saved-decision checks share exactly the same
  // eligibility and analysis. Under the storage lock, validation only needs
  // the players and statistics referred to by the saved choices.
  function performances(saved, league, ownGames, legacyStats, choices) {
    var rates = rules().catalog(saved.sportKey, legacyStats);
    var stats = statistics(saved.sportKey, legacyStats), roster = league.roster;
    if (choices) {
      stats = stats.filter(function (s) { return choices.some(function (d) { return d.statisticId === s.id; }); });
      roster = roster.filter(function (p) {
        return choices.some(function (d) { return p.id === d.starterId || p.id === d.reserveId; });
      });
    }
    var players = roster.map(function (p) {
      var starter = saved.starters[0].indexOf(p.id) !== -1;
      var logs = ownGames.map(function (g) {
        var team = g.boxScores.find(function (b) { return b.teamId === 'student'; });
        var box = team.players.find(function (row) { return row.playerId === p.id; });
        return { gameId: g.id, round: g.round, date: g.date, opponentId: g.homeId === 'student' ? g.awayId : g.homeId,
          participated: box.participated, stats: copy(box.stats) };
      });
      var player = { id: p.id, name: p.name, position: p.position, starter: starter,
        role: starter ? 'Opening lineup' : 'Reserve', logs: logs, totals: totals(logs), analyses: {} };
      stats.forEach(function (stat) {
        if (stat.positions.indexOf(p.position) >= 0)
          player.analyses[stat.id] = analysis(player, stat, saved.sportKey, legacyStats, rates, saved.profileVersion !== 1);
      });
      return player;
    });
    var pairs = [];
    players.filter(function (p) { return p.starter; }).forEach(function (a) {
      players.filter(function (p) { return !p.starter && p.position === a.position; }).forEach(function (b) {
        var measured = stats.filter(function (s) {
          return s.positions.indexOf(a.position) >= 0 && a.analyses[s.id].n >= 2 && b.analyses[s.id].n >= 2;
        });
        if (!measured.length) return;
        // Validate archives against the original observation rule. Current
        // choices require an informative comparison. A saved selection that
        // predates this filter can still be reopened for its exact pair.
        var menu = choices || legacyStats ? {statisticIds:measured.map(function (s) { return s.id; })} :
          options().select(saved.sportKey,[a,b],measured,2);
        if (!choices && !legacyStats) {
          [saved.decision,saved.currentPlan,saved.planDraft].forEach(function (d) {
            if (d && d.starterId === a.id && d.reserveId === b.id && menu.statisticIds.indexOf(d.statisticId) < 0 &&
                measured.some(function (s) { return s.id === d.statisticId; })) {
              menu.statisticIds.push(d.statisticId);
              if (!menu.savedStatisticIds) menu.savedStatisticIds = [];
              menu.savedStatisticIds.push(d.statisticId);
            }
          });
        }
        if (menu.statisticIds.length) pairs.push(Object.assign({ starterId: a.id, reserveId: b.id,
          position: a.position, opportunityLabel: unit(saved.sportKey, a.position).label }, menu));
      });
    });
    return { sportKey: saved.sportKey, statistics: stats, players: players, pairs: pairs };
  }
  function project(saved,league,skipNews,legacyStats){
    validate(saved);
    // The opening schedule must show the same round-10 bye as Coaches Poll.
    var fixtures = calendar(1).filter(function (g) { return g.round <= 10; });
    var f = family(saved.sportKey), sources = seasonTeams(league), games = decodeGames(saved, sources, fixtures, saved.games);
    var standings=sources.map(function(t){return {teamId:t.id,name:t.name,played:0,wins:0,losses:0,draws:0,points:0,for:0,against:0,rank:0};});
    games.forEach(function(g){var h=standings.filter(function(s){return s.teamId===g.homeId;})[0],a=standings.filter(function(s){return s.teamId===g.awayId;})[0];h.played++;a.played++;h.for+=g.homeScore;h.against+=g.awayScore;a.for+=g.awayScore;a.against+=g.homeScore;if(g.homeScore===g.awayScore){h.draws++;a.draws++;h.points++;a.points++;}else{var win=g.homeScore>g.awayScore?h:a,lose=win===h?a:h;win.wins++;lose.losses++;win.points+=f==='soccer'?3:2;}});
    standings.sort(function(a,b){return (f==='soccer'?b.points-a.points:b.wins-a.wins)||(b.for-b.against)-(a.for-a.against)||a.teamId.localeCompare(b.teamId);});standings.forEach(function(row,i){row.rank=i+1;});
    var ownGames = games.filter(function (g) { return g.homeId === 'student' || g.awayId === 'student'; });
    var data = performances(saved, league, ownGames, legacyStats);
    var teamTotals={};ownGames.forEach(function(g){var t=g.boxScores.filter(function(b){return b.teamId==='student';})[0].totals;Object.keys(t).forEach(function(k){teamTotals[k]=(teamTotals[k]||0)+t[k];});});
    var projected={schemaVersion:1,engineVersion:saved.engineVersion,sportKey:saved.sportKey,seasonLabel:'2026 season',completedGames:ownGames.length,throughRound:saved.throughRound,teams:teamList(sources),standings:standings,schedule:fixtureList(sources,fixtures,games),games:games,players:data.players,statistics:data.statistics,pairs:data.pairs,news:skipNews?[]:saved.newsPacked?newsRules().unpack(saved.newsPacked):copy(saved.news||[]),decision:saved.decision?copy(saved.decision):null,teamTotals:teamTotals};
    // The original submission is durable course evidence. A later draft can
    // change the editor without changing either completion or the active plan.
    projected.originalDecision = projected.decision && projected.decision.confirmed ? projected.decision : null;
    projected.activeDecision = saved.currentPlan ? decisionFor(projected, saved.currentPlan) : projected.originalDecision;
    if (saved.currentPlan) projected.activeDecision.usageAdjustment.effectiveAfterGame = saved.planAfterGame;
    if (saved.planDraft) projected.decision = decisionFor(projected, saved.planDraft);
    else if (projected.activeDecision) projected.decision = projected.activeDecision;
    // Round-seven coverage describes the original assignment. A new draft
    // or later revision must never change an earlier coaching story.
    if (!skipNews) projected.media = newsRules().edition(Object.assign({}, projected,
      { decision: projected.originalDecision }));
    return projected;
  }
  function comparison(saved,league,starterId,reserveId,statisticId,target){var view=project(saved,league),pair=view.pairs.filter(function(p){return p.starterId===starterId&&p.reserveId===reserveId&&p.statisticIds.indexOf(statisticId)!==-1;})[0];if(!pair)fail('Choose comparable opening-lineup and reserve players with recorded performances.');var stat=view.statistics.filter(function(s){return s.id===statisticId;})[0],a=view.players.filter(function(p){return p.id===starterId;})[0],b=view.players.filter(function(p){return p.id===reserveId;})[0];return {starter:Object.assign({},a.analyses[statisticId],summary(a.analyses[statisticId].values,target,stat.lowerIsBetter)),reserve:Object.assign({},b.analyses[statisticId],summary(b.analyses[statisticId].values,target,stat.lowerIsBetter)),statistic:stat};}
  function adjustmentFor(sport, position, action) {
    return { starterId: action.starterId, reserveId: action.reserveId, position: position,
      unit: unit(sport, position).key, direction: action.adjustment,
      starterMultiplier: action.adjustment === 'more' ? 0.85 : action.adjustment === 'less' ? 1.15 : 1,
      reserveMultiplier: action.adjustment === 'more' ? 1.25 : action.adjustment === 'less' ? 0.75 : 1,
      effectiveAfterGame: 5 };
  }
  function decisionFor(view, action) {
    if (!action || Object.keys(action).some(function (k) {
      return ['starterId','reserveId','statisticId','adjustment','confirm','recordedAt'].indexOf(k) === -1;
    }) || typeof action.confirm !== 'boolean' || typeof action.recordedAt !== 'string' ||
        !isFinite(Date.parse(action.recordedAt)) || ['more','same','less'].indexOf(action.adjustment) === -1)
      fail('Select two eligible players, a statistic and one playing-time decision.');
    var pair = view.pairs.find(function (p) {
      return p.starterId === action.starterId && p.reserveId === action.reserveId &&
        p.statisticIds.indexOf(action.statisticId) !== -1;
    });
    if (!pair) fail('Choose an eligible reserve and a statistic recorded for both players.');
    var a = view.players.find(function (p) { return p.id === pair.starterId; });
    var b = view.players.find(function (p) { return p.id === pair.reserveId; });
    var stat = view.statistics.find(function (s) { return s.id === action.statisticId; });
    function snapshot(p) {
      return { id: p.id, name: p.name, position: p.position, role: p.role,
        logs: p.logs.map(function (log) {
          return { gameId: log.gameId, participated: log.participated, statistics: copy(log.stats) };
        }), analysis: copy(p.analyses[stat.id]) };
    }
    return { starterId: a.id, reserveId: b.id, statisticId: stat.id, adjustment: action.adjustment,
      confirmed: action.confirm, updatedAt: action.recordedAt,
      snapshot: { starter: snapshot(a), reserve: snapshot(b), statistic: copy(stat),
        comparison: { starter: copy(a.analyses[stat.id]), reserve: copy(b.analyses[stat.id]) } },
      usageAdjustment: action.confirm ? adjustmentFor(view.sportKey, a.position, action) : null };
  }
  function gamesCommitted(state) {
    var segments = state && state.poll ? state.poll.segments : [];
    var played = segments.reduce(function (n, part) { return n + part.games.filter(studentGame).length; }, 5);
    if (state && state.fixtures) {
      played += state.fixtures.finals.length + Number(!!(state.fixtures.active && state.fixtures.active.game));
    }
    // Once a coached game starts, its plan is committed even before posting.
    return state && state.coach && state.coach.game && state.poll.checkpoint !== 'coach' ? played + 1 : played;
  }
  function applyDecision(saved, league, action, legacyStats, state) {
    var next = copy(saved), decision = decisionFor(project(saved, league, true, legacyStats), action);
    // Preserve the complete first confirmed snapshot, including legacy data.
    // Subsequent edits reference the same immutable game vectors. Bound this
    // record to one active selection and one draft regardless of edit count.
    if (!saved.decision || !saved.decision.confirmed) next.decision = decision;
    else if (decision.confirmed) {
      next.currentPlan = copy(action);
      next.planAfterGame = gamesCommitted(state);
      delete next.planDraft;
    } else next.planDraft = copy(action);
    return validate(next);
  }
  function activePlan(league, played) {
    var saved = league.season, choice = saved && saved.currentPlan;
    if (!saved || !saved.decision || !saved.decision.confirmed) fail('Confirm your playing-time decision first.');
    if (!choice) return planSnapshot(saved.decision);
    var player = league.roster.find(function (p) { return p.id === choice.starterId; });
    if (!player || !choice.confirm) fail('The current playing-time decision is invalid.');
    var usage = adjustmentFor(league.sportKey, player.position, choice);
    // An explicit instructor rewind can remove later games without clearing
    // Week 3. Apply the retained configuration to the next unplayed fixture.
    usage.effectiveAfterGame = played == null ? saved.planAfterGame : Math.min(played, saved.planAfterGame);
    return { statisticId: choice.statisticId, usageAdjustment: usage };
  }
  function planSnapshot(decision) {
    return { statisticId: decision.statisticId, usageAdjustment: copy(decision.usageAdjustment) };
  }
  function lineupPlan(ids, a) {
    return { starterId: a.starterId, reserveId: a.reserveId, direction: a.direction,
      applies: ids.indexOf(a.starterId) >= 0 && ids.indexOf(a.reserveId) < 0 };
  }
  function confirmedStarters(league) {
    if (!league.lineup || !league.lineup.confirmed) fail('Confirm your starting lineup before playing.');
    return league.lineup.assignments.filter(function (a) { return a.playerId; }).map(function (a) { return a.playerId; });
  }
  function validateVectors(games,throughRound){
    var seen={};games.forEach(function(g){var k=g[0]+'-'+g[1]+'-'+g[2];if(!Array.isArray(g)||g.length!==8||!Number.isInteger(g[0])||g[0]<1||g[0]>throughRound||!Number.isInteger(g[1])||!Number.isInteger(g[2])||g[1]<0||g[2]<0||g[1]>4||g[2]>4||g[1]===g[2]||seen[k]||!Number.isInteger(g[3])||!Number.isInteger(g[4])||g[3]<0||g[4]<0||!g[5]||!Array.isArray(g[6])||!Array.isArray(g[7]))fail('The saved game results are invalid.');seen[k]=true;[g[6],g[7]].forEach(function(rows){var ids={};rows.forEach(function(row){if(!Array.isArray(row)||row.length!==2||!Number.isInteger(row[0])||row[0]<0||ids[row[0]]||!Array.isArray(row[1])||!numbers(row[1],g[5].statsVersion).every(function(v){return typeof v==='number'&&isFinite(v)&&(v>=0||g[5].statsVersion===4);}))fail('The saved performance record is invalid.');ids[row[0]]=true;});});});
  }
  function validateScores(saved, games, rosters) {
      var f = family(saved.sportKey);
      games.forEach(function (g) {
        var coached = !!saved.coachedGameId && studentGame(g);
        if (g[5].statsVersion !== undefined && g[5].statsVersion !== 2 &&
            !(coached && [3,4].includes(g[5].statsVersion))) fail('Unknown statistics version.');
        var boxes = [g[1], g[2]].map(function (team, i) {
          var roster = rosters[team], rows = g[6 + i];
          rows.forEach(function (row) {
            var p = roster[row[0]], values = numbers(row[1],g[5].statsVersion);
            if (!p || values.length !== statKeys(saved.sportKey, p.position, coached, g[5].statsVersion).length ||
                values[0] !== 1 || !values.every(Number.isSafeInteger) ||
                values.some(function(n,j){return n<0 && !['rushYards','passYards','receivingYards','puntReturnYards','kickReturnYards','returnYards'].includes(statKeys(saved.sportKey,p.position,coached,g[5].statsVersion)[j]);})) fail('The saved sport statistics are invalid.');
          });
          return decode(saved.sportKey, roster, rows, saved.starters[team], coached, g[5].statsVersion);
        }), t = boxes.map(totals);
        for(var side=0;side<2;side++){var own=t[side],other=t[1-side],score=g[side+3],otherScore=g[4-side],bad=false;
          var live=g[5].statsVersion===4;
          if (live && f==='soccer') {
            bad=own.goals+other.ownGoals!==score||own.minutes!==990-g[5].shortMinutes[side]||
              own.goalsAllowed!==otherScore||own.saves+own.goalsAllowed!==other.shotsOnTarget+own.ownGoals||
              own.shotsFaced!==other.shotsOnTarget;
          } else if(f==='basketball')bad=own.points!==score||own.minutes!==200+25*g[5].overtimes||own.points!==2*own.fgm+own.threePm+(own.ftm||0)||own.fgm>own.fga||own.threePm>own.threePa||own.ftm>own.fta;
          else if(f==='soccer')bad=own.goals!==score||own.minutes!==990||own.goalsAllowed!==otherScore||own.saves+own.goalsAllowed!==other.shotsOnTarget;
          else if(f==='volleyball'){var setPoints=g[5].sets.reduce(function(n,set){return n+set[side];},0),setWins=g[5].sets.filter(function(set){return set[side]>set[1-side];}).length;bad=setWins!==score||own.kills+own.aces+(g[5].statsVersion>=2?0:own.blocks)+other.attackErrors+other.serviceErrors+(live?other.ballHandlingErrors+other.netViolations:0)!==setPoints||own.assists!==own.kills;}
          else if(f==='football'){
            var tries = g[5].twoPoints || [0,0], touchdowns = (own.passTd||0)+(own.rushTd||0)+(own.defensiveTd||0);
            bad=!Array.isArray(tries)||tries.length!==2||!Number.isInteger(tries[side])||tries[side]<0||
              tries[side]+(own.extraPoints||0)>touchdowns+Math.max(0,(g[5].overtimes||0)-2)||
              score!==6*touchdowns+3*(own.fgMade||0)+(own.extraPoints||0)+2*(tries[side]+(own.safeties||0)+(own.defensiveTries||0))||
              own.passCompletions!==own.receptions||own.passYards!==own.receivingYards||own.passTd!==own.receivingTd||
              own.interceptionsThrown!==other.interceptions||own.sacksAllowed!==other.sacks;
          }
          else {
            bad = own.runs !== score || (live ? own.rbi > score : own.rbi !== score) || own.earnedRuns + (own.unearnedRuns || 0) !== otherScore ||
              own.hits !== other.hitsAllowed || own.walks !== other.walksAllowed;
            if (g[5].statsVersion >= 2) {
              bad = bad || own.plateAppearances !== own.ab + own.walks + (own.hbp || 0) + (own.sacHits || 0) + (own.sacFlies || 0) ||
                own.plateAppearances !== other.battersFaced || own.battingStrikeouts !== other.strikeouts ||
                own.steals !== other.stealsAllowed || own.caughtStealing !== other.runnersCaught || own.putouts !== own.outs;
            }
            if (coached && !live) {
              bad = bad || !Array.isArray(g[5].sacHits) || g[5].sacHits.length !== 2 ||
                own.sacHits !== g[5].sacHits[side] ||
                own.plateAppearances !== own.ab + own.walks + (own.hbp || 0) + (own.sacHits || 0) + (own.sacFlies || 0);
            }
          }
          if (g[5].statsVersion >= 2) {
            if (f === 'football') bad = bad || own.passAttempts !== own.targets ||
              own.passBlockSnaps !== 5 * (own.passAttempts + (own.sacksAllowed || 0)) || own.inside20 > own.punts;
            if (f === 'soccer') bad = bad || own.passCompletions > own.passAttempts ||
              own.tacklesWon > own.tackles || own.keyPasses > own.shots - own.goals || own.interceptions > other.passAttempts - other.passCompletions;
            if (f === 'volleyball') bad = bad || own.receptionErrors !== other.aces ||
              own.receptionErrors > own.receptions || own.attackErrors < other.blocks;
          }
          if(bad)fail('The saved score and player performances do not reconcile.');
        }
      });
  }
  function validate(saved,league){
    if (saved && saved.profileVersion !== undefined && saved.profileVersion !== 1) fail('This season profile is unavailable.');
    if(!saved||saved.schemaVersion!==1||saved.engineVersion!==VERSION||!KEYS[family(saved.sportKey||'')]||typeof saved.seed!=='string'||!Array.isArray(saved.starters)||saved.starters.length!==5||!saved.starters.every(function(a){return Array.isArray(a)&&a.every(function(id,i){return typeof id==='string'&&a.indexOf(id)===i;});})||!Array.isArray(saved.games)||saved.games.length>20||!Number.isInteger(saved.throughRound)||saved.throughRound<0||saved.throughRound>10||(!Array.isArray(saved.news)&&!saved.newsPacked))fail('The saved season is invalid.');
    validateVectors(saved.games,saved.throughRound);
    if(saved.decision&&(!saved.decision.snapshot||typeof saved.decision.confirmed!=='boolean'||['more','same','less'].indexOf(saved.decision.adjustment)===-1))fail('The saved playing-time decision is invalid.');
    if (saved.currentPlan !== undefined && (!saved.currentPlan || saved.currentPlan.confirm !== true ||
          !Number.isInteger(saved.planAfterGame) || saved.planAfterGame < 5 || saved.planAfterGame > 24) ||
        !saved.currentPlan && saved.planAfterGame !== undefined ||
        saved.planDraft !== undefined && (!saved.planDraft || saved.planDraft.confirm !== false) ||
        (saved.currentPlan || saved.planDraft) && !(saved.decision && saved.decision.confirmed))
      fail('A management revision needs its original Week 3 confirmation.');
    var fixtures=schedule().filter(function(g){return g.round<=saved.throughRound;}),own=saved.games.filter(function(g){return g[1]===0||g[2]===0;});
    if(saved.games.length!==fixtures.length||own.length!==5||saved.games.some(function(g){return !fixtures.some(function(f){return f.round===g[0]&&f.home===g[1]&&f.away===g[2];});}))fail('The saved schedule is incomplete.');
    var archive=saved.newsPacked?newsRules().unpack(saved.newsPacked):saved.news;
    if(archive.length>saved.throughRound*2||archive.some(function(n,i){return !n||typeof n.id!=='string'||archive.some(function(other,j){return i!==j&&other.id===n.id;})||typeof n.headline!=='string'||!Array.isArray(n.paragraphs)||!Number.isInteger(n.round)||n.round>saved.throughRound||n.round<1;}))fail('The saved news archive is invalid.');
    if(league){if(saved.sportKey!==league.sportKey)fail('The saved season sport does not match its league.');var rosters=[league.roster].concat(league.opponents.map(function(t){return t.roster;}));
      saved.starters.forEach(function(ids,team){if(ids.some(function(id){return !rosters[team].some(function(p){return p.id===id;});}))fail('The saved opening lineup is invalid.');});
      validateScores(saved,saved.games,rosters);
      if (saved.decision) {
        var d = saved.decision;
        var action = { starterId: d.starterId, reserveId: d.reserveId, statisticId: d.statisticId,
          adjustment: d.adjustment, confirm: d.confirmed, recordedAt: d.updatedAt };
        // Validate later selections against the original observations even
        // when the first submission used an earlier statistics dictionary.
        var games = decodeGames(saved, seasonTeams(league), fixtures, own);
        var current = performances(saved, league, games, false, [action, saved.currentPlan, saved.planDraft].filter(Boolean));
        if (saved.currentPlan) decisionFor(current, saved.currentPlan);
        if (saved.planDraft) decisionFor(current, saved.planDraft);
        function matches(view) {
          try { return JSON.stringify(decisionFor(view, action)) === JSON.stringify(d); }
          catch (e) { if (e.leagueCode !== 'VALIDATION') throw e; return false; }
        }
        if (!matches(current) && !matches(performances(saved, league, games, true, [action])))
          fail('The saved decision snapshot does not match its recorded performances.');
      }
    }
    return saved;
  }
  // Keep the original five-team calendar through round 9. Move the third
  // cycle's opening bye ahead of the final two fixtures of cycle 2.
  function calendar(version) {
    if (version !== 1) fail('This season calendar is unavailable.');
    return schedule(6).map(function (g) {
      var round = g.round === 10 ? 11 : g.round === 11 ? 10 : g.round;
      return { id: g.id.replace(/^g-\d+-/, 'g-' + round + '-'), round: round, home: g.home, away: g.away };
    }).sort(function (a, b) { return a.round - b.round; });
  }
  // The flex round is scheduled once, just after the round 11 edition.
  // Earlier fixtures never change. Permuting two mirrored rotations as a
  // block, then exchanging rounds 12 and 22, preserves every team pairing,
  // both venues and the entire round 13 coaching assignment.
  function flexCalendar(draw) {
    if (!Array.isArray(draw) || draw.length !== 5 || draw[0] !== 0 ||
        [1,2,3,4].some(function (n) { return draw.indexOf(n) < 0; })) fail('Check the round 12 draw.');
    return calendar(1).map(function (g) {
      var remap = g.round >= 16 && g.round <= 25;
      var home = remap ? draw[g.home] : g.home, away = remap ? draw[g.away] : g.away;
      var round = g.round === 12 ? 22 : g.round === 22 ? 12 : g.round;
      return { id:'g-' + round + '-' + Math.min(home,away) + '-' + Math.max(home,away), round:round, home:home, away:away };
    }).sort(function (a,b) { return a.round - b.round; });
  }
  function publishedCalendar(segments, opening) {
    var part = segments && segments.find(function (s) { return s && s.fromRound === 11; });
    var announced = part && part.fixtureOrder !== undefined;
    var fixtures = announced ? flexCalendar(part.fixtureOrder) : calendar(1);
    if (!announced && opening && opening.profileVersion === 1) {
      return fixtures.filter(function (g) { return g.round <= 11; });
    }
    // Once the two Game Plan finals are posted, move the home leg of
    // the round 20/25 pairing to round 20. Both draw versions mirror
    // these two dates. The opponents, fixture IDs, rotations, byes and
    // every already forecast or completed game stay unchanged.
    if (segments && segments.some(function (s) { return s && s.throughRound === 18 && s.coachedGameId; })) {
      fixtures.forEach(function (g) {
        if ((g.round === 20 || g.round === 25) && (!g.home || !g.away)) {
          var home = g.home; g.home = g.away; g.away = home;
        }
      });
    }
    return fixtures;
  }
  function scheduleNext(league, poll) {
    var part = poll.segments[poll.segments.length - 1];
    if (league.season.profileVersion !== 1 || part.fromRound !== 11 || part.throughRound !== 11 ||
        part.fixtureOrder !== undefined || poll.editions[poll.editions.length - 1].round !== 11) fail('Check the scheduling checkpoint.');
    var ranking = typeof RankingCore !== 'undefined' ? RankingCore : require('../../site/assets/rankings.js');
    var polls = typeof PollCore !== 'undefined' ? PollCore : require('./Poll.gs');
    var view = scoreHistory(league, poll.segments);
    var snapshot = ranking.snapshot(view, poll.editions, 11, polls);
    var rows = ranking.rank(snapshot, ranking.defaults(view.sportKey));
    var teams = view.teams.map(function (t) { return rows.find(function (r) { return t.id === r.teamId; }); });
    var adjacent = calendar(1).filter(function (g) { return g.round === 11 || g.round === 13; });
    // Pair clubs with contrasting strengths or a tight race. Neither
    // simulator nor student predictions are consulted. The spread below
    // tests the same weighted mean at equal, 3:1 and 7:1 relative weights.
    function race(i,j) {
      var a = teams[i], b = teams[j], gap = a.score - b.score;
      var differences = ['winPct','margin','sos','elo'].map(function (k) {
        return a.normalized[k] - b.normalized[k];
      });
      function switches(ratio) {
        var changes = differences.map(function (d) { return 4 * gap + (ratio-1) * d; });
        return changes.some(function (d) { return d < -1e-7; }) && changes.some(function (d) { return d > 1e-7; });
      }
      return { close: Math.abs(gap) < 6, switchable: switches(3), contrast: switches(7),
        split: (a.pollRank-b.pollRank)*(a.eloRank-b.eloRank) < 0,
        repeat: adjacent.some(function (g) { return g.home === i && g.away === j || g.home === j && g.away === i; }) };
    }
    // Round 22's template is 4 vs 0 and 2 vs 1. Each possible matching
    // with a student fixture has two orientations for the second game.
    var random = rng(league.season.seed + '|flex|1'), best = -Infinity, order = [1,2,3,4];
    order.forEach(function (opponent) {
      var first = race(0, opponent);
      order.filter(function (id) { return id !== opponent; }).forEach(function (bye) {
        var others = shuffle(order.filter(function (id) { return id !== opponent && id !== bye; }), random);
        var second = race(others[0], others[1]);
        var priority = 18 * (first.switchable || second.switchable) + 14 * (first.contrast || second.contrast) +
          12 * (first.split || second.split) + 3 * (first.switchable && second.switchable) +
          2 * (first.close || second.close) - 5 * (Number(first.repeat) + Number(second.repeat)) + random();
        if (priority > best) {
          best = priority;
          part.fixtureOrder = [0, others[0], others[1], bye, opponent];
        }
      });
    });
  }
  function studentGame(g) { return g[1] === 0 || g[2] === 0; }
  function nextStudentFixture(afterRound, segments) {
    var fixture = publishedCalendar(segments).find(function (g) {
      return g.round > afterRound && (g.home === 0 || g.away === 0);
    });
    if (!fixture) fail('No further student game is scheduled.');
    return fixture;
  }
  function fixturesBetween(first, last, segments) {
    if (!Number.isInteger(first) || !Number.isInteger(last) || first < 8 || last < first ||
        last - first >= 3 || last > 30) fail('Choose a supported season checkpoint.');
    return publishedCalendar(segments).filter(function (g) { return g.round >= first && g.round <= last; });
  }
  function preview(league, state, flags) {
    var ids, stage, fixtures, coach = league.coach, day = league.gameDay;
    if (!state.season && flags.currentSeason) {
      stage = 'season';
      var matches = calendar(1), fifth = matches.filter(function (g) { return !g.home || !g.away; })[4];
      fixtures = matches.filter(function (g) { return g.round <= fifth.round; });
      ids = confirmedStarters(league);
    } else {
      if (!state.poll && flags.coachesPoll) {
        stage = 'opening';
        ids = confirmedStarters(league);
      } else if (state.poll && state.poll.checkpoint === 'opening' && state.poll.ballot &&
          state.poll.ballot.confirmed && (flags.coachesPoll || flags.gameDay)) stage = 'nightOff';
      else if (day && ['first', 'second'].indexOf(day.stage) >= 0) {
        stage = day.stage;
        ids = day.starterIds;
      } else if (coach && coach.stage === 'pregame') {
        stage = 'coach';
        ids = coach.starterIds;
      } else return null;
      var polls = typeof PollCore !== 'undefined' ? PollCore : require('./Poll.gs');
      fixtures = fixturesBetween((state.poll ? state.poll.segments.slice(-1)[0] : state.season).throughRound + 1,
        polls.nextRound(state.poll), state.poll && state.poll.segments);
    }
    var teams = seasonTeams(league);
    var plan = stage === 'coach' ? coach.plan :
      ids && state.season && flags.playingTime ? lineupPlan(ids, activePlan({
        sportKey: league.sportKey, roster: league.roster, season: state.season
      }).usageAdjustment) : null;
    return { stage: stage, teams: teams.map(function (t) { return { id: t.id, name: t.name }; }),
      fixtures: fixtureList(teams, fixtures, []),
      starterIds: ids && (flags.startingLineup || stage === 'first' || stage === 'second' || stage === 'coach') ?
        ids.slice() : [], plan: plan,
      playingTimeDraft: !!(plan && flags.playingTime && state.season.planDraft) };
  }
  // The original slot order stays authoritative, including multiple slots
  // for one position. Check a new lineup without changing historical roles.
  function validStarters(league, ids) {
    var opening = league && league.season && league.season.starters[0];
    if (!Array.isArray(opening) || !opening.length || !Array.isArray(ids) || ids.length !== opening.length) return false;
    return opening.every(function (old, i) {
      var original = league.roster.find(function (p) { return p.id === old; });
      return original && ids.indexOf(ids[i]) === i && league.roster.some(function (p) {
        return p.id === ids[i] && p.position === original.position;
      });
    });
  }
  function segmentLineup(opening, part) {
    return part.starterIds ? { sportKey: opening.sportKey, coachedGameId: part.coachedGameId,
      starters: [part.starterIds].concat(opening.starters.slice(1)) } : opening;
  }
  // Each segment contains only the new games, with its own engine/calendar
  // version. Only an authorized mutation can supply a target round. No
  // lookahead or simulation runs when listing fixtures or inspecting results.
  function playSegment(league, segments, throughRound, starterIds, coached) {
    var opening = league.season;
    var first = (segments.length ? segments[segments.length - 1] : opening).throughRound + 1;
    var pollOpening = first === 8 && throughRound === 9;
    if (pollOpening) starterIds = confirmedStarters(league);
    var managed = starterIds !== undefined;
    var target = coached && nextStudentFixture(first - 1, segments);
    if (coached && (!managed || coached.id !== target.id || throughRound !== target.round || !coached.result)) {
      fail('The coached game does not match the next scheduled opponent.');
    }
    if (managed && (!pollOpening && (first < 11 || !coached && first !== throughRound) || !validStarters(league, starterIds))) {
      fail('Choose one eligible starter in each Game Day slot.');
    }
    var previous = segments.reduce(function (n, part) { return n + part.games.filter(studentGame).length; }, 5);
    var decision = coached && coached.plan || activePlan(league, previous);
    var teams = seasonTeams(league), adjustment = copy(decision.usageAdjustment);
    // A new start takes precedence over a Week 3 reserve instruction. The
    // plan resumes in any game where both players are back in those roles.
    var applyPlan = managed && lineupPlan(starterIds, adjustment).applies;
    function side(index) {
      return { roster: teams[index].roster, starters: managed && index === 0 ? starterIds : opening.starters[index],
        usageAdjustment: index === 0 && applyPlan ? adjustment : null };
    }
    var engine = managed ? GAME_DAY_VERSION : VERSION;
    if (opening.profileVersion === 1 && first > 11 && !segments.some(function (s) { return s.fromRound === 11 && s.fixtureOrder; }))
      fail('The round 12 fixtures have not been announced.');
    var games = fixturesBetween(first, throughRound, segments).map(function (g) {
      // No automatic result ever exists for the coached game, even transiently.
      // The same compact encoding is used for the event ledger and the league.
      if (coached && g.id === target.id) return coachedVector(league, g, coached.result);
      var result = simulateGame({ sportKey: league.sportKey, home: side(g.home), away: side(g.away),
        seed: opening.seed + '|game|' + g.id, gameIndex: previous, engineVersion: engine, profileVersion: opening.profileVersion,
        formShift: fixtureForm(opening.profileVersion, opening.seed, g), statsVersion: opening.games[0][5].statsVersion });
      if (g.home === 0 || g.away === 0) previous++;
      return [g.round, g.home, g.away, result.homeScore, result.awayScore, result.details,
        encode(league.sportKey, teams[g.home].roster, result.home, false, result.details.statsVersion),
        encode(league.sportKey, teams[g.away].roster, result.away, false, result.details.statsVersion)];
    });
    var part = { version: 1, engineVersion: engine, fromRound: first, throughRound: throughRound,
      usageAdjustment: adjustment, statisticId: decision.statisticId, games: games };
    if (managed) part.starterIds = starterIds.slice();
    if (coached) { part.coachedGameId = target.id; part.coachVersion = 1; }
    return part;
  }
  function coachedVector(league, fixture, result) {
    var teams = seasonTeams(league);
    function side(index, rows) {
      var roster = teams[index].roster;
      if (!Array.isArray(rows) || rows.length !== roster.length) fail('A coached box score is incomplete.');
      var normalized = roster.map(function (p) {
        var row = rows.find(function (r) { return r && r.player && r.player.id === p.id; });
        if (!row || !row.stats || [0,1].indexOf(row.stats.gp) < 0) fail('A coached player record is missing.');
        return { player: p, stats: row.stats };
      });
      return encode(league.sportKey, roster, normalized, true, result.details.statsVersion);
    }
    return [fixture.round, fixture.home, fixture.away, result.homeScore, result.awayScore,
      copy(result.details), side(fixture.home, result.home), side(fixture.away, result.away)];
  }
  // Historical validation is independent of the current configuration.
  // The selected pair always refers to their roles in the opening five.
  function validatePlan(league, plan, played) {
    var opening = league.season, a = plan && plan.usageAdjustment;
    if (!opening || opening.throughRound !== 7 || opening.sportKey !== league.sportKey || !a ||
        !Number.isInteger(a.effectiveAfterGame) || a.effectiveAfterGame < 5 || a.effectiveAfterGame > played ||
        ['more', 'less', 'same'].indexOf(a.direction) < 0 ||
        [a.starterId, a.reserveId].some(function (id, i) {
          return (opening.starters[0].indexOf(id) !== -1) !== (i === 0) ||
            !league.roster.some(function (p) { return p.id === id && p.position === a.position; });
        })) fail('The historical role decision is invalid.');
    var expected = adjustmentFor(league.sportKey, a.position,
      { starterId: a.starterId, reserveId: a.reserveId, adjustment: a.direction });
    expected.effectiveAfterGame = a.effectiveAfterGame;
    function supports(stat) { return stat.id === plan.statisticId && stat.positions.indexOf(a.position) >= 0; }
    if (Object.keys(a).length !== Object.keys(expected).length ||
        Object.keys(expected).some(function (key) { return a[key] !== expected[key]; }) ||
        !statistics(league.sportKey).some(supports) && !statistics(league.sportKey, true).some(supports))
      fail('The historical playing-time plan is invalid.');
  }
  function validateSegments(segments, league) {
    var next = 8, played = 5;
    if (!Array.isArray(segments) || !segments.length || segments.length > 23) fail('Check the saved season history.');
    var rosters = league && seasonTeams(league).map(function (t) { return t.roster; });
    segments.forEach(function (part) {
      if (!part || part.version !== 1 || [VERSION, GAME_DAY_VERSION].indexOf(part.engineVersion) < 0 || part.fromRound !== next ||
          !Array.isArray(part.games) || !part.usageAdjustment || typeof part.statisticId !== 'string') {
        fail('This season segment is invalid.');
      }
      if (part.coachedGameId !== undefined || part.coachVersion !== undefined) {
        var target = nextStudentFixture(next - 1, segments);
        if (part.coachVersion !== 1 || part.engineVersion !== GAME_DAY_VERSION ||
            target.id !== part.coachedGameId || target.round !== part.throughRound) fail('The coached fixture is invalid.');
      }
      if (part.engineVersion === GAME_DAY_VERSION) {
        var ids = part.starterIds;
        var pollOpening = next === 8 && part.throughRound === 9;
        if (!pollOpening && (next < 11 || !part.coachedGameId && part.throughRound !== next) || !Array.isArray(ids) || !ids.length ||
            !ids.every(function (id, i) { return typeof id === 'string' && ids.indexOf(id) === i; }) ||
            league && !validStarters(league, ids)) fail('The saved Game Day lineup is invalid.');
      } else if (part.starterIds !== undefined) fail('A legacy game cannot change its lineup.');
      if (part.fixtureOrder !== undefined && next !== 11 || next === 11 && league && league.season &&
          (part.fixtureOrder !== undefined) !== (league.season.profileVersion === 1)) fail('Check the round 12 draw.');
      var fixtures = fixturesBetween(next, part.throughRound, segments);
      if (fixtures.length !== part.games.length || part.games.some(function (g, i) {
        var f = fixtures[i];
        return !Array.isArray(g) || g[0] !== f.round || g[1] !== f.home || g[2] !== f.away;
      })) fail('The recorded fixtures do not match the calendar.');
      validateVectors(part.games, part.throughRound);
      if (league) {
        validatePlan(league, part, played);
        validateScores(segmentLineup(league.season, part), part.games, rosters);
        played += part.games.filter(studentGame).length;
      }
      next = part.throughRound + 1;
    });
  }
  // Join recorded vectors without reapplying a later decision.
  function extendedHistory(league, segments, scoresOnly) {
    var opening = league.season, sources = seasonTeams(league), fixtures = publishedCalendar(segments, opening);
    var games = decodeGames(opening, sources, fixtures, opening.games, scoresOnly);
    segments.forEach(function (part) {
      games = games.concat(decodeGames(segmentLineup(opening, part), sources, fixtures, part.games, scoresOnly));
    });
    return { sportKey: league.sportKey, throughRound: segments[segments.length - 1].throughRound,
      teams: teamList(sources), completedGames: games.filter(function (g) { return g.homeId === 'student' || g.awayId === 'student'; }).length, games: games,
      schedule: fixtureList(sources, fixtures, games), players: [] };
  }
  // Forecast and ballot validation need final scores, never player logs.
  function scoreHistory(league, segments) { return extendedHistory(league, segments, true); }
  function usageHistory(view, segment) {
    var a = segment.usageAdjustment, u = unit(view.sportKey, a.position);
    function matches(s) { return s.id === segment.statisticId && s.positions.indexOf(a.position) >= 0; }
    var stat = statistics(view.sportKey).find(matches), legacy = !stat;
    if (legacy) stat = statistics(view.sportKey, true).find(matches);
    var rate = stat.kind === 'rate' && rules().catalog(view.sportKey,legacy).find(function (r) { return r.id === stat.rateId; });
    var own = view.games.filter(function (g) { return g.homeId === 'student' || g.awayId === 'student'; });
    return { adjustment: a.direction, applies: !segment.starterIds || lineupPlan(segment.starterIds, a).applies,
      statisticId: stat.id, lowerIsBetter: stat.lowerIsBetter, formula: stat.formula || null, statisticLabel: stat.label, statisticFormat: rate ? rate.format : 'integer',
      unitLabel: u.label, players: [a.starterId, a.reserveId].map(function (id, i) {
        var rows = own.map(function (g) {
          var team = g.boxScores.find(function (box) { return box.teamId === 'student'; });
          return team.players.find(function (p) { return p.playerId === id; });
        });
        var summary = analysis({ position: a.position, logs: rows }, stat, view.sportKey, legacy);
        return { id: id, name: rows[0].name, position: a.position, role: i === 0 ? 'Starter' : 'Reserve',
          logs: rows.map(function (row, j) {
            return { gameId: own[j].id, participated: row.participated, usage: row.participated ? row.stats[u.key] : null,
              value: summary.values[j] };
          }) };
      }) };
  }
  return {start:start,project:project,applyDecision:applyDecision,validate:validate,summary:summary,analysis:analysis,comparison:comparison,statistics:statistics,version:VERSION,simulateGame:simulateGame,
    preview:preview,activePlan:activePlan,planSnapshot:planSnapshot,lineupPlan:lineupPlan,validatePlan:validatePlan,
    calendar:calendar,scheduleNext:scheduleNext,nextStudentFixture:nextStudentFixture,coachedVector:coachedVector,playSegment:playSegment,validStarters:validStarters,validateSegments:validateSegments,extendedHistory:extendedHistory,scoreHistory:scoreHistory,usageHistory:usageHistory,
    confirmedStarters:confirmedStarters,fixtureForm:fixtureForm,rng:rng,regionalTotals:regionalTotals};
}());
if(typeof module!=='undefined'&&module.exports)module.exports=SeasonCore;
