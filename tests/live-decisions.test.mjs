// Headless recordings only. No site, accounts, storage credentials or network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { createRequire } from 'node:module';
import { coachFixture, sports } from './fixtures/coach.cjs';
import { validateCoach } from '../site/assets/api.js';

const require = createRequire(import.meta.url);
const Coach = require('../backend/apps_script/Coach.gs');
const League = require('../backend/apps_script/League.gs');
const Reset = require('../backend/apps_script/WeekReset.gs');
const Storage = require('../backend/apps_script/Core.gs');
const clone = value => JSON.parse(JSON.stringify(value));
const invalid = { code:'VALIDATION' };
const nonce = n => n.toString(16).padStart(32,'0');
const batch = (c,entries) => ({stage:'call',step:'batch',syncId:c.game.syncId,entries});
const entry = (c,n,fields) => ({nonce:nonce(n),action:{stage:'call',index:c.game.calls.length,
  eventIndex:c.game.events.length,...fields}});
const choose = (c,n,fields) => entry(c,n,{step:'choose',optionId:c.game.pending.options[0].id,...fields});
const delegate = (c,n,fields) => entry(c,n,{step:'delegate',scope:'game',frequency:0,
  returnClose:false,plan:1,watch:false,...fields});

// Exercise the actual browser globals without require, the server seed or a DOM.
const browser = {};
for (const name of ['court','diamond','field','film','decisions']) {
  runInNewContext(readFileSync(new URL('../site/assets/live-'+name+'.js',import.meta.url),'utf8'),browser);
}
const local = (c,e) => clone(browser.LiveDecisions.advance(c,e));
const read = (f,view=Coach.project(f.world,f.state)) => validateCoach(view,f.league.sportKey,f.league.roster);

function start(sport) {
  const f=coachFixture(sport,{generatorVersion:4});
  Coach.apply(f.world,f.state,{stage:'pregame',step:'start',starterIds:f.state.gameDay.starterIds});
  return f;
}
function save(f,c,entries) {
  const cache={};
  League.validate(f.state,f.org,cache);
  const old=JSON.stringify(f.state), change=batch(c,entries);
  const next=Coach.append(cache.input,f.state,clone(change));
  assert.equal(JSON.stringify(f.state),old);
  const delta=Coach.delta(null,next,c.game.events.length,c.game.calls.length);
  assert.equal(delta.game.syncId,c.game.syncId);
  assert.deepEqual(delta.game.events.map(e=>e.syncNonce).filter(Boolean),entries.map(e=>e.nonce));
  const merged=read(f,{...c,stage:delta.stage,game:{...delta.game,
    events:c.game.events.concat(delta.game.events),calls:c.game.calls.concat(delta.game.calls)}});
  f.state=League.validate(clone(next),f.org);
  const full=read(f);
  assert.deepEqual(merged,full);
  return full;
}

for (const sport of sports) test(sport+' · browser choices, server batches and the posted result agree',()=>{
  const f=start(sport), raw=Coach.project(f.world,f.state);
  let saved=read(f,raw), current=saved, entries=[];
  assert.match(saved.game.syncId,/^[0-9a-f]{32}$/);
  assert.notEqual(saved.game.syncId,nonce(0));
  assert.doesNotMatch(JSON.stringify(raw),/"(?:seed|requestId|codeHash|tape|session)":/);
  assert.deepEqual(saved.players,raw.players);
  function queue(e) {
    const prior=JSON.stringify(current);
    const next=local(current,e);
    assert.equal(JSON.stringify(current),prior);
    assert.equal(next.game.segmentStart,current.game.events.length);
    assert.equal(next.game.events.at(-1).syncNonce,e.nonce);
    entries.push(e);
    current=next;
  }
  function flush() {
    saved=save(f,saved,entries);
    assert.deepEqual(read(f,current),saved);
    current=saved;
    entries=[];
  }
  for(let n=1;n<=8;n++)queue(choose(current,n,
    n===1 && /^(baseball|softball)$/.test(sport) ? {aim:[505,313]} : {}));
  queue(delegate(current,9,{frequency:75}));
  flush();
  assert.equal(saved.game.policy.frequency,75);
  queue(choose(current,10));
  queue(choose(current,11,{manual:true}));
  assert.equal(current.game.policy,null);
  const skipped=read(f,local(current,delegate(current,12)));
  queue(delegate(current,12,{watch:true}));
  flush();
  assert.equal(current.game.resumeNonce,nonce(12));
  queue(delegate(current,13,{watch:true}));
  queue(delegate(current,14));
  flush();
  assert.equal(current.stage,'finish');
  assert.equal(current.game.resumeNonce,null);
  // Chunk boundaries are observable for recovery. The underlying game is identical.
  const plays=c=>c.game.events.map(({syncNonce,...play})=>play);
  assert.deepEqual(plays(current),plays(skipped));
  assert.deepEqual(current.game.score,skipped.game.score);
  assert.deepEqual(current.game.calls,skipped.game.calls);
  assert.equal(f.state.poll.checkpoint,'forecast');
  const finish={stage:'finish',step:'finish'};
  Coach.apply(f.world,f.state,finish);
  assert.throws(()=>Coach.apply(f.world,f.state,finish),invalid);
  assert.equal(f.state.poll.checkpoint,'coach');
  League.validate(f.state,f.org);
  assert.deepEqual(read(f).game,current.game);
});

