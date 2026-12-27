// No browser or transport. Exercise both home dates from a real Week 10
// checkpoint. When the restricted models are absent only their inputs are
// replaced. Both paths resolve actual, recorded sport engine events.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync,existsSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {gzipSync} from 'node:zlib';
import {ready,Fixtures,sports,kickoff,delegate,finish} from './fixtures/tickets.cjs';

const require=createRequire(import.meta.url);
const Engine=require('../backend/apps_script/Continuous.gs');
const Season=require('../backend/apps_script/Season.gs');
const Decisions=require('../site/assets/live-decisions.js');
const Tactics=require('../site/assets/tactics.js');
const Money=require('../site/assets/ticket-math.js');
const Poll=require('../backend/apps_script/Poll.gs');
const clone=x=>JSON.parse(JSON.stringify(x));
const restricted=['PracticeModel','StrategyModel','TicketModel'].every(name=>
  existsSync(new URL('../.local/deployment/'+name+'.gs',import.meta.url)));
const bad={code:'VALIDATION'};
function isolated() {
  const scope={PracticeCore:{ready:p=>!!p?.plan,effects:()=>({})},
    ContinuousCoach:{...Engine,strategy:input=>({matrix:Tactics.matrix(input),estimate:.45})},
    TicketMath:Money,TicketModel:{
      context:()=>({venue:'Test Court',day:'Friday',headline:'Senior Night',capacity:1000,
        min:1,max:20,initial:7,giveawayCost:1250,familyPercent:48,
        curves:{none:[1300,65],giveaway:[1500,65],family:[1450,57]}}),
      turnout:()=>.98,
      history:(_seed,_sport,view)=>view.games.filter(g=>g.homeId==='student').slice(-5).map(g=>({
        gameId:g.id,round:g.round,opponentName:view.teams.find(t=>t.id===g.awayId).name,
        opponentId:g.awayId,capacity:1000,price:5,promotion:'none',
        attendance:900,gross:4500,cost:0,net:4500,groups:0}))
    }};
  for(const name of ['TicketOffice','Fixtures']) {
    const url=new URL('../backend/apps_script/'+name+'.gs',import.meta.url);
    scope.require=createRequire(url);
    runInNewContext(readFileSync(url,'utf8'),scope);
  }
  return scope.FixtureCore;
}
const F=restricted && !process.env.FIXTURE_STUBS ? Fixtures : isolated();

function calendar(games) {
  assert.equal(games.length,60);
  assert.equal(new Set(games.map(g=>g.id)).size,60);
  const teams=new Set(games.map(g=>g.homeId));
  assert.equal(teams.size,5);
  for (const home of teams) for(const away of teams) if(home!==away) {
    assert.equal(games.filter(g=>g.homeId===home && g.awayId===away).length,3);
  }
  const dates=games.filter(g=>[19,20].includes(g.round) && g.homeId==='student');
  assert.equal(dates.length,2);
  assert.notEqual(dates[0].awayId,dates[1].awayId);
  assert.equal(dates[1].awayId,games.find(g=>g.round===25 && g.awayId==='student').homeId);
}
test('Ticket Office keeps all fixtures balanced for the fixed draw and all 24 flex draws',()=>{
  const {world,state}=ready('womens-soccer',{},F);
  const p=F.poll(state), old=Season.scoreHistory(world,p.segments.slice(0,-1));
  const current=Season.scoreHistory(world,p.segments);
  assert.deepEqual(current.schedule.map(g=>g.id),old.schedule.map(g=>g.id));
  assert.deepEqual(current.schedule.filter((g,i)=>g.homeId!==old.schedule[i].homeId).map(g=>g.round),[20,25]);
  // Exercise rotations without assigning any scores or generating fixtures.
  function visit(order,remaining) {
    if (!remaining.length) {
      const segments=[{fromRound:11,fixtureOrder:order,games:[]},{throughRound:18,coachedGameId:'checkpoint',games:[]}];
      calendar(Season.scoreHistory(world,segments).schedule);
    }
    for (const id of remaining) visit([...order,id],remaining.filter(n=>n!==id));
  }
  visit([0],[1,2,3,4]);
  const legacy=ready('baseball',{generatorVersion:1},F);
  calendar(Season.scoreHistory(legacy.world,F.poll(legacy.state).segments).schedule);
});

