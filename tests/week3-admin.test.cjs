'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..');
const adminSource = fs.readFileSync(path.join(root, 'site/assets/admin.js'), 'utf8').replace(/^import .+;\n/gm, '');
const bootstrap = adminSource.lastIndexOf('\nif (!isAdminLocation(location.href))');
function fixture(featuresForProgress) {
  const renderCalls = [], calls = [];
  const fakeSeason = { completedGames: 5, news: [{ headline: 'PRIVATE-SEASON-NEWS' }], decision: { confirmed: true, starterId: 'p1', reserveId: 'p2', statisticId: 'points', adjustment: 'more', updatedAt: '2026-12-23T18:00:00Z', snapshot: { starter: { name: 'Starter Fixture' }, reserve: { name: 'Reserve Fixture' }, statistic: { label: 'Points' }, comparison: { starter: { n: 5, average: 10, range: 2, sampleSD: 1 }, reserve: { n: 5, average: 10, range: 10, sampleSD: 4 } } }, usageAdjustment: { description: 'Reserve share increased' } } };
  const record = { stage: 'team-home', sport: 'mens-basketball', organization: { homeCity: 'Fixture', nickname: 'Foxes', logoId: 'foxes' }, features: { recruiting: true, startingLineup: true, statisticalRates: true, currentSeason: true, performanceAnalysis: true, playingTime: true, gameLog: true }, weeks: { week1: true, week2: true, week3: true },
    league: { sportKey: 'mens-basketball', sportLabel: "Men's Basketball", complete: true, roster: [], candidates: [], shortlistIds: [], openings: [], totalSpots: 12, budget: 1, payroll: 1, lastSeasonRecord: { wins: 10, losses: 10 }, config: { currency: 'USD' }, lineup: { confirmed: true }, season: fakeSeason } };
  const render = name => (...args) => { renderCalls.push({ name, args }); return '<section>' + name + ' PRIVATE-SEASON-NEWS</section>'; };
  const context = vm.createContext({ featuresForProgress, document: { getElementById: () => ({}) }, SPORT_IDS: ['mens-basketball'], sportLabel: value => value,
    createAssetLoader: () => () => {}, ADMIN_URL: 'https://robertvandermolen.github.io/game/admin/', esc: value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;'),
    localDate: value => value || 'Not recorded', money: value => String(value), renderSeasonHome: render('seasonHome'), renderSeasonResults: render('seasonResults'), renderSeasonAnalysis: render('seasonAnalysis'), renderPlayerSeason: render('playerSeason'),
    fixtureRecord: record, fakeSeason, renderCalls, calls });
  vm.runInContext(adminSource.slice(0, bootstrap) + '\nsession={authenticated:true,hasPending:false,call:(...args)=>calls.push(args)};detail={record:fixtureRecord,account:{gameId:"league-001",teamName:"Fixture Foxes",sport:"mens-basketball",status:"active"},progress:{season:fakeSeason}};globalThis.show=(tab,record=fixtureRecord)=>{detailTab=tab;return studentPreview(record);};globalThis.inspect=tab=>{detailTab=tab;return accountDetail();};globalThis.weekControls=()=>controlsPage();', context);
  return { context, record, renderCalls, calls };
}

test('instructor weekly controls include locked-by-default Week 3 with future weeks unavailable', async () => {
  const { featuresForProgress } = await import(pathToFileURL(path.join(root, 'site/assets/management.js')).href);
  const f = fixture(featuresForProgress), html = f.context.weekControls();
  assert.match(html, /Week 3 · Boom or Bust\?/);
  assert.match(html, /data-global-week="week3"/);
  assert.match(html, /Weeks 4–16 remain locked/);
  assert.doesNotMatch(html, /data-global-week="week4"/);
  assert.deepEqual(f.calls, []);
});

test('read-only student preview never renders private season content when prerequisites or its unlock are missing', async () => {
  const { featuresForProgress } = await import(pathToFileURL(path.join(root, 'site/assets/management.js')).href);
  const f = fixture(featuresForProgress), before = structuredClone(f.record);
  for (const mode of ['recruiting', 'lineup', 'week3Locked']) {
    const record = structuredClone(f.record);
    if (mode === 'recruiting') record.league.complete = false;
    if (mode === 'lineup') record.league.lineup.confirmed = false;
    if (mode === 'week3Locked') for (const key of ['currentSeason', 'performanceAnalysis', 'playingTime', 'gameLog']) record.features[key] = false;
    for (const tab of ['overview', 'season', 'performance', 'playing-time']) {
      const html = f.context.show(tab, record);
      assert.doesNotMatch(html, /PRIVATE-SEASON-NEWS|data-week-assignment="week3"/);
      assert.doesNotMatch(html, /data-detail-tab="(?:season|performance|playing-time)"/);
    }
  }
  assert.deepEqual(f.renderCalls, []); assert.deepEqual(f.calls, []); assert.deepEqual(f.record, before);
});

test('eligible preview renders saved season and analysis without saving or advancing; instructor can inspect snapshots while locked', async () => {
  const { featuresForProgress } = await import(pathToFileURL(path.join(root, 'site/assets/management.js')).href);
  const f = fixture(featuresForProgress), before = structuredClone(f.record);
  assert.match(f.context.show('overview'), /seasonHome/);
  assert.match(f.context.show('season'), /seasonResults/);
  assert.match(f.context.show('performance'), /seasonAnalysis/);
  assert.match(f.context.show('playing-time'), /seasonAnalysis/);
  for (const call of f.renderCalls.filter(item => item.name === 'seasonAnalysis')) assert.equal(call.args[2].readOnly, true);
  const locked = structuredClone(f.record); delete locked.league.season;
  f.context.fixtureRecord = locked;
  vm.runInContext('detail.record=fixtureRecord;', f.context);
  const inspection = f.context.inspect('performance');
  assert.match(inspection, /Starter Fixture|Reserve Fixture/); assert.match(inspection, /Confirmed decision/); assert.match(inspection, /Sample standard deviation/);
  assert.match(inspection, /Saved season · Read only/);
  assert.deepEqual(f.calls, []); assert.deepEqual(f.record, before);
});


test('relocking Week 2 preserves Week 3 preview when the recorded earlier completion remains true', async () => {
  const { featuresForProgress } = await import(pathToFileURL(path.join(root, 'site/assets/management.js')).href);
  const f = fixture(featuresForProgress), record = structuredClone(f.record);
  record.league.lineup = null;
  for (const key of ['statisticalRates', 'startingLineup', 'playerComparisons']) record.features[key] = false;
  record.weeks.week2 = false;
  record.progression = { completedWeeks: { week1: true, week2: true, week3: true }, currentWeek: null, availableWeeks: { week3: true }, unlockedWeeks: record.weeks, behind: false };
  const before = structuredClone(record);
  assert.match(f.context.show('overview', record), /seasonHome/);
  assert.match(f.context.show('performance', record), /seasonAnalysis/);
  assert.deepEqual(record, before); assert.deepEqual(f.calls, []);
});
