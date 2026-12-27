// Nonplayable interface checks. No application, account or transport.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { ControllerElement } from "./fixtures/controller.mjs";
import { posted,schedule,sports } from "./fixtures/film.cjs";
import { renderFacility, bindFacility, facilitySaved } from "../site/assets/facility.js";
const require=createRequire(import.meta.url);
const Practice=require("../backend/apps_script/Practice.gs"), Fixtures=require("../backend/apps_script/Fixtures.gs");
const skip=!existsSync(new URL("../.local/deployment/PracticeModel.gs",import.meta.url));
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

// Keep the controller test runnable without the private generator.
const preview = {
  practice: {plan:null, originalPlan:null, proposals:[0,1,2].map(i=>({
    id:"p"+i,role:"Coach "+i,drill:"Drill "+i,emphasis:"Shoot",detail:"Square up",minutes:20,
    metrics:["Shots made","Threes made"],conditions:["Open","Contested"],unit:"shots",
    claim:"We made 3 of 4 shots. I’d like 20 minutes each day.",request:"I’d like 20 minutes each day.",
    players:[{id:"A",name:"A",attended:true,position:"PG"}],
    history:[{playerId:"A",period:3,condition:0,n:4,a:2,b:0},{playerId:"A",period:4,condition:1,n:4,a:3,b:1}]
  }))},
  fixtures:{next:null,results:[],summary:null}
};

test("initial schedule, local edits and evidence filters require no server work",()=>{
  const u=controller(preview);
  const minutes=()=>u.root.querySelectorAll("[data-pf-time]").map(n=>+n.value);
  assert.deepEqual(minutes(),[0,0,0,60]);
  assert.ok(!u.button("confirm").disabled && u.button("games").disabled && u.button("summary").disabled);
  u.range(0,25);u.range(1,50);
  assert.deepEqual(minutes(),[25,35,0,0]);
  assert.equal(u.find("[data-pf-width]").style.width,100*25/60+"%");
  u.range(0,10);assert.deepEqual(minutes(),[10,35,0,15]);
  u.range(3,5);u.action("confirm");assert.equal(u.calls.length,0);
  assert.match(u.find("[data-pf-allocation]").textContent,/50 \/ 60 min/);
  u.action("evidence/p0");
  assert.match(u.find(".pf-chart").textContent,/75.0%.*3 \/ 4/s);
  u.field("condition","0");
  assert.match(u.find(".pf-chart").textContent,/Unavailable/);
  u.field("proposal","p1");u.action("back");
  assert.equal(u.root.ownerDocument.activeElement,u.button("evidence/p1"));
  assert.deepEqual(minutes(),[10,35,0,5]);
  assert.ok(u.button("confirm").disabled);
  u.range(3,15);u.action("confirm");u.action("confirm");u.range(1,25);
  assert.deepEqual(u.calls,[{type:"plan",minutes:[10,35,0,15]}]);
  assert.deepEqual(u.view.minutes,[10,35,0,15]);
  const blocked=controller(preview,{}, {blocked:true});
  blocked.action("confirm");blocked.range(0,5);
  assert.deepEqual(blocked.calls,[]);assert.equal(blocked.view.minutes,undefined);
  for (const c of [u,blocked]) c.dispose();
});

