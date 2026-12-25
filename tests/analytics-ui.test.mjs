// Exercise the public projection, transport validator and real student
// controls with fictional data. No server, browser storage or live account.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { click, controllerHarness } from "./fixtures/controller.mjs";
import { validateRecord } from "../site/assets/api.js";
import { pooledRate } from "../site/assets/season.js";

const require = createRequire(import.meta.url);
const { at, fixture, sports } = require("./fixtures/board.cjs");
const LeagueCore = require("../backend/apps_script/League.gs");
const Week2Core = require("../backend/apps_script/Week2.gs");
const storage = vm.runInNewContext(
  readFileSync(new URL("../backend/apps_script/Core.gs",import.meta.url), "utf8") + "\nSportsStorage",
  { LeagueCore, Week2Core }
);
const copy = value => JSON.parse(JSON.stringify(value));

function student(org, league, throughWeek = 3) {
  const organization = { ...org, organizationId: "10000000-0000-4000-8000-000000000001",
    creationStatus: "created", createdAt: at };
  const row = { gameId: "league-001", state: { league, organization, sport: org.sport,
    version: 7, updatedAt: at, receipts: [] } };
  const weeks = Object.fromEntries(Array.from({length:7}, (_,i) => ["week"+(i+1), i<throughWeek]));
  const { features } = storage.normalizeFeatures({ weeks });
  return validateRecord(copy(storage.publicRecord(row,features)));
}

const focus = {
  basketball:["efgPct","tsPct","astTo"],
  soccer:["passPct","keyPasses90","tacklesWonPct","goalsAllowed90"],
  volleyball:["receptionErrorPct","assists:sets","hitting:attacks"],
  football:["catchPct","sacksAllowedPct","inside20Pct","xpPct"],
  baseball:["ops","iso","whip","pitchingKRate","pitchingBBRate"],
  softball:["ops","iso","whip","pitchingKRate","pitchingBBRate"]
};

for (const sport of sports) test(sport + " · v3 public season keeps position-specific inputs and pooled rates", () => {
  const {org,state} = fixture(sport,{generatorVersion:3});
  const {league} = student(org,state);
  assert.equal(league.season.completedGames,5);
  assert.equal(league.season.seed,undefined);
  assert.equal(league.generatorVersion,undefined);
  assert.equal(league.season.originalDecision.confirmed,true);
  assert.ok(league.season.pairs.length);
  for (const id of focus[sport.replace(/^(mens|womens)-/,"")]) {
    const rate = league.rates.find(r=>r.id===id);
    assert.ok(rate, id);
    const inputs = [...rate.numeratorTerms,...rate.denominatorTerms,
      ...(rate.secondNumeratorTerms || []), ...(rate.secondDenominatorTerms || [])];
    const prospects = league.roster.filter(p=>Number.isFinite(p.rateValues[id]?.value));
    assert.ok(prospects.length,id);
    for (const player of prospects) {
      assert.ok(rate.positions.includes(player.position));
      for (const {key} of inputs) {
        assert.ok(Number.isFinite(player.stats[key]),id+" needs "+key);
        assert.equal(player.rateValues[id].statistics[key],player.stats[key]);
      }
    }
    const played = league.season.players.filter(p=>p.analyses["rate:"+id]?.n);
    assert.ok(played.length, id + " must have at least one measured appearance");
    for (const player of played) {
      const summary = player.analyses["rate:"+id];
      const browser = pooledRate(rate,player.logs,player.position);
      assert.ok(browser && browser.games>=summary.n, id);
      assert.ok(Math.abs(summary.rate.value-browser.value)<1e-10,id);
      assert.equal(summary.values.filter(Number.isFinite).length,summary.n);
    }
  }
});

function checkOpsSamples(rate) {
  const walk = {participated:true,stats:{ab:0,hits:0,walks:1,hbp:0,sacFlies:0,doubles:0,triples:0,hr:0}};
  const hit = {participated:true,stats:{...walk.stats,ab:3,hits:1,doubles:1,walks:0}};
  const noInputs = {participated:true,stats:{...hit.stats,hbp:null}};
  const absent = {...hit,participated:false};
  assert.equal(pooledRate(rate,[walk],"IF"),null);
  assert.equal(pooledRate(rate,[noInputs,absent],"IF"),null);
  const total = pooledRate(rate,[walk,hit,noInputs,absent],"IF");
  assert.equal(total.games,2);
  assert.equal(total.value,2/4 + 2/3);
}

function choose(env,selector,value) {
  const field = env.root.querySelector(selector);
  assert.ok(field && !field.disabled, selector);
  const option = field.querySelectorAll("option").find(o=>o.value===value);
  assert.ok(option && !option.disabled, value+" must be an actual selectable option");
  field.value = value;
  field.trigger("change");
}

function profileHelp(env) {
  const panel = env.root.querySelector(".statistics-panel");
  const raw = panel.querySelectorAll("dt");
  assert.ok(raw.length);
  assert.ok(raw.every(term=>term.querySelector("button[data-stat-help]")), "Every profile abbreviation has a focusable definition");
  const ops = panel.querySelectorAll("[data-stat-help]").find(t=>t.textContent.startsWith("OPS"));
  assert.ok(ops);
  const tip = env.root.querySelector("#stat-tooltip");
  assert.equal(ops.getAttribute("aria-describedby"),"stat-tooltip");
  for (const event of ["mouseenter","focus","click"]) {
    ops.trigger(event);
    assert.equal(tip.hidden,false);
    assert.match(tip.textContent,/On-base plus slugging/);
    assert.match(tip.textContent,/HBP.*SF.*total bases.*AB.*Higher is generally better/);
    assert.equal(tip.closest(".table-scroll"),null);
    if (event==="click") {
      ops.trigger("mouseleave");
      assert.equal(tip.hidden,false);
    }
    ops.trigger("keydown",{key:"Escape"});
    assert.equal(tip.hidden,true);
  }
}

