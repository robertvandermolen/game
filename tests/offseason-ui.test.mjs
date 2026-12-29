// Inert UI checks. No login, browser game or live transport.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { ControllerElement } from "./fixtures/controller.mjs";
import { offseasonBudget, offseasonInk, offseasonPortrait, offseasonView, renderOffseason } from "../site/assets/offseason.js";

const require = createRequire(import.meta.url);
const { ready, sports, combinations } = require("./fixtures/offseason.cjs");
const Market = require("../backend/apps_script/Offseason.gs");
const Season = require("../backend/apps_script/Season.gs");
const Playoffs = require("../backend/apps_script/Playoffs.gs");
const Fixtures = require("../backend/apps_script/Fixtures.gs");
const privateModels = ["PracticeModel","StrategyModel","TicketModel","TrainingModel"]
  .every(k => existsSync(new URL("../.local/deployment/"+k+".gs",import.meta.url)));

function record(offseason, sportKey = "football", season = null) {
  return {league:{sportKey,offseason,season},progression:{completedWeeks:{week15:offseason.confirmed}}};
}
const money = n => "$"+n.toLocaleString("en-US");
function mount(display, options = {}) {
  const root = new ControllerElement({});
  const saves = [], finals = [];
  const dispose = renderOffseason(root,display,{
    loadSvg:async () => '<svg viewBox="0 0 1 1"></svg>',
    save:picks => saves.push(picks), confirm:picks => finals.push(picks), ...options
  });
  const find = selector => root.querySelector(selector);
  const all = selector => root.querySelectorAll(selector);
  const dialog = find("dialog");
  const button = (action,scope = root) => scope.querySelector('[data-os="'+action+'"]');
  const click = action => button(action,dialog.open ? dialog : root).trigger("click");
  return {root,find,all,dialog,button,click,saves,finals,dispose};
}

for (const sport of sports) test(sport+" · compare, inspect, change uniforms, replace an offer, review, confirm and reopen",
  {skip:!privateModels}, async () => {
    const {world,state} = ready(sport);
    const m = Market.project(world,state);
    const {slots} = m;
    const scores = Season.extendedHistory(world,Playoffs.poll(Fixtures.poll(state),state.playoffs).segments);
    const before = JSON.stringify(m);
    const ui = mount(record(m,sport,scores));
    assert.match(ui.root.textContent,/The offseason/);
    assert.equal(ui.all(".os-card").length,3);
    assert.equal(ui.button("review").disabled,true);
    const feasible = combinations(m).filter(c => c.affordable);
    const {picks,committed} = feasible.find(c => c.picks[0] !== slots[0].players[0].id);
    const first = slots[0].players[0];
    await ui.click("pick/0/0");
    assert.deepEqual(ui.saves.at(-1),[first.id,null,null]);
    await ui.click("pick/0/0");
    assert.deepEqual(ui.saves.at(-1),[null,null,null]);
    for (const [i,slot] of slots.entries()) {
      if (i) await ui.click("slot/"+i);
      const j = slot.players.findIndex(p => p.id === picks[i]);
      const player = slot.players[j];
      const cards = ui.all(".os-card");
      assert.equal(cards.length,i === 2 ? 2 : 3);
      for (const card of cards) assert.equal(card.querySelectorAll("[data-stat-help]").length,3);
      const face = cards[j].querySelector("canvas");
      assert.equal(face.dataset.osFace,player.id);
      assert.equal(face.dataset.osHome,String(player.own));
      const prior = offseasonPortrait(m,sport,player.id,player.own);
      const acquired = offseasonPortrait(m,sport,player.id,true);
      assert.equal(prior.portraitId,acquired.portraitId);
      assert.equal(prior.number,acquired.number);
      assert.equal(prior.team.primary,player.team.primaryColor);
      assert.equal(acquired.team.primary,first.team.primaryColor);
      assert.equal(acquired.team.secondary,first.team.secondaryColor);
      await ui.click("compare/"+i);
      assert.equal(ui.dialog.open,true);
      assert.match(ui.dialog.textContent,/Sample SD/);
      assert.match(ui.dialog.textContent,/Baseline/);
      assert.match(ui.dialog.textContent,/More statistics/);
      for (const metric of slot.metrics) assert.ok(ui.dialog.textContent.includes(metric.label));
      await ui.click("profile/"+i+"/"+j);
      assert.ok(ui.dialog.textContent.includes(player.name));
      assert.ok(ui.dialog.textContent.includes(money(player.previousSalary)));
      assert.match(ui.dialog.textContent,/Game log · 24 games available/);
      await ui.click("close");
      await ui.click("pick/"+i+"/"+j);
      assert.equal(ui.find(".os-chosen").querySelector("canvas").dataset.osHome,"true");
      assert.equal(ui.all(".os-done").length,i+1);
    }
    assert.deepEqual(ui.saves.at(-1),picks);
    assert.equal(ui.button("review").disabled,false);
    await ui.click("review");
    assert.equal(ui.all(".os-graph").length,6);
    assert.equal(ui.all(".os-deal").length,3);
    assert.ok(ui.root.textContent.includes(money(m.underContract+committed)));
    assert.ok(ui.root.textContent.includes(money(m.budget-committed)));
    assert.match(ui.root.textContent,/departs/);
    await ui.click("slot/0");
    await ui.click("review");
    await ui.click("confirm");
    assert.deepEqual(ui.finals,[picks]);
    assert.equal(JSON.stringify(m),before,"view keeps a draft without modifying the projection");
    ui.dispose();

    const final = Market.apply(world,state,{step:"confirm",picks}).offseason;
    let opened = 0;
    const back = mount(record(final,sport),{openBoard:()=>opened++});
    assert.ok(back.find("[data-week-complete]"));
    assert.equal(back.button("confirm"),null);
    await back.click("board");
    assert.equal(opened,1);
    await back.click("back");
    assert.equal(back.button("pick/0/0"),null);
    await back.click("compare/0");
    assert.equal(back.dialog.open,true);
    assert.deepEqual(back.saves,[]);
    back.dispose();
    assert.equal(back.dialog.open,false);
  });

