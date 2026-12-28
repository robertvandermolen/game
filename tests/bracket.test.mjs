import {test} from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {createPlayoffQueue} from "../site/assets/playoff-sync.js";
import {nextStep} from "../site/assets/next-step.js";
import {routeAllowed} from "../site/assets/management.js";
import {renderFrontOffice} from "../site/assets/navigation.js";

const require=createRequire(import.meta.url);
const B=globalThis.BracketCore;
const P=require("../backend/apps_script/Playoffs.gs");
const field={sportKey:"football",regions:["a","b","c","d"].map(r=>[1,2,3].map(n=>r+n))};
function start() {
  return {version:1,stage:0,picks:Array(11).fill(null),results:[],versions:[],field};
}
function fill(p,side=()=>0) {
  let picks=p.picks.slice();
  for(let i=0;i<11;i++) if(!picks[i]) picks=B.choose({...p,picks},i,B.pair(field,picks,i)[side(i)]);
  return {...p,picks};
}
function finish(p,side) {
  const results=p.results.slice(), versions=p.versions.concat([p.picks]);
  const stage=p.stage+1;
  for(let i=results.length;i<B.starts[stage];i++) results.push({
    winner:B.pair(field,p.picks,i)[side],scores:side?[21,28]:[28,21],extra:"",pick:p.picks[i]
  });
  return {...p,stage,versions,results,picks:B.advance(field,p.picks,results)};
}
const save=(p,picks,more={})=>P.apply(null,{playoffs:p},{step:"save",stage:p.stage,picks,...more}).playoffs;
test("four misses with no invalid picks keep the bye seeds, semifinals and championship locked",()=>{
  const p=finish(fill(start()),1);
  assert.equal(p.picks.filter(Boolean).length,11);
  assert.equal(p.results.filter(r=>r.pick===r.winner).length,0);
  for(let i=0;i<11;i++) {
    assert.equal(B.frozen(p,i),i>=4);
    const revised=p.picks.slice();
    revised[i]=null;
    assert.throws(()=>save(p,revised),{code:"VALIDATION"});
  }
  const altered=structuredClone(p);
  altered.versions[0][10]="c1";
  assert.equal(B.valid(altered),false);
});
test("a cascading upset clears only its path, and a surviving purple pick freezes at the next simulation",()=>{
  const initial=fill(start(),i=>i===4 ? 1 : 0);
  const p=finish(initial,1);
  assert.deepEqual(p.picks.slice(4),[null,"b1","c1","d1",null,"c1",null]);
  const draft=save(p,fill(p).picks);
  assert.equal(B.frozen(draft,8),false);
  const edited=save(draft,B.choose(draft,4,"a3"));
  assert.deepEqual(edited.picks.slice(4),["a3","b1","c1","d1",null,"c1",null]);
  const submitted=finish(fill(edited,i=>i===8?1:0),0);
  assert.equal(B.frozen(submitted,8),true);
  assert.equal(B.frozen(submitted,10),true);
  const invalid=submitted.picks.slice();
  invalid[8]="a1";invalid[10]="a1";
  assert.throws(()=>save(submitted,invalid),{code:"VALIDATION"});
});
test("all saved versions count only unplayed decisions, with no retrospective credit",()=>{
  let p=start();
  for(let i=0;i<4;i++) p=finish(fill(p),0);
  assert.ok(P.complete(p));
  assert.deepEqual(B.recap(p).versions.map(v=>v.correct),[11,7,3,1]);
  p=finish(fill(start(),()=>1),0);
  for(let j=0;j<3;j++) p=finish(fill(p),0);
  const recap=B.recap(p);
  assert.equal(recap.original,0);
  assert.equal(recap.updated,7);
  assert.equal(recap.delta,7);
  assert.deepEqual(recap.versions.map(v=>v.correct),[0,7,3,1]);
  assert.throws(()=>save(p,p.picks),{code:"VALIDATION"});
  assert.ok(P.complete(p));
});
function queueFixture() {
  const items=new Map(),writes=[],failures=[];
  const browser={localStorage:{getItem:k=>items.get(k)??null,setItem:(k,v)=>items.set(k,v),removeItem:k=>items.delete(k)}};
  let r={version:80,league:{leagueId:"fixture",playoffs:start()}};
  const session={savePlayoffs:change=>new Promise((resolve,reject)=>{
    const next=()=>{
      const p=r.league.playoffs;
      const draft=save(p,change.picks,change.sources ? {sources:change.sources}:{});
      r={...r,version:r.version+1,league:{...r.league,playoffs:change.step==="simulate"?finish(draft,0):draft}};
      resolve(r);
    };
    writes.push({next,change,reject});
  })};
  return {items,writes,failures,open:()=>createPlayoffQueue(session,r,e=>failures.push(e),browser),state:()=>r.league.playoffs};
}
test("slow saves combine rapid edits, restore a newer draft after lost response and submit just one round",async()=>{
  const {open,writes,items,state}=queueFixture();
  const q=open(), full=fill(start());
  const first=q.save(full.picks);
  const mid=q.flush();
  const revised=B.choose(full,0,"a3");
  const second=q.save(revised);
  assert.equal(writes.length,1);
  assert.equal(items.size,1);
  q.dispose();
  writes[0].next();
  await Promise.all([first,second,mid]);
  const resumed=open();
  assert.deepEqual(resumed.picks,revised);
  const run=resumed.simulate(revised);
  await assert.rejects(resumed.simulate(revised),{code:"CONFLICT"});
  writes[1].next(); await run;
  assert.deepEqual(state().versions[0],revised);
  assert.equal(writes.length,2);
  assert.equal(items.size,0);
});
test("rapid early edits can remove a projected opponent in the same draft batch",async()=>{
  const {open,writes,state}=queueFixture();
  const q=open(), full=fill(start(),i=>i===4||i===8 ? 1 : 0);
  const first=q.save(full.picks);
  const revised=B.choose(full,0,"a3");
  assert.equal(revised[4],null);
  assert.equal(revised[8],"b1");
  assert.throws(()=>save(start(),revised),{code:"VALIDATION"});
  const last=q.save(revised);
  const mid=q.flush();
  writes[0].next();
  await Promise.all([first,last,mid]);
  assert.deepEqual(state().picks,revised);
  assert.equal(writes.length,1);
});
test("a pending simulation waits for the active save and includes every newer click",async()=>{
  const {open,writes,state}=queueFixture();
  const q=open(), full=fill(start());
  const partial=q.save(B.choose(start(),0,"a2")), mid=q.flush();
  const pending=q.save(full.picks), round=q.simulate(full.picks);
  assert.equal(writes.length,1);
  writes[0].next();await mid;
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(writes[1].change.step,"simulate");
  writes[1].next();
  await Promise.all([partial,pending,round]);
  assert.deepEqual(state().versions,[full.picks]);
});
test("Front Office and Team Home respect the independent gate and all thirteen prerequisites",()=>{
  const league={complete:true,playoffs:start()};
  const features={playoffs:true};
  const completedWeeks=Object.fromEntries(Array.from({length:13},(_,i)=>["week"+(i+1),true]));
  const progression={currentWeek:"week14",completedWeeks,availableWeeks:{week14:true},unlockedWeeks:{week14:true}};
  const record={league,features,progression};
  const allowed=page=>routeAllowed({page},features,league,progression);
  assert.equal(nextStep(record).task.page,"playoffs");
  assert.match(renderFrontOffice(allowed,league,null),/data-route="playoffs"/);
  for(const key in completedWeeks) {
    completedWeeks[key]=false;
    assert.equal(allowed("playoffs"),false);
    completedWeeks[key]=true;
  }
  progression.availableWeeks.week14=false;
  assert.doesNotMatch(renderFrontOffice(allowed,league,null),/data-route="playoffs"/);
  progression.currentWeek=null;
  assert.equal(nextStep(record).task,null);
});
