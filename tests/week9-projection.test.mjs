// Fictional league integration only. Runs with the restricted practice module.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import { gzipSync } from "node:zlib";
import { createSession, validateRecord, validateCoach } from "../site/assets/api.js";
import { nextStep } from "../site/assets/next-step.js";
import { renderCoach } from "../site/assets/coach.js";
import { routeAllowed } from "../site/assets/management.js";
import { renderFacility } from "../site/assets/facility.js";
import games from "./fixtures/film.cjs";
import meetings from "./fixtures/meetings.cjs";
import { historicalSession, legacyArchive } from "./fixtures/practice.cjs";
const require = createRequire(import.meta.url);
const Storage = require("../backend/apps_script/Core.gs");
const Reset = require("../backend/apps_script/WeekReset.gs");
const League = globalThis.LeagueCore = meetings.League;
globalThis.Week2Core = require("../backend/apps_script/Week2.gs");
const privateModel = existsSync(new URL("../.local/deployment/PracticeModel.gs",import.meta.url));
const enabled = Object.fromEntries(Storage.weekRules().filter(r=>r.implemented).map(r=>[r.key,true]));
const flags = locks => Storage.normalizeFeatures({weeks:{...enabled,week10:false,week11:false,...locks}}).features;
const at = "2026-12-24T00:00:00.000Z";
const plan = minutes => ({type:"plan",minutes});
const allocation = [20,10,5,25];
const general = [0,0,0,60];
const kickoff = ({starterIds,gameId},step) => ({stage:"pregame",step,starterIds,gameId});
const delegate = {stage:"call",step:"delegate",scope:"game",frequency:0,eventIndex:0,index:0,plan:0,watch:false,returnClose:false};
const post = {stage:"finish",step:"finish"};
function rawRecord(f,locks={}) {
  return Storage.publicRecord({gameId:"league-001",state:{
    version:20,sport:f.org.sport,updatedAt:at,receipts:[],organization:f.org,league:f.state
  }},flags(locks));
}
function project(f,locks={}) {
  const record=rawRecord(f,locks);
  if (record.league.practice) {
    assert.equal(record.league.practice.version,2);
    assert.doesNotMatch(JSON.stringify(record.league.practice),/"(?:sessions|attempts|group|setup|archive|people|kind|effects)":/);
  }
  return validateRecord(record);
}
function facility(record) {
  const html=renderFacility(record.league,{}, {completedWeeks:record.progression.completedWeeks});
  assert.doesNotMatch(html,/undefined|NaN|Infinity|practice session|experiment|run practice/i);
  return html;
}
function matchup(record,index) {
  const next=record.league.fixtures.next;
  assert.equal(next.stage,"pregame");
  assert.equal(next.minimumCalls,0);
  assert.equal(record.league.fixtures.results.length,index);
  assert.equal(nextStep(record).task.page,"facility");
  assert.match(nextStep(record).task.description,new RegExp("game "+(index+1)+" of 2","i"));
  const html=facility(record);
  assert.match(html,/data-pf="play"/);
  assert.match(html,/data-pf="simulate"/);
  if (index) assert.match(html,/data-pf="final\/0"[\s\S]*data-pf="simulate"/);
  assert.match(renderCoach(next,{}, {preview:next.preview}),/Simulate Game/);
  return next;
}

test("Continue Week follows a plan, each game and completion without any other steps",()=>{
  const week9={week9:true}, fixtures={next:null,results:[]};
  const record={features:{practiceFacility:true},league:{practice:{plan:null},fixtures},
    progression:{currentWeek:"week9",unlockedWeeks:week9,availableWeeks:week9,completedWeeks:{week9:false}}};
  const task=()=>nextStep(record).task;
  assert.match(task().description,/60-minute/);
  assert.equal(nextStep(record,{practiceFacility:false}).task,null);
  record.league.practice.plan=general;
  for (let i=1;i<=2;i++) {
    fixtures.next={stage:"pregame",game:null};
    assert.match(task().description,new RegExp("game "+i+" of 2"));
    fixtures.next={stage:"call",game:{}};
    assert.equal(task().page,"fixture");
    fixtures.results.push({minutes:general});
  }
  record.progression.currentWeek=null;
  record.progression.completedWeeks.week9=true;
  assert.equal(task(),null);
});

