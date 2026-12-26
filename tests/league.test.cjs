const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const League = require('../backend/apps_script/League.gs');
const { createFixtureLeague } = require('./fixtures/league.cjs');

const variants = ['mens-basketball', 'womens-basketball', 'mens-soccer', 'womens-soccer', 'mens-volleyball', 'womens-volleyball', 'football', 'baseball', 'softball'];
const clone = value => JSON.parse(JSON.stringify(value));
function organization(sport) {
  return {
    organizationId: '12345678-1234-4123-8123-123456789012', sport: sport.replace(/^(mens|womens)-/, ''),
    homeCity: 'Terre Haute', nickname: 'Mustangs', primaryColor: '#0D2C6C', secondaryColor: '#61AEE1',
    logoId: 'mustangs', creationStatus: 'created', createdAt: '2026-12-19T18:00:00.000Z'
  };
}
function fixture(sport = 'basketball', seed = 'private-fixture-seed-0001', version = 4) {
  const org = organization(sport);
  const state = createFixtureLeague(League, { sport, organization: org, seed, leagueId: 'private-league-id-0001' }, version);
  return { org, state, project: state => League.project(state, org) };
}
function completion(league) {
  const result = [];
  const choices = league.candidates.slice().sort((a, b) => a.salary - b.salary);
  for (const opening of league.openings) {
    result.push(...choices.filter(p => p.position === opening.position).slice(0, opening.count));
  }
  if (league.discretionary?.available) result.push(choices.find(p => !result.includes(p)));
  assert.equal(result.length, league.totalSpots - league.roster.length);
  assert.ok(result.reduce((sum, p) => sum + p.salary, 0) <= league.budget);
  return result;
}
function assertReject(code, fn) {
  assert.throws(fn, error => error.code === code && error.leagueCode === code && typeof error.message === 'string');
}

test('legacy variants retain explicit roster roles, budgets, 15 candidates and feasible initial completion', () => {
  const defaults = {
    basketball: [12, 9, 420000], soccer: [22, 18, 500000], volleyball: [16, 13, 360000],
    football: [45, 40, 650000], baseball: [26, 22, 500000], softball: [20, 16, 400000]
  };
  for (const sport of variants) {
    const f = fixture(sport, undefined, 3), publicLeague = f.project(f.state);
    const expected = defaults[sport.replace(/^(mens|womens)-/, '')];
    assert.deepEqual([publicLeague.totalSpots, publicLeague.roster.length, publicLeague.startingBudget], expected, sport);
    assert.equal(publicLeague.sportKey, sport);
    assert.equal(publicLeague.candidates.length, 15);
    assert.equal(publicLeague.config.currency, 'USD');
    assert.equal(publicLeague.budget, publicLeague.startingBudget);
    assert.equal(publicLeague.payroll, publicLeague.roster.reduce((s, p) => s + p.salary, 0));
    assert.equal(publicLeague.openings.reduce((n, p) => n + p.count, 0), expected[0] - expected[1]);
    assert.equal(publicLeague.config.positions.reduce((n, p) => n + p.total, 0), expected[0]);
    assert.ok(new Set(publicLeague.candidates.map(p => p.position)).size >= 4);
    completion(publicLeague);
    for (const player of publicLeague.roster) {
      for (const col of publicLeague.config.rosterColumns) assert.ok(Object.hasOwn(player.stats, col.key), `${sport}: ${col.key}`);
      for (const col of publicLeague.config.statColumns) assert.ok(Object.hasOwn(player.stats, col.key), `${sport}: ${col.key}`);
      assert.equal(player.team.name, 'Terre Haute Mustangs');
      assert.ok(player.experience <= player.age - 20);
    }
  }
  assert.equal(League.sportKeyFor('basketball'), 'womens-basketball');
  assert.equal(League.sportKeyFor('soccer'), 'womens-soccer');
  assert.equal(League.sportKeyFor('volleyball'), 'womens-volleyball');
});

