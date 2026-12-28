/* Week 14. One season-ending batch followed by four neutral-site rounds.
 * No votes or bracket choices enter the game engine. Only finish() creates
 * a regional season, and only play() resolves a postseason game. */
var PlayoffSeason = (function () {
  'use strict';
  const season = () => typeof SeasonCore !== 'undefined' ? SeasonCore : require('./Season.gs');
  const fixtures = () => typeof FixtureCore !== 'undefined' ? FixtureCore : require('./Fixtures.gs');
  const polls = () => typeof PollCore !== 'undefined' ? PollCore : require('./Poll.gs');
  const practice = () => typeof PracticeCore !== 'undefined' ? PracticeCore : require('./Practice.gs');
  const live = () => typeof ContinuousCoach !== 'undefined' ? ContinuousCoach : require('./Continuous.gs');
  const coach = () => typeof CoachCore !== 'undefined' ? CoachCore : require('./Coach.gs');
  const day = () => typeof GameDayCore !== 'undefined' ? GameDayCore : require('./GameDay.gs');
  const ranking = () => typeof RankingCore !== 'undefined' ? RankingCore : require('../../site/assets/rankings.js');
  const league = () => typeof LeagueCore !== 'undefined' ? LeagueCore : require('./League.gs');
  const week2 = () => typeof Week2Core !== 'undefined' ? Week2Core : require('./Week2.gs');
  const family = sport => sport.replace(/^(mens|womens)-/,'');
  const own = g => [g.homeId,g.awayId].includes('student');
  const last = a => a[a.length-1];
  const same = (a,b) => day().same(a,b);
  const clamp = n => Math.max(-1,Math.min(1,n));
  function fail() {
    const e = new Error('The playoff field does not match the saved season.');
    e.code = e.leagueCode = 'VALIDATION';
    throw e;
  }
  function poll(base, extension) {
    if (!extension) return base;
    const {segments,editions} = extension;
    if (!Array.isArray(segments) || !Array.isArray(editions) || !editions.length) fail();
    return {...base,checkpoint:last(editions).checkpoint,segments:base.segments.concat(segments),
      editions:base.editions.concat(editions)};
  }
  function table(sportKey,sources,games) {
    const teams = {};
    const rows = polls().standings(sources,games,sportKey);
    for (const row of rows) {
      const {teamId:id,rank:seed,wins,losses,draws} = row;
      const {name,nickname,homeCity,logoId,primaryColor,secondaryColor} = sources.find(t => t.id === id);
      const rec = [wins,losses].concat(family(sportKey)==='soccer' ? [draws] : []).join('–');
      teams[id] = {id,name,nickname,homeCity,logoId,primaryColor,secondaryColor,seed,wins,losses,draws,rec};
    }
    return {teams,standings:rows.map(r=>r.teamId)};
  }
  function shortNames(teams) {
    const all = Object.values(teams);
    for (const t of all) {
      const others = all.filter(v=>v!==t);
      const unique = key => !others.some(v=>v[key].toLowerCase()===t[key].toLowerCase());
      t.short = unique('nickname') ? t.nickname : unique('homeCity') ? t.homeCity :
        t.id==='student' ? 'Your team' : t.nickname;
    }
  }
  function north(world) {
    return [{...world.roster[0].team,id:'student',roster:world.roster}].concat(world.opponents);
  }
  function preview(world,state) {
    if (!fixtures().complete13(state)) fail();
    const {sportKey}=world;
    const view = season().scoreHistory(world,fixtures().poll(state).segments);
    const rows = table(sportKey,north(world),view.games);
    shortNames(rows.teams);
    const pending = view.schedule.filter(g=>g.status==='scheduled');
    const starterIds = season().confirmedStarters(world);
    const plan = season().lineupPlan(starterIds,season().activePlan(world,view.completedGames).usageAdjustment);
    return {sportKey,...rows,remaining:pending.filter(own).length,fixtures:pending,
      starterIds,plan,tiebreak:polls().standingsRule(sportKey)};
  }

  // Reuse the same numerator terms and opportunity bases as Week 2. Each
  // row here represents a team-game, so gp is one and sets is the number
  // actually played, never the sum of individual appearances or player-sets.
  function measures(sportKey) {
    const f=family(sportKey), catalog=week2().catalog(sportKey), specs=[];
    function add(id,label,meaning,opts={}) {
      const rate = catalog.find(r=>r.id===id);
      const {keys,formula,dir=rate?.lowerIsBetter ? -1 : 1,decimals=rate?.format==='decimal3' ? 3 : 1} = opts;
      const suffix = rate?.format==='percent1' ? '%' : '';
      const help = meaning+' '+(formula || rate.formula.replace(/\bgp\b/g,'games'))+'.';
      const inputs = keys || Array.from(new Set([rate.numeratorTerms,rate.denominatorTerms,
        rate.secondNumeratorTerms || [],rate.secondDenominatorTerms || []].flat().map(t=>t.key)));
      specs.push({metric:{id,label,help,decimals,dir,suffix},keys:inputs,rate,read:opts.read});
    }
    function per(key,label,meaning,dir=1,den='gp') {
      const units=den==='sets' ? 'sets' : 'games';
      add(key,label,meaning,{keys:[key,den],formula:label.split(' per ')[0]+' / '+units,dir,
        read:s=>[s[key],s[den]]});
    }
    add('form','Wins in last five','Recent form counts victories only.',
      {keys:['won'],formula:'Wins in the last five games',decimals:0,read:s=>[s.won,1]});
    if (f!=='volleyball') {
      const unit = f==='soccer' ? 'Goals' : ['baseball','softball'].includes(f) ? 'Runs' : 'Points';
      per('scored',unit+' per game','Average scoring output.');
      per('allowed',unit+' allowed per game','Average scoring conceded.',-1);
    }
    if (f==='basketball') {
      add('rebounds:gp','Rebounds per game','Missed shots secured.');
      add('turnovers:gp','Turnovers per game','Possessions given away.');
      add('efgPct','Effective field goal %','Shooting accuracy adjusted for the extra point on threes.',
        {formula:'(Field goals made + 0.5 × threes made) / field goal attempts × 100'});
      add('tsPct','True shooting %','Scoring efficiency including free throws.',
        {formula:'Points / (2 × field goal attempts + 0.88 × free throw attempts) × 100'});
      add('threePm:threePa','Three-point %','Accuracy from beyond the arc.',
        {formula:'Three-pointers made / three-point attempts × 100'});
      add('ftm:fta','Free throw %','Accuracy at the foul line.',
        {formula:'Free throws made / attempts × 100'});
      add('assists:gp','Assists per game','Passes leading directly to baskets.');
      add('offensiveRebounds:gp','Offensive rebounds per game','Second chances created on the offensive glass.');
      add('steals:gp','Steals per game','Possessions recovered by taking the ball away.');
      add('blocks:gp','Blocks per game','Opponent shots turned away.');
    } else if (f==='soccer') {
      add('shotsOnTarget:gp','Shots on target per game','Attempts requiring a save or resulting in a goal.');
      add('goals:shots','Shot conversion %','Share of shots turned into goals.');
      add('saves:shotsFaced','Save %','Share of on-target shots stopped by the goalkeeper.');
      add('passPct','Pass accuracy','Share of passes completed.');
      add('tacklesWonPct','Tackles won %','Share of tackles won by the team.');
      add('shots:gp','Shots per game','Attempts to score.');
      per('interceptions','Interceptions per game','Opposing passes cut out.');
      per('keyPasses','Key passes per game','Final passes that set up shots without goals.');
      per('clearances','Clearances per game','Balls cleared from danger.');
      add('shutout','Clean sheets','Matches without conceding a goal.',
        {keys:['shutout'],formula:'Count of games allowing zero goals',decimals:0,read:s=>[s.shutout,1]});
    } else if (f==='volleyball') {
      add('kills:sets','Kills per set','Attacks that won points.');
      add('serviceErrors:sets','Service errors per set','Points given away on serve.');
      add('blocks:sets','Blocks per set','Points won at the net by blocking.');
      add('aces:sets','Aces per set','Serves winning a point directly.');
      add('hitting:attacks','Hitting percentage','Net attacking production per attempt.');
      add('digs:sets','Digs per set','Attacks defended successfully.');
      add('receptionErrorPct','Serve-receive error %','Share of serves received ending in an error.');
      add('attackErrors:sets','Attack errors per set','Attacks losing a point.');
      add('kills:attacks','Kill %','Share of attacks winning a point.');
      add('assists:sets','Assists per set','Sets leading to kills.');
      per('receptionErrors','Reception errors per set','Points lost receiving serves.',-1,'sets');
      add('setPct','Set win %','Share of all sets won.',
        {keys:['scored','sets'],formula:'Sets won / sets played × 100',read:s=>[s.scored,s.sets,100]});
      last(specs).metric.suffix='%';
    } else if (f==='football') {
      add('yardsPlay','Yards per pass or carry','Offensive gain per attempt, excluding sacks.',
        {keys:['passYards','rushYards','passAttempts','rushAttempts'],
          formula:'(Passing + rushing yards) / (pass attempts + carries)',
          read:s=>[s.passYards+s.rushYards,s.passAttempts+s.rushAttempts]});
      add('sacks:gp','Sacks per game','Opposing passers stopped behind the line.');
      add('passCompletions:passAttempts','Completion %','Share of pass attempts completed.');
      add('passYards:passAttempts','Yards per pass attempt','Average passing gain, including incompletions.');
      add('rushYards:rushAttempts','Yards per carry','Average rushing gain.');
      add('interceptionsThrown:gp','Interceptions thrown per game','Possessions lost on intercepted passes.');
      add('sacksAllowed:gp','Sacks allowed per game','Pass protection breakdowns.');
      add('passYards:gp','Passing yards per game','Production through the air.');
      add('rushYards:gp','Rushing yards per game','Production on the ground.');
      add('fgMade:fgAttempts','Field goal %','Share of field goal attempts made.',
        {formula:'Field goals made / attempts × 100'});
      add('passTd:passAttempts','Touchdowns per pass attempt','Share of pass attempts that produced a touchdown.',{decimals:3});
    } else {
      const innings = f==='softball' ? 7 : 9;
      add('onBase','OBP','On-base percentage measures how often a batter reaches safely.',
        {formula:'(Hits + walks + hit by pitch) / (at-bats + walks + hit by pitch + sacrifice flies)'});
      add('slugging','SLG','Slugging percentage measures the bases earned from hits.',
        {formula:'Total bases / at-bats'});
      add('era','ERA','Earned run average per '+innings+' innings.',
        {formula:'Earned runs × '+(3*innings)+' / pitching outs',decimals:2});
      add('battingAverage','AVG','Batting average measures how often a batter gets a hit.',{formula:'Hits / at-bats'});
      add('ops','OPS','On-base plus slugging combines reaching base and power.',
        {formula:'(Hits + walks + hit by pitch) / (at-bats + walks + hit by pitch + sacrifice flies) + total bases / at-bats'});
      add('whip','WHIP','Walks plus hits allowed per inning pitched.',{decimals:2});
      add('pitchingKRate','Pitcher strikeout %','Share of batters faced who struck out.');
      add('pitchingBBRate','Pitcher walk %','Share of batters faced awarded a walk.');
      add('fieldingPct','Fielding percentage','Share of fielding chances handled without an error.');
      per('steals','Stolen bases per game','Successful advances on steal attempts.');
      per('errors','Errors per game','Fielding miscues charged to the defense.',-1);
      add('stealPct','Steal success %','Share of attempted steals that succeeded.');
    }
    return specs;
  }

  function observations(id,games) {
    const meetings={}, rows=[];
    let recent='';
    for (const g of games) {
      if (g.homeId!==id && g.awayId!==id) continue;
      const home=g.homeId===id, other=home ? g.awayId : g.homeId;
      const scored=home ? g.homeScore : g.awayScore, allowed=home ? g.awayScore : g.homeScore;
      const letter=scored===allowed ? 'D' : scored>allowed ? 'W' : 'L';
      recent+=letter;
      meetings[other]=(meetings[other] ? meetings[other]+' · ' : '')+letter+' '+scored+'–'+allowed;
      rows.push({...g.boxScores.find(b=>b.teamId===id).totals,gp:1,scored,allowed,
        sets:scored+allowed,won:Number(letter==='W'),shutout:Number(allowed===0)});
    }
    return {meetings,rows,recent:recent.slice(-5)};
  }
  function evidence(team,games,specs) {
    const {meetings,rows,recent}=observations(team.id,games);
    const stats=[],samples=[];
    for (const {metric,keys,rate,read} of specs) {
      const available=metric.id==='form' ? rows.slice(-5) : rows;
      // A legacy game may lack one opportunity column. Include only games
      // with every input present, including both bases of a composite rate.
      const usable=available.filter(row=>keys.every(k=>Number.isFinite(row[k])));
      const sums={};
      for (const key of keys) sums[key]=usable.reduce((n,row)=>n+row[key],0);
      let value=null, detail='';
      if (usable.length && rate) {
        const result=week2().calculate({position:rate.positions[0],stats:sums},rate);
        value=result.value;
        detail=result.formula.split(' = ')[0];
      } else if (usable.length) {
        const [n,d,m=1]=read(sums);
        value=d>0 ? n*m/d : null;
        detail=d===1 ? String(n) : n+' / '+d+(m===1 ? '' : ' × '+m);
      }
      stats.push(value===null ? null : Number(value.toFixed(metric.decimals)));
      samples.push(usable.length ? usable.length+(usable.length===1 ? ' game · ' : ' games · ')+detail : 'No complete observations');
    }
    return {...team,stats,samples,meetings,recent};
  }

  // Each external region plays six rotations of the same five-team calendar.
  // Names and palette are cosmetic. The twelve qualifiers share the existing
  // logo pool, reserving the North teams' own marks before branding visitors.
  const cities=['Elm Bay','Beacon Hill','Fairport','New Haven','Rockford',
    'Dalton','Red Oak','Bay Point','Kingsport','Crestwood',
    'Silver Mesa','Canyon View','Sunset Bay','Spring Creek','Pine Valley'];
  const mascots=['Foxes','Comets','Summit','Tempest','Wings','Breakers',
    'Royals','Pilots','Mustangs','Anchors','Guardians','Inferno'];
  const colors=['#F48354','#5EDBD9','#E9ADFF','#FFE382','#93C8FF','#FF829C',
    '#C6E975','#EEAA6C','#70DEC6','#82A6F5','#DD94B8','#FDD77D','#A4E1EE','#EEA483','#5FBFE5'];
  function regional(sportKey,seed,index,rosters) {
    const name=['east','south','west'][index];
    const teams=rosters.map((roster,i)=>{
      const id=name+'-'+(i+1), homeCity=cities[index*5+i];
      const starters=week2().fill(roster,week2().lineupConfig(sportKey),[]).map(p=>p.playerId);
      return {id,name:homeCity,homeCity,roster,starters};
    });
    const games=season().calendar(1).map(g=>{
      const home=teams[g.home],away=teams[g.away];
      const result=season().simulateGame({sportKey,home,away,seed:seed+'|game|'+g.id,
        gameIndex:Math.floor((g.round-1)*4/5),engineVersion:2,statsVersion:2,profileVersion:1,
        formShift:season().fixtureForm(1,seed,g)});
      return {id:g.id,round:g.round,homeId:home.id,awayId:away.id,
        homeScore:result.homeScore,awayScore:result.awayScore,
        boxScores:[{teamId:home.id,totals:season().regionalTotals(sportKey,result.home)},
          {teamId:away.id,totals:season().regionalTotals(sportKey,result.away)}]};
    });
    return {teams,games};
  }

  // Keep the exact roster input once, without identities, portraits, costs,
  // reports, or any unplayed result. A shared column list bounds the archive.
  function pack(sides,modern) {
    const columns={},teams={};
    for (const {roster} of sides) for (const {position,stats} of roster) {
      columns[position]=Array.from(new Set((columns[position] || []).concat(Object.keys(stats))));
    }
    for (const {id,roster,starters,usageAdjustment} of sides) {
      const players=roster.map(({id,position,stats})=>[id,position,columns[position].map(k=>stats[k]??null)]);
      teams[id]={players,starters,usageAdjustment:usageAdjustment || null};
    }
    return {columns,teams,modern};
  }
  function unpack(squads,id) {
    const {players,starters,usageAdjustment}=squads.teams[id];
    const roster=players.map(([playerId,position,values])=>{
      const stats={};
      values.forEach((v,i)=>{ if (v!==null) stats[squads.columns[position][i]]=v; });
      return {id:playerId,position,stats};
    });
    return {roster,starters,usageAdjustment};
  }

  function completeField(world,view,pending,starterIds) {
    const {sportKey,season:opening}=world, seed=opening.seed+'|regions-v1';
    const specs=measures(sportKey);
    const {teams,standings}=table(sportKey,north(world),view.games);
    const regions=[standings.slice(0,3)], sides=[];
    const adjustment=season().activePlan(world,view.completedGames).usageAdjustment;
    north(world).forEach((t,i)=>{
      teams[t.id]=evidence(teams[t.id],view.games,specs);
      if (regions[0].includes(t.id)) sides.push({id:t.id,roster:t.roster,
        starters:i===0 ? starterIds : opening.starters[i],
        usageAdjustment:i===0 && season().lineupPlan(starterIds,adjustment).applies ? adjustment : null});
    });
    const marks=mascots.filter(m=>!regions[0].some(id=>teams[id].logoId===m.toLowerCase()));
    const random=season().rng(seed+'|marks');
    for (let i=marks.length-1;i>0;i--) {
      const j=Math.floor(random()*(i+1));
      [marks[i],marks[j]]=[marks[j],marks[i]];
    }
    const rosters=[];
    for (let i=0;i<4;i++) rosters.push(...league().opponentRosters(seed+'|roster|'+i,sportKey));
    for (let index=0;index<3;index++) {
      const region=regional(sportKey,seed+'|league|'+index,index,rosters.slice(5*index,5*index+5));
      const result=table(sportKey,region.teams,region.games);
      const qualifiers=result.standings.slice(0,3);
      regions.push(qualifiers);
      const insignia=marks.splice(0,3);
      const others=mascots.filter(m=>!insignia.includes(m));
      region.teams.forEach((side,i)=>{
        const t=result.teams[side.id];
        const nickname=t.seed<=3 ? insignia[t.seed-1] : others[(2*index+t.seed)%others.length];
        t.nickname=nickname;
        t.name=t.homeCity+' '+nickname;
        t.logoId=nickname.toLowerCase();
        t.primaryColor=['#132953','#62223B','#103A43'][index];
        t.secondaryColor=colors[index*5+i];
        teams[t.id]=evidence(t,region.games,specs);
        if (qualifiers.includes(t.id)) sides.push(side);
      });
    }
    // The visible name only needs disambiguation within the bracket.
    shortNames(teams);
    shortNames(Object.fromEntries(regions.flat().map(id=>[id,teams[id]])));
    const field={sportKey,teams,standings,regions,remaining:0,metrics:specs.map(s=>s.metric),
      fixtures:view.schedule.filter(g=>g.round>pending),tiebreak:polls().standingsRule(sportKey)};
    return {field,squads:pack(sides,opening.games[0][5].statsVersion===2)};
  }

  function finish(world,state) {
    if (!fixtures().complete13(state)) fail();
    const base=fixtures().poll(state), pending=last(base.segments).throughRound;
    const starterIds=season().confirmedStarters(world), formula=state.gameDay.formula;
    const history=[], practiceMinutes=state.practice.plan.slice();
    const effects=practice().effects(world,state,practiceMinutes);
    let p=base;
    const schedule=season().scoreHistory(world,p.segments).schedule;
    for (let round=pending+1;round<=last(schedule).round;round++) {
      const before=season().scoreHistory(world,p.segments);
      const forecast=day().forecast(before,p,{round},formula);
      const fixture=season().nextStudentFixture(before.throughRound,p.segments);
      let recorded=null;
      if (fixture.round===round) {
        // The same automatic delegation and player-level practice effects
        // as Simulate Game. Never ask for a call or post a second score.
        const plan=season().activePlan(world,before.completedGames);
        const {input}=coach().matchup(world,starterIds,before,fixture,forecast,plan);
        input.minimumCalls=0;
        fixtures().applyForm(input,fixtures().formFor(input,effects));
        const game=fixtures().simulate(input,live().start(input));
        live().validate(input,game);
        recorded={id:fixture.id,result:live().result(input,game),plan};
      }
      p=polls().publishRound(world,p,recorded ? starterIds : undefined,recorded);
      history.push(coach().history(world,p,formula,{starterIds,forecast})[0]);
    }
    const view=season().extendedHistory(world,p.segments);
    return {...completeField(world,view,pending,starterIds),segments:p.segments.slice(base.segments.length),
      editions:p.editions.slice(base.editions.length),history,practiceMinutes};
  }

  // A bounded form adjustment feeds the same per-shot, per-rally, blocking
  // and batting models as the regular season. Compare only observed values.
  // Neither the seed number nor the student prediction is an input.
  function matchupForm(field,sides) {
    const [a,b]=sides, sport=family(field.sportKey);
    const fraction=t=>(t.wins+0.5*t.draws)/(t.wins+t.draws+t.losses);
    const diff=(key,scale)=>{
      const i=field.metrics.findIndex(m=>m.id===key);
      if (!sides.every(t=>Number.isFinite(t.stats[i]))) return 0;
      return clamp((a.stats[i]-b.stats[i])*field.metrics[i].dir/scale);
    };
    const form=diff('form',3), record=clamp((fraction(a)-fraction(b))*3);
    const margin=sport==='volleyball' ? diff('setPct',20) :
      clamp(((a.stats[1]-a.stats[2])-(b.stats[1]-b.stats[2]))/
        ({basketball:18,soccer:2,football:16,baseball:3,softball:3}[sport]));
    const inputs={
      basketball:[['efgPct',8],['turnovers:gp',5]],
      soccer:[['goals:shots',8],['saves:shotsFaced',14]],
      volleyball:[['hitting:attacks',0.08],['serviceErrors:sets',0.65]],
      football:[['yardsPlay',1.5],['sacks:gp',1.6]],
      baseball:[['ops',0.15],['whip',0.45]],
      softball:[['ops',0.15],['whip',0.45]]
    }[sport];
    const efficiency=(diff(...inputs[0])+diff(...inputs[1]))/2;
    return clamp(0.45*record+0.30*margin+0.15*efficiency+0.10*form);
  }

  // Two 15-minute periods precede kicks. Shootout goals are never added to
  // the match score. Kicks end on clinch, then sudden death in matched pairs.
  function overtime(sides,scores,edge,r) {
    for (let minute=0;minute<30;minute++) for (let j=0;j<2;j++) {
      const expected=(sides[j].stats[1]+sides[1-j].stats[2])/2;
      if (r()<expected/90) scores[j]++;
    }
    if (scores[0]!==scores[1]) return {winner:sides[Number(scores[1]>scores[0])].id,extra:' after extra time'};
    const goals=[0,0];
    for (let i=0;;i++) {
      if (r()<0.75+edge*0.035) goals[0]++;
      if (i<5 && (goals[0]>goals[1]+5-i || goals[1]>goals[0]+4-i)) break;
      if (r()<0.75-edge*0.035) goals[1]++;
      if (Math.abs(goals[0]-goals[1])>Math.max(0,4-i)) break;
    }
    const winner=Number(goals[1]>goals[0]);
    return {winner:sides[winner].id,extra:' on penalties ('+goals[winner]+'–'+goals[1-winner]+')'};
  }

  function play(field,pair,slot,seed,squads) {
    if (!Array.isArray(pair) || pair.length!==2 || pair[0]===pair[1] || !pair.every(id=>field.regions.flat().includes(id)) ||
        !Number.isInteger(slot) || slot<0 || slot>10 || !squads || typeof seed!=='string') fail();
    const sides=pair.map(id=>field.teams[id]), sportKey=field.sportKey;
    const key=seed+'|post-v1|'+slot+'|'+pair.join('|');
    const edge=matchupForm(field,sides);
    if (!Number.isFinite(edge)) fail();
    const random=season().rng(key+'|form');
    const strength={basketball:0.55,soccer:1.3,volleyball:0.6,football:1.2,baseball:1.3,softball:1.3}[family(sportKey)];
    const formShift=[1,-1].map(sign=>sign*strength*edge+(random()-0.5)*0.6);
    const result=season().simulateGame({sportKey,seed:key,engineVersion:2,profileVersion:1,formShift,
      statsVersion:squads.modern || !pair.some(id=>field.standings.includes(id)) ? 2 : 1,
      home:unpack(squads,pair[0]),away:unpack(squads,pair[1]),
      gameIndex:24+(slot<4 ? 0 : slot<8 ? 1 : slot<10 ? 2 : 3)});
    const scores=[result.homeScore,result.awayScore], details=result.details;
    if (scores[0]===scores[1]) {
      if (family(sportKey)!=='soccer') fail();
      return {scores,...overtime(sides,scores,edge,season().rng(key+'|extra'))};
    }
    const extra=details.overtimes ? (details.overtimes===1 ? ' in overtime' : ' in '+details.overtimes+' overtimes') :
      details.innings>details.regulationInnings ? ' in '+details.innings+' innings' : '';
    return {winner:pair[Number(scores[1]>scores[0])],scores,extra};
  }

  // Reconcile without regenerating any game, poll, club or projection.
  function validate(world,state,extension) {
    const {field,squads,segments,history,editions}=extension;
    if (!fixtures().complete13(state) || !field || !squads || field.sportKey!==world.sportKey ||
        !Array.isArray(extension.practiceMinutes) || extension.practiceMinutes.length!==4 ||
        !extension.practiceMinutes.every(n=>Number.isInteger(n) && n>=0 && n%5===0) ||
        extension.practiceMinutes.reduce((n,m)=>n+m,0)!==60 ||
        !Array.isArray(history) || !Array.isArray(segments) || history.length!==segments.length ||
        !Array.isArray(editions) || history.length!==editions.length || !history.length ||
        last(segments).throughRound!==30 || !Array.isArray(field.regions) || field.regions.length!==4 ||
        !Array.isArray(field.metrics) || field.metrics.length<6 || !field.teams || !squads.teams ||
        !field.metrics.every(m=>m && [1,-1].includes(m.dir))) fail();
    const base=fixtures().poll(state), p=poll(base,extension);
    polls().validate(p,world);
    const view=season().scoreHistory(world,p.segments);
    if (!same(field.fixtures,view.schedule.filter(g=>g.round>last(base.segments).throughRound)) ||
        !same(field.standings,last(editions).places) || !same(field.standings.slice(0,3),field.regions[0])) fail();
    history.forEach((h,i)=>{
      const s=segments[i];
      if (!h || h.round!==s.throughRound || h.upsetId!==null ||
          !same(h.formula,state.gameDay.formula) || !season().validStarters(world,h.starterIds) ||
          s.coachedGameId && !same(h.starterIds,s.starterIds)) fail();
      const expected=day().forecast(view,p,h,h.formula);
      if (!same(expected.before,h.before) || !same(expected.predictions,h.predictions) ||
          !same(day().snapshot(view,p,h.round),h.after) || !same(ranking().score(h.predictions,view.games),h.score)) fail();
    });
    const ids=field.regions.flat();
    if (new Set(ids).size!==12 || Object.keys(squads.teams).length!==12) fail();
    field.regions.forEach((region,j)=>{
      if (!Array.isArray(region) || region.length!==3) fail();
      region.forEach((id,i)=>{
        const t=field.teams[id],s=squads.teams[id];
        if (!t || t.id!==id || t.seed!==i+1 || !s || !s.players?.length || !s.starters?.length ||
            t.wins+t.draws+t.losses!==24 || t.stats.length!==field.metrics.length ||
            !t.stats.every(v=>v===null || Number.isFinite(v)) ||
            j && !id.startsWith(['','east-','south-','west-'][j])) fail();
      });
    });
    for (const row of last(editions).rankings) {
      const t=field.teams[row.teamId];
      if (!t || ['wins','losses','draws'].some(k=>t[k]!==row[k])) fail();
    }
    return extension;
  }
  return {preview,finish,poll,validate,play};
}());
if (typeof module!=='undefined' && module.exports) module.exports=PlayoffSeason;
