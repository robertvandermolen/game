// Nonplayable fictional fixtures exercise the same server selectors, save
// rules, opportunity data and scored games that feed the student interface.
const test = require('node:test');
const assert = require('node:assert/strict');
const {fixture, sports, at} = require('./fixtures/board.cjs');
const Week2 = require('../backend/apps_script/Week2.gs');
const League = require('../backend/apps_script/League.gs');
const Season = require('../backend/apps_script/Season.gs');

const clone = x => JSON.parse(JSON.stringify(x));
const rates = (sport, id) => Week2.catalog(sport).find(r => r.id === id);
const calc = (sport, position, stats, id) => Week2.calculate({position, stats}, rates(sport,id));
const focus = {
  basketball: {PG:'astTo',SG:'efgPct',SF:'tsPct',PF:'offensiveRebounds:gp',C:'blocks:gp'},
  soccer: {GK:'saves:shotsFaced',DEF:'tacklesWonPct',MID:'keyPasses90',FWD:'goals:shots'},
  volleyball: {S:'assists:sets',L:'receptionErrorPct',MB:'blocks:sets',OH:'hitting:attacks',OPP:'kills:attacks'},
  football: {QB:'passCompletions:passAttempts',RB:'rushYards:rushAttempts',WR:'catchPct',TE:'yardsTarget',
    OL:'sacksAllowedPct',DL:'sacks100',LB:'tackles100',DB:'interceptions:gp',K:'xpPct',P:'inside20Pct'},
  diamond: {P:'whip',C:'caughtStealingPct',IF:'fieldingPct',OF:'stealPct'}
};
for (const sport of sports) test(sport + ' · every role has appropriate opportunities in scouting, selection and play', () => {
  const {state, league, org} = fixture(sport, {generatorVersion:3});
  const view = Week2.gateLeague(league,true), raw = Week2.gateLeague(league,false);
  const season = Season.project(state.season,league,true);
  const family = sport.replace(/^(mens|womens)-/,'');
  assert.equal(state.generatorVersion,3);
  assert.doesNotThrow(() => League.validate(clone(state),org));
  assert.equal(raw.rates.length,0);
  assert.ok(raw.roster.every(p=>!p.rateValues));
  assert.ok(season.games.every(g=>g.details.statsVersion === 2));
  for (const {position} of view.config.positions) {
    const id = (focus[family] || focus.diamond)[position];
    const players = view.roster.filter(p=>p.position===position);
    assert.ok(players.some(p=>Number.isFinite(p.rateValues[id]?.value)),position+' '+id);
    assert.ok(season.statistics.find(s=>s.id==='rate:'+id)?.positions.includes(position));
    for (const p of players) for (const [key, rate] of Object.entries(p.rateValues)) {
      assert.equal(rate.display === 'Unavailable', rate.value == null, key);
      assert.ok(!rate.formula.includes('undefined'));
      if (rate.value !== null) assert.ok(rate.denominator > 0);
    }
  }
  for (const game of season.games) for (const [i,box] of game.boxScores.entries()) {
    const t = box.totals, other = game.boxScores[1-i].totals;
    if (family === 'soccer') {
      assert.ok(t.keyPasses<=t.shots-t.goals && t.interceptions<=other.passAttempts-other.passCompletions);
      assert.ok(t.tacklesWon<=t.tackles && t.passCompletions<=t.passAttempts);
    }
    if (family === 'volleyball') {
      assert.equal(t.receptionErrors,other.aces);
      assert.ok(t.attackErrors>=other.blocks);
      assert.ok(box.players.filter(p=>['L','S'].includes(p.position)).every(p=>!p.stats.kills && !p.stats.blocks));
    }
    if (family === 'football') {
      assert.equal(t.targets,t.passAttempts);
      assert.equal(t.passBlockSnaps,5*(t.passAttempts+t.sacksAllowed));
      assert.ok(box.players.every(p=>(p.stats.receptions||0)<=(p.stats.targets||0) && (p.stats.targets||0)<=p.stats.snaps));
    }
    if (['baseball','softball'].includes(family)) {
      assert.equal(t.plateAppearances,t.ab+t.hbp+t.walks+t.sacHits+t.sacFlies);
      assert.equal(t.plateAppearances,other.battersFaced);
      assert.equal(t.battingStrikeouts,other.strikeouts);
      assert.equal(t.caughtStealing,other.runnersCaught);
      assert.equal(t.steals,other.stealsAllowed);
      assert.equal(t.outs,t.putouts);
      assert.equal(t.earnedRuns+t.unearnedRuns,other.runs);
    }
  }
});

