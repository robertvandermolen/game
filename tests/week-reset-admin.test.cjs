'use strict';
/* Pure service fixtures only: no server, playable app or live account. */
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), crypto = require('node:crypto');
const context = vm.createContext({});
for (const file of ['Week2.gs','News.gs','../../site/assets/performance-options.js', 'Season.gs','Board.gs','League.gs','WeekReset.gs','Core.gs','Admin.gs']) vm.runInContext(fs.readFileSync(path.join(__dirname,'../backend/apps_script',file),'utf8'),context,{filename:file});
const {SportsStorage:Storage,LeagueCore:League,Week2Core:Week2,AdminCore:Admin}=context;
const clone=v=>JSON.parse(JSON.stringify(v)), hash=v=>crypto.createHash('sha256').update(v).digest('hex');
const at='2026-12-23T20:00:00.000Z', code='fictional-week-reset-student-code', sessionToken='S'.repeat(43);
const actor={authorized:true,subjectHash:hash('fictional authorized instructor')};
const branding={homeCity:'Fictional Harbor',nickname:'Foxes',primaryColor:'#123456',secondaryColor:'#ABCDEF',logoId:'foxes'};
let cached;
function completedRow(){
 if(cached)return clone(cached);
 const sport='mens-basketball',organization={...branding,organizationId:'10000000-0000-4000-8000-000000000001',sport,creationStatus:'created',createdAt:at};
 let league=League.create({sport,organization,seed:'fictional-week-reset-admin-seed',leagueId:'fictional-reset-league'});
 const observed=League.project(league,organization).candidates.find(p=>p.recruitable);
 league=League.apply(league,organization,{type:'interview',playerId:observed.id,questionId:'role',recordedAt:at});
 league=League.apply(league,organization,{type:'shortlist',playerId:observed.id,selected:true,recordedAt:at});
 while(!League.completion(league).week1){const p=League.project(league,organization).candidates.find(p=>p.recruitable);assert.ok(p);league=League.apply(league,organization,{type:'sign',playerId:p.id,recordedAt:at});}
 const full=League.project(league,organization),decisions=[],used=new Set();
 for(const slot of Week2.lineupConfig(sport).slots){const eligible=full.roster.filter(p=>slot.positions.includes(p.position)),starter=eligible.find(p=>!used.has(p.id)),alternative=eligible.find(p=>p.id!==starter?.id),rate=starter&&alternative&&Week2.catalog(sport).find(r=>Week2.calculate(starter,r)?.value!=null&&Week2.calculate(alternative,r)?.value!=null);if(!rate)continue;decisions.push({slotId:slot.id,starterId:starter.id,alternativeId:alternative.id,rateId:rate.id});used.add(starter.id);if(decisions.length===3)break;}
 assert.equal(decisions.length,3);league=League.apply(league,organization,{type:'lineup',decisions,confirm:true,recordedAt:at});league=League.apply(league,organization,{type:'seasonAdvance',recordedAt:at});
 const season=League.seasonRules().project(league.season,League.project(league,organization)),pair=season.pairs[0];assert.ok(pair);
 league=League.apply(league,organization,{type:'playingTime',decision:{starterId:pair.starterId,reserveId:pair.reserveId,statisticId:pair.statisticIds[0],adjustment:'more'},confirm:true,recordedAt:at});
 cached={gameId:'league-001',codeHash:hash(code),enabled:true,state:Storage.normalizeState({sport,organization,teamDraft:branding,stage:'team-home',league,version:17,updatedAt:'2026-12-20T12:00:00.000Z',receipts:[],privateMaintenance:{preserved:'fixture'}})};return clone(cached);
}
function fixture({uncreated=false}={}){
 const first=uncreated?{gameId:'league-001',codeHash:hash(code),enabled:true,state:{sport:null,version:17,updatedAt:at,receipts:[]}}:completedRow();
 const other={gameId:'league-002',codeHash:hash('different fictional student'),enabled:true,state:{sport:null,version:2,updatedAt:at,receipts:[],privateMaintenance:'other'}};
 const db={rows:[first,other],meta:null,held:false,commits:[],backups:[],events:[],pending:null,interrupt:false,backupFailure:null,features:{featureVersion:4,features:{traditionalScouting:true,recruiting:true},weeks:{week1:true,week2:true,week3:true},receipts:[]}};
 db.meta=clone(Admin.normalizeMeta(null,db.rows,at));Object.assign(db.meta.accounts['league-001'],{accountVersion:6,loginCount:3,firstLoginAt:'2026-12-20T12:00:00.000Z',lastLoginAt:'2026-12-22T12:00:00.000Z',weekOverrides:{week2:true},featureOverrides:{teamStats:false},privateMaintenance:'retained'});
 function apply(plan){assert.equal(db.held,true);db.rows=clone(plan.rows);db.meta=clone(plan.nextMeta);if(plan.nextFeatureState)db.features=clone(plan.nextFeatureState);db.pending=null;db.commits.push(clone(plan));db.events.push('applied');}
 function commit(plan){assert.equal(db.held,true);db.events.push('journal');db.pending=clone(plan);if(db.interrupt){db.interrupt=false;throw Error('Fictional interruption after durable reset journal');}apply(plan);}
 const deps={adminTokenHash:hash('Z'.repeat(43)),hash,now:()=>at,newId:()=>crypto.randomUUID(),isConfigured(){assert.equal(db.held,true);return true;},lock:{tryLock(){if(db.held)return false;db.held=true;return true;},releaseLock(){db.held=false;}},flush(){assert.equal(db.held,true);},readFeatureState(){assert.equal(db.held,true);return clone(db.features);},writeFeatureState(v){assert.equal(db.held,true);db.features=clone(v);},effectiveFeatures:(row,flags)=>Admin.effectiveFeatures(db.meta,row.gameId,flags),repository:{readAll(){assert.equal(db.held,true);return clone(db.rows);},writeState(row,state){assert.equal(db.held,true);db.rows.find(r=>r.gameId===row.gameId).state=clone(state);}},recover(){assert.equal(db.held,true);if(db.pending)apply(db.pending);},recordStudentActivity(row,request,rows,nextState){const updated=rows.map(r=>r.gameId===row.gameId&&nextState?{...r,state:nextState}:r);commit({rows:updated,nextMeta:Admin.recordStudentEvent(db.meta,row,request,at,nextState,updated)});}};
 const adminDeps={hash,now:()=>at,newId:()=>crypto.randomUUID(),newToken:()=>'T'.repeat(43),normalizeState:Storage.normalizeState,projectRecord:Storage.publicRecord,adminTokenHash:deps.adminTokenHash,readAdminMeta(){assert.equal(db.held,true);return clone(db.meta);},readFeatureState:deps.readFeatureState,commitAdminTransaction:commit,fail:Storage.fail,backup(reason,options){assert.equal(db.held,true);db.events.push('backup-start');if(db.backupFailure==='throw')throw Error('Fictional backup failure');const entry={id:'backup-'+crypto.randomUUID(),createdAt:at,reason,accountCount:db.rows.length};db.backups.push({...entry,snapshot:{rows:clone(db.rows),meta:clone(db.meta),features:clone(db.features)},options:clone(options)});if(db.backupFailure==='invalid')return {...entry,id:''};db.events.push('backup-verified');return entry;}};
 const admin=Admin.createService(adminDeps);deps.handleDashboard=(request,rows)=>{if(request.sessionToken!==sessionToken)Storage.fail('AUTH','A fictional Google instructor session is required.',false);return admin.handle(request,rows,actor);};
 const storage=Storage.createService(deps),send=(action,fields={},requestId=crypto.randomUUID())=>clone(storage.handle({apiVersion:1,action,requestId,...fields}));
 const teacher=(action,fields={},id)=>send(action,{sessionToken,...fields},id),data=result=>{assert.equal(result.ok,true,JSON.stringify(result));return result.data;};
 const detail=()=>data(teacher('admin.accounts.detail',{gameId:'league-001'}));
 const target=()=>{const a=detail().account;return {gameId:a.gameId,expectedVersion:a.accountVersion,expectedRecordVersion:a.recordVersion};};
 const student=()=>data(send('student.get',{accessCode:code})).record;
 const preview=(week='week2',chosen=target())=>teacher('admin.accounts.resetWeekPreview',{target:chosen,week});
 const reset=(week='week2',chosen=target(),id)=>teacher('admin.accounts.resetWeek',{target:chosen,week,confirmation:'RESET WEEK '+week.slice(4)},id);
 return {db,deps,adminDeps,send,teacher,data,detail,target,student,preview,reset};
}
function error(result,expected){assert.equal(result.ok,false,JSON.stringify(result));assert.equal(result.error.code,expected);}

