'use strict';
// Nonplayable engine tests. The scouting fixture supplies an opening belief
// directly, so none of these tests needs a private module or live deployment.
const test=require('node:test');
const assert=require('node:assert/strict');
const {sports}=require('./fixtures/board.cjs');
const {inputFor}=require('./calibrate-fixtures.cjs');
const E=require('../backend/apps_script/Continuous.gs');
const F=require('../backend/apps_script/Fixtures.gs');
const Tactics=require('../site/assets/tactics.js');
const Film=require('../site/assets/live-film.js');
const {simulate}=require('./calibrate-strategy.cjs');

function option(input,game,index) {
  return E.apply(input,game,{stage:'call',step:'choose',optionId:'play-'+index,
    eventIndex:game.tape.length,index:game.calls.length});
}
function handoff(input,game) {
  return E.apply(input,game,{stage:'call',step:'delegate',scope:'game',returnClose:false,
    plan:0,frequency:0,watch:false,index:game.calls.length,eventIndex:game.tape.length});
}
function firstOpportunity(input) {
  const start=E.start(input);
  const sample=F.simulate(input,start);
  const f=Film.open(input);
  f.replay(start.opening,read=>{
    f.start(read);f.stop();
    if(f.s.scene.ceremony){f.run(0,read);f.stop()}
  })();
  let game=start;
  for(const row of sample.tape) {
    if(f.s.scene.tactics)return {game,choices:f.s.scene.tactics};
    f.replay(row.film,read=>{f.run(row.choice,read);f.stop()})();
    game=option(input,game,row.choice);
    assert.equal(game.tape.at(-1).choice,row.choice);
  }
  assert.fail('Expected a tactical opportunity in the first period of play');
}

for(const sport of sports)test(sport+' · personal decisions, independent responses and strategic replay',()=>{
  const input=inputFor(sport,1);
  F.applyForm(input,F.formFor(input,{}));
  const matrix=Tactics.matrix(input);
  const strategy={number:2,original:100,current:100,breakIndex:null,matrix,estimate:.56};
  input.strategy=strategy;
  assert.deepEqual(Tactics.matrix(input),matrix);
  for(const row of matrix)for(const value of row){
    assert.ok(Number.isFinite(value));
    if(!sport.endsWith('basketball')&&sport!=='football')assert.ok(value>=0&&value<=1);
  }
  const {game,choices}=firstOpportunity(input);
  const first=handoff(input,game);
  const personal=option(input,game,choices[1][0]);
  const second=handoff(input,personal);
  const manual=second.tape.filter(e=>e.tactic),automated=first.tape.filter(e=>e.tactic);
  assert.ok(first.atBreak&&second.atBreak);
  assert.ok(manual.length>1&&automated.length>1);
  assert.equal(manual[0].tactic[0],1);
  assert.equal(manual[0].tacticAutomatic,false);
  assert.equal(automated[0].tactic[0],0);
  assert.equal(automated[0].tacticAutomatic,true);
  assert.equal(manual[0].tactic[1],automated[0].tactic[1],
    'The current choice cannot change the already committed response');
  assert.ok(manual.slice(1).every(e=>e.tactic[0]===0&&e.tacticAutomatic));
  assert.ok(automated.every(e=>e.tactic[0]===0));
  assert.throws(()=>handoff(input,second),{code:'VALIDATION'});
  const split=second.tape.length;
  const adjusted={...input,strategy:{...strategy,breakIndex:split,current:0}};
  const final=handoff(adjusted,{...second,atBreak:false});
  assert.equal(final.finished,true);
  assert.equal(final.atBreak,false);
  assert.deepEqual(final.tape.slice(0,split),second.tape);
  assert.ok(final.tape.slice(split).some(row=>row.tactic));
  assert.ok(final.tape.slice(split).every(row=>!row.tactic||row.tactic[0]===1));
  E.validate(adjusted,final);
  const replay=simulate(input,strategy,100,0,true);
  assert.deepEqual(replay.tape,simulate(input,strategy,100,0,false).tape);
  const invalid={...final,tape:final.tape.map(row=>row.tactic?{...row,tactic:[2,0,0]}:row)};
  assert.throws(()=>E.validate(adjusted,invalid),{code:'VALIDATION'});
});

test('The opponent acts only on observable history and varies its responses',()=>{
  function history(estimate,number,sequence,slider) {
    const m=Tactics.open({sportKey:'football',players:[[],[{number,name:'Fictional '+number+' Player'}]],strategy:{estimate,current:slider}});
    const result=[m.rate()];
    for(const a of sequence){m.begin(true,()=>.5);m.record(a,4);result.push(m.rate())}
    return result;
  }
  const repeated=Array(20).fill(0);
  assert.deepEqual(history(.58,21,repeated,0),history(.58,21,repeated,100));
  const stable=history(.23,22,repeated,50);
  const changes=history(.58,22,repeated,50);
  assert.ok(Math.abs(stable.at(-1)-stable[0])<.1);
  assert.ok(changes.at(-1)-changes[0]>.25);
  const switched=history(.58,22,repeated.concat(Array(12).fill(1)),50);
  assert.ok(switched.at(-1)<.2);
  const alternating=Array.from({length:20},(_,i)=>i%2);
  const estimates=Array.from({length:99},(_,i)=>history(.56,i,alternating,50).at(-1));
  assert.ok(Math.max(...estimates)-Math.min(...estimates)>.4);
});
