// Inert DOM and transport doubles. No game host, network or student data.
import {test} from "node:test";
import assert from "node:assert/strict";
import {ControllerElement} from "./fixtures/controller.mjs";
import {sports} from "./fixtures/tickets.cjs";
import {playoffView, renderPlayoffs} from "../site/assets/playoffs.js";

const B = globalThis.BracketCore;
function field(sportKey) {
  const ids = ["one","second","student","four","five","six","seven","eight","nine","ten","eleven","twelve"];
  const teams = Object.fromEntries(ids.map((id,i) => [id,{
    id, seed:i%3+1, name:"Team <"+id+">", short:id, logoId:"foxes", primaryColor:"#0d2c6c", secondaryColor:"#61aee1",
    rec:"12–12", recent:"WWLWL", meetings:{student:"W 2–0"}, stats:[3,12,i,0,5,3,null], samples:["5 games"]
  }]));
  const metrics = ["form","scored","allowed","a","b","c","legacy"].map((id,i) =>
    ({id,label:id,decimals:0,dir:i === 2 ? -1 : 1,help:"Formula for "+id,suffix:""}));
  return {sportKey,teams,metrics,remaining:6,fixtures:[],standings:ids.slice(0,5),tiebreak:"Recorded order",
    regions:[0,3,6,9].map(i => ids.slice(i,i+3))};
}
function empty(sport) {
  return {field:field(sport),stage:0,picks:Array(11).fill(null),versions:[],results:[]};
}
function fill(s,which) {
  for (let i = 0; i < 11; i++) if (!s.picks[i]) {
    s.picks = B.choose(s,i,B.pair(s.field,s.picks,i)[which(i)]);
  }
}
function post(s,win) {
  const end = B.starts[s.stage+1];
  s.versions.push(s.picks.slice());
  for (let i=s.results.length;i<end;i++) {
    const side = win(i);
    const winner = B.pair(s.field,s.picks,i)[side];
    s.results.push({winner,pick:s.picks[i],scores:side ? [2,3] : [3,2],extra:""});
  }
  s.stage++;
  s.picks = B.advance(s.field,s.picks,s.results);
  s.recap = B.recap(s);
  assert.ok(B.valid(s));
}
const record = playoffs => ({league:{playoffs},progression:{completedWeeks:{week14:playoffs.stage === 4}}});
function mount(state, options = {}) {
  const root = new ControllerElement({});
  const saves=[], simulations=[];
  const dispose=renderPlayoffs(root,record(state),{loadSvg:async () => '<svg viewBox="0 0 1 1"></svg>',
    save:picks=>saves.push(picks), simulate:picks=>simulations.push(picks),...options});
  const find = selector=>root.querySelector(selector), all=selector=>root.querySelectorAll(selector);
  const dialog=find("dialog"), button=id=>find('[data-po="'+id+'"]');
  const click = (id,scope=root)=>scope.querySelector('[data-po="'+id+'"]').trigger("click");
  return {root,dialog,click,find,all,button,saves,simulations,dispose};
}