test('week reset plans are authenticated, revision-bound and strictly read-only',()=>{
 const f=fixture(),before=clone({rows:f.db.rows,meta:f.db.meta,features:f.db.features}),detail=f.detail();
 assert.ok(detail.weekReset.catalog.some(w=>w.key==='week2'&&w.available));
 const plan=f.data(f.preview()).plan;assert.equal(plan.week,'week2');assert.equal(plan.confirmation,'RESET WEEK 2');assert.equal(plan.canReset,true);assert.equal(plan.hasChanges,true);assert.deepEqual(plan.affectedWeeks.map(w=>w.key),['week2','week3','week4','week5','week6','week7','week8','week9','week10','week11','week12','week13','week14','week15']);assert.ok(plan.affectedWeeks.every(w=>w.label&&w.summary));assert.ok(plan.preserved.length>0);
 assert.deepEqual({rows:f.db.rows,meta:f.db.meta,features:f.db.features},before);assert.equal(f.db.backups.length,0);assert.equal(f.db.commits.length,0);
 for(const action of ['admin.accounts.resetWeekPreview','admin.accounts.resetWeek'])error(f.send(action,{target:f.target(),week:'week2',confirmation:'RESET WEEK 2',sessionToken:code}),'AUTH');
 error(f.send('student.league.resetWeek',{accessCode:code,week:'week2'}),'VALIDATION');assert.equal(f.db.backups.length,0);assert.equal(f.db.commits.length,0);
});