test('generated student-facing labels and report text omit the removed curriculum qualifier', () => {
  function checkValues(value) {
    if (typeof value === 'string') assert.doesNotMatch(value, /\btraditional\b/i);
    else if (value && typeof value === 'object') Object.values(value).forEach(checkValues);
  }
  for (const sport of variants) {
    const f = fixture(sport);
    checkValues(f.project(f.state));
  }
});

test('generation is deterministic in Apps Script V8 and independently seeded same-sport leagues differ', () => {
  const f = fixture('womens-soccer');
  assert.deepEqual(f.project(f.state), f.project(clone(f.state)));
  assert.deepEqual(f.state, fixture('womens-soccer').state);
  const other = fixture('womens-soccer', 'private-fixture-seed-0002');
  assert.notDeepEqual(f.project(f.state).roster, other.project(other.state).roster);
  assert.notDeepEqual(f.project(f.state).opponents, other.project(other.state).opponents);
  assert.notDeepEqual(f.project(f.state).history, other.project(other.state).history);
  const context = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../backend/apps_script/League.gs'), 'utf8'), context);
  assert.deepEqual(clone(context.LeagueCore.project(f.state, f.org)), f.project(f.state));
});

test('all five teams have balanced historical wins, losses and paired draws in each of three seasons', () => {
  const scheduled = { basketball: 30, soccer: 22, volleyball: 30, football: 12, baseball: 60, softball: 48 };
  for (const sport of variants) {
    const games = scheduled[sport.replace(/^(mens|womens)-/, '')];
    const samples = [];
    for (let seed = 0; seed < 6; seed++) {
      const f = fixture(sport, `balanced-history-sample-${seed}`);
      const league = f.project(f.state);
      const teams = [{ history: league.history, lastSeasonRecord: league.lastSeasonRecord }, ...league.opponents];
      assert.equal(teams.length, 5);
      assert.ok(teams.every(team => team.history.length === 3));
      for (let season = 0; season < 3; season++) {
        const records = teams.map(team => team.history[season]);
        const sums = { wins: 0, losses: 0, draws: 0 };
        for (const record of records) {
          assert.equal(record.seasonLabel, `${2025 - season} season`);
          assert.equal(record.wins + record.losses + (record.draws || 0), games);
          for (const key of ['wins', 'losses', 'draws']) {
            assert.ok(Number.isInteger(record[key] || 0) && (record[key] || 0) >= 0);
            sums[key] += record[key] || 0;
          }
          if (!sport.includes('soccer')) assert.equal(record.draws, undefined);
        }
        assert.equal(sums.wins, sums.losses, `${sport}: ${records[0].seasonLabel}`);
        assert.equal(sums.draws % 2, 0, 'Every draw has exactly two team participations');
        assert.equal(sums.wins + sums.losses + sums.draws, games * 5);
      }
      for (const team of teams) {
        const { seasonLabel, ...last } = team.history[0];
        assert.deepEqual(team.lastSeasonRecord, last);
      }
      assert.deepEqual(league.history, f.project(clone(f.state)).history);
      samples.push(teams.map(team => team.history));
    }
    assert.ok(new Set(samples.map(value => JSON.stringify(value))).size > 1, 'Historical league records should vary with independent seeds');
  }
});

