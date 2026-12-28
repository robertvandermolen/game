// Inert component tests with a mock transport and no private model dependencies.
import {test} from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {ControllerElement,controllerHarness,controllerRecord,click} from "./fixtures/controller.mjs";
import {nextStep} from "../site/assets/next-step.js";
import {sports} from "./fixtures/tickets.cjs";
import {renderTrainingRoom,bindTrainingRoom,renderTrainingAnalysis} from "../site/assets/training-room.js";

const training=createRequire(import.meta.url)("../backend/apps_script/Training.gs");
const positions={basketball:["PG","SG","C"],soccer:["DEF","MID","FWD"],volleyball:["OH","MB","OPP"],football:["QB","RB","WR"]};
const teams=["student","visitor"].map(id=>({id,name:id+" <Team>",primaryColor:"#012345",secondaryColor:"#ffffff",logoId:"foxes"}));
function page(sport,count=0,plan=null) {
  const ids=positions[sport.replace(/^(mens|womens)-/,"")]||["P","C","IF"];
  const players=ids.map((position,i)=>{
    const metric=training.metric(training.key(sport,position));
    const points=[.25,.5,.25,.75].map((ratio,j)=>({label:"Trial "+j,x:j+5,y:metric.yUnit==="%"?ratio*100:ratio,
      detail:"Sample <data>",recent:j>=2,source:"assessment"}));
    const fit=globalThis.TrainingMath.fit(points);
    const games=Array.from({length:count},(_,j)=>{
      const level=j===0?i:3, x=level===0?0:7+j,y=level===0?null:0;
      const predicted=level===0?null:globalThis.TrainingMath.predict(fit,x,metric);
      return {label:"Game "+(j+1),level,effective:level,x,y,predicted,residual:level===0?null:y-predicted,extrapolated:false,
        detail:level===0?"Full rest. No appearance.":"Sample result",availability:"Available",recovery:"Recovering"};
    });
    const options=[0,1,2,3].map(n=>({range:n+" "+metric.xUnit,recovery:"Recovery "+n,impact:"Role "+n,availability:"Availability "+n}));
    return {id:"id"+i,name:"Name <"+i+">",position,metric,points,fit,observation:"Evidence <only>",games,options,availability:"Available"};
  });
  const roster=players.map(({id,name,position},i)=>({id,name,position,number:20+i}));
  const fixture=i=>({id:"fixture"+i,homeId:i===0?"visitor":"student",awayId:i===0?"student":"visitor",round:21+i});
  const next=count===2?null:{stage:"pregame",starterIds:roster.map(p=>p.id),teams,practiceMinutes:[0,0,0,60],
    gameId:fixture(count).id,preview:{teams,fixtures:[fixture(count)]}};
  const results=Array.from({length:count},(_,i)=>({gameId:fixture(i).id,teams,mode:i===0?"play":"simulate",
    game:{...fixture(i),homeScore:2,awayScore:1},record:{wins:9,losses:8+i}}));
  return {roster,sportKey:sport,trainingRoom:{players,results,next,plan}};
}