for (const sport of sports) test(sport+" · immediate proposals, allocation, evidence, both matchups and report",{skip},()=>{
  const {world,state,league}=schedule(posted(sport));
  const project=()=>({...league,practice:Practice.project(world,state),fixtures:Fixtures.project(world,state)});
  const l=project(),proposals=l.practice.proposals;
  const plan=controller(l);
  assert.equal(plan.view.page,"plan");
  assert.equal(plan.root.querySelectorAll(".pf-proposal").length,3);
  assert.equal(plan.root.querySelectorAll("[data-pf-time]").length,4);
  assert.doesNotMatch(plan.root.textContent,/experiment|\bsession|another \d+ minutes|more minutes/i);
  assert.match(plan.root.textContent,/Week 7 Film Room/);
  const general=controller(l);
  general.action("confirm");
  assert.deepEqual(general.calls,[{type:"plan",minutes:[0,0,0,60]}]);
  plan.range(0,20);plan.range(2,5);
  for(const p of proposals) {
    assert.ok(plan.root.textContent.includes(p.claim.slice(0,-p.request.length).trim()));
    assert.ok(plan.root.textContent.includes(p.minutes+" min requested"));
    plan.action("evidence/"+p.id);assert.ok(plan.root.textContent.includes(p.claim));
    assert.match(plan.find("[data-pf-width]").style.width,/^[0-9.]+%$/);
    assert.ok(plan.find("[data-stat-info]"));
    assert.doesNotMatch(plan.root.textContent,/run practice|test this drill|\bsession|experiment/i);
    plan.field("compare","attendance");plan.field("block","2");
    plan.field("compare","timeline");plan.field("condition","1");plan.field("metric","b");
    assert.match(plan.find(".pf-chart").textContent,/Block 1/);
    if(plan.find('[data-pf-field="position"]'))plan.field("position",p.players[0].position);
    plan.field("player",p.players[0].id);assert.equal(plan.find("canvas").dataset.playerId,p.players[0].id);
    plan.action("clear");
    plan.action("athlete/"+p.players[0].id);assert.equal(plan.view.filter.compare,"timeline");
    plan.field("proposal",proposals.find(other=>other!==p).id);assert.deepEqual(plan.view.filter,{});
    plan.action("back");
    assert.deepEqual(plan.root.querySelectorAll("[data-pf-time]").map(n=>+n.value),[20,0,5,35]);
    assert.equal(plan.calls.length,0);
  }
  plan.action("confirm");plan.action("confirm");
  assert.deepEqual(plan.calls,[{type:"plan",minutes:[20,0,5,35]}]);
  Practice.apply(world,state,plan.calls[0]);
  facilitySaved(project(),plan.view,plan.calls[0]);
  assert.equal(plan.view.minutes,undefined);
  const games=controller(project(),plan.view);
  assert.equal(games.view.page,"games");
  assert.ok(games.find("[data-week-draft]"));
  const inspected=controller(project(),{}, {readOnly:true});
  assert.equal(inspected.button("simulate"),null);
  inspected.action("plan");
  assert.equal(inspected.button("confirm"),null);assert.ok(inspected.find("[data-pf-time]").disabled);
  inspected.action("evidence/p0");assert.equal(inspected.view.page,"evidence");
  assert.equal(inspected.calls.length,0);
  const active=project();
  active.fixtures.next.stage="call";
  const resumed=controller(active,{minutes:[5,5,5,45]});
  assert.match(resumed.root.textContent,/Resume Game/);
  assert.equal(resumed.button("simulate"),null);
  resumed.action("plan");assert.equal(resumed.button("confirm"),null);
  assert.deepEqual(resumed.root.querySelectorAll("[data-pf-time]").map(node=>+node.value),active.practice.plan);
  assert.ok(resumed.root.querySelectorAll("[data-pf-time]").every(node=>node.disabled));
  function simulate(game) {
    assert.match(game.root.textContent,/Play Game/);assert.match(game.root.textContent,/Simulate Game/);
    game.action("play");assert.equal(game.play.length,1);
    game.action("simulate");game.action("simulate");
    assert.equal(game.calls.length,1);
    const {type,...action}=game.calls[0];
    assert.equal(type,"fixture");assert.equal(action.gameId,project().fixtures.next.gameId);
    Fixtures.apply(world,state,action);
    const saved=project();facilitySaved(saved,game.view,action);
    return controller(saved,game.view);
  }
  const second=simulate(games);
  assert.equal(second.view.page,"games");
  assert.match(second.root.textContent,/Game 1 · Final.*Game 2 of 2/s);
  assert.equal(second.find("[data-week-complete]"),null);
  second.action("final/0");assert.equal(second.view.page,"final");
  second.action("games");assert.equal(second.view.page,"games");
  const complete=simulate(second);
  assert.equal(complete.view.page,"summary");assert.ok(complete.find("[data-week-complete]"));
  assert.match(complete.root.textContent,/Team performance report/);
  assert.equal(complete.root.querySelectorAll(".pf-match").length,2);
  assert.ok(complete.find('[data-pf-field="official"]'));
  for (const [i,m] of project().fixtures.summary.metrics.entries()) {
    complete.field("official",String(i));assert.ok(complete.find(".pf-chart").textContent.includes(m.label));
    assert.ok(complete.find(".pf-chart").textContent.includes(m.after.n+" / "+m.after.d));
  }
  complete.action("final/0");assert.equal(complete.view.page,"final");
  complete.action("final/1");assert.equal(complete.view.gameIndex,1);
  complete.action("summary");complete.action("evidence/p2");complete.action("back");
  assert.equal(complete.view.page,"summary");
  const frozen=complete.root.textContent;
  complete.action("plan");assert.ok(complete.button("confirm").disabled);
  complete.range(0,10);complete.action("confirm");
  Practice.apply(world,state,complete.calls[0]);facilitySaved(project(),complete.view,complete.calls[0]);
  const updated=controller(project(),complete.view);
  assert.equal(updated.root.textContent,frozen);
  for (const c of [general,plan,games,second,complete,inspected,updated,resumed]) c.dispose();
});
