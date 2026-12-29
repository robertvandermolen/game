// Nonplayable, in-memory controller checks with the private models when
// available. Fail a journaled request, restore it, and retry the same ID.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {existsSync,readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import {prepared,kickoff,resume,delegate,finish,Fixtures,sports} from './fixtures/game-plan.cjs';
import {ready as ticketReady} from './fixtures/tickets.cjs';
import {createSession,validateRecord,validateCoach} from '../site/assets/api.js';
const require=createRequire(import.meta.url);
const runtime={LeagueCore:require('../backend/apps_script/League.gs'),Week2Core:require('../backend/apps_script/Week2.gs'),
  WeekResetCore:require('../backend/apps_script/WeekReset.gs')};
for (const file of ['Core','Admin']) runInNewContext(readFileSync(new URL('../backend/apps_script/'+file+'.gs',import.meta.url),'utf8'),runtime);
const {SportsStorage:Storage,AdminCore:Admin,WeekResetCore:Reset}=runtime;
const restricted=['PracticeModel','StrategyModel'].every(name=>existsSync(new URL('../.local/deployment/'+name+'.gs',import.meta.url)));
const clone=x=>JSON.parse(JSON.stringify(x));
const hash=x=>createHash('sha256').update(x).digest('hex');
const at='2026-12-27T17:00:00.000Z', gameId='league-001', accessCode='fictional-only', sessionToken='X'.repeat(43);

function service(f) {
  const db={held:false,lockedCalls:0,commits:0,backups:[],journal:null,fail:false,features:{featureVersion:4,features:{},receipts:[],
    weeks:Object.fromEntries(Array.from({length:9},(_,i)=>['week'+(i+1),true]))}};
  db.rows=[{gameId,enabled:true,codeHash:hash(accessCode),state:Storage.normalizeState({
    league:f.state,sport:f.org.sport,organization:f.org,updatedAt:at,version:20,receipts:[]})}];
  db.meta=clone(Admin.normalizeMeta(null,db.rows,at));
  const locked=()=>{db.lockedCalls++;assert.ok(db.held);};
  function recover() {
    locked();
    if (!db.journal) return;
    const {rows,nextMeta,nextFeatureState}=db.journal;
    db.rows=rows;db.meta=nextMeta;
    if (nextFeatureState) db.features=nextFeatureState;
    db.journal=null;
    db.commits++;
  }
  function commit(plan) {
    locked();
    assert.equal(db.journal,null);
    db.journal=clone(plan);
    if(db.fail){db.fail=false;throw Error('Interruption during fictional transaction');}
    recover();
  }
  const deps={
    adminTokenHash:hash('Z'.repeat(43)),hash,newId:randomUUID,now:()=>at,
    isConfigured(){locked();return true;},flush:locked,recover,
    lock:{tryLock(){if(db.held)return false;return db.held=true;},releaseLock(){locked();db.held=false;}},
    readFeatureState(){locked();return clone(db.features);},
    effectiveFeatures:(row,flags)=>Admin.effectiveFeatures(db.meta,row.gameId,flags),
    repository:{readAll(){locked();return clone(db.rows);},writeState(){assert.fail('Bypassed the journal');}},
    recordStudentActivity(row,request,rows,next) {
      const updated=rows.map(r=>r.gameId===row.gameId && next ? {...r,state:next} : r);
      commit({rows:updated,nextMeta:Admin.recordStudentEvent(db.meta,row,request,at,next,updated)});
    },
    handleDashboard(request,rows) {
      locked();
      if(request.sessionToken!==sessionToken)Storage.fail('AUTH','Instructor session required.',false);
      const admin=Admin.createService({hash,newId:randomUUID,now:()=>at,newToken:()=>'T'.repeat(43),
        normalizeState:Storage.normalizeState,projectRecord:Storage.publicRecord,
        readAdminMeta:()=>clone(db.meta),readFeatureState:deps.readFeatureState,commitAdminTransaction:commit,
        fail:Storage.fail,backup(reason,options) {
          locked();
          db.backups.push(clone(options));
          return {id:'backup-'+randomUUID(),createdAt:at,reason,accountCount:options.rows.length};
        }});
      return admin.handle(request,rows,{authorized:true,subjectHash:hash('fictional-instructor')});
    }
  };
  const storage=Storage.createService(deps);
  function send(action,fields={},requestId=randomUUID()) {
    const alreadyHeld=db.held;
    const result=clone(storage.handle({apiVersion:1,action,requestId,...fields}));
    assert.equal(db.held,alreadyHeld);
    return result;
  }
  const teacher=(action,fields)=>send('admin.'+action,{sessionToken,...fields});
  const read=()=>success(send('student.get',{accessCode})).record;
  const detail=()=>success(teacher('accounts.detail',{gameId}));
  const target=()=>({gameId,expectedVersion:db.meta.accounts[gameId].accountVersion,expectedRecordVersion:db.rows[0].state.version});
  const save=(change,expectedVersion=db.rows[0].state.version,requestId)=>send('student.league.fixture',{change,accessCode,expectedVersion},requestId);
  return {db,teacher,send,read,detail,target,save};
}
function success(result) {
  assert.equal(result.ok,true,JSON.stringify(result.error));
  return result.data;
}
function reject(result,code) {
  assert.equal(result.ok,false);
  assert.equal(result.error.code,code);
}