test('Week 2 reset backs up first and preserves code, identity, earlier work and independent settings',()=>{
 const f=fixture(),before=clone({rows:f.db.rows,meta:f.db.meta,features:f.db.features}),chosen=f.target(),id=crypto.randomUUID(),result=f.data(f.reset('week2',chosen,id));
 const row=f.db.rows[0],account=f.db.meta.accounts[row.gameId];assert.equal(row.state.league.week2,undefined);assert.equal(row.state.league.season,undefined);
 for(const key of ['signedIds','shortlistIds','recruitingEvents','recruitingHistoryComplete','seed','leagueId','generatorVersion','portraitAssignments'])assert.deepEqual(row.state.league[key],before.rows[0].state.league[key],key);
 for(const key of ['sport','organization','teamDraft','stage','privateMaintenance'])assert.deepEqual(row.state[key],before.rows[0].state[key],key);
 assert.equal(row.codeHash,before.rows[0].codeHash);assert.equal(row.enabled,before.rows[0].enabled);assert.equal(row.state.version,chosen.expectedRecordVersion+1);assert.equal(account.accountVersion,chosen.expectedVersion+1);assert.deepEqual(row.state.receipts,[]);
 for(const key of ['weekOverrides','featureOverrides','loginCount','firstLoginAt','lastLoginAt','archivedAt','privateMaintenance'])assert.deepEqual(account[key],before.meta.accounts[row.gameId][key],key);
 assert.deepEqual(f.db.features,before.features);assert.deepEqual(f.db.rows[1],before.rows[1]);assert.equal(f.db.backups.length,1);assert.deepEqual(f.db.backups[0].snapshot.rows,before.rows);assert.ok(f.db.events.indexOf('backup-verified')<f.db.events.indexOf('journal'));assert.ok(result.backup.backupId);assert.equal(f.db.commits.length,1);
 const audit=f.db.meta.audit.filter(e=>e.requestId===id);assert.equal(audit.length,1);assert.equal(audit[0].details.week,'week2');assert.deepEqual(audit[0].details.affectedWeeks,['week2','week3','week4','week5','week6','week7','week8','week9','week10','week11','week12','week13','week14','week15']);
 const view=f.student();assert.equal(view.progression.currentWeek,'week2');assert.equal(view.league.lineup.confirmed,false);assert.deepEqual(view.league.lineup.decisions,[]);assert.equal(view.league.season,undefined);assert.equal(view.features.currentSeason,false);
 const frozen=clone(f.db.rows),replay=f.data(f.reset('week2',chosen,id));assert.equal(replay.replayed,true);assert.deepEqual(f.db.rows,frozen);assert.equal(f.db.backups.length,1);
});