test('16 decisions are atomic and a stale or malformed entry never advances the game',()=>{
  const f=start('mens-basketball'), c=read(f);
  const original=clone(f.state), a=choose(c,1), b=choose(local(c,a),2);
  const entries=Array.from({length:16},(_,i)=>choose(c,i+1,{index:i,eventIndex:i}));
  const request=batch(c,entries);
  for(const change of [
    {...request,syncId:nonce(0)}, {...request,score:[100,0]}, batch(c,[]),
    batch(c,entries.concat(a)), batch(c,[{...a,nonce:'A'.repeat(32)}]),
    batch(c,[a,{...b,nonce:a.nonce}]), batch(c,[a,{...b,nonce:'1'}]),
    batch(c,[a,{...b,score:[100,0]}]), batch(c,[a,{...b,action:{...b.action,stage:'finish'}}]),
    batch(c,[a,choose(c,2)]), batch(c,[a,{...b,action:{...b.action,index:0}}]),
    batch(c,[a,{...b,action:{...b.action,step:'batch'}}]),
    batch(c,[a,{...b,action:{...b.action,film:[23]}}]),
    batch(c,[a,{...b,action:{...b.action,optionId:'a'.repeat(513)}}]),
    batch(c,[delegate(c,1)]), batch(c,[...entries.slice(0,8),
      delegate(c,9,{eventIndex:8,index:8,frequency:100})])
  ]) {
    assert.throws(()=>Coach.apply(f.world,f.state,change),invalid);
    assert.deepEqual(f.state,original);
  }
  Coach.apply(f.world,f.state,request);
  const saved=read(f);
  assert.equal(saved.game.calls.length,16);
  assert.throws(()=>Coach.apply(f.world,f.state,batch(saved,[choose(saved,1)])),invalid);
  assert.throws(()=>Coach.apply(f.world,f.state,request),invalid);
  assert.deepEqual(read(f),saved);
  f.state=Reset.resetFrom(f.state,f.org,'week7').league;
  Coach.apply(f.world,f.state,{stage:'pregame',step:'start',starterIds:c.starterIds});
  assert.notEqual(read(f).game.syncId,c.game.syncId);
  assert.throws(()=>Coach.apply(f.world,f.state,request),invalid);
});

test('earlier v3 saves keep their tape and accept single calls and synchronized choices',()=>{
  const f=start('football');
  delete f.state.coach.game.syncId;
  Coach.apply(f.world,f.state,choose(read(f),1).action);
  const prior=clone(f.state.coach.game), c=read(f);
  assert.equal(c.game.syncId,nonce(0));
  assert.equal(f.state.coach.game.syncId,undefined);
  const e=choose(c,2), next=save(f,c,[e]);
  assert.deepEqual(read(f,local(c,e)),next);
  assert.deepEqual(f.state.coach.game.tape[0],prior.tape[0]);
  Coach.apply(f.world,f.state,choose(next,3).action);
  assert.equal(read(f).game.calls.length,3);
  assert.equal(f.state.coach.game.syncId,undefined);
});

test('an already posted and reviewed recording without a sync id remains unchanged',()=>{
  const f=start('mens-soccer');
  delete f.state.coach.game.syncId;
  for(let n=1;n<=8;n++)Coach.apply(f.world,f.state,choose(read(f),n).action);
  Coach.apply(f.world,f.state,delegate(read(f),9).action);
  Coach.apply(f.world,f.state,{stage:'finish',step:'finish'});
  // The prior release stored personal indices. New submissions use the Film Room.
  delete f.state.coach.film;
  f.state.coach.review = {defend:0,reconsider:1};
  const archive=clone(f.state);
  f.state=League.validate(clone(archive),f.org);
  const complete=read(f);
  assert.equal(complete.stage,'complete');
  assert.equal(complete.game.syncId,nonce(0));
  assert.ok(complete.game.events.every(e=>!e.syncNonce));
  assert.deepEqual(f.state,archive);
});

test('oversized queues are rejected before waiting for the classroom lock',()=>{
  let attempts=0;
  const service=Storage.createService({lock:{tryLock(){attempts++;return false;}}});
  function send(entries) {
    return service.handleText(JSON.stringify({apiVersion:1,action:'student.league.coach',expectedVersion:10,
      requestId:'7d661ddb-a069-477a-994e-4891a2ce6d0f',accessCode:'fictional',
      change:{stage:'call',step:'batch',syncId:nonce(1),entries}}));
  }
  const items=Array.from({length:16},(_,i)=>({nonce:nonce(i+1),action:{stage:'call',step:'choose',
    optionId:'play-0',index:i,eventIndex:i}}));
  for(const queue of [[],items.concat(items[0]),[{nonce:nonce(1),action:'x'.repeat(8200)}]]) {
    assert.equal(send(queue).error.code,'VALIDATION');
  }
  assert.equal(attempts,0);
  assert.equal(send(items).error.code,'BUSY');
  assert.equal(attempts,1);
});