for (const sport of sports) {
  test(sport+" · run-in, all 11 picks, four one-click rounds and version recap",async () => {
    const s = empty(sport);
    let finished = 0;
    const pre=mount({stage:-1,preview:s.field},{finish:()=>finished++});
    assert.match(pre.root.textContent,/Finish Regular Season/);
    assert.doesNotMatch(pre.root.textContent,/Play Game|Simulate Game/i);
    await pre.click("finish");
    assert.equal(finished,1);
    pre.dispose();
    const ui = mount(s,{reveal:true});
    assert.match(ui.dialog.textContent,/made the playoffs/);
    ui.click("close");
    assert.equal(ui.all(".po-active").length,4);
    assert.equal(ui.all(".po-pending").length,7);
    ui.click("match/10");
    assert.match(ui.dialog.textContent,/Waiting for a pick/);
    ui.click("close");
    for (let i=0; i<11; i++) {
      await ui.click("match/"+i);
      assert.ok(ui.dialog.open);
      assert.match(ui.dialog.textContent,/Deeper comparison/);
      assert.match(ui.dialog.textContent,/Unavailable/);
      assert.ok(ui.dialog.querySelector("[data-stat-help]"));
      if (!i) {
        const row=ui.dialog.querySelectorAll(".po-stat")[2];
        assert.equal(row.querySelector(".po-mint").textContent,"1");
      }
      await ui.click("pick/"+i+"/0");
      assert.equal(ui.dialog.open,false);
      assert.equal(ui.saves.at(-1).filter(Boolean).length,i+1);
    }
    assert.deepEqual(s.picks,Array(11).fill(null),"projection unchanged by local choices");
    assert.equal(ui.all('[data-po="simulate"]').length,1);
    await ui.click("simulate");
    assert.deepEqual(ui.simulations,[ui.saves.at(-1)]);
    s.picks=ui.saves.at(-1);
    ui.dispose();
    for(let j=0;j<4;j++) {
      post(s,()=>0);
      const restored = mount(structuredClone(s),{reveal:true});
      assert.equal(restored.all(".po-result").length,[4,4,2,1][j]);
      assert.equal(restored.all(".po-match.po-hit").length,[4,8,10,11][j]);
      assert.doesNotMatch(restored.root.textContent,/Play Game|Simulate Game|Local preview|No saves/i);
      if(j<3) {
        assert.match(restored.dialog.textContent,/Perfect round!/);
        assert.ok(restored.dialog.querySelector(".po-burst"));
        assert.ok(restored.dialog.querySelector(".po-go-win"));
        await restored.click("simulate",restored.dialog);
        assert.deepEqual(restored.simulations,[s.picks]);
      } else {
        assert.match(restored.root.textContent,/WEEK 14 COMPLETE/);
        assert.match(restored.dialog.textContent,/You called it!/);
        await restored.click("recap",restored.dialog);
        assert.match(restored.dialog.textContent,/Original pick.*Final pick/s);
        const versions = restored.all(".po-version");
        assert.equal(versions.length,4);
        for (const [i,n] of [11,7,3,1].entries()) {
          assert.match(versions[i].textContent,new RegExp(n+"/"+n+" · 100.0%"));
          assert.equal(versions[i].querySelectorAll(".po-version-row").length,n+1);
        }
      }
      restored.dispose();
    }
  });
}

test("second-listed winner is first in prose, including tied soccer scores decided on penalties",()=>{
  const s=empty("womens-soccer");
  fill(s,()=>0);
  post(s,()=>1);
  const v=playoffView(record(s));
  assert.match(v.panel("match",0),/student beat second 3–2/);
  s.results[0].scores=[1,1];
  s.results[0].extra=" on penalties (5–4)";
  assert.ok(B.valid(s));
  assert.match(v.panel("match",0),/student beat second 1–1 on penalties \(5–4\)/);
  assert.match(v.panel("results"),/student win on penalties \(5–4\)/);
  assert.match(v.panel("results"),/No replacements needed/);
  assert.match(v.panel("results"),/Simulate Next Round/);
  assert.match(v.main(),/student win on penalties/);
  assert.equal((v.main().match(/po-match po-miss/g)||[]).length,4);
});

