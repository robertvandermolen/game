'use strict';
// Deterministic, nonplayable trials on complete fictional league histories.
// Run with a trial count per sport. The private season models are required.
const assert=require('node:assert/strict');
const {ready,sports,combinations}=require('./fixtures/offseason.cjs');
const Market=require('../backend/apps_script/Offseason.gs');
const League=require('../backend/apps_script/League.gs');
const {gzipSync}=require('node:zlib');

function calibration(sport,count,source=i=>ready(sport,{
  generatorVersion:i>0 && i<=3 ? i : 4,seed:'fictional-week15-'+sport+'-'+i
})) {
  const report={sport,leagues:count,qualifiers:0,winningRecords:0,losingRecords:0,positions:{},
    naturalExpiries:0,renewAll:0,allOffersFeasible:0,canSignMostExpensiveThree:0,
    leastExpensiveLeadsPremium:0,missingCardValues:0,combinations:0,affordable:0,
    portraitPool:League.portraitPool(sport,'FWD').length+
      (sport==='womens-soccer'?League.portraitPool(sport,'GK').length:0)};
  const budgets=[],affordableCounts=[],sizes=[],times=[],saves=[],appearances=[],salaries=[],compressed=[];
  for (let i=0;i<count;i++) {
    const {world,state}=source(i);
    const team=state.playoffs.field.teams.student;
    report.qualifiers+=Number(team.seed<=3);
    report.winningRecords+=Number(team.wins>team.losses);
    report.losingRecords+=Number(team.wins<team.losses);
    const start=performance.now(),market=Market.project(world,state);
    times.push(performance.now()-start);
    const options=combinations(market), feasible=options.filter(o=>o.affordable);
    const offers=market.slots.flatMap(s=>s.players);
    const all=market.roster.concat(offers);
    assert.equal(new Set(all.map(p=>p.portraitId)).size,all.length);
    assert.ok(offers.every(p=>p.portraitId && p.stats.gp>0));
    assert.equal(options.length,18);
    assert.ok(feasible.length>=3 && feasible.length<options.length);
    report.combinations+=options.length;
    report.affordable+=feasible.length;
    report.renewAll+=Number(options[0].affordable);
    report.allOffersFeasible+=Number(offers.every(p=>feasible.some(o=>o.picks.includes(p.id))));
    report.canSignMostExpensiveThree+=Number(Math.max(...options.map(o=>o.committed))<=market.budget);
    budgets.push(market.budget);
    affordableCounts.push(feasible.length);
    salaries.push(...offers.map(p=>p.salary));
    report.rosterWithFiveFreeAgents=all.length;
    for (const {position,players,metrics} of market.slots) {
      report.positions[position]=(report.positions[position]||0)+1;
      report.naturalExpiries+=Number(players[0].contractYears===1);
      const sorted=players.slice().sort((a,b)=>a.salary-b.salary);
      const metric=metrics[0],low=sorted[0].measures[metric.id].value,high=sorted.at(-1).measures[metric.id].value;
      if (Number.isFinite(low) && Number.isFinite(high) && (low-high)*(metric.lowerIsBetter?-1:1)>0)
        report.leastExpensiveLeadsPremium++;
      for (const p of players) {
        appearances.push(p.stats.gp);
        report.missingCardValues+=metrics.slice(0,3).filter(m=>!Number.isFinite(p.measures[m.id].value)).length;
      }
    }
    const draft={...state,offseason:market};
    for (const {picks,committed,affordable} of options) {
      const apply=()=>Market.apply(world,draft,{step:'confirm',picks});
      if (!affordable) { assert.throws(apply,{code:'VALIDATION'}); continue; }
      const now=performance.now();
      const final=apply(),{offseason}=final;
      Market.validate(world,final);
      saves.push(performance.now()-now);
      assert.equal(offseason.snapshot.payroll,market.underContract+committed);
      assert.equal(offseason.snapshot.remaining,market.budget-committed);
      if (picks===feasible[0].picks) {
        const text=JSON.stringify(offseason);
        sizes.push(text.length);
        compressed.push(gzipSync(text).length);
      }
    }
  }
  assert.equal(report.allOffersFeasible,count);
  assert.equal(report.canSignMostExpensiveThree,0);
  const range=values=>[Math.min(...values),Math.max(...values)];
  const median=values=>Number(values.sort((a,b)=>a-b)[Math.floor(values.length/2)].toFixed(2));
  return {...report,budget:range(budgets),salary:range(salaries),affordableCounts:range(affordableCounts),
    appearances:range(appearances),archiveCharacters:range(sizes),archiveGzipBytes:range(compressed),
    medianGenerationMs:median(times),medianConfirmAndValidateMs:median(saves)};
}

if (require.main===module) {
  const count=Number(process.argv[2]||10);
  console.log(JSON.stringify(sports.map(s=>calibration(s,count)),null,2));
}
module.exports={calibration};
