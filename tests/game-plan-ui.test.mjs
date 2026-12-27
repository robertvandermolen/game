// Nonplayable rendering, recorded film and mocked transport only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { setTimeout as wait } from "node:timers/promises";
import { ControllerElement, controllerHarness, controllerRecord, click } from "./fixtures/controller.mjs";
import { prepared, sports, Fixtures, kickoff, delegate, resume } from "./fixtures/game-plan.cjs";
import { createCoachSync } from "../site/assets/coach-sync.js";
import { renderGamePlan, bindGamePlan, responseWindows } from "../site/assets/game-plan.js";
import { paintTactic } from "../site/assets/game-plan-art.js";
import { playback } from "../site/assets/film-replay.js";
import { validateCoach } from "../site/assets/api.js";
import "../site/assets/live-decisions.js";

const require=createRequire(import.meta.url);
const skip=["StrategyModel","PracticeModel"].some(name=>
  !existsSync(new URL("../.local/deployment/"+name+".gs",import.meta.url)));
let raster;
try { raster=require("@napi-rs/canvas"); } catch (e) { if(e.code!=="MODULE_NOT_FOUND")throw e; }
function screen(league,view={},options={}) {
  const root=new ControllerElement({}),saves=[],recordings=[];
  let clear;
  const redraw=()=>{
    clear?.();
    const html=renderGamePlan(league,view,options);
    assert.doesNotMatch(html,/NaN|undefined|Infinity|\[object Object\]| style="/);
    root.innerHTML=html;
    clear=bindGamePlan(root,league,view,{...options,redraw,save:c=>saves.push(c),replay:id=>recordings.push(id)});
  };
  redraw();
  const find=s=>root.querySelector(s);
  const button=key=>find('[data-gp="'+key+'"]');
  const action=key=>button(key).trigger("click");
  const percent=n=>{const input=find("#gp-slider");input.value=100-n;input.trigger("input");};
  return {root,find,saves,recordings,action,button,percent,dispose:()=>clear()};
}

test("windows never overlap and use only the available observations",()=>{
  for(let n=0;n<=40;n++){
    const rows=Array.from({length:n},(_,i)=>i);
    const windows=responseWindows(rows), size=Math.min(Math.floor(n/2),10);
    if(!size){ assert.deepEqual(windows,[]);continue; }
    assert.equal(new Set(windows.flat()).size,size*2);
    assert.deepEqual(windows,[rows.slice(0,size),rows.slice(-size)]);
  }
});

function setup(){
  const record=controllerRecord("USD","womens-basketball"),{league}=record;
  const teams=["student","other"].map((id,i)=>({id,name:i?"South <West>":"Our Team",logoId:"foxes",
    primaryColor:"#145685",secondaryColor:"#bcd456",wins:3,losses:1,form:"W W L W"}));
  league.complete=true;
  league.gamePlan={results:[],summary:null,next:{
    sportKey:league.sportKey,stage:"pregame",gameId:"match-a",starterIds:[],date:"Season Day 100",round:17,
    home:1,teams,players:[[],[]],practiceMinutes:[20,20,20,0],strategy:{
      number:1,original:50,current:50,estimate:.7,matrix:[[.85,1.2],[1.1,.72]],breakIndex:null}
  }};
  const open={week10:true};
  const done={week10:false,...Object.fromEntries(Array.from({length:9},(_,i)=>["week"+(i+1),true]))};
  record.features.gamePlan=true;
  record.progression={availableWeeks:open,unlockedWeeks:open,completedWeeks:done,currentWeek:"week10"};
  return record;
}
test("Team Home, deep links, all nine prerequisites, save guard and retry feedback", async()=>{
  const record=setup();
  for(let i=1;i<=10;i++){
    const locked=structuredClone(record);
    if(i===10)locked.progression.availableWeeks.week10=false;
    else locked.progression.completedWeeks["week"+i]=false;
    const env=controllerHarness(locked,390,{hash:"#/game-plan"});
    assert.equal(env.location.hash,"#/home");
    assert.equal(env.root.querySelector(".gp"),null);env.controller.dispose();
  }
  const changes=[];
  let reject;
  const methods={saveFixture:change=>new Promise((_,r)=>{changes.push(change);reject=r;})};
  const env=controllerHarness(record,390,{hash:"#/home",methods});
  const find=s=>env.root.querySelector(s);
  assert.match(find('[data-assignment-week="10"]').textContent,/Pick Your Poison/);
  click(env,find("[data-continue]"));
  assert.equal(env.location.hash,"#/game-plan");
  const start=find('[data-gp="simulate"]');
  click(env,start);click(env,start);
  assert.equal(changes.length,1);
  assert.equal(changes[0].percent,50);
  assert.match(find('[data-gp="simulate"]').textContent,/Simulating to the break/);
  reject(new Error("Game paused"));
  await wait(2);
  assert.match(env.root.textContent,/Game paused/);
  assert.ok(!find('[data-gp="start"]').disabled);
  env.controller.dispose();
});

test("no invented trends in sparse games and no saves in inspection",()=>{
  const {league}=setup(),next=league.gamePlan.next;
  next.stage="break";
  next.mode="play";
  next.game={events:[{automatic:true,tacticAutomatic:false,tactic:[0,1,0]}],breakScore:[3,4]};
  const v=screen(league,{}, {readOnly:true});
  assert.equal(v.button("adjust"),null);assert.equal(v.button("stick"),null);
  assert.ok(v.find("#gp-slider").disabled);
  assert.match(v.root.textContent,/haven’t seen enough/);
  assert.match(v.root.textContent,/1 called by you/);
  assert.ok(!v.find(".gp-interval"));
  assert.deepEqual(v.saves,[]);v.dispose();
});

test("rounding preserves 100% across the two actual calls",()=>{
  const {league}=setup(),next=league.gamePlan.next;
  next.stage="break";
  next.mode="simulate";
  next.game={breakScore:[38,41],events:Array.from({length:40},(_,i)=>({
    automatic:true,tactic:[Number(i>=29),0,0]
  }))};
  const screenAtBreak=screen(league);
  assert.match(screenAtBreak.root.textContent,/29 · 73%/);
  assert.match(screenAtBreak.root.textContent,/11 · 27%/);
  screenAtBreak.dispose();
});

for(const sport of sports)test(sport+" · game plans, break clips, phases, report and optional handoff",{skip},async()=>{
  const {world,state,league}=prepared(sport);
  const read=()=>{
    const gamePlan=Fixtures.project10(world,state);
    if(gamePlan.next)gamePlan.next=validateCoach(gamePlan.next,sport,league.roster,true);
    return {...league,gamePlan};
  };
  const apply=change=>Fixtures.apply(world,state,change,10);
  const first=read(),opponent=first.gamePlan.next;
  const view=screen(first);
  assert.equal(view.root.querySelectorAll('input[type="range"]').length,1);
  assert.equal(view.find(".gp-matrix").querySelectorAll("td").length,4);
  assert.equal(view.root.querySelectorAll("canvas").length,2);
  assert.ok(view.find("[data-simulation]"));assert.ok(view.find("[data-stat-info]"));
  assert.ok(view.root.textContent.includes(opponent.teams[1].name));
  if(raster){
    const img=raster.createCanvas(640,352);
    paintTactic(img,opponent,false,75,.15);
    const a=img.toBuffer("image/png");
    paintTactic(img,opponent,false,75,.8);
    assert.ok(!img.toBuffer("image/png").equals(a));
    paintTactic(img,opponent,true,25,.15);
    assert.ok(!img.toBuffer("image/png").equals(a));
  }
  for(let i=0;i<=100;i+=5){
    view.percent(i);
    assert.deepEqual(view.root.querySelectorAll("[data-gp-value]").map(el=>el.textContent),[i+"%",(100-i)+"%"]);
  }
  view.percent(65);assert.deepEqual(view.saves,[]);
  view.action("simulate");view.action("start");
  assert.deepEqual(view.saves,[kickoff(opponent,"simulate",65)]);
  apply(view.saves[0]);view.dispose();
  const midway=read(),pause=midway.gamePlan.next,half=screen(midway);
  assert.equal(pause.stage,"break");
  assert.equal(half.root.querySelectorAll(".gp-interval").length,2);
  assert.ok(half.find("#gp-slider").disabled);
  const clips=half.root.querySelectorAll("[data-gp]").filter(node=>node.dataset.gp.startsWith("clip/"));
  assert.ok(clips.length>0 && clips.length<=2);
  for(const node of clips){
    const i=Number(node.dataset.gp.slice(5));
    assert.ok(pause.game.events[i].tactic);
    assert.ok([...playback(pause,i,i)].some(frame=>frame.before && frame.i===i));
  }
  half.action("adjust");half.percent(20);assert.deepEqual(half.saves,[]);
  half.action("resume");half.action("stick");
  assert.deepEqual(half.saves,[resume(pause,20)]);
  apply(half.saves[0]);half.dispose();
  const second=read(),after=screen(second);
  assert.match(after.root.textContent,/Game 1 final/);
  after.action("prepare");after.percent(0);after.action("start");
  assert.deepEqual(after.saves,[kickoff(second.gamePlan.next,"start",0)]);
  apply(after.saves[0]);after.dispose();
  const before=read().gamePlan.next;
  const disk=new Map(),browser=Object.assign(new EventTarget(),{
    navigator:{onLine:false},localStorage:{getItem:k=>disk.get(k)??null,setItem:(k,v)=>disk.set(k,v),removeItem:k=>disk.delete(k)}
  });
  const requests=[];
  const open=()=>createCoachSync({record:{league:read()},fixture:true,gamePlan:true,browser,redraw(){},
    session:{saveFixture:body=>{requests.push(body);apply(body);return {league:read()};}}});
  const channel=open();
  assert.ok(channel.play(delegate(before)));
  assert.equal(channel.coach.stage,"break");
  assert.equal(channel.status.state,"offline");channel.dispose();
  const restored=open();
  for(let i=0;i<60&&restored.loading;i++)await wait(3);
  assert.equal(restored.coach.stage,"break");
  browser.navigator.onLine=true;browser.dispatchEvent(new Event("online"));
  for(let i=0;i<60&&restored.pending;i++)await wait(3);
  assert.equal(requests.length,1);assert.equal(restored.status.state,"saved");
  restored.dispose();
  const s=read(),break2=screen(s);
  break2.action("stick");break2.action("stick");
  assert.deepEqual(break2.saves,[resume(s.gamePlan.next,0)]);apply(break2.saves[0]);break2.dispose();
  apply(delegate(read().gamePlan.next));apply({stage:"finish",step:"finish"});
  const result=read(),final=screen(result,{}, {completedWeeks:{week10:true}});
  assert.ok(final.find('[data-week-complete="10"]'));
  assert.equal(final.root.querySelectorAll(".gp-result").length,2);
  assert.ok(!final.find("input"));assert.ok(!final.find("[data-simulation]"));
  assert.match(final.root.textContent,/Adjusted plan/);assert.match(final.root.textContent,/Kept the plan/);
  final.dispose();
  const inspect=screen(result,{}, {readOnly:true});
  const id=result.gamePlan.results[1].gameId;
  inspect.action("recording/"+id);
  assert.deepEqual(inspect.recordings,[id]);assert.deepEqual(inspect.saves,[]);
  inspect.dispose();
});
