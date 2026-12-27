'use strict';
// Nonplayable checks with hand-built prices and a one-game prior ledger.
// The deployment's restricted scenario source is not needed here.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {runInNewContext} = require('node:vm');
const math = require('../site/assets/ticket-math.js');
const market = {
  venue:'Test Field',day:'Tuesday',headline:'An afternoon game.',
  min:1,max:25,initial:10,capacity:100,giveawayCost:200,familyPercent:50,
  curves:{none:[125,7.5],giveaway:[133,7.5],family:[129,6.5]}
};
const clone = x=>JSON.parse(JSON.stringify(x));

test('Ticket arithmetic matches across browser and server for every supported selection',()=>{
  const browser = {};
  runInNewContext(readFileSync(require.resolve('../site/assets/ticket-math.js'),'utf8'),browser);
  const prior = clone(market);
  for (const offer of ['none','giveaway','family']) {
    const [a,b]=market.curves[offer];
    let previous=Infinity;
    for (let p=1;p<=25;p++) {
      const predicted=math.project(market,p,offer);
      assert.deepEqual(clone(browser.TicketMath.project(market,p,offer)),predicted);
      const q=Math.max(0,Math.min(100,Math.round(a-b*p)));
      const groups=offer==='family'?Math.floor(q/8):0;
      const cost=offer==='giveaway'?200:p*groups;
      assert.deepEqual(predicted,{attendance:q,gross:p*q,cost,net:p*q-cost,groups});
      assert(q<=previous);
      previous=q;
    }
  }
  assert.deepEqual(market,prior);
  assert.equal(math.project(market,1,'none').attendance,100);
  assert.equal(math.project(market,25,'giveaway').net,-200);
  assert.equal(math.totals(market,10,'family',15).cost,10);
  assert.equal(math.totals(market,10,'family',16).cost,20);
  for (const price of [NaN,0,26,1.1,'5',null,true]) assert(!math.valid(market,price,'none'));
  for (const promotion of ['toString','__proto__','other',['none'],null]) assert(!math.valid(market,1,promotion));
});

test('Saved ticket evidence survives an unavailable market, a different final and a new publication',()=>{
  const game={id:'g-19',round:19,status:'scheduled',homeId:'student',awayId:'away'};
  const prior={id:'g-17',round:17,homeId:'student',awayId:'away'};
  const view={schedule:[game],games:[prior],teams:[{id:'student',name:'Stars'},{id:'away',name:'Comets'}]};
  let draws=0;
  const scope={
    TicketMath:math,SeasonCore:{scoreHistory:()=>view},FixtureCore:{poll:()=>({segments:[]})},
    TicketModel:{
      context:()=>market,
      history:()=>[{gameId:prior.id,round:17,opponentId:'away',opponentName:'Comets',capacity:100,
        price:5,promotion:'none',attendance:75,groups:0,gross:375,cost:0,net:375}],
      turnout:()=>{draws++;return .97}
    }
  };
  runInNewContext(readFileSync(require.resolve('../backend/apps_script/TicketOffice.gs'),'utf8'),scope);
  const office=scope.TicketOfficeCore;
  const world={sportKey:'softball',roster:[{team:{homeCity:'Mill Creek'}}]};
  const state={seed:'test',fixtures:{active:null,finals:[]}};
  const before=clone(office.project(world,state,game));
  assert.equal(draws,0);
  const sale=clone(office.begin(world,state,game,10,'family'));
  assert.equal(draws,1);
  assert.deepEqual(sale.context,before.context);
  assert.deepEqual(sale.history,before.history);
  assert.equal(sale.projected.attendance,64);
  assert.equal(sale.actual.attendance,62);
  assert.equal(sale.actual.cost,70);
  scope.TicketModel={};
  state.fixtures.active={ticket:sale};
  const current=clone(office.project(world,state,game));
  assert.deepEqual(current.context.projected,sale.projected);
  assert(!('actual' in current.context));
  assert.throws(()=>office.begin(world,state,game,12,'none'),{code:'VALIDATION'});
  const final={...game,status:'final',homeScore:3,awayScore:2};
  const posted=clone(office.post(sale,final));
  assert.deepEqual(office.post(sale,{...final,awayScore:5}).actual,posted.actual);
  office.check(posted,game,1,final,view);
  for (const alter of [r=>r.history[0].opponentId='other',r=>r.actual.cost++,
    r=>r.result.homeScore++,r=>r.promotion='none',r=>r.context.private=true]) {
    const changed=clone(posted);
    alter(changed);
    assert.throws(()=>office.check(changed,game,1,final,view),{code:'VALIDATION'});
  }
  state.fixtures={active:null,finals:[{ticket:posted}]};
  const ledger=clone(office.project(world,state,null));
  assert.equal(ledger.history.at(-1).attendance,sale.actual.attendance);
  assert.equal(ledger.history.at(-1).net,sale.actual.net);
  assert.equal(draws,1);
});