test('Weeks 10–15 default closed and Week 16 stays unimplemented',()=>{
  const defaults=Storage.normalizeFeatures(null);
  assert.equal(defaults.weeks.week10,false);
  assert.equal(defaults.features.gamePlan,false);
  assert.equal(defaults.weeks.week11,false);
  assert.equal(defaults.features.ticketOffice,false);
  assert.equal(Storage.weekRules()[10].implemented,true);
  assert.equal(defaults.weeks.week12,false);
  assert.equal(defaults.features.boardThird,false);
  assert.equal(Storage.weekRules()[11].implemented,true);
  assert.equal(defaults.weeks.week13,false);
  assert.equal(defaults.features.trainingRoom,false);
  assert.equal(Storage.weekRules()[12].implemented,true);
  assert.equal(defaults.weeks.week14,false);
  assert.equal(defaults.features.playoffs,false);
  assert.equal(Storage.weekRules()[13].implemented,true);
  assert.equal(defaults.weeks.week15,false);
  assert.equal(defaults.features.offseason,false);
  assert.equal(defaults.features.boardFinal,false);
  assert.equal(Storage.weekRules()[14].implemented,true);
  for(const rule of Storage.weekRules().slice(15))assert.equal(rule.implemented,false);
});
test('Student saves, relocks, read-only inspection, film authorization and recovery at each stop', {skip:!restricted},()=>{
  const f=prepared('mens-basketball');
  const original=clone(f.state);
  const {db,teacher,send,read,detail,target,save}=service(f);
  const opening=kickoff(Fixtures.project10(f.world,f.state).next,'simulate',65);
  const initial=read();
  assert.equal(initial.league.gamePlan,undefined);
  assert.equal(initial.league.poll.completedGames,12);
  reject(save(opening),'FEATURE_LOCKED');
  reject(teacher('controls.set',{week:'week16',enabled:true,expectedFeatureVersion:4}),'VALIDATION');
  const override=enabled=>success(teacher('controls.set',{targets:[target()],week:'week10',enabled}));
  override(true);
  const one=read();
  assert.equal(one.progression.currentWeek,'week10');
  assert.equal(one.league.gamePlan.next.gameId,opening.gameId);
  assert.equal(db.features.weeks.week10,undefined);
  function retry(change) {
    const {version}=db.rows[0].state, id=randomUUID(), count=db.commits;
    db.fail=true;
    reject(save(change,version,id),'UNAVAILABLE');
    assert.ok(db.journal);
    const recovered=read();
    assert.equal(recovered.version,version+1);
    const retried=success(save(change,version,id));
    assert.equal(retried.replayed,true);
    assert.deepEqual(retried.record,recovered);
    // After the second final a new ID targets the locked Ticket Office.
    // Only the original ID can replay the saved Game Plan receipt.
    reject(save(change,version),recovered.progression.completedWeeks.week10?'FEATURE_LOCKED':'CONFLICT');
    assert.equal(db.commits,count+1);
    return recovered;
  }
  const hold=retry(opening).league.gamePlan.next;
  assert.equal(hold.stage,'break');
  override(false);
  const snapshot=clone(db.rows), writes=db.commits;
  const locked=read();
  validateRecord(locked);
  assert.equal(locked.league.gamePlan,undefined);
  assert.deepEqual(locked.league.poll,initial.league.poll);
  const detailAtBreak=detail();
  assert.equal(detailAtBreak.readOnly,true);
  assert.equal(detailAtBreak.record.league.gamePlan,undefined);
  assert.deepEqual(detailAtBreak.progress.gamePlan.next,hold);
  assert.equal(detailAtBreak.account.gamePlanStarted,true);
  assert.equal(detailAtBreak.account.gamePlanGames,0);
  reject(save(resume(hold,30)),'FEATURE_LOCKED');
  assert.deepEqual(db.rows,snapshot);
  assert.equal(db.commits,writes);
  override(null);
  success(teacher('controls.set',{week:'week10',enabled:true,expectedFeatureVersion:4}));
  assert.deepEqual(read().league.gamePlan.next,hold);
  const posted=retry(resume(hold,30));
  assert.equal(posted.league.gamePlan.results[0].strategy.current,30);
  assert.equal(posted.progression.completedWeeks.week10,false);
  const two=posted.league.gamePlan.next;
  assert.equal(two.strategy.number,2);
  const play=change=>success(save(change)).record.league.gamePlan.next;
  const next=play(kickoff(two,'start',80));
  const pause=play(delegate(next));
  assert.equal(pause.stage,'break');
  const resumed=retry(resume(pause,80)).league.gamePlan.next;
  assert.equal(resumed.stage,'call');
  assert.equal(play(delegate(resumed)).stage,'finish');
  const done=retry(finish);
  assert.equal(done.progression.completedWeeks.week10,true);
  assert.equal(done.progression.currentWeek,'week11');
  assert.equal(done.features.ticketOffice,false);
  assert.equal(done.league.ticketOffice,undefined);
  assert.equal(done.league.poll.completedGames,14);
  assert.deepEqual(done.league.fixtures,initial.league.fixtures);
  assert.deepEqual(done.league.boardReports,initial.league.boardReports);
  assert.deepEqual(done.league.coach,initial.league.coach);
  reject(save(opening),'FEATURE_LOCKED');
  const replay=()=>send('student.replay',{accessCode,fixtureId:two.gameId});
  assert.equal(success(replay()).replay.stage,'complete');
  override(false);
  reject(replay(),'FEATURE_LOCKED');
  const final=detail();
  assert.equal(final.account.gamePlanComplete,true);
  assert.equal(final.account.practiceGames,2);
  assert.equal(final.account.gamePlanGames,2);
  assert.equal(final.account.seasonGamesPlayed,14);
  assert.equal(final.account.loginCount,0);
  assert.equal(final.record.league.gamePlan,undefined);
  assert.deepEqual(final.progress.gamePlan,done.league.gamePlan);
  const film={gameId,fixtureId:two.gameId};
  reject(teacher('accounts.recording',{...film,preview:true}),'VALIDATION');
  assert.equal(success(teacher('accounts.recording',{...film,preview:false})).readOnly,true);
  const stored=db.rows[0].state.league;
  const earlier=Reset.resetFrom(stored,f.org,'week9').league;
  assert.equal(earlier.practice,undefined);
  assert.equal(earlier.fixtures,undefined);
  assert.deepEqual(earlier.boardReports,original.boardReports);
  const fields={target:target(),week:'week10'};
  const preview=success(teacher('accounts.resetWeekPreview',fields)).plan;
  assert.equal(preview.canReset,true);
  reject(teacher('accounts.resetWeek',{...fields,confirmation:'RESET WEEK 9'}),'CONFIRMATION_REQUIRED');
  assert.equal(db.backups.length,0);
  success(teacher('accounts.resetWeek',{...fields,confirmation:'RESET WEEK 10'}));
  assert.equal(db.backups.length,1);
  assert.deepEqual(db.backups[0].rows[0].state.league,stored);
  assert.deepEqual(db.rows[0].state.receipts,[]);
  assert.deepEqual(db.rows[0].state.league,original);
  assert.deepEqual(read().league.poll,initial.league.poll);
});