test('compact state stores decisions and every permanent portrait ID, with no generated records or public seed', () => {
  for (const sport of variants) {
    const f = fixture(sport), league = f.project(f.state);
    assert.deepEqual(Object.keys(f.state).sort(), ['schemaVersion', 'generatorVersion', 'seasonProfileVersion', 'seed', 'leagueId', 'sportKey', 'signedIds', 'shortlistIds', 'portraitAssignments', 'recruitingEvents', 'recruitingHistoryComplete'].sort());
    assert.ok(JSON.stringify(f.state).length < 6000);
    const players = league.roster.concat(league.candidates, ...league.opponents.map(t => t.roster));
    assert.equal(new Set(players.map(p => p.name)).size, players.length, sport);
    assert.equal(Object.keys(f.state.portraitAssignments).length, players.length);
    assert.equal(new Set(players.map(p => p.id)).size, players.length);
    for (const player of players) assert.equal(player.portraitId, f.state.portraitAssignments[player.id]);
    const serialized = JSON.stringify(league);
    for (const secret of ['private-fixture-seed', 'portraitAssignments', 'generatorVersion', 'seasonProfileVersion', 'potential', 'futureAbility', 'ranking']) assert.equal(serialized.includes(secret), false);
    for (const opponent of league.opponents) {
      assert.equal(opponent.roster.length, league.totalSpots);
      assert.equal(opponent.history.length, 3);
      assert.equal(opponent.lastSeasonRecord.wins, opponent.history[0].wins);
      assert.equal(opponent.lastSeasonRecord.losses, opponent.history[0].losses);
      assert.equal(opponent.history[0].wins + opponent.history[0].losses + (opponent.history[0].draws || 0), league.history[0].wins + league.history[0].losses + (league.history[0].draws || 0));
    }
  }
});

test('all variants complete affordably and transfer the same player without reallocating portraits or changing reports', () => {
  for (const sport of variants) {
    const f = fixture(sport), original = clone(f.state), before = f.project(f.state);
    let state = f.state, spent = 0;
    for (const candidate of completion(before)) {
      state = League.apply(state, f.org, { type: 'shortlist', playerId: candidate.id, selected: true });
      assert.ok(state.shortlistIds.includes(candidate.id));
      state = League.apply(state, f.org, { type: 'sign', playerId: candidate.id });
      spent += candidate.salary;
      const current = f.project(state), player = current.roster.find(p => p.id === candidate.id);
      assert.equal(current.budget, before.startingBudget - spent);
      assert.equal(current.payroll, before.payroll + spent);
      assert.equal(current.candidates.some(p => p.id === candidate.id), false);
      assert.equal(current.shortlistIds.includes(candidate.id), false);
      for (const key of ['name', 'position', 'age', 'salary', 'portraitId', 'stats', 'report']) assert.deepEqual(player[key], candidate[key]);
      assert.equal(player.team.name, 'Terre Haute Mustangs');
      assert.notEqual(player.number, candidate.number);
      assert.equal(new Set(current.roster.map(p => p.number)).size, current.roster.length);
      assert.deepEqual(state.portraitAssignments, original.portraitAssignments);
      assertReject('ALREADY_SIGNED', () => League.apply(state, f.org, { type: 'sign', playerId: candidate.id }));
      completion(current);
    }
    assert.equal(f.project(state).complete, true);
    assert.equal(f.project(state).roster.length, before.totalSpots);
    assert.deepEqual(f.project(state).openings, []);
    assert.deepEqual(f.state, original, 'pure mutations must preserve the original for safe save retries');
    const extra = f.project(state).candidates[0];
    assertReject('ROSTER_FULL', () => League.apply(state, f.org, { type: 'sign', playerId: extra.id }));
  }
});

test('each permitted signing preserves at least one affordable completion for varied league seeds', () => {
  for (const sport of variants) {
    for (let sample = 0; sample < 5; sample++) {
      const f = fixture(sport, `independent-test-seed-${sample}`);
      let state = f.state;
      while (!f.project(state).complete) {
        const league = f.project(state);
        for (const candidate of league.candidates.filter(p => p.recruitable)) {
          const next = League.apply(state, f.org, { type: 'sign', playerId: candidate.id });
          completion(f.project(next));
        }
        const legal = league.candidates.filter(p => p.recruitable);
        assert.ok(legal.length > 0);
        const choice = legal.sort((a, b) => b.salary - a.salary)[0];
        state = League.apply(state, f.org, { type: 'sign', playerId: choice.id });
      }
    }
  }
});

