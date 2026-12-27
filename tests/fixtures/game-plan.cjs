'use strict';
// Fictional, nonplayable season checkpoints. These helpers never issue a
// request, create an account or serve a game.
const {randomUUID} = require('node:crypto');
const {posted,schedule,sports} = require('./film.cjs');
const {save,pick,League,at} = require('./meetings.cjs');
const Fixtures = require('../../backend/apps_script/Fixtures.gs');

function kickoff({gameId,starterIds},step,percent) {
  const change = {stage:'pregame',step,gameId,starterIds};
  if (percent !== undefined) change.percent = percent;
  return change;
}
function resume({gameId},percent) {
  return {stage:'break',step:'resume',gameId,percent};
}
function delegate({game},options={}) {
  return {stage:'call',step:'delegate',scope:'game',plan:0,frequency:0,
    returnClose:false,watch:false,index:game.calls.length,eventIndex:game.events.length,...options};
}
const finish = {stage:'finish',step:'finish'};
function prepared(sport,options={},rules=Fixtures) {
  const f = schedule(posted(sport,options));
  Object.assign(f.org,{organizationId:randomUUID(),createdAt:at,creationStatus:'created'});
  save(f,8,pick(save(f,8).bank),true);
  const minutes = [25,15,5,15];
  if (rules === Fixtures) {
    f.state = League.apply(f.state,f.org,{type:'practice',change:{type:'plan',minutes}});
  } else {
    // Dependency-free tests inject a fixed practice adapter for the same
    // lineup. Public test runs do not need the restricted practice model.
    const modes = {basketball:['handle','shot','defend'],soccer:['finish','pass','mark'],
      volleyball:['serve','set','block'],football:['run','throw','cover']};
    const keys = modes[sport.replace(/^(mens|womens)-/,'')] || ['bat','pitch','field'];
    f.state.practice = {plan:minutes,archive:keys.map(mode=>({proposal:{mode,players:f.world.roster}}))};
  }
  for (let i=0;i<2;i++) {
    const {next} = rules.project(f.world,f.state);
    rules.apply(f.world,f.state,kickoff(next,'simulate'));
  }
  rules.validate(f.world,f.state);
  return f;
}
module.exports = {prepared,sports,kickoff,resume,delegate,finish,Fixtures};
