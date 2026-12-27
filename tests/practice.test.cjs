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
const proposalSetup = p=>({proposalId:p.id,method:'matched',players:p.players.map(a=>a.id),
  comparison:[],conditions:['both','both'],focus:'a'});
const plan = minutes=>({type:'plan',minutes});
const sum = (rows,key)=>rows.reduce((n,x)=>n+x[key],0);

test('Practice schedule requires three recorded sessions and four five-minute allocations',()=>{
  assert.ok(!Practice.ready(null));
  const p = {version:1,sessions:[],plan:null,originalPlan:null};
  const state = {practice:p};
  const confirm = minutes=>Practice.apply({},state,plan(minutes));
  assert.throws(()=>confirm([0,0,0,60]),error);
  p.sessions = Array.from({length:3},()=>({setup:{method:'matched'},attempts:Array(48).fill({})}));
  for (const wrong of [[0,0,0],[1,2,3,54],[0,0,0,55],[0,0,5,60],[-5,5,0,60],[0,0,'0',60]])
    assert.throws(()=>confirm(wrong),error);
  confirm([0,0,0,60]);
  assert.ok(Practice.ready(p));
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
    assert.ok(p.claim.includes(p.minutes+' '));
  }

  const selectedGroup=first.proposals.find(p=>p.players.length>=2);
  const setup=proposalSetup(selectedGroup), one=setup.players.slice(0,1);
  for(const wrong of [{players:[]},{players:['invalid']},{players:one.concat(one)},{proposalId:'x'},
    {method:'manual',comparison:[]},{method:'manual',comparison:setup.players},
    {method:'manual',players:one,comparison:setup.players.slice(1)},{method:'existing',players:one},
    {method:'random',players:one},{method:'previous',conditions:[1,0]},{conditions:['both',2]},
    {method:'replay'},{focus:'c'},{attempts:[]}]){
    assert.throws(()=>Practice.apply(world,f.state,session({...setup,...wrong})),error);
  }
  assert.deepEqual(f.state,original);
  for(const method of ['existing','random','manual','previous','matched']){
    const participants=['matched','previous'].includes(method)?one:setup.players;
    const change=session({...setup,method,players:participants,comparison:method==='manual'?one:[],
      focus:'b',conditions:[1,method==='previous'?'both':0]});
    const a={coach:f.state.coach},b={coach:f.state.coach};
    Practice.apply(world,a,change);
    Practice.apply(world,b,clone(change));
    assert.deepEqual(a.practice,b.practice);
    Practice.validate(world,clone(a));
    const result=Practice.project(world,a).sessions[0];
    assert.deepEqual(result.setup,change.setup);
    assert.equal(result.attempts.length,method==='previous'?24:48);
    assert.ok(result.attempts.every(t=>t.outcome&&t.a>=t.b&&t.b>=0&&t.a<=1&&
      result.groups[t.group].includes(t.playerId)&&t.condition===1-t.group));
    if(method==='manual')assert.deepEqual(result.groups[1],one);
    if(method==='existing')result.groups.forEach((ids,i)=>assert.ok(ids.every(id=>selectedGroup.players.find(p=>p.id===id).group===i)));
    if(method==='random')assert.ok(Math.abs(result.groups[0].length-result.groups[1].length)<=1);
    if(method==='previous')assert.deepEqual(result.baseline,
      selectedGroup.history.filter(x=>x.period===3&&x.playerId===one[0]));
    else assert.deepEqual(result.baseline,[]);
  }
  const send=change=>{f.state=League.apply(f.state,f.org,{type:'practice',change});};
  for(let i=0;i<3;i++){
    send(session(setup,i));
    const before=clone(f.state);
    assert.throws(()=>send(session(setup,i)),error);
    assert.deepEqual(before,f.state);
    f.state=League.validate(clone(before),f.org);
    const current=view();
    assert.equal(current.sessions.length,i+1);
    assert.deepEqual(current.proposals,first.proposals);
    if(i>0)assert.notDeepEqual(current.sessions[i].attempts,current.sessions[0].attempts);
    if(i<2)assert.throws(()=>send(plan([0,0,0,60])),error);
  }
  assert.throws(()=>send(session(setup,3)),error);
  send(plan([0,0,0,60]));
  assert.ok(Practice.ready(f.state.practice));
  const baseline=Practice.effects(world,f.state,f.state.practice.plan);
  assert.ok(Object.values(baseline).every(x=>Object.values(x).every(k=>k===0)));
  send(plan([30,15,15,0]));
  const modifiers=Practice.effects(world,f.state,f.state.practice.plan);
  assert.ok(Object.values(modifiers).every(x=>Object.values(x).every(k=>Number.isFinite(k)&&Math.abs(k)<=1)));
  assert.ok(Object.values(modifiers).some(x=>Object.values(x).some(k=>k>0)));
  assert.doesNotMatch(JSON.stringify(view()),/"(?:seed|archive|cursor|people|classification|parameters|effects|kind|form)":/);
  assert.equal(League.completion(f.state).week9,false);
  for(const key of ['season','poll','coach','boardReports'])assert.deepEqual(f.state[key],original[key]);
  assert.deepEqual(Reset.resetFrom(f.state,f.org,'week9').league,original);
  const tampered=clone(f.state);
  tampered.practice.sessions[0].attempts.pop();
  assert.throws(()=>League.validate(tampered,f.org),error);
});
