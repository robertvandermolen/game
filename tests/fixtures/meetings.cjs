// Nonplayable fixtures. No browser, account or transport.
const {fixture, at, sports} = require('./board.cjs');
const {coachFixture} = require('./coach.cjs');
const League = require('../../backend/apps_script/League.gs');
const Board = require('../../backend/apps_script/Board.gs');
const Data = require('../../site/assets/meeting-data.js');
const meetingId = week => week === 4 ? 'meeting1' : 'meeting2';
function ready(sport, week, options = {}) {
  const f = (week === 4 ? fixture : coachFixture)(sport, {generatorVersion: 3, ...options});
  if (week === 8) {
    const coach = change => { f.state = League.apply(f.state, f.org, {type:'coach', change}); };
    coach({stage:'pregame',step:'start',starterIds:f.state.gameDay.starterIds});
    for (let index = 0; index < 8; index++) {
      const options = League.projectCoach(f.state, f.league).game.pending.options;
      coach({stage:'call', step:'choose', index, optionId:options[index % options.length].id});
    }
    coach({ stage: 'call', step: 'simulate', index: 8, frequency: 0, returnClose: false });
    coach({stage:'finish',step:'finish'});
    coach({stage:'review',step:'review',defend:0,reconsider:2});
  }
  return f;
}
function save(f, week, choices, confirm = false, counts) {
  const selection = choices == null ? {version:2,start:true} : {version:2,choices};
  f.state = League.apply(f.state, f.org, {type:'boardReport', meetingId:meetingId(week), recordedAt:at,
    selection, confirm}, counts);
  return f.state.boardReports[week === 4 ? 'briefing1' : 'meeting2'];
}
function pick(bank, n = 0) {
  const choices = {};
  for (const group of bank.groups) {
    const options = Data.choices(bank, group, choices);
    choices[group.key] = options[n % options.length].id;
  }
  const fans = Data.resolve(bank, choices).fans;
  choices.fan = (fans.find(f => f.id === bank.featured) || fans[n % fans.length]).id;
  return choices;
}
function sample(sport, week, options = {}) {
  const f = ready(sport, week, options);
  const {bank} = save(f, week);
  const choices = pick(bank, options.variation || 0);
  const saved = save(f, week, choices, true);
  return Data.compose(saved.bank, saved.confirmed.choices, true);
}
module.exports = {sample, ready, save, pick, sports, Board, Data, League, at};
