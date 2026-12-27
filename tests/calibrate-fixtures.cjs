'use strict';
// Nonplayable paired trials. These synthetic skill changes do not inspect a
// league's private scenario, contract probabilities, or the assistant claims.
const assert = require('node:assert/strict');
const {fixture,sports} = require('./fixtures/board.cjs');
const F = require('../backend/apps_script/Fixtures.gs');
const Engine = require('../backend/apps_script/Continuous.gs');
const {gzipSync}=require('node:zlib');

function inputFor(sport, index) {
  const {league,state} = fixture(sport,{generatorVersion:4,seed:'fictional-fixture-calibration-'+sport+'-'+index});
  const rival=league.opponents[index%4];
  return {sportKey:sport, seed:state.season.seed+'|calibration', minimumCalls:0,
    win:sport.endsWith('soccer')?.4:.5, draw:sport.endsWith('soccer')?.2:0, home:index%2,
    players:[league.roster,rival.roster], teams:[league.roster[0].team,rival],
    starters:[state.season.starters[0],state.season.starters[1+index%4]],
    usageAdjustment:state.season.decision.usageAdjustment};
}
const tests={
  basketball:['shot','fgm','fga','threePm','threePa','shotPower'],
  soccer:['pass','passCompletions','passAttempts','assists','gp','passPower'],
  volleyball:['serve','serviceErrors','serves','aces','serves','servePower'],
  football:['throw','passCompletions','passAttempts','passYards','passAttempts','throwPower'],
  baseball:['bat','hits','ab','hr','ab','batPower'],
  softball:['bat','hits','ab','hr','ab','batPower']
};
function delegate(input,start,plan) {
  return Engine.apply(input,start,{stage:'call',step:'delegate',index:0,eventIndex:0,scope:'game',
    plan,frequency:0,returnClose:false,watch:false});
}
function run(input,i,profile,alternative) {
  const family=input.sportKey.replace(/^(mens|womens)-/,'');
  const [skill,n,d,k,l,second]=tests[family];
  const effects=Object.fromEntries(input.players[0].map((p,j)=>[p.id,{
    [skill]:profile==='mixed'?j%2?.7:-.7:profile==='base'?0:.7,[second]:profile==='cost'?-.7:0
  }]));
  const t=performance.now();
  F.applyForm(input,F.formFor(input,effects));
  const first=Engine.start(input);
  const game = alternative ? delegate(input,first,(i>>1)%2) : F.simulate(input,first);
  const ms=performance.now()-t;
  assert.equal(game.calls.length,0);
  assert.equal(game.finished,true);
  Engine.validate(input,game);
  if (i===0 && !alternative) {
    const exact=F.simulate(input,first);
    assert.deepEqual(exact,game);
  }
  const result=Engine.result(input,game);
  const own=input.home?result.away:result.home;
  const sum=key=>key==='gp'?1:own.reduce((v,p)=>v+(p.stats[key]||0),0);
  const margin=game.score[0]-game.score[1],details=result.details;
  const extended=details.overtimes || (details.innings?details.innings-details.regulationInnings:0);
  return {i,sport:input.sportKey,profile,alternative:!!alternative,skill,
    score:game.score,events:game.tape.length,margin,w:margin>0?1:margin<0?0:.5,
    n:sum(n),d:sum(d),k:sum(k),l:sum(l),extended,set5:details.sets?.length===5,
    ms,size:i<3?gzipSync(JSON.stringify(game)).toString('base64').length:undefined};
}
if (require.main===module) for (const sport of process.argv[3]?[process.argv[3]]:sports) {
  let input;
  const N=Number(process.argv[2]||60);
  for(let i=0;i<N;i++) {
    if(!(i%8))input=inputFor(sport,i/8);
    input.seed='fixture-calibration-'+sport+'-'+i;
    input.home=i%2;
    for(const profile of ['base','lift','cost','mixed']) console.log(JSON.stringify(run(input,i,profile)));
    console.log(JSON.stringify(run(input,i,'base',true)));
  }
}
module.exports={inputFor,run,delegate};
