// Pure fixtures. PERFORMANCE_AUDIT=1 expands the review to 10 matched
// league seeds per sport and prints the counts used in the verification log.
import test from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {dotPlot, renderSeasonAnalysis, renderPlayerSeason, bindSeasonEvents} from "../site/assets/season.js";
import {validateSeason} from "../site/assets/api.js";
const require = createRequire(import.meta.url);
const {opening,sports,at} = require("./fixtures/performance.cjs");
const Season = require("../backend/apps_script/Season.gs");
const League = require("../backend/apps_script/League.gs");
const Options = require("../site/assets/performance-options.js");
const audit = process.env.PERFORMANCE_AUDIT === "1";
const avg = ns => +(ns.reduce((a,b)=>a+b,0)/ns.length).toFixed(2);
const row = (season,pair) => [pair.starterId,pair.reserveId].map(id => season.players.find(p=>p.id===id));
const action = (p,id) => ({starterId:p.starterId,reserveId:p.reserveId,statisticId:id,adjustment:"same",confirm:true,recordedAt:at});
const addedTotals = new Set(["shotsFaced","snaps","passAttempts","rushAttempts","fgAttempts","punts","passBlockSnaps","putouts","fieldingAssists"]);
function baseline(sport, index, record) {
  const {season} = opening(sport,index,true);
  // Previous catalog and rule. The selector counted all rates with at least
  // two observations, including duplicate series and entirely flat zeros.
  for (const a of season.players.filter(p=>p.starter)) for (const b of season.players.filter(p=>!p.starter && p.position===a.position)) {
    const ids = season.statistics.filter(s => s.positions.includes(a.position) && !addedTotals.has(s.id) &&
      a.analyses[s.id].n >= 2 && b.analyses[s.id].n >= 2);
    if (ids.length) record.old.push(ids.length);
    record.flat += ids.filter(s => [a,b].every(p=>p.analyses[s.id].values.every(v=>v==null || v===0))).length;
  }
}
for (const sport of sports) test(sport + " · audit opening pairs, graph data, eligibility, opportunities and evidence", () => {
  const roles = new Set(), covered = new Set(), examples = {};
  const record = {old:[],flat:0,primary:[],expanded:[],strong:0,graphs:0};
  const indexes = audit ? Array.from({length:10},(_,i)=>i) : sport==="football" ? [8,9] : [0];
  for (const index of indexes) {
    if (audit) baseline(sport,index,record);
    const {org,state,league,season} = opening(sport,index);
    const view = validateSeason({...season,media:undefined});
    assert.ok(view.pairs.length>=3);
    const expected = league.config.positions.map(p=>p.position);
    expected.forEach(p=>roles.add(p));
    assert.doesNotThrow(()=>Season.validate(state.season,league));
    for (const g of view.games) for (const box of g.boxScores) {
      const played = box.players.filter(p=>p.participated);
      if (sport.endsWith("soccer")) {
        const keepers = played.filter(p=>p.position==="GK");
        assert.equal(keepers.reduce((n,p)=>n+p.stats.minutes,0),90);
        assert.ok(keepers.every(p=>p.stats.saves+p.stats.goalsAllowed===p.stats.shotsFaced));
        assert.ok(played.filter(p=>!p.starter).length<=5);
      }
      if (sport.endsWith("volleyball"))
        assert.equal(played.filter(p=>p.position==="L").reduce((n,p)=>n+p.stats.sets,0),g.details.sets.length);
      if (sport==="football") for (const p of played) {
        if (p.position==="K") assert.equal(p.stats.snaps,p.stats.fgAttempts+p.stats.extraPointAttempts);
        if (p.position==="P") assert.equal(p.stats.snaps,p.stats.punts);
      }
    }
    for (const pair of view.pairs) {
      const players = row(view,pair);
      assert.equal(players[0].starter,true);
      assert.equal(players[1].starter,false);
      assert.equal(players[0].position,players[1].position);
      covered.add(pair.position);
      examples[pair.position] ??= pair.primaryStatisticIds;
      record.primary.push(pair.primaryStatisticIds.length);
      record.expanded.push(pair.statisticIds.length);
      assert.deepEqual(pair.primaryStatisticIds,pair.statisticIds.slice(0,6));
      assert.deepEqual(pair.statisticIds,Options.select(sport,players.slice().reverse(),view.statistics,2).statisticIds);
      for (const id of pair.statisticIds) {
        const stat = view.statistics.find(s=>s.id===id);
        assert.ok(stat.positions.includes(pair.position));
        const data = players.map(p=>p.analyses[id]);
        if (pair.primaryStatisticIds.includes(id) && data.every(a=>a.n>=3)) record.strong++;
        for (const [i,a] of data.entries()) {
          assert.ok(a.n>=2 && Number.isFinite(a.sampleSD));
          assert.equal(a.n,a.values.filter(Number.isFinite).length);
          for (const [j,value] of a.values.entries()) {
            const log = players[i].logs[j];
            if (!log.participated) assert.equal(value,null);
            if (value==null) continue;
            if (stat.kind==="rate") {
              assert.ok(a.opportunities[j]>0);
              if (id==="rate:ops") assert.ok(a.atBats[j]>0);
            }
            if (id==="rate:era") assert.equal(value,log.stats.earnedRuns*(sport==="softball"?21:27)/log.stats.outs);
            if (sport==="softball" && pair.position==="P" && ["hits","rate:ops","rate:onBase"].includes(id))
              assert.ok(log.stats.plateAppearances>0);
          }
        }
        const values = data.flatMap(a=>a.values.filter(Number.isFinite));
        assert.ok(new Set(values).size>1,id);
        const plot = dotPlot(players,stat,0);
        assert.equal((plot.match(/<circle /g)||[]).length,values.length);
        assert.doesNotMatch(plot,/NaN|Infinity|undefined/);
        record.graphs++;
      }
    }
    const pair = view.pairs[index%view.pairs.length], choice = action(pair,pair.statisticIds.at(-1));
    const saved = Season.applyDecision(state.season,league,choice);
    assert.ok(League.completion({...state,season:saved}).week3);
    assert.doesNotThrow(()=>League.validate({...state,season:saved},org));
    assert.deepEqual(saved.games,state.season.games);
    assert.equal(Season.project(saved,league,true).originalDecision.statisticId,choice.statisticId);
  }
  assert.deepEqual(covered,roles);
  if (audit) console.log(JSON.stringify({sport,before:avg(record.old),after:avg(record.primary),expanded:avg(record.expanded),
    oldPairs:record.old.length,pairs:record.primary.length,oldZero:record.flat,strong:record.strong,
    primary:record.primary.reduce((a,b)=>a+b),graphs:record.graphs,examples}));
});

