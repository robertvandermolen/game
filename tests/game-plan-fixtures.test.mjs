// Nonplayable season integration. Exercise the real sport engines and the
// browser's optimistic batch path without a live account or a game server.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {gzipSync} from 'node:zlib';
import {prepared,sports,kickoff,resume,delegate,finish} from './fixtures/game-plan.cjs';
const require=createRequire(import.meta.url);
const Decisions=require('../site/assets/live-decisions.js');
const Tactics=require('../site/assets/tactics.js');
const Engine=require('../backend/apps_script/Continuous.gs');
const Poll=require('../backend/apps_script/Poll.gs');
const path=new URL('../backend/apps_script/Fixtures.gs',import.meta.url);
// Replace only the two restricted inputs. Use actual player form, matrix,
// stochastics, official season posts and historical data throughout.
const scope={require:createRequire(path),PracticeCore:{ready:p=>!!p?.plan,effects:()=>({})},
  ContinuousCoach:{...Engine,strategy:(input,n)=>({matrix:Tactics.matrix(input),estimate:n===1?.76:.37})}};
runInNewContext(readFileSync(path,'utf8'),scope);
const F=scope.FixtureCore;
const bad={code:'VALIDATION'};
const clone=x=>JSON.parse(JSON.stringify(x));
const phase={'mens-basketball':/^2nd half/,'womens-basketball':/^Q3/,football:/^Q3/,
  baseball:/^Top 5/,softball:/^Top 4/,soccer:/^4[5-9]:/,volleyball:/^Set 3/};
const series=rows=>rows.flatMap((e,i)=>e.tactic?[[i,...e.tactic,e.tacticAutomatic??e.automatic]]:[]);
const compressed=x=>gzipSync(JSON.stringify(x)).length;