function mounted(league,view={},options={}) {
  const root=new ControllerElement({}),saves=[],recordings=[];
  let dispose;
  function redraw(){
    dispose?.();
    const html=renderTrainingRoom(league,view,options);
    assert.doesNotMatch(html,/NaN|undefined|Infinity|\[object Object\]| style="|<script|<only>|<Team>|<data>|<0>/);
    root.innerHTML=html;
    dispose=bindTrainingRoom(root,league,view,{...options,redraw,save:x=>saves.push(x),replay:x=>recordings.push(x)});
  }
  redraw();
  const find=selector=>root.querySelector(selector);
  const all=selector=>root.querySelectorAll(selector);
  const click=k=>find('[data-tr="'+k+'"]').trigger("click");
  const plot=k=>find('[data-tr-plot="'+k+'"]').trigger("click");
  const slider=i=>find("#tr-slider-"+i);
  const move=(i,v)=>{slider(i).value=v;slider(i).trigger("input");};
  return {root,saves,recordings,find,all,click,plot,move,slider,redraw,dispose:()=>dispose()};
}

for(const sport of sports) {
  test(sport+" · three contributors, evidence, residuals and one combined plan",()=>{
    const league=page(sport),ui=mounted(league);
    assert.equal(ui.all(".tr-card").length,3);
    assert.equal(ui.all("[data-player-id]").length,3);
    assert.equal(ui.all("[data-tr-control]").length,3);
    for(let i=0;i<3;i++){
      assert.equal(ui.slider(i).value,"2");
      for(let n=0;n<=3;n++){
        ui.move(i,n);
        assert.match(ui.all(".tr-projection")[i].textContent,new RegExp("Role "+n));
      }
      ui.move(i,i);ui.click("open/"+i);
      assert.ok(ui.find("dialog").open);
      assert.equal(ui.all("[data-tr-point]").length,4);
      assert.match(ui.find(".tr-host").textContent,/ŷ =/);
      for(const event of ["click","pointerenter","focus","keydown"]){
        ui.find('[data-tr-point="1"]').trigger(event,{key:"Enter"});
        assert.match(ui.find(".tr-detail").textContent,/Trial 1/);
      }
      ui.find('[data-tr-point="1"]').trigger("keydown",{key:"ArrowRight"});
      assert.match(ui.find(".tr-detail").textContent,/Trial 2/);
      ui.find('[data-tr-step="-1"]').trigger("click");
      ui.plot("line");assert.equal(ui.find(".tr-host").querySelector(".tr-line"),null);
      ui.plot("line");assert.ok(ui.find(".tr-host").querySelector(".tr-gap"));
      ui.plot("residual");assert.ok(ui.find(".tr-zero"));
      ui.plot("performance");assert.equal(ui.find(".tr-zero"),null);
      ui.click("close");assert.equal(ui.find("dialog").open,false);
      ui.all(".tr-mini")[i].querySelector(".tr-chart").trigger("click");
      assert.match(ui.find("#tr-name").textContent,new RegExp("Name <"+i+">"));
      ui.click("close");
      ui.redraw();assert.equal(ui.slider(i).value,String(i));
    }
    assert.deepEqual(ui.saves,[]);
    ui.click("plan");ui.click("plan");
    assert.deepEqual(ui.saves,[{stage:"pregame",step:"plan",gameId:"fixture0",levels:[0,1,2]}]);
    ui.dispose();
    const normal=mounted(league);
    normal.click("plan");assert.deepEqual(normal.saves[0].levels,[2,2,2]);normal.dispose();
  });
  test(sport+" · revisable plans, both pregame choices, finals and inspection",()=>{
    for(const count of [0,1])for(const step of ["start","simulate"]){
      const league=page(sport,count,[3,1,2]),ui=mounted(league);
      assert.ok(ui.find("[data-simulation]"));ui.click("edit");
      assert.equal(ui.slider(0).value,"3");ui.move(0,1);ui.click("cancel");
      ui.click(step);ui.click(step);
      assert.deepEqual(ui.saves,[{stage:"pregame",step,gameId:"fixture"+count,starterIds:league.trainingRoom.next.starterIds}]);
      ui.dispose();
      const preview=mounted(league,{},{readOnly:true});
      assert.equal(preview.find('[data-tr="edit"]'),null);
      assert.equal(preview.find('[data-tr="start"]'),null);
      preview.dispose();
    }
    const first=mounted(page(sport,1),{result:1});
    assert.match(first.root.textContent,/Final · Loss/);
    assert.match(first.root.textContent,/No appearance/);
    first.click("recording/fixture0");assert.deepEqual(first.recordings,["fixture0"]);
    first.click("continue");
    assert.match(first.root.textContent,/Keep Current Plan/);
    first.move(1,3);assert.match(first.root.textContent,/Confirm Workloads/);
    first.move(1,1);first.click("plan");assert.deepEqual(first.saves[0].levels,[0,1,2]);
    first.dispose();
    const report=mounted(page(sport,2),{},{readOnly:true,completedWeeks:{week13:true}});
    assert.ok(report.find('[data-week-complete="13"]'));
    assert.equal(report.all("input").length,0);
    assert.equal(report.all(".tr-new").length,5);
    report.click("open/0");report.plot("compare");
    assert.equal(report.all(".tr-updated").length,1);
    assert.match(report.find(".tr-detail").textContent,/Game 2/);
    assert.match(report.find(".tr-detail").textContent,/Actual0/);
    assert.equal(report.all("[data-tr-point]").length,5);
    assert.deepEqual(report.saves,[]);
    report.dispose();
  });
}
test("Undefined fits and missing opportunities never invent plotted values",()=>{
  const p=page("football",1).trainingRoom.players[0];
  for(const points of [[],p.points.slice(0,2),p.points.map(o=>({...o,x:3})),p.points.map(o=>({...o,y:0}))]){
    const item={...p,points,fit:globalThis.TrainingMath.fit(points)};
    for(const residual of [true,false]) {
      const html=renderTrainingAnalysis(item,{residual});
      assert.doesNotMatch(html,/NaN|Infinity|undefined|Game 1/);
      assert.match(html,/Too few|No variation/);
    }
  }
});

test("Busy and instructor views prevent submissions. A failed save redraw retains the local draft.",()=>{
  const league=page("football"),view={};
  const ui=mounted(league,view);
  ui.move(1,3);
  ui.click("plan");ui.move(0,0);
  assert.deepEqual(ui.saves[0].levels,[2,3,2]);
  ui.redraw();assert.equal(ui.slider(1).value,"3");
  ui.dispose();
  const busy=mounted(league,view,{blocked:true});
  busy.move(2,1);busy.click("plan");
  assert.deepEqual(busy.saves,[]);busy.dispose();
  const preview=mounted(league,{},{readOnly:true});
  assert.equal(preview.find('[data-tr="plan"]'),null);
  for(const i of [0,1,2])assert.equal(preview.slider(i).disabled,true);
  preview.click("open/1");preview.plot("residual");preview.click("close");
  assert.deepEqual(preview.saves,[]);preview.dispose();
});

function student(count=0,plan=null) {
  const sport="womens-basketball", r=controllerRecord("USD",sport);
  const done=Object.fromEntries(Array.from({length:12},(_,i)=>["week"+(i+1),true]));
  r.progression={currentWeek:count===2?null:"week13",completedWeeks:{...done,week13:count===2},
    availableWeeks:{week13:true},unlockedWeeks:{week13:true}};
  r.features.trainingRoom=true;
  r.league.complete=true;
  const room=page(sport,count,plan).trainingRoom;
  room.players.forEach((p,i)=>{p.id=r.league.roster[i].id;p.name=r.league.roster[i].name;});
  if(room.next)room.next.starterIds=room.players.map(p=>p.id);
  r.league.trainingRoom=room;
  return r;
}
test("Training Room and coached fixture routes require 12 completions and an independent unlock",()=>{
  for(let i=1;i<=14;i++){
    const r=student();
    if(i===13)r.progression.unlockedWeeks.week13=false;
    else if(i===14)r.progression.availableWeeks.week13=false;
    else r.progression.completedWeeks["week"+i]=false;
    const e=controllerHarness(r,390,{hash:"#/training-room"});
    assert.equal(e.location.hash,"#/home");
    assert.equal(e.root.querySelector('[data-assignment-week="13"]'),null);
    e.navigate("#/fixture-training");
    assert.equal(e.location.hash,"#/home");
    e.navigate("#/roster");
    assert.equal(e.root.querySelector('[data-route="training-room"]'),null);
    e.controller.dispose();
  }
});
test("Continue Week and My Team preserve the draft. Both confirmed plans and finals require acknowledgments",async()=>{
  let record=student(),pending;
  const changes=[];
  const e=controllerHarness(record,1100,{hash:"#/home",methods:{
    saveFixture(change){changes.push(change);return new Promise((resolve,reject)=>{pending={resolve,reject};});}
  }});
  Object.defineProperty(e.session,"record",{get:()=>structuredClone(record)});
  const find=s=>e.root.querySelector(s);
  const action=k=>find('[data-tr="'+k+'"]');
  const acknowledge=async r=>{record=r;pending.resolve();await new Promise(setImmediate);};
  assert.match(find('[data-assignment-week="13"]').textContent,/Running on Empty/);
  click(e,find("[data-continue]"));assert.equal(e.location.hash,"#/training-room");
  e.root.querySelectorAll('input[type="range"]').forEach((input,i)=>{input.value=String(i);input.trigger("input");});
  click(e,action("open/0"));click(e,action("close"));
  e.navigate("#/roster");click(e,find('[data-route="training-room"]'));
  assert.equal(changes.length,0);
  const button=action("plan");
  click(e,button);click(e,button);
  assert.equal(changes.length,1);
  assert.deepEqual([...changes[0].levels],[0,1,2]);
  assert.match(action("plan").textContent,/Confirming workloads/);
  assert.equal(action("simulate"),null);
  pending.reject(new Error("Interrupted"));await new Promise(setImmediate);
  assert.match(e.root.textContent,/Interrupted/);
  assert.equal(find("#tr-slider-0").value,"0");
  const plan=[0,1,2];
  for(let n=0;n<2;n++){
    if(n===1){
      assert.ok(find(".tr-first"));click(e,action("continue"));
      assert.match(action("plan").textContent,/Keep Current Plan/);
    }
    click(e,action("plan"));
    assert.equal(changes.at(-1).step,"plan");
    assert.deepEqual([...changes.at(-1).levels],plan);
    await acknowledge(student(n,plan));
    assert.ok(action("start"));assert.ok(action("simulate"));
    assert.equal(action("plan"),null);
    const sim=action("simulate");click(e,sim);click(e,sim);
    assert.match(action("simulate").textContent,/Simulating and recording/);
    assert.equal(find('[data-week-complete="13"]'),null);
    assert.equal(changes.at(-1).gameId,"fixture"+n);
    await acknowledge(student(n+1));
  }
  assert.deepEqual(changes.map(c=>c.step),["plan","plan","simulate","plan","simulate"]);
  assert.equal(e.document.activeElement,find('[data-week-complete="13"]'));
  assert.match(e.root.textContent,/Did the Rest Help/);
  assert.equal(nextStep(record).latest,13);
  e.navigate("#/home");assert.equal(find("[data-assignment-week]"),null);
  e.navigate("#/roster");click(e,find('[data-route="training-room"]'));
  assert.ok(find('[data-week-complete="13"]'));
  assert.equal(action("plan"),null);assert.equal(action("simulate"),null);
  e.controller.dispose();
  const active=student(1,plan);
  active.league.trainingRoom.next.game={};
  assert.equal(nextStep(active).task.page,"fixture-training");
});
