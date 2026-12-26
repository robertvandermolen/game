import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { ControllerElement } from "./fixtures/controller.mjs";
import { broadcast, bindBroadcast, playbook, callAction, startCursor, frameAt, moveCursor, coachingControls,
  recap, transcript, probabilityChart, bindProbabilityChart, breakdown, livePanel, totals } from "../site/assets/coach-broadcast.js";
const require = createRequire(import.meta.url);
const Coach = require("../backend/apps_script/Coach.gs");
const { sports, coachFixture } = require("./fixtures/coach.cjs");

// Only the authoritative fixture advances. Presentation tests never create an
// application, start a clock, load assets, post a result or call a service.
function start(sport) {
  const f = coachFixture(sport,{generatorVersion:4});
  const read = () => Coach.project(f.world,f.state);
  const save = change => { Coach.apply(f.world,f.state,change); return read(); };
  return {save,first:save({stage:"pregame",step:"start",starterIds:read().starterIds})};
}

for (const sport of sports) test(sport + " · the broadcast moves directly between personal calls and replays only on request", () => {
  const {save,first} = start(sport);
  let c = first;
  for (let i = 0; i < 8; i++) {
    const g = c.game;
    assert.equal(g.version,2);
    const current = frameAt(g,startCursor(g,{}));
    assert.equal(current.phase,"preview");
    assert.equal(current.index,g.events.length);
    assert.equal(current.call,g.pending);
    assert.equal(current.selection,undefined);
    assert.equal(coachingControls(c,{}),"");
    assert.equal(callAction(g,{},"continue"),null);
    assert.equal(callAction(g,{},"simulate"),null);
    const choice = g.pending.options[i % g.pending.options.length];
    const book = playbook(c,g.pending,choice,false);
    assert.match(book,/Immediate event probability/);
    assert.equal(book.match(/data-c7-option=/g).length,g.pending.options.length);
    assert.equal(book.match(/aria-pressed="true"/g).length,1);
    assert.doesNotMatch(book+breakdown(c,g.pending),/NaN|undefined/);
    const action = callAction(g,{frequency:0,returnClose:false},"choose",choice.id);
    assert.deepEqual(action,{stage:"call",step:"choose",index:i,optionId:choice.id});
    const summary = recap(c);
    c = save(action);
    assert.equal(recap(c,true),summary.replace("data-c7-recap","data-c7-prior"));
    const after = c.game, cursor = startCursor(after,{justCalled:true});
    const snapshot = JSON.stringify(after);
    const wipe = frameAt(after,cursor);
    assert.equal(wipe.phase,"wipe");
    assert.equal(wipe.selection.id,choice.id);
    assert.equal(wipe.event.callIndex,i);
    assert.equal(wipe.index,current.index);
    assert.equal(moveCursor(after,cursor,0.5).phase,"live");
    const result = moveCursor(after,cursor,0.85*wipe.event.seconds);
    assert.equal(result.phase,"result");
    assert.doesNotMatch(livePanel(c,result.index,1,totals(c,result.end)),/undefined|NaN/);
    const next = moveCursor(after,cursor,0.2*wipe.event.seconds);
    assert.equal(next.call,after.pending);
    assert.equal(next.phase,"preview");
    assert.equal(next.index,after.events.length);
    assert.equal(moveCursor(after,startCursor(after,{justCalled:true}),0,true).call,after.pending);
    assert.equal(startCursor(after,{justCalled:true},true).index,after.events.length);
    assert.match(recap(c),/Your last call/);
    if (next.index > wipe.index+1) assert.match(recap(c),/Since your last call/);
    assert.equal(JSON.stringify(after),snapshot);
  }

  const ready = c.game;
  assert.equal(ready.awaitingControls,true);
  assert.equal(callAction(ready,{},"choose",ready.pending.options[0].id),null);
  assert.match(coachingControls(c,{}),/type="range" min="0" max="100" step="25" value="50"/);
  assert.match(coachingControls(c,{}),/data-c7-return checked/);
  assert.equal(callAction(ready,{frequency:0},"continue"),null);
  assert.equal(callAction(ready,{frequency:40},"continue"),null);
  for (const frequency of [25,50,75,100]) {
    const change = callAction(ready,{frequency},"continue");
    assert.deepEqual(change,{stage:"call",step:"continue",index:8,frequency,returnClose:true});
  }
  c = save(callAction(ready,{frequency:100},"continue"));
  const active = c.game;
  assert.equal(active.awaitingControls,false);
  assert.equal(active.calls.length,8);
  assert.equal(active.pending.eventIndex,ready.pending.eventIndex);
  assert.doesNotMatch(coachingControls(c,{}),/Continue Coaching/);
  assert.match(broadcast(c,{}),/Simulate Rest of Game/);
  assert.equal(callAction(active,{},"continue"),null);
  const next = callAction(active,{frequency:25,returnClose:false},"choose",active.pending.options[0].id);
  assert.deepEqual([next.frequency,next.returnClose],[25,false]);
  // A high-impact return at zero frequency must still allow a personal choice.
  const close = {...active,frequency:0,pending:{...active.pending,closeReturn:true}};
  assert.match(playbook({...c,game:close},close.pending,null,false),/Your call · Close game/);
  const returned = callAction(close,{},"choose",close.pending.options[0].id);
  assert.deepEqual([returned.frequency,returned.returnClose],[0,true]);
  const simulate = callAction(active,{returnClose:false},"simulate");
  assert.deepEqual(simulate,{stage:"call",step:"simulate",index:8,frequency:0,returnClose:false});
  c = save(simulate);
  const final = c.game, n = final.events.length;
  assert.equal(c.stage,"finish");
  assert.equal(frameAt(final,startCursor(final,{})).final,true);
  assert.equal(final.automaticCount,final.events.filter(e => e.automatic).length);
  assert.equal(transcript(c,n,true).match(/data-c7-watch=/g).length,n);
  assert.equal(probabilityChart(c,n,true).match(/data-c7-marker=/g).length,8);
  assert.doesNotMatch(probabilityChart(c,n,true)+transcript(c,n,true),/NaN|undefined/);
  const cursor = startCursor(final,{replay:0,replaySingle:true});
  assert.equal(cursor.limit,1);
  assert.equal(moveCursor(final,cursor,10000).index,0);
  assert.equal(moveCursor(final,cursor,0,true).final,false);
  assert.equal(callAction(final,{},"simulate"),null);
});

