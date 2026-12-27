'use strict';
// Fictional, nonplayable records. These integration checks use the owner's
// private deployment source if installed. No game or transport is started.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const Practice = require('../backend/apps_script/Practice.gs');
const League = require('../backend/apps_script/League.gs');
const Reset = require('../backend/apps_script/WeekReset.gs');
const {posted,schedule,sports} = require('./fixtures/film.cjs');
const {save,pick} = require('./fixtures/meetings.cjs');
const skip = !fs.existsSync(path.join(__dirname,'../.local/deployment/PracticeModel.gs'));
const error = {code:'VALIDATION'};
const clone = x=>JSON.parse(JSON.stringify(x));
const session = (setup,index=0)=>({type:'experiment',index,setup});
const {historicalSession,proposalSetup,legacyArchive} = require('./fixtures/practice.cjs');
const plan = minutes=>({type:'plan',minutes});
const sum = (rows,key)=>rows.reduce((n,x)=>n+x[key],0);

test('A schedule requires four five-minute allocations totaling 60',()=>{
  assert.ok(!Practice.ready(null));
  const p = {version:2,archive:[{},{},{}],plan:null,originalPlan:null};
  const state = {practice:p};
  const confirm = minutes=>Practice.apply({},state,plan(minutes));
  assert.ok(!Practice.ready(p));
  assert.throws(()=>Practice.apply({},state,session({})),error);
  assert.throws(()=>Practice.apply({},state,{...plan([60,0,0,0]),archive:[]}),error);
  for (const wrong of [[0,0,0],[1,2,3,54],[0,0,0,55],[0,0,5,60],[-5,5,0,60],[0,0,'0',60],[,0,0,60]])
    assert.throws(()=>confirm(wrong),error);
  confirm([0,0,0,60]);
  assert.ok(Practice.ready(p));
  assert.ok(!Practice.ready({...p,version:3}));
  for(let a=0;a<=60;a+=5)for(let b=0;b<=60-a;b+=5)for(let c=0;c<=60-a-b;c+=5){
    const allocation=[a,b,c,60-a-b-c];
    confirm(allocation);
    assert.deepEqual(p.plan,allocation);
    assert.deepEqual(p.originalPlan,allocation);
    assert.ok(Practice.ready(p));
  }
  confirm([10,0,30,20]);
  state.fixtures={active:{game:{}},finals:[]};
  assert.throws(()=>confirm([15,15,15,15]),error);
  state.fixtures={active:null,finals:[{gameId:'first'}]};
  confirm([0,0,0,60]);
  assert.deepEqual(p.originalPlan,[10,0,30,20]);
  assert.deepEqual(p.plan,[0,0,0,60]);
});