test('Week 3 reset removes its whole season while preserving the confirmed lineup and read-only access',()=>{
 const f=fixture(),before=clone(f.db.rows[0].state.league);f.data(f.reset('week3'));const league=f.db.rows[0].state.league;
 assert.equal(league.season,undefined);assert.deepEqual(league.week2,before.week2);assert.deepEqual(league.signedIds,before.signedIds);assert.equal(league.seed,before.seed);
 const version=f.db.rows[0].state.version,commits=f.db.commits.length;assert.equal(f.student().league.season,null);assert.equal(f.detail().progress.season,null);assert.equal(f.db.rows[0].state.version,version);assert.equal(f.db.commits.length,commits);
});

test('Week 1 reset removes selections and later progress while retaining original candidates and profiles',()=>{
 const f=fixture(),before=clone(f.db.rows[0]),original=clone(League.project(before.state.league,before.state.organization).recruitingHistory.map(e=>e.player));f.data(f.reset('week1'));
 const state=f.db.rows[0].state,league=state.league;assert.deepEqual(league.signedIds,[]);assert.deepEqual(league.shortlistIds,[]);assert.deepEqual(league.recruitingEvents,[]);assert.equal(league.week2,undefined);assert.equal(league.season,undefined);assert.equal(league.recruitingHistoryComplete,false);assert.equal(league.seed,before.state.league.seed);assert.equal(league.generatorVersion,before.state.league.generatorVersion);assert.deepEqual(league.portraitAssignments,before.state.league.portraitAssignments);assert.deepEqual(clone(League.project(league,state.organization).recruitingHistory.map(e=>e.player)),original);assert.equal(f.student().progression.currentWeek,'week1');
});

test('confirmation, both target revisions and supported weeks are checked before destructive backups or writes',()=>{
 const f=fixture(),chosen=f.target(),before=clone({rows:f.db.rows,meta:f.db.meta,features:f.db.features});
 for(const confirmation of ['','RESET','RESET WEEK 3'])error(f.teacher('admin.accounts.resetWeek',{target:chosen,week:'week2',confirmation}),'CONFIRMATION_REQUIRED');
 for(const target of [{...chosen,expectedVersion:chosen.expectedVersion-1},{...chosen,expectedRecordVersion:chosen.expectedRecordVersion-1}]){error(f.preview('week2',target),'CONFLICT');error(f.reset('week2',target),'CONFLICT');}
 for(const week of ['week0','week16','week17','week2 '])error(f.reset(week,chosen),'VALIDATION');
 error(f.teacher('admin.accounts.resetWeek',{target:{...chosen,codeHash:'forged'},week:'week2',confirmation:'RESET WEEK 2'}),'VALIDATION');error(f.teacher('admin.accounts.resetWeek',{target:chosen,targets:[chosen],week:'week2',confirmation:'RESET WEEK 2'}),'VALIDATION');
 assert.deepEqual({rows:f.db.rows,meta:f.db.meta,features:f.db.features},before);assert.equal(f.db.backups.length,0);assert.equal(f.db.commits.length,0);
});

