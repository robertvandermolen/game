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
    Array.from(a).every(n=>Number.isInteger(n)&&n>=0&&n<=60&&n%5===0)&&a.reduce((s,n)=>s+n,0)===60;
  const ready=p=>!!p&&(p.version===1||p.version===2)&&Array.isArray(p.archive)&&p.archive.length===3&&
    schedule(p.originalPlan)&&schedule(p.plan);
  function proposal(entry) {
    const {id,role,mode,drill,emphasis,detail,minutes,metrics,conditions,unit,players,film,claimGroups,claim}=entry.proposal;
    // Only the closing request in a version-one pitch needs new wording.
    // Keep its statistical argument and the archived pitch exactly as saved.
    const split=claim.lastIndexOf('. ')+2;
    const ending=claim.slice(split);
    const request=/more minutes|another |^Let’s add /.test(ending)?
      'I’d like '+minutes+' minutes of daily practice for this drill.':ending;
    return {id,role,mode,drill,emphasis,detail,minutes,unit,claimGroups,
      metrics:metrics.slice(),conditions:conditions.slice(),film:film&&copy(film),
      claim:claim.slice(0,split)+request,request,
      players:players.map(({id,name,position,attended})=>({id,name,position,attended})),
      history:entry.rows.map(([index,period,condition,n,a,b])=>({playerId:players[index].id,period,condition,n,a,b}))};
  }
  function project(world,state) {
    // Reading is pure. Until confirmation the same seed and Film Room
    // choice reproduce the staff proposals, without creating a record.
    const p=state.practice||{archive:model().generate(world,state),plan:null,originalPlan:null};
    return {version:2,proposals:p.archive.map(proposal),
      plan:p.plan&&p.plan.slice(),originalPlan:p.originalPlan&&p.originalPlan.slice()};
  }
  function apply(world,state,action) {
    check(fields(action,['type','minutes'])&&action.type==='plan'&&schedule(action.minutes),
      'Assign exactly 60 minutes in five-minute steps.');
    check(!state.fixtures?.active?.game,'Finish the game in progress before changing practice.');
    const p=state.practice||{version:2,archive:model().generate(world,state)};
    p.plan=action.minutes.slice();
    if(!state.fixtures?.finals?.length)p.originalPlan=p.plan.slice();
    state.practice=p;
    return state;
  }
  function effects(world,state,minutes) {
    check(ready(state.practice)&&schedule(minutes));
    return model().effects(world,state.practice.archive,minutes);
  }
  // Read-only structural checks for private version-one records. No new
  // session can be created, exposed or used to set the schedule.
  function setupFor(archive,setup) {
    check(fields(setup,['proposalId','method','players','comparison','conditions','focus']));
    const entry=archive.find(i=>i.proposal.id===setup.proposalId);
    check(entry);
    const {players,comparison,conditions,method,focus}=setup;
    const eligible=entry.proposal.players.map(p=>p.id);
    const subset=(a,b)=>Array.isArray(a)&&a.length<=b.length&&new Set(a).size===a.length&&a.every(id=>b.includes(id));
    check(subset(players,eligible)&&players.length>0);
    check(Array.isArray(conditions)&&conditions.length===2&&conditions.every(c=>[0,1,'both'].includes(c))&&
      (method!=='previous'||conditions[1]==='both')&&['a','b'].includes(focus));
    check(['matched','random','existing','manual','previous'].includes(method)&&subset(comparison,players)&&
      (method==='manual'||!comparison.length));
    check(!['random','existing','manual'].includes(method)||players.length>=2);
    if(method==='manual')check(comparison.length&&comparison.length<players.length);
    if(method==='existing')check(new Set(entry.proposal.players.filter(p=>players.includes(p.id)).map(p=>p.group)).size===2);
    return entry;
  }
  function validate(world,state) {
    const p=state.practice,legacy=p?.version===1;
    const keys=['version','archive','plan','originalPlan'];
    check((legacy||p?.version===2)&&fields(p,legacy?keys.concat('sessions'):keys)&&
      Array.isArray(p.archive)&&p.archive.length===3&&
      (!legacy||Array.isArray(p.sessions)&&p.sessions.length<=3)&&
      ((p.plan===null&&p.originalPlan===null&&!state.fixtures)||ready(p)));
    if(p.plan && !state.fixtures?.finals?.length)check(p.originalPlan.every((n,i)=>n===p.plan[i]));
    const ids=world.roster.map(a=>a.id);
    const playerKeys=legacy?['id','name','number','position','portraitId','group','attended']:['id','name','position','attended'];
    p.archive.forEach((entry,index)=>{
      const item=entry?.proposal;
      check(item&&item.id==='p'+index&&Array.isArray(item.players)&&item.players.length>0&&item.players.length<=24&&
        typeof item.claim==='string'&&item.claim.includes('. ')&&[15,20,25,30].includes(item.minutes)&&
        Array.isArray(item.conditions)&&item.conditions.length===2&&Array.isArray(item.metrics)&&item.metrics.length===2&&
        new Set(item.players.map(a=>a.id)).size===item.players.length&&item.players.every(a=>
          fields(a,playerKeys)&&ids.includes(a.id)&&(!legacy||[0,1].includes(a.group))&&typeof a.attended==='boolean')&&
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
    if(!legacy)return;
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
