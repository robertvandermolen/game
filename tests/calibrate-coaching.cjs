'use strict';
// Deterministic noninteractive study. No network, storage service or live records.
// node tests/calibrate-coaching.cjs [games per sport] [paired trials per sport]
const {fixture,sports} = require('./fixtures/board.cjs');
const engine = require('../backend/apps_script/CoachEngine.gs');
const assert = require('node:assert/strict');
const {gzipSync} = require('node:zlib');

function inputFor(sportKey, i) {
  const {state,league} = fixture(sportKey, {generatorVersion:4, seed:'sideline-roster-'+sportKey+'-'+i});
  return {sportKey, home:i%2, seed:'sideline-game-'+sportKey+'-'+i, win:0.5, draw:sportKey.endsWith('soccer')?0.2:0,
    players:[league.roster,league.opponents[0].roster],starters:state.season.starters.slice(0,2),
    usageAdjustment:state.season.decision.usageAdjustment};
}

function run(input, i, matched) {
  const start = performance.now();
  let game = engine.start(input);
  const firstMs = performance.now()-start, firstEvent = game.tape.length;
  function decide() {
    const options = game.pending.options;
    game = engine.choose(input,game,options[(i+game.calls.length)%options.length].id);
  }
  for (let j=0;j<8;j++) decide();
  const checkpoint = game;
  assert.ok(checkpoint.awaitingControls && !checkpoint.finished);
  const e = game.calls[7].event;
  game = engine.control(input,checkpoint,{frequency:0,returnClose:true});
  const returns = [];
  while (!game.finished) {
    const {event,options,title,eventIndex,closeReturn} = game.pending;
    assert.ok(closeReturn && options.length >= 2 && !event.outcome && eventIndex === game.tape.length);
    returns.push({eventIndex,title,period:event.period,clock:event.clock,score:event.scoreBefore,options:options.map(o=>o.label)});
    decide();
  }
  const ms = performance.now()-start;
  const {homeScore,awayScore,details} = engine.result(input,game);
  const metrics = {sport:input.sportKey,i,firstMs,firstEvent,ms,personal:game.calls.length,
    eligible:game.calls.length+game.automaticCount,events:game.tape.length,eighth:[e.period,e.clock,e.scoreBefore,game.calls[7].eventIndex],
    returns,homeScore,awayScore,margin:Math.abs(homeScore-awayScore),extra:details.overtimes ||
      (details.innings ? details.innings-details.regulationInnings : 0),sets:details.sets?.length,
    deuce:details.sets?.some((s,j)=>Math.max(...s)>(j===4?15:25)),
    two:details.twoPoints?.some(Boolean),walkoff:details.innings ? homeScore>awayScore &&
      details.lineScore.home.at(-1)>=homeScore-awayScore : undefined};
  function size(g) {
    const json = JSON.stringify(g);
    return {chars:json.length,encoded:gzipSync(json).toString('base64').length};
  }
  Object.assign(metrics,size(game));
  if (matched) {
    // Repeat the assistant's recorded play whenever prompted. This isolates
    // involvement from selection and proves the slider cannot improve odds.
    const baseline = engine.control(input,checkpoint,{frequency:0,returnClose:false});
    assert.ok(baseline.finished && baseline.calls.length===8);
    metrics.matched = [];
    let count=0;
    for (const frequency of [0,25,50,75,100]) {
      let same = engine.control(input,checkpoint,{frequency,returnClose:false});
      while (!same.finished) {
        const idx=same.pending.eventIndex;
        same=engine.choose(input,same,baseline.tape[idx][11]);
      }
      const personal=same.calls.length-8, eligible=baseline.automaticCount-checkpoint.automaticCount;
      assert.ok(personal>=count && personal<=eligible && (frequency!==100 || personal===eligible));
      count=personal;
      assert.deepEqual(same.cursor,baseline.cursor);
      assert.deepEqual(engine.result(input,same),engine.result(input,baseline));
      metrics.matched.push({frequency,personal,eligible,...size(same)});
    }
  }
  return metrics;
}
if (require.main===module) {
  for (const sport of sports) {
    for (let i=0;i<Number(process.argv[2]||100);i++) {
      console.log(JSON.stringify(run(inputFor(sport,i),i,i<Number(process.argv[3]||10))));
    }
  }
}
module.exports={inputFor,run};