// Use the real event listeners against the controller's inert element adapter.
// All callbacks complete synchronously. No canvas, animation or network access.
function bound(c,view,check,options = {}) {
  const doc = {createElement:tag => new ControllerElement(doc,tag)};
  const root = doc.createElement("div");
  root.innerHTML = broadcast(c,view,options);
  for (const team of root.querySelectorAll("[data-c7-team]")) team.style.setProperty = () => {};
  const stage = root.querySelector(".c7-stage");
  const saves = [];
  const mocks = {document:doc,window:{matchMedia:() => ({matches:true})},
    fetch:async () => { throw new Error("No network"); },requestAnimationFrame:() => 1,cancelAnimationFrame:() => {}};
  const original = new Map(Object.keys(mocks).map(key => [key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  let dispose;
  try {
    Object.assign(globalThis,mocks);
    dispose = bindBroadcast(root,c,view,() => {},{...options,save:change => saves.push(change)});
    check(key => stage.querySelector(key),saves,stage);
  } finally {
    dispose?.();
    for (const [key,descriptor] of original) {
      if (descriptor) Object.defineProperty(globalThis,key,descriptor);
      else delete globalThis[key];
    }
  }
}

test("the controls bind once, preserve settings and never save during inspection, skip or replay", () => {
  const {save,first} = start("football");
  let c = first;
  assert.equal(c.game.events.length,0);
  bound(c,{},(at,saves,stage) => {
    assert.equal(at(".c7-run").disabled,true);
    stage.trigger("click",{target:at("[data-c7-option]")});
    assert.equal(at(".c7-run").disabled,false);
    stage.trigger("click",{target:at(".c7-run")});
    stage.trigger("click",{target:at(".c7-run")});
    assert.deepEqual(saves,[callAction(c.game,{},"choose",c.game.pending.options[0].id)]);
  });
  for (let i = 0; i < 8; i++) c = save(callAction(c.game,{},"choose",c.game.pending.options[0].id));
  bound(c,{},(at,saves,stage) => {
    const frequency = at("[data-c7-frequency]"), toggle = at("[data-c7-return]"), go = at('[data-coach-save="continue"]');
    for (const n of [0,25,50,75,100]) {
      frequency.value = String(n);
      stage.trigger("input",{target:frequency});
      assert.equal(go.disabled,!n);
      assert.ok(frequency.getAttribute("aria-valuetext").startsWith(n+"%"));
    }
    toggle.checked = false;
    stage.trigger("input",{target:toggle});
    assert.match(at("[data-c7-handoff]").textContent,/without interruptions/);
    at('[data-c7-action="watch"]').trigger("click");
    at('[data-c7-action="pause"]').trigger("click");
    at('[data-c7-action="skip"]').trigger("click");
    assert.equal(at('[data-c7-action="back"]').hidden,false);
    assert.notEqual(at("[data-c7-state]").textContent,"Paused");
    at('[data-c7-action="back"]').trigger("click");
    assert.equal(at("[data-c7-frequency]").value,"100");
    assert.equal(saves.length,0);
    stage.trigger("click",{target:at('[data-coach-save="continue"]')});
    assert.deepEqual(saves,[{stage:"call",step:"continue",index:8,frequency:100,returnClose:false}]);
  });
  bound(c,{},(at,saves,stage) => {
    assert.equal(at("[data-c7-frequency]"),null);
    assert.equal(at("[data-coach-save]"),null);
    stage.trigger("click",{target:at("[data-c7-option]")});
    assert.equal(saves.length,0);
  },{readOnly:true});
  bound(c,{replay:0,replaySingle:true},(at,saves) => {
    assert.equal(at("[data-coach-save]"),null);
    at('[data-c7-action="skip"]').trigger("click");
    assert.equal(at('[data-c7-action="again"]').hidden,false);
    assert.equal(saves.length,0);
  });
  const doc = {}, chart = new ControllerElement(doc);
  chart.innerHTML = probabilityChart(c,c.game.events.length,true);
  bindProbabilityChart(chart);
  const firstPoint = chart.querySelector("[data-c7-marker]");
  firstPoint.trigger("keydown",{key:"End"});
  assert.equal(doc.activeElement.dataset.c7Marker,"7");
  doc.activeElement.trigger("keydown",{key:"ArrowLeft"});
  assert.equal(doc.activeElement.dataset.c7Marker,"6");
});