for (const sport of ['baseball','softball']) test(sport+' · recognizable sabermetrics can be saved and reloaded for both players', () => {
  const {league} = fixture(sport,{generatorVersion:3});
  const view = Week2.gateLeague(league,true);
  for (const [position,ids] of [
    ['P',['era','whip','pitchingKRate','pitchingBBRate']],
    ['IF',['battingAverage','onBase','slugging','ops','iso','walkRate','strikeoutRate']]
  ]) {
    const [a,b] = view.roster.filter(p=>p.position===position);
    const slotId = view.lineupConfig.slots.find(s=>s.positions.includes(position)).id;
    for (const rateId of ids) {
      const decision = {slotId,starterId:a.id,alternativeId:b.id,rateId};
      const draft = Week2.save(league,null,{decisions:[decision],confirm:false,recordedAt:at});
      assert.deepEqual(Week2.validateSaved(league,clone(draft)),draft);
      assert.equal(draft.decisions[0].starter.value,a.rateValues[rateId].value);
      assert.equal(draft.decisions[0].alternative.value,b.rateValues[rateId].value);
    }
  }
  const pitcher = view.roster.find(p=>p.position==='P');
  assert.equal(Boolean(pitcher.rateValues.ops),sport==='softball');
  assert.equal(calc(sport,'P',{outs:64,earnedRuns:7},'era').value,7*(sport==='softball'?21:27)/64);
  assert.equal(calc(sport,'P',{outs:64,hitsAllowed:11,walksAllowed:3},'whip').value,42/64);
  assert.equal(calc(sport,'P',{battersFaced:40,strikeouts:9},'pitchingKRate').value,22.5);
  assert.equal(calc(sport,'P',{battersFaced:40,walksAllowed:2},'pitchingBBRate').value,5);
  const stats = {ab:40,hits:13,hr:2,triples:1,doubles:3,hbp:1,sacFlies:2,walks:5,sacHits:2,plateAppearances:50,battingStrikeouts:11};
  const get = id => calc(sport,'C',stats,id);
  assert.equal(get('battingAverage').display,'.325');
  assert.equal(get('onBase').value,19/48);
  assert.equal(get('slugging').value,24/40);
  assert.equal(get('ops').value,19/48 + 24/40);
  assert.equal(get('iso').value,11/40);
  assert.equal(get('strikeoutRate').display,'22.0%');
  assert.equal(get('walkRate').display,'10.0%');
  assert.equal(calc(sport,'C',{...stats,ab:0},'ops').value,null);
  assert.equal(calc(sport,'C',{...stats,sacFlies:null},'ops').value,null);
  assert.equal(calc(sport,'P',{strikeouts:11,outs:15},'pitchingKRate').value,null);
});

