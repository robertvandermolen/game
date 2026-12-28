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
  const db={held:false,commits:0,backups:[],journal:null,fail:false,features:{featureVersion:4,features:{},receipts:[],
    weeks:Object.fromEntries(Array.from({length:9},(_,i)=>['week'+(i+1),true]))}};
  db.rows=[{gameId,enabled:true,codeHash:hash(accessCode),state:Storage.normalizeState({
    league:f.state,sport:f.org.sport,organization:f.org,updatedAt:at,version:20,receipts:[]})}];
  db.meta=clone(Admin.normalizeMeta(null,db.rows,at));
  const locked=()=>assert.ok(db.held);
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
    lock:{tryLock(){assert.equal(db.held,false);return db.held=true;},releaseLock(){db.held=false;}},
    readFeatureState(){locked();return clone(db.features);},
    effectiveFeatures:(row,flags)=>Admin.effectiveFeatures(db.meta,row.gameId,flags),
    repository:{readAll(){locked();return clone(db.rows);},writeState(){assert.fail('Bypassed the journal');}},
    recordStudentActivity(row,request,rows,next) {
      const updated=rows.map(r=>({...r,state:next||r.state}));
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
    const result=clone(storage.handle({apiVersion:1,action,requestId,...fields}));
    assert.equal(db.held,false);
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

test('Weeks 10–12 default closed and 13–16 stay unimplemented',()=>{
  const defaults=Storage.normalizeFeatures(null);
  assert.equal(defaults.weeks.week10,false);
  assert.equal(defaults.features.gamePlan,false);
  assert.equal(defaults.weeks.week11,false);
  assert.equal(defaults.features.ticketOffice,false);
  assert.equal(Storage.weekRules()[10].implemented,true);
  assert.equal(defaults.weeks.week12,false);
  assert.equal(defaults.features.boardThird,false);
  assert.equal(Storage.weekRules()[11].implemented,true);
  for(const rule of Storage.weekRules().slice(12))assert.equal(rule.implemented,false);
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
  reject(teacher('controls.set',{week:'week13',enabled:true,expectedFeatureVersion:4}),'VALIDATION');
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
  assert.equal(done.progression.currentWeek,null);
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
