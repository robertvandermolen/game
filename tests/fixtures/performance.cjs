'use strict';
// Build only pure, anonymous fixtures. Cycle the extra signing through every
// position, including a second kicker and punter, and vary the chosen starters.
const League = require('../../backend/apps_script/League.gs');
const Week2 = require('../../backend/apps_script/Week2.gs');
const Season = require('../../backend/apps_script/Season.gs');
const { sports, at } = require('./board.cjs');
function opening(sport, index, old = false) {
  const org = {sport,homeCity:'Green Lake', nickname:'Comets',logoId:'comets',primaryColor:'#0D2C6C',secondaryColor:'#61AEE1'};
  let state = League.create({ sport,organization:org,seed:'week3-evidence-sample-' + sport + '-' + index,leagueId:'fictional-sample' });
  if (old) delete state.seasonProfileVersion;
  const apply = action => { state = League.apply(state,org,{recordedAt:at,...action}); };
  let team = League.project(state,org);
  const roles = team.config.positions.map(p=>p.position);
  for (const pos of [...team.openings.map(o=>o.position), roles[index%roles.length]]) {
    const choices = team.candidates.filter(p=>p.position===pos && p.recruitable).sort((a,b)=>a.salary-b.salary);
    apply({type:'sign',playerId:choices[0].id});
    team=League.project(state,org);
  }
  const decisions=[];
  for (const slot of Week2.lineupConfig(sport).slots) {
    const eligible=team.roster.filter(p=>slot.positions.includes(p.position) && !decisions.some(d=>d.starterId===p.id));
    if (eligible.length < 2) continue;
    const starter=eligible[index%eligible.length], other=eligible.find(p=>p!==starter);
    const rate=Week2.catalog(sport).find(r=>[starter,other].every(p=>Week2.calculate(p,r).value!==null));
    if (rate) decisions.push({slotId:slot.id,starterId:starter.id,alternativeId:other.id,rateId:rate.id});
    if (decisions.length===3) break;
  }
  apply({type:'lineup',decisions,confirm:true});
  apply({type:'seasonAdvance'});
  const league = League.project(state,org);
  return {state, league, org, season:Season.project(state.season,league,true)};
}
module.exports = {opening,sports,at};
