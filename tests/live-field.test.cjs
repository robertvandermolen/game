'use strict';
// No transport, DOM, interactive controls or accounts. Replay-only canvas
// probes use the same public paint routines as the production broadcast.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const film = require('../site/assets/live-film.js');
const {fixture} = require('./fixtures/board.cjs');
const sports = ['football','mens-soccer','womens-soccer'];
const soccerEvents = 'kickoff pass save counter interception cross block deflection touchline throw-setup throw-in goal foul free-setup free-kick goal-kick cutback corner-won corner-setup corner wide yellow offside indirect-free-kick high catch post ricochet rebound rebound-shot keeper-spill bar penalty-setup penalty red own-goal'.split(' ').map(k=>'soccer-'+k);
const gridEvents = 'coin-toss kickoff-return rush coverage scramble incomplete punt-return sack completion falseStart enforcement field-goal holding declined extra-point-made interference field-goal-miss fumble fumble-return kickoff-touchback defHold punt-touchback conversion-missed pick interception-return punt-fair-catch extra-point-missed offside blocked-fg blocked-fg-recovery blocked-punt blocked-punt-recovery conversion-made pick-six blocked-pat blocked-pat-recovery fumble-td interception-touchback block-td defensive-try'.split(' ');
const seeds = [1,2,3,4,5,6,7,8,9,16,18,26,39,62,100,119,126,329,776,1119,1438];
function leagueInput(sportKey) {
  const {league,state}=fixture(sportKey,{generatorVersion:4});
  const teams=[{nickname:'Owls',primaryColor:'#CC0000'},{nickname:'Bison',primaryColor:'#DD0000',secondaryColor:'#FFFFFF'}];
  return {sportKey,teams,players:[league.roster,league.opponents[0].roster],starters:state.season.starters.slice(0,2),
    usageAdjustment:state.season.decision.usageAdjustment};
}
function reconcile(f,football,touchline) {
  const stats=[{},{}];
  for(const [side,id,row] of f.deltas()) {
    assert.ok(id);
    for(const [key,v] of Object.entries(row)){
      assert.ok(Number.isInteger(v) && (v>=0||key==='rushYards'),key+' '+v);
      stats[side][key]=(stats[side][key]||0)+v;
    }
  }
  const {board,details}=f.s;
  const totals=stats.map(row=>new Proxy(row,{get:(x,k)=>x[k]||0}));
  for(const i of [0,1]){
    const own=totals[i],other=totals[1-i];
    if(football){
      assert.equal(own.passAttempts,own.targets);
      assert.equal(own.passCompletions,own.receptions);
      assert.equal(own.passYards,own.receivingYards);
      assert.equal(own.passBlockSnaps,5*(own.passAttempts+own.sacksAllowed));
      assert.equal(own.sacks,other.sacksAllowed);
      assert.equal(own.interceptions,other.interceptionsThrown);
      assert.equal(own.fumbles,other.recoveries);
      const score=6*(own.passTd+own.rushTd+own.defensiveTd)+own.extraPoints+
        2*(own.safeties+details.twoPoints[i]+own.defensiveTries)+3*own.fgMade;
      assert.equal(board[i],score);
      assert.equal(score,details.periods[i].reduce((a,b)=>a+b,0));
      assert.notEqual(board[0],board[1]);
    }else{
      assert.equal(board[i],own.goals+other.ownGoals);
      assert.equal(own.saves+own.goalsAllowed,other.shotsOnTarget+own.ownGoals);
      assert.equal(own.shotsFaced,other.shotsOnTarget);
      assert.equal(own.minutes,990-details.shortMinutes[i]);
      assert.equal(own.tackles,own.tacklesWon+own.fouls);
      assert.equal(own.tacklesWon,touchline[i]);
      assert.ok(own.interceptions<=other.passAttempts-other.passCompletions);
      assert.ok(own.keyPasses<=own.shots-own.goals);
      assert.ok(own.assists<=own.goals);
    }
  }
}
function run(input,seed,seen,art,inspect) {
  let state=seed*1729;
  const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const f=film.open({...input,home:seed%2},art),{s}=f;
  const football=input.sportKey==='football';
  let n=0,blocked=false;
  const touchline=[0,0];
  f.start(random);
  function checkMotion() {
    while(s.mode==='move') {
      const o=s.scene;
      if(o.eventKind==='soccer-touchline')touchline[+!o.eventSide]++;
      const key=o.eventKind ? o.eventKind+':'+Number(!o.eventSide) : o.shift?.type||o.ruling?.headline||o.title;
      if(!seen.has(key)) {
        assert.equal(typeof o.draw,'function');
        const before=state;
        if(inspect)inspect(o,key,false);
        assert.equal(state,before,'Rendering must never advance play');
        seen.add(key);
      }
      o.done();
    }
  }
  checkMotion();
  while(s.mode==='turn'){
    const o=s.scene;
    assert.equal(!!o.ceremony,n===0);
    if(n===0)assert.match(o.title,football?/Coin toss/:/Opening kickoff/);
    if(!o.ceremony){
      const eligible=f.active();
      // The generated plan increases QB or goalkeeper reserve usage.
      // Both changes occur at halftime in this fixture.
      const second=football?o.grid.q>=3:parseInt(s.board[2],10)>=45;
      const {starterId,reserveId}=input.usageAdjustment;
      assert.equal(eligible[0].includes(starterId),!second);
      assert.equal(eligible[0].includes(reserveId),second);
      if(!football){
        for(const i of [0,1]){
          const sentOff=o.grid.off[i];
          assert.equal(eligible[i].length,11-sentOff.length);
          for(const slot of sentOff)assert.ok(!eligible[i].includes(input.starters[i][slot]));
        }
      }
      for(const c of o.choices){
        assert.ok(c.p>=0&&c.p<=1,o.title+' '+c.p);
        const actor=c.playerId||o.grid.actorId;
        if(actor)assert.ok(eligible[0].includes(actor),o.title+' references '+actor);
      }
    }
    if(o.grid?.n) {
      assert.ok(o.grid.n>=1&&o.grid.n<=4);
      assert.ok(o.grid.y>=1&&o.grid.y<=99&&o.grid.to>=0&&o.grid.to<o.grid.y);
    }
    assert.doesNotMatch(JSON.stringify(o),/undefined|NaN|Royals|Mustangs/);
    if(inspect&&!seen.has('card:'+o.title)){
      inspect(o,'card:'+o.title,true);
      seen.add('card:'+o.title);
    }
    const pick=Math.floor(random()*o.choices.length);
    // A blocked PAT taken back for two is exceptionally rare. Supply
    // observations to the test harness, with no production override.
    if(seed===90&&!blocked&&o.grid?.kind==='try'&&o.grid.us&&o.choices[0].name==='Kick for one'){
      blocked=true;
      const fixture=[0.001,0.001,0.33];
      f.run(0,()=>fixture.length?fixture.shift():random());
    }else f.run(pick,random);
    checkMotion();
    assert.ok(++n<1000);
  }
  assert.equal(s.mode,'end');
  reconcile(f,football,touchline);
  return s.details.overtimes||0;
}
function exercise(input,art,inspect){
  const football=input.sportKey==='football',seen=new Set();
  const cases=football?[...seeds,90]:[1,2,3,4,5,6,7,12,16,18,22];
  const max=Math.max(...cases.map(seed=>run(input,seed,seen,art,inspect)));
  if(football)assert.ok(max>=4);
  for(const kind of football?gridEvents:soccerEvents)for(const side of [0,1]){
    assert.ok(seen.has(kind+':'+side),'No '+kind+' from side '+side);
  }
}
let canvas;
try{canvas=require('@napi-rs/canvas');}catch(e){if(e.code!=='MODULE_NOT_FOUND')throw e;}
for(const sport of sports){
  test(sport+' • both teams, all field events, season totals and attribution',()=>exercise(leagueInput(sport)));
  test(sport+' • actual frames change under each ruling and both teams use valid jerseys',
    {skip:!canvas&&'Optional native canvas is unavailable'},async()=>{
      const {liveArt}=await import('../site/assets/live-art.js');
      const input=leagueInput(sport),art=liveArt(input,canvas.createCanvas);
      const c=canvas.createCanvas(412,320).getContext('2d');
      const marker=art.marker;
      const jerseys=input.players.map(row=>new Set(row.map(p=>p.number)));
      art.marker=(ctx,x,y,num,ours,...rest)=>{
        assert.ok(jerseys[+!ours].has(num),'Unregistered jersey '+num);
        assert.ok(Number.isFinite(x)&&Number.isFinite(y));
        marker(ctx,x,y,num,ours,...rest);
      };
      exercise(input,art,(o,key,card)=>{
        const frame=(t,h)=>{
          c.save();
          c.clearRect(0,0,412,320);
          c.scale(.5,.5);
          if(card)o.draw(c,h,t);
          else o.draw(c,t);
          c.restore();
          return c.getImageData(0,0,412,320).data;
        };
        const first=frame(0,-1);
        if(card){
          o.choices.forEach((choice,i)=>{frame(.45,i);choice.icon?.(c)});
          return;
        }
        const next=frame(.74);
        let changed=0;
        for(let i=0;i<first.length;i+=4){
          if(Math.abs(first[i]-next[i])+Math.abs(first[i+1]-next[i+1])+Math.abs(first[i+2]-next[i+2])>32)changed++;
        }
        assert.ok(changed>55,key+' changed only '+changed+' pixels');
        frame(1);
      });
    });
}

