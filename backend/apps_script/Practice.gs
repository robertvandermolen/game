/* Week 9. Pure practice observations and decisions. No official game writes.
 * PracticeModel is a versioned, restricted Apps Script source included with
 * the private deployment bundle. Only proposal facts leave this module. */
var PracticeCore = (function () {
  'use strict';
  const model=()=>typeof PracticeModel!=='undefined' ? PracticeModel : require('../../.local/deployment/PracticeModel.gs');
  const copy=value=>JSON.parse(JSON.stringify(value));
  const includes=(a,k)=>Array.isArray(a)&&a.includes(k);
  const fields=(value,names)=>!!value&&typeof value==='object'&&!Array.isArray(value)&&
    Object.keys(value).length===names.length&&names.every(k=>Object.prototype.hasOwnProperty.call(value,k));
  function check(ok,message) {
    if(ok)return;
    const e=new Error(message||'The saved practice record is incomplete. Reload to check the schedule.');
    e.code=e.leagueCode='VALIDATION';
    throw e;
  }
  const schedule=a=>Array.isArray(a)&&a.length===4&&
    a.every(n=>Number.isInteger(n)&&n>=0&&n<=60&&n%5===0)&&a.reduce((s,n)=>s+n,0)===60;
  const ready=p=>!!p&&p.version===1&&Array.isArray(p.sessions)&&p.sessions.length===3&&
    p.sessions.every(s=>s&&s.setup&&Array.isArray(s.attempts)&&s.attempts.length===(s.setup.method==='previous'?24:48))&&
    schedule(p.originalPlan)&&schedule(p.plan);
  function proposal(entry) {
    const {id,role,mode,drill,emphasis,detail,minutes,metrics,conditions,unit,players,film,claimGroups,claim}=entry.proposal;
    return {id,role,mode,drill,emphasis,detail,minutes,metrics,conditions,unit,players,film,claimGroups,claim,
      history:entry.rows.map(([index,period,condition,n,a,b])=>({playerId:players[index].id,period,condition,n,a,b}))};
  }
  function project(world,state) {
    // A visit cannot initialize progress. Before session one, the immutable
    // season and Week 7 review always give the same three proposals.
    const p=state.practice||{archive:model().generate(world,state),sessions:[],plan:null,originalPlan:null};
    return copy({version:1,proposals:p.archive.map(proposal),sessions:p.sessions,plan:p.plan,originalPlan:p.originalPlan});
  }
  function setupFor(archive,setup) {
    check(fields(setup,['proposalId','method','players','comparison','conditions','focus']),'Choose the practice setup.');
    const entry=archive.find(i=>i.proposal.id===setup.proposalId);
    check(entry,'Select one of your three proposals.');
    const {players,comparison,conditions,method,focus}=setup;
    const eligible=entry.proposal.players.map(p=>p.id);
    const subset=(a,b)=>Array.isArray(a)&&a.length<=b.length&&new Set(a).size===a.length&&a.every(id=>b.includes(id));
    check(subset(players,eligible)&&players.length>0,'Choose eligible players for this drill.');
    check(Array.isArray(conditions)&&conditions.length===2&&conditions.every(c=>[0,1,'both'].includes(c))&&
      (method!=='previous'||conditions[1]==='both')&&['a','b'].includes(focus),'Check the conditions and the outcome to track.');
    check(['matched','random','existing','manual','previous'].includes(method)&&subset(comparison,players)&&
      (method==='manual'||!comparison.length),'Choose how to divide the players.');
    check(!['random','existing','manual'].includes(method)||players.length>=2,'Choose at least two players or compare practice blocks.');
    if(method==='manual')check(comparison.length&&comparison.length<players.length,'Include a player in each practice group.');
    if(method==='existing')check(new Set(entry.proposal.players.filter(p=>players.includes(p.id)).map(p=>p.group)).size===2,
      'Include a player from each practice group.');
    return entry;
  }
  function experiment(world,entry,index,setup) {
    const engine=model(),p=entry.proposal;
    const key=world.season.seed+'|session|1|'+index+'|'+p.id;
    const {players,comparison,conditions,method}=setup;
    const selected=p.players.filter(a=>players.includes(a.id)).map(a=>a.id);
    let groups;
    if(method==='matched'||method==='previous')groups=[selected,selected.slice()];
    else if(method==='random'){
      const order=engine.shuffle(engine.stream(key+'|assignment'),selected);
      groups=[order.slice(0,Math.ceil(order.length/2)),order.slice(Math.ceil(order.length/2))];
    }else{
      const controls=method==='manual'?comparison:p.players.filter(a=>a.group===1).map(a=>a.id);
      groups=[selected.filter(id=>!controls.includes(id)),selected.filter(id=>controls.includes(id))];
    }
    const attempts=[],baseline=[];
    if(method==='previous')for(const row of proposal(entry).history) {
      if(row.period===3&&selected.includes(row.playerId))baseline.push(row);
    }
    const orders=groups.map((ids,i)=>engine.shuffle(engine.stream(key+'|order|'+(method==='matched'?0:i)),ids));
    const draw=engine.stream(key+'|attempts');
    // Rotate through the whole group. Alternate the first condition between
    // athletes and swap it for each return trip through the same group.
    for(let i=0;i<24;i++)for(let group=0;group<(method==='previous'?1:2);group++){
      const order=orders[group],slot=i%order.length,playerId=order[slot];
      const condition=conditions[group]==='both'?(slot+Math.floor(i/order.length))%2:conditions[group];
      attempts.push({playerId,group,condition,...engine.observe(draw,entry,playerId,condition,group===0)});
    }
    return {setup:copy(setup),groups,attempts,baseline};
  }
  function apply(world,state,action) {
    if(action&&action.type==='experiment'){
      const saved=state.practice;
      check(fields(action,['type','index','setup'])&&action.index===(saved?saved.sessions.length:0)&&action.index<3,
        'This session is no longer available. Reopen your results.');
      const p=saved||{version:1,archive:model().generate(world,state),sessions:[],plan:null,originalPlan:null};
      const entry=setupFor(p.archive,action.setup);
      const session=experiment(world,entry,action.index,action.setup);
      p.sessions.push(session);
      state.practice=p;
    }else{
      check(fields(action,['type','minutes'])&&action.type==='plan'&&schedule(action.minutes),
        'Assign exactly 60 minutes in five-minute steps.');
      const p=state.practice;
      check(p&&p.sessions.length===3,'Complete all three practice sessions before setting the schedule.');
      check(!state.fixtures?.active?.game,'Finish the game in progress before changing practice.');
      p.plan=action.minutes.slice();
      if(!state.fixtures?.finals?.length)p.originalPlan=p.plan.slice();
    }
    return state;
  }
  function effects(world,state,minutes) {
    check(ready(state.practice)&&schedule(minutes));
    return model().effects(world,state.practice.archive,state.practice.sessions,minutes);
  }
  function validate(world,state) {
    const p=state.practice;
    check(fields(p,['version','archive','sessions','plan','originalPlan'])&&p.version===1&&
      Array.isArray(p.archive)&&p.archive.length===3&&Array.isArray(p.sessions)&&p.sessions.length>0&&p.sessions.length<=3&&
      ((p.plan===null&&p.originalPlan===null&&!state.fixtures)||ready(p)));
    if(p.plan && !state.fixtures?.finals?.length)check(p.originalPlan.every((n,i)=>n===p.plan[i]));
    const ids=world.roster.map(a=>a.id);
    p.archive.forEach((entry,index)=>{
      const item=entry?.proposal;
      check(item&&item.id==='p'+index&&Array.isArray(item.players)&&item.players.length>0&&item.players.length<=24&&
        new Set(item.players.map(a=>a.id)).size===item.players.length&&item.players.every(a=>
          fields(a,['id','name','number','position','portraitId','group','attended'])&&
          ids.includes(a.id)&&[0,1].includes(a.group)&&typeof a.attended==='boolean')&&
        (item.film===null||fields(item.film,['minutes','phase','action','outcome','playerIds'])&&
          item.film.minutes===30&&Array.isArray(item.film.playerIds)&&item.film.playerIds.every(id=>ids.includes(id)))&&
        Array.isArray(entry.people)&&entry.people.length===item.players.length&&
        entry.people.every(a=>Array.isArray(a)&&a.length===4&&a.every(Number.isFinite))&&
        Number.isFinite(entry.spread)&&Number.isFinite(entry.loss)&&Array.isArray(entry.rows)&&
        entry.rows.length>0&&entry.rows.length<=item.players.length*10+7);
      entry.rows.forEach(row=>{
        check(Array.isArray(row)&&row.length===6&&row.every(n=>Number.isInteger(n)&&n>=0));
        const [i,period,condition,n,a,b]=row;
        check(item.players[i]&&period<=4&&condition<=1&&n>0&&n<=200&&a<=n&&b<=a);
      });
    });
    for(const session of p.sessions){
      check(fields(session,['setup','groups','attempts','baseline']));
      const entry=setupFor(p.archive,session.setup);
      const {groups,attempts,baseline,setup}=session;
      const previous=setup.method==='previous',paired=previous||setup.method==='matched';
      check(Array.isArray(groups)&&groups.length===2&&groups.every(group=>Array.isArray(group)&&group.length&&
        group.every(id=>setup.players.includes(id))&&new Set(group).size===group.length)&&
        setup.players.every(id=>Number(groups[0].includes(id))+Number(groups[1].includes(id))===(paired?2:1)));
      if(setup.method==='random')check(Math.abs(groups[0].length-groups[1].length)<=1);
      if(setup.method==='manual')check(groups[1].length===setup.comparison.length&&
        groups[1].every(id=>setup.comparison.includes(id)));
      if(setup.method==='existing')check(groups.every((group,i)=>group.every(id=>
        entry.proposal.players.find(a=>a.id===id).group===i)));
      check(Array.isArray(attempts)&&attempts.length===(previous?24:48)&&attempts.every((a,i)=>
        fields(a,['playerId','group','condition','a','b','outcome'])&&a.group===(previous?0:i%2)&&
        includes(groups[a.group],a.playerId)&&[0,1].includes(a.condition)&&
        (setup.conditions[a.group]==='both'||setup.conditions[a.group]===a.condition)&&
        [0,1].includes(a.a)&&[0,1].includes(a.b)&&a.b<=a.a&&typeof a.outcome==='string'&&a.outcome.length<=80));
      const expected=previous?proposal(entry).history.filter(x=>x.period===3&&setup.players.includes(x.playerId)):[];
      check(JSON.stringify(expected)===JSON.stringify(baseline));
    }
  }
  return {project,apply,validate,ready,effects};
}());
if(typeof module!=='undefined') module.exports=PracticeCore;