test("More statistics keeps the selection, resets with the pair, never recommends a decision",()=>{
  const {league,season} = opening("mens-basketball",0);
  const pair = season.pairs[0], view = {starterId:pair.starterId,reserveId:pair.reserveId};
  const render = () => renderSeasonAnalysis({...league,season}, view, {assignment:true});
  const extra = pair.statisticIds.at(-1);
  const first = render();
  assert.match(first,/More statistics/);
  assert.ok(!first.includes('value="'+extra+'"'));
  assert.equal(view.statisticId,undefined);
  assert.equal(view.adjustment,undefined);
  const toggle = {addEventListener(type,handler){this[type]=handler;}};
  const field = {dataset:{seasonField:"reserveId"},value:"",addEventListener(type,handler){this[type]=handler;}};
  bindSeasonEvents({querySelector:s=>s==="[data-more-statistics]" ? toggle : null,
    querySelectorAll:s=>s==="[data-season-field]" ? [field] : []},view,()=>{},null,season,true);
  toggle.click();
  assert.ok(render().includes('value="'+extra+'"'));
  view.statisticId=extra;
  toggle.click();
  assert.ok(render().includes('value="'+extra+'" selected'));
  assert.match(renderPlayerSeason({...league,season},pair.starterId),/More statistics/);
  toggle.click();
  field.change();
  assert.equal(view.moreStatistics,false);
  assert.equal(view.statisticId,"");
  assert.equal(view.target,null);
});

