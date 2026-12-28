/* Week 13. The initial sample closes at the last ticketed game. Subsequent
 * comparable rates are scored against that exact fit, never a refitted one. */
var TrainingCore = (function () {
  'use strict';
  const model = () => typeof TrainingModel !== 'undefined' ? TrainingModel : require('../../.local/deployment/TrainingModel.gs');
  const math = () => typeof TrainingMath !== 'undefined' ? TrainingMath : require('../../site/assets/training-math.js');
  const season = () => typeof SeasonCore !== 'undefined' ? SeasonCore : require('./Season.gs');
  const fixtures = () => typeof FixtureCore !== 'undefined' ? FixtureCore : require('./Fixtures.gs');
  const copy = x => JSON.parse(JSON.stringify(x));
  const level = x => Number.isInteger(x) && x>=0 && x<=3;
  const triple = a => Array.isArray(a) && a.length===3;
  const choices = a => triple(a) && Array.from(a).every(level);
  const number = Number.isFinite;
  const close = (a,b) => a===b || number(a) && number(b) && Math.abs(a-b)<1e-9;
  function expect(ok,message) {
    if (ok) return;
    const error = new Error(message || 'Check the saved Training Room evidence and reload the game.');
    error.code = error.leagueCode = 'VALIDATION';
    throw error;
  }

  // A rate always comes from one appearance. No missing fields from an
  // earlier game format enter the arithmetic as zeros.
  const measures = {
    shot:['minutes','Minutes','min','Field goal %','fgm','fga',3,'Field goals made','shot attempts'],
    pass:['minutes','Minutes','min','Passing accuracy %','passCompletions','passAttempts',4,'Completed passes','pass attempts'],
    target:['minutes','Minutes','min','On target %','shotsOnTarget','shots',2,'Shots on target','shots'],
    hit:['attacks','Attack attempts','attacks','Hitting %','netKills','attacks',4,'Kills minus attack errors','attack attempts','',3,-1,1],
    throw:['snaps','Snaps','snaps','Completion %','passCompletions','passAttempts',6,'Completed passes','pass attempts'],
    carry:['snaps','Snaps','snaps','Yards per carry','rushYards','rushAttempts',4,'Rushing yards','carries','yd',2,-99,99],
    catch:['snaps','Snaps','snaps','Catch %','receptions','targets',3,'Receptions','targets'],
    pitch:['pitches','Pitches thrown','pitches','Hits allowed %','hitsAllowed','battersFaced',6,'Hits allowed','batters faced','%',1,0,100,true],
    bat:['plateAppearances','Plate appearances','PA','Slugging','bases','ab',2,'Total bases','at-bats','',3,0,4]
  };
  function key(sport,position) {
    switch (sport.replace(/^(mens|womens)-/,'')) {
      case 'basketball': return ['PG','SG','SF','PF','C'].includes(position) && 'shot';
      case 'soccer': return {DEF:'pass',MID:'pass',FWD:'target'}[position];
      case 'volleyball': return ['OH','OPP','MB'].includes(position) && 'hit';
      case 'football': return {QB:'throw',RB:'carry',WR:'catch'}[position];
      case 'baseball': case 'softball': return {P:'pitch',C:'bat',IF:'bat',OF:'bat'}[position];
    }
  }
  function metric(k) {
    const [,xLabel,xUnit,yLabel,,,minimum,num,den,yUnit='%',precision=1,min=0,max=100,lower=false] = measures[k];
    const definition = (k==='hit'?'(Kills − attack errors)':num)+' ÷ '+den+(yUnit==='%'?' × 100':'')+'. At least '+minimum+' '+den+'.';
    return {xLabel,xUnit,yLabel,yUnit,precision,min,max,minimum,lower,definition};
  }
  function measured(k,row) {
    if (!row || !row.participated) return {x:row ? 0 : null,y:null,detail:row ? 'No appearance.' : 'Appearance unavailable.'};
    const [load,,,,numerator,denominator,minimum,num,den,unit='%'] = measures[k], s = row.stats;
    const x = number(s[load]) ? s[load] : null;
    const fields = numerator==='bases' ? ['hits','doubles','triples','hr'] :
      numerator==='netKills' ? ['kills','attackErrors'] : [numerator];
    if (!fields.every(k=>number(s[k]))) return {x,y:null,detail:'Comparable inputs unavailable.'};
    const top = numerator==='bases' ? s.hits+s.doubles+2*s.triples+3*s.hr :
      numerator==='netKills' ? s.kills-s.attackErrors : s[numerator];
    const d = s[denominator];
    if (x===null || !number(d)) return {x,y:null,detail:'Comparable inputs unavailable.'};
    if (d<minimum) return {x,y:null,detail:'Too few opportunities ('+d+' of '+minimum+' required '+den+').'};
    const y = (unit==='%'?100:1)*top/d;
    const {min,max} = metric(k);
    if (x<=0 || y<min || y>max) return {x,y:null,detail:'Comparable inputs unavailable.'};
    return {x,y,detail:top+' '+num.toLowerCase()+' / '+d+' '+den};
  }
  function student(game) {
    return game.boxScores.find(b=>b.teamId==='student');
  }
  function generate(world,state,view,ids) {
    if (!view) view = season().extendedHistory(world,fixtures().poll(state).segments);
    const games = view.games.filter(g=>g.homeId==='student' || g.awayId==='student');
    const boxes = games.map(g=>student(g).players);
    const candidates = [];
    for (const id of ids) {
      const {name,position} = world.roster.find(p=>p.id===id);
      const k = key(world.sportKey,position);
      if (!k || !world.roster.some(p=>p.position===position && !ids.includes(p.id))) continue;
      const rows = boxes.map(players=>measured(k,players.find(p=>p.playerId===id)));
      candidates.push({id,name,position,k,metric:metric(k),rows});
    }
    const players = model().select(state.seed,world.sportKey,candidates,view,games);
    expect(triple(players),'Three eligible contributors are required for this plan.');
    return {version:1,players,plan:null,gameId:null,games:[]};
  }
  function project(world,state,view,starterIds) {
    const room = state.fixtures.training || generate(world,state,view,starterIds);
    const usage = world.season?.decision?.confirmed ? season().activePlan(world).usageAdjustment : null;
    const players = room.players.map((p,i)=>{
      const {id,name,position,points,fit,metric,observation} = p;
      const games = room.games.map(g=>g.records[i].observation);
      const prior = room.games.length ? room.games[room.games.length-1].records[i] : null;
      const availability = prior ? prior.observation.availability : 'Available';
      const reserves = world.roster.filter(r=>r.position===position && !starterIds.includes(r.id));
      const sub = reserves.find(r=>usage?.starterId===id && usage.reserveId===r.id) ||
        reserves.find(r=>r.id!==usage?.reserveId) || reserves[0];
      const direction = usage?.starterId===id && !starterIds.includes(usage.reserveId) ? usage.direction : null;
      const options = model().options(world.sportKey,p,prior,direction);
      if (sub) options[0].impact = sub.name.split(' ').pop()+' starts';
      return {id,name,position,metric,points,fit,observation,options,games,availability};
    });
    return copy({players,plan:room.plan});
  }
  function confirm(world,state,fixture,starterIds,levels,view) {
    const f = state.fixtures;
    expect(f && !f.active && fixture && choices(levels),'Confirm a workload for each player before this game.');
    const room = f.training || generate(world,state,view,starterIds);
    expect(room.games.length<2 && (!room.gameId || room.gameId===fixture.id));
    room.plan = levels.slice();
    room.gameId = fixture.id;
    f.training = room;
    return state;
  }
  function instructions(state) {
    const room = state.fixtures.training;
    expect(room && choices(room.plan),'Confirm your workloads before starting this game.');
    return room.players.map((p,i)=>model().order(state.seed,room.gameId,p,room.plan[i],room.games[0]?.records[i]));
  }
  function prediction(fit,metric,x,y) {
    const extrapolated = number(x) && number(y) && (x<fit.minX || x>fit.maxX);
    const predicted = number(y) ? math().predict(fit,x,metric) : null;
    return {predicted,residual:predicted===null?null:y-predicted,extrapolated};
  }
  function post(world,state,game) {
    const room = state.fixtures.training;
    expect(room && game.id===room.gameId && room.games.length<2 && choices(room.plan));
    const orders = instructions(state);
    const records = room.players.map((p,i)=>{
      const row = student(game).players.find(r=>r.playerId===p.id);
      const {x,y,detail} = measured(p.k,row);
      const effective = orders[i].level;
      const level = room.plan[i];
      expect(row && (effective!==0 || !row.participated));
      const prefix = effective!==level ? 'Limited to a reduced role. ' : '';
      const note = effective===0 ? 'Full rest. No appearance.' : prefix+detail;
      const {load,limited,recovery,availability} = model().recover(state.seed,game.id,p,effective,x,room.games[0]?.records[i]);
      const observation = {level,effective,x,y,detail:note,label:'Game '+(room.games.length+1),recovery,availability,
        ...prediction(p.fit,p.metric,x,y)};
      return {load,limited,observation};
    });
    room.games.push({gameId:game.id,records});
    room.plan = null;
    room.gameId = null;
  }
  function validate(world,state) {
    const f = state.fixtures, room = f.training;
    expect(room);
    expect(room.version===1 && triple(room.players) && new Set(room.players.map(p=>p.id)).size===3 &&
      Array.isArray(room.games) && room.games.length<=2 && room.games.length===f.finals.length-6 &&
      (room.plan===null ? room.gameId===null && room.games.length>0 && !f.active :
        choices(room.plan) && room.games.length<2 && typeof room.gameId==='string' &&
        (!f.active || room.gameId===f.active.gameId)));
    room.players.forEach((p,i)=>{
      const player = world.roster.find(r=>r.id===p.id);
      expect(player && p.name===player.name && p.position===player.position && p.k===key(world.sportKey,p.position) &&
        p.metric && p.fit && typeof p.observation==='string' && Array.isArray(p.points) &&
        p.points.length>=3 && p.points.length<=24 && model().valid(p));
      const m = metric(p.k);
      expect(Object.keys(m).every(k=>p.metric[k]===m[k]) && p.points.every(t=>number(t.x) && t.x>0 && number(t.y) &&
        t.y>=m.min && t.y<=m.max && ['assessment','game'].includes(t.source) && t.source===p.points[0].source && typeof t.detail==='string' &&
        typeof t.label==='string' && typeof t.recent==='boolean'));
      const fit = math().fit(p.points);
      expect(Object.keys(fit).every(k=>close(fit[k],p.fit[k])));
      room.games.forEach((g,j)=>{
        expect(g.gameId===f.finals[6+j].gameId && triple(g.records));
        const r = g.records[i], o = r.observation;
        const order = f.finals[6+j].orders?.[i];
        expect(order && order.id===p.id && order.level===o?.effective);
        expect(typeof r.limited==='boolean' && number(r.load) && o && level(o.level) &&
          o.effective===(j && room.games[0].records[i].limited ? Math.min(1,o.level) : o.level) &&
          (o.x===null || number(o.x) && o.x>=0) && (o.y===null || number(o.y) && o.y>=m.min && o.y<=m.max && o.x>0) &&
          (o.effective!==0 || o.x===0 && o.y===null) && o.label==='Game '+(j+1) &&
          [o.recovery,o.availability,o.detail].every(t=>typeof t==='string'));
        const expected = prediction(fit,m,o.x,o.y);
        expect(Object.keys(expected).every(k=>close(expected[k],o[k])));
      });
    });
  }
  return {project,confirm,instructions,post,validate,key,metric,measured};
}());
if (typeof module !== 'undefined' && module.exports) module.exports = TrainingCore;
