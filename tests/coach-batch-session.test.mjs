// Real session and storage dispatch with an in-memory row and no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { ApiError, createSession, validateCoach } from '../site/assets/api.js';
import { coachFixture } from './fixtures/coach.cjs';

const require = createRequire(import.meta.url);
const decisions = require('../site/assets/live-decisions.js');
const runtime = { LeagueCore:require('../backend/apps_script/League.gs'), Week2Core:require('../backend/apps_script/Week2.gs') };
runInNewContext(readFileSync(new URL('../backend/apps_script/Core.gs',import.meta.url),'utf8'), runtime);
const Storage = runtime.SportsStorage;
const {state:league, org} = coachFixture('baseball', {generatorVersion:4});
const at = '2026-12-26T15:00:00Z', accessCode = 'fictional-session';
const hash = x => createHash('sha256').update(x).digest('hex');
const clone = value => JSON.parse(JSON.stringify(value));
const token = i => i.toString(16).padStart(32,'0');
const uncertain = {code:'TRANSPORT',uncertain:true};

async function fixture() {
  const organization = {...org,organizationId:randomUUID(),createdAt:at,creationStatus:'created'};
  const row = {gameId:'league-001', codeHash:hash(accessCode), enabled:true, rowIndex:2,
    state:Storage.normalizeState({league:clone(league),sport:org.sport,organization,version:17,updatedAt:at,receipts:[]})};
  const weeks = {week1:true,week2:true,week3:true,week4:true,week5:true,week6:true,week7:true};
  let held = false;
  const storage = Storage.createService({
    hash, newId:randomUUID, now:()=>at, isConfigured:()=>held, flush(){assert.ok(held);},
    readFeatureState:()=>({featureVersion:1,features:{},weeks,receipts:[]}),
    lock:{tryLock(){assert.ok(!held); return held=true;},releaseLock(){held=false;}},
    repository:{
      readAll(){assert.ok(held); return [clone(row)];},
      writeState(old,next){assert.ok(held); assert.equal(old.gameId,row.gameId); row.state=clone(next);}
    }
  });
  const f = {row,weeks,requests:[],answers:[],intercept:null};
  f.open = async () => {
    const session = createSession({
      makeRequest:(action,fields)=>({apiVersion:1,action,requestId:randomUUID(),...fields}),
      send(request){
        const result=clone(storage.handleText(JSON.stringify(request)));
        assert.equal(held,false);
        if (!result.ok) throw new ApiError(result.error.code,result.error.message);
        if (['batch','review'].includes(request.change?.step)) {
          f.requests.push(clone(request));
          f.answers.push(clone(result.data));
          f.intercept?.(result.data);
        }
        return result.data;
      }
    });
    await session.login(accessCode);
    return session;
  };
  f.session=await f.open();
  const {starterIds}=f.session.record.league.coach;
  await f.session.saveCoach({stage:'pregame',step:'start',starterIds});
  return f;
}

const handoff = (scope='unit',frequency=0,watch=false) =>
  ({step:'delegate',scope,plan:1,watch,frequency,returnClose:false});
const choose = {step:'choose',optionId:'play-0'};
function batch(record, steps, firstNonce=1) {
  let coach=record.league.coach;
  const entries=steps.map((step,i)=>{
    const game=coach.game;
    const action={stage:'call',index:game.calls.length,eventIndex:game.events.length,...step};
    const entry={action,nonce:token(i+firstNonce)};
    coach=decisions.advance(coach,entry);
    return entry;
  });
  const change={stage:'call',step:'batch',syncId:coach.game.syncId,entries};
  return {change, predicted:validateCoach(coach,org.sport,record.league.roster)};
}