for (const [index,sport] of sports.entries()) test(sport+' · legacy league, public session, batch saves and replay',
  {skip:!restricted},async()=>{
  const f=prepared(sport,{generatorVersion:1+index%3});
  const {db,send,read}=service(f);
  db.features.weeks.week10=true;
  const responses=[];
  const session=createSession({
    makeRequest:(action,payload)=>({action,...payload,requestId:randomUUID()}),
    send({action,requestId,...fields}) {
      const data=success(send(action,fields,requestId));
      if (data.coachUpdate) responses.push(data.coachUpdate.delta.stage);
      return data;
    }
  });
  const first=await session.login(accessCode);
  const coach=()=>session.record.league.gamePlan.next;
  const save=change=>session.saveFixture(change);
  const Decisions=require('../site/assets/live-decisions.js');
  async function batch(digit) {
    const current=coach();
    const entry={action:delegate(current),nonce:digit.repeat(32)};
    const predicted=validateCoach(Decisions.advance(current,entry),sport,first.league.roster,true);
    await save({stage:'call',step:'batch',syncId:current.game.syncId,entries:[entry]});
    assert.deepEqual(coach(),predicted);
  }
  await save(kickoff(coach(),'simulate',85));
  assert.equal(coach().stage,'break');
  const held=coach();
  await session.refresh();
  assert.deepEqual(coach(),held);
  await save(resume(held,20));
  assert.equal(coach().strategy.number,2);
  await save(kickoff(coach(),'start',65));
  await batch('a');
  assert.equal(coach().stage,'break');
  await save(resume(coach(),65));
  await batch('b');
  const final=coach();
  assert.equal(final.stage,'finish');
  const done=await save(finish);
  assert.deepEqual(responses,['break','finish']);
  assert.equal(done.progression.completedWeeks.week10,true);
  assert.deepEqual(done.league.fixtures,first.league.fixtures);
  assert.deepEqual((await session.replayFixture(final.gameId)).game,final.game);
  db.features.weeks.week9=false;
  const relocked=validateRecord(read());
  assert.equal(relocked.league.fixtures,undefined);
  assert.deepEqual(relocked.league.gamePlan,done.league.gamePlan);
  const malformed=read();
  malformed.league.gamePlan.results[0].strategy.after[0][0]=0;
  assert.throws(()=>validateRecord(malformed),{code:'TRANSPORT'});
});

const ticketModels=restricted && existsSync(new URL('../.local/deployment/TicketModel.gs',import.meta.url));
const sale=(page,step,promotion)=>({...kickoff(page.next,step),price:page.context.initial,promotion});

test('Ticket Office rejects an early unlock and recovers interrupted commits and a week reset',{skip:!ticketModels},()=>{
  const f=ticketReady('womens-volleyball');
  const initial=clone(f.state);
  const {db,teacher,send,read,detail,target,save}=service(f);
  db.features.weeks.week10=true;
  const opening=sale(Fixtures.project11(f.world,f.state),'start','family');
  assert.equal(read().league.ticketOffice,undefined);
  reject(save(opening),'FEATURE_LOCKED');
  const override=enabled=>success(teacher('controls.set',{targets:[target()],week:'week11',enabled}));
  override(true);
  const before=read();
  assert.equal(before.progression.currentWeek,'week11');
  assert.equal(before.features.ticketOffice,true);
  assert.equal(db.features.weeks.week11,undefined);
  function corrupt(record,changes) {
    for(const alter of changes) {
      const changed=clone(record);
      alter(changed.league.ticketOffice);
      assert.throws(()=>validateRecord(changed),{code:'TRANSPORT'});
    }
  }
  corrupt(before,[o=>o.context.curves.none.pop(),o=>o.context.max=o.context.min,
    o=>o.context.price=5,o=>o.next.home=1,o=>o.history[0].gross++]);
  function retry(change) {
    const {version}=db.rows[0].state,id=randomUUID(),count=db.commits;
    db.fail=true;
    reject(save(change,version,id),'UNAVAILABLE');
    assert.ok(db.journal);
    const restored=read();
    const retry=success(save(change,version,id));
    assert.equal(retry.replayed,true);
    assert.equal(restored.version,version+1);
    assert.deepEqual(restored,retry.record);
    assert.equal(db.commits,count+1);
    reject(save({...change,price:1},version,id),'VALIDATION');
    reject(save(change,version),'CONFLICT');
    return restored;
  }
  const live=retry(opening).league.ticketOffice;
  const actual=clone(db.rows[0].state.league.fixtures.active.ticket.actual);
  assert.equal(live.next.stage,'call');
  assert.equal(live.context.price,opening.price);
  assert.equal(live.context.actual,undefined);
  override(false);
  const snapshot=clone(db.rows),count=db.commits;
  const inspecting=detail();
  assert.equal(inspecting.readOnly,true);
  assert.equal(inspecting.record.league.ticketOffice,undefined);
  assert.equal(inspecting.account.ticketOfficeStarted,true);
  assert.equal(inspecting.account.ticketOfficeGames,0);
  assert.deepEqual(inspecting.progress.ticketOffice,live);
  reject(save(delegate(live.next)),'FEATURE_LOCKED');
  assert.deepEqual(db.rows,snapshot);
  assert.equal(db.commits,count);
  override(null);
  success(teacher('controls.set',{week:'week11',enabled:true,expectedFeatureVersion:4}));
  assert.deepEqual(read().league.ticketOffice,live);
  retry(delegate(live.next));
  const after=retry(finish).league.ticketOffice;
  assert.deepEqual(after.results[0].ticket.actual,actual);
  const done=retry(sale(after,'simulate','giveaway'));
  assert.equal(done.progression.completedWeeks.week11,true);
  assert.equal(done.progression.currentWeek,'week12');
  assert.equal(done.league.poll.completedGames,16);
  corrupt(done,[o=>o.summary=null,o=>o.results[0].ticket.actual.net++,
    o=>o.results[0].ticket.result.homeScore++,o=>o.results[1].ticket.projected.cost++,
    o=>o.results[1].ticket.context.number=1,o=>o.results[1].ticket.price=0]);
  assert.deepEqual(done.league.fixtures,before.league.fixtures);
  assert.deepEqual(done.league.gamePlan,before.league.gamePlan);
  assert.deepEqual(done.league.boardReports,before.league.boardReports);
  reject(save(opening),'VALIDATION');
  const preview={gameId,fixtureId:opening.gameId};
  assert.ok(success(teacher('accounts.recording',{...preview,preview:true})).readOnly);
  override(false);
  reject(send('student.replay',{accessCode,fixtureId:opening.gameId}),'FEATURE_LOCKED');
  reject(teacher('accounts.recording',{...preview,preview:true}),'VALIDATION');
  assert.equal(success(teacher('accounts.recording',{...preview,preview:false})).readOnly,true);
  const locked=detail();
  assert.equal(locked.account.ticketOfficeComplete,true);
  assert.equal(locked.account.gamePlanGames,2);
  assert.equal(locked.account.ticketOfficeGames,2);
  assert.equal(locked.account.seasonGamesPlayed,16);
  assert.equal(locked.account.loginCount,0);
  assert.equal(locked.record.league.ticketOffice,undefined);
  assert.deepEqual(locked.progress.ticketOffice,done.league.ticketOffice);
  assert.deepEqual(read().league.poll,before.league.poll);
  const stored=clone(db.rows[0].state.league);
  for(const week of ['week1','week7','week9','week10']) {
    const {league,plan}=Reset.resetFrom(stored,f.org,week);
    assert.equal(plan.laterProgressWeeks.includes('week11'),true);
    assert.equal(league.fixtures?.finals.length,week==='week10'?2:undefined);
    if(week==='week10')assert.deepEqual(league,Fixtures.through9(initial));
  }
  const fields={target:target(),week:'week11'};
  assert.equal(success(teacher('accounts.resetWeekPreview',fields)).plan.canReset,true);
  reject(teacher('accounts.resetWeek',{...fields,confirmation:'RESET WEEK 10'}),'CONFIRMATION_REQUIRED');
  assert.equal(db.backups.length,0);
  success(teacher('accounts.resetWeek',{...fields,confirmation:'RESET WEEK 11'}));
  assert.equal(db.backups.length,1);
  assert.deepEqual(db.backups[0].rows[0].state.league,stored);
  assert.deepEqual(db.rows[0].state.receipts,[]);
  assert.deepEqual(db.rows[0].state.league,initial);
  override(true);
  assert.deepEqual(read().league.ticketOffice,before.league.ticketOffice);
  // Opening later access never bypasses unfinished work.
  const earlier=service({...f,state:Fixtures.through9(initial)});
  earlier.db.features.weeks.week11=true;
  const behind=earlier.read();
  assert.equal(behind.weeks.week11,true);
  assert.equal(behind.features.ticketOffice,false);
  assert.equal(behind.progression.behind,true);
  assert.equal(behind.league.ticketOffice,undefined);
  reject(earlier.save(opening),'FEATURE_LOCKED');
});

