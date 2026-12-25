/* Event-driven fictional journalism. All facts originate in completed games.
 * Register new detectors/templates/outlets here as future mechanics are added.
 */
var SeasonNews = (function () {
  'use strict';
  var OUTLETS=[
    {id:'signal',name:'The Sport Signal',color:'#0D2C6C',tagline:'The league in focus'},
    {id:'courtside',name:'Homefield Dispatch',color:'#285749',tagline:'Your team. Every game.'},
    {id:'wire',name:'League Ledger',color:'#704B20',tagline:'Results on the record'},
    {id:'lens',name:'The Performance Lens',color:'#6A304B',tagline:'A closer look at the numbers'}
  ];
  function family(s){return s.replace(/^(mens|womens)-/,'');}
  function team(view,id){return view.teams.filter(function(t){return t.id===id;})[0];}
  function record(g,id){var h=g.homeId===id;return {won:h?g.homeScore>g.awayScore:g.awayScore>g.homeScore,draw:g.homeScore===g.awayScore,for:h?g.homeScore:g.awayScore,against:h?g.awayScore:g.homeScore,opponentId:h?g.awayId:g.homeId};}
  function metric(sport,p){var f=family(sport);return f==='basketball'?['points','points']:f==='soccer'?p.position==='GK'?['saves','saves']:['goals','goals']:f==='volleyball'?p.position==='S'?['assists','assists']:p.position==='L'?['digs','digs']:['kills','kills']:f==='football'?p.position==='QB'?['passYards','passing yards']:p.position==='RB'?['rushYards','rushing yards']:['WR','TE'].indexOf(p.position)!==-1?['receivingYards','receiving yards']:['DL','LB','DB'].indexOf(p.position)!==-1?['tackles','tackles']:p.position==='OL'?['sacksAllowed','sacks allowed']:p.position==='K'?['fgMade','field goals made']:['puntYards','punting yards']:p.position==='P'?['strikeouts','pitching strikeouts']:['hits','hits'];}
  function detect(view){var events=[],f=family(view.sportKey||view._sportKey||''),threshold={basketball:20,soccer:2,volleyball:15,football:90,baseball:3,softball:3};
    view.games.forEach(function(g,index){var winner=g.homeScore>g.awayScore?g.homeId:g.awayId,loser=winner===g.homeId?g.awayId:g.homeId,margin=Math.abs(g.homeScore-g.awayScore),base={gameId:g.id,round:g.round,date:g.date,homeId:g.homeId,awayId:g.awayId,homeScore:g.homeScore,awayScore:g.awayScore,teamId:winner,winner:winner,loser:loser,margin:margin};
      events.push(Object.assign({type:'recap',priority:20+(g.homeId==='student'||g.awayId==='student'?15:0)},base));
      if(g.homeScore!==g.awayScore&&margin<=(f==='basketball'?5:f==='football'?7:1))events.push(Object.assign({type:'close',priority:55},base));
      if(g.homeScore!==g.awayScore&&margin>=(f==='basketball'?20:f==='football'?21:f==='soccer'?3:f==='volleyball'?3:7))events.push(Object.assign({type:'dominant',priority:54},base));
      if(g.homeScore!==g.awayScore&&Math.min(g.homeScore,g.awayScore)===0&&f!=='volleyball')events.push(Object.assign({type:'defense',priority:60},base));
      [g.homeId,g.awayId].forEach(function(id){var prior=view.games.slice(0,index).filter(function(p){return p.homeId===id||p.awayId===id;}),rec=record(g,id),last=prior.slice(-2);
        if(last.length===2&&!rec.draw&&last.every(function(p){var x=record(p,id);return !x.draw&&x.won===rec.won;}))events.push(Object.assign({},base,{type:rec.won?'winningStreak':'losingStreak',priority:70,teamId:id,count:3}));
        var beforeWins=prior.filter(function(p){return record(p,id).won;}).length;if(!rec.won&&!rec.draw&&prior.length>=2&&beforeWins===prior.length)events.push(Object.assign({},base,{type:'upset',priority:86,teamId:rec.opponentId,unbeatenId:id,priorWins:beforeWins}));
      });
      g.boxScores.forEach(function(box){box.players.filter(function(p){return p.participated;}).forEach(function(p){var m=metric(view.sportKey||view._sportKey,p),v=p.stats[m[0]],minimum=threshold[f]||3;
        if(f==='football')minimum=p.position==='QB'?280:p.position==='RB'||p.position==='WR'||p.position==='TE'?90:p.position==='OL'?99:p.position==='K'?3:p.position==='P'?250:10;
        if(f==='soccer'&&p.position==='GK')minimum=7;
        if(typeof v==='number'&&v>=minimum)events.push(Object.assign({},base,{type:p.starter?'individual':'reserve',priority:p.starter?58:76,teamId:box.teamId,playerId:p.playerId,playerName:p.name,value:v,metric:m[1],metricKey:m[0],position:p.position}));
        var history=view.games.slice(0,index).reduce(function(a,game){var b=game.boxScores.filter(function(b){return b.teamId===box.teamId;})[0];if(b){var old=b.players.filter(function(q){return q.playerId===p.playerId;})[0];if(old&&old.participated)a.push(old.stats[m[0]]);}return a;},[]);
        if(m[0]!=='sacksAllowed'&&m[0]!=='saves'&&history.length>=2&&v===0&&history.every(function(n){return n>0;}))events.push(Object.assign({},base,{type:'quiet',priority:47,teamId:box.teamId,playerId:p.playerId,playerName:p.name,value:0,metric:m[1],metricKey:m[0],previousGames:history.length}));
        if(history.length>=2&&v>Math.max.apply(null,history)&&v>=(minimum*0.6))events.push(Object.assign({},base,{type:'emerging',priority:61,teamId:box.teamId,playerId:p.playerId,playerName:p.name,value:v,metric:m[1],metricKey:m[0],previousHigh:Math.max.apply(null,history)}));
      });});
    });
    // Standings changes use only games through that round, never final-season
    // standings applied retroactively to an earlier publication date.
    var oldLeader=null;
    for(var round=1;round<=view.throughRound;round++){var tallies=view.teams.map(function(t){var games=view.games.filter(function(g){return g.round<=round&&(g.homeId===t.id||g.awayId===t.id);}),wins=games.filter(function(g){return record(g,t.id).won;}).length,draws=games.filter(function(g){return record(g,t.id).draw;}).length;return {id:t.id,wins:wins,points:f==='soccer'?wins*3+draws:round>7?(wins+draws/2)/games.length:wins*2,difference:games.reduce(function(n,g){var r=record(g,t.id);return n+r.for-r.against;},0)};}).sort(function(a,b){return b.points-a.points||b.difference-a.difference||a.id.localeCompare(b.id);});
      if(oldLeader&&oldLeader!==tallies[0].id)events.push({type:'standings',priority:66,round:round,date:'Season Day '+round*7,teamId:tallies[0].id,wins:tallies[0].wins});oldLeader=tallies[0].id;
    }
    view.players.forEach(function(p){var m=metric(view.sportKey||view._sportKey,p),a=p.analyses[m[0]];if(a&&a.n>=4&&a.range>0&&a.sampleSD>a.average*0.65&&a.highest>0){var last=p.logs[p.logs.length-1];events.push({type:'variation',priority:64,round:last.round,date:last.date,teamId:'student',playerId:p.id,playerName:p.name,metric:m[1],low:a.lowest,high:a.highest,n:a.n});}});
    return events;
  }
  function evaluate(events){return events.map(function(e){return Object.assign({},e,{priority:e.priority+(e.teamId==='student'?8:0)});});}
  function select(events){var chosen=[],recentPlayers=[],covered={};for(var round=1;round<=10;round++){var pool=events.filter(function(e){return e.round===round;}).sort(function(a,b){return b.priority-a.priority||(a.gameId||'').localeCompare(b.gameId||'')||a.type.localeCompare(b.type);}),count=0;
      pool.forEach(function(e){if(count>=2||e.playerId&&recentPlayers.slice(-3).indexOf(e.playerId)!==-1||e.gameId&&covered[e.gameId])return;chosen.push(e);if(e.gameId)covered[e.gameId]=true;if(e.playerId)recentPlayers.push(e.playerId);count++;});
    }return chosen;
  }
  function render(e,view,index,variant){var t=team(view,e.teamId),name=t?t.name:'The league',h=team(view,e.homeId),a=team(view,e.awayId),winner=team(view,e.winner),loser=team(view,e.loser),gameText=h&&a?h.name+' '+e.homeScore+', '+a.name+' '+e.awayScore+'.':'',headline='',body=[],v=variant===undefined?index%3:variant;
    if(e.type==='recap'){if(e.homeScore===e.awayScore){headline=v?'Honors even: '+h.name+' and '+a.name:h.name+' and '+a.name+' finish level';body=[gameText,'Neither side added a win. The draw is included in the current league standings.'];}else{headline=v===0?winner.name+' take the result over '+loser.name:v===1?'Final whistle: '+winner.name+' add a win':winner.name+' finish ahead in latest league action';body=[gameText,winner.name+' added a victory, while '+loser.name+' recorded a loss. The completed box score records each player’s participation and production.'];}}
    if(e.type==='close'){headline=v===0?'Fine margins: '+winner.name+' edge '+loser.name:v===1?winner.name+' survive a close finish':'Little separates the teams as '+winner.name+' win';body=[gameText,'The final margin was '+e.margin+' '+(family(view.sportKey)==='volleyball'?'set':family(view.sportKey)==='soccer'?'goal':['baseball','softball'].indexOf(family(view.sportKey))!==-1?'run':'point')+(e.margin===1?'':'s')+'. The full game result shows the individual contributions behind the score.'];}
    if(e.type==='dominant'){headline=v===0?winner.name+' pull clear for a decisive win':v===1?'A clear gap on the scoreboard for '+winner.name:winner.name+' finish comfortably ahead';body=[gameText,'A margin of '+e.margin+' separated the teams at the finish. Both teams’ recorded opportunities and production are available in the box score.'];}
    if(e.type==='defense'){headline=v===0?winner.name+' keep '+loser.name+' off the scoreboard':v===1?'A zero on the other side: '+winner.name+' win':winner.name+' complete a shutout';body=[gameText,loser.name+' finished with no score. The defensive result is now part of the permanent season record.'];}
    if(e.type==='winningStreak'||e.type==='losingStreak'){var winning=e.type==='winningStreak',run=e.count||3;headline=winning?(v?name+' make it '+run+' straight':'Another win extends '+name+'’s run'):(v?run+' consecutive losses for '+name:name+' seek a response after '+run+' straight losses');body=[gameText,name+' have '+(winning?'won':'lost')+' each of their last '+run+' completed games. This describes the recorded run of results, with the rest of the schedule still unplayed.'];}
    if(e.type==='upset'){var unbeaten=team(view,e.unbeatenId);headline=v===0?name+' end '+unbeaten.name+'’s unbeaten start':v===1?'Previously unbeaten '+unbeaten.name+' fall':name+' hand '+unbeaten.name+' their first defeat';body=[gameText,unbeaten.name+' entered this game with '+e.priorWins+' wins from '+e.priorWins+' completed games. '+name+' stopped that perfect start.'];}
    if(e.type==='individual'||e.type==='reserve'||e.type==='emerging'){headline=e.type==='reserve'?(v?e.playerName+' supplies '+e.value+' '+e.metric+' from a reserve role':'Reserve contribution puts '+e.playerName+' in the spotlight'):e.type==='emerging'?(v?e.playerName+' sets a new personal season high':e.value+' '+e.metric+' mark a new high for '+e.playerName):(v===0?e.playerName+' produces '+e.value+' '+e.metric:v===1?'A productive outing for '+e.playerName:e.playerName+' features in the numbers');body=[gameText,e.playerName+' recorded '+e.value+' '+e.metric+' for '+name+'.',e.type==='reserve'?'The player was outside the opening lineup and participated in this completed game. Playing opportunities are recorded alongside the production in the game log.':e.type==='emerging'?'The previous high across recorded appearances this season was '+e.previousHigh+' '+e.metric+'.':'The game log places that performance alongside other completed appearances.'];}
    if(e.type==='quiet'){headline=v?'A quieter game for '+e.playerName:e.playerName+' held to zero '+e.metric;body=[gameText,e.playerName+' participated and recorded zero '+e.metric+'. That follows '+e.previousGames+' earlier appearances with positive production in this statistic. Zero production and no participation are different entries in the game log.'];}
    if(e.type==='variation'){headline=v?e.playerName+'’s game log spans '+e.low+' to '+e.high+' '+e.metric:'A closer look at '+e.playerName+'’s opening performances';body=[e.playerName+' recorded between '+e.low+' and '+e.high+' '+e.metric+' across '+e.n+' appearances for '+name+'.','The performance analysis shows each game and its playing opportunities. Those completed results describe the season so far; they do not guarantee the next result.'];}
    if(e.type==='standings'){headline=v?name+' move to the top of the table':'A change at the top: '+name+' lead the league';body=[name+' lead the league standings through round '+e.round+' with '+e.wins+' recorded wins.','Teams are ordered by competition points or wins, then scoring difference. Byes can leave teams with different numbers of completed games.'];}
    var outlet=e.type==='recap'||e.type==='standings'?OUTLETS[2]:e.type==='variation'||e.type==='quiet'||e.type==='emerging'?OUTLETS[3]:e.teamId==='student'?OUTLETS[1]:OUTLETS[0];return {id:'news-'+index+'-'+e.round,outlet:outlet,date:e.date,round:e.round,category:e.type,headline:headline,preview:body[0],paragraphs:body,gameId:e.gameId||null,playerId:e.playerId||null,teamId:e.teamId};
  }
  // Read-only editorial editions do not rewrite archives or run simulations.
  var AUTHORS=[
    {id:'aspn',name:'ASPN',handle:'@aspnsports',color:'#D52236',initials:'ASPN',role:'National desk',tagline:'All Sports Programming Network'},
    {id:'homefield',name:'Homefield Dispatch',handle:'@homefielddispatch',color:'#24634D',initials:'HD',role:'Local coverage',tagline:'Your team, every turn'},
    {id:'lens',name:'The Performance Lens',handle:'@performancelens',color:'#6550A4',initials:'PL',role:'Statistical analysis',tagline:'The numbers behind the noise'},
    {id:'beat',name:'Mila Torres',handle:'@milatorresbeat',color:'#246589',initials:'MT',role:'Beat reporter',tagline:'Following the people in the lineup'},
    {id:'booth',name:'Dex Rowan',handle:'@dexinthebooth',color:'#9B5820',initials:'DR',role:'Commentary',tagline:'A little perspective from the booth'}
  ];
  function hashText(v){var h=0;for(var i=0;i<v.length;i++)h=(Math.imul(h,31)+v.charCodeAt(i))>>>0;return h;}
  function gamesFor(v,id,r){return v.games.filter(function(g){return g.round<=r&&(g.homeId===id||g.awayId===id);});}
  function recordAt(v,id,r){var out={teamId:id,wins:0,losses:0,draws:0};gamesFor(v,id,r).forEach(function(g){var x=record(g,id);out[x.draw?'draws':x.won?'wins':'losses']++;});return out;}
  function recordWords(r){return r.wins+'–'+r.losses+(r.draws?'–'+r.draws:'');}
  function minimum(s,p){var f=family(s);return f==='basketball'?24:f==='soccer'?p==='GK'?7:2:f==='volleyball'?p==='S'?35:p==='L'?18:17:f==='football'?p==='QB'?280:['RB','WR','TE'].indexOf(p)!==-1?100:p==='K'?3:p==='P'?280:p==='OL'?Infinity:11:p==='P'?8:3;}
  function own(e){return e.teamId==='student'||e.homeId==='student'||e.awayId==='student';}
  function unit(s,n){var f=family(s),u=f==='volleyball'?'set':f==='soccer'?'goal':['baseball','softball'].indexOf(f)!==-1?'run':'point';return u+(n===1?'':'s');}
  function mediaEvents(v){var priorities={recap:30,close:73,dominant:64,defense:72,winningStreak:83,losingStreak:77,upset:96,individual:62,reserve:57,emerging:69,standings:79};
    var events=detect(v).filter(function(e){if(['individual','reserve','emerging'].indexOf(e.type)===-1)return e.type!=='variation'&&e.type!=='quiet';var g=v.games.filter(function(g){return g.id===e.gameId;})[0],b=g.boxScores.filter(function(b){return b.teamId===e.teamId;})[0],p=b.players.filter(function(p){return p.playerId===e.playerId;})[0];return e.metricKey!=='sacksAllowed'&&e.value>=minimum(v.sportKey,p.position)*(e.type==='emerging'?0.8:1);}).map(function(e){var x=Object.assign({},e,{priority:priorities[e.type]||e.priority,involvesStudent:own(e)});if(e.type==='winningStreak'||e.type==='losingStreak'){var count=0;gamesFor(v,e.teamId,e.round).reverse().some(function(g){var r=record(g,e.teamId);if(r.draw||r.won!==(e.type==='winningStreak'))return true;count++;return false;});x.count=count;x.priority+=Math.min(8,(count-3)*3);}if(x.involvesStudent)x.priority+=12;return x;});
    v.games.forEach(function(g){var before=v.games.filter(function(p){return p.round<g.round&&((p.homeId===g.homeId&&p.awayId===g.awayId)||(p.homeId===g.awayId&&p.awayId===g.homeId));});if(!before.length)return;var series=before.concat([g]),first=record(before[0],g.homeId),last=record(g,g.homeId),o=own(g);events.push({type:'rematch',priority:o?91:70,gameId:g.id,round:g.round,date:g.date,homeId:g.homeId,awayId:g.awayId,homeScore:g.homeScore,awayScore:g.awayScore,teamId:o?'student':g.homeId,involvesStudent:o,split:series.length===2&&!first.draw&&!last.draw&&first.won!==last.won,seriesGames:series.length,homeWins:series.filter(function(p){return record(p,g.homeId).won;}).length,awayWins:series.filter(function(p){return record(p,g.awayId).won;}).length});});
    var round=v.throughRound,date='Season Day '+round*7,table=v.standings;table.filter(function(r){return r.played>=3&&r.losses===0;}).forEach(function(r){events.push({type:'unbeaten',priority:r.teamId==='student'?93:87,round:round,date:date,teamId:r.teamId,involvesStudent:r.teamId==='student',wins:r.wins,draws:r.draws,played:r.played});});
    if(table.length>=2){var a=table[0],b=table[1],gap=family(v.sportKey)==='soccer'?a.points-b.points:a.wins-b.wins;if(gap<=1&&(round<=7||family(v.sportKey)==='soccer'||a.played===b.played))events.push({type:'race',priority:85,round:round,date:date,teamId:a.teamId,involvesStudent:a.teamId==='student'||b.teamId==='student',gap:gap,rankings:[a.teamId,b.teamId]});}
    v.schedule.filter(function(g){return g.status==='scheduled'&&(g.homeId==='student'||g.awayId==='student');}).slice(0,2).forEach(function(g,index){var opponent=g.homeId==='student'?g.awayId:g.homeId,r=recordAt(v,opponent,round),old=v.games.filter(function(p){return(p.homeId==='student'&&p.awayId===opponent)||(p.awayId==='student'&&p.homeId===opponent);});events.push({type:'upcoming',priority:86-index*4+(r.losses===0&&r.wins>=2?14:0),round:round,date:date,teamId:'student',homeId:g.homeId,awayId:g.awayId,involvesStudent:true,nextGameId:g.id,nextDate:g.date,priorGameId:old.length?old[old.length-1].id:null,opponentId:opponent,opponentRecord:r});});
    if(v.decision&&v.decision.confirmed){var p=v.players.filter(function(p){return p.id===v.decision.reserveId;})[0];if(p)events.push({type:'coaching',priority:68,round:round,date:date,teamId:'student',involvesStudent:true,playerId:p.id,playerName:p.name,adjustment:v.decision.adjustment});}
    return events.map(function(e){e.eventId='event-'+e.type+'-'+(e.gameId||e.nextGameId||e.round)+'-'+e.teamId+(e.playerId?'-'+e.playerId:'');return e;});
  }
  function mediaSelect(events){var selected=[],recent=[],types={},lastRound=events.reduce(function(r,e){return Math.max(r,e.round);},0);for(var r=1;r<=lastRound;r++){var pool=events.filter(function(e){return e.round===r;}).sort(function(a,b){return b.priority-a.priority||a.eventId.localeCompare(b.eventId);}),covered={},count=0;function take(e){if(count>=3||selected.indexOf(e)!==-1||e.gameId&&covered[e.gameId]||e.playerId&&recent.slice(-3).indexOf(e.playerId)!==-1||e.type==='reserve'&&(types.reserve||0)>=2)return;selected.push(e);if(e.gameId)covered[e.gameId]=true;if(e.playerId)recent.push(e.playerId);types[e.type]=(types[e.type]||0)+1;count++;}var local=pool.filter(function(e){return e.involvesStudent;})[0];if(local)take(local);pool.forEach(take);}events.filter(function(e){return e.type==='upcoming'||e.type==='coaching';}).forEach(function(e){if(selected.indexOf(e)===-1)selected.push(e);});return selected.slice(-24);}
  function mediaStory(e,v,perspective){var t=team(v,e.teamId),name=t?t.name:'The league',h=team(v,e.homeId),a=team(v,e.awayId),winner=team(v,e.winner),loser=team(v,e.loser),n=hashText(e.eventId+'|'+v.teams.map(function(t){return t.name;}).join('|'))%3,finalText=h&&a&&e.homeScore!==undefined?h.name+' '+e.homeScore+', '+a.name+' '+e.awayScore+'.':'',headline='',summary='',post='',value=null,label=null,graphic='score',ids=h&&a?[h.id,a.id]:[e.teamId];
    if(e.type==='recap'){headline=e.homeScore===e.awayScore?'No separating these two':winner.name+(n?' get the result':' add another win');summary=finalText;post=finalText+(e.homeScore===e.awayScore?' A draw goes into the books for both teams.':' '+winner.name+' add a win. '+loser.name+' will look for a response in their next scheduled game.');}
    if(e.type==='close'){headline=['Down to the wire','A game of fine margins','Just enough'][n];summary=winner.name+' edge '+loser.name+' by '+e.margin+' '+unit(v.sportKey,e.margin)+'.';post=finalText+' Only '+e.margin+' '+unit(v.sportKey,e.margin)+' between them. '+(n?'A narrow escape for '+winner.name+'.':'A tight result, whichever side of it you are on.');}
    if(e.type==='dominant'){headline=['A statement on the scoreboard','Room to spare','The margin tells the story'][n];summary=winner.name+' beat '+loser.name+' by '+e.margin+' '+unit(v.sportKey,e.margin)+'.';post=finalText+' '+winner.name+' finish '+e.margin+' '+unit(v.sportKey,e.margin)+' clear. The result moves both season records in opposite directions.';}
    if(e.type==='defense'){headline=['Nothing conceded','A zero worth noticing','Kept off the board'][n];summary=winner.name+' shut out '+loser.name+'.';post=finalText+' '+loser.name+' could not get on the scoreboard. '+winner.name+' leave with a shutout.';}
    if(e.type==='winningStreak'||e.type==='losingStreak'){var win=e.type==='winningStreak';graphic='streak';value=String(e.count);label=win?'straight wins':'straight losses';headline=win?['Keep the run going',e.count+' in a row','Momentum building'][n]:['A response is needed','The losses are adding up','Time to stop the slide'][n];summary=name+' have '+(win?'won':'lost')+' '+e.count+' straight through this game.';post=finalText+' '+name+' have now '+(win?'won':'lost')+' their last '+e.count+' completed games. '+(win?'How long can this run last?':'The next result is still unwritten.');}
    if(e.type==='upset'){var unbeaten=team(v,e.unbeatenId);headline=['Perfect no more','The unbeaten run ends','A first defeat'][n];summary=name+' end '+unbeaten.name+'’s '+e.priorWins+'–0 start.';post=finalText+' '+unbeaten.name+' came in '+e.priorWins+'–0. '+name+' make sure they do not leave unbeaten. That changes the conversation around the league.';}
    if(['individual','reserve','emerging'].indexOf(e.type)!==-1){graphic='player';value=String(e.value);label=e.metric;headline=e.type==='emerging'?['A new season high','Raising the ceiling','Their best number yet'][n]:e.type==='reserve'?['Beyond the opening lineup','A reserve makes a mark','Production from the bench'][n]:['A performance to remember','One big individual game','The standout line'][n];summary=e.playerName+' record '+e.value+' '+e.metric+' for '+name+'.';post=e.playerName+' finished with '+e.value+' '+e.metric+' for '+name+'. '+(e.type==='emerging'?'Their previous season high was '+e.previousHigh+'. A new mark in the game log.':e.type==='reserve'?'They were outside the opening lineup. A larger role is a coaching question; this performance is now part of the evidence.':'One of the standout lines in this completed game. The box score has the opportunities behind the total.');}
    if(e.type==='standings'){graphic='standings';headline=['A new name at the top','The table has a new leader','The lead changes hands'][n];summary=name+' lead the standings through round '+e.round+'.';post=name+' move to the top through round '+e.round+' with '+e.wins+' wins. Keep the byes in mind: teams may have played different numbers of games.';}
    if(e.type==='rematch'){headline=e.split?['One apiece','A different result this time','The rematch changes the picture'][n]:['Another chapter in this matchup','The rematch is in the books','The matchup is taking shape'][n];summary=h.name+' and '+a.name+' have '+e.homeWins+' and '+e.awayWins+' wins respectively in '+e.seriesGames+' meetings.';post=finalText+' In '+e.seriesGames+' completed meetings, '+h.name+' have '+e.homeWins+' win'+(e.homeWins===1?'':'s')+' and '+a.name+' have '+e.awayWins+'. '+(e.split?'A win on each side: neither has had it all their own way.':'That is the head-to-head record so far.');}
    if(e.type==='unbeaten'){graphic='streak';value=String(e.played);label='games unbeaten';headline=e.draws?'Still unbeaten':'Still perfect';summary=name+' are '+recordWords(recordAt(v,e.teamId,e.round))+' through '+e.played+' games.';post=name+' are still unbeaten: '+e.wins+' wins'+(e.draws?' and '+e.draws+' draw'+(e.draws===1?'':'s'):'')+' from '+e.played+' completed games. Every remaining opponent has a chance to be the first to beat them.';}
    if(e.type==='race'){graphic='standings';ids=e.rankings;var leader=team(v,ids[0]),second=team(v,ids[1]),u=family(v.sportKey)==='soccer'?'competition point':'win';value=String(e.gap);label=u+(e.gap===1?'':'s')+' apart';headline=e.gap===0?'Level at the top':'The chase is on';summary=leader.name+' and '+second.name+' are separated by '+e.gap+' '+u+(e.gap===1?'':'s')+'.';post=leader.name+' lead the table, with '+second.name+' '+(e.gap===0?'level on '+u+'s':e.gap+' '+u+(e.gap===1?'':'s')+' behind')+'. Scoring difference breaks ties; the played column matters when byes are involved.';}
    if(e.type==='upcoming'){graphic='matchup';var opponent=team(v,e.opponentId),last=e.priorGameId&&v.games.filter(function(g){return g.id===e.priorGameId;})[0];headline=e.opponentRecord.losses===0&&e.opponentRecord.wins>=2?'Unbeaten '+opponent.name+' await':last&&!record(last,'student').won&&!record(last,'student').draw?'Another shot at '+opponent.name:last&&record(last,'student').won?opponent.name+' get another chance':'Next up: '+opponent.name;summary=a.name+' at '+h.name+' · '+e.nextDate+'.';post=(last?'Last time: '+team(v,last.awayId).name+' '+last.awayScore+', '+team(v,last.homeId).name+' '+last.homeScore+'. Now the return meeting. ':'Coming up: ')+a.name+' at '+h.name+' on '+e.nextDate+'. '+opponent.name+' are '+recordWords(e.opponentRecord)+'. '+(e.opponentRecord.losses===0&&e.opponentRecord.wins>=2?'An unbeaten opponent is waiting.':'The next result is still unwritten.');}
    if(e.type==='coaching'){graphic='player';value=e.adjustment==='more'?'MORE':e.adjustment==='less'?'LESS':'SAME';label='future reserve usage';headline='A role decision is in';summary=name+' have confirmed their playing-time plan.';post=name+' have confirmed '+(e.adjustment==='more'?'more playing time for ':e.adjustment==='less'?'less playing time for ':'the same playing-time distribution for ')+e.playerName+'. The change applies after Game 5. No later game has been played, so there is no result to judge yet.';}
    var ai=perspective===undefined?e.type==='individual'||e.type==='emerging'?2:e.type==='reserve'||e.type==='coaching'?3:e.type==='standings'||e.type==='race'||e.type==='upset'?0:e.involvesStudent?1:0:perspective;
    if(ai===4)post=e.type==='upset'?finalText+' That’s the first loss for '+team(v,e.unbeatenId).name+'. How much does one game change your view of '+name+'?':e.type==='close'?finalText+' A '+e.margin+'-'+unit(v.sportKey,1)+' margin. Is this a warning sign or the kind of close result every team has to navigate?':finalText+' '+summary+' The numbers are there. How much weight would you put on this result with more games still unplayed?';
    var graphicIds=['player','streak','standings'].indexOf(graphic)!==-1&&e.type!=='race'?[e.teamId]:ids.slice(),author=JSON.parse(JSON.stringify(AUTHORS[ai]));return{id:e.eventId+'-'+author.id,eventId:e.eventId,round:e.round,date:e.date,category:e.type,priority:e.priority,involvesStudent:!!e.involvesStudent,teamIds:ids,teamId:e.teamId,gameId:e.gameId||null,playerId:e.playerId||null,headline:headline,summary:summary,post:post,author:author,graphic:{type:graphic,teamIds:graphicIds,playerId:e.playerId||null,value:value,label:label,records:graphicIds.map(function(id){return recordAt(v,id,e.round);})}};
  }
  function edition(v, includeStandings) {
    // Opening coverage follows the scoreboard. The first Coaches Poll
    // introduces formal standings, independently of the saved news archive.
    var events = mediaEvents(v).filter(function (event) {
      return includeStandings || (event.type !== 'standings' && event.type !== 'race');
    });
    var stories = [];
    mediaSelect(events).forEach(function (event) {
      stories.push(mediaStory(event, v));
      if (event.involvesStudent && ['upset', 'rematch', 'close'].indexOf(event.type) !== -1 && event.priority >= 85)
        stories.push(mediaStory(event, v, 4));
    });
    stories.sort(function (a, b) { return b.round - a.round || b.priority - a.priority || a.id.localeCompare(b.id); });
    var featured=[],seen={},headlines={},types={},ranked=stories.slice().sort(function(a,b){return(b.priority+b.round*2+(b.involvesStudent?8:0))-(a.priority+a.round*2+(a.involvesStudent?8:0))||a.id.localeCompare(b.id);});function feature(s){if(featured.length>=6||seen[s.eventId]||headlines[s.headline.toLowerCase()]||(types[s.category]||0)>=2||s.author.id==='booth')return;featured.push(s.id);seen[s.eventId]=true;headlines[s.headline.toLowerCase()]=true;types[s.category]=(types[s.category]||0)+1;}
    ranked.filter(function(s){return s.category==='upcoming';}).slice(0,1).forEach(feature);ranked.filter(function(s){return s.involvesStudent;}).slice(0,3).forEach(feature);ranked.filter(function(s){return!s.involvesStudent;}).slice(0,2).forEach(feature);ranked.forEach(feature);
    var ticker=v.games.slice().reverse().slice(0,7).map(function(g){var s=stories.filter(function(s){return s.gameId===g.id;})[0];return{id:'ticker-'+g.id,type:'final',label:team(v,g.awayId).name+' '+g.awayScore+' · '+team(v,g.homeId).name+' '+g.homeScore+' · Final',teamIds:[g.awayId,g.homeId],gameId:g.id,storyId:s?s.id:null};});
    v.schedule.filter(function(g){return g.status==='scheduled'&&(g.homeId==='student'||g.awayId==='student');}).slice(0,2).forEach(function(g){var s=stories.filter(function(s){return s.category==='upcoming'&&s.teamIds.indexOf(g.homeId)!==-1&&s.teamIds.indexOf(g.awayId)!==-1;})[0];ticker.push({id:'ticker-next-'+g.id,type:'upcoming',label:team(v,g.awayId).name+' at '+team(v,g.homeId).name+' · '+g.date+' · Scheduled',teamIds:[g.awayId,g.homeId],gameId:null,storyId:s?s.id:null});});featured.slice(0,3).forEach(function(id){var s=stories.filter(function(s){return s.id===id;})[0];ticker.push({id:'ticker-story-'+id,type:'story',label:s.summary,teamIds:s.teamIds.slice(),gameId:null,storyId:id});});return{version:1,editionLabel:'Season Day '+v.throughRound*7,stories:stories,featuredIds:featured,ticker:ticker};
  }

  // Poll coverage is keyed by the published edition. All comparisons are
  // frozen at that date, including the voting split and the standings order.
  function pollStories(v, editions) {
    var stories = [];
    function name(row) { return team(v, row.teamId).name; }
    editions.forEach(function (edition, i) {
      var rows = edition.rankings, leader = rows[0], runner = rows[1], previous = editions[i - 1];
      var student = rows.find(function (r) { return r.teamId === 'student'; });
      var date = 'Season Day ' + (edition.round * 7);
      function story(category, row, author, priority, headline, summary, post, involvesCoach) {
        var eventId = 'event-' + category + '-' + edition.number + '-' + row.teamId;
        var ids = [row.teamId];
        if (involvesCoach && row.teamId !== 'student') ids.push('student');
        stories.push({ id: eventId + '-' + AUTHORS[author].id, eventId: eventId, category: category,
          date: date, round: edition.round, priority: priority, involvesStudent: ids.indexOf('student') !== -1,
          teamId: row.teamId, teamIds: ids, gameId: null, playerId: null,
          author: Object.assign({}, AUTHORS[author]), headline: headline, summary: summary, post: post,
          graphic: { type: 'standings', teamIds: [row.teamId], records: [recordAt(v, row.teamId, edition.round)],
            playerId: null, value: '#' + row.rank, label: 'Coaches Poll · ' + row.points + ' pts' } });
      }
      var first = leader.firstPlaceVotes;
      var title = !previous ? name(leader) + ' top the first Coaches Poll' :
        previous.rankings[0].teamId === leader.teamId ? name(leader) + ' hold on to No. 1' :
        name(leader) + ' take over at No. 1';
      var votes = first + ' first-place vote' + (first === 1 ? '' : 's');
      var gap = leader.points - runner.points;
      story('pollLeader', leader, 0, 115, title,
        'ASPN Coaches Poll ' + edition.number + ' · ' + name(leader) + ' lead with ' + leader.points +
          ' points and ' + votes + '.',
        title + '. With a ' + recordWords(leader) + ' record and ' + votes + ', they ' +
          (gap ? 'finish ' + gap + ' point' + (gap === 1 ? '' : 's') + ' ahead of ' + name(runner) + '.' :
            'edge ' + name(runner) + ' on a tiebreak. Both collected ' + leader.points + ' points.'));
      if (previous && edition.checkpoint === 'nightOff') {
        var before = previous.rankings.find(function (r) { return r.teamId === 'student'; });
        var idle = !gamesFor(v, 'student', edition.round).some(function (g) { return g.round > previous.round; });
        if (idle) {
          var action = student.movement > 0 ? 'climb' : student.movement < 0 ? 'slip' : 'hold steady';
          var headline = name(student) + ' ' + action + ' on a night off';
          var movement = student.rank === before.rank ? 'stay at No. ' + student.rank :
            'move from No. ' + before.rank + ' to No. ' + student.rank;
          var points = student.points === before.points ? 'Their total holds at ' + student.points + ' points.' :
            'Their vote total goes from ' + before.points + ' to ' + student.points + ' points.';
          story('pollNight', student, 1, 116, headline,
            name(student) + ' ' + movement + ' without playing. ' + points,
            'The record still reads ' + recordWords(student) + '. While the rest of the league played, ' +
            name(student) + ' had a bye. They ' + movement + ' in the Coaches Poll. ' + points +
            ' Which of the other results would have changed your vote?');
        }
      }
      var surprise = rows.find(function (r) { return !r.losses && r.rank > 1; });
      var split = rows.slice().sort(function (a, b) {
        return Math.abs(edition.places.indexOf(b.teamId) + 1 - b.rank) -
          Math.abs(edition.places.indexOf(a.teamId) + 1 - a.rank);
      })[0];
      var place = edition.places.indexOf(split.teamId) + 1;
      var pick = rows.find(function (r) { return r.teamId === edition.ballot.order[0]; });
      var dissent = rows.find(function (r) { return r.rank >= 3 && r.firstPlaceVotes; });
      var newBallot = !previous || previous.ballot.order.join('|') !== edition.ballot.order.join('|');
      // One angle per edition. Dex occasionally questions a vote, never the
      // student's motives. The re-poll is explicit about the unchanged ballot.
      if (newBallot && pick.rank >= 3) {
        story('pollBooth', pick, 4, 108, 'A very different No. 1',
          name(pick) + ' lead your ballot and finish No. ' + pick.rank + ' in the poll.',
          'I did a double take. Your No. 1, ' + name(pick) + ', came in at No. ' + pick.rank +
          ' with ' + pick.points + ' points. If they played ' + name(leader) +
          ' tomorrow, which result would you want the other coaches to see first?', true);
      } else if (surprise) {
        story('pollBooth', surprise, 4, 107, 'Unbeaten and still chasing',
          name(surprise) + ' check in at No. ' + surprise.rank + ' with no losses.',
          'Find me a loss on the ' + name(surprise) + ' schedule. I’ll wait. At ' + recordWords(surprise) +
          ', they sit at No. ' + surprise.rank + '. How much of that record comes down to the opponents?');
      } else if (Math.abs(place - split.rank) >= 2) {
        story('pollSplit', split, 2, 104, 'Two lists, two very different spots',
          name(split) + ' are No. ' + place + ' in the standings and No. ' + split.rank + ' in the poll.',
          'Look for ' + name(split) + ' in the standings and you’ll find them at No. ' + place +
          '. The coaches put them at No. ' + split.rank + ' with ' + split.points +
          ' points. Their record is the same on both lists, ' + recordWords(split) + '.');
      } else if (dissent) {
        story('pollBooth', dissent, 4, 103, 'A first-place vote down the list',
          name(dissent) + ' land at No. ' + dissent.rank + ' with ' + dissent.firstPlaceVotes + ' vote' +
            (dissent.firstPlaceVotes === 1 ? '' : 's') + ' for No. 1.',
          name(dissent) + ' finished No. ' + dissent.rank + ', yet they topped ' + dissent.firstPlaceVotes +
            ' ballot' + (dissent.firstPlaceVotes === 1 ? '' : 's') +
            '. Which matchup would settle that argument for you?');
      } else if (newBallot && pick.teamId !== leader.teamId) {
        story('pollBooth', pick, 4, 103, 'A split at the top',
          name(pick) + ' got your first-place vote. ' + name(leader) + ' won the poll.',
          'Your vote went to ' + name(pick) + '. The top spot went to ' + name(leader) +
            '. I’d clear my calendar for that matchup. Which part of the schedule tipped it for you?', true);
      }
    });
    return stories;
  }
  function pollEdition(v, editions) {
    var media = edition(v, true);
    if (!editions.length) return media;
    var coverage = pollStories(v, editions).sort(function (a, b) { return b.round - a.round || b.priority - a.priority; });
    var features = coverage.filter(function (s) {
      return s.round === editions[editions.length - 1].round &&
        (s.category === 'pollLeader' || s.category === 'pollNight');
    });
    media.stories = coverage.concat(media.stories).sort(function (a, b) {
      return b.round - a.round || b.priority - a.priority || a.id.localeCompare(b.id);
    });
    media.featuredIds = features.map(function (s) { return s.id; }).concat(media.featuredIds).slice(0, 6);
    features.forEach(function (s, i) {
      media.ticker.splice(i * 4, 0, { id: 'ticker-' + s.id, type: 'story', label: s.summary,
        teamIds: s.teamIds.slice(), gameId: null, storyId: s.id });
    });
    return media;
  }


  // All upsets use the pregame poll and Elo, never a later ballot or a
  // retrospective formula. Each story carries records as of its own round.
  function gameDayStories(v, day, editions) {
    var round = day.round, stories = [], sport = family(v.sportKey);
    var limits = { basketball: [5, 20], football: [7, 21], soccer: [1, 3],
      volleyball: [1, 3], baseball: [1, 7], softball: [1, 7] }[sport];
    function name(id) { return team(v, id).name; }
    function row(snapshot, id) { return snapshot.teams.find(function (t) { return t.teamId === id; }); }
    function story(category, priority, author, subject, g, headline, summary, post, value, label) {
      var eventId = 'event-day-' + round + '-' + category + '-' + subject;
      var ids = g ? [g.homeId, g.awayId] : [subject], graphicIds = value ? [subject] : ids;
      if (category === 'gamePick' && ids.indexOf('student') < 0) ids = ids.concat('student');
      stories.push({ id: eventId + '-' + AUTHORS[author].id, eventId: eventId, category: category,
        date: 'Season Day ' + round * 7, round: round, priority: priority, involvesStudent: ids.indexOf('student') >= 0,
        teamId: subject, teamIds: ids, gameId: g ? g.id : null, playerId: null, author: Object.assign({}, AUTHORS[author]),
        headline: headline, summary: summary, post: post,
        graphic: { type: value ? 'standings' : 'score', teamIds: graphicIds,
          records: graphicIds.map(function (id) { return recordAt(v, id, round); }),
          playerId: null, value: value || null, label: label || null } });
    }
    function game(g) {
      var forecast = day.predictions.find(function (p) { return p.id === g.id; });
      if (!forecast) return;
      var picks = forecast.picks, local = own(g);
      var final = name(g.awayId) + ' ' + g.awayScore + ', ' + name(g.homeId) + ' ' + g.homeScore + '.';
      var margin = Math.abs(g.homeScore - g.awayScore);
      var winner = !margin ? null : g.homeScore > g.awayScore ? g.homeId : g.awayId;
      var loser = winner && (winner === g.homeId ? g.awayId : g.homeId);
      var before = winner && row(day.before, winner), opponent = loser && row(day.before, loser);
      var pollUpset = winner && picks.poll === loser, eloUpset = winner && picks.elo === loser;
      var different = picks.elo && picks.poll && picks.elo !== picks.poll;
      var headline, category = 'gameFinal', details = [], priority = local ? 116 : 95;
      var variant = hashText(g.id + '|' + name(g.homeId)) % 2;
      if (local) details.push(name('student') + ' finish the day at ' + recordWords(recordAt(v, 'student', round)) + '.');
      if (!winner) {
        headline = variant ? 'All square in round ' + round : 'A point apiece';
        details.push('Each side earns one league point. Draws are excluded from prediction accuracy.');
      } else {
        var win = name(winner), loss = name(loser), after = row(day.after, winner);
        var change = after.elo - before.elo;
        var chance = ((winner === g.homeId ? forecast.homeWin : forecast.awayWin) * 100).toFixed(1) + '%';
        var size = margin + ' ' + unit(v.sportKey, margin);
        var streak = 0;
        gamesFor(v, winner, round).reverse().some(function (match) {
          if (!record(match, winner).won) return true;
          streak++;
          return false;
        });
        if (pollUpset) {
          category = 'pollUpset';
          headline = opponent.pollRank === 1 ? (round % 2 ? 'No. 1 goes down!' : win + ' knock off No. 1') :
            variant ? 'No. ' + before.pollRank + ' over No. ' + opponent.pollRank : win + ' flip the poll order';
          priority = opponent.pollRank === 1 ? 132 : 121;
          details.push('In Coaches Poll ' + day.before.pollNumber + ', ' + win + ' ranked No. ' +
            before.pollRank + ' and ' + loss + ' ranked No. ' + opponent.pollRank + '.');
        } else if (eloUpset) {
          category = 'eloUpset';
          headline = variant ? win + ' beat the Elo favorite' : 'Elo upset for ' + win;
          priority = 120;
        } else if (margin >= limits[1]) {
          category = 'gameMargin';
          headline = sport === 'volleyball' ? 'A clean sweep for ' + win :
            variant ? win + ' win by ' + size : 'A runaway win for ' + win;
        } else if (margin <= limits[0]) {
          category = 'gameMargin';
          headline = sport === 'volleyball' ? win + ' go the distance' :
            variant ? 'A narrow escape for ' + win : win + ' hold on by ' + size;
        } else {
          headline = variant ? win + ' get past ' + loss : 'Round ' + round + ' goes to ' + win;
        }
        if (margin >= limits[1] || margin <= limits[0]) {
          details.push((margin >= limits[1] ? 'The winning margin reached ' : 'Only ') + size +
            (margin >= limits[1] ? '.' : ' separated the teams.'));
        }
        if (eloUpset) details.push('Elo gave ' + win + ' a ' + chance + ' chance to win. They gained ' + change.toFixed(1) + ' rating points.');
        if (different) details.push((eloUpset ? 'The Coaches Poll' : 'Elo') + ' had the winner higher.');
        if (day.formula && picks.custom === winner && (eloUpset || pollUpset)) {
          details.push(day.formula.name + ' had ' + win + ' ahead before the game.');
        }
        if (streak >= 3 && (pollUpset || eloUpset)) {
          story('gameStreak', 123, 3, winner, g, streak + ' straight, this time as underdogs',
            win + ' extend their winning streak against the ' + (pollUpset ? 'Coaches Poll' : 'Elo') + ' favorite.',
            final + ' ' + win + ' have won ' + streak + ' in a row. ' + loss + ' ranked higher in ' +
            (pollUpset ? 'the pregame Coaches Poll' : 'pregame Elo') + '.', String(streak), 'straight wins');
        }
        if (change >= 11 || before.eloRank - after.eloRank >= 2 || before.eloRank > 1 && after.eloRank === 1) {
          var movement = before.eloRank === after.eloRank ? 'hold at No. ' + after.eloRank :
            'move from No. ' + before.eloRank + ' to No. ' + after.eloRank;
          story('eloSwing', 117, 2, winner, g, before.eloRank > 1 && after.eloRank === 1 ?
            win + ' reach the top of Elo' : win + ' gain ' + change.toFixed(1) + ' Elo points',
            win + ' ' + movement + ' on the Elo list.',
            final + ' ' + win + ' started at ' + before.elo.toFixed(1) + ' and ended at ' + after.elo.toFixed(1) +
            '. They ' + movement + ' in Elo. ' + loss + ' drop ' + change.toFixed(1) + ' rating points.',
            '+' + change.toFixed(1), 'Elo points');
        }
      }
      var summary = pollUpset ? 'No. ' + before.pollRank + ' ' + win + ' beat No. ' + opponent.pollRank +
        ' ' + loss + ' in a Coaches Poll upset.' : eloUpset ? 'Elo gave ' + win + ' a ' + chance +
        ' chance to win before the game.' : details[0] || final;
      story(category, priority + (local ? 3 : 0), local ? 1 : 0, winner || (local ? 'student' : g.homeId),
        g, headline, summary, (final + ' ' + details.join(' ')).trim());
      if (day.upsetId && [g.homeId, g.awayId].indexOf(day.upsetId) >= 0) {
        var pick = day.upsetId, against = record(g, pick).opponentId;
        var basis = picks.poll === against ? (picks.elo === against ? 'the Coaches Poll and Elo' : 'the Coaches Poll') : 'Elo';
        var result = !winner ? 'finish level' : winner === pick ? 'win' : 'fall short';
        story('gamePick', 126, 4, pick, g, !winner ? 'Your pick earns a draw' :
          winner === pick ? 'You called the upset!' : 'The upset pick falls short',
          'Your pick, ' + name(pick) + ', ' + result + ' against ' + name(against) + '.',
          final + ' Your call was ' + name(pick) + ' to win. They trailed ' + name(against) +
          ' in ' + basis + ' before the game. ' + (!winner ? 'A draw leaves that win out of reach.' :
          winner === pick ? 'You had the winner.' : 'This one went to ' + name(against) + '.'));
      }
    }
    function ballot(edition, index) {
      var previous = editions[index - 1];
      if (edition.round !== round || !previous) return;
      previous.rankings.forEach(function (prior) {
        var id = prior.teamId, current = edition.rankings.find(function (r) { return r.teamId === id; });
        // The league currently ranks all five. Only a real omission from a
        // future shorter list would generate a story about becoming unranked.
        var out = !current || !current.rank, rank = out ? null : current.rank;
        var fell = prior.rank <= 3 && rank > 3, jump = !out && prior.rank - rank >= 2;
        if (!out && !fell && !jump) return;
        var title = out ? ' fall out of the poll' : fell ? ' slip out of the top three' :
          ' climb ' + (prior.rank - rank) + ' places';
        var summary = name(id) + ' go from No. ' + prior.rank + ' to ' +
          (out ? 'unranked' : 'No. ' + rank) + ' in the Coaches Poll.';
        story('pollMove', 111, 0, id, null, name(id) + title, summary, summary +
          ' Their record through round ' + round + ' is ' + recordWords(recordAt(v, id, round)) + '.',
          out ? 'NR' : '#' + rank, 'Coaches Poll ' + edition.number);
      });
    }
    function forecasts() {
      if (!day.formula) return;
      var rankings = typeof RankingCore !== 'undefined' ? RankingCore : require('../../site/assets/rankings.js');
      var comparison = rankings.compare([day.score]), totals = comparison.totals, winners = comparison.winners;
      var names = { poll: 'Coaches Poll', elo: 'Elo', custom: day.formula.name };
      var text = winners.length ? Object.keys(names).map(function (k) {
        return names[k] + ' ' + totals[k].correct + '/' + totals[k].attempts;
      }).join(' · ') + '.' : 'No decisive games with a pick from all three systems.';
      var title = !winners.length ? 'No head-to-head decision' : winners.length > 1 ?
        'A tie at the top of the forecast table' : 'Round ' + round + ' goes to ' + names[winners[0]];
      story('gameForecast', 128, 2, 'student', null, title, text,
        'Round ' + round + ' pregame picks in games all three systems called, excluding draws. ' + text +
        ' One round is a small sample. How will the comparison look after the next one?',
        String(totals.poll.attempts), 'shared decisions');
    }
    v.games.filter(function (g) { return g.round === round; }).forEach(game);
    editions.forEach(ballot);
    forecasts();
    return stories;
  }

  function gameDayEdition(v, history, editions) {
    var media = pollEdition(v, editions);
    if (!history || !history.length) return media;
    var coverage = history.reduce(function (all, day) {
      return day.round <= v.throughRound ? all.concat(gameDayStories(v, day, editions)) : all;
    }, []);
    var covered = coverage.map(function (s) { return s.gameId; }).filter(Boolean);
    // Replace routine recaps for these games, while keeping player features,
    // series history and poll coverage. Only the display is bounded.
    media.stories = coverage.concat(media.stories.filter(function (s) {
      return covered.indexOf(s.gameId) < 0 || ['recap','close','dominant','winningStreak'].indexOf(s.category) < 0;
    })).sort(function (a, b) {
      return b.round - a.round || b.priority - a.priority || a.id.localeCompare(b.id);
    }).slice(0, 80);
    var features = [], headlines = [], categories = [];
    function add(s) {
      if (!s || features.length >= 6 || headlines.indexOf(s.headline) >= 0 || categories.indexOf(s.category) >= 0) return;
      features.push(s);
      headlines.push(s.headline);
      categories.push(s.category);
    }
    var today = media.stories.filter(function (s) { return s.round === v.throughRound; });
    add(today.find(function (s) { return s.involvesStudent; }));
    add(today.find(function (s) { return s.gameId && own(v.games.find(function (g) { return g.id === s.gameId; })); }));
    add(today.find(function (s) { return !s.involvesStudent; }));
    add(today.find(function (s) { return s.category === 'upcoming'; }));
    add(today.find(function (s) { return s.category === 'pollLeader'; }));
    media.stories.forEach(add);
    media.featuredIds = features.map(function (s) { return s.id; });
    media.ticker = media.ticker.filter(function (item) { return item.type !== 'story'; });
    media.ticker.forEach(function (item) {
      if (item.gameId) {
        var lead = media.stories.find(function (s) { return s.gameId === item.gameId; });
        item.storyId = lead ? lead.id : null;
      }
    });
    features.filter(function (s) { return s.category !== 'upcoming'; }).forEach(function (s, i) {
      media.ticker.splice(i * 3, 0, { id: 'ticker-' + s.id, type: 'story',
        label: s.headline + ' · ' + s.summary, teamIds: s.teamIds.slice(), gameId: null, storyId: s.id });
    });
    return media;
  }

  // Lossless archive packing stores the actual published words and outlet
  // identity. Reopening never invokes a headline/article template again.
  function encode(text){
    var bytes='';Array.from(text).forEach(function(c){var p=c.codePointAt(0);if(p<128)bytes+=String.fromCharCode(p);else if(p<2048)bytes+=String.fromCharCode(192|(p>>6),128|(p&63));else if(p<65536)bytes+=String.fromCharCode(224|(p>>12),128|((p>>6)&63),128|(p&63));else bytes+=String.fromCharCode(240|(p>>18),128|((p>>12)&63),128|((p>>6)&63),128|(p&63));});
    var dictionary=Object.create(null),next=256,word='',out=[];for(var i=0;i<256;i++)dictionary[String.fromCharCode(i)]=i;
    for(var j=0;j<bytes.length;j++){var c=bytes[j],joined=word+c;if(dictionary[joined]!==undefined)word=joined;else{out.push(String.fromCharCode(dictionary[word]+256));if(next<54000)dictionary[joined]=next++;word=c;}}if(word)out.push(String.fromCharCode(dictionary[word]+256));return out.join('');
  }
  function decode(data){
    if(typeof data!=='string'||data.length>100000)throw new Error('Invalid packed news text.');var dictionary=[],next=256,word='',chunks=[],size=0;for(var i=0;i<256;i++)dictionary[i]=String.fromCharCode(i);
    for(var j=0;j<data.length;j++){var code=data.charCodeAt(j)-256,entry=dictionary[code];if(entry===undefined&&code===next&&word)entry=word+word[0];if(entry===undefined||code<0||code>=54000)throw new Error('Invalid packed news code.');chunks.push(entry);size+=entry.length;if(size>500000)throw new Error('Published news archive exceeds its limit.');if(word&&next<54000)dictionary[next++]=word+entry[0];word=entry;}
    var bytes=chunks.join(''),out='';for(var k=0;k<bytes.length;k++){var first=bytes.charCodeAt(k),cp;if(first<128)cp=first;else if((first&224)===192){cp=((first&31)<<6)|(bytes.charCodeAt(++k)&63);}else if((first&240)===224){cp=((first&15)<<12)|((bytes.charCodeAt(++k)&63)<<6)|(bytes.charCodeAt(++k)&63);}else if((first&248)===240){cp=((first&7)<<18)|((bytes.charCodeAt(++k)&63)<<12)|((bytes.charCodeAt(++k)&63)<<6)|(bytes.charCodeAt(++k)&63);}else throw new Error('Invalid packed news encoding.');out+=String.fromCodePoint(cp);}return out;
  }
  function pack(stories){
    var strings=[],outlets=[],stringIds=Object.create(null),outletIds=Object.create(null);
    function text(value){var id=stringIds[value];if(id===undefined){id=strings.length;stringIds[value]=id;strings.push(value);}return id;}
    var rows=stories.map(function(n){var key=JSON.stringify(n.outlet),outlet=outletIds[key];if(outlet===undefined){outlet=outlets.length;outletIds[key]=outlet;outlets.push(JSON.parse(key));}return [text(n.id),outlet,text(n.date),n.round,text(n.category),text(n.headline),text(n.preview),n.paragraphs.map(text),n.gameId===null?null:text(n.gameId),n.playerId===null?null:text(n.playerId),text(n.teamId)];});
    return {version:2,data:encode(JSON.stringify({version:1,strings:strings,outlets:outlets,stories:rows}))};
  }
  function unpack(archive){
    if(archive&&archive.version===2)return unpack(JSON.parse(decode(archive.data)));
    if(!archive||archive.version!==1||!Array.isArray(archive.strings)||!archive.strings.every(function(v){return typeof v==='string';})||!Array.isArray(archive.outlets)||!Array.isArray(archive.stories))throw new Error('Invalid published news archive.');
    function text(id){if(!Number.isInteger(id)||id<0||id>=archive.strings.length)throw new Error('Invalid published news reference.');return archive.strings[id];}
    return archive.stories.map(function(n){if(!Array.isArray(n)||n.length!==11||!Number.isInteger(n[1])||!archive.outlets[n[1]]||!Array.isArray(n[7]))throw new Error('Invalid published story.');return {id:text(n[0]),outlet:JSON.parse(JSON.stringify(archive.outlets[n[1]])),date:text(n[2]),round:n[3],category:text(n[4]),headline:text(n[5]),preview:text(n[6]),paragraphs:n[7].map(text),gameId:n[8]===null?null:text(n[8]),playerId:n[9]===null?null:text(n[9]),teamId:text(n[10])};});
  }
  function publish(view,seed){var h=0;for(var i=0;i<seed.length;i++)h=(Math.imul(h,31)+seed.charCodeAt(i))>>>0;var archiveTypes=['recap','close','dominant','defense','winningStreak','losingStreak','upset','individual','reserve','emerging','standings'];return select(mediaEvents(view).filter(function(e){return archiveTypes.indexOf(e.type)!==-1;})).map(function(e,i){return render(e,view,i,(h+i)%3);});}
  return {publish:publish,detect:detect,evaluate:evaluate,select:select,render:render,pack:pack,unpack:unpack,outlets:OUTLETS,edition:edition,mediaEvents:mediaEvents,mediaSelect:mediaSelect,pollEdition:pollEdition,gameDayEdition:gameDayEdition};
}());
if(typeof module!=='undefined'&&module.exports)module.exports=SeasonNews;
