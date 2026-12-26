// Pure UI and evidence checks. Nothing here serves an application or connects to a backend.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { ControllerElement } from "./fixtures/controller.mjs";
import { coachFixture, sports } from "./fixtures/coach.cjs";
import { renderCoach, bindCoach } from "../site/assets/coach.js";
import { nextStep } from "../site/assets/next-step.js";
import { samplePlay } from "../site/assets/coach-routes.js";
import { sportFamily } from "../site/assets/catalog.js";

const require = createRequire(import.meta.url);
const Coach = require("../backend/apps_script/Coach.gs");
const Development = require("../backend/apps_script/BoardDevelopment.gs");
const read = f => Coach.project(f.world,f.state);
const save = (f,stage,step,change={}) => Coach.apply(f.world,f.state,{stage,step,...change});
const next = coach => nextStep({league:{coach},features:{coach:true},
  progression:{currentWeek:"week7",completedWeeks:{week6:true},availableWeeks:{week7:true},unlockedWeeks:{week7:true}}}).task.description;

function bind(c, view={}, options={}) {
  const root = new ControllerElement({}), saved = [];
  const markup = renderCoach(c,view,options);
  assert.doesNotMatch(markup,/NaN|undefined|Infinity|\[object Object\]/);
  root.innerHTML = markup;
  bindCoach(root,c,view,() => {},{...options,save:data => saved.push(data)});
  const find = selector => root.querySelector(selector);
  const all = selector => root.querySelectorAll(selector);
  const change = (selector,value) => {
    const el = find(selector);
    el.value = value;
    el.trigger("change");
  };
  const click = (handler, target) => find(handler).trigger("click",target ? {target:find(handler).querySelector(target)} : {});
  return {root,view,find,all,change,click,saved};
}

test("Football pregame opens with a usable lineup and keyboard-accessible offense, defense and special teams", () => {
  const f = coachFixture("football",{generatorVersion:4}), c = read(f);
  const ui = bind(c,{}, {review:{playingTime:true}});
  const editor = ui.find("#c7-lineup");
  assert.equal(editor.getAttribute("hidden"),"");
  assert.equal(ui.find("[data-review-starters]").getAttribute("aria-expanded"),"false");
  assert.equal(ui.all("[data-c7-slot]").length,c.starterIds.length);
  assert.ok(ui.find("[data-c7-note]").textContent.includes(String(c.starterIds.length)));
  assert.equal(ui.find('[data-coach-save="start"]').disabled,false);
  assert.ok(ui.find('[data-review-before-sim][data-route="playing-time"]'));
  ui.click("[data-review-starters]");
  assert.equal(editor.hidden,false);
  const tabs = ui.all("[data-c7-tab]");
  assert.deepEqual(tabs.map(t => t.textContent),["Offense","Defense","Special Teams"]);
  assert.equal(ui.find("#c7-unit-0").querySelectorAll("select").length,11);
  assert.equal(ui.find("#c7-unit-1").querySelectorAll("select").length,11);
  assert.equal(ui.find("#c7-unit-2").querySelectorAll("select").length,2);
  tabs[0].trigger("keydown",{key:"ArrowRight"});
  assert.equal(ui.find("#c7-unit-0").hidden,true);
  assert.equal(ui.find("#c7-unit-1").hidden,false);
  assert.equal(ui.root.ownerDocument.activeElement,tabs[1]);
  tabs[1].trigger("keydown",{key:"End"});
  assert.equal(ui.find("#c7-unit-2").hidden,false);
  assert.equal(ui.root.ownerDocument.activeElement,tabs[2]);
  tabs[0].trigger("click");
  for (const slot of ui.all("[data-c7-slot]")) {
    slot.options = slot.querySelectorAll("option");
    assert.equal(slot.value,c.starterIds[Number(slot.dataset.c7Slot)]);
    for (const option of slot.options) {
      option.selected = option.value === slot.value;
      assert.equal(option.disabled,!option.selected && c.starterIds.includes(option.value));
    }
  }
  const index = c.starterIds.indexOf(c.plan.starterId);
  ui.change('[data-c7-slot="'+index+'"]',c.plan.reserveId);
  assert.match(ui.find("[data-c7-plan]").textContent,/pauses/);
  assert.match(ui.find("[data-c7-note]").textContent,/Unsaved/);
  ui.click('[data-coach-save="draft"]');
  const expected = [...c.starterIds];
  expected[index] = c.plan.reserveId;
  assert.deepEqual(ui.saved,[{stage:"pregame",step:"draft",starterIds:expected}]);
  Coach.apply(f.world,f.state,ui.saved[0]);
  const reloaded = bind(read(f));
  reloaded.click('[data-coach-save="start"]');
  assert.deepEqual(reloaded.saved,[{stage:"pregame",step:"start",starterIds:expected}]);
  assert.equal(f.state.coach.game,null);
});