for (const [i,sport] of sports.entries()) test(sport+' · Week 11 public transport, reconnect and inspection',
  {skip:!ticketModels},async()=>{
  const f=ticketReady(sport,{generatorVersion:1+i%4});
  const {db,send,read,detail}=service(f);
  db.features.weeks.week10=db.features.weeks.week11=true;
  const deltas=[];
  const session=createSession({
    makeRequest:(action,payload)=>({action,...payload,requestId:randomUUID()}),
    send({action,requestId,...fields}) {
      const data=success(send(action,fields,requestId));
      if(data.coachUpdate)deltas.push(data.coachUpdate.delta.stage);
      return data;
    }
  });
  const before=await session.login(accessCode);
  const office=()=>session.record.league.ticketOffice;
  assert.equal(before.progression.availableWeeks.week11,true);
  assert.equal(office().history.length,5);
  const opening=office();
  await session.refresh();
  assert.deepEqual(office(),opening);
  await session.saveFixture(sale(office(),'simulate','none'));
  const posted=office();
  await session.refresh();
  assert.deepEqual(office(),posted);
  assert.equal(posted.history.at(-1).gameId,posted.results[0].gameId);
  assert.equal(posted.results.length,1);
  assert.equal(posted.next.home,0);
  await session.saveFixture(sale(office(),'start','family'));
  const live=office().next;
  assert.equal(live.game.calls.length,0);
  assert.equal(live.mode,'play');
  await session.refresh();
  assert.deepEqual(office().next,live);
  const item={action:delegate(live),nonce:'c'.repeat(32)};
  await session.saveFixture({stage:'call',step:'batch',syncId:live.game.syncId,entries:[item]});
  assert.deepEqual(deltas,['finish']);
  assert.equal(office().next.mode,'play');
  assert.deepEqual(office(),validateRecord(read()).league.ticketOffice);
  const film=office().next.game;
  const final=await session.saveFixture(finish);
  assert.equal(final.progression.completedWeeks.week11,true);
  assert.equal(office().summary,true);
  assert.equal(office().next,null);
  assert.deepEqual(office().results[0],posted.results[0]);
  assert.deepEqual((await session.replayFixture(live.gameId)).game,film);
  await session.refresh();
  assert.deepEqual(office(),final.league.ticketOffice);
  const copy=clone(db.rows),writes=db.commits;
  const inspected=detail();
  assert.equal(inspected.account.ticketOfficeGames,2);
  assert.equal(inspected.account.ticketOfficeComplete,true);
  assert.deepEqual(inspected.record.league.ticketOffice,inspected.progress.ticketOffice);
  assert.deepEqual(db.rows,copy);
  assert.equal(db.commits,writes);
  db.features.weeks.week10=false;
  assert.equal(validateRecord(read()).league.ticketOffice.summary,true);
  db.features.weeks.week11=false;
  assert.equal(validateRecord(read()).league.ticketOffice,undefined);
});

