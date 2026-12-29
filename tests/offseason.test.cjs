'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {existsSync} = require('node:fs');
const {ready,sports,combinations} = require('./fixtures/offseason.cjs');
const Market = require('../backend/apps_script/Offseason.gs');
const League = require('../backend/apps_script/League.gs');
const Season = require('../backend/apps_script/Season.gs');
const Rates = require('../backend/apps_script/Week2.gs');
const Playoffs = require('../backend/apps_script/Playoffs.gs');
const Fixtures = require('../backend/apps_script/Fixtures.gs');
const Reset = require('../backend/apps_script/WeekReset.gs');
const privateModels = ['PracticeModel','StrategyModel','TicketModel','TrainingModel'].every(k=>
  existsSync(__dirname+'/../.local/deployment/'+k+'.gs'));
const invalid={code:'VALIDATION'};
const sum=(rows,fn)=>rows.reduce((n,r)=>n+fn(r),0);
const ids=players=>players.map(p=>p.id);
const pay=players=>sum(players,p=>p.salary);
const copy=state=>JSON.parse(JSON.stringify(state));

test('Offseason requires a final bracket. Portrait pools match the approved sport and keeper assets.',async ()=>{
  const {default:catalog}=await import('../site/assets/portraits/catalog.mjs');
  for (const sport of sports) {
    assert.throws(()=>Market.project({sportKey:sport},{}),invalid);
    assert.throws(()=>Market.apply({sportKey:sport},{},{step:'save',picks:[null,null,null]}),invalid);
    for (const position of new Set(Rates.lineupConfig(sport).slots.flatMap(s=>s.positions))) {
      const approved=Object.keys(catalog[sport]).filter(face=>sport!=='womens-soccer'||
        (position==='GK')===!!catalog[sport][face].keeper);
      assert.deepEqual(new Set(League.portraitPool(sport,position)),new Set(approved));
    }
  }
});

function verifySamples(world,state,market) {
  const segments=Playoffs.poll(Fixtures.poll(state),state.playoffs).segments;
  const games=Season.extendedHistory(world,segments).games;
  const catalog=Rates.catalog(world.sportKey);
  const all=world.roster.concat(world.opponents.flatMap(t=>t.roster));
  for (const {players,metrics,position} of market.slots) for (const [j,p] of players.entries()) {
    const prior=all.find(r=>r.id===p.id);
    for (const key of ['id','position','number','name','age','experience','contractYears']) assert.equal(p[key],prior[key]);
    assert.equal(p.salary%1000,0);
    assert.equal(p.previousSalary,prior.salary);
    assert.equal(p.own,j===0);
    assert.equal(p.position,position);
    assert.deepEqual(p.team,{...prior.team,id:p.own?'student':world.opponents.find(t=>t.roster.includes(prior)).id});
    assert.ok(League.portraitPool(world.sportKey,position).includes(p.portraitId));
    if (p.own) assert.equal(p.portraitId,prior.portraitId);
    const appearances=games.flatMap(g=>g.boxScores.flatMap(b=>b.players.filter(r=>r.playerId===p.id && r.participated))).map(r=>r.stats);
    assert.equal(appearances.length,p.stats.gp);
    assert.ok(appearances.length>0 && appearances.length<=market.games);
    for (const key of Object.keys(p.stats)) assert.equal(p.stats[key],sum(appearances,s=>s[key]));
    const logs=position==='P' && ['baseball','softball'].includes(world.sportKey)
      ? appearances.filter(s=>s.battersFaced||s.outs||s.hitsAllowed||s.walksAllowed||s.earnedRuns) : appearances;
    for (const m of metrics) {
      const observed=p.measures[m.id];
      if (!m.rate) {
        const rows=logs.filter(s=>Number.isFinite(s[m.id]) && (m.id!=='cleanSheets'||s.minutes>=90) &&
          (m.id!=='runnersCaught'||s.runnersCaught+s.stealsAllowed>0));
        assert.equal(observed.games,rows.length);
        assert.equal(observed.value,rows.length ? sum(rows,s=>s[m.id]) : null);
        continue;
      }
      const r=catalog.find(r=>r.id===m.id);
      assert.ok(r.positions.includes(position));
      assert.deepEqual(m.rate,r);
      const keys=[...new Set([r.numeratorTerms,r.denominatorTerms,r.secondNumeratorTerms||[],r.secondDenominatorTerms||[]].flat().map(t=>t.key))];
      const rows=logs.filter(s=>keys.every(key=>Number.isFinite(s[key])));
      const stats=rows.length?Object.fromEntries(keys.map(k=>[k,sum(rows,s=>s[k])])):{};
      const actual=Rates.calculate({stats,position},r);
      assert.equal(observed.games,rows.length);
      for (const key of ['value','formula','display','numerator','denominator','components']) assert.deepEqual(observed[key],actual[key]);
      if (m.id==='era') assert.equal(r.multiplier,world.sportKey==='softball'?21:27);
      if (m.id==='ops') assert.equal(observed.components.length,2);
    }
    const first=metrics[0];
    const values=logs.map(stats=>first.rate?Rates.calculate({stats,position},first.rate).value:stats[first.id]);
    const {n,sampleSD}=Season.summary(values);
    assert.deepEqual(p.spread,{n,sampleSD});
  }
}

