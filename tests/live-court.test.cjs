'use strict';
// Pure game films. No DOM, remote accounts or interactive controls.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {fixture} = require('./fixtures/board.cjs');
const {open} = require('../site/assets/live-film.js');
let canvas;
try {canvas = require('@napi-rs/canvas');} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
}
const sports = ['mens-basketball','womens-basketball','mens-volleyball','womens-volleyball'];
const hoops = 'tip-off setup shot second-chance block steal fast-break charge clock held double out travel turnover-inbound side-in intentional-foul reach-in shooting-foul free-throw foul-trouble foul-out substitution';
const volleys = 'serve ace attack-long attack-net block kill dig rotation foot-fault serve-net serve-long touch-out net-touch poor-pass overpass bad-set four-touches free-ball free-long double-touch set-end match-end';
const seeds = [1,2,3,4,5,6,7,8,10,12,13,20,34];
const random = seed => () => ((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
const input = sportKey => {
  const {state,league}=fixture(sportKey,{generatorVersion:4,seed:'courtcals-2-'+sportKey});
  const teams=[{nickname:'Owls',primaryColor:'#271a8b'},{nickname:'Bison',primaryColor:'#281a89',secondaryColor:'#FFFFFF'}];
  return {sportKey,teams,home:1,players:[league.roster,league.opponents[0].roster],
    starters:state.season.starters.slice(0,2),usageAdjustment:state.season.decision.usageAdjustment};
};
const counts=()=>new Proxy({}, {get:(o,k)=>o[k]||0});
function reconcile(s, rows, volley) {
  const totals=rows.map(team=>{
    const t=counts();
    for(const p of team.values()) {
      for(const [k,n] of Object.entries(p))t[k]+=n;
      if(volley){
        assert.ok(p.sets>0&&p.sets<=s.details.sets.length);
        assert.ok(p.kills+p.attackErrors<=p.attacks);
        assert.ok(p.receptionErrors<=p.receptions);
        assert.ok(p.footFaults+p.rotationFaults<=p.serviceErrors);
      }else{
        assert.ok(p.fouls<=5);
        assert.equal(p.points,2*p.fgm+p.threePm+p.ftm);
        assert.ok(p.ftm<=p.fta&&p.fgm<=p.fga&&p.threePm<=p.threePa&&p.threePm<=p.fgm);
        assert.equal(p.rebounds,p.offensiveRebounds+p.defensiveRebounds);
      }
    }
    return t;
  });
  for(const [i,t] of totals.entries()) {
    const o=totals[1-i];
    if(volley){
      const sets=s.details.sets;
      assert.equal(sets.filter(p=>p[i]>p[1-i]).length,s.board[i]);
      assert.equal(t.aces,o.receptionErrors);
      assert.equal(t.serves,t.serviceErrors+o.receptions);
      assert.equal(t.assists,t.kills);
      assert.ok(t.attackErrors>=o.blocks);
      assert.equal(sets.reduce((n,p)=>n+p[i],0),
        t.kills+t.aces+o.serviceErrors+o.attackErrors+o.ballHandlingErrors+o.netViolations);
      sets.forEach(([a,b],k)=>assert.ok(Math.max(a,b)>=(k===4?15:25)&&Math.abs(a-b)>1));
    }else{
      const box=s.scene.box[i];
      assert.equal(t.minutes,200+25*s.details.overtimes);
      assert.equal(t.points,s.board[i]);
      for(const key of ['steals','blocks','turnovers','fouls','fta'])assert.equal(t[key],box[key]);
      assert.equal(t.fga,box.attempts);
      assert.equal(t.fgm,box.goals);
      assert.equal(t.offensiveRebounds,box.off);
      assert.equal(t.defensiveRebounds,box.def);
    }
  }
}
function game(input,seed,seen,art,inspect) {
  const draw=random(seed*1186929+1573), choose=random(seed*9401+63278);
  const volley=input.sportKey.endsWith('volleyball'), f=open(input,art), {s}=f;
  const rows=[new Map(),new Map()];
  const roster=input.players.map(row=>new Set(row.map(p=>p.id)));
  let turns=0;
  function finish() {
    while(s.mode==='move'){
      const o=s.scene;
      const key=o.eventKind?o.eventKind+':'+o.eventSide:o.shift?.type||o.ruling?.headline||o.title;
      if(!seen.has(key)){
        assert.equal(typeof o.draw,'function');
        if(inspect)inspect(o,key,false);
        seen.add(key);
      }
      o.done();
    }
  }
  f.start(draw);finish();
  if(!volley){
    assert.ok(s.scene.ceremony);
    assert.equal(s.scene.title,'Opening tip-off');
    f.run(0,draw);finish();
  }else assert.ok(['Receiving','Serving'].includes(s.board[4]));
  while(s.mode==='turn') {
    const scene=s.scene;
    assert.ok(++turns<2000);
    const ids=f.active();
    ids.forEach((row,i)=>{
      assert.equal(new Set(row).size,volley?6:5);
      assert.ok(row.every(id=>roster[i].has(id)));
    });
    assert.ok(ids[+!scene.grid.us].includes(scene.grid.actorId));
    assert.ok(scene.coach.remaining>0);
    for(const opt of scene.choices){
      assert.ok(Number.isFinite(opt.p)&&opt.p>=0&&opt.p<=1);
      assert.ok(ids[0].includes(opt.playerId),scene.title);
      assert.doesNotMatch(opt.desc,/%|undefined|NaN/);
      assert.doesNotMatch(opt.detail,/undefined|NaN/);
    }
    if(inspect&&!seen.has('preview:'+scene.title)){
      inspect(scene,'preview:'+scene.title,true);
      seen.add('preview:'+scene.title);
    }
    f.run(Math.floor(choose()*scene.choices.length),draw);finish();
    for(const [team,id,stats] of f.deltas()){
      assert.ok(roster[team].has(id));
      if(!rows[team].has(id))rows[team].set(id,counts());
      for(const [k,v] of Object.entries(stats)){
        assert.ok(Number.isInteger(v)&&v>0);
        rows[team].get(id)[k]+=v;
      }
    }
  }
  assert.equal(s.mode,'end');
  assert.notEqual(s.board[0],s.board[1]);
  reconcile(s,rows,volley);
  return {board:s.board,rows,turns,details:s.details};
}
function inventory(context,art,inspect){
  const seen=new Set(), volley=context.sportKey.endsWith('volleyball');
  const games=seeds.map(seed=>game(context,seed,seen,art,inspect));
  for(const kind of (volley?volleys:hoops).split(' '))for(const side of [true,false]){
    assert.ok(seen.has(kind+':'+side),kind+' absent for '+side);
  }
  assert.ok(games.some(g=>volley?g.details.sets.length===5:g.details.overtimes>0));
  assert.ok(games.every(g=>g.rows[0].has(context.usageAdjustment.reserveId)));
}
for(const sport of sports){
  test(sport+' • both teams, every court ruling, active roster and official totals',()=>inventory(input(sport)));
  test(sport+' • both teams move under each ruling, with identical reduced-motion results',
    {skip:!canvas&&'Optional native canvas is unavailable'},async()=>{
      const {liveArt}=await import('../site/assets/live-art.js');
      const context=input(sport), art=liveArt(context,canvas.createCanvas);
      const jerseys=context.players.map(team=>new Set(team.map(p=>p.number)));
      const marker=art.marker;
      art.marker=(c,x,y,num,ours,...rest)=>{
        assert.ok(Number.isFinite(x)&&Number.isFinite(y));
        assert.ok(jerseys[+!ours].has(num));
        marker(c,x,y,num,ours,...rest);
      };
      const c=canvas.createCanvas(412,320).getContext('2d');
      inventory(context,art,(o,key,card)=>{
        function frame(t,hover){
          c.save();c.clearRect(0,0,412,320);c.scale(.5,.5);
          if(card)o.draw(c,hover,t);else o.draw(c,t);
          c.restore();return c.getImageData(0,0,412,320).data;
        }
        const first=frame(0,-1);
        if(card){
          o.choices.forEach((choice,i)=>{frame(.4,i);choice.icon(c)});
          return;
        }
        if(!o.eventKind&&!o.shift)return;
        const next=frame(.74);
        let n=0;
        for(let i=0;i<first.length;i+=4) {
          const diff=Math.abs(first[i]-next[i])+Math.abs(first[i+1]-next[i+1])+Math.abs(first[i+2]-next[i+2]);
          if(diff>32)n++;
        }
        assert.ok(n>55,key+' has '+n+' changed pixels');
      });
      const reduced=liveArt(context,canvas.createCanvas,[],true);
      assert.deepEqual(game(context,6,new Set(),reduced),game(context,6,new Set()));
    });
}

// Match each displayed metric to its own outcome, including the stated
// open-player continuation on a two-decision basketball possession.
function compareForecasts(context,seed,samples){
  const f=open(context),{s}=f,draw=random(seed*4891),choose=random(seed*10737);
  f.start(draw);f.stop();
  if(s.scene.ceremony){f.run(0,draw);f.stop();}
  function record(metric,p,observed){
    const row=samples[metric]||={n:0,expected:0,variance:0,hits:0};
    row.n++;row.expected+=p;row.variance+=p*(1-p);row.hits+=Number(!!observed);
  }
  while(s.mode==='turn'){
    const before=s.board, scene=s.scene, role=before[4], idx=Math.floor(choose()*scene.choices.length);
    const option=scene.choices[idx];
    f.run(idx,draw);f.stop();
    let follow;
    if(s.shots.some(([kind])=>kind==='setup')){
      const j=s.scene.choices.findIndex(o=>o.desc.includes('Open.'));
      assert.ok(j>=0);
      follow=s.scene.choices[j];
      f.run(j,draw);f.stop();
    }
    const team=[counts(),counts()];
    for(const [side,,stats] of f.deltas()){
      for(const [k,n] of Object.entries(stats))team[side][k]+=n;
    }
    const [us,them]=team;
    let result;
    switch(role){
      case 'Serving': result=us.aces;break;
      case 'Receiving': result=s.board[4]==='Setting';break;
      case 'Setting': result=s.text.includes('faces one blocker');break;
      case 'Attacking': result=us.kills||them.netViolations;break;
      case 'Defending': result=them.attackErrors||us.digs;break;
      case 'Recovery': result=s.shots.some(([kind])=>kind==='free-ball');break;
      case 'Offense': result=scene.metric==='Chance to keep the ball'?!them.steals:us.points;break;
      case 'Defense': result=!them.points;break;
      default: assert.fail(role);
    }
    record(scene.metric,option.p,result);
    if(follow)record(scene.metric+' (finish)',follow.p,result);
  }
}
test('Card probabilities reconcile with the corresponding observed outcomes',()=>{
  const samples={};
  for(const sport of sports){
    const context=input(sport);
    for(let seed=1;seed<=12;seed++)compareForecasts(context,seed,samples);
  }
  assert.ok(Object.keys(samples).length>=10);
  for(const [metric,row] of Object.entries(samples)){
    assert.ok(Math.abs(row.hits-row.expected)<4*Math.sqrt(row.variance)+2,metric+' '+JSON.stringify(row));
  }
});
test('Shrunken shooter, server and receiver rates affect the live cards',()=>{
  function chance(context,i){
    const f=open(context),draw=()=>.18;
    f.start(draw);f.stop();
    if(f.s.scene.ceremony){
      f.run(0,draw);f.stop();
      f.run(2,draw);f.stop();
    }
    return f.s.scene.choices[i].p;
  }
  for(const sport of sports){
    const context=input(sport),volley=sport.endsWith('volleyball');
    const starter=context.players[0].find(p=>p.id===context.starters[0][0]);
    const i=volley?0:2, key=volley?'aces':'threePm', den=volley?'sets':'threePa';
    starter.stats={[den]:0,[key]:0};
    const baseline=chance(context,i);
    starter.stats={[den]:1,[key]:1};
    const small=chance(context,i);
    starter.stats={[den]:120,[key]:66};
    const strong=chance(context,i);
    assert.ok(baseline<small&&small<strong);
    if(volley){
      const receiver=context.players[1].find(p=>p.id===context.starters[1][0]);
      receiver.stats={receptions:100,receptionErrors:2};
      const reliable=chance(context,i);
      receiver.stats.receptionErrors=18;
      assert.ok(chance(context,i)>reliable);
    }
  }
});