// The first save freezes the same public evidence seen before the draft.
// Round trips include old roster versions and relocked source assignments.
for (const [i,sport] of sports.entries()) test(sport+' · Week 12 transport, relocks and immutable checkpoints',
  {skip:!ticketModels},async()=>{
  const {ready}=require('./fixtures/third.cjs');
  const {pick}=require('./fixtures/meetings.cjs');
  const f=ready(sport,{generatorVersion:1+i%4});
  const {db,send,read,detail,teacher,target}=service(f);
  const before=clone(db.rows[0].state.league);
  const request={accessCode,expectedVersion:20,meeting:'meeting3',selection:{version:2,choices:{}},confirmed:false};
  const save=payload=>send('student.league.boardReport',{...request,...payload});
  reject(save({}),'FEATURE_LOCKED');
  const override=enabled=>success(teacher('controls.set',{targets:[target()],week:'week12',enabled}));
  override(true);
  const state=validateRecord(read());
  assert.equal(state.progression.currentWeek,'week12');
  assert.equal(state.features.boardThird,true);
  assert.equal(state.league.ticketOffice,undefined);
  assert.equal(state.league.gamePlan,undefined);
  assert.equal(state.league.boardReports.meeting3.brief.draft,null);
  const bank=state.league.boardReports.meeting3.brief.bank;
  const choices=pick(bank,i);
  assert.equal(bank.sportKey,sport);
  assert.ok(JSON.stringify(bank).length<=150000);
  assert.deepEqual(db.rows[0].state.league,before);
  reject(save({selection:{version:2,start:true}}),'VALIDATION');
  reject(save({confirmed:true}),'VALIDATION');
  reject(save({selection:{version:2,choices:{...choices,team:'missing'}}}),'VALIDATION');
  assert.deepEqual(db.rows[0].state.league,before);
  let dropped=false;
  const session=createSession({
    makeRequest:(action,payload)=>({action,...payload,requestId:randomUUID()}),
    send({action,requestId,...fields}) {
      const data=success(send(action,fields,requestId));
      if(action==='student.league.boardReport'&&!dropped){
        dropped=true;
        throw new Error('Lost response after commit');
      }
      return data;
    }
  });
  await session.login(accessCode);
  await assert.rejects(session.saveBoardReport('meeting3',{version:2,start:true}),{code:'VALIDATION'});
  const partial={team:choices.team,practice:choices.practice};
  const draft=session.saveBoardReport('meeting3',{version:2,choices:partial});
  await Promise.all([assert.rejects(draft,/Lost response/),
    assert.rejects(session.saveBoardReport('meeting3',{version:2,choices}),{code:'BUSY'})]);
  const recovered=await session.retry();
  assert.deepEqual(recovered.league.boardReports.meeting3.brief.bank,bank);
  assert.deepEqual(recovered.league.boardReports.meeting3.brief.draft.choices,partial);
  assert.equal(recovered.version,21);
  assert.equal(recovered.progression.completedWeeks.week12,false);
  reject(save({}),'CONFLICT');
  session.logout();
  const restored=await session.login(accessCode);
  assert.deepEqual(restored.league.boardReports.meeting3,recovered.league.boardReports.meeting3);
  const done=await session.saveBoardReport('meeting3',{version:2,choices},true);
  assert.equal(done.progression.currentWeek,'week13');
  assert.equal(done.progression.completedWeeks.week12,true);
  const saved=done.league.boardReports.meeting3.brief;
  assert.deepEqual(saved.confirmed.choices,choices);
  assert.equal(saved.draft,null);
  assert.deepEqual(saved.bank,bank);
  assert.deepEqual((await session.refresh()).league.boardReports,done.league.boardReports);
  const revised=await session.saveBoardReport('meeting3',{version:2,choices:partial});
  const brief=revised.league.boardReports.meeting3.brief;
  assert.deepEqual(brief.confirmed,saved.confirmed);
  assert.deepEqual(brief.draft.choices,partial);
  assert.equal(revised.progression.completedWeeks.week12,true);
  assert.deepEqual(db.rows[0].state.league.fixtures,before.fixtures);
  const tampered=clone(revised);
  tampered.features.boardThird=false;
  assert.throws(()=>validateRecord(tampered),{code:'TRANSPORT'});
  override(false);
  const snapshot=clone(db.rows),writes=db.commits;
  const hidden=await session.refresh();
  assert.equal(hidden.league.boardReports.meeting3,undefined);
  assert.equal(hidden.progression.completedWeeks.week12,true);
  reject(save({expectedVersion:hidden.version}),'FEATURE_LOCKED');
  const inspector=detail();
  assert.equal(inspector.account.thirdReportConfirmed,true);
  assert.equal(inspector.account.thirdReportDraft,true);
  assert.equal(inspector.account.loginCount,2);
  assert.deepEqual(inspector.progress.boardReports.meeting3.brief,brief);
  assert.equal(inspector.record.league.boardReports.meeting3,undefined);
  assert.equal(inspector.activity.filter(a=>a.type==='board-third-saved').length,2);
  assert.equal(inspector.activity.filter(a=>a.type==='board-third-confirmed').length,1);
  assert.equal(inspector.account.seasonGamesPlayed,16);
  assert.deepEqual(db.rows,snapshot);
  assert.equal(db.commits,writes);
  assert.deepEqual(Reset.resetFrom(snapshot[0].state.league,f.org,'week12').league,before);
  for(const week of ['week1','week4','week8','week9','week10','week11']) {
    const {league,plan}=Reset.resetFrom(snapshot[0].state.league,f.org,week);
    assert.ok(plan.laterProgressWeeks.includes('week12'));
    assert.equal(league.boardReports?.meeting3,undefined);
    assert.deepEqual(league,Reset.resetFrom(before,f.org,week).league);
  }
});