test('missing-role and money restrictions give explanations and cannot mutate the input', () => {
  const f = fixture(undefined, undefined, 3), before = clone(f.state), league = f.project(f.state);
  const noRole = league.candidates.find(p => !league.openings.some(o => o.position === p.position));
  assert.equal(noRole.recruitable, false);
  assert.ok(noRole.signingBlockReason.includes('no remaining opening'));
  assertReject('NO_OPENING', () => League.apply(f.state, f.org, { type: 'sign', playerId: noRole.id }));
  let testedCompletion = false, testedBudget = false;
  for (let n = 0; n < 12; n++) {
    const g = fixture('basketball', `independent-money-test-${n}`, 3);
    const p = g.project(g.state);
    const blocked = p.candidates.find(c => c.signingBlockReason?.includes('too little money'));
    if (blocked) { testedCompletion = true; assertReject('NO_VALID_COMPLETION', () => League.apply(g.state, g.org, { type: 'sign', playerId: blocked.id })); }
    let next = g.state;
    for (const cheap of completion(p).slice(0, 2)) next = League.apply(next, g.org, { type: 'sign', playerId: cheap.id });
    const remaining = g.project(next);
    const expensive = remaining.candidates.find(c => c.salary > remaining.budget && c.signingBlockReason?.includes('costs more'));
    if (expensive) { testedBudget = true; assertReject('INSUFFICIENT_FUNDS', () => League.apply(next, g.org, { type: 'sign', playerId: expensive.id })); }
  }
  assert.ok(testedCompletion);
  assert.ok(testedBudget);
  assert.deepEqual(f.state, before);
});

test('shortlists are boolean assignments so repeated clicks do not toggle twice and survive JSON reload', () => {
  const f = fixture();
  let state = League.apply(f.state, f.org, { type: 'shortlist', playerId: 'c-1', selected: true });
  state = League.apply(state, f.org, { type: 'shortlist', playerId: 'c-1', selected: true });
  assert.deepEqual(state.shortlistIds, ['c-1']);
  assert.deepEqual(f.project(clone(state)), f.project(state));
  state = League.apply(state, f.org, { type: 'shortlist', playerId: 'c-1', selected: false });
  assert.deepEqual(state.shortlistIds, []);
  assert.equal(f.project(state).budget, f.project(f.state).budget);
});

test('approved portraits cover every returning player and recruit, stay unique and respect goalkeeper eligibility', () => {
  const catalog = JSON.parse(fs.readFileSync(path.join(__dirname, '../site/assets/portraits/catalog.mjs'), 'utf8').replace(/^export default /, '').replace(/;\s*$/, ''));
  for (const sport of variants) {
    const f = fixture(sport), league = f.project(f.state), pool = Object.keys(catalog[sport]);
    const visible = league.roster.concat(league.candidates), assigned = Object.values(f.state.portraitAssignments).filter(id => id !== null);
    assert.equal(assigned.length, visible.length, sport);
    assert.equal(new Set(assigned).size, assigned.length);
    assert.ok(assigned.every(id => pool.includes(id)));
    assert.ok(league.opponents.every(o => o.roster.every(p => p.portraitId === null)));
    for (const player of visible) {
      const entry = catalog[sport][player.portraitId];
      assert.ok(entry, sport + ' ' + player.id);
      assert.equal(entry.keeper, sport === 'womens-soccer' && player.position === 'GK');
    }
    const reloaded = f.project(clone(f.state));
    assert.deepEqual(reloaded.roster.concat(reloaded.candidates), visible);
  }
});

