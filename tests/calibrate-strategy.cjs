'use strict';
// Matched, fictional full-game trials. No DOM, backend service, student or
// interactive session. Run alongside the restricted scouting model.
const assert=require('node:assert/strict');
const {inputFor}=require('./calibrate-fixtures.cjs');
const {sports}=require('./fixtures/board.cjs');
const E=require('../backend/apps_script/Continuous.gs');
const F=require('../backend/apps_script/Fixtures.gs');
const {gzipSync}=require('node:zlib');
const mean=a=>a.reduce((n,v)=>n+v,0)/a.length;
function simulate(input,strategy,x,y,interactive=false,observeBreak) {
  const i={...input,strategy:{...strategy,original:x,current:x,breakIndex:null}};
  const delegate=g=>E.apply(i,g,{stage:'call',step:'delegate',index:0,eventIndex:g.tape.length,
    scope:'game',plan:0,frequency:0,returnClose:false,watch:false});
  const run=interactive==='batch'?g=>E.batch(i,g,{stage:'call',step:'batch',syncId:g.syncId,
    entries:[{nonce:require('node:crypto').createHash('sha256').update(i.seed+'|test|'+g.tape.length)
      .digest('hex').slice(0,32),action:{stage:'call',step:'delegate',index:0,eventIndex:g.tape.length,
      scope:'game',plan:0,frequency:0,returnClose:false,watch:false}}]}):interactive?delegate:g=>F.simulate(i,g);
  const first=run(E.start(i));
  assert.ok(first.atBreak&&!first.finished&&!first.resume);
  assert.equal(first.calls.length,0);
  E.validate(i,first);
  i.strategy.current=y;
  i.strategy.breakIndex=first.tape.length;
  if(observeBreak)observeBreak(first.tape.length);
  const second=run({...first,atBreak:false});
  assert.ok(!second.atBreak&&second.finished);
  E.validate(i,second);
  assert.equal(second.calls.length,0);
  return second;
}
function run(sport,N) {
  const games=[],cells=[[],[],[],[]],opening=[[],[],[],[]],t=performance.now();
  let maxBytes=0, parity=0;
  for(let j=0;j<N;j++){
    // Periodically refresh the entire fictional roster and venue. Within
    // a matched set, all starting conditions and random streams are shared.
    const input=inputFor(sport,j);
    input.seed='gameplan-'+sport+'-'+j;
    F.applyForm(input,F.formFor(input,{}));
    for(const number of [1,2]){
      const strategy={...E.strategy(input,number),number};
      const {matrix,estimate}=strategy;
      const m=matrix.flat();
      for (const value of m)assert.ok(Number.isFinite(value));
      for(const x of [0,50,100,...(number===2?[25,75]:[])]){
        const g=simulate(input,strategy,x,x);
        if(j===0&&x===50){
          const repeated=simulate(input,strategy,x,x,true);
          assert.deepEqual(repeated.tape,g.tape);
          assert.deepEqual(repeated.score,g.score);
          parity++;
        }
        if(j<3)maxBytes=Math.max(maxBytes,gzipSync(JSON.stringify(g)).length);
        const events=g.tape.flatMap(row=>row.tactic?[row.tactic]:[]);
        assert.ok(events.length);
        if(x===0||x===100)assert.ok(events.every(([a])=>a===+(x===0)));
        const [us,them]=g.score;
        for (const [a,d,y] of events)cells[2*a+d].push([m[2*a+d],y]);
        // Count first pitches separately. Later balls, strikes and repeated
        // targets change the outcome model after the reference count.
        for(const row of g.tape)if(row.tactic&&row.clock.includes('0–0 count')){
          const [a,d,y]=row.tactic;
          opening[2*a+d].push([m[2*a+d],y]);
        }
        games.push({x,number,estimate,us,them,win:us===them?.5:+(us>them),
          crossing:m[0]<m[2]&&m[1]>m[3],n:events.length,
          usage:mean(events.map(([a])=>1-a)),response:mean(events.map(([,d])=>1-d)),
          performance:mean(events.map(([, ,y])=>y))});
      }
    }
  }
  function stats(filter){
    const group=games.filter(filter);
    const avg=k=>mean(group.map(r=>r[k]));
    return Object.fromEntries(['usage','response','performance','win','us','them'].map(k=>[k,avg(k)]));
  }
  const group=(n,x)=>stats(g=>g.number===n&&g.x===x);
  const limits=games.filter(g=>g.number===1&&g.x===50);
  const sizes=games.map(g=>g.n);
  return {sport,N,fullGames:games.length,opportunities:sizes.reduce((s,n)=>s+n,0),
    parity,maxBytes,elapsed:performance.now()-t,minimum:Math.min(...sizes),
    crossing:mean(limits.map(g=>+g.crossing)),
    opening:opening.map(rows=>[rows.length,mean(rows.map(r=>r[0])),mean(rows.map(r=>r[1]))]),
    cells:cells.map(rows=>[rows.length,mean(rows.map(r=>r[0])),mean(rows.map(r=>r[1]))]),
    first:[0,50,100].map(x=>group(1,x)),second:[0,25,50,75,100].map(x=>group(2,x)),
    away:stats(r=>r.number===1&&r.x===(r.estimate>.5?0:100)),
    into:stats(r=>r.number===1&&r.x===(r.estimate>.5?100:0))};
}
// Match the production nonce stream against server simulation in the
// same fixture. Different draws should produce similar aggregate rates.
function paired(sport,N) {
  const groups=[[],[]];
  for(let j=0;j<N;j++){
    const input=inputFor(sport,j);
    input.seed='paired-gameplan-'+sport+'-'+j;
    F.applyForm(input,F.formFor(input,{}));
    const number=1+j%2, strategy={...E.strategy(input,number),number};
    for (const [k,mode] of [false,'batch'].entries()){
      let split;
      const g=simulate(input,strategy,70,30,mode,n=>{split=n});
      const before=g.tape.slice(0,split).flatMap(row=>row.tactic?[row.tactic]:[]);
      const after=g.tape.slice(split).flatMap(row=>row.tactic?[row.tactic]:[]);
      const all=before.concat(after);
      groups[k].push([mean(before.map(t=>1-t[0])),mean(after.map(t=>1-t[0])),
        mean(all.map(t=>1-t[1])),mean(all.map(t=>t[2])),g.score[0]-g.score[1]]);
    }
  }
  return {sport,N,metrics:['before','after','response','payoff','margin'],
    modes:groups.map(rows=>rows[0].map((_,k)=>mean(rows.map(row=>row[k]))))};
}
if(require.main===module){
  const compare=process.argv[3]==='--batch';
  for(const sport of process.argv[3]&&!compare?[process.argv[3]]:sports){
    console.log(JSON.stringify((compare?paired:run)(sport,Number(process.argv[2]||48)),(_,v)=>typeof v==='number'?Math.round(v*10000)/10000:v));
  }
}
module.exports={simulate,run,paired};
