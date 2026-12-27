'use strict';
const proposalSetup = p=>({proposalId:p.id,method:'matched',players:p.players.map(a=>a.id),
  comparison:[],conditions:['both','both'],focus:'a'});
// Synthetic version-one records exercise the historical validator without
// enabling a session mutation or generating any new outcomes in production.
function legacyArchive(archive) {
  const old=JSON.parse(JSON.stringify(archive));
  for(const {proposal} of old)proposal.players.forEach((p,i)=>{
    p.group ??= i%2;
    p.number ??= String(i+1);
    p.portraitId ??= null;
  });
  return old;
}
function historicalSession(p,method) {
  const setup={...proposalSetup(p),method};
  const ids=setup.players;
  let groups=[ids,ids];
  if(method==='random')groups=[ids.slice(0,Math.ceil(ids.length/2)),ids.slice(Math.ceil(ids.length/2))];
  if(method==='existing')groups=[0,1].map(i=>p.players.filter(a=>a.group===i).map(a=>a.id));
  if(method==='manual'){
    setup.comparison=ids.slice(0,1);
    groups=[ids.slice(1),setup.comparison];
  }
  const previous=method==='previous';
  const attempts=Array.from({length:previous?24:48},(_,i)=>{
    const group=previous?0:i%2;
    return {playerId:groups[group][(previous?i:Math.floor(i/2))%groups[group].length],
      group,condition:i%2,a:1,b:0,outcome:'Recorded observation'};
  });
  const baseline=previous?p.history.filter(x=>x.period===3):[];
  return {setup,groups,attempts,baseline};
}

module.exports={historicalSession,proposalSetup,legacyArchive};
