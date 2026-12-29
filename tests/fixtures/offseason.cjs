'use strict';
// Nonplayable league fixtures with the real season and all four posted rounds.
const {checkpoint,sports} = require('../calibrate-playoffs.cjs');
const Playoffs = require('../../backend/apps_script/Playoffs.gs');
const Bracket = require('../../site/assets/bracket.js');

function ready(sport,options={}) {
  const {world,state:prior,org}=checkpoint(sport,options);
  let state=Playoffs.apply(world,prior,{stage:-1,step:'finish'});
  for (let stage=0;stage<4;stage++) {
    const {field,picks:locked}=state.playoffs,picks=locked.slice();
    for (let i=0;i<11;i++) if (!picks[i]) picks[i]=Bracket.pair(field,picks,i)[(i+stage)%2];
    state=Playoffs.apply(world,state,{step:'simulate',stage,picks});
  }
  return {world,state,org};
}

function combinations(market) {
  const [a,b,c]=market.slots.map(s=>s.players);
  return a.flatMap(x=>b.flatMap(y=>c.map(z=>{
    const committed=x.salary+y.salary+z.salary;
    return {picks:[x.id,y.id,z.id],committed,affordable:committed<=market.budget};
  })));
}

module.exports={ready,sports,combinations};
