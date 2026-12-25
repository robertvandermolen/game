// Nonplayable cohorts. Every fictional student follows the same signing,
// lineup and coaching strategy and picks the first offered evidence. Report
// variety must come from the records and ordered stories, never team names.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ready, save, pick, sports, Data, Board } = require('./fixtures/meetings.cjs');

function outcomes() {
  return { topics:{}, angles:{}, exhibits:{}, signatures:new Set(), layouts:new Set(),
    topicsAndAngles:new Set(), graphs:0, sizes:[] };
}
function count(totals, key) { totals[key] = (totals[key] || 0) + 1; }
function order(bank) {
  return [bank.featured, ...bank.groups.map(g => g.options.map(o => o.id))];
}
function collect(f, rows, week, totals) {
  const meeting = week === 4 ? 'meeting1' : 'meeting2';
  const counts = Board.usage(rows, f.league.sportKey, meeting);
  const cohort = rows.filter(row => row.state.league.sportKey === f.league.sportKey);
  assert.deepEqual(counts, Board.usage(cohort, f.league.sportKey, meeting));
  assert.ok(Object.values(counts).every(n => Number.isInteger(n) && n >= 0 && n <= cohort.length));
  const before = JSON.stringify(f.state);
  const flags = week === 4 ? {boardReports:true} : {boardFollowUp:true};
  const inspect = () => Board.project(f.state,f.league,null,flags)[meeting].brief;
  assert.equal(inspect().bank,null);
  assert.equal(JSON.stringify(f.state),before);
  const {bank} = save(f,week,null,false,counts);
  // Approve no arbitrary quotas. The first eligible angle has the smallest
  // count, and students remain free to select any other valid case.
  for (const g of bank.groups) {
    const prior = item => counts[g.key + ':' + item.angle] || 0;
    assert.equal(prior(g.options[0]),Math.min(...g.options.map(prior)));
  }
  const choices = pick(bank);
  const selected = Data.resolve(bank,choices,true).selected;
  const report = Data.compose(bank,choices,true);
  const confirmed = save(f,week,choices,true,counts);
  const reopened = inspect();
  assert.deepEqual(order(reopened.bank),order(bank));
  assert.deepEqual(order(confirmed.bank),order(bank));
  assert.deepEqual(Data.compose(reopened.bank,reopened.confirmed.choices,true),report);
  assert.ok(report.fan && report.plan && report.panels.length === 4);
  for (const p of report.panels) for (const cue of p.prep) {
    assert.ok(cue.tables.length > 0 && cue.tables.every(t => t?.rows.length > 0));
  }
  const encoded = JSON.stringify(bank);
  assert.ok(!encoded.includes(f.state.seed));
  assert.ok(!encoded.includes('fictional-w8-class-'));
  assert.doesNotMatch(encoded, /"(?:votes|cursor|seed|session|accessCode|leagueId|tape|requestId)":/);
  if (week === 4) assert.doesNotMatch(encoded,/\b(?:standings|poll|rankings?|Elo|Week [5-8])\b/i);
  totals.sizes.push(encoded.length);
  count(totals.topics,bank.featured);
  const angles = [];
  for (const [key, item] of Object.entries(selected)) {
    if (key === 'plan') continue;
    count(totals.angles[key] ||= {},item.angle);
    angles.push(item.angle);
  }
  totals.signatures.add(angles.join('|'));
  totals.topicsAndAngles.add(bank.featured + '|' + selected[bank.featured].angle);
  const graphTypes = report.panels.map(p => p.chart?.type || 'table');
  totals.layouts.add(graphTypes.join('|'));
  for (const type of graphTypes) {
    count(totals.exhibits,type);
    if (type !== 'table') totals.graphs++;
  }
}

for (const same of [true,false]) {
  const name = same ? '15 softball teams' : '15 teams across nine sport variants';
  test(name + ' · both meetings spread eligible stories once and retain the saved order', t => {
    const rows = [], outcomesByWeek = {4:outcomes(),8:outcomes()};
    for (let i=0; i<15; i++) {
      const sport = same ? 'softball' : sports[i % sports.length];
      const f = ready(sport,8,{seed:'fictional-w8-class-' + sport + '-' + i});
      const legacy = JSON.stringify(f.state.boardReports.meeting1);
      for (const week of [4,8]) collect(f,rows,week,outcomesByWeek[week]);
      assert.equal(JSON.stringify(f.state.boardReports.meeting1),legacy);
      rows.push({state:{league:f.state}});
    }
    for (const [week,x] of Object.entries(outcomesByWeek)) {
      const counts = Object.fromEntries(Object.entries(x.angles).map(([key,angles]) => [key,Object.keys(angles).length]));
      t.diagnostic(JSON.stringify({week,featured:x.topics,distinctAngles:counts,storyCombinations:x.signatures.size,
        featuredAngles:x.topicsAndAngles.size,exhibits:x.exhibits,exhibitCombinations:x.layouts.size,graphs:x.graphs,
        maxBankUnits:Math.max(...x.sizes)}));
      if (same) assert.deepEqual(Object.values(x.topics).sort(),[5,5,5]);
      assert.equal(Object.keys(x.topics).length,3);
      assert.ok(x.signatures.size >= 10);
      assert.ok(x.topicsAndAngles.size >= 6);
      assert.ok(x.layouts.size >= 3);
      assert.ok(x.exhibits.column && x.exhibits.bar && x.exhibits.table);
      assert.ok(x.graphs >= 30);
    }
  });
}