test('traditional totals and rates agree with their denominators for every generated sport', () => {
  const rounded = (value, places) => Math.round(value * 10 ** places) / 10 ** places;
  for (const sport of variants) {
    const f = fixture(sport), league = f.project(f.state);
    const regenerated = f.project(f.state);
    const repeatedPlayers = regenerated.roster.concat(regenerated.candidates, ...regenerated.opponents.map(o => o.roster));
    for (const player of league.roster.concat(league.candidates, ...league.opponents.map(o => o.roster))) {
      const s = player.stats;
      assert.equal(Number.isInteger(s.gp), true);
      assert.ok(s.gp <= player.report.availability.total);
      assert.equal(player.report.availability.played, s.gp);
      assert.equal(player.report.interviews.length, 3);
      assert.deepEqual(player.report, repeatedPlayers.find(p => p.id === player.id).report);
      if (sport.includes('basketball')) {
        assert.equal(s.points, 2 * s.fgm + s.threePm + s.ftm);
        assert.equal(s.rebounds, s.offensiveRebounds + s.defensiveRebounds);
        assert.equal(s.ppg, rounded(s.points / s.gp, 1));
        assert.equal(s.fgPct, rounded(100 * s.fgm / s.fga, 1));
        assert.ok(s.threePm <= s.threePa && s.threePm <= s.fgm && s.ftm <= s.fta && s.fgm <= s.fga);
      } else if (sport.includes('soccer')) {
        assert.ok(s.shots >= s.shotsOnTarget && s.shotsOnTarget >= s.goals);
        assert.ok(s.minutes <= 90 * s.gp);
        assert.ok(s.cleanSheets <= s.gp);
        if (player.position === 'GK') assert.equal(s.savePct, rounded(100 * s.saves / (s.saves + s.goalsAllowed), 1));
      } else if (sport.includes('volleyball')) {
        assert.equal(s.hitPct, rounded((s.kills - s.attackErrors) / s.attacks, 3));
        assert.ok(s.kills + s.attackErrors <= s.attacks);
        assert.equal(s.blocks, s.soloBlocks + s.blockAssists);
        assert.ok(s.sets >= s.gp && s.sets <= 5 * s.gp);
      } else if (sport === 'football') {
        assert.ok(s.passCompletions <= s.passAttempts);
        assert.ok(s.fgMade <= s.fgAttempts);
        assert.ok(s.puntYards >= 37 * s.punts && s.puntYards <= 45 * s.punts);
      } else {
        assert.ok(s.hits <= s.ab && s.doubles + s.triples + s.hr <= s.hits);
        if (s.ab) {
          assert.equal(s.avg, rounded(s.hits / s.ab, 3));
          assert.equal(s.obp, rounded((s.hits + s.walks + s.hbp) / (s.ab + s.walks + s.hbp + s.sacFlies), 3));
          assert.equal(s.slg, rounded((s.hits + s.doubles + 2 * s.triples + 3 * s.hr) / s.ab, 3));
        }
        if (s.outs) assert.equal(s.era, rounded((sport === 'softball' ? 21 : 27) * s.earnedRuns / s.outs, 2));
        assert.equal(s.ip, `${Math.floor(s.outs / 3)}.${s.outs % 3}`);
      }
    }
  }
});

