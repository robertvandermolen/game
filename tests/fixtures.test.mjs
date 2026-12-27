// Nonplayable fixture tests. An isolated VM supplies a fixed practice input.
// No private generator or remote services are needed for these checks.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {gzipSync} from 'node:zlib';
import {validateCoach,validatePoll,validateGameDay} from '../site/assets/api.js';
import {posted,schedule,sports} from './fixtures/film.cjs';
import {save,pick} from './fixtures/meetings.cjs';
const require=createRequire(import.meta.url);
const League=require('../backend/apps_script/League.gs');
const Film=require('../site/assets/live-film.js');
const Decisions=require('../site/assets/live-decisions.js');
const Day=require('../backend/apps_script/GameDay.gs');
const Poll=require('../backend/apps_script/Poll.gs');
const Engine=require('../backend/apps_script/Continuous.gs');
const url=new URL('../backend/apps_script/Fixtures.gs',import.meta.url);
const mode={basketball:['handle','shot','defend'],volleyball:['attack','set','block'],
  soccer:['save','finish','pass'],football:['throw','tackle','run'],diamond:['bat','pitch','field']};
const clone=x=>JSON.parse(JSON.stringify(x));
const bad={code:'VALIDATION'};
const bytes=x=>gzipSync(JSON.stringify(x)).toString('base64').length;
function moduleFor(long=false, onStart) {
  const source=readFileSync(url,'utf8');
  const scope={require:createRequire(url),ContinuousCoach:{...Engine,start(input) {
    onStart?.(input);
    return Engine.start(input);
  }},PracticeCore:{
    ready:p=>!!p?.plan,
    effects:(world,state,minutes)=>Object.fromEntries(world.roster.map(p=>[p.id,
      Object.fromEntries(state.practice.archive.map(({proposal},i)=>[proposal.mode,minutes[i]/60]))]))
  }};
  // Stress all 30 rounds without giving the deployed game any additional
  // access. The actual assignment and report always end after two games.
  runInNewContext(long ? source.replace('const allowance = () => WINDOW;', 'const allowance = () => 14;') : source,scope);
  return scope.FixtureCore;
}
const F=moduleFor();
const finish={stage:'finish',step:'finish'};
const delegate=(g,fields={})=>({stage:'call',step:'delegate',index:g.calls.length,eventIndex:g.events.length,
  frequency:0,returnClose:false,scope:'game',plan:0,watch:false,...fields});
