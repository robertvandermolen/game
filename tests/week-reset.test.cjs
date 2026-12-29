'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const League = require('../backend/apps_script/League.gs');
const { createFixtureLeague } = require('./fixtures/league.cjs');
const Week2 = require('../backend/apps_script/Week2.gs');
const Reset = require('../backend/apps_script/WeekReset.gs');
const Storage = require('../backend/apps_script/Core.gs');
const sports = ['mens-basketball','womens-basketball','mens-soccer','womens-soccer','mens-volleyball','womens-volleyball','football','baseball','softball'];
const clone = value => JSON.parse(JSON.stringify(value));
const at = '2026-12-23T20:00:00.000Z';
function decisions(league) {
  const choices = [], used = new Set();
  for (const slot of Week2.lineupConfig(league.sportKey).slots) {
    const eligible = league.roster.filter(p => slot.positions.includes(p.position));
    const starter = eligible.find(p => !used.has(p.id)), alternative = starter && eligible.find(p => p.id !== starter.id);
    const rate = starter && alternative && Week2.catalog(league.sportKey).find(r => r.positions.includes(starter.position) && Week2.calculate(starter,r).value !== null && Week2.calculate(alternative,r).value !== null);
    if (rate) { choices.push({slotId:slot.id,starterId:starter.id,alternativeId:alternative.id,rateId:rate.id}); used.add(starter.id); }
    if (choices.length === 3) return choices;
  }
  throw new Error('Fixture needs three decisions');
}
function fixture(sport='mens-basketball', version=2) {
  const org = {sport,homeCity:'Fictional',nickname:'Foxes',logoId:'foxes',primaryColor:'#0D2C6C',secondaryColor:'#61AEE1'};
  let league = createFixtureLeague(League, {sport,organization:org,seed:'week-reset-fixture-'+sport,leagueId:'week-reset-fixture'}, version);
  league.unknownPrivateFixture = {retained:true,version:9};
  const initial = League.project(league,org), candidate = initial.candidates.at(-1);
  league = League.apply(league,org,{type:'interview',playerId:candidate.id,questionId:candidate.report.interviews[0].id,recordedAt:at});
  league = League.apply(league,org,{type:'shortlist',playerId:candidate.id,selected:true,recordedAt:at});
  while (!League.project(league,org).complete) {
    const candidate = League.project(league,org).candidates.find(p => p.recruitable);
    league = League.apply(league,org,{type:'sign',playerId:candidate.id,recordedAt:at});
  }
  league = League.apply(league,org,{type:'lineup',decisions:decisions(League.project(league,org)),confirm:true,recordedAt:at});
  league = League.apply(league,org,{type:'seasonAdvance',recordedAt:at});
  const season = League.seasonRules().project(league.season,League.project(league,org)), pair = season.pairs[0];
  league = League.apply(league,org,{type:'playingTime',decision:{starterId:pair.starterId,reserveId:pair.reserveId,statisticId:pair.statisticIds[0],adjustment:'more'},confirm:true,recordedAt:at});
  return {org,league,initial};
}

test('each implemented week exposes reset metadata; unimplemented and unregistered future resets fail closed', () => {
  const rules = Storage.weekRules(), catalog = Reset.catalog(rules);
  assert.equal(catalog.length,16);
  assert.deepEqual(catalog.filter(w => w.resettable).map(w => w.key),['week1','week2','week3','week4','week5','week6','week7','week8','week9','week10','week11','week12','week13','week14','week15']);
  assert.ok(catalog.slice(15).every(w => !w.resettable && !w.implemented));
  const future = clone(rules); future[15].implemented = true;
  const futureCatalog = Reset.catalog(future);
  assert.ok(futureCatalog.slice(0,16).every(w => !w.resettable));
  assert.match(futureCatalog[0].unavailableReason,/Week 16/);
  const f = fixture(), before = clone(f.league);
  for (const week of ['week1','week2','week3','week4','week5','week6','week7','week8','week9','week10','week11','week12','week13','week14','week15','week16']) assert.throws(() => Reset.resetFrom(f.league,f.org,week,future),e => e.code === 'VALIDATION');
  for (const week of ['week0','week16','week17','Week 2',null]) assert.throws(() => Reset.resetFrom(f.league,f.org,week),e => e.code === 'VALIDATION');
  assert.deepEqual(f.league,before); assert.deepEqual(rules,Storage.weekRules());
});