for (const sport of sports) test(sport+' · practice to schedule with the original Film Room and board evidence',{skip},()=>{
  const f=posted(sport);
  const selected=f.state.coach.film.clips[0], emphasis=selected.emphases[1];
  schedule(f,selected,1);
  assert.throws(()=>League.apply(f.state,f.org,{type:'practice',change:plan([0,0,0,60])}),error);
  const {bank}=save(f,8);
  save(f,8,pick(bank),true);
  const original=clone(f.state), {world}=f;
  const view=()=>Practice.project(world,f.state);
  const first=view();
  assert.deepEqual(first,view());
  assert.deepEqual(f.state,original);
  const legacy=Practice.project(world,{...f.state,coach:{...f.state.coach,review:{defend:0,reconsider:1}}});
  assert.ok(legacy.proposals.every(p=>!p.film));
  assert.deepEqual(Object.keys(first).sort(),['originalPlan','plan','proposals','version']);
  assert.equal(first.version,2);
  assert.equal(first.plan,null);
  assert.equal(first.proposals.length,3);
  assert.equal(new Set(first.proposals.map(p=>p.role)).size,3);
  assert.ok(first.proposals.every(p=>p.role&&p.claim&&p.drill&&p.emphasis&&p.detail));
  const linked=first.proposals.find(p=>p.film);
  assert.equal(linked.drill,selected.drill);
  assert.equal(linked.emphasis,emphasis.label);
  assert.equal(linked.detail,emphasis.detail);
  assert.equal(linked.film.action,selected.action);
  assert.equal(linked.film.outcome,selected.outcome);
  assert.equal(linked.film.minutes,30);
  for(const p of first.proposals){
    assert.ok(p.history.every(a=>a.n>0&&a.b>=0&&a.b<=a.a&&a.a<=a.n&&p.players.some(q=>q.id===a.playerId)));
    assert.ok(p.players.every(a=>world.roster.some(o=>o.id===a.id&&o.name===a.name&&o.position===a.position)));
    assert.equal(new Set(p.history.map(r=>r.period)).size,5);
    for(const flag of [0,1]){
      const rows=p.history.filter(r=>p.claimGroups==='attendance' ?
        r.period===4&&Number(p.players.find(a=>a.id===r.playerId).attended)===flag : r.period===flag+3);
      const n=sum(rows,'n'), a=sum(rows,'a');
      assert.ok(n>0);
      assert.ok(p.claim.includes(a+' of '+n)&&p.claim.includes((100*a/n).toFixed(1)+'%'));
    }
    assert.ok(p.claim.endsWith(p.request)&&p.request.includes(p.minutes+' minutes'));
    assert.doesNotMatch(p.request,/another|more minutes|add |additional/i);
  }

  const send=change=>{f.state=League.apply(f.state,f.org,{type:'practice',change});};
  const selectedGroup=first.proposals.find(p=>p.players.length>=2);
  const setup=proposalSetup(selectedGroup);
  assert.throws(()=>send(session(setup)),error);
  assert.deepEqual(f.state,original);
  send(plan([0,0,0,60]));
  assert.ok(Practice.ready(f.state.practice));
  assert.equal(f.state.practice.version,2);
  assert.ok(!('sessions' in f.state.practice));
  assert.deepEqual(view().proposals,first.proposals);
  const detached=view();
  detached.proposals[0].metrics[0]='Changed label';
  detached.proposals[0].history[0].n=0;
  detached.proposals[0].players[0].name='Changed athlete';
  detached.proposals.find(p=>p.film).film.playerIds.push('unrecorded');
  detached.plan[0]=60;
  assert.deepEqual(view().proposals,first.proposals);
  assert.deepEqual(f.state.practice.plan,[0,0,0,60]);
  const baseline=Practice.effects(world,f.state,f.state.practice.plan);
  assert.ok(Object.values(baseline).every(x=>Object.values(x).every(k=>k===0)));
  send(plan([30,15,15,0]));
  const modifiers=Practice.effects(world,f.state,f.state.practice.plan);
  assert.ok(Object.values(modifiers).every(x=>Object.values(x).every(k=>Number.isFinite(k)&&Math.abs(k)<=1)));
  assert.ok(Object.values(modifiers).some(x=>Object.values(x).some(k=>k>0)));
  assert.doesNotMatch(JSON.stringify(view()),/"(?:seed|archive|cursor|people|classification|parameters|effects|kind|form|sessions|attempts|setup|groups|group|baseline|comparison)":/);
  assert.equal(League.completion(f.state).week9,false);
  for(const key of ['season','poll','coach','boardReports'])assert.deepEqual(f.state[key],original[key]);
  assert.deepEqual(Reset.resetFrom(f.state,f.org,'week9').league,original);
  const archive=legacyArchive(f.state.practice.archive);
  const item=archive.find(a=>a.proposal.id===selectedGroup.id).proposal;
  const source={...selectedGroup,players:item.players};
  const historicalMethods=[[],['matched'],['existing','previous'],['matched','manual','random']];
  for(const [count,methods] of historicalMethods.entries()){
    const old=clone(archive);
    const p=old[0].proposal;
    const m=p.minutes;
    const request=['Give us '+m+' more minutes a day.','I’d like another '+m+' minutes each practice.',
      'Let’s add '+m+' minutes to this drill.','Can we put '+m+' more minutes on the clock?'][count];
    const evidence=p.claim.slice(0,-first.proposals[0].request.length);
    p.claim=evidence+request;
    const sessions=methods.map(method=>historicalSession(source,method));
    const prior={version:1,archive:old,sessions,plan:null,originalPlan:null};
    const saved={...original,practice:clone(prior)};
    Practice.validate(world,saved);
    const visible=Practice.project(world,saved);
    assert.deepEqual(saved.practice,prior);
    assert.ok(visible.proposals[0].claim.startsWith(evidence));
    assert.doesNotMatch(visible.proposals[0].claim,/another|more minutes|add |additional/i);
    assert.ok(visible.proposals[0].request.includes(m+' minutes'));
    assert.deepEqual(visible.proposals.map(x=>x.history),first.proposals.map(x=>x.history));
    assert.ok(!('sessions' in visible));
    assert.throws(()=>Practice.apply(world,saved,session(setup,count)),error);
    Practice.apply(world,saved,plan([30,15,15,0]));
    Practice.validate(world,saved);
    assert.ok(Practice.ready(saved.practice));
    assert.deepEqual(saved.practice.archive,prior.archive);
    assert.deepEqual(saved.practice.sessions,prior.sessions);
    assert.deepEqual(Practice.effects(world,saved,saved.practice.plan),modifiers);
    if(count){
      saved.practice.sessions[0].attempts.pop();
      assert.throws(()=>Practice.validate(world,saved),error);
    }
  }
  const tampered=clone(f.state);
  tampered.practice.sessions=[];
  assert.throws(()=>League.validate(tampered,f.org),error);
});