for (const sport of ["baseball","softball"]) test(sport + " · student can select, submit and revisit OPS in the lineup, profile and Playing Time", async () => {
  const f = fixture(sport,{generatorVersion:3});
  let state = copy(f.state);
  delete state.season;
  const week1 = student(f.org,state,1);
  assert.deepEqual(week1.league.rates,[]);
  assert.ok(week1.league.roster.every(p=>!p.rateValues && !("obp" in p.stats)));
  let record = student(f.org,state,2);
  checkOpsSamples(record.league.rates.find(rate=>rate.id==="ops"));
  const actions = [];
  function save(action) {
    state = LeagueCore.apply(state,f.org,{recordedAt:at,...action});
    record = student(f.org,state);
    actions.push(action.type);
  }
  const env = controllerHarness(record,375,{hash:"#/lineup",methods:{
    saveLineup: async (decisions,confirm) => save({type:"lineup",decisions:copy(decisions),confirm}),
    ensureSeason: async () => save({type:"seasonAdvance"}),
    savePlayingTime: async (decision,confirm) => save({type:"playingTime",decision:copy(decision),confirm})
  }});
  Object.defineProperty(env.session,"record",{get:()=>structuredClone(record)});
  const find = selector=>env.root.querySelector(selector);
  try {
    const role = record.league.lineup.decisions.findIndex(d=>d.starter.position==="IF");
    assert.ok(role>=0);
    const selector = index=>'[data-decision-index="'+index+'"][data-decision-field="rateId"]';
    const offered = index=>find(selector(index)).querySelectorAll("option").map(o=>o.value);
    for (const id of ["battingAverage","onBase","slugging","ops","iso","walkRate","strikeoutRate"]) assert.ok(offered(role).includes(id),id);
    const pitcher = record.league.lineup.decisions.findIndex(d=>d.starter.position==="P");
    for (const id of ["era","whip","pitchingKRate","pitchingBBRate"]) assert.ok(offered(pitcher).includes(id),id);
    assert.equal(offered(pitcher).includes("ops"),sport==="softball");
    choose(env,selector(role),"ops");
    assert.equal(find(selector(role)).value,"ops");
    const comparison = find(selector(role)).closest(".decision-editor").querySelector(".decision-evidence");
    const formulas = comparison.querySelectorAll("small");
    assert.equal(formulas.length,2);
    assert.ok(formulas.every(cell=>cell.textContent.includes(") + (")));
    assert.deepEqual(actions,[]);
    click(env,find('[data-save-lineup="confirm"]'));
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(actions,["lineup"]);
    const saved = record.league.lineup.decisions[role];
    assert.equal(saved.rateId,"ops");
    for (const p of [saved.starter,saved.alternative]) {
      assert.equal(p.components.length,2);
      assert.equal(p.value,p.components.reduce((sum,c)=>sum+c.numerator/c.denominator,0));
      assert.equal(p.display,p.value.toFixed(3).replace(/^0\./,"."));
    }
    env.navigate("#/roster");
    click(env,find('[data-select-player="'+saved.starterId+'"]'));
    click(env,find('[data-profile="'+saved.starterId+'"]'));
    click(env,find('[data-tab="statistics"]'));
    profileHelp(env);
    assert.deepEqual(actions,["lineup"]);
    assert.equal(state.season,undefined);
    env.navigate("#/playing-time");
    click(env,find("[data-season-start]"));
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(actions,["lineup","seasonAdvance"]);
    assert.equal(env.location.hash, "#/opening-five");
    click(env,find("[data-skip-opening]"));
    assert.equal(find("[data-season-field]"),null);
    click(env,find('.opening-task').querySelector('[data-route="playing-time"]'));
    const pair = record.league.season.pairs.find(p=>p.statisticIds.includes("rate:ops"));
    assert.ok(pair);
    for (const [key,value] of Object.entries({starterId:pair.starterId,reserveId:pair.reserveId,statisticId:"rate:ops"})) {
      choose(env,'[data-season-field="'+key+'"]',value);
    }
    assert.match(find(".season-comparison-grid").textContent,/OBP chances · AB/);
    assert.equal(env.root.querySelectorAll(".season-player-analysis").length,2);
    find('[data-season-adjustment][value="same"]').trigger("change");
    click(env,find('[data-save-playing-time="confirm"]'));
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(actions,["lineup","seasonAdvance","playingTime"]);
    const done = student(f.org,state);
    assert.ok(done.progression.completedWeeks.week3);
    const submission = done.league.season.originalDecision;
    assert.equal(submission.statisticId,"rate:ops");
    for (const p of [submission.snapshot.starter,submission.snapshot.reserve]) {
      assert.equal(p.analysis.atBats.length,5);
      assert.equal(p.analysis.rate.components.length,2);
    }
  } finally { env.controller.dispose(); }
});
