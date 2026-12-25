const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const League = require('../backend/apps_script/League.gs');
const { createFixtureLeague } = require('./fixtures/league.cjs');
const Week2 = require('../backend/apps_script/Week2.gs');
const sports = ['mens-basketball','womens-basketball','mens-soccer','womens-soccer','mens-volleyball','womens-volleyball','football','baseball','softball'];
const clone = v => JSON.parse(JSON.stringify(v));
const at = '2026-12-21T12:00:00.000Z';
function fixture(sport = 'basketball', seed = 'week-two-fixture-seed-0001', version = 4) {
  const org = {sport:sport.replace(/^(mens|womens)-/,''),homeCity:'Terre Haute',nickname:'Mustangs',logoId:'mustangs',primaryColor:'#0D2C6C',secondaryColor:'#61AEE1'};
  const state = createFixtureLeague(League,{sport,organization:org,seed,leagueId:'league-fixture-0001'},version);
  return {org,state,project:s => League.project(s,org)};
}
function choicesFor(league) {
  const result = [], used = new Set();
  for (const slot of Week2.lineupConfig(league.sportKey).slots) {
    const eligible = league.roster.filter(p => slot.positions.includes(p.position));
    const starter = eligible.find(p => !used.has(p.id)), alternative = eligible.find(p => p.id !== starter?.id);
    if (!starter || !alternative) continue;
    const rate = Week2.catalog(league.sportKey).find(r => r.positions.includes(starter.position) && Week2.calculate(starter,r).value !== null && Week2.calculate(alternative,r).value !== null);
    if (!rate) continue;
    result.push({slotId:slot.id,starterId:starter.id,alternativeId:alternative.id,rateId:rate.id}); used.add(starter.id);
    if (result.length === 3) return result;
  }
  throw new Error('Fewer than three supported decisions');
}
function rejects(fn) { assert.throws(fn,e=>e.code==='VALIDATION'); }

test('existing v1 players retain byte-identical identity, totals, reports and all assigned portraits for every sport', () => {
  // Baseline for this seed before the approved pools expanded. Other soccer
  // candidates, baseball and softball had explicit nulls in these saves.
  const soccerPortraits = {
    'r-1':'ws28', 'r-2':'ws20', 'r-3':'ws26', 'r-4':'ws05', 'r-5':'ws15', 'r-6':'ws39',
    'r-7':'ws24', 'r-8':'ws08', 'r-9':'ws19', 'r-10':'ws32', 'r-11':'ws09', 'r-12':'ws16',
    'r-13':'ws06', 'r-14':'ws07', 'r-15':'ws30', 'r-16':'ws04', 'r-17':'ws11', 'r-18':'ws17',
    'c-1':'ws29', 'c-2':'ws02', 'c-3':'ws10', 'c-4':'ws13', 'c-6':'ws03', 'c-7':'ws12', 'c-8':'ws27', 'c-10':'ws14'
  };
  const hashes = ['dfe94dcce0caa66f874d61da71f076ed4544c205f324de49c03033f72256b6bb','56d26ceca3eec3d9c574f399a060c480ace87db5e5de81b54a960a9734f48e01','3ed697cd0e182117cce481bb6fbc39ea5a054b3ff07e32b0986961740849b681','8ff5d2e9e5dc092a864ee666da9b5306ff907efde1a7d784db0d98c2bc7e339f','bf7c25f1a1d36e4295bdf7627ece2aae57a54b224729ec4436ba91c6b7e1a215','1b4e7b5f4218e9aeae11409e5d915ee048a02db749165b434441392bad7e480b','1c84d864a6ce2029175f412ea1f31e10ad656b2291c6f92756a645e691c76f66','4f508dee80575e23755ecf4fc04b7bb90152b2a40e870941cf09e0d557410664','70c6cb01e33d444d842b8f8282a86bfcbd2eaf7271c96d48e5af77df68c43b9b'];
  sports.forEach((sport,i)=>{
    const f=fixture(sport,'legacy-compatible-seed-0001',1);delete f.state.recruitingEvents;delete f.state.recruitingHistoryComplete;
    if (['womens-soccer','baseball','softball'].includes(sport)) {
      const assigned = sport === 'womens-soccer' ? soccerPortraits : {};
      for (const id of Object.keys(f.state.portraitAssignments)) f.state.portraitAssignments[id] = assigned[id] ?? null;
    }
    const saved = clone(f.state), p = f.project(f.state);
    assert.deepEqual(f.state, saved, 'Reading an old save must not persist cosmetic assignments');
    // Verify every fill, then undo only the new fills for the original full-record checksum.
    // signingPreview is a new UI projection, not part of a v1 player.
    const players = p.roster.concat(p.candidates).map(({signingPreview, ...player}) => {
      assert.ok(player.portraitId);
      return saved.portraitAssignments[player.id] === null ? { ...player, portraitId: null } : player;
    }).concat(...p.opponents.map(t => t.roster));
    assert.equal(crypto.createHash('sha256').update(JSON.stringify(players)).digest('hex'),hashes[i]);
    assert.ok(p.recruitingHistory.every(e=>!e.interviewHistoryAvailable && e.signedAt===null));
  });
});

