// Nonplayable, in-memory controller checks with the private models when
// available. Fail a journaled request, restore it, and retry the same ID.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {existsSync,readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import {prepared,kickoff,resume,delegate,finish,Fixtures,sports} from './fixtures/game-plan.cjs';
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

test('Week 10 defaults closed and 11–16 stay unimplemented',()=>{
  const defaults=Storage.normalizeFeatures(null);
  assert.equal(defaults.weeks.week10,false);
  assert.equal(defaults.features.gamePlan,false);
  for(const rule of Storage.weekRules().slice(10))assert.equal(rule.implemented,false);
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
  reject(teacher('controls.set',{week:'week11',enabled:true,expectedFeatureVersion:4}),'VALIDATION');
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
    reject(save(change,version),'CONFLICT');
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
  assert.equal(done.progression.currentWeek,null);
  assert.equal(done.league.poll.completedGames,14);
  assert.deepEqual(done.league.fixtures,initial.league.fixtures);
  assert.deepEqual(done.league.boardReports,initial.league.boardReports);
  assert.deepEqual(done.league.coach,initial.league.coach);
  reject(save(opening),'VALIDATION');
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