for (const sport of sports) test(sport+" • review, chart and Board replay use personal call indices, including later voluntary calls", () => {
  const f = coachFixture(sport,{generatorVersion:4});
  const initial = read(f);
  assert.ok(renderCoach(initial).includes("eight calls"));
  save(f,"pregame","start",{starterIds:initial.starterIds});
  assert.match(next(read(f)),/call 1 of 8/);
  const controls = {frequency:100,returnClose:true};
  for (let i=0; i<13; i++) {
    if (i===8) {
      assert.doesNotMatch(next(read(f)),/of 3|of 8/);
      save(f,"call","continue",{index:i,...controls});
    }
    const pending = f.state.coach.game.pending;
    save(f,"call","choose",{index:i,optionId:pending.options[i % pending.options.length].id,...(i>=8 ? controls : {})});
  }
  save(f,"call","simulate",{index:13,frequency:0,returnClose:false});
  save(f,"finish","finish");
  const c = read(f), {game:g} = c;
  const snapshot = JSON.stringify(c);
  const ui = bind(c), {find,all,change,click} = ui;
  assert.equal(g.version,2);
  assert.equal(g.calls.length,13);
  assert.equal(all("[data-c7-row]").length,g.calls.length);
  assert.equal(all("[data-c7-marker]").length,g.calls.length);
  assert.equal(all("[data-c7-watch]").length,g.events.length);
  assert.equal(g.events.filter(e=>e.automatic).length,g.automaticCount);
  assert.ok(g.automaticCount > 0);
  assert.equal(all(".c7-call-card").length,1);
  assert.equal(all("[data-c7-pick]")[0].querySelectorAll("option").length,g.calls.length+1);
  assert.equal(find('[data-coach-save="review"]').disabled,true);
  const event = i => g.events[g.calls[i].eventIndex];
  const rowIds = () => all("[data-c7-row]").map(b=>Number(b.dataset.c7Row));
  for (const [i,call] of g.calls.entries()) {
    assert.ok(!event(i).automatic);
    assert.equal(event(i).callIndex,i);
    const title = call.options.find(o => o.id === call.selection).label;
    assert.ok(find('[data-c7-row="'+i+'"]').textContent.includes(title));
  }
  for (const [filter,side] of [["offense",0],["defense",1]]) {
    change("[data-c7-filter]",filter);
    assert.deepEqual(rowIds(),g.calls.flatMap((call,i)=>call.event.side===side ? [i] : []));
  }
  change("[data-c7-filter]","late");
  click('[data-c7-marker="12"]');
  assert.equal(find("[data-c7-call]").dataset.c7Call,"12");
  for (const o of g.calls[12].options) {
    assert.ok(find(".c7-call-card").textContent.includes(o.label));
    for (const b of o.branches) assert.ok(find(".c7-call-card").textContent.includes(b.label));
  }
  click("#c7-focus",'[data-c7-assign="defend"]');
  change("[data-c7-filter]","all");
  change("[data-c7-order]","change");
  const changes = rowIds().map(i=>Math.abs(g.calls[i].afterWin-g.calls[i].win));
  assert.deepEqual(changes,changes.slice().sort((a,b)=>b-a));
  click("[data-c7-rows]",'[data-c7-row="0"]');
  assert.equal(find("[data-c7-call]").dataset.c7Call,"0");
  click("#c7-focus",'[data-c7-assign="reconsider"]');
  assert.equal(find('[data-coach-save="review"]').disabled,false);
  assert.equal(find('[data-c7-assigned="0"]').textContent,"Reconsider");
  assert.equal(find('[data-c7-assigned="12"]').textContent,"Defend");
  click("#c7-focus","[data-c7-replay]");
  assert.equal(ui.view.replay,g.calls[0].eventIndex);
  assert.equal(ui.view.replaySingle,true);
  click("[data-c7-full-replay]");
  assert.equal(ui.view.replay,0);
  assert.equal(ui.view.replaySingle,false);
  click(".c7-log",'[data-c7-watch="0"]');
  assert.equal(ui.view.replay,0);
  assert.equal(ui.view.replaySingle,true);
  assert.deepEqual(ui.saved,[]);
  click('[data-coach-save="review"]');
  assert.deepEqual(ui.saved,[{stage:"review",step:"review",defend:12,reconsider:0}]);
  const inspection = bind(c,{}, {readOnly:true,inspect:true});
  inspection.click('[data-c7-marker="10"]');
  assert.equal(inspection.view.selectedCall,10);
  assert.equal(inspection.find("[data-coach-save]"),null);
  assert.equal(inspection.find("[data-c7-assign]"),null);
  assert.deepEqual(inspection.saved,[]);
  assert.equal(JSON.stringify(c),snapshot);
  // A later personal call and an earlier one stay distinct when the report
  // is built, including an event whose number is zero.
  Coach.apply(f.world,f.state,ui.saved[0]);
  const result = read(f);
  assert.equal(result.stage,"complete");
  const bank = Development.build(f.state,f.league);
  assert.ok(bank);
  for (const [key,index] of Object.entries(result.review)) {
    const {eventIndex,options,selection} = g.calls[index];
    const source = bank.groups.find(group=>group.key===key);
    const chosen = options.find(o=>o.id===selection);
    for (const {panel} of source.options) {
      assert.equal(panel.prep[0].replay.eventIndex,eventIndex);
      assert.ok(panel.title.includes(chosen.label));
      if (!panel.diagram) continue;
      const {event,selection:preview} = panel.diagram;
      assert.equal(preview.side,chosen.side);
      for (const field of ["route","server","receiver","tryPoint","targets"]) assert.deepEqual(event[field],g.calls[index].event[field]);
      const family = sportFamily(c.sportKey);
      assert.deepEqual(samplePlay(family,event,preview,0),samplePlay(family,g.calls[index].event,chosen,0));
    }
  }
  assert.doesNotMatch(JSON.stringify(bank),/undefined|NaN/);
});