for (const sport of sports) test(sport+' · two coaching breaks in each mode order, archived evidence and recovery',()=>{
  const {world,state:original}=prepared(sport,{},F);
  const prior=clone(F.project(world,original));
  const initial=clone(original);
  assert.ok(F.complete(original));
  assert.equal(F.has10(original),false);
  const before=clone(F.project10(world,original));
  assert.deepEqual(clone(original),initial,'reading the first scout does not create a game');
  const restart=clone(initial);
  const game=kickoff(before.next,'start',75);
  for(const change of [game,{...game,percent:undefined},{...game,percent:53},{...game,percent:-5},
    {...game,percent:105},{...game,percent:'50'},{...game,step:'draft'},{...game,mode:'play'},
    {...game,gameId:'stale'},{...game,starterIds:game.starterIds.slice().reverse()}]) {
    assert.throws(()=>F.apply(world,restart,change,change===game?9:10),bad);
  }
  assert.deepEqual(restart,initial);
  let baseline;
  for (const modes of [['simulate','simulate'],['start','start'],['simulate','start'],['start','simulate']]) {
    let state=clone(initial);
    const save=change=>F.apply(world,state,change,10);
    const read=()=>clone(F.project10(world,state));
    const checkpoint=()=>{
      const saved=clone(state);
      state=clone(saved);
      F.validate(world,state);
      const projected=read();
      assert.deepEqual(state,saved,'validation and refresh are read-only');
      assert.deepEqual(clone(F.project(world,state)),prior);
      assert.deepEqual(clone(F.through9(state)),initial);
      return projected;
    };
    function batch(coach,action,digit) {
      const input={};
      F.validate(world,state,input);
      const entry={action,nonce:digit.repeat(32)};
      const predicted=Decisions.advance(coach,entry);
      const request={stage:'call',step:'batch',syncId:coach.game.syncId,entries:[entry]};
      if (predicted.stage==='break') {
        const overflow={action:delegate(predicted),nonce:'f'.repeat(32)};
        assert.throws(()=>F.append(input.fixtureInput,state,{...request,entries:[entry,overflow]}),bad);
      }
      state=F.append(input.fixtureInput,state,request);
      const after=read().next;
      assert.deepEqual(after,predicted,'optimistic and server-committed projections agree');
      const delta=clone(F.delta(world,state,coach.game.events.length,coach.game.calls.length));
      assert.equal(delta.stage,predicted.stage);
      assert.deepEqual(delta.game.events,predicted.game.events.slice(coach.game.events.length));
      assert.throws(()=>F.append(input.fixtureInput,state,request),bad);
      return after;
    }
    const mixed=modes[0]!==modes[1];
    for(const [i,step] of modes.entries()) {
      const opening=i?100:70,adjustment=i?0:70;
      const next=read().next, action=kickoff(next,step,opening);
      assert.equal(next.stage,'pregame');
      assert.equal(next.strategy.number,i+1);
      assert.equal(next.minimumCalls,0);
      assert.equal(next.game,null);
      assert.equal(next.preview.fixtures.filter(g=>[g.homeId,g.awayId].includes('student')).length,1);
      save(action);
      assert.throws(()=>save(action),bad);
      if(step==='start') {
        const live=read().next;
        assert.equal(live.stage,'call');
        assert.equal(live.game.calls.length,0);
        if (mixed) {
          const personal={stage:'call',step:'choose',optionId:'play-0',eventIndex:0,index:0};
          const one=batch(live,personal,'a');
          assert.equal(one.game.calls.length,1);
          batch(one,delegate(one),'b');
        } else save(delegate(live));
      }
      const pause=checkpoint().next;
      assert.ok(F.has10(state));
      assert.equal(pause.stage,'break');
      assert.equal(pause.mode,step==='start'?'play':'simulate');
      assert.equal(pause.game.atBreak,true);
      assert.equal(pause.game.finished,false);
      assert.equal(pause.strategy.original,opening);
      assert.equal(pause.strategy.current,opening);
      assert.equal(pause.strategy.breakIndex,null);
      assert.deepEqual(pause.strategy.matrix,next.strategy.matrix);
      assert.equal(pause.strategy.estimate,next.strategy.estimate);
      const family=sport.replace(/^(mens|womens)-/,'');
      assert.match(pause.game.pending.event.period,phase[sport]||phase[family]);
      if(family==='volleyball')assert.equal(pause.game.breakScore.reduce((a,b)=>a+b),2);
      else assert.deepEqual(pause.game.breakScore,pause.game.score);
      const first=series(pause.game.events);
      assert.ok(first.length>0);
      for (const invalid of [finish,delegate(pause),resume(pause,63),resume({gameId:'other'},50),
        {...resume(pause,50),mode:'simulate'},kickoff(pause,'simulate',opening)]) {
        assert.throws(()=>save(invalid),bad);
        assert.deepEqual(read().next,pause);
      }
      const change=resume(pause,adjustment);
      save(change);
      assert.throws(()=>save(change),bad);
      if (step==='start') {
        const after=checkpoint().next;
        assert.equal(after.stage,'call');
        assert.equal(after.game.atBreak,false);
        assert.equal(after.strategy.current,adjustment);
        assert.deepEqual(after.game.events,pause.game.events);
        if(mixed)batch(after,delegate(after),'c');
        else save(delegate(after));
        const end=read().next;
        assert.equal(end.stage,'finish');
        assert.equal(end.game.calls.length,mixed?1:0);
        save(finish);
        assert.throws(()=>save(finish),bad);
        const replay=clone(F.replay(world,state,next.gameId));
        assert.deepEqual(replay.game,end.game);
        assert.deepEqual(replay.strategy,end.strategy);
      } else assert.throws(()=>F.replay(world,state,next.gameId),bad);
      const result=checkpoint().results[i], evidence=result.strategy;
      assert.equal(evidence.original,opening);
      assert.equal(evidence.current,adjustment);
      assert.equal(evidence.breakIndex,pause.game.events.length);
      assert.deepEqual(evidence.score,pause.game.breakScore);
      assert.deepEqual(evidence.before,first);
      assert.ok(evidence.after.length>0);
      if (i===1) {
        assert.ok(evidence.before.every(([,a,,,auto])=>!auto || a===0));
        assert.ok(evidence.after.every(([,a,,,auto])=>!auto || a===1));
      }
      const poll=Poll.project(world,F.poll(state),state.coach.history.concat(F.history(state)));
      assert.equal(poll.completedGames,13+i);
      assert.equal(poll.games.filter(g=>g.id===next.gameId).length,1);
      assert.equal(poll.throughRound,next.round);
      assert.equal(poll.editions.at(-1).round,next.round);
      assert.equal(F.complete10(state),i===1);
    }
    const done=checkpoint();
    assert.equal(done.next,null);
    assert.equal(done.summary,true);
    assert.equal(done.results.length,2);
    assert.equal(new Set(state.fixtures.finals.map(r=>r.gameId)).size,4);
    assert.throws(()=>save(game),bad);
    assert.doesNotMatch(JSON.stringify(done),/"(?:seed|archive|policy|formFor|personality|recordings|effects|votes)":/);
    // Under identical server draws, total delegation and quick simulation
    // should agree event for event, including the official player totals.
    const observed=done.results.map(({game,strategy})=>({game,strategy}));
    if (!baseline) {
      baseline=observed;
      console.log(sport,'two reports (gzip bytes)',compressed(observed.map(r=>r.strategy)));
    } else if (!mixed) assert.deepEqual(observed,baseline);
    const malformed=clone(state);
    malformed.fixtures.finals[2].strategy.after[0][0]=0;
    assert.throws(()=>F.validate(world,malformed),bad);
    F.clear10(state);
    assert.deepEqual(clone(state),initial);
  }
});