test("gold replacements, pending cascades, editable purple and subsequent locks survive remounts",async()=>{
  const s=empty("football");
  fill(s,i=>i===4 ? 1 : 0);
  post(s,i=>i===0 ? 1 : 0);
  assert.deepEqual(s.picks.map((id,i)=>id===null ? i : -1).filter(i=>i!==-1),[4,8,10]);
  let ui=mount(s);
  assert.equal(ui.all(".po-fix").length,1);
  assert.equal(ui.all(".po-pending").length,2);
  assert.match(ui.root.textContent,/3 replacements left/);
  await ui.click("match/4");
  assert.match(ui.dialog.textContent,/second were eliminated/);
  await ui.click("pick/4/1");
  assert.equal(ui.all(".po-revised").length,1);
  s.picks=ui.saves[0];
  ui.dispose();
  ui=mount(s);
  assert.match(ui.root.textContent,/Changed this round · 1/);
  await ui.click("match/4");
  await ui.click("pick/4/0");
  assert.equal(ui.saves[0][4],"one");
  await ui.click("match/5");
  assert.equal(ui.dialog.querySelector(".po-choices"),null);
  assert.match(ui.dialog.textContent,/Locked/);
  s.picks=ui.saves[0];
  ui.dispose();
  fill(s,()=>0);
  post(s,()=>0);
  ui=mount(s);
  assert.equal(ui.all(".po-revised").length,0);
  assert.equal(ui.all(".po-frozen").length,3);
  assert.match(ui.root.textContent,/7 correct/);
  await ui.click("versions");
  assert.equal(ui.all(".po-version").length,2);
  ui.dispose();
});

test("read-only inspection never offers mutations or leaks markup into the page",async()=>{
  const s=empty("softball");
  const pre=playoffView(record({stage:-1,preview:s.field}),{readOnly:true});
  assert.doesNotMatch(pre.main(),/data-po="finish"/);
  s.field.teams.student.short='<img src=x onerror="bad">';
  fill(s,()=>1);
  post(s,()=>0);
  const v=playoffView(record(s),{readOnly:true});
  const html=[v.main(),v.panel("results"),v.panel("versions"),v.panel("match",4),v.panel("match",1)].join("");
  assert.doesNotMatch(html,/data-po="(?:simulate|pick|finish)|<img|<student>|<script| style=|undefined|Infinity|NaN/);
  assert.match(html,/&lt;img/);
  const ui=mount(s,{readOnly:true});
  await ui.click("match/4");
  assert.ok(ui.dialog.querySelector(".po-deep"));
  assert.deepEqual([ui.saves,ui.simulations],[[],[]]);
  ui.dispose();
});

test("slow background saves do not block the next pick and failure marks a save unconfirmed",async()=>{
  const s=empty("baseball");
  let resolve, reject;
  const pending = new Promise((yes,no)=>{resolve=yes;reject=no;});
  const ui=mount(s,{save:()=>pending});
  ui.click("match/0");
  const first=ui.click("pick/0/0");
  assert.ok(ui.find(".working-notice"));
  await ui.click("match/1");
  assert.ok(ui.dialog.open);
  assert.ok(ui.dialog.querySelector(".working-notice"));
  const second=ui.click("pick/1/1");
  assert.match(ui.root.textContent,/2 \/ 11 picks/);
  reject(new Error("No response"));
  await Promise.all([first,second]);
  assert.match(ui.root.textContent,/Save unconfirmed/);
  assert.equal(ui.find(".working-notice"),null);
  ui.dispose();
  fill(s,()=>0);
  let calls=0;
  const sim=mount(s,{simulate:()=>new Promise(yes=>{calls++;resolve=yes;})});
  const request=sim.click("simulate");
  assert.match(sim.button("simulate").textContent,/Simulating round/);
  await sim.click("simulate");
  assert.equal(calls,1);
  resolve();
  await request;
  assert.equal(sim.button("simulate").disabled,false);
  sim.dispose();
});

test("restoring an interrupted draft shows progress and keeps the team comparison available",async()=>{
  const s=empty("womens-volleyball");
  s.picks=B.choose(s,0,"student");
  let resolve;
  const restoring=new Promise(yes=>{resolve=yes;});
  const ui=mount(s,{restoring});
  assert.ok(ui.find(".working-notice"));
  assert.match(ui.root.textContent,/1 \/ 11 picks/);
  await ui.click("match/1");
  assert.ok(ui.dialog.open);
  assert.ok(ui.dialog.querySelector(".working-notice"));
  resolve();
  await restoring;
  assert.equal(ui.find(".working-notice"),null);
  assert.equal(ui.saves.length,0);
  ui.dispose();
});