test("Practice transport rejects invalid allocations and obsolete actions before saving", {skip:!privateModel},async()=>{
  const f=games.schedule(games.posted("baseball"));
  Object.assign(f.org,{organizationId:randomUUID(),createdAt:at,creationStatus:"created"});
  meetings.save(f,8,meetings.pick(meetings.save(f,8).bank),true);
  const initial=rawRecord(f), requests=[];
  const client=createSession({makeRequest:(action,payload)=>({action,...payload}),send:async request=>{
    requests.push(request.action);
    return {record:initial};
  }});
  await client.login("fictional-test");
  const invalid={code:"VALIDATION"};
  await assert.rejects(client.savePractice({type:"experiment",index:0,setup:{}}),invalid);
  for(const minutes of [[0,0,60],[5,5,10,35],[1,4,5,50],[-5,5,10,50],[0,"0",0,60]]) {
    await assert.rejects(client.savePractice(plan(minutes)),invalid);
  }
  assert.deepEqual(requests,["student.login"]);
  assert.equal(client.hasPendingSave,false);
  f.state=League.apply(f.state,f.org,{type:"practice",change:plan(allocation)});
  const saved=rawRecord(f);
  assert.deepEqual(validateRecord(saved).league.practice.plan,allocation);
  for(const mutate of [
    l=>{l.practice.originalPlan=null;},
    l=>{l.practice.plan=[15,15,15,10];},
    l=>{l.fixtures.next.practiceMinutes=[4,6,0,50];},
    l=>{l.practice.proposals[0].history[0].a=99999;}
  ]) {
    const malformed=structuredClone(saved);
    mutate(malformed.league);
    assert.throws(()=>validateRecord(malformed),{code:"TRANSPORT"});
  }
});

for (const sport of games.sports) test(sport+" · Week 9 full projections through posted finals, relocks, earlier resets", {skip:!privateModel},()=>{
  const f = games.schedule(games.posted(sport));
  Object.assign(f.org,{organizationId:randomUUID(),createdAt:at,creationStatus:"created"});
  const read = locks => project(f,locks);
  const save = (type,change) => { f.state=League.apply(f.state,f.org,{type,change}); };
  assert.equal(read().league.practice,undefined);
  assert.throws(()=>save("practice",plan(general)));
  meetings.save(f,8,meetings.pick(meetings.save(f,8).bank),true);
  const original = f.state, initial=read();
  assert.equal(nextStep(initial).week,9);
  assert.equal(nextStep(initial).task.page,"facility");
  assert.doesNotMatch(nextStep(initial).task.description,/session|experiment/i);
  assert.ok(routeAllowed({page:"facility"},initial.features,initial.league,initial.progression));
  assert.equal(initial.league.practice.proposals.length,3);
  assert.equal(initial.league.practice.plan,null);
  assert.equal(initial.league.fixtures.next,null);
  const firstVisit=facility(initial);
  assert.equal(firstVisit.match(/data-pf-time=/g)?.length,4);
  assert.match(firstVisit,/data-pf="confirm"/);
  for (const p of initial.league.practice.proposals) {
    assert.ok(p.history.length);
    assert.ok(firstVisit.includes('data-pf="evidence/'+p.id+'"'));
  }
  assert.throws(()=>save("practice",{type:"experiment",index:0,setup:{}}),{code:"VALIDATION"});
  assert.equal(f.state.practice,undefined);
  save("practice",plan(allocation));
  const scheduled=read();
  assert.deepEqual(scheduled.league.practice.proposals,initial.league.practice.proposals);
  assert.equal(scheduled.league.poll.completedGames,10);
  assert.equal(scheduled.progression.completedWeeks.week9,false);
  const first=matchup(scheduled,0);
  assert.deepEqual(first.practiceMinutes,allocation);
  save("fixture",kickoff(first,"start"));
  const opened=read();
  assert.equal(opened.league.fixtures.next.minimumCalls,0);
  assert.equal(nextStep(opened).task.page,"fixture");
  assert.equal(read({week9:false}).league.fixtures,undefined);
  assert.throws(()=>save("practice",plan(general)),{code:"VALIDATION"});
  save("fixture",delegate);
  const finished=read().league.fixtures.next;
  assert.equal(finished.stage,"finish");
  assert.equal(finished.game.calls.length,0);
  save("fixture",post);
  const one=read();
  assert.equal(one.league.poll.completedGames,11);
  assert.equal(one.progression.completedWeeks.week9,false);
  const second=matchup(one,1);
  assert.notEqual(second.gameId,first.gameId);
  save("practice",plan(general));
  assert.deepEqual(read().league.fixtures.next.practiceMinutes,general);
  save("fixture",kickoff(second,"simulate"));
  const t=performance.now(), done=read(), ms=Math.round(performance.now()-t);
  assert.equal(done.league.poll.completedGames,12);
  assert.equal(done.progression.completedWeeks.week9,true);
  assert.equal(done.progression.currentWeek,"week10");
  assert.equal(nextStep(done).task,null);
  assert.deepEqual(done.league.fixtures.results.map(r=>r.minutes),[allocation,general]);
  assert.deepEqual(done.league.fixtures.results.map(r=>r.mode),["play","simulate"]);
  const {beforeGames,afterGames,metrics}=done.league.fixtures.summary;
  assert.equal(afterGames,2);
  assert.equal(beforeGames,10);
  assert.equal(new Set(metrics.map(m=>m.proposalIndex)).size,3);
  assert.ok(metrics.every(m=>m.before.d>0 && m.after.d>0));
  assert.ok(metrics.some(m=>m.players.length));
  assert.deepEqual(done.league.practice.proposals,initial.league.practice.proposals);
  assert.deepEqual(done.league.coach,initial.league.coach);
  assert.deepEqual(done.league.boardReports,initial.league.boardReports);
  assert.deepEqual(done.league.poll.editions.slice(0,initial.league.poll.editions.length),initial.league.poll.editions);
  const replay=League.fixtureRules().replay(f.world,f.state,first.gameId);
  assert.deepEqual(validateCoach(replay,sport,f.league.roster,true).game,finished.game);
  const report=facility(done);
  assert.match(report,/Week 9 complete/i);
  assert.match(report,/data-pf-field="official"/);
  for (const {id} of initial.league.practice.proposals) assert.ok(report.includes('data-pf="evidence/'+id+'"'));
  save("practice",plan([0,60,0,0]));
  const changed=read();
  assert.deepEqual(changed.league.practice.originalPlan,allocation);
  assert.deepEqual(changed.league.fixtures,done.league.fixtures);
  assert.equal(changed.progression.completedWeeks.week9,true);
  const locked=read({week9:false});
  assert.equal(locked.league.poll.completedGames,10);
  assert.equal(locked.league.practice,undefined);
  assert.equal(locked.progression.completedWeeks.week9,true);
  assert.equal(read({week7:false}).league.fixtures.results.length,2);
  assert.deepEqual(Reset.resetFrom(f.state,f.org,"week9").league,original);
  const rewind=Reset.resetFrom(f.state,f.org,"week8").league;
  assert.equal(rewind.practice,undefined);
  assert.equal(rewind.fixtures,undefined);
  assert.deepEqual(rewind.coach,original.coach);
  const bytes=data=>gzipSync(JSON.stringify(data)).length;
  console.log(sport,JSON.stringify({ms,prior:bytes(original),stored:bytes(f.state),replay:bytes(f.state.fixtures.recordings),
    openingPractice:bytes(initial.league.practice),confirmedPractice:bytes(scheduled.league.practice),
    projection:bytes(done),facility:bytes([done.league.practice,done.league.fixtures])}));
});

