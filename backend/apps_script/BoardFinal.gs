/* The final meeting reads completed records only. No simulation, forecast
 * regeneration, or access to other leagues is needed to build these exhibits. */
var BoardFinal = (function () {
  'use strict';
  const bracket = () => typeof BracketCore !== 'undefined' ? BracketCore : require('../../site/assets/bracket.js');
  const rankings = () => typeof RankingCore !== 'undefined' ? RankingCore : require('../../site/assets/rankings.js');
  const week2 = () => typeof Week2Core !== 'undefined' ? Week2Core : require('./Week2.gs');
  const fmt = n => '$'+String(n).replace(/\B(?=(\d{3})+(?!\d))/g,',');
  const finite = Number.isFinite;
  const table = (title,headers,rows)=>({title,headers,rows:rows.map(row=>row.map(v=>String(v??'Unavailable')))});
  const cue = (title,source,page,task,...tables)=>({title,source,page,task,tables});
  const photo = ({id,name,number,portraitId},role)=>({id,name,number,portraitId:portraitId??null,role});
  const percent = {lo:0,hi:100,step:20};
  const graph = (title,format,categories,values,meta={})=>({
    type:'column',title,format,categories,series:[{name:title,values}],...meta
  });
  const item = (id,angle,label,detail,title,subtitle,chart,caption,prep,portraits)=>({
    id,angle,label,detail,panel:{title,subtitle,chart,caption,prep,portraits}
  });
  const rounds = ['Opening round','League final','National semifinal','National final'];
  function finish(playoffs) {
    const {field,results}=playoffs;
    if (!field.regions[0].includes('student')) return 'Did not qualify';
    const winners=results.map(r=>r.winner);
    if (winners[10]==='student') return 'National champion';
    const exit=results.findIndex((r,i)=>r.winner!=='student' && bracket().pair(field,winners,i).includes('student'));
    return rounds[bracket().starts.findIndex(n=>exit<n)-1];
  }

  function team(bank,playoffs) {
    const {teams,standings,metrics}=playoffs.field, north=standings.map(id=>teams[id]);
    const club=teams.student, record=club.rec+' · No. '+club.seed+' in the North';
    const places=north.map(t=>t.id==='student'?'Us':'No. '+t.seed);
    const tableRows=north.map(t=>[t.seed,t.name,t.rec,t.seed<=3?'Qualified':'Did not qualify']);
    bank.sources.north=table('North · regular season',['Standing','Team','Record','Postseason'],tableRows);
    const options=[item('wins','record','North standings',record,'The race for three playoff spots',
      record+'. Postseason · '+finish(playoffs)+'.',graph('Regular-season wins','integer',places,north.map(t=>t.wins),{statKey:'wins'}),
      'Teams appear in final league order. The first three qualified. The top team received a bye.',
      [cue('Final standings','Bracket Challenge · North','playoffs','Find our record and the three qualifying teams in the North standings.','north')])];
    // Week 14 retains the exact complete-case sample and calculation for
    // each regional comparison, including teams eliminated before the bracket.
    metrics.forEach((m,i)=>{
      const values=north.map(t=>t.stats[i]);
      if (!values.every(finite) || !i) return;
      const samples=north.map(t=>parseInt(t.samples[i],10));
      const low=Math.min(...samples),high=Math.max(...samples);
      const sample=(low===high?low:low+'–'+high)+' games per team with complete inputs.';
      const label=m.label, key='north-'+m.id;
      const format=m.suffix==='%'?'percent1':m.decimals?'decimal'+m.decimals:'integer';
      const help=m.help+' '+(m.dir<0?'Lower':'Higher')+' values are generally favorable.';
      options.push(item(key,'league',label,'Our team · '+values[club.seed-1]+m.suffix+' · '+club.samples[i].split(' · ')[0],
        'North · '+label,record+'. '+sample,graph(label,format,places,values,{help}),
        m.help+' Teams appear in final league order.',
        [cue('Five-team comparison','Bracket Challenge · Regular season','playoffs',
          'Compare our row with each club in the North. Check how many games supplied all inputs.',
          table(label,['Standing','Team',label,'Sample and calculation'],north.map(t=>[t.seed,t.name,t.stats[i]+m.suffix,t.samples[i]])))]));
    });
    const postseason=[],winners=playoffs.results.map(r=>r.winner);
    playoffs.results.forEach((r,i)=>{
      const pair=bracket().pair(playoffs.field,winners,i), index=pair.indexOf('student');
      if (index<0) return;
      const round=rounds[bracket().starts.findIndex(n=>i<n)-1];
      postseason.push([round,teams[pair[1-index]].name,r.scores[index],r.scores[1-index],
        (r.winner==='student'?'Win':'Loss')+r.extra]);
    });
    if (postseason.length) {
      const family=bank.sportKey.replace(/^(mens|womens)-/,'');
      const units=({baseball:'Runs',softball:'Runs',soccer:'Goals',volleyball:'Sets'})[family]||'Points';
      const chart={type:'column',title:units+' per game',format:'integer',categories:postseason.map((r,i)=>'Game '+(i+1)),
        series:[{name:'For',values:postseason.map(r=>r[2])},{name:'Against',values:postseason.map(r=>r[3])}],statKey:'for'};
      options.push(item('tournament','record','Postseason results',finish(playoffs),'Our playoff run',
        record+'. Postseason · '+finish(playoffs)+'.',chart,
        postseason.map(([r,,a,b,outcome])=>r+' · '+outcome+' '+a+'–'+b).join('   /   '),
        [cue('Postseason scorebook','Bracket Challenge · Results','playoffs','Trace our route through the final bracket. Check byes and tiebreaks separately.',
          table('Our tournament results',['Round','Opponent','For','Against','Result'],postseason))]));
    }
    return options;
  }

  function personnel(bank,state,league) {
    const find=id=>league.roster.find(p=>p.id===id);
    const signed=state.signedIds.map(find);
    const contracts=table('Opening signings',['Player','Position','Annual salary'],signed.map(p=>[p.name,p.position,fmt(p.salary)]));
    const out=[item('signings','signings','Opening payroll',signed.length+' contracts · '+fmt(league.startingBudget-league.budget),
      'Building the opening roster',fmt(league.startingBudget)+' signing budget · '+fmt(league.budget)+' unspent.',
      graph('Annual salary · USD','money',signed.map((p,i)=>p.position+' '+(i+1)),signed.map(p=>p.salary),{statKey:'salary'}),
      'In signing order · '+signed.map(p=>p.name).join(', ')+'.',
      [cue('Opening contracts','First Board Meeting · Signings','board-report',
        'Use the recorded signing costs here and the opening report to review the original budget.',contracts)])];
    const original=state.season.boardLineup || (state.season.boardLineupCurrent ? state.week2.decisions : null);
    const rates=week2().catalog(bank.sportKey);
    (original||state.week2.decisions).forEach((d,i)=>{
      const pair=[d.starter,d.alternative],role=['Selected','Alternative'];
      const rate=rates.find(r=>r.id===d.rateId) || week2().catalog(bank.sportKey,true).find(r=>r.id===d.rateId);
      if (!rate || pair.some(p=>!finite(p.value))) return;
      bank.rates.push(rate);
      const label=rate.label.split(' · ').pop();
      out.push(item('lineup-'+i,'lineup',d.starter.name+' · '+d.slotId,label+' · '+pair.map(p=>p.display).join(' vs. '),
        (original?'Opening lineup':'Saved lineup')+' · '+d.slotId,
        'We selected '+d.starter.name+' over '+d.alternative.name+'. Prior-season statistics.'+(original?'':' Earlier revisions unavailable.'),
        graph(label,rate.format,role,pair.map(p=>p.value),{statKey:'rate:'+rate.id}),
        rate.formula+'. '+pair.map(p=>p.formula).join('   /   '),
        [cue('Lineup comparison','First Board Meeting · Starting lineup','board-report',
          'Match the starter with the recorded alternative. Read the two original calculations below.',
          table('Prior season · '+label,['Role','Player','Calculation'],pair.map((p,j)=>[role[j],p.name,p.formula])))],
        pair.map((p,j)=>photo(find(p.id),role[j]))));
    });
    const d=state.season.decision, s=d.snapshot, stat=s.statistic;
    const pair=[s.starter,s.reserve], rows=[s.comparison.starter,s.comparison.reserve];
    if (rows.every(r=>finite(r.average) && r.n>=2)) {
      const role=['Starter','Reserve'], detail='Reserve time · '+({more:'increase',less:'decrease',same:'keep unchanged'})[d.adjustment];
      const rate=stat.kind==='rate' && rates.find(r=>r.id===stat.rateId || 'rate:'+r.id===stat.id);
      if (rate) bank.rates.push(rate);
      out.push(item('usage','usage','Playing time',detail,'Playing time after five games',
        'Starter · '+pair[0].name+'. Reserve · '+pair[1].name+'. '+detail+'.',
        graph('Average · '+stat.label,rate?.format||'decimal2',role,rows.map(r=>r.average),{statKey:stat.id}),
        'Original plan. Average of '+rows[0].n+' and '+rows[1].n+' observed game values, respectively. '+(rate?.formula||'Games without an appearance are excluded.'),
        [cue('Playing time after Game 5','Playing Time · Opening comparison','playing-time',
          'Check both samples and the original plan below. Later plans may differ.',
          table(stat.label+' · opening games',['Player','Game','Value','Opportunities'],rows.flatMap((r,i)=>
            r.values.map((v,j)=>[pair[i].name,j+1,finite(v)?Number(v.toFixed(3)):null,r.opportunities?.[j]]))))],
        pair.map((p,i)=>photo(find(p.id),role[i]))));
    }
    return out;
  }

  function forecasts(state) {
    const p=state.playoffs, recap=bracket().recap(p), changes=recap.versions.reduce((n,v)=>n+v.changed,0);
    const team=id=>p.field.teams[id].name;
    const out=[item('bracket','bracket','Bracket revisions',changes+' changed picks across four versions',
      'Original and updated predictions','All 11 tournament games. Updated picks use the last permitted selection before each game.',
      graph('Correct picks out of 11','integer',['Original','Updated'],[recap.original,recap.updated],
        {help:'Count one point per predicted winner. Both versions are scored on the same 11 games. Higher means more correct picks.'}),
      'Correct picks for games still to play when submitted · '+recap.versions.map((v,i)=>'Version '+(i+1)+' · '+v.correct+'/'+v.total).join('   /   ')+'.',
      [cue('Eleven tournament predictions','Bracket Challenge · Recap','playoffs',
        'Compare the original winner, final pick and result for each game. Check the number of remaining games in each saved version.',
        table('Tournament picks',['Game','Original','Updated','Winner'],p.results.map((r,i)=>[i+1,team(p.versions[0][i]),team(r.pick),team(r.winner)])),
        table('Prediction sheets',['Version','Remaining','Changed','Correct'],recap.versions.map((v,i)=>[i+1,v.total,v.changed,v.correct])))])];
    const history=state.gameDay.history.concat(state.coach.history,state.fixtures.rounds.map(r=>r.history),p.history);
    const scores=history.filter(day=>day.formula && day.score).map(day=>day.score);
    const {totals}=rankings().compare(scores), n=totals.custom.attempts;
    if (n) {
      const labels=['Poll','Elo','Ours'], rows=[totals.poll,totals.elo,totals.custom],f=state.gameDay.formula;
      out.push(item('systems','rankings','Ranking systems',f.name+' · '+n+' common decisions',
        'Predicting the winner',f.name+' compared with the Coaches Poll and Elo through the regular-season finale.',
        graph('Correct picks out of '+n,'integer',labels,rows.map(r=>r.correct),{help:'Count of correct pregame picks on the same decisive games. Higher is more accurate.'}),
        'Draws and games without a pick from all three systems are excluded. Each system made '+n+' comparable predictions.',
        [cue('Pregame forecasts','Game Day · Rankings','rankings','Check the locked formula and compare only common decisions.',
          table('Correct picks',['System','Correct','Decisions'],rows.map((r,i)=>[labels[i],r.correct,r.attempts])),
          table(f.name+' · relative weights',['Win rate','Margin','Schedule','Elo','Margin cap'],[[f.winPct,f.margin,f.sos,f.elo,f.cap]]))]));
    }
    return out;
  }

  function coaching(state) {
    const calls=state.coach.game.calls, soccer=/soccer$/.test(state.sportKey);
    // Only personal calls carry an option selection on all engine versions.
    // Report the estimated state change separately from the observed play.
    const callsWithEstimates=calls.map((c,i)=>({c,i})).filter(({c})=>[c.win,c.afterWin].every(finite) &&
      (!soccer || [c.draw,c.afterDraw].every(finite)) && c.options.some(o=>o.id===c.selection));
    if (!callsWithEstimates.length) return [];
    const index=Math.floor(callsWithEstimates.length/2),{c,i}=callsWithEstimates[index];
    const selected=c.options.find(o=>o.id===c.selection);
    const series=[{name:'Win',values:[c.win*100,c.afterWin*100]}];
    if (soccer) series.push({name:'Draw',values:[c.draw*100,c.afterDraw*100]});
    const chart={type:'column',title:'Estimated result probability',format:'percent1',categories:['Before','After'],series,
      scale:percent,help:'Estimated probability of the stated game result immediately before and after this play. A larger estimate means that result was more likely.'};
    return [item('call','coach','Game film · Call '+(i+1),c.title,'Coached game · '+c.title,
      'Call '+(i+1)+' · '+c.event.period+' · '+selected.label+'. '+c.outcome,chart,
      'The estimates refer to the game result. Only the selected play has an observed outcome.',
      [cue('Personal call '+(i+1),'Coached Game · Film Room','coach',
        'Find the recorded call at '+c.event.period+'. Match the situation and action with the observed play.',
        table('Coached game',['Call','Action','Result'],[[i+1,selected.label,c.outcome]]))])];
  }

  function workloads(room,league) {
    const levels=['Rest','Reduced','Normal','Push'];
    const out=[];
    room.players.forEach(({id,name,metric:m},i)=>{
      const rows=room.games.map(g=>g.records[i].observation);
      if (!rows.every(o=>finite(o.y) && finite(o.predicted))) return;
      const label=m.yLabel, format=m.yUnit==='%'?'percent1':'decimal'+m.precision;
      const workloads=rows.map(o=>levels[o.level]+' · '+o.x+' '+m.xUnit).join('   /   ');
      out.push(item('training-'+i,'workload',name+' · workload',workloads,'Training Room · '+name,
        'Planned roles and observed workloads · '+workloads+'.',
        {type:'column',title:label,format,categories:rows.map(o=>o.label),series:[
          {name:'Estimated',values:rows.map(o=>o.predicted)},{name:'Actual',values:rows.map(o=>o.y)}],
          help:m.definition+' '+(m.lower?'Lower':'Higher')+' is generally favorable.'},
        m.definition+' Estimates use the original fitted line at the observed workload.'+
          (rows.some(o=>o.extrapolated)?' Includes extrapolation.':''),
        [cue('Workload and performance','Training Room · Two-game report','training-room',
          'Find '+name+' on the fitted line. Read both recorded workloads and compare the estimates with the observed results.',
          table(label,['Game','Plan',m.xLabel,'Observed sample'],rows.map(o=>[o.label,levels[o.level],o.x,o.detail])))],
        [photo(league.roster.find(p=>p.id===id),'Training Room')]));
    });
    return out;
  }

  function carry(bank,third,key,ids) {
    // Only bring over selected graph candidates and their referenced tables.
    // Earlier interpretations, fan mail and recommendations remain in Meeting 3.
    const group=third.groups.find(g=>g.key===key);
    return ids.map(id=>group.options.find(o=>o.id===id)).filter(Boolean).map(o=>{
      const {title,subtitle,chart,caption,prep,portraits}=o.panel;
      prep.forEach(c=>c.tables.forEach(t=>{if (typeof t==='string') bank.sources[t]=third.sources[t];}));
      return item(key+'-'+o.id,key,group.label+' · '+o.label,o.detail,title,subtitle,chart,caption,prep,portraits);
    });
  }

  function renewal(bank,market) {
    const {slots,picks,snapshot:s}=market;
    const chosen=slots.map((slot,i)=>slot.players.find(p=>p.id===picks[i]));
    const old=slots.map(slot=>slot.players[0]);
    const positions=slots.map(slot=>slot.position);
    bank.moves=slots.map((slot,i)=>{
      const next=s.roster.find(p=>p.id===picks[i]);
      return {position:slot.position,prior:photo(old[i],'Last season'),next:photo(next,chosen[i].own?'Re-signed':'Free agent'),
        previousSalary:fmt(old[i].previousSalary),salary:fmt(next.salary)};
    });
    bank.contracts=table('Contracts · annual salaries',['Position','Last season','Previous','Next season','Contract','Salary'],
      bank.moves.map(m=>[m.position,m.prior.name,m.previousSalary,m.next.name,m.next.role,m.salary]));
    bank.totals=[{label:'Under contract',value:fmt(market.underContract)},{label:'New commitments',value:fmt(s.committed)},
      {label:'Signing funds left',value:fmt(s.remaining)},{label:'Annual payroll',value:fmt(s.payroll)}];
    const overview=cue('Next season’s payroll','Offseason · Roster review','offseason',
      'Match each of the three contracts with the annual salary. Check remaining signing funds separately from payroll.',
      bank.contracts,table('Annual payroll',['Prior payroll','Under contract','Signing budget','Committed','Remaining','New payroll'],
        [[market.previousPayroll,market.underContract,market.budget,s.committed,s.remaining,s.payroll].map(fmt)]));
    bank.sources.payroll=overview.tables[1];
    bank.sources.contracts=bank.contracts;
    overview.tables=['contracts','payroll'];
    const out=[item('payroll','payroll','Three annual salaries',fmt(s.committed)+' of '+fmt(market.budget)+' committed',
      'Contracts by position','Last season’s salaries and the three confirmed commitments for next season.',
      {type:'column',title:'Annual salary · USD',format:'money',categories:positions,statKey:'salary',
        series:[{name:'Previous',values:old.map(p=>p.previousSalary)},{name:'Next',values:chosen.map(p=>p.salary)}]},
      'Annual payroll · '+fmt(market.previousPayroll)+' last season and '+fmt(s.payroll)+' next season. The signing fund covers only these three positions.',[overview])];
    for (const [i,slot] of slots.entries()) {
      const next=chosen[i], prior=next.own?slot.players[1]:old[i], pair=[prior,next];
      const roles=[next.own?'Other offer':'Departing',next.own?'Re-signed':'New signing'];
      const measures=slot.metrics.filter(m=>pair.every(p=>finite(p.measures[m.id]?.value)));
      const featured=measures.filter(m=>m.rate);
      if (featured.length<2) featured.push(...measures.filter(m=>!m.rate));
      for (const m of featured.slice(0,2)) {
        if (m.rate) bank.rates.push(m.rate);
        const facts=pair.map(p=>p.measures[m.id]), samples=facts.map(v=>v.games).join(' and ');
        const title=m.rate?.label.split(' · ').pop() || m.description || m.label;
        const chart=graph(title,m.format||'integer',roles,facts.map(v=>v.value),{statKey:m.rate?'rate:'+m.rate.id:m.id});
        const name=slot.label+' · '+next.name;
        const decision=next.own?'We re-signed '+next.name+'. Other offer · '+prior.name+'.':
          next.name+' joined from '+next.team.name+'. '+prior.name+' departs.';
        out.push(item('offer-'+i+'-'+m.id,'offer-'+i,name,title+' · '+fmt(next.salary),
          name,decision,chart,'Last regular season · '+samples+' games, respectively. '+(m.rate?.formula||'Totals reflect playing time')+
            '. Next season’s results may differ.',
          [cue(slot.label+' comparison','Offseason · Roster review','offseason',
            'Check the two players, asking salaries and sample sizes. The graph uses recorded regular-season performances.',
            table(title,['Role','Player','Team','Request','Games','Calculation'],pair.map((p,j)=>[roles[j],p.name,p.team.name,
              fmt(p.salary),facts[j].games,facts[j].formula||facts[j].display]))),overview],
          next.own?[bank.moves[i].next]:[photo(prior,'Departing'),bank.moves[i].next]));
      }
    }
    return out;
  }

  function build(state,league) {
    const market=state.offseason, p=state.playoffs;
    if (!market?.confirmed || !market.snapshot || p?.stage!==4 || !bracket().valid(p)) return null;
    const club=p.field.teams.student, third=state.boardReports.meeting3.bank;
    const {name,nickname,homeCity,logoId,primaryColor,secondaryColor}=league.roster[0].team;
    const bank={version:2,variant:'final-v1',week:15,sportKey:state.sportKey,sportLabel:league.sportLabel,
      team:{name,nickname,homeCity,logoId,primaryColor,secondaryColor},groups:[],sources:{},rates:[],measures:third.measures,
      metrics:[{label:/soccer$/.test(state.sportKey)?'Record (W–L–D)':'Season record',value:club.rec},
        {label:'North standings',value:'No. '+club.seed},{label:'Postseason',value:finish(p)},{label:'Annual payroll',value:fmt(market.snapshot.payroll)}]};
    // Vary what appears first without using success, salary or rank to order
    // the evidence. Preserve chronology and team order within each exhibit.
    function order(key) {
      let h=2166136261;
      for (const c of state.seed+'|meeting4|'+key) h=Math.imul(h^c.charCodeAt(0),16777619);
      h^=h>>>16; h=Math.imul(h,0x7feb352d);h^=h>>>15;
      return h>>>0;
    }
    function group(key,label,options) {
      const ranked=options.slice().sort((a,b)=>order(key+a.id)-order(key+b.id));
      const seen=new Set(),more=[];
      const first=ranked.filter(o=>{if (seen.has(o.angle)) { more.push(o); return false; } seen.add(o.angle); return true;});
      bank.groups.push({key,label,options:first.concat(more)});
    }
    group('results','Results',team(bank,p));
    group('decisions','Decisions',personnel(bank,state,league).concat(coaching(state),
      carry(bank,third,'tactics',['versus','response']),carry(bank,third,'attendance',['forecast'])));
    const practice=third.groups.find(g=>g.key==='practice').options.filter(o=>/^measure\d+$/.test(o.id)).slice(0,2);
    group('lessons','Lessons',forecasts(state).concat(workloads(state.fixtures.training,league),
      carry(bank,third,'practice',['minutes',...practice.map(o=>o.id)]),carry(bank,third,'finance',['projected','net'])));
    group('renewal','Next season',renewal(bank,market));
    bank.rates=bank.rates.filter((r,i,all)=>all.findIndex(t=>t.id===r.id)===i);
    return JSON.parse(JSON.stringify(bank));
  }
  return {build};
}());
if(typeof module!=='undefined'&&module.exports)module.exports=BoardFinal;
