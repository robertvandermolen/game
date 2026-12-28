/* Week 12. A bounded, public evidence bank from posted games and saved
 * choices only. No session, gameplay, film, demand draws or private models. */
var BoardThird = (function () {
  'use strict';
  const fixtures = () => typeof FixtureCore !== 'undefined' ? FixtureCore : require('./Fixtures.gs');
  const season = () => typeof SeasonCore !== 'undefined' ? SeasonCore : require('./Season.gs');
  const polls = () => typeof PollCore !== 'undefined' ? PollCore : require('./Poll.gs');
  const practice = () => typeof PracticeCore !== 'undefined' ? PracticeCore : require('./Practice.gs');
  const rates = () => typeof Week2Core !== 'undefined' ? Week2Core : require('./Week2.gs');
  const math = () => typeof TicketMath !== 'undefined' ? TicketMath : require('../../site/assets/ticket-math.js');
  const sum = (rows,fn) => rows.reduce((s,r)=>s+fn(r),0);
  const last = rows => rows[rows.length-1];
  const fmt = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g,',');
  const dollars = n => (n<0?'−':'')+'$'+fmt(Math.abs(n));
  const pct = n => !Number.isFinite(n) ? 'Unavailable' : n>0 && n<.05 ? '<0.1%' :
    n<100 && n>=99.95 ? '>99.9%' : n.toFixed(1)+'%';
  const table = (title,headers,rows)=>({title,headers,rows:rows.map(row=>row.map(v=>String(v??'Unavailable')))});
  const cue = (title,source,task,page,tables)=>({title,source,task,page,tables});
  const graph = (type,title,format,categories,series,statKey,extra={})=>({
    type,title,format,categories,series:series.map(([name,values])=>({name,values})),statKey,...extra
  });
  const choice = (id,angle,label,detail,title,subtitle,chart,caption,prep,fan)=>({
    id,angle,label,detail,panel:{title,subtitle,chart,caption,prep},fan
  });
  const text = (id,angle,label,detail)=>({id,angle,label,detail,text:detail});
  const brand = ({name,nickname,homeCity,logoId,primaryColor,secondaryColor})=>
    ({name,nickname,homeCity,logoId,primaryColor,secondaryColor});
  const own = g=>g.homeId==='student' || g.awayId==='student';
  const opponent = g=>g.homeId==='student'?g.awayId:g.homeId;
  const us = g=>g.homeId==='student'?g.homeScore:g.awayScore;
  const them = g=>g.homeId==='student'?g.awayScore:g.homeScore;
  const margin = g=>us(g)-them(g);
  const final = g=>(margin(g)>0?'W ':margin(g)<0?'L ':'D ')+us(g)+'–'+them(g);
  const wins = games=>games.filter(g=>margin(g)>0).length;
  const losses = games=>games.filter(g=>margin(g)<0).length;
  const result = (games,soccer)=>wins(games)+'–'+losses(games)+(soccer?'–'+games.filter(g=>!margin(g)).length:'');
  const full = {lo:0,hi:100,step:20};
  // Display windows only. Both line versions carry exactly the same values.
  function focused(values) {
    const min=Math.min(...values), max=Math.max(...values);
    if (min===max) return null;
    for (const step of [1,2,5,10,15,20]) {
      const hi=Math.min(100,Math.ceil(max/step+0.25)*step);
      const lo=Math.max(0,hi-step*4);
      if (min>=lo && max<=hi && hi-lo<=80) {
        const top=lo+step*4;
        if (top<=100) return {lo,hi:top,step};
      }
    }
    return null;
  }

  // Only conventional measures whose inputs are present throughout both
  // periods. For example, missing sac flies prevent a historical OPS.
  const trends = {
    basketball:[['fgm:fga','Field goal percentage','Field goals made / attempts × 100'],
      ['threePm:threePa','Three-point percentage','Threes made / attempts × 100']],
    football:[['passYards:passAttempts','Passing yards per attempt','Passing yards / pass attempts'],
      ['rushYards:rushAttempts','Rushing yards per carry','Rushing yards / carries']],
    soccer:[['shotsOnTarget:shots','Shooting accuracy','Shots on target / shots × 100'],
      ['saves:shotsFaced','Save percentage','Saves / (saves + goals allowed) × 100']],
    volleyball:[['hitting:attacks','Hitting percentage','(Kills − attack errors) / attacks'],
      ['receptionErrorPct','Serve-receive error rate','Reception errors / receptions × 100']],
    diamond:[['slugging','Slugging percentage','Total bases / at-bats'],
      ['era','Earned run average','Earned runs / pitching outs'],
      ['ops','On-base plus slugging','On-base percentage + slugging']]
  };
  function pooled(games,rate) {
    const keys = [...new Set([rate.numeratorTerms,rate.denominatorTerms,rate.secondNumeratorTerms||[],
      rate.secondDenominatorTerms||[]].flat().map(t=>t.key))];
    const stats={};
    for (const g of games) {
      const totals=g.boxScores?.find(b=>b.teamId==='student')?.totals;
      if (!totals || keys.some(k=>!Number.isFinite(totals[k]))) return null;
      for (const k of keys) stats[k]=(stats[k]||0)+totals[k];
    }
    return rates().calculate({stats,position:rate.positions[0]},rate);
  }
  function team(c) {
    const {games,prior,recent,city,unit,record,sources,standing,editions,bank}=c;
    const options=[], periods=[prior,recent], labels=['First '+prior.length,'Next '+recent.length];
    const checkpoint='Through Meeting 2 · '+record(prior)+'. Since then · '+record(recent)+'.';
    const cueResults=cue('Season results','Game Day · Results','Open the final score for each opponent.','results',['results']);
    const ranks=editions.map(e=>e.rankings.find(r=>r.teamId==='student')?.rank);
    sources.results=table('Official results · our score first',['Game','Round','Opponent','Result','Margin ('+unit+')'],
      games.map((g,i)=>[i+1,g.round,(g.homeId==='student'?'vs. ':'at ')+city(g),final(g),margin(g)]));
    sources.standings=table('League standings through round '+last(games).round,['Standing','Team','Record','For','Against'],
      standing.map(r=>[r.rank,r.name,r.wins+'–'+r.losses+(c.soccer?'–'+r.draws:''),r.for,r.against]));
    const standings=cue('League standings','Game Day · Standings','Find our record alongside the other four teams.','standings',['standings']);
    const subtitle=checkpoint+' Most recent game · '+city(last(games))+' '+final(last(games))+'.';
    const ask='Our last six games finished '+record(recent)+'. How does the scoring compare with the earlier games?';
    options.push(choice('scoring','score','Scoring by period',checkpoint,'Scoring since Meeting 2',subtitle,
      graph('column',unit+' per game','decimal1',labels,[['Scored',periods.map(p=>sum(p,us)/p.length)],
        ['Allowed',periods.map(p=>sum(p,them)/p.length)]],'for'),
      'Total '+unit.toLowerCase()+' scored or allowed divided by games played in each period. Byes are excluded.',[cueResults,standings],ask));
    [games,recent].forEach((sample,i)=>{
      const range='Games '+(games.length-sample.length+1)+'–'+games.length;
      const categories=sample.map((_,j)=>'G'+(games.length-sample.length+j+1));
      options.push(choice(i?'recent':'season','window',i?'Since Meeting 2':'Full season',range+' · '+record(sample),
        (i?'Recent results':'Season results')+' · '+unit.toLowerCase(),subtitle,
        graph('line',unit+' by game · '+range.toLowerCase(),'integer',categories,
          [['Scored',sample.map(us)],['Allowed',sample.map(them)]],'for'),
        'Game numbers count posted finals. '+sample.map(g=>margin(g)>0?'W':margin(g)<0?'L':'D').join(' · ')+'.',
        [cueResults,standings],ask));
    });
    // A two-date capacity line sometimes spans nearly the full range, or
    // has identical endpoints. In that case offer a useful second window
    // on the cumulative record when that series actually varies.
    if (!c.capacityScale) {
      const labels=Array.from({length:recent.length+1},(_,i)=>prior.length+i);
      const series=labels.map(n=>{
        const sample=games.slice(0,n);
        return 100*(wins(sample)+sample.filter(g=>margin(g)===0).length/2)/n;
      });
      const zoom=focused(series);
      if (zoom) [full,zoom].forEach((scale,i)=>{
        const range=(i?'Focused':'Full')+' scale · '+scale.lo+'–'+scale.hi+'%';
        const formula=c.soccer?'Wins plus half the draws':'Wins';
        options.push(choice(i?'wins-focused':'wins','record','Winning percentage · '+(i?'focused':'full'),
          range,'Winning percentage · '+range,checkpoint,
          graph('line','Cumulative win rate by game','percent1',labels.map(n=>'G'+n),[['Win rate',series]],'winPct',{scale}),
          formula+' divided by all games played to date × 100. The first point is the record at Meeting 2.',
          [cueResults,standings],'How did the last six results affect our season winning percentage?'));
      });
    }
    if (ranks.length>1 && ranks.every(Number.isInteger)) {
      sources.poll=table('Published Coaches Poll',['Poll','Round','Our place'],editions.map((e,i)=>[e.number,e.round,ranks[i]]));
      const move='No. '+ranks[0]+' at Meeting 2 and No. '+last(ranks)+' after the two home games.';
      options.push(choice('poll','rank','Coaches Poll movement',move,'Our place in the Coaches Poll',move+' '+checkpoint,
        graph('line','Poll rank by round','integer',editions.map(e=>'R'+e.round),[['Poll rank',ranks]],'poll',{scale:{lo:1,hi:5,step:1}}),
        'No. 1 is the highest rank. Each point shows the published poll after that round, including byes.',
        [cue('Poll editions','Coaches Poll','Check each edition against its publication round.','coaches-poll',['poll']),standings],
        'Our last poll put us at No. '+last(ranks)+'. Where do our results place us in the standings?'));
    }
    for (const [id,name,definition] of trends[c.family]||trends.diamond) {
      const rate=c.catalog.find(r=>r.id===id);
      const facts=periods.map(p=>pooled(p,rate));
      if (facts.some(a=>!Number.isFinite(a?.value))) continue;
      bank.rates.push(rate);
      const fraction=a=>(a.components||[a]).map(f=>f.numerator+'/'+f.denominator).join(' + ');
      const caption=definition+(id==='era'?' × '+rate.multiplier+' ('+(rate.multiplier/3)+' innings)':'')+
        '. Pooled totals · '+facts.map(fraction).join(' then ')+'.';
      const detail=labels.map((l,i)=>l+' · '+facts[i].display).join('  /  ');
      const key='rate-'+id;
      sources[key]=table(name+' · official totals',['Games','Calculation'],facts.map((f,i)=>[labels[i],f.formula]));
      options.push(choice(key,'rates',name,detail,name,checkpoint+' '+detail+'.',
        graph('column',name+' by period',rate.format,labels,[[name,facts.map(a=>a.value)]],'rate:'+id),caption,
        [cue(name,'Game Day · Results','The totals come from the box scores in each period.','results',[key,'results']),standings],
        'Where does our '+name.toLowerCase()+' stand after these six games compared with the earlier sample?'));
    }
    if (wins(games)>losses(games) && losses(recent)>wins(recent))
      c.story('down','season','A winning record under pressure','We stand at '+record(games)+' overall, including a '+record(recent)+' stretch since Meeting 2.');
    if (wins(recent)>losses(recent))
      c.story('run','season','The last six','We went '+record(recent)+' since Meeting 2, scoring '+sum(recent,us)+' '+unit.toLowerCase()+' and allowing '+sum(recent,them)+'.');
    if (wins(games)<=losses(games) && wins(recent)<=losses(recent))
      c.story('rebuild','season','Where we stand','We stand at '+record(games)+' overall. In our last six games we scored '+sum(recent,us)+' '+unit.toLowerCase()+' and allowed '+sum(recent,them)+'.');
    return options;
  }

  // Keep practice repetitions separate from the two official games. Use
  // the archived comparison, with each player's actual opportunities.
  function proposals(c,items) {
    return items.map((p,i)=>{
      const key='staff'+i, sample=(rows,k)=>rows.length?sum(rows,r=>r[k])+'/'+sum(rows,r=>r.n):'Unavailable';
      c.sources[key]=table(p.role+' · '+p.drill,['Evidence','Game detail'],[
        ['Proposal',p.claim],['Emphasis',p.emphasis],['Drill',p.detail]]);
      c.sources[key+'blocks']=table('Practice only · outcomes / '+p.unit,['Practice block',...p.metrics],
        ['Block 1','Block 2','Block 3','Before','After'].map((name,index)=>{
          const rows=p.history.filter(r=>r.period===index);
          return [name,sample(rows,'a'),sample(rows,'b')];
        }));
      c.sources[key+'players']=table('Practice only · '+p.metrics[0]+' / '+p.unit,
        ['Athlete','Position','Practice','Before','After'],p.players.map(a=>{
          const rows=p.history.filter(r=>r.playerId===a.id);
          return [a.name,a.position,a.attended?'Extra':'Regular',...[3,4].map(t=>sample(rows.filter(r=>r.period===t),'a'))];
        }));
      return cue(p.drill,'Practice Facility · '+p.role,'Open the proposal and its practice observations.',
        'practice-proposal/'+i,[key,key+'blocks',key+'players']);
    });
  }
  function practiceOptions(c,state,league) {
    const {bank,recent,city,sources}=c, {summary,finals}=state.fixtures;
    const items=practice().project(league,state).proposals, plans=finals.slice(0,2).map(f=>f.minutes);
    const changed=plans[0].some((n,j)=>n!==plans[1][j]);
    const drills=items.map(p=>p.drill).concat('General practice');
    const minutes=i=>plans[0][i]+(plans[0][i]!==plans[1][i]?' then '+plans[1][i]:'')+' min';
    const results=recent.slice(0,2), finalsText=results.map(g=>city(g)+' '+final(g)).join(' · ')+'.';
    const staff=proposals(c,items), options=[];
    sources.minutes=table('Week 9 · daily minutes by game',['Practice','Request','Game 1','Game 2'],
      drills.map((name,i)=>[name,items[i]?.minutes??'—',plans[0][i],plans[1][i]]));
    sources.week9=table('Week 9 · official games',['Opponent','Round','Result'],results.map(g=>[city(g),g.round,final(g)]));
    const schedule=cue('Practice minutes and finals','Practice Facility · Week 9 results',
      'The original schedule and both game results are in the two-game report.','practice-report',['minutes','week9']);
    const leader=plans[1].indexOf(Math.max(...plans[1]));
    const spend=changed?'We changed the daily allocation for Game 2.':'Both games used the same daily allocation.';
    options.push(choice('minutes','time','Daily practice minutes',spend,'Our 60-minute schedule',
      spend+' '+finalsText,
      graph('bar','Minutes per day · Week 9','integer',['Drill 1','Drill 2','Drill 3','General'],
        changed?[['Game 1',plans[0]],['Game 2',plans[1]]]:[['Both games',plans[0]]]),
      items.map((p,i)=>(i+1)+'. '+p.drill).join('   /   ')+'.',[schedule,...staff],
      'Game 2 included '+plans[1][leader]+' minutes for '+drills[leader]+'. What else was on the schedule?'));
    bank.measures=[];
    const seen=new Set();
    for (const [index,m] of summary.metrics.entries()) {
      const valid=p=>[p.before,p.after].every(b=>b && Number.isFinite(b.n) &&
        Number.isFinite(b.d) && b.d>0 && Number.isInteger(b.games) && b.games>0);
      if (!valid(m)) continue;
      const i=m.proposalIndex, p=items[i], key='measure'+index;
      const {label,numerator,denominator,description,percent,lowerIsBetter}=m;
      if (seen.has(label)) continue;
      seen.add(label);
      bank.measures.push({label,numerator,denominator,description,percent,lowerIsBetter});
      const format=percent?'percent1':/Batting average|Slugging/.test(label)?'decimal3':'decimal2';
      const values=a=>[a.before,a.after].map(b=>b.n*(percent?100:1)/b.d);
      const display=n=>percent?pct(n):n.toFixed(format==='decimal3'?3:2);
      const samples=a=>[a.before,a.after].map(b=>b.n+'/'+b.d).join(' to ');
      const games=a=>a.before.games+' and '+a.after.games;
      const teamName=label.startsWith('Opponent')?'Opponent':'Team';
      const role=rate=>rate.label.split(' · ').includes(label) || rate.label.replace(' / ',' per ')===label;
      const rate=c.catalog.find(role);
      const players=(m.players||[]).filter(a=>valid(a) && p.players.some(player=>player.id===a.id) &&
        (!rate || rate.positions.includes(a.position)) &&
        !(c.family==='football' && label==='Pass completion' && a.position!=='QB'));
      const teamValues=values(m);
      const displayPair=a=>values(a).map(display).join(' to ');
      sources[key]=table('Official games · '+label+' · '+numerator+' / '+denominator+
        (percent?' × 100':'')+(lowerIsBetter?' · lower is favorable':''),
        ['Group or player','Prior games','Before','Week 9 games','After'],[m,...players].map(a=>{
          const pair=values(a), cell=(b,j)=>b.n+'/'+b.d+' · '+display(pair[j]);
          return [a===m?teamName:a.name+' · '+a.position,a.before.games,cell(a.before,0),a.after.games,cell(a.after,1)];
        }));
      const metric=cue(label,'Practice Facility · Week 9 results','Select this measure in the official game report.',
        'practice-report/'+index,['week9','minutes',key]);
      const allocation=p.drill+' · '+minutes(i)+'. ';
      const definition=numerator+' / '+denominator+(percent?' × 100':'')+'.';
      const ask=(plans[0][i]+plans[1][i]?'We set aside '+minutes(i)+' for '+p.drill+'.':'We scheduled no time for '+p.drill+'.')+
        ' How did '+label.toLowerCase()+' compare across the two periods?';
      const chart=(series)=>graph('column',label,format,['Before','Week 9'],series,undefined,{measure:label});
      const teamOption=choice(key,key,label,allocation+displayPair(m),label,
        allocation+finalsText,chart([[teamName,teamValues]]),
        definition+' '+teamName+' · '+samples(m)+' across '+games(m)+' games, respectively.',
        [metric,staff[i]],ask);
      options.push(teamOption);
      const direction=a=>display(values(a)[0])===display(values(a)[1]) ? 0 :
        Math.sign(a.after.n*a.before.d-a.before.n*a.after.d)*(lowerIsBetter?-1:1);
      if (direction(m)>0 && plans[0][i]+plans[1][i]>0 && !c.used.practice)
        c.story('improved','practice','A gain on the official stat sheet',allocation+label+' went from '+displayPair(m)+' across '+games(m)+' games.');
      if (direction(m)<=0 && Math.max(plans[0][i],plans[1][i])>=20 && !c.used.attention)
        c.story('investment','attention','Time and results',allocation+label+' went from '+displayPair(m)+'. We went '+c.record(results)+' in Week 9.');
      if (players.length) {
        const a=players.slice().sort((x,y)=>y.after.d-x.after.d || y.before.d-x.before.d)[0];
        const roster=league.roster.find(r=>r.id===a.id);
        if (!roster) continue;
        const person=a.name+' · '+a.position;
        const player=choice(key+'-player',key,person,label+' · '+displayPair(a),
          label,allocation+person+'. '+finalsText,
          chart([[teamName,teamValues],[a.name,values(a)]]),
          definition+' Team · '+samples(m)+' ('+games(m)+' games). '+a.name+' · '+samples(a)+' ('+games(a)+' appearances).',
          [metric,cue(person,'Roster · Player statistics','Open the athlete’s statistical profile.','player/'+a.id,[key]),staff[i]],
          'How does '+a.name+' compare with the whole team on '+label.toLowerCase()+'?');
        player.panel.portraits=[{id:a.id,name:a.name,position:a.position,role:a.position,
          number:String(roster.number),portraitId:roster.portraitId||null}];
        options.push(player);
        if (direction(a)>0 && direction(m)<0 && !c.used.split)
          c.story('split','split','Player and team went different ways',label+' · '+a.name+' went from '+displayPair(a)+' while the team went from '+displayPair(m)+' in the Week 9 comparison.');
        if (direction(a)>0 && losses(results)>wins(results) && !c.used.contrast)
          c.story('contrast','contrast','A gain during a losing stretch','Week 9 · '+a.name+' moved from '+displayPair(a)+' in '+label.toLowerCase()+'. We went '+c.record(results)+'.');
      }
    }
    if (options.length===1) {
      options.push(choice('results','time','Week 9 scores',finalsText,'Two games after practice',
        spend+' '+finalsText,graph('column',c.unit+' · Week 9','integer',['Game 1','Game 2'],
          [['Scored',results.map(us)],['Allowed',results.map(them)]],'for'),
        'Official finals. Comparable practice measures were unavailable.',[schedule,...staff],
        'What could the staff measure in another two games?'));
    }
    const next=(leader+1)%4;
    c.plan('minutes','practice','Shift five minutes','Move five daily minutes from '+drills[leader]+' to '+drills[next]+' within the 60-minute budget used in Week 9’s second game.');
    c.plan('hold','practice','Protect the practice schedule','Keep '+plans[1][leader]+' minutes for '+drills[leader]+' as in Week 9’s second game. Defer extra time for '+drills[next]+'.');
    return options;
  }

  // Same eligible calls, score order and first-opportunity scouting
  // estimates as Game Plan. A call may be personal even on a delegated play.
  const tacticsBySport={
    basketball:['Attack the basket','Outside shot','Protect the basket','Guard perimeter','Halftime',
      'Points per shot decision','Points including free throws / eligible shot decisions','decimal2'],
    football:['Run','Pass','Stop the run','Cover the pass','Halftime',
      'Yards per play','Yards before enforcement / eligible plays','decimal1'],
    soccer:['Through the middle','Down the wings','Protect the middle','Defend wide','Halftime',
      'Attacks reaching a runner','Passes reaching a runner / eligible attacks × 100','percent1'],
    volleyball:['Outside attack','Quick middle','Block outside','Block the middle','After set 2',
      'Immediate points','First-hit points / eligible sets to hitters × 100','percent1'],
    baseball:['Fastballs','Off-speed & breaking','Look for speed','Wait for the break','After inning 4',
      'Pitches adding a strike','Strikes added / eligible pitches × 100','percent1'],
    softball:['Hard pitches','Changeups','Look for speed','Wait for a changeup','After inning 3',
      'Pitches adding a strike','Strikes added / eligible pitches × 100','percent1']
  };
  function tactics(c,state) {
    const {bank,city,recent,sources}=c, games=recent.slice(2,4), records=state.fixtures.finals.slice(2,4);
    const [call,other,response,alternate,pause,metric,formula,format]=tacticsBySport[c.family];
    const strategies=records.map(f=>f.strategy);
    const opportunities=strategies.map(s=>[s.before,s.after]);
    const count=(rows,k)=>rows.filter(r=>r[k]===0).length;
    const share=(rows,k)=>rows.length?100*count(rows,k)/rows.length:null;
    const value=rows=>rows.length?sum(rows,r=>r[3])*(format==='percent1'?100:1)/rows.length:null;
    const display=n=>n===null?'Unavailable':format==='percent1'?pct(n):n.toFixed(format==='decimal2'?2:1);
    const samples=opportunities.flat().map(a=>a.length).join(' / ');
    const manual=opportunities.flat().map(a=>a.filter(r=>!r[4]).length);
    const categories=['G1 pre','G1 post','G2 pre','G2 post'];
    const planned=strategies.flatMap(s=>[s.original,s.current]);
    const observed=opportunities.flat().map(a=>share(a,1));
    const opposing=opportunities.flat().map(a=>share(a,2));
    const outcomes=opportunities.flat().map(value);
    const finals=games.map((g,i)=>'G'+(i+1)+' · '+city(g)+' '+final(g)).join('   /   ')+'.';
    const phases=pause+' · before and after. Eligible calls in order · '+samples+'.';
    const options=[],probabilities=planned.map(n=>n+'%');
    bank.rivals=games.map(g=>brand(c.club(g)));
    bank.tactics=table(call+' · planned share',['Opponent','Mode','Opening','Break','Resumed','Final'],
      games.map((g,i)=>{
        const s=strategies[i];
        return [city(g),records[i].mode==='play'?'Played':'Simulated',s.original+'%',s.score.join('–'),s.current+'%',final(g)];
      }));
    bank.tactics.caption=pause+' · our score first. Remaining share · '+other+'. Personal calls override the assistant.';
    const scouts=games.map((g,i)=>{
      const s=strategies[i], key='scout'+i;
      const early=s.estimate>=.5;
      const estimate=(early?response:alternate)+' · about '+Math.round((early?s.estimate:1-s.estimate)*20)*5+'%';
      // The preview for the first Game Plan fixture precedes an intervening
      // bye. Use the last posted student game's snapshot for the form line.
      const previous=state.fixtures.rounds.find(r=>r.segment.coachedGameId===state.fixtures.finals[i+1].gameId);
      const row=previous.history.after.teams.find(t=>t.teamId===opponent(g));
      const form=row.margins.slice(-5).map(n=>n>0?'W':n<0?'L':'D').join(' ');
      sources[key+'form']=table('Pregame scouting · through round '+previous.history.round,
        ['Opponent','Record','Last five','First response estimate'],
        [[city(g),row.wins+'–'+row.losses+(c.soccer?'–'+row.draws:''),form,estimate]]);
      sources[key]=table(city(g)+' · projected '+metric.toLowerCase(),
        ['Our call',response,alternate],[call,other].map((label,j)=>[label,...s.matrix[j].map(v=>display(v*(format==='percent1'?100:1)))]));
      return cue('Scout · '+city(g),'Game Plan · Pregame estimates',
        'See the matchup estimates for each possible pair of calls.','scouting/'+i,[key+'form',key]);
    });
    sources.mix=table('Week 10 · eligible calls by stage · our score first',
      ['Opponent','Stage','Score at end','Plan · '+call,call,response,'Personal calls',metric],
      opportunities.flatMap((pair,i)=>pair.map((a,j)=>{
        const tally=k=>a.length?count(a,k)+'/'+a.length+' · '+pct(share(a,k)):'Unavailable';
        return [city(games[i]),j?'After':'Before',j?final(games[i]):strategies[i].score.join('–'),probabilities[2*i+j],
          tally(1),tally(2),manual[2*i+j],a.length?sum(a,r=>r[3])+'/'+a.length+' · '+display(value(a)):'Unavailable'];
      })));
    const prep=[cue('The two game plans','Game Plan · Two-game report','Open both teams’ calls, the break scores and the final results.',
      'game-plan',[bank.tactics,'mix']),...scouts];
    const changed=strategies.filter(s=>s.original!==s.current).length;
    const decision=changed===2?'Both mixes changed.':changed?'We changed one mix.':'We kept both mixes.';
    const concern='We planned '+call.toLowerCase()+' at '+planned[0]+'% against '+city(games[0])+'. How often did we use it?';
    options.push(choice('plan','mix','Intended probabilities',decision,call+' · planned mix',
      finals+' '+decision,graph('column','Planned share · '+call,'percent1',categories,[['Planned',planned]],'tacticMix',{scale:full}),
      pause+' separates the two plans. Remaining share · '+other+'. The assistant draws a fresh call each time.',prep,concern));
    if (observed.every(Number.isFinite)) {
      const caption=phases+' Personal calls · '+manual.join(' / ')+'.';
      options.push(choice('actual','mix','Observed choices',call+' · staff and personal calls',call+' · actual use',finals+' '+decision,
        graph('column','Observed share · '+call,'percent1',categories,[['Actual',observed]],'tacticUse',{scale:full}),caption,prep,concern),
        choice('versus','mix','Plan and observed use',call+' · both games',call+' · plan and actual use',
          finals+' '+decision,graph('column','Share of calls · '+call,'percent1',categories,
            [['Planned',planned],['Actual',observed]],'tacticUse',{scale:full}),caption,prep,concern),
        choice('response','opponent','Opposing calls',response+' · both games','How opponents responded',
          finals,graph('column','Observed share · '+response,'percent1',categories,[['Opponent',opposing]],'responseMix',{scale:full}),
          phases+' Other response · '+alternate+'.',prep,'How often did the two opponents choose “'+response+'” after the break?'),
        choice('outcome','outcome',metric,pause+' · both games',metric+' by stage',finals+' '+decision,
          graph('column',metric,format,categories,[[metric,outcomes]],'tacticResult'),formula+'. '+phases,prep,
          'What changed in '+metric.toLowerCase()+' after the break against '+city(games[0])+'?'));
    } else {
      options.push(choice('opportunities','sample','Tactical sample size','Both games · available observations',
        'Eligible tactical opportunities',finals,graph('column','Eligible calls','integer',categories,
          [['Calls',opportunities.flat().map(a=>a.length)]]),pause+' separates each pair. Counts include only plays with both tactics available.',prep,
        'How many opportunities did we have to use the plan in each period?'));
    }
    strategies.forEach((s,i)=>{
      const a=outcomes[2*i], b=outcomes[2*i+1], rival=city(games[i]);
      if (s.current===s.original && margin(games[i])>0 && !c.used.steady)
        c.story('held','steady','A win with the same plan',rival+' · '+final(games[i])+'. We kept the planned share for “'+call+'” at '+s.original+'% after the break.');
      if (s.current!==s.original && a!==null && b!==null && display(a)!==display(b) && !c.used.mix)
        c.story('mix','mix','After the adjustment',rival+' · “'+call+'” went from '+s.original+'% to '+s.current+'% in our plan. '+metric+' went from '+display(a)+' to '+display(b)+'.');
    });
    c.plan('mix','tactics','Start with the closing mix','Open the next game at '+last(planned)+'% for “'+call+'”, matching our closing plan against '+city(games[1])+'. Revisit it at the break.');
    if (last(planned)!==50)
      c.plan('balance','tactics','Split the tactical chances','Set “'+call+'” at 50% instead of our closing '+last(planned)+'% against '+city(games[1])+'. Give “'+other+'” the other half.');
    return options;
  }

  const offers={none:'No promotion',family:'Family Night',giveaway:'Giveaway'};
  function office(c,state) {
    const {bank,sources,city,games,recent}=c;
    const attendance=[],finance=[], home=recent.slice(4,6);
    const tickets=state.fixtures.finals.slice(4,6).map(f=>f.ticket);
    const [first,second]=tickets;
    const actual=tickets.map(t=>t.actual), projected=tickets.map(t=>t.projected);
    const fans=actual.map(a=>a.attendance), net=actual.map(a=>a.net), gross=actual.map(a=>a.gross);
    const capacity=tickets.map(t=>t.context.capacity), filled=fans.map((n,i)=>100*n/capacity[i]);
    const labels=['Date 1','Date 2'], prices=tickets.map(t=>dollars(t.price));
    const combined=fans[0]+fans[1], receipts=net[0]+net[1];
    const totals=fmt(combined)+' admissions and '+dollars(receipts)+' net from two home dates.';
    const vs=home.map((g,i)=>labels[i]+' · '+city(g)+' '+prices[i]+' · '+offers[tickets[i].promotion]).join('   /   ')+'.';
    bank.opponents=home.map(g=>brand(c.club(g)));
    bank.sales=table('Week 11 · actual sales',['Opponent','Price','Offer','Fans','Gross','Cost','Net'],
      tickets.map((t,i)=>[city(home[i]),prices[i],offers[t.promotion],fmt(fans[i]),dollars(gross[i]),dollars(t.actual.cost),dollars(net[i])]));
    bank.totals=[{label:'Combined attendance',value:fmt(combined)},{label:'Combined net',value:dollars(receipts)}];
    bank.metrics.push({label:'Net ticket revenue',value:dollars(receipts)});
    const ledger=first.history;
    sources.ledger=table('Five prior home dates · actual sales',
      ['Round','Opponent','Price','Offer','Fans','Capacity','Gross','Cost','Net'],
      ledger.map(r=>[r.round,r.opponentName,dollars(r.price),offers[r.promotion],fmt(r.attendance),fmt(r.capacity),
        dollars(r.gross),dollars(r.cost),dollars(r.net)]));
    const receiptsByGame=tickets.map((t,i)=>{
      const key='receipt'+i, context=t.context;
      const cost=t.promotion==='family'?'Family discounts':t.promotion==='giveaway'?'Giveaway cost':'Cost';
      sources[key]=table(context.venue+' · '+context.day+' · '+city(home[i])+' '+final(home[i])+' · '+
        prices[i]+' · '+offers[t.promotion]+' · '+fmt(capacity[i])+' seats',
        ['Sales','Fans','Capacity filled','Gross','Family packs',cost,'Net'],[t.projected,t.actual].map((a,j)=>
          [j?'Actual':'Projected',fmt(a.attendance),pct(100*a.attendance/capacity[i]),dollars(a.gross),a.groups,dollars(a.cost),dollars(a.net)]));
      return cue(city(home[i])+' · sales','Ticket Office · Game '+(i+1),
        'The receipt lists projections and actual sales for this date.','ticket/'+i,[key]);
    });
    const comparison=cue('Both home dates','Ticket Office · Two-game comparison','Open the comparison to find both receipts and combined totals.','ticket-comparison',
      [bank.sales,'receipt0','receipt1']);
    const history=cue('Historical sales','Ticket Office · Ticket history','The pre-assignment ledger lists the five earlier home games.',
      'ticket-history',['ledger',bank.sales]);
    const prep=[comparison,...receiptsByGame];
    const attendanceAsk=fans[0]===capacity[0]?'We sold out the first date. Where did net receipts finish compared with the second date?':
      fmt(capacity[0]-fans[0])+' seats went unfilled on the first date. How did attendance compare with our projection?';
    const capText=capacity[0]===capacity[1]?fmt(capacity[0])+' seats per date.':'Capacity · '+capacity.map(fmt).join(' / ')+'.';
    const actualFans=fmt(combined)+' admissions across both dates. '+capText;
    attendance.push(choice('fans','crowd','Paid attendance',actualFans,'Paid attendance',vs,
      graph('column','Paid admissions · Week 11','integer',labels,[['Actual',fans]],'ticketAttendance'),
      actualFans,prep,attendanceAsk));
    function line(scale,focus) {
      const label=(focus?'Focused':'Full')+' scale · '+scale.lo+'–'+scale.hi+'%';
      attendance.push(choice(focus?'focused':'capacity','crowd','Capacity filled · '+(focus?'focused':'full'),label,
        'Capacity filled · '+label,vs,
        graph('line','Seats filled · Week 11','percent1',labels,[['Actual',filled]],'ticketFill',{scale}),
        'Paid attendance / capacity × 100. '+fans.map((n,i)=>fmt(n)+' of '+fmt(capacity[i])).join(' then ')+'.',
        prep,attendanceAsk));
    }
    line(full,false);
    if (c.capacityScale) line(c.capacityScale,true);
    attendance.push(choice('forecast','forecast','Projected and actual fans',actualFans,'Attendance against projection',vs,
      graph('column','Paid admissions · Week 11','integer',labels,[['Projected',projected.map(a=>a.attendance)],['Actual',fans]],'ticketProjection'),
      'Projection at the chosen price and offer. '+actualFans,prep,attendanceAsk));
    if (ledger.length) {
      const previous=ledger.map(r=>r.attendance);
      attendance.push(choice('history','history','Earlier home games','Prior home dates and Week 11','Attendance at home',
        vs,graph('line','Paid admissions by home date','integer',ledger.map(r=>'R'+r.round).concat(home.map(g=>'R'+g.round)),
          [['Actual',previous.concat(fans)]],'ticketAttendance'),
        'Rounds are shown in home-date order. The last two dates are the Week 11 games. '+capText,
        [history,comparison],'How do these crowds compare with our earlier home dates?'));
    }
    const cost='Gross sales equal price × attendance. Net subtracts giveaway costs and family discounts.';
    const expense=sum(actual,a=>a.cost);
    const concern=expense?'Our offers cost '+dollars(expense)+' across the two dates. What did we keep after those costs?':
      'What did we take in on each home date compared with the original projection?';
    function bars(id,title,data,statKey,caption) {
      finance.push(choice(id,'revenue',title,totals,title,vs,graph('column','Ticket revenue · USD','money',
        labels,data,statKey),caption,prep,concern));
    }
    bars('gross','Gross ticket sales',[['Gross',gross]],'ticketGross',cost+' '+totals);
    bars('net','Net ticket revenue',[['Net',net]],'ticketNet',cost+' '+totals);
    if (expense) {
      bars('cost','Sales and promotion costs',[['Gross',gross],['Cost',actual.map(a=>a.cost)]],'ticketCost',cost+' '+totals);
      bars('split','Gross and net sales',[['Gross',gross],['Net',net]],'ticketNet',cost+' '+totals);
    }
    bars('projected','Projected and actual net',[['Projected',projected.map(a=>a.net)],['Actual',net]],
      'ticketNet','Projections use the selected prices and offers. Net subtracts costs and discounts. '+totals);
    tickets.forEach((t,i)=>{
      const {context,price,promotion}=t;
      const range=Array.from({length:context.max-context.min+1},(_,j)=>context.min+j);
      const values=range.map(n=>math().project(context,n,promotion).net);
      const venue=city(home[i]);
      finance.push(choice('price'+i,'price',venue+' · price curve',prices[i]+' · '+offers[promotion],
        'Projected net · '+venue,
        labels[i]+' · '+offers[promotion]+'. At '+prices[i]+' the projected net was '+dollars(projected[i].net)+
        ' and actual net was '+dollars(net[i])+'.',
        graph('line','Projected net by ticket price · USD','money',range.map(dollars),[['Projected',values]],'ticketNet',
          {marker:price-context.min}),
        'The marker shows the selected price of '+prices[i]+'. Each projection holds the offer and '+fmt(context.capacity)+'-seat limit fixed.',
        [receiptsByGame[i],comparison],'Against '+venue+', how did actual receipts compare with the projection at '+prices[i]+'?'));
    });
    const high=+(fans[1]>fans[0]), low=1-high;
    if (fans[high]>fans[low] && net[high]<net[low])
      c.story('opposite','gate','The larger crowd earned less',city(home[high])+' drew '+fmt(fans[high])+' fans and netted '+dollars(net[high])+'. '+city(home[low])+' drew '+fmt(fans[low])+' and netted '+dollars(net[low])+'.');
    if (wins(games)>losses(games) && combined<.75*sum(capacity,n=>n))
      c.story('empty','gate','A winning team with seats to fill','We went '+c.record(games)+' overall. The two home dates left '+fmt(sum(capacity,n=>n)-combined)+' seats open between them.');
    if (wins(games)<losses(games) && ledger.length && receipts/2>sum(ledger,r=>r.net)/ledger.length)
      c.story('income','gate','A losing record and higher average receipts','Our record is '+c.record(games)+'. Average net receipts beat the average of the prior '+ledger.length+' home dates.');
    if (tickets.every(t=>t.actual.attendance<t.projected.attendance && t.actual.net<t.projected.net))
      c.story('miss','projection','Two optimistic forecasts','Attendance and net revenue fell short of the original projections on both home dates.');
    const loss=tickets.findIndex(t=>t.actual.cost>t.actual.gross);
    if (loss>=0) c.story('loss','promotion','A shortfall at the gate',city(home[loss])+' · '+dollars(actual[loss].cost)+
      ' in promotion costs exceeded gross sales of '+dollars(gross[loss])+'.');
    const sold=tickets.findIndex((t,i)=>fans[i]===capacity[i]);
    if (sold>=0) c.story('sold','gate','A full house',city(home[sold])+' · we filled all '+fmt(fans[sold])+' seats at '+prices[sold]+' before discounts. Net receipts were '+dollars(net[sold])+'.');
    c.story('gate','ticket-income','The two home dates','Our two home games drew '+fmt(combined)+' paid admissions. Net receipts totaled '+dollars(receipts)+' after '+dollars(expense)+' in costs and discounts.');
    if (second.price>second.context.min && fans[1]<capacity[1])
      c.plan('crowd','price','Put attendance first','Test a price below '+prices[1]+' at a comparable home game. Accept less per ticket in pursuit of a larger crowd.');
    if (first.price<first.context.max)
      c.plan('ticket','price','Put revenue per seat first','Test a price above '+prices[0]+' with the first date’s offer. Accept the risk of more empty seats.');
    if (tickets.some(t=>t.promotion!=='none'))
      c.plan('cost','promotion','Revisit promotions','Compare a home date without incentives against our '+dollars(expense)+' in costs and discounts. Track both turnout and net sales.');
    else c.plan('offer','promotion','Try Family Night','Offer a four-seat family discount at '+prices[1]+' per ticket. Track larger groups and foregone revenue together.');
    return {attendance,finance};
  }

  // Shuffle related sets as units so two versions of a graph stay adjacent.
  // Numeric order, periods, scores, prices and samples never move.
  function build(state,league) {
    if (!state || !league || !fixtures().complete11(state) || !practice().ready(state.practice)) return null;
    const sport=league.sportKey, family=sport.replace(/^(mens|womens)-/,''), soccer=family==='soccer';
    const unit=({soccer:'Goals',volleyball:'Sets',baseball:'Runs',softball:'Runs'})[family]||'Points';
    const end=state.fixtures.finals[5].ticket.context.round, poll=fixtures().poll(state,end);
    const view=season().extendedHistory({...league,season:state.season},poll.segments);
    const games=view.games.filter(own), recent=games.slice(-6), prior=games.slice(0,-6);
    if (!prior.length || recent.some((g,i)=>g.id!==state.fixtures.finals[i].gameId)) return null;
    const standing=polls().standings(view.teams,view.games,sport);
    const editions=poll.editions.filter(e=>e.round>=last(prior).round && e.round<=end);
    const club=g=>league.opponents.find(t=>t.id===opponent(g));
    const record=rows=>result(rows,soccer);
    const bank={version:2,week:12,variant:'third-v1',sportKey:sport,sportLabel:league.sportLabel,team:brand(league.roster[0].team),
      sources:{},rates:[],groups:[],metrics:[
        {label:soccer?'Record (W–L–D)':'Season record',value:record(games)},
        {label:'Standings',value:'No. '+standing.find(r=>r.teamId==='student').rank},
        {label:'Since Meeting 2',value:record(recent)}
      ]};
    function order(key) {
      let n=2166136261;
      for (const ch of state.seed+'|meeting3|'+key) n=Math.imul(n^ch.charCodeAt(0),16777619);
      n^=n>>>16; n=Math.imul(n,0x7feb352d); n^=n>>>15;
      return n>>>0;
    }
    const story=[],plan=[],used={};
    const capacityScale=focused(state.fixtures.finals.slice(4,6).map(({ticket:t})=>100*t.actual.attendance/t.context.capacity));
    const c={games,recent,prior,club,city:g=>club(g).homeCity,unit,record,sources:bank.sources,
      editions,standing,soccer,bank,family,catalog:rates().catalog(sport),used,capacityScale,
      story:(id,angle,label,detail)=>{used[angle]=true; story.push(text(id,angle,label,detail));},
      plan:(...args)=>plan.push(text(...args))};
    function group(key,label,options) {
      const rank=o=>order(key+'|'+o.angle);
      options.sort((a,b)=>rank(a)-rank(b)||order(key+a.id)-order(key+b.id));
      bank.groups.push({key,label,options});
    }
    group('team','Team update',team(c));
    group('practice','Practice',practiceOptions(c,state,league));
    group('tactics','Game Plan',tactics(c,state));
    const sales=office(c,state);
    group('attendance','Attendance',sales.attendance);
    group('finance','Revenue',sales.finance);
    c.story('sample','sample','Three two-game snapshots','Week 9 · '+record(recent.slice(0,2))+
      '. Game Plan · '+record(recent.slice(2,4))+'. Ticket Office · '+record(recent.slice(4,6))+
      '. Each period covers just two games.');
    group('story','Headline',story);
    group('plan','Recommendation',plan);
    bank.featured=bank.groups[order('topic')%5].key;
    return JSON.parse(JSON.stringify(bank));
  }
  return {build};
}());
if(typeof module!=='undefined' && module.exports)module.exports=BoardThird;
