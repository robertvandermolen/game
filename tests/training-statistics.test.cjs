'use strict';
// Pure statistical contracts and fictional, nonplayable observation panels.
// No saved league or service is needed for the public arithmetic checks.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {existsSync} = require('node:fs');
const math = require('../site/assets/training-math.js');
const training = require('../backend/apps_script/Training.gs');
const {sports} = require('./fixtures/board.cjs');
const restricted = existsSync(__dirname+'/../.local/deployment/TrainingModel.gs');
const near = (x,y) => assert.ok(Math.abs(x-y)<1e-10,x+' differs from '+y);
const sum = values => values.reduce((a,b)=>a+b,0);
const data = ys => ys.map((y,i)=>({x:(i+1)*10,y}));

function inspect(points,fit) {
  const yBar = sum(points.map(p=>p.y))/points.length;
  const errors = points.map(p=>p.y-math.predict(fit,p.x));
  near(sum(errors),0);
  near(sum(errors.map((e,i)=>e*points[i].x)),0);
  near(1-sum(errors.map(e=>e*e))/sum(points.map(p=>(p.y-yBar)**2)),fit.r2);
  near(fit.r*fit.r,fit.r2);
}

test('Five observed practices reproduce the course calculation, residuals and coefficient of determination',()=>{
  const points = data([19,14,14,14,9]);
  const fit = math.fit(points);
  near(fit.r,-200/Math.sqrt(1000*50));
  near(fit.r2,.8);
  near(fit.slope,-.2);
  near(fit.intercept,20);
  near(math.predict(fit,35),13);
  near(9-math.predict(fit,35),-4);
  assert.deepEqual(points.map(p=>p.y-math.predict(fit,p.x)),[1,-2,0,2,-1]);
  assert.equal(math.predict(fit,110,{min:0,max:20}),null);
  assert.equal(math.predict(fit,60,{min:0,max:20}),8);
  inspect(points,fit);
});

test('A curved response has zero correlation and a clear pattern in its residuals',()=>{
  const points = data([8,14,16,14,8]), fit = math.fit(points);
  near(fit.slope,0);
  near(fit.intercept,12);
  near(fit.r,0);
  assert.deepEqual(points.map(p=>p.y-math.predict(fit,p.x)),[-4,2,4,2,-4]);
  inspect(points,fit);
});

test('Missing results, tiny samples, a single workload and constant performance stay distinct',()=>{
  const points = [{x:0,y:0},{x:1,y:null},{x:null,y:2},{x:1,y:1},null];
  const small = math.fit(points);
  assert.equal(small.n,2);
  assert.equal(math.predict(small,2),null);
  assert.equal(math.fit(points.concat({x:3,y:3})).r,1);
  const same = math.fit([1,2,3].map(y=>({x:2,y})));
  assert.equal(same.r,null);
  assert.equal(same.slope,null);
  const flat = math.fit(data([.1,.1,.1]));
  assert.equal(flat.r,null);
  assert.equal(flat.r2,null);
  assert.equal(math.predict(flat,20),.1);
});