for (const sport of sports) test(`${sport}: reset selected week and later progress while retaining earlier records and league identity`, () => {
  const f = fixture(sport), before = clone(f.league);
  const plan = Reset.plan(f.league,f.org,'week2');
  assert.deepEqual(plan.affectedWeeks,['week2','week3','week4','week5','week6','week7','week8','week9','week10','week11','week12','week13','week14','week15']); assert.deepEqual(plan.laterProgressWeeks,['week3']); assert.ok(plan.changed);
  assert.deepEqual(f.league,before,'planning and projection must be read-only');
  const week3 = Reset.resetFrom(f.league,f.org,'week3');
  const expected3 = clone(before); delete expected3.season;
  assert.deepEqual(week3.league,expected3); assert.deepEqual(League.completion(week3.league),{week1:true,week2:true,week3:false,week4:false,week5:false,week6:false,week7:false,week8:false,week9:false,week10:false,week11:false,week12:false,week13:false,week14:false,week15:false});
  assert.equal(week3.plan.preservesOpeningGames,false); assert.deepEqual(week3.plan.laterProgressWeeks,[]);
  const replayed = League.apply(week3.league,f.org,{type:'seasonAdvance',recordedAt:at});
  const projected = League.seasonRules().project(replayed.season,League.project(replayed,f.org));
  const original = League.seasonRules().project(before.season,League.project(before,f.org));
  assert.deepEqual(projected.games,original.games,'the retained private seed gives the same historical opening results after explicit reset');
  assert.deepEqual(projected.news,original.news); assert.equal(projected.decision,null);
  const week2 = Reset.resetFrom(f.league,f.org,'week2');
  const expected2 = clone(before); delete expected2.week2; delete expected2.season;
  assert.deepEqual(week2.league,expected2); assert.deepEqual(League.completion(week2.league),{week1:true,week2:false,week3:false,week4:false,week5:false,week6:false,week7:false,week8:false,week9:false,week10:false,week11:false,week12:false,week13:false,week14:false,week15:false});
  assert.equal(League.project(week2.league,f.org).complete,true);
  assert.throws(() => League.apply(week2.league,f.org,{type:'seasonAdvance',recordedAt:at}),e => e.code === 'VALIDATION');
  const week1 = Reset.resetFrom(f.league,f.org,'week1');
  assert.deepEqual(week1.league.signedIds,[]); assert.deepEqual(week1.league.shortlistIds,[]); assert.deepEqual(week1.league.recruitingEvents,[]);
  assert.equal(week1.league.recruitingHistoryComplete,false,'cleared earlier interview activity must not be fabricated as complete history');
  assert.ok(!Object.hasOwn(week1.league,'week2') && !Object.hasOwn(week1.league,'season'));
  assert.deepEqual(League.completion(week1.league),{week1:false,week2:false,week3:false,week4:false,week5:false,week6:false,week7:false,week8:false,week9:false,week10:false,week11:false,week12:false,week13:false,week14:false,week15:false});
  const restarted = League.project(week1.league,f.org);
  assert.deepEqual(restarted.roster,f.initial.roster); assert.equal(restarted.budget,f.initial.startingBudget);
  assert.deepEqual(restarted.recruitingHistory.map(x => x.player),f.initial.recruitingHistory.map(x => x.player));
  for (const result of [week1,week2,week3]) for (const key of ['seed','leagueId','generatorVersion','schemaVersion','sportKey','portraitAssignments','unknownPrivateFixture']) assert.deepEqual(result.league[key],before[key],key);
  assert.deepEqual(f.league,before,'reset returns a new league without mutating the supplied league');
  assert.deepEqual(Reset.resetFrom(week1.league,f.org,'week1').league,week1.league,'repeating a pure reset is idempotent');
});

test('legacy generation and unavailable recruiting history survive targeted reset without regeneration', () => {
  const f = fixture('mens-basketball',1), before = clone(f.league);
  delete f.league.recruitingHistoryComplete; delete f.league.recruitingEvents;
  const reset = Reset.resetFrom(f.league,f.org,'week2');
  assert.equal(reset.league.generatorVersion,1); assert.equal(reset.league.recruitingHistoryComplete,undefined); assert.equal(reset.league.recruitingEvents,undefined);
  assert.deepEqual(reset.league.portraitAssignments,before.portraitAssignments);
  const fresh = League.create({sport:f.org.sport,organization:f.org,seed:'week-reset-empty-fixture',leagueId:'week-reset-empty'}), saved = clone(fresh);
  const empty = Reset.resetFrom(fresh,f.org,'week3');
  assert.equal(empty.plan.changed,false); assert.deepEqual(empty.league,saved); assert.deepEqual(fresh,saved);
  assert.equal(Reset.resetFrom(fresh,f.org,'week1').plan.changed,false);
});

for (const sport of sports) test(`${sport}: Week 4 resets preserve the opening five games and earlier resets clear all report work`, () => {
  const { selection } = require('./fixtures/board.cjs');
  const { league, org } = fixture(sport);
  const evidence = League.boardRules().project(league, League.project(league, org)).meeting1.evidence;
  const input = { type: 'boardReport', meetingId: 'meeting1', recordedAt: at };
  const confirmed = League.apply(league, org, { ...input, selection: selection(evidence), confirm: true });
  const revision = League.apply(confirmed, org, { ...input, selection: selection(evidence, 'scouting', 'target'), confirm: false });
  assert.equal(League.completion(revision).week4, true);
  assert.ok(revision.boardReports.meeting1.draft);
  const before = clone(revision);
  const week4 = Reset.resetFrom(revision, org, 'week4');
  assert.equal(week4.plan.changed, true);
  assert.equal(week4.plan.preservesOpeningGames, true);
  assert.deepEqual(week4.plan.affectedWeeks, ['week4','week5','week6','week7','week8','week9','week10','week11','week12','week13','week14','week15']);
  assert.deepEqual(week4.league, league);
  assert.equal(League.completion(week4.league).week4, false);
  assert.equal(Reset.plan(week4.league, org, 'week4').changed, false);
  for (const week of ['week1', 'week2', 'week3']) {
    const result = Reset.resetFrom(revision, org, week);
    assert.ok(result.plan.laterProgressWeeks.includes('week4'));
    assert.equal(result.league.boardReports, undefined);
    assert.deepEqual(result.league, Reset.resetFrom(league, org, week).league);
  }
  assert.deepEqual(revision, before);
});