test('every position has valid rate choices, uses underlying totals, and defaults to totals in both weeks', () => {
  for (const sport of sports) {
    const f=fixture(sport), p=f.project(f.state), unlocked=Week2.gateLeague(p,true), locked=Week2.gateLeague(p,false);
    const players=p.roster.concat(p.candidates);
    for (const position of p.config.positions) {
      const player=players.find(p=>p.position===position.position);
      const rates=Week2.catalog(sport).filter(r=>r.positions.includes(position.position));
      assert.ok(rates.length>0,`${sport} ${position.position}`);
      assert.ok(rates.some(r=>Week2.calculate(player,r).value!==null));
      for (const rate of rates) {
        assert.ok(rate.numeratorTerms.every(t=>!Week2.derivedKeys.includes(t.key)),rate.id);
        assert.ok(rate.denominatorTerms.every(t=>!Week2.derivedKeys.includes(t.key) && t.key!=='ip'),rate.id);
        const result=Week2.calculate(player,rate);
        if(result.value!==null) {
          if (rate.id === 'ops') assert.equal(result.value, result.components.reduce((sum,c) => sum+c.numerator/c.denominator,0));
          else assert.equal(result.value,result.numerator*rate.multiplier/result.denominator);
        }
      }
    }
    for(const view of [locked,unlocked]) assert.ok(view.config.rosterColumns.every(c=>!Week2.derivedKeys.includes(c.key)));
    assert.deepEqual(p,f.project(f.state),'Projection must not mutate saved source');
    assert.ok(locked.rates.length===0 && locked.lineup===null && locked.lineupConfig===null);
    for(const player of locked.roster.concat(locked.candidates,...locked.opponents.map(t=>t.roster),...locked.recruitingHistory.map(e=>e.player))) {
      assert.ok(!player.rateValues);
      assert.ok(Week2.derivedKeys.every(k=>!Object.hasOwn(player.stats,k)));
      assert.doesNotMatch(JSON.stringify(player.report),/\d\.\d+ ERA/);
    }
  }
});

test('exact rate accuracy, percentage formatting, zero and missing opportunities, innings notation',()=>{
  const basketball=Week2.catalog('basketball').find(r=>r.id==='fgm:fga');
  let c=Week2.calculate({position:'PG',stats:{fgm:60,fga:200}},basketball);
  assert.equal(c.value,30);assert.equal(c.display,'30.0%');assert.match(c.formula,/60.*200.*30.0%/);
  for(const stats of [{fgm:0,fga:0},{fgm:2},{fgm:2,fga:null},{fgm:2,fga:-1},{fgm:2,fga:'4'}]) assert.equal(Week2.calculate({position:'PG',stats},basketball).value,null);
  assert.equal(Week2.calculate({position:'PG',stats:{fgm:0,fga:20}},basketball).value,0);
  assert.equal(Week2.calculate({position:'GK',stats:{fgm:60,fga:200}},basketball).value,null);
  const era=Week2.catalog('baseball').find(r=>r.id==='era');
  assert.equal(Week2.calculate({position:'P',stats:{earnedRuns:7,outs:64,ip:'21.1'}},era).value,7*27/64);
  const hitting=Week2.catalog('volleyball').find(r=>r.id==='hitting:attacks');
  assert.equal(Week2.calculate({position:'OH',stats:{kills:2,attackErrors:4,attacks:10}},hitting).display,'-0.200');
  assert.ok(!Week2.catalog('football').find(r=>r.id==='receivingYards:receptions').positions.includes('OL'));
});

test('history keeps all original recruits and separates signed, shortlisted and other available records',()=>{
  const f=fixture(), original=f.project(f.state), selected=original.candidates.find(p=>p.recruitable);
  let state=League.apply(f.state,f.org,{type:'interview',playerId:selected.id,questionId:'role',recordedAt:at});
  state=League.apply(state,f.org,{type:'shortlist',playerId:selected.id,selected:true,recordedAt:at});
  state=League.apply(state,f.org,{type:'sign',playerId:selected.id,recordedAt:at});
  const other=f.project(state).candidates[0];
  state=League.apply(state,f.org,{type:'shortlist',playerId:other.id,selected:true,recordedAt:at});
  const history=f.project(clone(state)).recruitingHistory;
  assert.equal(history.length,18);const entry=history.find(e=>e.player.id===selected.id);
  assert.equal(entry.status,'signed');assert.equal(entry.signedAt,at);assert.equal(entry.cost,selected.salary);assert.deepEqual(entry.player,original.recruitingHistory.find(e=>e.player.id===selected.id).player);
  assert.deepEqual(entry.interviews,[{questionId:'role',recordedAt:at}]);assert.ok(entry.considered);
  assert.equal(history.find(e=>e.player.id===other.id).status,'shortlisted');
  assert.ok(history.filter(e=>e.status==='available').every(e=>!e.considered));
  while(!f.project(state).complete) { const p=f.project(state).candidates.find(p=>p.recruitable);state=League.apply(state,f.org,{type:'sign',playerId:p.id,recordedAt:at}); }
  assert.equal(f.project(clone(state)).recruitingHistory.length,18);
  const remaining=f.project(state).candidates[0].id;
  for(let i=0;i<6;i++) state=League.apply(state,f.org,{type:'shortlist',playerId:remaining,selected:i%2===0,recordedAt:at});
  assert.equal(state.recruitingEvents.filter(e=>e[0]==='shortlist'&&e[1]===remaining).length,2,'Repeated toggles retain first recorded activity without unbounded cell growth');
});