test('one revision confirms mixed calls, end markers and assistant policy, including a full 16-entry batch', async()=>{
  const f=await fixture(), s=f.session, initial=s.record;
  const first=initial.league.coach.home===0 ? {...choose,aim:[377,393]} : choose;
  const steps=[first,handoff(),...Array(13).fill(choose),handoff('game',50)];
  const {change,predicted}=batch(initial,steps);
  const saved=await s.saveCoach(change), game=saved.league.coach.game;
  assert.equal(saved.version,initial.version+1);
  assert.deepEqual(saved.league.coach,predicted);
  assert.equal(f.answers[0].coachUpdate.delta.game.calls.length,14);
  assert.equal(game.calls.length,14);
  assert.deepEqual(game.events.filter(e=>e.syncNonce).map(e=>e.syncNonce),change.entries.map(e=>e.nonce));
  assert.equal(game.policy.frequency,50);
  assert.equal(game.activePlan,1);
  const missing=clone(saved.league.coach);
  delete missing.game.policy;
  assert.throws(()=>validateCoach(missing,org.sport,saved.league.roster),uncertain);
  assert.deepEqual(await s.refresh(),saved);
  const next=batch(saved,[choose,{...choose,manual:true},handoff('game',0,true)],100);
  const watched=await s.saveCoach(next.change);
  assert.deepEqual(watched.league.coach,next.predicted);
  assert.equal(watched.league.coach.game.policy,null);
  assert.equal(watched.league.coach.game.resume,true);
  assert.equal(watched.league.coach.game.resumeNonce,next.change.entries.at(-1).nonce);
  const altered=clone(watched.league.coach);
  altered.game.resumeNonce=token(500);
  assert.throws(()=>validateCoach(altered,org.sport,watched.league.roster),uncertain);
  assert.deepEqual(await s.refresh(),watched);
  const finish=batch(watched,[handoff('game')],200);
  const done=await s.saveCoach(finish.change);
  assert.equal(done.league.coach.stage,'finish');
  assert.deepEqual(done.league.coach,finish.predicted);
  assert.equal(f.answers.at(-1).coachUpdate.delta.game.calls.length,0);
  assert.deepEqual(await s.refresh(),done);
});

test('lost Schedule Practice response retries the exact receipt and completes once', async()=>{
  const f=await fixture(), s=f.session;
  await s.saveCoach(batch(s.record,[...Array(8).fill(choose),handoff('game')]).change);
  const before=await s.saveCoach({stage:'finish',step:'finish'});
  const action=require('./fixtures/film.cjs').practice(before.league.coach.film);
  f.intercept=()=>{throw new ApiError('TRANSPORT','Interrupted',{uncertain:true});};
  await assert.rejects(s.saveCoach(action),uncertain);
  assert.equal(s.hasPendingSave,true);
  assert.equal(s.record.progression.completedWeeks.week7,false);
  const committed=clone(f.row.state);
  f.intercept=null;
  const saved=await s.retry();
  assert.deepEqual(f.requests.at(-1),f.requests.at(-2));
  assert.deepEqual(f.row.state,committed);
  assert.equal(saved.progression.completedWeeks.week7,true);
  assert.equal(saved.league.coach.review.emphasisId,action.emphasisId);
  assert.equal(saved.version,before.version+1);
  assert.deepEqual(await s.refresh(),saved);
});

test('invalid offsets, stale identity and repeated markers fail without confirming any calls', async()=>{
  const f=await fixture(), s=f.session, before=s.record;
  const {change}=batch(before,[choose,choose]);
  for (const mutation of [
    x=>x.syncId=token(200), x=>x.entries=[], x=>x.entries=Array(17).fill(x.entries[0]),
    x=>x.entries[1].action.index++, x=>x.entries[0].action.eventIndex++, x=>x.entries[1].action.eventIndex=0,
    x=>x.entries[1].nonce='A'.repeat(32), x=>x.entries[1].nonce=x.entries[0].nonce
  ]) {
    const altered=clone(change);
    mutation(altered);
    await assert.rejects(s.saveCoach(altered),e=>['VALIDATION','CONFLICT'].includes(e.code));
    assert.equal(s.hasPendingSave,false);
  }
  // Increasing but wrong offsets can only be checked by resolving earlier actions.
  const wrong=clone(change);
  wrong.entries[1].action.eventIndex++;
  await assert.rejects(s.saveCoach(wrong),{code:'VALIDATION'});
  assert.equal(f.row.state.version,before.version);
  assert.deepEqual(s.record,before);
  const saved=await s.saveCoach(change);
  const reused=batch(saved,[choose],50).change;
  reused.entries[0].nonce=change.entries[0].nonce;
  await assert.rejects(s.saveCoach(reused),{code:'VALIDATION'});
  assert.deepEqual(await s.refresh(),saved);
});