function sample() {
  const slots = ["QB","RB","WR"].map((position,i) => {
    const metrics = ["snaps","rushYards","rushAttempts"].map(id=>({id,label:id,format:"integer"}));
    const players = (i ? [100,160] : [100,160,70]).map((salary,j) => ({
      id:"p"+i+j,name:"Alex <Test> "+j,number:j+1,own:!j,position,stats:{gp:3},
      salary:salary*1000,previousSalary:90000,age:25,experience:3,
      team:{name:"Lake <Test>",nickname:"<Test>",logoId:"foxes",primaryColor:"#FEFEFE",secondaryColor:"#09121F"},
      measures:Object.fromEntries(metrics.map(({id},k) => [id,{value:k===1 ? null : k,display:String(k),games:3}]))
    }));
    return {players,label:position,position,metrics};
  });
  return {slots,confirmed:false,budget:360000,underContract:240000,games:6,picks:[null,null,null],roster:[]};
}

test("Dark, light and mixed club colors retain a legible action color on the pale market background",() => {
  assert.equal(offseasonInk({primaryColor:"#941C25",secondaryColor:"#101420"}),"#941C25");
  assert.equal(offseasonInk({primaryColor:"#FAE263",secondaryColor:"#5C248C"}),"#5C248C");
  assert.equal(offseasonInk({primaryColor:"#FFFFFF",secondaryColor:"#FFDADA"}),undefined);
});

test("Reserve the minimum on every change and release the exact previous offer before testing replacements",async () => {
  const m = sample();
  const ui = mount(record(m));
  await ui.click("pick/0/1");
  await ui.click("slot/1");
  assert.equal(ui.button("pick/1/1").disabled,true);
  assert.match(ui.root.textContent,/\$60,000 short of filling all three spots/);
  await ui.click("pick/1/1");
  assert.equal(ui.saves.length,1);
  await ui.click("slot/0");
  await ui.click("pick/0/2");
  assert.match(ui.root.textContent,/\$290,000/);
  await ui.click("slot/1");
  assert.equal(ui.button("pick/1/1").disabled,false);
  const numbers = offseasonBudget({...m,picks:ui.saves.at(-1)});
  assert.equal(numbers.payroll,310000);
  assert.equal(numbers.shortfall(0,m.slots[0].players[1]),0);
  ui.dispose();
});

test("Inspection exposes genuine zeroes and unavailable values without any mutation controls",async () => {
  const m = sample();
  m.picks = ["p00","p10","p20"];
  const display = record(m);
  const html = offseasonView(display,{readOnly:true}).main();
  assert.doesNotMatch(html,/<Test>|data-os="pick|NaN|undefined|injury/i);
  assert.match(html,/&lt;Test&gt;/);
  assert.match(html,/<b>0<\/b>/);
  assert.match(html,/aria-label="Unavailable"/);
  const ui = mount(display,{readOnly:true});
  await ui.click("review");
  assert.equal(ui.button("confirm"),null);
  await ui.click("compare/0");
  assert.equal(ui.dialog.open,true);
  assert.deepEqual(ui.saves,[]);
  ui.dispose();
});

test("Unresolved drafts allow edits, confirmation blocks duplicate submissions and never announces early completion",async () => {
  let release, submit, attempts = 0;
  const first = new Promise(resolve => release = resolve);
  const last = new Promise(resolve => submit = resolve);
  const ui = mount(record(sample()),{
    save:() => first, confirm:() => { attempts++; return last; }
  });
  const pending = ui.click("pick/0/0");
  assert.match(ui.root.textContent,/Saving offers/);
  ui.click("slot/1");
  const pending2 = ui.click("pick/1/0");
  ui.click("slot/2");
  const pending3 = ui.click("pick/2/0");
  ui.click("compare/2");
  assert.match(ui.dialog.textContent,/Saving offers/);
  ui.click("close");
  ui.click("review");
  const posting = ui.click("confirm");
  ui.click("confirm");
  assert.equal(attempts,1);
  assert.match(ui.root.textContent,/Confirming roster/);
  release();
  await Promise.all([pending,pending2,pending3]);
  assert.match(ui.root.textContent,/Confirming roster/);
  assert.equal(ui.find("[data-week-complete]"),null);
  submit();
  await posting;
  assert.equal(ui.find(".working-notice"),null);
  ui.dispose();
});
