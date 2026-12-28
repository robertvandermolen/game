'use strict';
// Nonplayable checkpoints, with the original Week 12 report confirmed.
const {ready:ticketed,sports} = require('./third.cjs');
const {pick,League,at} = require('./meetings.cjs');
const Third = require('../../backend/apps_script/BoardThird.gs');
function ready(sport,options={}) {
  const f = ticketed(sport,options);
  const bank = Third.build(f.state,League.project(f.state,f.org));
  const choices = pick(bank);
  f.state = League.apply(f.state,f.org,{type:'boardReport',meetingId:'meeting3',recordedAt:at,
    selection:{version:2,choices},confirm:true});
  return f;
}
const plan = (next,levels=[2,2,2]) => ({stage:'pregame',step:'plan',gameId:next.gameId,levels});
module.exports={ready,sports,plan};