test('OPS pools two raw fractions, preserving zero at-bats and excluding missing observations', () => {
  const sport='baseball', stat=Season.statistics(sport).find(s=>s.id==='rate:ops');
  const game = stats => ({participated:true,stats:{gp:1,ab:4,hits:1,walks:0,hbp:0,sacFlies:0,doubles:0,triples:0,hr:0,...stats}});
  const logs = [game({doubles:1}),game({ab:0,hits:0,walks:2}),game({hits:0}),game({hbp:null}),{participated:false,stats:{}}];
  const result = Season.analysis({position:'IF',logs},stat,sport);
  assert.equal(result.n,2);
  assert.deepEqual(result.values,[.75,null,0,null,null]);
  assert.deepEqual(result.opportunities,[4,2,4,null,null]);
  assert.deepEqual(result.atBats,[4,0,4,null,null]);
  assert.equal(result.rate.value,3/10+2/8);
  assert.notEqual(result.average,result.rate.value);
});

test('weighted shooting, per-90, negative outcomes and strict position guards', () => {
  const stats={fgm:6,fga:12,threePm:3,points:17,fta:4,turnovers:0,assists:5};
  assert.equal(calc('basketball','SG',stats,'efgPct').value,62.5);
  assert.equal(calc('basketball','SG',stats,'tsPct').value,1700/(2*(12+0.44*4)));
  assert.equal(calc('basketball','PG',stats,'astTo').value,null);
  assert.equal(calc('soccer','MID',{minutes:135,keyPasses:3},'keyPasses90').value,2);
  assert.equal(calc('volleyball','L',{kills:3,attacks:8,attackErrors:0},'hitting:attacks').value,null);
  assert.equal(calc('football','DL',{interceptions:3,gp:4},'interceptions:gp').value,null);
  for (const [sport,id] of [['soccer','goalsAllowed90'],['volleyball','receptionErrorPct'],['football','sacksAllowedPct'],
    ['baseball','whip'],['baseball','strikeoutRate'],['softball','pitchingBBRate']]) {
    assert.ok(Season.statistics(sport).find(s=>s.id==='rate:'+id).lowerIsBetter);
  }
  assert.equal(rates('baseball','pitchingKRate').lowerIsBetter,false);
});

test('older lineups and playing-time snapshots retain their exact labels, formulas, vectors and missing fields',()=>{
  const {league,state,org} = fixture('baseball',{generatorVersion:2});
  assert.ok(state.season.games.every(g=>g[5].statsVersion===undefined));
  const players=league.roster.filter(p=>p.position==='IF');
  assert.equal(calc('baseball','IF',players[0].stats,'walkRate').value,null);
  const old = Week2.catalog('baseball',true).find(r=>r.id==='hits:ab');
  function snapshot(p){return {id:p.id,name:p.name,position:p.position,...Week2.calculate(p,old)};}
  const saved = {decisions:[{slotId:'1B',starterId:players[0].id,alternativeId:players[1].id,rateId:old.id,
    rateLabel:old.label,starter:snapshot(players[0]),alternative:snapshot(players[1]),recordedAt:at}],confirmed:false,updatedAt:at,unfilledSlotIds:[]};
  saved.assignments=Week2.fill(league.roster,Week2.lineupConfig('baseball'),saved.decisions);
  assert.deepEqual(Week2.validateSaved(league,clone(saved)),saved);
  const season = clone(state.season);
  season.decision=null;
  const legacy = Season.project(season,league,true,true);
  const pair = legacy.pairs.find(p=>p.statisticIds.includes('rate:hits:ab'));
  const action={starterId:pair.starterId,reserveId:pair.reserveId,statisticId:'rate:hits:ab',adjustment:'same',confirm:true,recordedAt:at};
  state.season=Season.applyDecision(season,league,action,true);
  const oldState=clone(state);
  assert.doesNotThrow(()=>League.validate(state,org));
  const segment=Season.playSegment({...league,season:state.season},[],9);
  const history=Season.extendedHistory({...league,season:state.season},[segment]);
  assert.ok(Season.usageHistory(history,segment).players.every(p=>p.logs.length===7));
  assert.deepEqual(state,oldState);
  state.season.decision.snapshot.starter.analysis.average=12345;
  assert.throws(()=>League.validate(state,org),e=>e.leagueCode==='VALIDATION');
});