// Force the current terms in a copy of each fictional fixture, leaving the
// actual historical boxes unchanged. Exercise every specialist, even when
// none of the default contracts at the position was due to expire.
function verifyRoles(world,state) {
  const positions=[...new Set(world.roster.map(p=>p.position))];
  for (let offset=0;offset<positions.length;offset+=3) {
    const due=positions.slice(offset,offset+3);
    const roster=world.roster.map(p=>({...p,contractYears:due.includes(p.position)?1:2}));
    const scenario={...world,roster};
    const market=Market.project(scenario,state);
    for (const position of due)
      assert.ok(market.slots.some(s=>s.position===position),'Missing '+position+' offers');
    verifySamples(scenario,state,market);
  }
}

for (const [i,sport] of sports.entries()) test(sport+' · frozen evidence, all contract combinations, preservation and reset',
  {skip:!privateModels},()=>{
    const {world,state,org}=ready(sport,{seed:'offseason-checkpoint-'+sport,generatorVersion:i%4+1});
    const original=copy(state), market=League.projectOffseason(state,world);
    assert.deepEqual(market,Market.project(world,copy(state)));
    assert.equal(market.games,24);
    assert.equal(market.previousPayroll,world.payroll);
    assert.equal(market.underContract,world.payroll-pay(market.slots.map(s=>({salary:s.players[0].previousSalary}))));
    assert.deepEqual(market.slots.map(s=>s.players.length),[3,3,2]);
    assert.equal(new Set(market.slots.map(s=>s.position)).size,3);
    const visible=market.roster.concat(market.slots.flatMap(s=>s.players));
    assert.equal(new Set(ids(visible)).size,world.roster.length+5);
    assert.equal(new Set(visible.map(p=>p.portraitId)).size,visible.length);
    assert.doesNotMatch(JSON.stringify(market),/"(?:seed|report|leagueId|recommendation|rating|adjustment|history|squads)":/);
    verifySamples(world,state,market);
    verifyRoles(world,state);

    const options=combinations(market), ok=options.filter(o=>o.affordable);
    assert.equal(options.length,18);
    assert.ok(ok.length>=3 && ok.length<18);
    const initial=ok[0].picks.slice();
    initial[1]=null;
    const saved=League.apply(state,org,{type:'offseason',change:{step:'save',picks:initial}});
    assert.equal(League.completion(saved).week15,false);
    assert.deepEqual(League.projectOffseason(copy(saved),world),{...market,picks:initial});
    for (const option of options) {
      const {picks,affordable,committed}=option;
      const submit=()=>Market.apply(world,saved,{step:'confirm',picks});
      if (!affordable) { assert.throws(submit,invalid); continue; }
      const final=submit(), snapshot=final.offseason.snapshot;
      Market.validate(world,final);
      assert.ok(Market.complete(final.offseason));
      assert.equal(snapshot.committed,committed);
      assert.equal(snapshot.remaining,market.budget-committed);
      assert.equal(snapshot.payroll,market.underContract+committed);
      assert.equal(snapshot.payroll,pay(snapshot.roster));
      assert.equal(snapshot.roster.length,world.roster.length);
      assert.deepEqual(ids(snapshot.roster),ids(market.roster).concat(picks));
    }

    // Every partial selection is accepted exactly when at least one complete
    // affordable combination still includes it. Replacement refunds the old bid.
    for (const a of [null,...ids(market.slots[0].players)])
      for (const b of [null,...ids(market.slots[1].players)])
        for (const c of [null,...ids(market.slots[2].players)]) {
          const picks=[a,b,c], canFinish=ok.some(o=>picks.every((id,i)=>!id || id===o.picks[i]));
          const replace=()=>Market.apply(world,saved,{step:'save',picks});
          if (canFinish) assert.deepEqual(replace().offseason.picks,picks);
          else assert.throws(replace,invalid);
        }
    const picks=ok.at(-1).picks;
    for (const change of [{step:'confirm',picks:initial},{step:'save',picks:[picks[0],picks[0],picks[2]]},
      {step:'confirm',picks,salary:0},{step:'confirm',picks:picks.slice(0,2)},{step:'save',picks:[null,null,'missing']}])
      assert.throws(()=>Market.apply(world,saved,change),invalid);
    const final=League.apply(copy(saved),org,{type:'offseason',change:{step:'confirm',picks}});
    assert.ok(League.completion(final).week15);
    assert.deepEqual(final,{...original,offseason:final.offseason});
    assert.deepEqual(state,original);
    assert.deepEqual(saved.offseason,{...market,picks:initial});
    assert.deepEqual(League.projectOffseason(copy(final),world),final.offseason);
    for (const step of ['save','confirm']) assert.throws(()=>Market.apply(world,final,{step,picks}),invalid);
    const damaged=copy(final);
    damaged.offseason.snapshot.payroll++;
    assert.throws(()=>Market.validate(world,damaged),invalid);
    const reset=Reset.resetFrom(final,org,'week15');
    assert.deepEqual(reset.league,state);
    assert.deepEqual(Market.project(world,reset.league),market);
    const beforeBracket=Reset.resetFrom(final,org,'week14');
    assert.equal(beforeBracket.league.playoffs,undefined);
    assert.equal(beforeBracket.league.offseason,undefined);
    assert.deepEqual(beforeBracket.league.fixtures,state.fixtures);
    assert.deepEqual(beforeBracket.league.boardReports,state.boardReports);
  });
