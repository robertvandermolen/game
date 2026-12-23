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
    for(var round=1;round<=view.throughRound;round++){var tallies=view.teams.map(function(t){var games=view.games.filter(function(g){return g.round<=round&&(g.homeId===t.id||g.awayId===t.id);}),wins=games.filter(function(g){return record(g,t.id).won;}).length,draws=games.filter(function(g){return record(g,t.id).draw;}).length;return {id:t.id,wins:wins,points:f==='soccer'?wins*3+draws:wins*2,difference:games.reduce(function(n,g){var r=record(g,t.id);return n+r.for-r.against;},0)};}).sort(function(a,b){return b.points-a.points||b.difference-a.difference||a.id.localeCompare(b.id);});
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
    if(e.type==='winningStreak'||e.type==='losingStreak'){var winning=e.type==='winningStreak';headline=winning?(v?name+' make it three straight':'Another win extends '+name+'’s run'):(v?'Three consecutive losses for '+name:name+' seek a response after a third straight loss');body=[gameText,name+' have '+(winning?'won':'lost')+' each of their last three completed games. This describes the recorded run of results, with the rest of the schedule still unplayed.'];}
    if(e.type==='upset'){var unbeaten=team(view,e.unbeatenId);headline=v===0?name+' end '+unbeaten.name+'’s unbeaten start':v===1?'Previously unbeaten '+unbeaten.name+' fall':name+' hand '+unbeaten.name+' their first defeat';body=[gameText,unbeaten.name+' entered this game with '+e.priorWins+' wins from '+e.priorWins+' completed games. '+name+' stopped that perfect start.'];}
    if(e.type==='individual'||e.type==='reserve'||e.type==='emerging'){headline=e.type==='reserve'?(v?e.playerName+' supplies '+e.value+' '+e.metric+' from a reserve role':'Reserve contribution puts '+e.playerName+' in the spotlight'):e.type==='emerging'?(v?e.playerName+' sets a new personal season high':e.value+' '+e.metric+' mark a new high for '+e.playerName):(v===0?e.playerName+' produces '+e.value+' '+e.metric:v===1?'A productive outing for '+e.playerName:e.playerName+' features in the numbers');body=[gameText,e.playerName+' recorded '+e.value+' '+e.metric+' for '+name+'.',e.type==='reserve'?'The player was outside the opening lineup and participated in this completed game. Playing opportunities are recorded alongside the production in the game log.':e.type==='emerging'?'The previous high across recorded appearances this season was '+e.previousHigh+' '+e.metric+'.':'The game log places that performance alongside other completed appearances.'];}
    if(e.type==='quiet'){headline=v?'A quieter game for '+e.playerName:e.playerName+' held to zero '+e.metric;body=[gameText,e.playerName+' participated and recorded zero '+e.metric+'. That follows '+e.previousGames+' earlier appearances with positive production in this statistic. Zero production and no participation are different entries in the game log.'];}
    if(e.type==='variation'){headline=v?e.playerName+'’s game log spans '+e.low+' to '+e.high+' '+e.metric:'A closer look at '+e.playerName+'’s opening performances';body=[e.playerName+' recorded between '+e.low+' and '+e.high+' '+e.metric+' across '+e.n+' appearances for '+name+'.','The performance analysis shows each game and its playing opportunities. Those completed results describe the season so far; they do not guarantee the next result.'];}
    if(e.type==='standings'){headline=v?name+' move to the top of the table':'A change at the top: '+name+' lead the league';body=[name+' lead the league standings through round '+e.round+' with '+e.wins+' recorded wins.','Teams are ordered by competition points or wins, then scoring difference. Byes can leave teams with different numbers of completed games.'];}
    var outlet=e.type==='recap'||e.type==='standings'?OUTLETS[2]:e.type==='variation'||e.type==='quiet'||e.type==='emerging'?OUTLETS[3]:e.teamId==='student'?OUTLETS[1]:OUTLETS[0];return {id:'news-'+index+'-'+e.round,outlet:outlet,date:e.date,round:e.round,category:e.type,headline:headline,preview:body[0],paragraphs:body,gameId:e.gameId||null,playerId:e.playerId||null,teamId:e.teamId};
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
  function publish(view,seed){var h=0;for(var i=0;i<seed.length;i++)h=(Math.imul(h,31)+seed.charCodeAt(i))>>>0;return select(evaluate(detect(view))).map(function(e,i){return render(e,view,i,(h+i)%3);});}
  return {publish:publish,detect:detect,evaluate:evaluate,select:select,render:render,pack:pack,unpack:unpack,outlets:OUTLETS};
}());
if(typeof module!=='undefined'&&module.exports)module.exports=SeasonNews;