for (const sport of sports) test(sport+' · both home dates, four mode orders, frozen sales and film',()=>{
  const {world,state:original}=ready(sport,{},F);
  const before=clone(original), earlier9=clone(F.project(world,original)), earlier10=clone(F.project10(world,original));
  const prior=clone(F.project11(world,original));
  assert.deepEqual(clone(original),before);
  assert.equal(F.complete11(original),false);
  assert.equal(F.has11(original),false);
  const view=Season.scoreHistory(world,F.poll(original).segments);
  calendar(view.schedule);
  assert.equal(prior.history.length,5);
  assert.deepEqual(prior.history.map(r=>r.gameId).sort(),view.games.filter(g=>g.homeId==='student').slice(-5).map(g=>g.id).sort());
  const base={...kickoff(prior.next,'start'),price:prior.context.initial,promotion:'none'};
  for(const changes of [{price:prior.context.min-1},{price:prior.context.max+1},{price:3.1},
      {price:'4'},{promotion:'bogus'},{percent:10},{mode:'play'},{actual:23},{gameId:'wrong'},
      {starterIds:base.starterIds.slice().reverse()},{step:'draft'}]) {
    assert.throws(()=>F.apply(world,original,{...base,...changes},11),bad);
    assert.deepEqual(clone(original),before);
  }
  assert.throws(()=>F.apply(world,original,base,10),bad);
  assert.throws(()=>F.apply(world,F.through9(original),base,11),bad);
  let firstGate;
  for (const modes of [['simulate','simulate'],['start','start'],['simulate','start'],['start','simulate']]) {
    let state=clone(original);
    const save=change=>F.apply(world,state,change,11);
    const read=()=>clone(F.project11(world,state));
    const reconnect=()=>{
      const prior=clone(state);
      state=clone(state);
      F.validate(world,state);
      const page=read();
      assert.deepEqual(clone(state),prior,'reload is read-only');
      assert.deepEqual(clone(F.through10(state)),before);
      assert.deepEqual(clone(F.project10(world,state)),earlier10);
      return page;
    };
    const batch=(live,action,digit)=>{
      const coaching={};
      F.validate(world,state,coaching);
      const entry={action,nonce:digit.repeat(32)};
      const projected=Decisions.advance(live,entry);
      const request={stage:'call',step:'batch',syncId:live.game.syncId,entries:[entry]};
      const old=live.game.events.length, calls=live.game.calls.length;
      state=F.append(coaching.fixtureInput,state,request);
      const saved=read().next;
      assert.deepEqual(saved,projected);
      const delta=clone(F.delta(world,state,old,calls));
      assert.equal(delta.stage,saved.stage);
      assert.deepEqual(delta.game.events,saved.game.events.slice(old));
      assert.throws(()=>F.append(coaching.fixtureInput,state,request),bad);
      return saved;
    };
    for (const [i,step] of modes.entries()) {
      const {context,next}=read();
      assert.equal(next.stage,'pregame');
      assert.equal(next.round,19+i);
      assert.equal(next.home,0);
      assert.equal(next.minimumCalls,0);
      assert.equal(next.preview.fixtures.find(g=>g.id===next.gameId).homeId,'student');
      const promotion=i?'family':'giveaway',price=context.initial;
      const action={...kickoff(next,step),price,promotion};
      let comparison;
      if(modes[0]===modes[1]) {
        const alternate=clone(state);
        // Holding all earlier results fixed, changing the price or offer
        // cannot affect a single official play. Conversely the same sale
        // must settle identically in either gameplay mode.
        const sameSale=step==='start';
        F.apply(world,alternate,{...action,step:'simulate',...(sameSale ? {} :
          {price:context.max,promotion:'none'})},11);
        comparison=clone(F.project11(world,alternate)).results[i];
      }
      save(action);
      assert.ok(F.has11(state));
      assert.throws(()=>save(action),bad);
      let locked;
      if(step==='start') {
        const active=reconnect();
        assert.equal(active.next.mode,'play');
        assert.equal(active.next.game.calls.length,0);
        assert.equal(active.next.stage,'call');
        locked=clone(state.fixtures.active.ticket);
        assert.ok(locked.actual);
        assert.ok(!Object.hasOwn(active.context,'actual'));
        assert.throws(()=>save({...action,step:'simulate'}),bad);
        assert.throws(()=>save(finish),bad);
        let live=active.next;
        const personal=modes[0]!==modes[1];
        if(personal) {
          live=batch(live,{stage:'call',step:'choose',optionId:'play-0',index:0,eventIndex:0},'a');
          assert.equal(live.game.calls.length,1);
          live=batch(live,delegate(live,{frequency:50,returnClose:true}),'b');
          assert.equal(live.game.returnClose,true);
          assert.equal(live.game.frequency,50);
        }
        if(live.stage==='call') live=batch(live,delegate(live),'c');
        assert.equal(live.stage,'finish');
        assert.equal(live.game.calls.length,Number(personal));
        assert.deepEqual(clone(state.fixtures.active.ticket),locked);
        save(finish);
        assert.throws(()=>save(finish),bad);
        assert.deepEqual(clone(F.replay(world,state,next.gameId)).game,live.game);
      } else assert.throws(()=>F.replay(world,state,next.gameId),bad);
      const page=reconnect(), result=page.results[i], {ticket,game}=result;
      assert.equal(result.mode,step==='start'?'play':'simulate');
      assert.equal(game.id,next.gameId);
      assert.equal(game.homeId,'student');
      assert.equal(ticket.price,price);
      assert.equal(ticket.promotion,promotion);
      assert.deepEqual(ticket.projected,Money.project(context,price,promotion));
      assert.deepEqual(ticket.actual,Money.totals(context,price,promotion,ticket.actual.attendance));
      if(locked)assert.deepEqual(ticket.actual,locked.actual,'attendance was committed before play');
      if(comparison) {
        if(step==='start')assert.deepEqual(ticket.actual,comparison.ticket.actual);
        else assert.deepEqual(game,comparison.game);
      }
      if(!i) {
        if(!firstGate)firstGate=ticket.actual;
        assert.deepEqual(ticket.actual,firstGate,'mode and final score cannot change this sale');
      }
      assert.equal(F.complete11(state),i===1);
      assert.equal(page.summary,i?true:null);
      assert.equal(page.results.length,i+1);
      const poll=Poll.project(world,F.poll(state),state.coach.history.concat(F.history(state)));
      assert.equal(poll.completedGames,15+i);
      assert.equal(poll.throughRound,19+i);
      assert.equal(poll.games.filter(g=>g.id===game.id).length,1);
      assert.deepEqual(poll.games.find(g=>g.id===game.id),game);
    }
    const final=read();
    assert.equal(final.next,null);
    assert.equal(final.context,null);
    assert.equal(new Set(state.fixtures.finals.map(r=>r.gameId)).size,6);
    assert.doesNotMatch(JSON.stringify(final),/"(?:seed|archive|recordings|effects|scenario|turnout|votes)":/);
    assert.deepEqual(clone(F.project(world,state)),earlier9);
    assert.throws(()=>save(base),bad);
    for(const damage of [row=>row.ticket.actual.net++,row=>row.ticket.projected.attendance++,
        row=>row.ticket.history[0].gameId='wrong',row=>delete row.ticket]) {
      const snapshot=clone(state);
      damage(snapshot.fixtures.finals[4]);
      assert.throws(()=>F.validate(world,snapshot),bad);
    }
    const compressed=gzipSync(JSON.stringify({...state,fixtures:{...state.fixtures,recordings:{}}})).toString('base64').length;
    assert.ok(compressed<3200000);
    if(modes.every(step=>step==='start')) console.log(sport,'compressed account with both dates excluding separate films',compressed);
    F.clear11(state);
    assert.deepEqual(clone(state),before);
  }
});
