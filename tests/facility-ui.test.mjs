// Nonplayable interface checks. No application, account or transport.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { ControllerElement } from "./fixtures/controller.mjs";
import { posted,schedule,sports } from "./fixtures/film.cjs";
import { renderFacility, bindFacility, facilitySaved, setupIssue, compatible } from "../site/assets/facility.js";
import { practiceCamera } from "../site/assets/facility-motion.js";
const require=createRequire(import.meta.url);
const Practice=require("../backend/apps_script/Practice.gs"), Fixtures=require("../backend/apps_script/Fixtures.gs");
const skip=!existsSync(new URL("../.local/deployment/PracticeModel.gs",import.meta.url));
let canvas;
try {canvas=require("@napi-rs/canvas");} catch (error) {if(error.code!=="MODULE_NOT_FOUND")throw error;}

function controller(league,view={},options={}) {
  const root=new ControllerElement({}),calls=[],play=[],replay=[];
  let clear;
  const redraw=()=>{
    clear?.();
    const html=renderFacility(league,view,options);
    assert.doesNotMatch(html,/NaN|undefined|Infinity|\[object Object\]/);
    assert.doesNotMatch(html,/ style="/);
    root.innerHTML=html;
    clear=bindFacility(root,league,view,{redraw,...options,save:c=>calls.push(c),play:()=>play.push(true),replay:id=>replay.push(id)});
  };
  redraw();
  const find=str=>root.querySelector(str);
  const button=key=>find('[data-pf="'+key+'"]');
  const action=key=>button(key).trigger("click");
  const field=(key,value)=>{
    const control=find('[data-pf-field="'+key+'"]');
    control.value=value;control.trigger("change");
  };
  const range=(key,value)=>{
    const control=find('[data-pf-time="'+key+'"]');
    control.value=value;control.trigger("input");
  };
  return {root,view,calls,play,replay,button,action,find,field,range,redraw,dispose:()=>clear?.()};
}

test("practice setup rejects only impossible groups and pools only matched designs",()=>{
  const item={players:[{id:"A",group:0},{id:"B",group:1}]};
  const setup={method:"manual",players:["A","B"],comparison:[],conditions:[0,1],proposalId:"p0"};
  assert.match(setupIssue(item,setup),/each group/);
  assert.equal(setupIssue(item,{...setup,comparison:["B"]}),"");
  assert.equal(setupIssue(item,{...setup,method:"matched",players:["A"]}),"");
  assert.ok(setupIssue(item,{...setup,method:"random",players:["A"]}));
  assert.ok(setupIssue(item,{...setup,method:"existing",players:["A"]}));
  const a={setup,groups:[["A"],["B"]]};
  assert.equal(compatible(a,a),true);
  assert.equal(compatible(a,{setup,groups:[["B"],["A"]]}),false);
  assert.equal(compatible(a,{...a,setup:{...setup,conditions:[1,0]}}),false);
  const prior={...a,setup:{...setup,method:"previous"}};
  assert.equal(compatible(prior,prior),false);
});

for (const sport of sports) test(sport+" · staff, evidence, sessions, game day, final and report",{skip},()=>{
  const {world,state,league}=schedule(posted(sport));
  const project=()=>({...league,practice:Practice.project(world,state),fixtures:Fixtures.project(world,state)});
  const l=project(),p=l.practice.proposals.find(a=>a.players.length>=2);
  const u=controller(l);
  assert.equal(u.root.querySelectorAll(".pf-proposal").length,3);
  u.action("evidence/"+p.id);assert.ok(u.root.textContent.includes(p.claim));
  assert.match(u.find("[data-pf-width]").style.width,/^[0-9.]+%$/);
  u.field("compare","timeline");u.field("condition","1");u.field("metric","b");
  assert.ok(u.find(".pf-chart").textContent.includes("Block 1"));
  u.field("player",p.players[0].id);assert.equal(u.find(".pf-athlete canvas")?.dataset.playerId??u.find("canvas").dataset.playerId,p.players[0].id);
  u.action("test/"+p.id);
  assert.ok(u.button("run").disabled);
  u.field("method","manual");u.field("group/"+p.players[1].id,"regular");
  u.field("other","1");u.field("method","previous");
  assert.deepEqual(u.view.setup.comparison,[]);assert.equal(u.view.setup.conditions[1],"both");
  u.field("method","matched");
  u.action("run");u.action("run");
  assert.equal(u.calls.length,1);
  const first=u.calls[0];
  Practice.apply(world,state,first);
  const next=project();facilitySaved(next,u.view,first);
  const watch=controller(next,u.view);
  assert.ok(watch.find("[data-pf-canvas]"));
  watch.action("speed/4");assert.equal(watch.view.speed,4);
  watch.action("result/0");assert.equal(watch.view.page,"result");
  assert.ok(watch.root.textContent.includes(next.practice.sessions[0].attempts[0].outcome));
  watch.action("watch/0");watch.action("result/0");assert.equal(watch.calls.length,0);
  assert.equal(controller(next,{}).view.page,"result");
  for (const index of [1,2]) Practice.apply(world,state,{...first,index});
  const plan=controller(project(),{page:"plan"});
  plan.range(0,"25");plan.range(1,"50");assert.deepEqual(plan.view.minutes,[25,35,0,0]);
  assert.equal(plan.find("[data-pf-width]").style.width,100*25/60+"%");
  plan.range(0,"10");assert.ok(plan.button("confirm").disabled);
  plan.range(3,"15");plan.action("confirm");
  assert.deepEqual(plan.calls,[{type:"plan",minutes:[10,35,0,15]}]);
  Practice.apply(world,state,plan.calls[0]);
  const games=controller(project());
  assert.equal(games.view.page,"games");
  games.action("play");assert.equal(games.play.length,1);
  function simulate(game) {
    game.action("simulate");game.action("simulate");
    assert.equal(game.calls.length,1);
    const {type,...action}=game.calls[0];
    assert.equal(type,"fixture");assert.equal(action.gameId,project().fixtures.next.gameId);
    Fixtures.apply(world,state,action);
    const saved=project();facilitySaved(saved,game.view,action);
    return controller(saved,game.view);
  }
  const firstFinal=simulate(games);
  assert.equal(firstFinal.view.page,"final");assert.ok(firstFinal.find(".pf-match"));
  firstFinal.action("games");assert.equal(firstFinal.view.page,"games");
  const complete=simulate(firstFinal);
  assert.equal(complete.view.page,"summary");assert.ok(complete.find("[data-week-complete]"));
  complete.action("final/0");assert.equal(complete.view.page,"final");
  complete.action("summary");complete.action("result/0");complete.action("pool");
  assert.ok(complete.root.textContent.includes("Pooled sessions 1, 2, 3"));
  const readonly=controller(project(),{page:"plan"},{readOnly:true});
  assert.equal(readonly.button("confirm"),null);assert.ok(readonly.find("[data-pf-time]").disabled);
  for (const c of [u,watch,plan,games,firstFinal,complete,readonly]) c.dispose();
});

test("all practice cameras paint only the recorded attempt and replay exactly",{skip:!canvas},()=>{
  const old=globalThis.document;
  globalThis.document={createElement:()=>canvas.createCanvas(1,1)};
  try {
    const team={primaryColor:"#224b98",secondaryColor:"#99cdf8",nickname:"Summit"};
    const modes={
      "mens-basketball":"shot free handle defend rebound",
      "womens-basketball":"shot free handle defend rebound",
      "mens-soccer":"finish pass save mark","womens-soccer":"finish pass save mark",
      "mens-volleyball":"serve receive set attack block","womens-volleyball":"serve receive set attack block",
      football:"throw protect run tackle cover kick return kickoff rush",
      baseball:"bat pitch field steal catch",softball:"bat pitch field steal catch"
    };
    for (const [sportKey,items] of Object.entries(modes)) for (const mode of items.split(" ")) {
      const item={mode,players:[{id:"A",number:"7",name:"A. Test",position:"QB"}],conditions:["A","B"]};
      const paint=practiceCamera({sportKey,roster:[{team}]},item,canvas.createCanvas);
      const target=canvas.createCanvas(320,310);
      for (const [a,b] of [[0,0],[1,0],[1,1]]) {
        const attempt=Object.freeze({playerId:"A",group:b,condition:a,a,b,outcome:"Recorded outcome"});
        const render=t=>{paint(target,attempt,t);return Buffer.from(target.data());};
        const first=render(.44);
        assert.ok(first[3]>0);assert.notDeepEqual(first,render(.91));assert.deepEqual(first,render(.44));
      }
    }
  } finally {globalThis.document=old;}
});