const trainingInstalled=ticketModels && existsSync(new URL('../.local/deployment/TrainingModel.gs',import.meta.url));
test('Week 13 · server gating, compact plan, interrupted save, concurrent revision, live handoff, inspection and reset',
  {skip:!trainingInstalled},async()=>{
  const {ready,plan}=require('./fixtures/training.cjs');
  const f=ready('womens-basketball');
  const {db,send,teacher,detail,save,target,read}=service(f);
  const archived=clone(db.rows[0].state.league);
  const initial=read();
  assert.equal(initial.progression.currentWeek,'week13');
  assert.equal(initial.features.trainingRoom,false);
  assert.equal(initial.league.trainingRoom,undefined);
  const change=plan(Fixtures.project13(f.world,f.state).next,[0,1,3]);
  reject(save(change),'FEATURE_LOCKED');
  const override=enabled=>success(teacher('controls.set',{targets:[target()],week:'week13',enabled}));
  override(true);
  const responses=[];
  const session=createSession({
    makeRequest:(action,payload)=>({action,...payload,requestId:randomUUID()}),
    send({action,requestId,...fields}) {
      const response=send(action,fields,requestId);
      if(!response.ok) throw Object.assign(Error(response.error.code),{code:response.error.code});
      responses.push(response.data);
      return response.data;
    }
  });
  const before=await session.login(accessCode);
  const room=()=>session.record.league.trainingRoom;
  assert.ok(before.features.trainingRoom && !before.features.ticketOffice);
  assert.equal(room().players.length,3);
  assert.equal(room().plan,null);
  const snap=clone(db.rows);
  const viewed=detail();
  assert.deepEqual(viewed.record.league.trainingRoom,viewed.progress.trainingRoom);
  assert.deepEqual(db.rows,snap);
  assert.throws(()=>validateRecord({...read(),features:{...before.features,trainingRoom:false}}),{code:'TRANSPORT'});
  db.fail=true;
  const trySave=session.saveFixture(change);
  await Promise.all([assert.rejects(trySave,{code:'UNAVAILABLE'}),assert.rejects(session.saveFixture(change),{code:'BUSY'})]);
  assert.equal(session.hasPendingSave,true);
  await session.retry();
  assert.equal(responses.at(-1).replayed,true);
  assert.deepEqual(room().plan,change.levels);
  reject(save(change,before.version),'CONFLICT');
  await session.saveFixture(change);
  assert.ok(responses.at(-1).trainingUpdate && !responses.at(-1).record);
  const held=room();
  await session.refresh();
  assert.deepEqual(room(),held);
  await session.saveFixture(kickoff(room().next,'start'));
  const current=room().next;
  const entry={action:delegate(current),nonce:'e'.repeat(32)};
  const Decisions=require('../site/assets/live-decisions.js');
  const expected=validateCoach(Decisions.advance(current,entry),f.world.sportKey,before.league.roster,true);
  await session.saveFixture({stage:'call',step:'batch',syncId:current.game.syncId,entries:[entry]});
  assert.equal(responses.at(-1).coachUpdate.delta.stage,'finish');
  assert.deepEqual(room().next.game,expected.game);
  await session.saveFixture(finish);
  assert.equal(room().results.length,1);
  assert.deepEqual((await session.replayFixture(current.gameId)).game,expected.game);
  await session.saveFixture(plan(room().next,change.levels));
  await session.saveFixture(kickoff(room().next,'simulate'));
  assert.equal(session.record.progression.completedWeeks.week13,true);
  const final=room();
  session.logout();await session.login(accessCode);
  assert.deepEqual(room(),final);
  const status=detail();
  assert.equal(status.account.trainingRoomGames,2);
  assert.equal(status.account.ticketOfficeGames,2);
  assert.equal(status.account.seasonGamesPlayed,18);
  assert.equal(status.account.trainingRoomComplete,true);
  assert.equal(status.account.loginCount,2);
  assert.equal(status.activity.filter(a=>a.type==='workloads-confirmed').length,3);
  override(false);
  const saved=clone(db.rows);
  assert.equal(read().league.trainingRoom,undefined);
  assert.deepEqual(detail().progress.trainingRoom,final);
  assert.deepEqual(db.rows,saved);
  const fields={gameId,fixtureId:current.gameId};
  reject(send('student.replay',{accessCode,fixtureId:current.gameId}),'FEATURE_LOCKED');
  reject(teacher('accounts.recording',{...fields,preview:true}),'VALIDATION');
  assert.equal(success(teacher('accounts.recording',{...fields,preview:false})).readOnly,true);
  const preview={target:target(),week:'week13'};
  assert.ok(success(teacher('accounts.resetWeekPreview',preview)).plan.canReset);
  assert.deepEqual(db.rows,saved);
  reject(teacher('accounts.resetWeek',{...preview,confirmation:'RESET WEEK 12'}),'CONFIRMATION_REQUIRED');
  success(teacher('accounts.resetWeek',{...preview,confirmation:'RESET WEEK 13'}));
  assert.equal(db.backups.length,1);
  assert.deepEqual(db.rows[0].state.league,archived);
  assert.deepEqual(db.rows[0].state.receipts,[]);
});

test('Week 13 · classroom contention and serialized retries isolate 24 workload saves',
  {skip:!trainingInstalled},()=>{
  const {ready,plan}=require('./fixtures/training.cjs');
  const f=ready('womens-basketball');
  const {db,send}=service(f);
  const next=Fixtures.project13(f.world,f.state).next;
  db.features.weeks.week13=true;
  // Start each fictional account at the same completed Week 12 checkpoint.
  // Distinct level combinations expose a plan written to another account.
  const group=Array.from({length:24},(_,i)=>({
    gameId:'league-'+(100+i),requestId:randomUUID(),
    fields:{accessCode:'fictional-class-'+i,expectedVersion:20,
      change:plan(next,[i%4,Math.floor(i/4)%4,Math.floor(i/16)])}
  }));
  db.rows=group.map(({gameId,fields})=>({...clone(db.rows[0]),gameId,codeHash:hash(fields.accessCode)}));
  db.meta=clone(Admin.normalizeMeta(null,db.rows,at));
  const attempt=({fields,requestId})=>send('student.league.fixture',fields,requestId);
  // Another execution owns the shared lock. A refused request cannot even
  // check readiness, read rows, recover the journal or release that lock.
  db.held=true;
  for(const student of group) {
    const result=attempt(student);
    reject(result,'BUSY');
    assert.equal(result.error.retryable,true);
  }
  assert.equal(db.lockedCalls,0);
  assert.equal(db.commits,0);
  db.held=false;
  for(const student of group.slice().reverse()) {
    const saved=success(attempt(student));
    assert.equal(saved.replayed,false);
    assert.equal(saved.record.gameId,student.gameId);
    assert.equal(saved.record.version,21);
    assert.deepEqual(saved.record.league.trainingRoom.plan,student.fields.change.levels);
  }
  assert.equal(db.commits,group.length);
  for(const student of group) {
    const replay=success(attempt(student));
    assert.equal(replay.replayed,true);
    assert.equal(replay.record.gameId,student.gameId);
    assert.deepEqual(replay.record.league.trainingRoom.plan,student.fields.change.levels);
    reject(attempt({...student,requestId:randomUUID()}),'CONFLICT');
  }
  assert.equal(db.commits,group.length);
  assert.equal(db.journal,null);
  assert.equal(db.meta.audit.length,group.length);
  for(const {gameId,requestId,fields} of group) {
    const {state}=db.rows.find(r=>r.gameId===gameId);
    assert.equal(state.version,21);
    assert.deepEqual(state.league.fixtures.training.plan,fields.change.levels);
    assert.deepEqual(state.receipts.map(r=>r.requestId),[requestId]);
    assert.deepEqual(db.meta.accounts[gameId].activityReceipts,[requestId]);
    assert.ok(db.meta.audit.some(e=>e.gameId===gameId && e.requestId===requestId && e.type==='workloads-confirmed'));
  }
});

