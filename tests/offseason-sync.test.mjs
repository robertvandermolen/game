import test from "node:test";
import assert from "node:assert/strict";
import { createOffseasonQueue } from "../site/assets/playoff-sync.js";

const first = ["a",null,null];
const filled = ["a","b","c"];
const changed = ["x","b","c"];
const conflict = {code:"CONFLICT"};
function fixture() {
  const storage = new Map(), writes = [], errors = [];
  const browser = {localStorage:{
    getItem:k=>storage.get(k)??null, setItem:(k,v)=>storage.set(k,v), removeItem:k=>storage.delete(k)
  }};
  const slots = ["a","b","c"].map((id,i)=>({players:[{id,salary:50000},{id:"xyz"[i],salary:90000}]}));
  const m = {version:1,slots,budget:200000,confirmed:false,picks:[null,null,null]};
  const current = {version:40,league:{leagueId:"fictional",offseason:m}};
  const session = {saveOffseason:change=>new Promise((resolve,reject)=>{
    const post = (withBoard = true) => {
      m.picks = change.picks.slice();
      m.confirmed = change.step === "confirm";
      if (m.confirmed && withBoard) current.league.boardReports = {meeting4:{brief:{bank:{}}}};
      current.version++;
      resolve(structuredClone(current));
    };
    writes.push({change,post,reject});
  })};
  return {writes,errors,current,storage,
    open:() => createOffseasonQueue(session,structuredClone(current),err=>errors.push(err),browser)};
}

test("Rapid edits coalesce, restore the latest unsent draft after a reload, and never cache a confirmation",async () => {
  const {open,writes,storage,current} = fixture();
  const q = open();
  const responses = [q.save(first),q.save(filled),q.flush(),q.save(changed)];
  assert.equal(writes.length,1);
  assert.deepEqual(writes[0].change,{step:"save",picks:filled});
  assert.deepEqual(JSON.parse([...storage.values()][0]),{version:40,stage:1,picks:changed,sending:filled});
  q.dispose();
  writes[0].post();
  await Promise.all(responses);
  const recovered = open();
  assert.deepEqual(recovered.picks,changed);
  const restoring = recovered.flush();
  assert.equal(writes[1].change.step,"save");
  writes[1].post();
  await restoring;
  assert.equal(storage.size,0);
  assert.equal(current.league.offseason.confirmed,false);
  recovered.dispose();
});

test("The single final action waits for active drafts, includes later changes and verifies the board is ready",async () => {
  const {open,writes,storage,current} = fixture();
  const q = open();
  const work = [q.save(first),q.flush(),q.save(filled),q.save(changed),q.finalize(changed)];
  assert.equal(writes.length,1);
  await assert.rejects(q.finalize(changed),conflict);
  writes[0].post();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(writes.length,2);
  assert.deepEqual(writes[1].change,{step:"confirm",picks:changed});
  writes[1].post();
  await Promise.all(work);
  assert.ok(current.league.boardReports.meeting4.brief.bank);
  assert.deepEqual(current.league.offseason.picks,changed);
  assert.equal(current.league.offseason.confirmed,true);
  assert.equal(storage.size,0);
  q.dispose();
});

test("An offline draft can retry after reconnect, a lost final response cannot submit itself",async () => {
  const {open,writes,errors,storage} = fixture();
  const q = open();
  const progress = Promise.allSettled([q.save(changed),q.flush()]);
  writes[0].reject(new Error("Disconnected"));
  const results = await progress;
  assert.equal(errors.length,1);
  assert.ok(results.every(r=>r.status==="rejected"));
  const retry = open();
  assert.deepEqual(retry.picks,changed);
  const final = retry.finalize(changed);
  writes[1].reject(new Error("Interrupted"));
  await assert.rejects(final,/Interrupted/);
  retry.dispose();
  const fresh = open();
  const post = fresh.flush();
  assert.deepEqual(writes[2].change,{step:"save",picks:changed});
  writes[2].post();
  await post;
  assert.equal(storage.size,0);
  fresh.dispose();
});

test("A changed game version or an unaffordable local selection cannot restore stale offers",async () => {
  const {open,storage,writes,current} = fixture();
  const q = open();
  const waiting = q.save(first);
  q.dispose();
  await waiting;
  current.version++;
  const afterReset = open();
  assert.deepEqual(afterReset.picks,[null,null,null]);
  assert.equal(storage.size,0);
  afterReset.dispose();
  for (const picks of [["x","y",null],["x","other",null],["x"],"x"]) {
    storage.set("sm400.offseason.1.fictional",JSON.stringify({stage:1,version:current.version,picks}));
    const restored = open();
    assert.equal(restored.pending,false);
    restored.dispose();
    assert.equal(storage.size,0);
  }
  assert.equal(writes.length,0);
});

test("A second tab cannot overwrite pending offers or accept a missing final evidence bank",async () => {
  const {open,writes,errors} = fixture();
  const firstTab = open(), secondTab = open();
  const waiting = firstTab.save(changed);
  await assert.rejects(secondTab.save(filled),conflict);
  assert.equal(errors[0].code,"CONFLICT");
  const result = firstTab.finalize(changed);
  writes[0].post(false);
  await assert.rejects(result,conflict);
  firstTab.dispose();
  secondTab.dispose();
  await waiting;
});
