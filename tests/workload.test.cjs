'use strict';
// Pure paired contests. No service calls, accounts or private training inputs.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {sports} = require('./fixtures/board.cjs');
const {inputFor,delegate} = require('./calibrate-fixtures.cjs');
const W = require('../backend/apps_script/Workload.gs');
const F = require('../backend/apps_script/Fixtures.gs');
const E = require('../backend/apps_script/Continuous.gs');
const Season = require('../backend/apps_script/Season.gs');
const Film = require('../site/assets/live-film.js');

const groups = {
  basketball:[[0,1,4],[2,3,4]], soccer:[[1,5,8],[3,6,9],[4,7,10]],
  volleyball:[[1,3,4],[2,3,5]], football:[[0,1,2],[0,1,3]],
  baseball:[[0,1,2],[0,1,8]], softball:[[0,1,2],[0,1,8]]
};
function prepare(base,slots,levels) {
  const input = structuredClone(base);
  const roster = input.players[0], old = input.starters[0];
  const orders = slots.map((slot,i)=>({id:old[slot],level:levels[i],formDelta:0}));
  const world = {roster,season:{starters:input.starters}};
  const ids = W.lineup(world,old,orders,input.usageAdjustment);
  assert(Season.validStarters(world,ids));
  assert.deepEqual(old,base.starters[0]);
  input.starters[0] = ids;
  if (!Season.lineupPlan(ids,input.usageAdjustment).applies) input.usageAdjustment = null;
  W.apply(input,orders);
  const form = F.formFor(input,{});
  F.applyForm(input,W.form(input,form,orders));
  return {input,orders};
}
function check(game,input,orders) {
  E.validate(input,game);
  assert.equal(game.finished,true);
  assert.equal(game.calls.length,0);
  const result = E.result(input,game);
  const rows = input.home ? result.away : result.home;
  for (const {id,level} of orders) {
    const row = rows.find(r=>r.player.id===id);
    assert.equal(row.stats.gp,level ? 1 : 0);
    if (level===0) {
      assert.deepEqual(row.stats,{gp:0});
      assert(!game.tape.some(e=>e.active[0].includes(id)||e.deltas.some(d=>!d[0]&&d[1]===id)));
    }
  }
  for (const e of game.tape) {
    assert.equal(e.active[0].length,new Set(e.active[0]).size);
  }
  return rows;
}
function replay(input,game) {
  // A resumed film must reproduce the same substitutions, observations
  // and score without the original simulation seed or any model state.
  const data = JSON.parse(JSON.stringify(input));
  delete data.seed;
  const film = Film.open(data);
  film.replay(game.opening,read=>{
    film.start(read);
    film.stop();
    if (film.s.scene.ceremony) {film.run(0,read);film.stop();}
  })();
  for (const row of game.tape) {
    film.aim(row.aim);
    film.replay(row.film,read=>{film.run(row.choice,read);film.stop();})();
    assert.deepEqual(film.s.board.slice(0,2),row.score);
    assert.deepEqual(film.deltas(),row.deltas);
  }
  assert.equal(film.s.mode,'end');
}
for (const sport of sports) test(sport+' · temporary roles, legal replacements, clean replay and no rest appearances',()=>{
  const family = sport.replace(/^(mens|womens)-/,'');
  const base = inputFor(sport,2);
  const original = structuredClone(base);
  const prior = structuredClone(base);
  F.applyForm(prior,F.formFor(prior,{}));
  const normal = F.simulate(prior,E.start(prior));
  const tally = [0,0,0,0];
  for (const [index,slots] of groups[family].entries()) {
    for (const level of [0,1,2,3]) {
      const {input,orders} = prepare(base,slots,[level,level,level]);
      const initial = E.start(input);
      const game = F.simulate(input,initial);
      const rows = check(game,input,orders);
      if (level===2) assert.deepEqual(game.tape,normal.tape);
      if (index===0) {
        const handedOff = delegate(input,initial,1);
        check(handedOff,input,orders);
        if (level===1) replay(input,handedOff);
      }
      for (const {id} of orders) {
        const {stats:s,player} = rows.find(r=>r.player.id===id);
        tally[level]+=s.minutes||s.sets||s.snaps||(player.position==='P'?s.pitches:s.plateAppearances)||0;
      }
    }
    const {input,orders} = prepare(base,slots,[0,1,3]);
    const game = delegate(input,E.start(input),0);
    check(game,input,orders);
    replay(input,game);
  }
  assert.equal(tally[0],0);
  assert(tally[1]>0 && tally[1]<tally[2],JSON.stringify(tally));
  assert.deepEqual(base,original);
});
test('the server rejects unavailable reserves and invalid orders and bounds fixture adjustments',()=>{
  const base = inputFor('womens-basketball',1);
  const {input,orders} = prepare(base,[0,1,2],[2,2,2]);
  const ids = input.starters[0];
  const players = input.players[0];
  const planned = orders.map(o=>({...o,level:0}));
  assert.throws(()=>W.lineup({roster:players.filter(p=>ids.includes(p.id))},ids,planned),{code:'VALIDATION'});
  assert.throws(()=>W.apply(input,planned),{code:'VALIDATION'});
  assert.throws(()=>W.apply(input,[orders[0],orders[0],orders[1]]),{code:'VALIDATION'});
  assert.throws(()=>W.apply(input,[...orders.slice(0,2),{...orders[2],level:4}]),{code:'VALIDATION'});
  const before = F.formFor(input,{});
  const after = W.form(input,structuredClone(before),orders.map((o,j)=>({...o,formDelta:j===0?1.25:-1.25})));
  assert.deepEqual(before[1],after[1]);
  for (const [i,p] of players.entries()) {
    if (!orders.some(o=>o.id===p.id)) assert.deepEqual(after[0][i],before[0][i]);
    else {
      assert.notDeepEqual(after[0][i],before[0][i]);
      assert(after[0][i].every(n=>Math.abs(n)<=1));
    }
  }
});

test('additional role demand follows only the substitute actually taking over',()=>{
  const base = inputFor('mens-basketball',4);
  const {input,orders} = prepare(base,[0,1,4],[0,1,2]);
  const slots = base.starters[0], rotation = Film.open(input).G.rotation;
  const reserve = input.starters[0][0];
  assert.equal(rotation.length,1);
  assert.equal(rotation[0].p.id,slots[1]);
  const partners = [reserve,rotation[0].sub.id];
  const players = input.players[0];
  const before = F.formFor(input,{});
  for (const order of orders) {
    order.reserveForm=Object.fromEntries(players.map(p=>[p.id,-.3]));
  }
  const after = W.form(input,structuredClone(before),orders,slots);
  assert.deepEqual(after[1],before[1]);
  for (const [i,p] of players.entries()) {
    if (partners.includes(p.id)) assert.notDeepEqual(after[0][i],before[0][i]);
    else assert.deepEqual(after[0][i],before[0][i]);
  }
});