for (const [i,sport] of sports.entries()) test(sport+' · Week 14 authenticated bracket, interruption, lock and resume',
  {skip:!trainingInstalled},async()=>{
  const {checkpoint}=require('./calibrate-playoffs.cjs');
  const b=globalThis.BracketCore;
  const f=checkpoint(sport,{generatorVersion:1+i%4});
  const {db,send,read}=service(f);
  for(let w=10;w<=13;w++) db.features.weeks['week'+w]=true;
  const start={step:'finish',stage:-1};
  const action='student.league.playoffs';
  const save=(change,expectedVersion=db.rows[0].state.version,id)=>send(action,{accessCode,change,expectedVersion},id);
  reject(save(start),'FEATURE_LOCKED');
  db.features.weeks.week14=true;
  const session=createSession({
    makeRequest:(action,payload)=>({action,...payload,requestId:randomUUID()}),
    send({action,requestId,...fields}) {
      const result=send(action,fields,requestId);
      if (!result.ok) throw Object.assign(Error(result.error.message),result.error);
      if(result.data.playoffUpdate) assert.ok(JSON.stringify(result.data).length<4000);
      return success(result);
    }
  });
  const before=await session.login(accessCode);
  const get=()=>session.record.league.playoffs;
  assert.equal(get().preview.remaining,6);
  const version=before.version;
  await session.savePlayoffs(start);
  assert.equal(session.record.league.poll.completedGames,24);
  assert.deepEqual(session.record.league.poll.games.slice(0,before.league.poll.games.length),before.league.poll.games);
  reject(save(start,version),'CONFLICT');
  reject(save(start),'VALIDATION');
  assert.equal(Object.hasOwn(get(),'squads'),false);
  for(let stage=0;stage<4;stage++) {
    let p=get();
    assert.equal(p.stage,stage);
    const picks=p.picks.slice();
    for(let j=0;j<11;j++) if(!picks[j]) picks[j]=b.pair(p.field,picks,j)[Number(j%2===0)];
    const locked=p.picks.findIndex((v,j)=>b.frozen(p,j));
    if(locked!==-1) {
      const bad=picks.slice();
      bad[locked]=b.pair(p.field,bad,locked).find(id=>id!==picks[locked]);
      reject(save({step:'save',stage,picks:bad}),'VALIDATION');
    }
    const change={stage,picks,step:'simulate'};
    if(!stage) {
      await session.savePlayoffs({stage,step:'save',picks:picks.map((id,i)=>i<3?id:null)});
      assert.equal(get().picks.filter(Boolean).length,3);
      db.fail=true;
      await assert.rejects(session.savePlayoffs(change));
      assert.ok(session.hasPendingSave);
      await session.retry();
    } else await session.savePlayoffs(change);
    assert.equal(get().results.length,b.starts[stage+1]);
    assert.deepEqual(get().versions[stage],picks);
    assert.deepEqual(get().results.slice(0,p.results.length),p.results);
    const confirm=get();
    reject(save(change),'VALIDATION');
    session.logout(); await session.login(accessCode);
    assert.deepEqual(get(),confirm);
    assert.equal(session.record.progression.completedWeeks.week14,stage===3);
    if(stage===1) {
      db.features.weeks.week14=false;
      const hidden=validateRecord(read());
      assert.equal(hidden.league.playoffs,undefined);
      assert.deepEqual(hidden.league.poll,before.league.poll);
      db.features.weeks.week14=true;
    }
  }
  assert.deepEqual(get().recap.versions.map(v=>v.total),[11,7,3,1]);
  assert.equal(get().recap.updated,get().results.filter(x=>x.pick===x.winner).length);
  assert.equal(session.record.progression.currentWeek,'week15');
  assert.deepEqual(session.record.league.trainingRoom,before.league.trainingRoom);
});

