'use strict';
// Nonplayable trials. Build actual anonymous Week 13 checkpoints and play
// independent tournament seeds against frozen regular-season evidence.
const assert=require('node:assert/strict');
const {ready,plan,sports}=require('./fixtures/training.cjs');
const {Fixtures:F,kickoff}=require('./fixtures/game-plan.cjs');
const P=require('../backend/apps_script/PlayoffSeason.gs');

function checkpoint(sport,options={}) {
  const f=ready(sport,{generatorVersion:4,...options});
  for(let i=0;i<2;i++) {
    F.apply(f.world,f.state,plan(F.project13(f.world,f.state).next),13);
    F.apply(f.world,f.state,kickoff(F.project13(f.world,f.state).next,'simulate'),13);
  }
  assert.ok(F.complete13(f.state));
  return f;
}
function simulate(data,seed,counters) {
  const {field,squads}=data, {regions,teams}=field, winners=[];
  const record=id=>teams[id].wins*2+teams[id].draws;
  for(let slot=0;slot<11;slot++) {
    const pair=slot<4 ? regions[slot].slice(1) : slot<8 ? [regions[slot-4][0],winners[slot-4]] :
      slot===10 ? winners.slice(8,10) : winners.slice(4+2*(slot-8),6+2*(slot-8));
    const {winner,scores,extra}=P.play(field,pair,slot,seed,squads);
    const loser=pair.find(id=>id!==winner);
    assert.ok(pair.includes(winner));
    assert.ok(scores.every(v=>Number.isSafeInteger(v) && v>=0));
    if (scores[0]===scores[1]) {
      assert.match(field.sportKey,/soccer/);
      assert.match(extra,/penalties/);
    } else assert.equal(pair[scores[0]>scores[1] ? 0 : 1],winner);
    winners.push(winner);
    counters.games++;
    if (record(winner)!==record(loser)) {
      counters.decisions++;
      if (record(winner)>record(loser)) counters.stronger++;
    }
    if (slot<8 && teams[winner].seed>teams[loser].seed) counters.regionalUpsets++;
    if (extra.includes('penalties')) counters.shootouts++;
    if (extra.includes('overtime')) counters.overtimes++;
    if (extra.includes('innings')) counters.extraInnings++;
    if (slot===10 && winner==='student') counters.studentTitles++;
    if (loser==='student') counters.studentEliminations++;
    if (slot===10) counters.titlesBySeed[teams[winner].seed-1]++;
  }
  return winners;
}
function counters() {
  return {games:0,decisions:0,stronger:0,regionalUpsets:0,shootouts:0,overtimes:0,extraInnings:0,
    studentTitles:0,studentEliminations:0,titlesBySeed:[0,0,0]};
}
if (require.main===module) {
  const samples=Number(process.argv[2]||12), repeats=Number(process.argv[3]||24);
  for(const sport of process.argv[4] ? [process.argv[4]] : sports) {
    const summary={sport,samples,repeats,places:[0,0,0,0,0],...counters()};
    for(let i=0;i<samples;i++) {
      const key='fictional-playoffs-'+sport+'-'+i;
      const {world,state}=checkpoint(sport,{seed:key});
      const data=P.finish(world,state);
      P.validate(world,state,data);
      summary.places[data.field.teams.student.seed-1]++;
      for(let j=0;j<repeats;j++) simulate(data,key+'|postseason|'+j,summary);
    }
    console.log(JSON.stringify(summary));
  }
}
module.exports={checkpoint,simulate,counters,sports};