test('legacy coach tradeoffs and two stable interview answers use role-specific observations and the same recorded stat line', () => {
  const observationVariants = new Map();
  for (const sport of variants) {
    const f = fixture(sport, undefined, 3), league = f.project(f.state);
    const noPhotos = clone(f.state);
    Object.keys(noPhotos.portraitAssignments).forEach(id => { noPhotos.portraitAssignments[id] = null; });
    const withoutPhotos = f.project(noPhotos);
    const records = league.roster.concat(league.candidates, ...league.opponents.map(team => team.roster));
    const cosmeticRecords = withoutPhotos.roster.concat(withoutPhotos.candidates, ...withoutPhotos.opponents.map(team => team.roster));
    for (const player of records) {
      const report = player.report;
      const line = report.strengths[1].replace(/^Season record: /, '');
      assert.ok(report.coach.startsWith('Fictional coach’s review: '));
      assert.ok(report.coach.includes(line));
      assert.ok(report.interviews.find(item => item.id === 'role').answer.includes(line));
      assert.ok(report.interviews.find(item => item.id === 'adjustment').answer.includes(report.concerns[0]));
      assert.ok(report.interviews.find(item => item.id === 'role').answer.endsWith('?'), 'The role answer should ask a specific assignment question');
      assert.deepEqual(report, cosmeticRecords.find(item => item.id === player.id).report, 'Photographs must not determine fictional remarks');
      for (const copy of [report.coach, ...report.interviews.map(item => item.answer)]) {
        assert.ok(copy.length < 2000);
        assert.equal(/future ability|guaranteed|best player|top prospect|ranked|will improve/i.test(copy), false);
      }
      const key = `${sport.replace(/^(mens|womens)-/, '')}:${player.position}`;
      if (!observationVariants.has(key)) observationVariants.set(key, new Set());
      observationVariants.get(key).add(report.strengths[0]);
      const s = player.stats;
      if (sport.includes('basketball')) {
        if (player.position === 'PG') assert.ok(line.includes(`${s.assists} assists and ${s.turnovers} turnovers`));
        if (player.position === 'SG') assert.ok(line.includes(`${s.threePm} makes from ${s.threePa} three-point attempts`));
        if (player.position === 'C') assert.ok(line.includes(`${s.rebounds} rebounds and ${s.blocks} blocks`));
      } else if (sport.includes('soccer') && player.position === 'GK') {
        assert.ok(line.includes(`${s.saves} saves, ${s.goalsAllowed} goals allowed`));
      } else if (sport.includes('volleyball') && player.position === 'S') {
        assert.ok(line.includes(`${s.assists} assists across ${s.sets} sets`));
      } else if (sport === 'football') {
        if (player.position === 'QB') assert.ok(line.includes(`${s.passCompletions} completions from ${s.passAttempts} attempts`));
        if (player.position === 'OL') assert.ok(line.includes(`${s.sacksAllowed} sacks allowed`));
      } else if ((sport === 'baseball' || sport === 'softball') && player.position === 'P') {
        assert.ok(line.includes(`${s.strikeouts} strikeouts over ${s.ip} innings`));
        assert.ok(line.includes(sport === 'softball' ? 'seven-inning' : 'nine-inning'));
      }
    }
  }
  assert.ok([...observationVariants.values()].every(values => values.size === 2), 'The same role should have varied observed situations across the fictional leagues');
});

test('validation rejects corrupt decisions, infeasible saved spending, incomplete portraits and mismatched sports', () => {
  const f = fixture(undefined, undefined, 3);
  for (const mutate of [
    s => { s.schemaVersion = 2; }, s => { s.generatorVersion = 99; }, s => { s.seed = 'public'; },
    s => { s.signedIds = ['c-1', 'c-1']; }, s => { s.shortlistIds = ['no-player']; },
    s => { s.signedIds = ['c-2']; }, s => { s.signedIds = ['c-1']; s.shortlistIds = ['c-1']; },
    s => { delete s.portraitAssignments['c-1']; }, s => { s.portraitAssignments['c-1'] = 'unapproved'; },
    s => { s.portraitAssignments['c-2'] = s.portraitAssignments['c-1']; },
    s => { s.signedIds = ['c-11', 'c-13', 'c-15']; }
  ]) {
    const state = clone(f.state); mutate(state);
    assertReject('VALIDATION', () => League.validate(state, f.org));
  }
  const soccer = fixture('soccer'), corruptKeeper = clone(soccer.state);
  corruptKeeper.portraitAssignments['r-2'] = corruptKeeper.portraitAssignments['r-1'];
  corruptKeeper.portraitAssignments['r-1'] = null;
  assertReject('VALIDATION', () => League.validate(corruptKeeper, soccer.org));
  assertReject('VALIDATION', () => League.validate(f.state, organization('football')));
  for (const action of [{ type: 'sign', playerId: 'no-player' }, { type: 'shortlist', playerId: 'c-1', selected: 'true' }, { type: 'sign', playerId: 'c-1', salary: 1 }, { type: 'simulate', playerId: 'c-1' }]) assertReject('VALIDATION', () => League.apply(f.state, f.org, action));
  assertReject('VALIDATION', () => League.sportKeyFor('hockey'));
});
