'use strict';
// Nonplayable Week 12 checkpoints. Produce real games through round 20,
// with the restricted models when available. No accounts or transport.
const {prepared,sports,Fixtures:F,kickoff,resume,delegate,finish} = require('./game-plan.cjs');
const {posted,schedule} = require('./film.cjs');
const {save,pick,League,at} = require('./meetings.cjs');
const {randomUUID} = require('node:crypto');
function ready(sport, options = {}) {
  const {variation=0,modes=['simulate','simulate'],manual=false,prices,promotions} = options;
  const variant = !!(variation % 2);
  let f;
  if (variant || options.minutes) {
    f = schedule(posted(sport,options));
    Object.assign(f.org,{organizationId:randomUUID(),createdAt:at,creationStatus:'created'});
    save(f,8,pick(save(f,8).bank,1),true);
    const minutes = options.minutes || [5,30,25,0];
    f.state = League.apply(f.state,f.org,{type:'practice',change:{type:'plan',minutes}});
    for (let i=0;i<2;i++) {
      if (i && options.revised) {
        f.state = League.apply(f.state,f.org,{type:'practice',change:{type:'plan',minutes:options.revised}});
      }
      F.apply(f.world,f.state,kickoff(F.project(f.world,f.state).next,'simulate'));
    }
  } else f = prepared(sport,options);
  const {world,state}=f;
  const play = action=>F.apply(world,state,action,10);
  const live = ()=>F.project10(world,state).next;
  f.scouting=[];
  modes.forEach((mode,i)=>{
    const initial = variant ? 30 : 65;
    const preview=live();
    const {name,wins,losses,draws,form}=preview.teams[1];
    f.scouting.push({name,wins,losses,draws,form,strategy:preview.strategy});
    play(kickoff(preview,mode,initial));
    if (mode==='start') {
      // The opening play may be on defense. Exercise a genuine tactical
      // override before handing off, even when that first play is ineligible.
      while (manual) {
        const {tape,calls,atBreak}=state.fixtures.active.game;
        if (atBreak || tape.some(r=>r.tactic && !r.tacticAutomatic)) break;
        play({stage:'call',step:'choose',optionId:'play-0',eventIndex:tape.length,index:calls.length});
      }
      if (!state.fixtures.active.game.atBreak) play(delegate(live()));
    }
    play(resume(live(),variant ? initial : i ? 85 : 35));
    if (mode==='start') {
      play(delegate(live()));
      play(finish);
    }
  });
  for (let i=0; i<2; i++) {
    const {next,context:c}=F.project11(world,state);
    const price=prices ? c[prices[i]] ?? prices[i] : variant ? i ? c.max : c.min : c.initial;
    const promotion=(promotions || (variant ? ['none','giveaway'] : ['giveaway','family']))[i];
    F.apply(world,state,{...kickoff(next,'simulate'),price,promotion},11);
  }
  F.validate(world,state);
  return f;
}
module.exports={ready,sports};