test('every sport supports three decisions on existing roster without recruiting and fills eligible unique starters',()=>{
  const expected={basketball:5,soccer:11,volleyball:7,football:24,baseball:9,softball:9};
  for(const sport of sports) {
    const f=fixture(sport), p=f.project(f.state), config=Week2.lineupConfig(sport), choices=choicesFor(p);
    assert.equal(config.slots.length,expected[sport.replace(/^(mens|womens)-/,'')]);
    let state=League.apply(f.state,f.org,{type:'lineup',decisions:choices.slice(0,2),confirm:false,recordedAt:at});
    assert.equal(state.week2.decisions.length,2);assert.equal(state.week2.confirmed,false);
    state=League.apply(state,f.org,{type:'lineup',decisions:choices,confirm:true,recordedAt:at});
    const saved=f.project(clone(state)).lineup;assert.equal(saved.confirmed,true);assert.equal(saved.decisions.length,3);
    const ids=saved.assignments.map(a=>a.playerId).filter(Boolean);assert.equal(ids.length,new Set(ids).size);
    assert.ok(saved.assignments.every(a=>!a.playerId||config.slots.find(s=>s.id===a.slotId).positions.includes(p.roster.find(player=>player.id===a.playerId).position)));
    for(const choice of choices) assert.deepEqual(saved.assignments.find(a=>a.slotId===choice.slotId),{slotId:choice.slotId,playerId:choice.starterId,source:'student'});
    for(const decision of saved.decisions) { assert.ok(decision.starter.statistics && decision.alternative.statistics);assert.ok(decision.starter.denominator>0 && decision.alternative.denominator>0); }
    const later=League.apply(state,f.org,{type:'lineup',decisions:choices,confirm:false,recordedAt:'2026-12-22T12:00:00.000Z'});
    assert.deepEqual(later.week2.decisions,state.week2.decisions,'Unchanged decisions retain their original snapshots/time');
    const recruit=f.project(state).candidates.find(p=>p.recruitable);
    const withSigning=League.apply(state,f.org,{type:'sign',playerId:recruit.id,recordedAt:at});
    assert.deepEqual(withSigning.week2,state.week2,'Later recruiting preserves saved choices and lineup');
    assert.deepEqual(f.state.signedIds,[]);
  }
});

test('lineup validation rejects duplicate choices, wrong positions, missing rates and forged supporting statistics',()=>{
  const f=fixture(),p=f.project(f.state),choices=choicesFor(p);
  const apply=(decisions,confirm=true)=>League.apply(f.state,f.org,{type:'lineup',decisions,confirm,recordedAt:at});
  rejects(()=>apply(choices.slice(0,2)));
  rejects(()=>apply([choices[0],choices[0],choices[2]]));
  rejects(()=>apply([{...choices[0],alternativeId:choices[0].starterId},...choices.slice(1)]));
  rejects(()=>apply([{...choices[0],rateId:'era'},...choices.slice(1)]));
  rejects(()=>apply([{...choices[0],starterId:p.candidates[0].id},...choices.slice(1)]));
  rejects(()=>apply([{...choices[0],starter:{value:999}},...choices.slice(1)]));
  const saved=apply(choices),corrupt=clone(saved);corrupt.week2.assignments[0].playerId=corrupt.week2.assignments[1].playerId;rejects(()=>League.validate(corrupt,f.org));
  const forged=clone(saved);forged.week2.decisions[0].starter.value=999;rejects(()=>League.validate(forged,f.org));
  const partial=Week2.save({sportKey:'basketball',roster:p.roster.slice(0,1)},null,{decisions:[],confirm:false,recordedAt:at});
  assert.ok(partial.unfilledSlotIds.length>=4);
});

test('opportunities and independent efficiencies yield total/rate reversals across new sport rosters',()=>{
  for(const sport of sports) {
    let found=false;
    for(let seed=0;seed<8&&!found;seed++) {
      const f=fixture(sport,`opportunity-sample-${seed}`),p=f.project(f.state);
      for(const rate of Week2.catalog(sport)) {
        const players=p.roster.filter(player=>rate.positions.includes(player.position));
        for(const a of players) for(const b of players) {
          if(a.id===b.id||a.position!==b.position)continue;
          const x=Week2.calculate(a,rate),y=Week2.calculate(b,rate);
          if(x.value!==null&&y.value!==null&&x.numerator>y.numerator&&x.value<y.value)found=true;
        }
      }
    }
    assert.ok(found,`${sport}: opportunity comparisons should occur without a recommended player`);
  }
});