test('malformed appends and bad receipt evidence remain pending until the exact request is verified', async()=>{
  const f=await fixture(), s=f.session, before=s.record;
  const {change,predicted}=batch(before,[choose,choose,handoff()]);
  f.intercept=data=>{data.coachUpdate.delta.game.calls.pop();};
  await assert.rejects(s.saveCoach(change),uncertain);
  const committed=clone(f.row.state);
  change.entries[0].nonce=token(99);
  for(const mutate of [
    g=>g.syncId=token(88), g=>g.events[0].syncNonce=token(88),
    g=>delete g.events.at(-1).syncNonce, g=>g.events[1].syncNonce=g.events[0].syncNonce,
    g=>[g.events[0].syncNonce,g.events[1].syncNonce]=[g.events[1].syncNonce,g.events[0].syncNonce],
    g=>g.events[0].aim=[441,393]
  ]){
    f.intercept=data=>mutate(data.record.league.coach.game);
    await assert.rejects(s.retry(),uncertain);
    assert.equal(s.hasPendingSave,true);
    assert.deepEqual(s.record,before);
  }
  f.intercept=null;
  const restored=await s.retry();
  assert.equal(s.hasPendingSave,false);
  assert.deepEqual(restored.league.coach,predicted);
  for(const retry of f.requests.slice(1)) assert.deepEqual(retry,f.requests[0]);
  assert.ok(f.answers.slice(1).every(a=>a.replayed));
  assert.deepEqual(f.row.state,committed);
});

test('a lost receipt can return newer calls from another tab or a newly relocked projection', async()=>{
  const f=await fixture(), s=f.session, second=await f.open(), before=s.record;
  const first=batch(before,[choose,handoff()]);
  f.intercept=()=>{throw new ApiError('TRANSPORT','Lost confirmation',{uncertain:true});};
  await Promise.all([assert.rejects(s.saveCoach(first.change),uncertain),
    assert.rejects(s.saveCoach(first.change),{code:'BUSY'})]);
  await assert.rejects(s.saveCoach(first.change),{code:'PENDING'});
  f.intercept=null;
  await assert.rejects(second.saveCoach(first.change),{code:'CONFLICT'});
  assert.equal(second.hasPendingSave,false);
  const checkpoint=await second.refresh();
  const next=batch(checkpoint,[choose,choose],20);
  const newer=await second.saveCoach(next.change);
  assert.deepEqual(await s.retry(),newer);
  assert.equal(newer.version,before.version+2);
  const last=batch(newer,[choose],30);
  f.intercept=()=>{throw new ApiError('TRANSPORT','Lost confirmation',{uncertain:true});};
  await assert.rejects(s.saveCoach(last.change),uncertain);
  f.intercept=null;
  f.weeks.week7=false;
  const hidden=await s.retry();
  assert.equal(hidden.features.coach,false);
  assert.equal(hidden.league.coach,undefined);
  assert.equal(s.hasPendingSave,false);
  f.weeks.week7=true;
  assert.deepEqual((await s.refresh()).league.coach,last.predicted);
});

test('full fallback on changed flags, original single choices and optional projection fields', async()=>{
  const f=await fixture(), s=f.session;
  const single=await s.saveCoach({...choose,stage:'call',index:0,eventIndex:0});
  assert.equal(single.league.coach.game.events[0].syncNonce,undefined);
  const raw=clone(single.league.coach), validate=c=>validateCoach(c,org.sport,single.league.roster);
  delete raw.game.syncId;
  delete raw.game.policy;
  delete raw.game.resumeNonce;
  assert.equal(validate(raw).game.syncId,undefined);
  const {change,predicted}=batch(single,[choose,choose]);
  f.weeks.week3=false;
  const full=await s.saveCoach(change);
  assert.ok(f.answers[0].record && !f.answers[0].replayed);
  assert.equal(full.league.season,undefined);
  assert.deepEqual(full.league.coach,predicted);
  for (const mutate of [
    g=>g.syncId='bad', g=>g.policy={scope:'unit'}, g=>g.events[1].syncNonce='A'.repeat(32),
    g=>g.resumeNonce=token(2), g=>g.events[1].callIndex=null
  ]) {
    const altered=clone(full.league.coach);
    mutate(altered.game);
    assert.throws(()=>validate(altered),uncertain);
  }
});