for (const [i,sport] of sports.entries()) test(sport+' · Week 15 authenticated contracts, automatic final meeting and reversible access',
  {skip:!trainingInstalled},async()=>{
  const {ready,combinations}=require('./fixtures/offseason.cjs');
  const f=ready(sport,{generatorVersion:1+i%4,seed:'fictional-contract-session-'+sport});
  const {db,send,read,detail,teacher,target}=service(f);
  const stored=()=>db.rows[0].state;
  const original=clone(stored().league);
  const action='student.league.offseason';
  const save=(change,expectedVersion=stored().version,id)=>send(action,{accessCode,expectedVersion,change},id);
  const report=()=>send('student.league.boardReport',{accessCode,expectedVersion:stored().version,
    meeting:'meeting4',selection:{version:2,choices:{}},confirmed:false});
  const empty={step:'save',picks:[null,null,null]};
  const override=enabled=>success(teacher('controls.set',{targets:[target()],week:'week15',enabled}));
  const blocked=validateRecord(read());
  assert.equal(blocked.progression.currentWeek,'week15');
  assert.equal(blocked.league.offseason,undefined);
  assert.equal(blocked.league.boardReports?.meeting4,undefined);
  reject(save(empty),'FEATURE_LOCKED');
  if (!i) {
    const earlier=service({...f,state:Reset.resetFrom(original,f.org,'week14').league});
    earlier.db.features.weeks.week15=true;
    const early=validateRecord(earlier.read());
    assert.equal(early.weeks.week15,true);
    assert.equal(early.features.offseason,false);
    assert.equal(early.features.boardFinal,false);
    assert.equal(early.progression.behind,true);
    assert.equal(early.league.offseason,undefined);
    reject(earlier.send(action,{accessCode,expectedVersion:20,change:empty}),'FEATURE_LOCKED');
    reject(teacher('accounts.detail',{sessionToken:accessCode,gameId}),'AUTH');
  }
  override(true);
  assert.equal(db.features.weeks.week15,undefined);
  const events=[];
  const session=createSession({
    makeRequest:(action,payload)=>({action,...payload,requestId:randomUUID()}),
    send({action,requestId,...fields}) {
      const result=send(action,fields,requestId);
      if (!result.ok) throw Object.assign(Error(result.error.message),result.error);
      events.push({requestId,data:result.data});
      return success(result);
    }
  });
  const opening=await session.login(accessCode);
  assert.equal(opening.features.offseason,true);
  assert.equal(opening.features.boardFinal,false);
  assert.equal(opening.league.boardReports?.meeting4,undefined);
  assert.equal(opening.league.playoffs,undefined); // The separate Week 14 gate remains closed.
  assert.equal(opening.weeks.week16,false);
  const market=opening.league.offseason;
  assert.deepEqual(market.picks,empty.picks);
  assert.deepEqual(stored().league,original);
  reject(report(),'FEATURE_LOCKED');
  const offers=combinations(market),feasible=offers.filter(o=>o.affordable);
  const {picks,committed}=feasible[i%feasible.length];
  const draft={step:'save',picks:[picks[0],null,picks[2]]},confirm={step:'confirm',picks};
  reject(save({step:'confirm',picks:offers.find(o=>!o.affordable).picks}),'VALIDATION');
  reject(save({...confirm,salary:1}),'VALIDATION');
  const partial=await session.saveOffseason(draft);
  const response=events.at(-1);
  assert.ok(response.data.offseasonUpdate);
  assert.ok(JSON.stringify(response.data).length<400);
  assert.equal(partial.progression.completedWeeks.week15,false);
  assert.deepEqual(partial.league.offseason.picks,draft.picks);
  assert.equal(partial.league.boardReports?.meeting4,undefined);
  reject(save(empty,opening.version),'CONFLICT');
  reject(save(empty,opening.version,response.requestId),'VALIDATION');
  assert.deepEqual((await session.refresh()).league.offseason,partial.league.offseason);
  if (!i) {
    override(false);
    const copy=clone(db.rows),writes=db.commits;
    const preview=detail();
    assert.equal(preview.readOnly,true);
    assert.equal(preview.record.league.offseason,undefined);
    assert.equal(preview.account.offseasonOffers,2);
    assert.equal(preview.account.offseasonComplete,false);
    assert.deepEqual(preview.progress.offseason.picks,draft.picks);
    reject(save(confirm),'FEATURE_LOCKED');
    assert.equal(db.commits,writes);
    assert.deepEqual(db.rows,copy);
    override(true);
  }
  // Journal recovery and an idempotent replay must post exactly one final.
  const commits=db.commits;
  db.fail=true;
  await assert.rejects(session.saveOffseason(confirm),{code:'UNAVAILABLE'});
  assert.ok(session.hasPendingSave && db.journal);
  const done=await session.retry();
  assert.equal(events.at(-1).data.replayed,true);
  assert.equal(db.commits,commits+1);
  assert.equal(done.version,partial.version+1);
  assert.equal(done.progression.completedWeeks.week15,true);
  assert.equal(done.progression.currentWeek,null);
  assert.equal(done.features.boardFinal,true);
  assert.equal(done.weeks.week16,false);
  assert.equal(done.league.offseason.snapshot.payroll,market.underContract+committed);
  assert.equal(done.league.offseason.snapshot.remaining,market.budget-committed);
  const bank=done.league.boardReports.meeting4.brief.bank;
  assert.equal(bank.sportKey,sport);
  assert.deepEqual(done.league.roster,opening.league.roster);
  assert.deepEqual(done.league.payroll,opening.league.payroll);
  assert.deepEqual(stored().league,{...original,offseason:stored().league.offseason});
  reject(save(confirm),'VALIDATION');
  reject(save(draft),'VALIDATION');
  assert.equal(db.commits,commits+1);
  const choices=Object.fromEntries(bank.groups.map(g=>[g.key,g.options[i%g.options.length].id]));
  const first=bank.groups[0].key;
  const one={version:2,choices:{[first]:choices[first]}};
  const saved=await session.saveBoardReport('meeting4',one);
  session.logout();
  const resumed=await session.login(accessCode);
  assert.deepEqual(resumed.league.offseason,done.league.offseason);
  assert.deepEqual(resumed.league.boardReports.meeting4,saved.league.boardReports.meeting4);
  assert.deepEqual(resumed.league.boardReports.meeting4.brief.draft.choices,one.choices);
  const final=await session.saveBoardReport('meeting4',{version:2,choices},true);
  const brief=final.league.boardReports.meeting4.brief;
  assert.deepEqual(brief.confirmed.choices,choices);
  assert.equal(brief.draft,null);
  assert.deepEqual(brief.bank,bank);
  assert.deepEqual(final.league.offseason,done.league.offseason);
  assert.deepEqual(stored().league,{...original,offseason:stored().league.offseason,
    boardReports:{...original.boardReports,meeting4:stored().league.boardReports.meeting4}});
  const corrupt=clone(final);
  corrupt.league.offseason.snapshot.payroll++;
  assert.throws(()=>validateRecord(corrupt),{code:'TRANSPORT'});
  override(false);
  const snapshot=clone(db.rows),writes=db.commits;
  const hidden=await session.refresh();
  assert.equal(hidden.progression.completedWeeks.week15,true);
  assert.equal(hidden.features.boardFinal,false);
  assert.equal(hidden.league.offseason,undefined);
  assert.equal(hidden.league.boardReports?.meeting4,undefined);
  reject(save(confirm),'FEATURE_LOCKED');
  reject(report(),'FEATURE_LOCKED');
  const inspection=detail();
  assert.equal(inspection.readOnly,true);
  assert.equal(inspection.record.league.offseason,undefined);
  assert.equal(inspection.record.league.boardReports?.meeting4,undefined);
  assert.equal(inspection.account.loginCount,2);
  assert.equal(inspection.account.offseasonComplete,true);
  assert.equal(inspection.account.offseasonOffers,3);
  assert.equal(inspection.account.finalReportDraft,false);
  assert.equal(inspection.account.finalReportConfirmed,true);
  assert.equal(inspection.account.seasonGamesPlayed,24);
  assert.deepEqual(inspection.progress.offseason,stored().league.offseason);
  assert.deepEqual(inspection.progress.boardReports.meeting4.brief,brief);
  for (const type of ['offseason-saved','offseason-confirmed','board-final-saved','board-final-confirmed'])
    assert.equal(inspection.activity.filter(a=>a.type===type).length,1);
  const fields={target:target(),week:'week15'};
  assert.equal(success(teacher('accounts.resetWeekPreview',fields)).plan.canReset,true);
  reject(teacher('accounts.resetWeek',{...fields,confirmation:'RESET WEEK 14'}),'CONFIRMATION_REQUIRED');
  assert.deepEqual(db.rows,snapshot);
  assert.equal(db.commits,writes);
  assert.equal(db.backups.length,0);
  success(teacher('accounts.resetWeek',{...fields,confirmation:'RESET WEEK 15'}));
  assert.equal(db.backups.length,1);
  assert.deepEqual(db.backups[0].rows[0].state.league,snapshot[0].state.league);
  assert.deepEqual(stored().receipts,[]);
  assert.deepEqual(stored().league,original);
  override(true);
  const reset=validateRecord(read());
  assert.deepEqual(reset.league.offseason,market);
  assert.equal(reset.league.boardReports?.meeting4,undefined);
  reject(save(confirm,partial.version),'CONFLICT');
});