const choice=g=>({stage:'call',step:'choose',index:g.calls.length,eventIndex:g.events.length,optionId:g.pending.options[0].id});
const begin=(next,step)=>({stage:'pregame',step,starterIds:next.starterIds,gameId:next.gameId});
function ready(sport) {
  const f=schedule(posted(sport));
  save(f,8,pick(save(f,8).bank),true);
  const modes=mode[sport.replace(/^(mens|womens)-/,'')] || mode.diamond;
  f.state.practice={plan:[25,20,0,15],archive:modes.map(mode=>({proposal:{mode,players:f.world.roster}}))};
  return f;
}
function verifyFilm(c) {
  const f=Film.open({...c,usageAdjustment:c.plan?.applies?c.plan:null});
  f.replay(c.game.opening,read=>{
    f.start(read); f.stop();
    if(f.s.scene.ceremony){f.run(0,read); f.stop();}
  })();
  for(const e of c.game.events){
    f.aim(e.aim);
    if(!e.automatic) {
      const options=c.game.calls[e.callIndex].options;
      for(const [i,opt] of options.entries()) if(!opt.display)assert.equal(opt.chance,f.s.scene.choices[i].p);
    }
    f.replay(e.film,read=>{f.run(e.choice,read);f.stop();})();
    assert.deepEqual(f.s.board.slice(0,2),e.score);
    assert.deepEqual(f.deltas(),e.deltas);
  }
  assert.equal(f.s.mode,'end');
}
for(const sport of sports) test(sport+' · all four mode orders, choice sync, immutable results and replay',()=>{
  const {state:initial,world}=ready(sport);
  const starts=[];
  const F=moduleFor(false,input=>{
    const actual=clone(input.players.map(side=>side.map(p=>p.form)));
    const neutral=clone(F.formFor(input,{}));
    assert.notDeepEqual(actual[0],neutral[0]);
    assert.deepEqual(actual[1],neutral[1]);
    starts.push(actual);
  });
  for(const both of [['start','start'],['simulate','simulate'],['start','simulate'],['simulate','start']]) {
    const priorStarts=starts.length;
    let state=clone(initial);
    const submit=action=>{state=F.apply(world,state,action);};
    const read=()=>clone(F.project(world,state));
    const check=v=>validateCoach(v,sport,world.roster,true);
    const recordings=[];
    for(const [i,step] of both.entries()) {
      const next=check(read().next), action=begin(next,step);
      assert.equal(next.stage,'pregame');
      assert.equal(next.minimumCalls,0);
      assert.equal(next.preview.fixtures.filter(g=>[g.homeId,g.awayId].includes('student')).length,1);
      assert.equal(read().next.preview.fixtures.find(g=>g.id===next.gameId).status,'scheduled');
      const invalid=next.starterIds.map(()=>next.starterIds[0]);
      assert.throws(()=>submit({...action,starterIds:invalid}),bad);
      assert.throws(()=>submit({...action,gameId:'another'}),bad);
      assert.throws(()=>submit({...action,score:[10,0]}),bad);
      submit(begin(next,'draft'));
      assert.deepEqual(check(read().next),next);
      assert.equal(starts.length,priorStarts+i);
      submit(action);
      assert.equal(starts.length,priorStarts+i+1);
      // The chosen practice inputs enter both paths once at kickoff. For the
      // identical first fixture even the transient game form must match.
      if(!i)assert.deepEqual(starts.at(-1),starts[0]);
      if (step==='start') {
        assert.deepEqual(clone(state.fixtures.active.form),starts.at(-1));
        assert.throws(()=>submit(begin(next,'simulate')),bad);
        assert.throws(()=>submit(finish),bad);
        const opening=check(read().next), g=opening.game;
        assert.equal(g.calls.length,0);
        // Queue a personal decision or a watched handoff immediately. A
        // matching server append must preserve public film and Compare.
        const entry={action:i?choice(g):delegate(g,{watch:true}),nonce:'c'.repeat(32)};
        const preview=check(Decisions.advance(opening,entry));
        const request={stage:'call',step:'batch',syncId:g.syncId,entries:[entry]};
        const cache={};
        F.validate(world,state,cache);
        state=F.append(cache.fixtureInput,state,request);
        const after=check(read().next);
        assert.deepEqual(after.game.events,preview.game.events);
        assert.deepEqual(after.game.pending,preview.game.pending);
        assert.equal(after.game.calls.length,i);
        assert.throws(()=>F.append(cache.fixtureInput,state,request),bad);
        const partial=clone(state);
        state=clone(partial);
        F.validate(world,state);
        assert.deepEqual(check(read().next),after);
        const delta=F.delta(world,state,0,0);
        assert.deepEqual(clone(delta.game.events),read().next.game.events);
        submit(delegate(after.game,{plan:i}));
        const final=check(read().next);
        assert.equal(final.stage,'finish');
        assert.equal(final.game.calls.length,i);
        recordings.push(final);
        submit(finish);
        assert.throws(()=>submit(finish),bad);
      } else assert.throws(()=>F.replay(world,state,next.gameId),bad);
      assert.throws(()=>submit(action),bad);
      state=clone(state);
      F.validate(world,state);
      assert.equal(F.complete(state),i===1);
      const now=read();
      assert.equal(now.results.length,i+1);
      assert.deepEqual(now.results[i].minutes,next.practiceMinutes);
      assert.equal(now.results[i].gameId,next.gameId);
      const p=F.poll(state),history=state.coach.history.concat(F.history(state));
      const detail=validatePoll(Poll.project(world,p,history),sport,require('../backend/apps_script/Season.gs').project(state.season,world));
      const day=validateGameDay(Day.project(world,p,state.gameDay,{history}),detail,world.roster);
      assert.equal(detail.completedGames,11+i);
      assert.equal(day.history.length,4+i);
      assert.equal(detail.games.filter(g=>g.id===next.gameId).length,1);
      assert.deepEqual(detail.games.find(g=>g.id===next.gameId).homeScore,now.results[i].game.homeScore);
      state.practice.plan=i?[0,0,0,60]:[0,0,60,0];
      assert.deepEqual(read().results,now.results);
      assert.deepEqual(read().summary,now.summary);
      assert.equal(starts.length,priorStarts+i+1);
    }
    assert.equal(read().next,null);
    assert.equal(read().summary.beforeGames,10);
    assert.equal(read().summary.afterGames,2);
    assert.equal(new Set(read().summary.metrics.map(m=>m.proposalIndex)).size,3);
    assert.ok(read().summary.metrics.every(m=>m.before.d>0&&m.after.d>0&&m.players.every(p=>p.before.d>0&&p.after.d>0)));
    for(const original of recordings) {
      const film=check(clone(F.replay(world,state,original.gameId)));
      assert.equal(film.stage,'complete');
      assert.deepEqual(film.game,original.game);
      verifyFilm(film);
    }
    for(const k of ['coach','gameDay','season','poll','boardReports'])
      assert.deepEqual(state[k],initial[k]);
    assert.doesNotMatch(JSON.stringify(read()),/"(?:seed|cursor|archive|effects|recordings|votes|gameSeed)":/);
  }
});
test('Full 30-round ledger · signed fixtures, byes, separately loaded recordings and frozen Week 9 report',()=>{
  const f=ready('football'), state=f.state, world=f.world, future=moduleFor(true);
  const recordings={}, sizes=[];
  let snapshot;
  for(let i=0;i<14;i++) {
    const before=future.project(world,state);
    const expected=before.next.preview.fixtures;
    const next=before.next;
    if(i===2) {
      assert.equal(expected.filter(g=>g.round<next.round).length,2);
      assert.throws(()=>F.apply(world,state,begin(next,'start')),bad);
    }
    future.apply(world,state,begin(next,'start'));
    future.apply(world,state,delegate(future.project(world,state).next.game));
    future.apply(world,state,finish);
    const films=state.fixtures.recordings;
    recordings[next.gameId]=films[next.gameId];
    films[next.gameId]={format:'fixture-film-v1'};
    future.validate(world,state);
    if(i===1)snapshot=clone(state.fixtures.summary);
    if(i>=1)assert.deepEqual(clone(state.fixtures.summary),snapshot);
    sizes.push(bytes(state));
  }
  const p=future.poll(state), view=Poll.project(world,p);
  assert.equal(view.throughRound,30);
  assert.equal(view.completedGames,24);
  assert.equal(view.schedule.filter(g=>g.status==='final').length,60);
  assert.equal(view.editions.length,22);
  assert.equal(future.project(world,state).next,null);
  for(const [id,game] of Object.entries(recordings)) {
    state.fixtures.recordings[id]=game;
    assert.equal(future.replay(world,state,id).game.events.length,game.tape.length);
    state.fixtures.recordings[id]={format:'fixture-film-v1'};
  }
  const sizesFilm=Object.values(recordings).map(bytes);
  assert.ok(sizes.every(n=>n<3200000));
  console.log('football 14 fixtures · encoded account bytes',sizes[0],sizes[1],sizes.at(-1),
    'film min / max',Math.min(...sizesFilm),Math.max(...sizesFilm));
});