test("Version-one saved game resumes with its own inputs and keeps the archive private", {skip:!privateModel},()=>{
  const f=games.schedule(games.posted("football"));
  Object.assign(f.org,{organizationId:randomUUID(),createdAt:at,creationStatus:"created"});
  meetings.save(f,8,meetings.pick(meetings.save(f,8).bank),true);
  const original=f.state;
  const save=(type,change)=>{f.state=League.apply(f.state,f.org,{type,change});};
  save("practice",plan(allocation));
  const archive=legacyArchive(f.state.practice.archive);
  const sessions=archive.map(({proposal})=>historicalSession(proposal,"matched"));
  Object.assign(f.state.practice,{version:1,sessions,archive});
  const saved=structuredClone(f.state.practice);
  const first=matchup(project(f),0);
  save("fixture",kickoff(first,"start"));
  const underway=structuredClone(f.state);
  const resumed=project(f).league.fixtures.next;
  assert.deepEqual(f.state,underway);
  assert.deepEqual(resumed.practiceMinutes,allocation);
  assert.equal(project(f,{week9:false}).league.practice,undefined);
  assert.deepEqual(project(f).league.fixtures.next,resumed);
  save("fixture",delegate);
  const finished=project(f).league.fixtures.next;
  save("fixture",post);
  assert.deepEqual(f.state.fixtures.finals[0].form,underway.fixtures.active.form);
  const second=matchup(project(f),1);
  save("fixture",kickoff(second,"simulate"));
  const complete=structuredClone(f.state);
  assert.deepEqual(complete.practice,saved);
  assert.ok(project(f).progression.completedWeeks.week9);
  save("practice",plan(general));
  const updated=project(f);
  assert.ok(updated.progression.completedWeeks.week9);
  assert.deepEqual(updated.league.practice.originalPlan,allocation);
  assert.deepEqual(f.state.practice.archive,saved.archive);
  assert.deepEqual(f.state.practice.sessions,saved.sessions);
  assert.deepEqual(f.state.fixtures,complete.fixtures);
  const replay=League.fixtureRules().replay(f.world,f.state,first.gameId);
  assert.deepEqual(validateCoach(replay,"football",f.league.roster,true).game,finished.game);
  assert.deepEqual(Reset.resetFrom(f.state,f.org,"week9").league,original);
});