test("A legacy all-zero choice reopens unchanged, but cannot be newly assigned to a fresh pair",()=>{
  const {state,league,season} = opening("mens-basketball",1,true);
  const pair = season.pairs.find(p=>row(season,p).every(x=>x.analyses.blocks.highest===0));
  assert.ok(pair);
  const pick = action(pair,"blocks");
  assert.ok(!pair.statisticIds.includes("blocks"));
  assert.throws(()=>Season.applyDecision(state.season,league,pick),e=>e.code==="VALIDATION");
  const old = Season.applyDecision(state.season,league,pick,true);
  const before = JSON.stringify(old);
  Season.validate(old,league);
  const saved = validateSeason(Season.project(old,league));
  const resumed = saved.pairs.find(p=>p.starterId===pair.starterId && p.reserveId===pair.reserveId);
  assert.ok(resumed.savedStatisticIds.includes("blocks"));
  assert.ok(!resumed.primaryStatisticIds.includes("blocks"));
  assert.match(renderSeasonAnalysis({...league,season:saved},{...saved.decision},{assignment:true}),/Previously saved.*value="blocks" selected/s);
  assert.equal(JSON.stringify(old),before);
});

test("Zeros for one athlete, unreliable samples, missing denominators and a two-game warning",()=>{
  const stats=[{id:"turnovers",kind:"total",positions:["PG"]},{id:"rate:astTo",kind:"rate",positions:["PG"]}];
  const player=(values,opportunities)=>({position:"PG",analyses:{turnovers:{values,n:values.filter(Number.isFinite).length},
    "rate:astTo":{values,n:values.filter(Number.isFinite).length,opportunities}}});
  const zero=player([0,0,0],[0,0,0]), other=player([1,2,0],[1,2,1]);
  assert.deepEqual(Options.select("basketball",[zero,other],stats,2).statisticIds,["turnovers"]);
  assert.deepEqual(Options.select("basketball",[zero,player([null,3,null],[1,2,3])],stats,2).statisticIds,[]);
  const {league,season}=opening("baseball",1);
  const pair=season.pairs.find(p=>p.statisticIds.some(id=>row(season,p).some(x=>x.analyses[id].n===2)));
  const id=pair.statisticIds.find(id=>row(season,pair).some(x=>x.analyses[id].n===2));
  assert.match(renderSeasonAnalysis({...league,season},action(pair,id),{assignment:true}),/Small sample/);
});


test("Retired hits-per-at-bat evidence remains readable in the original comparison",()=>{
  const {state,league} = opening("baseball",0,true);
  const legacy = Season.project(state.season,league,true,true);
  const pair = legacy.pairs.find(p=>p.statisticIds.includes("rate:hits:ab"));
  const decision = Season.applyDecision(state.season,league,action(pair,"rate:hits:ab"),true);
  const projected = validateSeason(Season.project(decision,league));
  const html = renderSeasonAnalysis({...league,season:projected},{...projected.decision},{assignment:true});
  assert.match(html,/Original Week 3 evidence · Hits \/ at-bat/);
  assert.ok(html.includes(decision.decision.snapshot.starter.analysis.rate.formula));
  assert.doesNotThrow(()=>Season.validate(decision,league));
});

test("Dot-plot ticks use whole counts and appropriate rate precision, including signed and flat series",()=>{
  function labels(values, target, kind="total",format){
    const graph=dotPlot([{name:"A",analyses:{sample:{values}}}],{id:"sample",label:"Sample",kind,format},target);
    assert.doesNotMatch(graph,/NaN|Infinity|undefined/);
    const ticks=Array.from(graph.matchAll(/y="275" text-anchor="middle">([^<]+)<\/text>/g),m=>m[1]);
    assert.equal(new Set(ticks).size,ticks.length);
    assert.ok(ticks.length>=2 && ticks.length<=8);
    for (const [,x] of graph.matchAll(/<circle cx="([\d.]+)"/g)) assert.ok(+x>=190 && +x<=840);
    return ticks;
  }
  assert.deepEqual(labels([0,2,8,12,18],9),["0","5","10","15","20"]);
  assert.deepEqual(labels([0,0,0],0),["0","1"]);
  assert.deepEqual(labels([7,8,9,7],8),["7","8","9"]);
  assert.ok(labels([-0.23,0,0.49],-.1,"rate","decimal3").some(x=>x.startsWith("-")));
  assert.deepEqual(labels([.093,.0935,.095],.094,"rate","decimal3"),["0.093","0.094","0.095"]);
  assert.ok(labels([55,57,56],59,"rate","percent1").every(x=>x.endsWith("%")));
});