test('no-change and uncreated accounts cannot be reset or acquire fabricated progress',()=>{
 const f=fixture({uncreated:true}),before=clone({rows:f.db.rows,meta:f.db.meta,features:f.db.features});
 const preview=f.data(f.preview()).plan;assert.equal(preview.canReset,false);assert.equal(preview.hasChanges,false);assert.ok(preview.reason);error(f.reset(),'VALIDATION');assert.deepEqual({rows:f.db.rows,meta:f.db.meta,features:f.db.features},before);assert.equal(f.db.backups.length,0);
 const ready=fixture();ready.data(ready.reset('week3'));const current=clone(ready.db.rows),plan=ready.data(ready.preview('week3')).plan;assert.equal(plan.canReset,false);assert.equal(plan.hasChanges,false);error(ready.reset('week3'),'VALIDATION');assert.deepEqual(ready.db.rows,current);assert.equal(ready.db.backups.length,1);
});

test('failed or unconfirmed private backups prevent reset before any write',()=>{
 for(const failure of ['throw','invalid']){const f=fixture(),before=clone({rows:f.db.rows,meta:f.db.meta,features:f.db.features});f.db.backupFailure=failure;error(f.reset(),'UNAVAILABLE');assert.deepEqual({rows:f.db.rows,meta:f.db.meta,features:f.db.features},before);assert.equal(f.db.pending,null);assert.equal(f.db.commits.length,0);assert.equal(f.db.events.includes('journal'),false);}
});

test('interrupted durable resets recover once and exact retries cannot duplicate backups or audit events',()=>{
 const f=fixture(),chosen=f.target(),before=clone(f.db.rows),id=crypto.randomUUID();f.db.interrupt=true;error(f.reset('week2',chosen,id),'UNAVAILABLE');assert.ok(f.db.pending);assert.deepEqual(f.db.rows,before);assert.equal(f.db.backups.length,1);
 const pending=clone(f.db.pending),retry=f.data(f.reset('week2',chosen,id));assert.equal(retry.replayed,true);assert.deepEqual(f.db.rows,pending.rows);assert.equal(f.db.commits.length,1);assert.equal(f.db.backups.length,1);assert.equal(f.db.meta.audit.filter(e=>e.requestId===id).length,1);error(f.reset('week1',chosen,id),'VALIDATION');error(f.reset('week2',chosen),'CONFLICT');
});

test('pre-reset student receipts are cleared and stale decisions cannot restore removed progress',()=>{
 const f=fixture(),before=f.student(),id=crypto.randomUUID(),decisions=before.league.lineup.decisions.map(({slotId,starterId,alternativeId,rateId})=>({slotId,starterId,alternativeId,rateId}));
 const payload={accessCode:code,expectedVersion:before.version,decisions,confirmed:true};f.data(f.send('student.league.lineup',payload,id));assert.ok(f.db.rows[0].state.receipts.some(r=>r.requestId===id));f.data(f.reset('week2'));const cleared=clone(f.db.rows);error(f.send('student.league.lineup',payload,id),'CONFLICT');assert.deepEqual(f.db.rows,cleared);assert.equal(f.db.rows[0].state.league.week2,undefined);assert.equal(f.db.rows[0].state.league.season,undefined);
});

test('week resets do not reactivate archived accounts or bypass their student access rules',()=>{
 const f=fixture();f.db.rows[0].enabled=false;Object.assign(f.db.meta.accounts['league-001'],{archivedAt:'2026-12-22T12:00:00.000Z',enabledBeforeArchive:true});const before=clone(f.db.meta.accounts['league-001']);f.data(f.reset('week2'));assert.equal(f.db.rows[0].enabled,false);assert.equal(f.db.meta.accounts['league-001'].archivedAt,before.archivedAt);assert.equal(f.db.meta.accounts['league-001'].enabledBeforeArchive,before.enabledBeforeArchive);error(f.send('student.get',{accessCode:code}),'AUTH');
});