const checks = {
  shot:[{minutes:22,fgm:3,fga:7},22,300/7,'fga','fgm'],
  pass:[{minutes:60,passCompletions:8,passAttempts:11},60,800/11,'passAttempts','passCompletions'],
  target:[{minutes:58,shotsOnTarget:2,shots:3},58,200/3,'shots','shotsOnTarget'],
  hit:[{attacks:11,kills:2,attackErrors:4},11,-2/11,'attacks','attackErrors'],
  throw:[{snaps:63,passCompletions:17,passAttempts:23},63,1700/23,'passAttempts','passCompletions'],
  carry:[{snaps:59,rushYards:-4,rushAttempts:5},59,-.8,'rushAttempts','rushYards'],
  catch:[{snaps:50,receptions:0,targets:4},50,0,'targets','receptions'],
  pitch:[{pitches:63,hitsAllowed:3,battersFaced:19},63,300/19,'battersFaced','pitches'],
  bat:[{plateAppearances:5,ab:4,hits:3,doubles:1,triples:1,hr:1},5,9/4,'ab','doubles']
};
const positions = {
  basketball:{PG:'shot',SG:'shot',SF:'shot',PF:'shot',C:'shot'},
  soccer:{DEF:'pass',MID:'pass',FWD:'target'},
  volleyball:{OH:'hit',MB:'hit',OPP:'hit'},
  football:{QB:'throw',RB:'carry',WR:'catch'},
  baseball:{P:'pitch',C:'bat',IF:'bat',OF:'bat'},
  softball:{P:'pitch',C:'bat',IF:'bat',OF:'bat'}
};
for (const sport of sports) {
  const roles = positions[sport.replace(/^(mens|womens)-/,'')];
  test(sport+' · every eligible position uses a comparable rate and recorded workload',()=>{
    for (const [position,k] of Object.entries(roles)) {
      assert.equal(training.key(sport,position),k);
      const [stats,x,y,den,required] = checks[k];
      const metric = training.metric(k);
      assert.equal(metric.lower,k==='pitch');
      const measure = stats=>training.measured(k,{participated:true,stats});
      assert.equal(measure(stats).x,x);
      near(measure(stats).y,y);
      for (const d of [0,metric.minimum-1,undefined]) assert.equal(measure({...stats,[den]:d}).y,null);
      for (const absent of [undefined,null]) assert.equal(measure({...stats,[required]:absent}).y,null);
      assert.equal(training.measured(k,{participated:false,stats}).y,null);
      assert.equal(training.measured(k,null).x,null);
    }
    assert.ok(!training.key(sport,'unknown'));
  });

  test(sport+' · projected series, plans and two archived observations are stable and distinct',{skip:!restricted},()=>{
    const ids = Object.keys(roles);
    const roster = ids.concat(ids).map((position,i)=>({id:'r-'+i,name:'Test '+i,position}));
    const starters = roster.slice(0,ids.length).map(p=>p.id);
    const world = {roster,sportKey:sport};
    const state = {seed:'stat-fixture-'+sport,fixtures:{finals:Array(6).fill({}),active:null}};
    const view = {teams:[],games:[]};
    const before = structuredClone(state);
    const read = ()=>training.project(world,state,view,starters);
    const first = read();
    assert.deepEqual(first,read());
    assert.deepEqual(before,state);
    assert.equal(first.players.length,3);
    assert.equal(new Set(first.players.map(p=>p.position)).size,3);
    assert.equal(first.plan,null);
    for (const p of first.players) {
      assert.equal(p.options.length,4);
      assert.ok(p.points.every(t=>t.source==='assessment' && t.x>0));
      assert.ok(p.points.every(t=>Number.isFinite(math.predict(p.fit,t.x,p.metric))));
      inspect(p.points,p.fit);
      assert.deepEqual(Object.keys(p).sort(),
        ['id','name','position','metric','points','fit','observation','options','games','availability'].sort());
    }
    const save = (id,values)=>training.confirm(world,state,{id},starters,values,view);
    for (const bad of [[0,1],[0,1,2,3],[0,1,'2'],[-1,0,1],[0,4,1],[1.5,1,2],Array(3)])
      assert.throws(()=>save('a',bad),{code:'VALIDATION'});
    for (const id of ['a','b']) {
      const levels = id==='a'?[0,1,3]:[2,2,2];
      save(id,levels);
      assert.deepEqual(read().plan,levels);
      assert.deepEqual(read().players.map(p=>p.points),first.players.map(p=>p.points));
      const orders = training.instructions(state);
      const players = orders.map(({id,level})=>{
        const role = roster.find(p=>p.id===id).position;
        return {playerId:id,participated:level!==0,stats:checks[roles[role]][0]};
      });
      training.post(world,state,{id,boxScores:[{teamId:'student',players}]});
      state.fixtures.finals.push({gameId:id,orders});
      training.validate(world,state);
      assert.equal(read().plan,null);
      assert.throws(()=>training.instructions(state),{code:'VALIDATION'});
    }
    assert.throws(()=>save('c',[2,2,2]),{code:'VALIDATION'});
    const final = read();
    assert.deepEqual(training.project(world,JSON.parse(JSON.stringify(state)),view,starters),final);
    final.players.forEach((p,i)=>{
      assert.deepEqual(p.fit,first.players[i].fit);
      assert.equal(p.games.length,2);
      p.games.forEach((g,j)=>{
        if (i===0 && j===0) {
          assert.equal(g.x,0);
          assert.deepEqual([g.y,g.predicted,g.residual],[null,null,null]);
        } else {
          assert.equal(g.predicted,math.predict(p.fit,g.x,p.metric));
          assert.equal(g.extrapolated,g.x<p.fit.minX || g.x>p.fit.maxX);
          assert.equal(g.residual,g.predicted===null?null:g.y-g.predicted);
        }
      });
    });
    const tampered = structuredClone(state);
    tampered.fixtures.training.games[0].records[0].observation.residual = 0;
    assert.throws(()=>training.validate(world,tampered),{code:'VALIDATION'});
  });
}
