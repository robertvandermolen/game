/* Week 15. A separate one-season payroll proposal. The regular-season
 * rosters, player identities, historical contracts and boxes are read only. */
var OffseasonCore = (function () {
  'use strict';
  const league = () => typeof LeagueCore !== 'undefined' ? LeagueCore : require('./League.gs');
  const season = () => typeof SeasonCore !== 'undefined' ? SeasonCore : require('./Season.gs');
  const rates = () => typeof Week2Core !== 'undefined' ? Week2Core : require('./Week2.gs');
  const playoffs = () => typeof PlayoffCore !== 'undefined' ? PlayoffCore : require('./Playoffs.gs');
  const sum = list => list.reduce((n,x)=>n+x,0);
  const payroll = players => sum(players.map(p=>p.salary));
  const meanPay = players => payroll(players)/players.length;
  const copy = value => JSON.parse(JSON.stringify(value));
  function fail(message) {
    const error = new Error(message);
    error.code = error.leagueCode = 'VALIDATION';
    throw error;
  }

  // These are selection and display orders. Eligibility, calculations and
  // the input terms of every rate come from the shared statistical catalog.
  const roles = {
    basketball: {
      PG:'assists:gp turnovers:gp efgPct astTo threePm:threePa points:gp steals:gp',
      SG:'points:gp threePm:threePa tsPct assists:gp turnovers:gp steals:gp',
      SF:'points:gp rebounds:gp fgm:fga efgPct assists:gp steals:gp turnovers:gp',
      PF:'rebounds:gp points:gp blocks:gp offensiveRebounds:gp fgm:fga turnovers:gp',
      C:'rebounds:gp blocks:gp points:gp fgm:fga offensiveRebounds:gp ftm:fta'
    },
    soccer: {
      GK:'saves:shotsFaced goalsAllowed90 saves:gp shotsFaced cleanSheets goalsAllowed',
      DEF:'tacklesWon90 interceptions90 passPct clearances90 tacklesWonPct keyPasses90',
      MID:'keyPasses90 assists90 passPct tacklesWon90 interceptions90 goals90',
      FWD:'goals90 shotsOnTarget:shots assists90 goals:shots keyPasses90 passPct shots'
    },
    volleyball: {
      S:'assists:sets digs:sets aces:sets serviceErrors:sets assists digs',
      OH:'kills:sets hitting:attacks digs:sets blocks:sets receptionErrorPct aces:sets',
      OPP:'kills:sets hitting:attacks blocks:sets attackErrors:sets digs:sets aces:sets',
      MB:'blocks:sets kills:sets hitting:attacks attackErrors:sets digs:sets aces:sets',
      L:'digs:sets receptions:sets receptionErrorPct digs receptions receptionErrors'
    },
    football: {
      QB:'passYards:passAttempts passTd interceptionsThrown passCompletions:passAttempts passAttempts passYards',
      RB:'rushYards:rushAttempts rushTd rushYards rushAttempts catchPct receivingYards',
      WR:'yardsTarget catchPct receivingTd receptions receivingYards targets',
      TE:'receivingYards:receptions catchPct receivingTd receptions targets yardsTarget',
      OL:'sacksAllowedPct passBlockSnaps sacksAllowed snaps sacksAllowed:gp',
      DL:'sacks100 tackles100 snaps sacks tackles',
      LB:'tackles100 interceptions sacks100 snaps tackles sacks',
      DB:'tackles100 interceptions snaps tackles interceptions:gp',
      K:'fgMade:fgAttempts xpPct fgMade fgAttempts extraPoints',
      P:'puntYards:punts inside20Pct punts inside20 puntYards'
    },
    diamond: {
      P:'era whip pitchingKRate strikeouts:innings pitchingBBRate strikeouts earnedRuns',
      C:'ops caughtStealingPct onBase fieldingPct battingAverage slugging runnersCaught',
      IF:'onBase slugging fieldingPct ops battingAverage walkRate strikeoutRate',
      OF:'ops steals battingAverage stealPct fieldingPct onBase slugging'
    }
  };
  const labels = {
    'assists:gp':'AST/G','turnovers:gp':'TO/G',efgPct:'eFG%',astTo:'AST/TO','threePm:threePa':'3P%',
    'points:gp':'PTS/G','steals:gp':'STL/G',tsPct:'TS%','rebounds:gp':'REB/G','fgm:fga':'FG%',
    'blocks:gp':'BLK/G','offensiveRebounds:gp':'OREB/G','ftm:fta':'FT%',
    'saves:shotsFaced':'SV%',goalsAllowed90:'GA/90','saves:gp':'SV/G',shotsFaced:'SOT faced',
    cleanSheets:'CS',goalsAllowed:'GA',tacklesWon90:'TW/90',interceptions90:'INT/90',passPct:'Pass%',
    clearances90:'CLR/90',tacklesWonPct:'TW%',keyPasses90:'KP/90',assists90:'A/90',goals90:'G/90',
    'shotsOnTarget:shots':'SOT%','goals:shots':'G/SH%',shots:'SH',
    'assists:sets':'AST/S','digs:sets':'DIG/S','aces:sets':'ACE/S','serviceErrors:sets':'SE/S',
    assists:'AST',digs:'DIG','kills:sets':'K/S','hitting:attacks':'HIT%','blocks:sets':'BLK/S',
    receptionErrorPct:'RE%','attackErrors:sets':'ERR/S','receptions:sets':'REC/S',receptions:'REC',receptionErrors:'RE',
    'passYards:passAttempts':'Y/A',passTd:'TD',interceptionsThrown:'INT','passCompletions:passAttempts':'CMP%',
    passAttempts:'ATT',passYards:'Pass yd','rushYards:rushAttempts':'Y/C',rushTd:'TD',rushYards:'Rush yd',
    rushAttempts:'Carries',catchPct:'Catch%',receivingYards:'Rec yd',yardsTarget:'Y/T',receivingTd:'TD',
    targets:'TGT','receivingYards:receptions':'Y/REC',sacksAllowedPct:'SA%',passBlockSnaps:'PB snaps',
    sacksAllowed:'SA',snaps:'Snaps','sacksAllowed:gp':'SA/G',sacks100:'SK/100',tackles100:'TK/100',
    sacks:'Sacks',tackles:'TKL',interceptions:'INT','interceptions:gp':'INT/G',
    'fgMade:fgAttempts':'FG%',xpPct:'PAT%',fgMade:'FGM',fgAttempts:'FGA',extraPoints:'PAT',
    'puntYards:punts':'Y/P',inside20Pct:'In 20%',punts:'Punts',inside20:'In 20',puntYards:'Punt yd',
    era:'ERA',whip:'WHIP',pitchingKRate:'K%','strikeouts:innings':'K/IP',pitchingBBRate:'BB%',
    strikeouts:'SO',earnedRuns:'ER',ops:'OPS',caughtStealingPct:'CS%',onBase:'OBP',fieldingPct:'FLD%',
    battingAverage:'AVG',slugging:'SLG',runnersCaught:'CS',walkRate:'BB%',strikeoutRate:'K%',steals:'SB',stealPct:'SB%'
  };

  function metricsFor(sport,position,catalog,totals) {
    const family = sport.replace(/^(mens|womens)-/,'');
    return (roles[family] || roles.diamond)[position].split(' ').map(id=>{
      const rate = catalog.find(r=>r.id===id && r.positions.includes(position));
      const stat = rate || totals.find(t=>t.key===id && t.positions.includes(position));
      if (!stat || !labels[id]) fail('Missing a position-specific offseason statistic.');
      const description = stat.label.replace(/^[^·]+ · /,'');
      const metric = {id,label:labels[id],description,format:stat.format||'integer',lowerIsBetter:stat.lowerIsBetter};
      if (rate) metric.rate = rate;
      return metric;
    });
  }

  // Exclude entire games with incomplete inputs for this particular rate.
  // Older game engines did not observe some advanced statistics. For OPS
  // both fractions must cover exactly the same set of appearances.
  function measure(logs,position,metric) {
    const {rate,id} = metric;
    const keys = rate ? [...new Set([rate.numeratorTerms,rate.denominatorTerms,
      rate.secondNumeratorTerms||[],rate.secondDenominatorTerms||[]].flat().map(t=>t.key))] : [id];
    // A softball pitcher can appear only at the plate. Keep that game
    // in appearances, but do not call it an observed pitching outing.
    const rows = logs.filter(s=>keys.every(k=>Number.isFinite(s[k])) &&
      (position!=='P' || !Number.isFinite(s.outs) ||
        (s.battersFaced || s.outs || s.hitsAllowed || s.walksAllowed || s.earnedRuns || 0)>0) &&
      (id!=='runnersCaught' || s.runnersCaught+s.stealsAllowed>0) &&
      (id!=='cleanSheets' || s.minutes>=90));
    const games = rows.length;
    const stats = {};
    if (games) for (const key of keys) stats[key]=sum(rows.map(s=>s[key]));
    if (rate) {
      const {value,display,formula,numerator,denominator,components} = rates().calculate({position,stats},rate);
      const result = {value,display,formula,numerator,denominator,games};
      if (components) result.components = components;
      return result;
    }
    const value = games ? stats[id] : null;
    const display = games ? String(value) : 'Unavailable';
    return {value,display,numerator:value,denominator:games,games,
      formula:games ? display+' in '+games+(games===1?' appearance':' appearances') : display};
  }

  function totalsFor(logs) {
    const stats = {gp:logs.length};
    for (const key of Object.keys(logs[0]||{})) {
      if (key!=='gp' && logs.every(row=>Number.isFinite(row[key]))) stats[key]=sum(logs.map(row=>row[key]));
    }
    return stats;
  }
  function member({id,name,position,positionLabel,number,portraitId,salary}) {
    return {id,name,position,positionLabel,number,portraitId,salary};
  }
  function candidate(info,metrics,portraitId) {
    const {player,logs,teamId} = info;
    const {team,age,experience,salary,contractYears} = player;
    const measures = {};
    for (const metric of metrics) measures[metric.id]=measure(logs,player.position,metric);
    return {...member(player),portraitId,team:{...team,id:teamId},own:teamId==='student',
      previousSalary:salary,contractYears,age,experience,stats:totalsFor(logs),measures};
  }

  // Find real rotation players. Prefer a one-year term, then recorded
  // starts and use, with a stable draw among comparable contracts.
  function order(a,b) {
    return Number(b.regular)-Number(a.regular) ||
      Number(b.player.contractYears===1)-Number(a.player.contractYears===1) ||
      Number(b.started)-Number(a.started) || a.tie-b.tie;
  }
  function vacancies(world,view,draw) {
    const appearances = {}, starts = {};
    for (const game of view.games) for (const box of game.boxScores) for (const row of box.players) {
      if (!row.participated) continue;
      if (!appearances[row.playerId]) appearances[row.playerId]=[];
      appearances[row.playerId].push(row.stats);
      if (row.starter) starts[row.playerId]=(starts[row.playerId]||0)+1;
    }
    const roles = {};
    for (const team of [{id:'student',roster:world.roster},...world.opponents]) for (const player of team.roster) {
      const logs=appearances[player.id] || [];
      if (!logs.length) continue;
      if (!roles[player.position]) roles[player.position]={own:[],others:[]};
      const slot=roles[player.position];
      slot[team.id==='student'?'own':'others'].push({player,teamId:team.id,logs,
        regular:logs.length>=view.completedGames/2,started:starts[player.id]>=view.completedGames/3,tie:draw()});
    }
    const choices=Object.values(roles).filter(s=>s.own.length && s.others.length).map(s=>{
      s.others.sort(order);
      return {incumbent:s.own.sort(order)[0],rotation:s.own,others:s.others};
    });
    // Give the position with the fewest naturally available alternatives
    // the single vacancy. No player's earlier term is ever edited.
    const slots=choices.sort((a,b)=>order(a.incumbent,b.incumbent)).slice(0,3);
    if (!slots.some(s=>s.incumbent.started)) {
      const alternative=choices.find(s=>s.incumbent.started);
      if (alternative) slots[2]=alternative;
      else {
        const role=slots.find(s=>s.rotation.some(p=>p.started));
        if (role) role.incumbent=role.rotation.find(p=>p.started);
      }
    }
    const supply=s=>s.others.filter(a=>a.regular && a.player.contractYears===1).length;
    slots.sort((a,b)=>Math.min(supply(b),2)-Math.min(supply(a),2) || b.others.length-a.others.length);
    if (slots.length!==3 || slots[1].others.length<2) fail('The completed season needs three comparable positions.');
    return slots;
  }

  // Keep a premium from buying strictly less across all three visible
  // measures and availability. Mixed comparisons retain the original draw.
  // This partial order neither ranks the players nor changes any statistic.
  function balanceOffers(players,metrics) {
    const card=metrics.slice(0,3);
    for (let pass=0;pass<players.length;pass++) for (const a of players) for (const b of players) {
      if (a.salary>=b.salary || a.stats.gp<b.stats.gp) continue;
      const differences=card.map(m=>{
        const left=a.measures[m.id].value,right=b.measures[m.id].value;
        return left===null || right===null ? NaN : (left-right)*(m.lowerIsBetter?-1:1);
      });
      if (differences.every(n=>n>=0) && differences.some(n=>n>0)) {
        [a.salary,b.salary]=[b.salary,a.salary];
      }
    }
  }
  // Salary bands overlap across positions. Last year's pay influences
  // negotiations within a band. Cover each offer with its two cheapest partners.
  function price(slots,world,draw) {
    const incumbents=slots.map(s=>s.players[0].previousSalary);
    const scale=.55*meanPay(world.roster)+.25*meanPay(world.opponents.flatMap(t=>t.roster))+.2*sum(incumbents)/3;
    const minima=[],gaps=[];
    for (const {players,metrics} of slots) {
      const bands=players.length===3 ? [[.55,.71],[.86,1.10],[1.27,1.49]] : [[.64,.79],[1.19,1.39]];
      const asks=players.map(p=>{
        const [low,high]=bands.splice(Math.floor(draw()*bands.length),1)[0];
        const fraction=.75*draw()+.25*Math.min(1,p.previousSalary/(1.5*scale));
        p.salary=1000*Math.round(scale*(low+(high-low)*fraction)/1000);
        return p.salary;
      });
      balanceOffers(players,metrics);
      minima.push(Math.min(...asks));
      gaps.push(Math.max(...asks)-Math.min(...asks));
    }
    return 5000*Math.ceil(Math.max(scale*(2.82+draw()*.28),sum(minima)+Math.max(...gaps))/5000);
  }

  function market(world,state) {
    const {sportKey}=world;
    const draw=season().rng(state.seed+'|offseason-v1|'+sportKey);
    const base=league().fixtureRules().poll(state);
    const view=season().extendedHistory({...world,season:state.season},playoffs().poll(base,state.playoffs).segments);
    const catalog=rates().catalog(sportKey), totals=season().statistics(sportKey);
    const used=new Set(world.roster.map(p=>p.portraitId));
    const assigned=new Set(Object.values(state.portraitAssignments));
    // Opponents have jersey-only identities in the season archive. Prefer
    // unused assets, then faces of the closed, unsigned recruiting class.
    function face(player) {
      const pool=league().portraitPool(sportKey,player.position).filter(id=>!used.has(id));
      const free=pool.filter(id=>!assigned.has(id));
      const options=free.length ? free : pool;
      if (!options.length) fail('No appropriate offseason portrait is available.');
      const portrait=options[Math.floor(draw()*options.length)];
      used.add(portrait);
      return portrait;
    }
    const slots=vacancies(world,view,draw).map(({incumbent,others},index)=>{
      const {position,positionLabel:label,portraitId}=incumbent.player;
      const metrics=metricsFor(sportKey,position,catalog,totals);
      const players=[candidate(incumbent,metrics,portraitId)];
      const rivals=others.slice(0,index===2?1:2);
      for (const other of rivals) players.push(candidate(other,metrics,face(other.player)));
      // Give the card a common sample whenever a specialist has never had
      // a particular opportunity. Keep the other measures for inspection.
      const shared=m=>players.every(p=>Number.isFinite(p.measures[m.id].value));
      metrics.sort((a,b)=>Number(shared(b))-Number(shared(a)));
      // Variability uses separate game observations. A game without a
      // valid denominator contributes neither a zero nor an observation.
      [incumbent,...rivals].forEach(({logs},i)=>{
        const observations=logs.map(row=>measure([row],position,metrics[0]).value);
        const {sampleSD,n}=season().summary(observations);
        players[i].spread={sampleSD,n};
      });
      return {position,label,players,metrics};
    });
    const roster=world.roster.filter(p=>!slots.some(s=>s.players[0].id===p.id)).map(member);
    return {version:1,budget:price(slots,world,draw),underContract:payroll(roster),previousPayroll:payroll(world.roster),
      games:view.completedGames,picks:[null,null,null],confirmed:false,slots,roster,snapshot:null};
  }

  function selection(market,picks,confirm) {
    if (!Array.isArray(picks) || picks.length!==3) fail('Choose one player at each position.');
    const selected=[], minimum=[];
    for (let i=0;i<3;i++) {
      const players=market.slots[i].players;
      if (!confirm && picks[i]===null) {
        minimum.push(Math.min(...players.map(p=>p.salary)));
      } else {
        const player=players.find(p=>p.id===picks[i]);
        if (!player) fail('Choose an available player at each required position.');
        selected.push(member(player));
      }
    }
    const committed=payroll(selected),remaining=market.budget-committed;
    if (remaining<sum(minimum)) fail('These offers leave too little to fill the remaining positions.');
    return confirm ? {roster:market.roster.concat(selected),committed,remaining,payroll:market.underContract+committed} : null;
  }
  function complete(saved) {
    return !!saved && saved.version===1 && saved.confirmed===true && !!saved.snapshot &&
      Array.isArray(saved.picks) && saved.picks.length===3 && saved.picks.every(Boolean);
  }
  function validate(world,state) {
    const saved=state.offseason;
    const invalid=()=>fail('The saved offseason contracts do not match the completed season.');
    if (!playoffs().complete(state.playoffs) || !saved || saved.version!==1 ||
        !Array.isArray(saved.slots) || saved.slots.length!==3 || !Array.isArray(saved.roster) ||
        typeof saved.confirmed!=='boolean' || !Number.isSafeInteger(saved.budget) || saved.budget<=0 ||
        new Set(saved.slots.map(s=>s.position)).size!==3 || saved.previousPayroll!==payroll(world.roster) ||
        saved.underContract!==payroll(saved.roster) || saved.roster.length!==world.roster.length-3 ||
        JSON.stringify(saved).length>100000) invalid();
    const faces=new Set(), ids=new Set();
    function check(p,own,position) {
      const source=own ? world.roster : world.opponents.find(t=>t.id===p.team.id)?.roster;
      const prior=source?.find(v=>v.id===p.id);
      if (!prior || prior.name!==p.name || prior.position!==p.position || p.position!==position ||
          ids.has(p.id) || faces.has(p.portraitId) || !Number.isSafeInteger(p.salary) || p.salary<=0 ||
          (own ? state.portraitAssignments[p.id]!==p.portraitId :
            !league().portraitPool(world.sportKey,p.position).includes(p.portraitId)) ||
          (p.previousSalary??p.salary)!==prior.salary) invalid();
      faces.add(p.portraitId);
      ids.add(p.id);
    }
    for (const p of saved.roster) check(p,true,p.position);
    saved.slots.forEach((slot,i)=>{
      if (slot.players.length!==(i===2?2:3) || slot.metrics.length<3) invalid();
      slot.players.forEach((player,j)=>{
        if (player.own!==(j===0)) invalid();
        check(player,j===0,slot.position);
      });
    });
    if (JSON.stringify(saved.snapshot)!==JSON.stringify(selection(saved,saved.picks,saved.confirmed))) invalid();
  }
  function project(world,state) {
    if (!playoffs().complete(state.playoffs)) fail('Finish the Bracket Challenge first.');
    return state.offseason ? copy(state.offseason) : market(world,state);
  }
  function apply(world,state,change) {
    if (!change || Object.keys(change).sort().join(',')!=='picks,step' || !['save','confirm'].includes(change.step))
      fail('Send only the three player choices.');
    if (state.offseason?.confirmed) fail('The offseason roster has already been confirmed.');
    const saved=project(world,state), confirmed=change.step==='confirm';
    const snapshot=selection(saved,change.picks,confirmed);
    return {...state,offseason:{...saved,confirmed,picks:change.picks.slice(),snapshot}};
  }
  return {project,apply,complete,validate};
}());
if (typeof module !== 'undefined' && module.exports) module.exports=OffseasonCore;
