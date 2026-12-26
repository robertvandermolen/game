'use strict';
// Test-only access to pure sport adapters. These fictional pre-play states
// exercise every branch without creating a saved game or changing an RNG draw.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {runInNewContext} = require('node:vm');
const {readFileSync} = require('node:fs');
const {sports,fixture} = require('./fixtures/board.cjs');
const source = readFileSync(require.resolve('../backend/apps_script/CoachEngine.gs'),'utf8');
const engine = runInNewContext(source.replace('return {start:start,',
  'return {context,initial,adapters,branch,checkpoint,critical,observations,start:start,')+'\nCoachEngine');
const positions = f => f.players.map(({id,x,y,side})=>[id,x,y,side]);
const near = (a,b) => assert.ok(Math.abs(a-b)<0.000002,a+' vs '+b);

for (const sportKey of sports) test(sportKey+' · legal tactics, all conditional outcomes and recorded motion',async()=>{
  const {samplePlay} = await import('../site/assets/coach-routes.js');
  const {state,league} = fixture(sportKey,{generatorVersion:4});
  const input = {sportKey,seed:'isolated-tactical-opportunity',home:0,win:0.5,draw:0,
    players:[league.roster,league.opponents[0].roster],starters:state.season.starters.slice(0,2)};
  const c = Object.assign(engine.context(input),{modern:true,statsVersion:3});
  const seen = new Set();
  function scenario(patch,r=0.7) {
    const s=Object.assign(engine.initial(c),patch);
    const before=JSON.stringify(s);
    const move=engine.adapters[c.f](c,s,()=>r,0);
    move.event.callIndex=0;
    const pending=engine.checkpoint(c,s,move);
    const {event,options}=pending;
    const neutral=samplePlay(c.f,event,null,0);
    const diagrams=new Set(), plays=new Set();
    assert.ok(options.length>1 && options.length<=4);
    assert.ok(neutral.players.every(p=>!p.focus));
    assert.ok(!event.result && !event.outcome);
    const results={};
    for (const o of options) {
      assert.equal(o.side,0);
      assert.equal(o.id,o.play);
      assert.ok(!plays.has(o.play));
      plays.add(o.play);seen.add(o.play);
      assert.ok(o.label && o.description);
      const preview=samplePlay(c.f,event,{play:o.play,playerId:o.playerId,side:o.side,gain:o.gain,defenderId:o.defenderId},0);
      assert.ok(preview.players.some(p=>p.focus && p.side===0 && p.id===o.playerId),o.id);
      assert.deepEqual(positions(preview).map(p=>p.slice(1)),positions(neutral).map(p=>p.slice(1)),o.id);
      assert.ok(preview.arrows.length>0 && preview.arrows.every(a=>a.path.flat().every(Number.isFinite)));
      diagrams.add(JSON.stringify([positions(preview),preview.arrows]));
      near(o.branches.reduce((n,t)=>n+t.chance,0),1);
      near(o.branches.reduce((n,t)=>n+(t.success?t.chance:0),0),o.chance);
      near(o.branches.reduce((n,t)=>n+t.chance*t.win,0),o.win);
      near(o.branches.reduce((n,t)=>n+t.chance*t.draw,0),o.draw);
      results[o.id]={};
      for (const t of o.branches) {
        assert.ok(t.chance>0 && t.chance<=1);
        const step=engine.branch(c,s,move,o,t), e=step.event;
        assert.equal(t.win,e.win);
        assert.equal(t.draw,e.draw);
        assert.ok(t.win+t.draw<=1.000001);
        assert.equal(step.state.n,s.n+1);
        assert.equal(e.play,o.id);
        assert.ok(e.active[e.side].includes(e.playerId));
        assert.ok(e.active[1-e.side].includes(e.defenderId));
        if (c.f!=='volleyball' && c.f!=='football') engine.observations(c,s,e);
        const first=samplePlay(c.f,e,null,0);
        assert.deepEqual(positions(first),positions(preview),o.id+' • '+t.result);
        assert.deepEqual(first.ball,preview.ball,o.id+' ball at wipe');
        for (const mark of [.15,.32,.55,.71,.835,.953,1]) {
          const frame=samplePlay(c.f,e,null,mark);
          assert.ok(frame.players.every(p=>p.x>0 && p.x<864 && p.y>0 && p.y<838 &&
            e.active[p.side].includes(p.id)),o.id+' • '+t.result);
          assert.ok(!frame.ball || Object.values(frame.ball).every(Number.isFinite));
        }
        results[o.id][t.result]=step;
      }
    }
    assert.equal(diagrams.size,options.length,Array.from(plays).join(', '));
    assert.equal(JSON.stringify(s),before);
    return {results,options,critical:engine.critical(c,s,move)};
  }
  function covered(plays) {
    for (const play of plays.split(' ')) assert.ok(seen.has(play),'Missing play '+play);
  }
  if (c.f==='basketball') {
    const last={n:141,side:0,score:[69,71],hoopElapsed:2397};
    const horn=scenario(last);
    assert.ok(horn.critical);
    assert.equal(horn.results.drive.made.state.limit,162);
    assert.equal(horn.results.three.made.event.win,1);
    assert.equal(horn.results.drive.miss.event.win,0);
    assert.ok(!horn.results.drive.board);
    const {results}=scenario({...last,side:1,hoopElapsed:2382});
    assert.equal(results.foul.one.state.hoopElapsed,2384);
    assert.equal(results.foul.one.state.score[1],72);
    assert.equal(results.foul.none.state.side,0);
    assert.equal(scenario({...last,side:1,score:[71,69]}).results.foul,undefined);
    const early=scenario({side:0},0.1);
    assert.ok(!early.critical);
    assert.equal(early.results.roll.board.state.side,0);
    assert.equal(early.results.drive.steal.state.side,1);
    scenario({side:0,fast:true},0.5);
    scenario({side:0,hoopElapsed:1020});
    const ot=scenario({...last,limit:162,hoopElapsed:2698});
    assert.equal(ot.results.drive.made.state.limit,180);
    covered('roll post three drive jumper wing delay runout foul perimeter press zone');
  } else if (c.f==='soccer') {
    const attack=scenario({side:0,n:55});
    const breakaway=attack.results.break.clear.state;
    assert.ok(breakaway.counter>0 && breakaway.side===1);
    assert.ok(attack.results.shape.clear.state.counter<0);
    assert.equal(attack.results.fresh.goal.state.fwd,attack.results.fresh.goal.event.playerId);
    assert.equal(scenario(breakaway).results.high.goal.state.counter,0);
    scenario({side:0,n:77},0);
    const corner=scenario({side:1,n:83},0);
    assert.ok(corner.critical);
    const finish=scenario({side:0,n:89,score:[1,1]});
    assert.equal(finish.results.cross.save.event.draw,1);
    assert.equal(finish.results.cross.goal.event.win,1);
    covered('near spot short far break cross shape build fresh high compact cover claim mark six');
  } else if (c.f==='volleyball') {
    const server=scenario({side:0});
    assert.equal(server.results.power.fault.state.rotation[1],1);
    assert.equal(server.results.serve.ace.state.side,0);
    scenario({side:1});
    for(let i=0;i<6;i++) {
      const turn=scenario({side:0,n:i+1,points:[i+1,0],rotation:[i,0]},0.75);
      const block=turn.results.doubleBlock.block;
      assert.equal(block.state.side,0);
      assert.equal(block.event.deltas.filter(row=>row[2].attackErrors).length,1);
      const player=c.player(0,block.event.targets.server);
      assert.notEqual(player.position,'L');
      assert.ok(block.event.active[0].includes(player.id));
    }
    scenario({side:1,sets:[[25,17]],score:[1,0],points:[6,6],n:54});
    const fifth={sets:[[25,19],[10,25],[25,20],[17,25]],score:[2,2],points:[17,16],side:1,n:205};
    const deuce=scenario(fifth);
    assert.ok(deuce.critical);
    assert.equal(deuce.results.line.kill.state.finished,true);
    assert.equal(deuce.results.line.block.state.finished,false);
    assert.equal(deuce.results.line.block.state.points.join(), '17,17');
    covered('power serve target receive seam stepUp doubleBlock deepCover read outside fresh middle right line');
  } else if (c.f==='football') {
    const last={side:0,elapsed:3595,down:4,toGo:3,yard:23,score:[21,24]};
    const three=scenario(last);
    assert.ok(three.critical);
    assert.equal(three.results.fieldGoal.kick.state.ot,1);
    assert.equal(three.results.fieldGoal.miss.state.finished,true);
    assert.equal(three.results.run.short.state.side,1);
    assert.equal(three.results.run.fumble.state.side,1);
    assert.equal(three.results.out.interception.state.side,1);
    assert.equal(scenario({...last,score:[20,24]}).results.fieldGoal,undefined);
    assert.ok(scenario({...last,elapsed:1000,yard:76}).results.punt);
    assert.ok(!scenario({...last,yard:76}).results.punt);
    const conversion={...last,elapsed:3600,down:1,toGo:3,yard:3,score:[27,29],tryPoint:true};
    const after=scenario(conversion);
    assert.equal(after.results.two.caught.state.ot,1);
    assert.equal(after.results.sneak.run.state.twoPoints[0],0);
    assert.equal(after.results.extra.kick.state.finished,true);
    const ot=scenario({...conversion,ot:2,turn:1});
    assert.equal(ot.results.extra,undefined);
    assert.equal(ot.results.two.caught.state.ot,3);
    assert.ok(ot.results.two.caught.state.tryPoint);
    assert.ok(scenario({...conversion,ot:3,turn:1,side:1,score:[2,0]}).results.blitz.incomplete.state.finished);
    scenario({side:1,n:0});
    scenario({side:1,n:1,toGo:2},0.24);
    scenario({side:0,n:0},0.65);
    scenario({side:0,n:0},0.31);
    covered('run sweep corner action screen slant out extra two sneak fieldGoal punt blitz zone man shell goalLine');
  } else {
    const {field,reg}=engine.initial(c);
    const [pitch,catcher,one,two,three]=field[0];
    const loaded={side:0,inning:reg,outs:2,n:72,score:[3,3],bases:[one,two,three],
      lines:[Array(reg).fill(0),Array(reg).fill(0)]};
    const walkOff=scenario(loaded);
    assert.ok(walkOff.critical);
    assert.equal(walkOff.results.swing.walk.state.finished,true);
    assert.equal(walkOff.results.swing.hr.state.score[0],7);
    assert.equal(walkOff.results.swing.double.state.score[0],4);
    assert.equal(walkOff.results.swing.out.state.inning,reg+1);
    const advance=scenario({...loaded,outs:1,bases:[one,null,null]});
    assert.equal(advance.results.steal.out.state.atBat[0],0);
    assert.equal(advance.results.bunt.safe.state.sacHits[0],1);
    assert.equal(advance.results.hitRun.hit.state.bases[2],one);
    assert.equal(scenario({...loaded,bases:[one,null,null]}).results.bunt,undefined);
    const send=scenario({...loaded,bases:[null,two,null]});
    assert.equal(send.results.send.tag.state.inning,reg+1);
    assert.equal(send.results.send.score.state.finished,true);
    assert.equal(send.results.hold.hit.state.bases[2],two);
    assert.equal(send.results.hold.hit.state.finished,false);
    scenario({side:1});
    scenario({side:1,outs:1});
    const change=scenario({...loaded,side:1,load:[19,22],bases:[null,null,null]});
    assert.notEqual(change.results.relief.out.state.field[0][0],pitch);
    scenario({side:0});
    const bat=scenario({side:0,atBat:[8,0]});
    assert.equal(bat.results.swing.walk.event.batterId, c.f==='softball'?pitch:field[0][9]);
    assert.equal(walkOff.results.swing.walk.event.batterId,catcher);
    if (c.f==='softball') {
      for(let i=0;i<8 && !seen.has('drag');i++) scenario({side:0,atBat:[i,0]});
      covered('drag');
    } else assert.ok(!seen.has('drag'));
    covered('patient contact slug swing send hold pitch around shift chase guardLines relief steal hitRun bunt pinch');
  }
});
