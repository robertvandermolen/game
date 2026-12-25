'use strict';
// Fictional, nonplayable facts for report, PDF and transport checks.
const League = require('../../backend/apps_script/League.gs');
const Week2 = require('../../backend/apps_script/Week2.gs');
const Season = require('../../backend/apps_script/Season.gs');
const Board = require('../../backend/apps_script/Board.gs');
const { createFixtureLeague } = require('./league.cjs');
const sports = ['mens-basketball', 'womens-basketball', 'mens-soccer', 'womens-soccer',
  'mens-volleyball', 'womens-volleyball', 'football', 'baseball', 'softball'];
const at = '2026-12-23T19:00:00.000Z';

function fixture(sport, { seed = 'fictional-board-meeting-' + sport, fullHistory = false,
  generatorVersion = 2, branding = {} } = {}) {
  const org = { sport, homeCity: 'Terre Haute', nickname: 'Mustangs', logoId: 'mustangs',
    primaryColor: '#0D2C6C', secondaryColor: '#61AEE1', ...branding };
  let state = createFixtureLeague(League, { sport, organization: org, seed, leagueId: 'fictional-board-league' }, generatorVersion);
  if (generatorVersion === 1) {
    delete state.recruitingEvents;
    delete state.recruitingHistoryComplete;
  }
  const apply = action => { state = League.apply(state, org, { recordedAt: at, ...action }); };
  let league = League.project(state, org);
  if (fullHistory) for (const player of league.candidates) {
    for (const question of player.report.interviews) apply({ type: 'interview', playerId: player.id, questionId: question.id });
    for (const selected of [true, false]) apply({ type: 'shortlist', playerId: player.id, selected });
  }
  while (!league.complete) {
    const player = league.candidates.find(candidate => candidate.recruitable);
    apply({ type: 'sign', playerId: player.id, recordedAt: generatorVersion === 1 ? undefined : at });
    league = League.project(state, org);
  }
  const choices = [];
  for (const slot of Week2.lineupConfig(sport).slots) {
    const players = league.roster.filter(player => slot.positions.includes(player.position));
    const starter = players.find(player => !choices.some(choice => choice.starterId === player.id));
    const alternative = players.find(player => player.id !== starter?.id);
    if (!starter || !alternative) continue;
    const rate = Week2.catalog(sport).find(rate =>
      Week2.calculate(starter, rate).value !== null && Week2.calculate(alternative, rate).value !== null);
    if (!rate) continue;
    choices.push({ slotId: slot.id, starterId: starter.id, alternativeId: alternative.id, rateId: rate.id });
    if (choices.length === 3) break;
  }
  apply({ type: 'lineup', decisions: choices, confirm: true });
  apply({ type: 'seasonAdvance' });
  const pair = Season.project(state.season, League.project(state, org), true).pairs[0];
  apply({ type: 'playingTime', decision: { starterId: pair.starterId, reserveId: pair.reserveId,
    statisticId: pair.statisticIds[0], adjustment: 'more' }, confirm: true });
  league = League.project(state, org);
  return { state, org, league, evidence: Board.project(state, league).meeting1.evidence };
}

function selection(evidence, recruiting = 'scouting', playingTime = 'distribution') {
  const recruit = evidence.recruits.find(player => recruiting !== 'comparison' || player.alternatives.length);
  const lineup = evidence.lineups[0];
  return { recruitId: recruit.id, recruiting, alternativeId: recruiting === 'comparison' ? recruit.alternatives[0].id : null,
    slotId: lineup.slotId, rateId: lineup.originalRateId, statisticId: evidence.decision.originalStatisticId,
    playingTime, target: playingTime === 'target' ? 2 : null };
}

module.exports = { fixture, sports, selection, at };