test('Week 4 instructor review reads confirmed and draft versions after relock and verifies an isolated reset', () => {
  const { selection } = require('./fixtures/board.cjs');
  const f = fixture();
  const original = clone(f.db.rows[0].state.league);
  const target = f.target();
  assert.equal(f.student().league.boardReports, undefined);
  assert.equal(f.data(f.preview('week4')).plan.canReset, false);
  f.data(f.teacher('admin.controls.set', { targets: [target], week: 'week4', enabled: true }));
  const student = f.student();
  const evidence = student.league.boardReports.meeting1.evidence;
  const save = (confirmed, selected, expectedVersion) => f.data(f.send('student.league.boardReport',
    { accessCode: code, meeting: 'meeting1', confirmed, selection: selected, expectedVersion })).record;
  const draft = save(false, selection(evidence), student.version);
  assert.equal(f.detail().account.boardReportDraft, true);
  assert.equal(f.detail().account.boardReportConfirmed, false);
  const confirmed = save(true, selection(evidence), draft.version);
  const updated = save(false, selection(evidence, 'scouting', 'target'), confirmed.version);
  f.data(f.teacher('admin.controls.set', { targets: [f.target()], week: 'week4', enabled: false }));
  const frozen = clone({ rows: f.db.rows, meta: f.db.meta, commits: f.db.commits.length });
  const detail = f.detail(), dashboard = f.data(f.teacher('admin.dashboard.overview'));
  assert.equal(detail.account.boardReportDraft, true);
  assert.equal(detail.account.boardReportConfirmed, true);
  assert.equal(dashboard.summary.boardReportsConfirmed, 1);
  assert.equal(dashboard.accounts[1].boardReportConfirmed, false);
  assert.equal(detail.record.league.boardReports, undefined, 'View as Student receives only the gated record');
  assert.deepEqual(detail.progress.boardReports, updated.league.boardReports);
  assert.equal(f.student().league.boardReports, undefined);
  assert.equal(detail.readOnly, true);
  assert.equal(detail.account.loginCount, 3);
  assert.equal(detail.activity.filter(event => event.type === 'board-report-confirmed').length, 1);
  assert.equal(detail.activity.filter(event => event.type === 'board-report-saved').length, 2);
  assert.doesNotMatch(JSON.stringify(detail.progress.boardReports), /codeHash|seed|sessionToken|requestId/);
  assert.doesNotMatch(JSON.stringify(detail.activity), /recruitId|rateId|boardReports/);
  const chosen = f.target(), plan = f.data(f.preview('week4', chosen)).plan;
  assert.deepEqual(plan.affectedWeeks.map(week => week.key), ['week4','week5','week6','week7','week8','week9','week10','week11','week12','week13','week14','week15']);
  assert.match(plan.affectedWeeks[0].summary, /confirmed report.*draft/);
  error(f.send('admin.accounts.detail', { sessionToken: code, gameId: 'league-001' }), 'AUTH');
  assert.deepEqual({ rows: f.db.rows, meta: f.db.meta, commits: f.db.commits.length }, frozen);
  f.data(f.reset('week4', chosen));
  assert.deepEqual(f.db.backups.at(-1).snapshot.rows, frozen.rows);
  assert.deepEqual(f.db.rows[0].state.league, original);
  assert.deepEqual(f.db.rows[1], frozen.rows[1]);
  assert.equal(f.detail().account.boardReportConfirmed, false);
  assert.equal(f.detail().progress.boardReports, null);
  assert.equal(f.detail().account.weekOverrides.week4, false);
  assert.deepEqual(f.db.rows[0].state.receipts, []);
  assert.deepEqual(f.db.meta.audit.at(-1).details.affectedWeeks, ['week4','week5','week6','week7','week8','week9','week10','week11','week12','week13','week14','week15']);
});