function observed(input,sequence,choice,success,draws=1000){
  let expected=0,occurrences=0;
  for(let n=0;n<draws;n++){
    const f=film.open(input);
    f.start(()=>.2); f.stop();
    for(const prior of sequence){f.run(prior,()=>.92);f.stop();}
    const p=f.s.scene.choices[choice].p;
    expected+=p;
    // Stratify the first observation, then use a separate sequence for
    // secondary risks. The engine never receives a requested outcome.
    let head=true,seed=(n+19)*331;
    function random(){
      if(head){head=false;return (n+.5)/draws;}
      return ((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    }
    f.run(choice,random);f.stop();occurrences+=+success(f.s);
  }
  assert.ok(Math.abs(occurrences-expected)<3,'expected '+expected+', observed '+occurrences);
}
test('field forecasts match resolved kick and shot frequencies, including blocks and own goals',()=>{
  const football=leagueInput('football'),soccer=leagueInput('womens-soccer');
  for(const option of [0,1,2]){
    observed(football,[0],option,s=>s.scene.grid.y>=75);
    observed(soccer,[0,1],option,s=>s.board[0]===1);
  }
});
test('raw goalkeeper, passing and quarterback inputs change the displayed forecast',()=>{
  function first(input,steps){
    const f=film.open(input); f.start(()=>.2); f.stop();
    for(const k of steps){f.run(k,()=>.92);f.stop();}
    return f.s.scene.choices;
  }
  const soccer=leagueInput('mens-soccer'),football=leagueInput('football');
  const player=(input,i,j)=>input.players[i].find(p=>p.id===input.starters[i][j]);
  const keeper=player(soccer,1,0),mid=player(soccer,0,6),qb=player(football,1,0);
  function check(target,low,high,value){
    target.stats=low;
    const initial=value();
    target.stats=high;
    assert.ok(value()>initial);
  }
  check(keeper,{saves:10,goalsAllowed:90},{saves:92,goalsAllowed:8},()=>1-first(soccer,[0,1])[0].p);
  check(mid,{passAttempts:500,passCompletions:215},{passAttempts:500,passCompletions:460},()=>first(soccer,[0])[0].p);
  check(qb,{passAttempts:300,passCompletions:135},{passAttempts:300,passCompletions:218},()=>1-first(football,[0,0])[0].p);
});
