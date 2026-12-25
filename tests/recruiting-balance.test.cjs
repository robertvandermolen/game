'use strict';
// Nonplayable, deterministic samples. No browser or transport.
const test = require('node:test');
const assert = require('node:assert/strict');
const League = require('../backend/apps_script/League.gs');
const Week2 = require('../backend/apps_script/Week2.gs');
const Reset = require('../backend/apps_script/WeekReset.gs');
const { sports, at } = require('./fixtures/board.cjs');
const { createFixtureLeague } = require('./fixtures/league.cjs');
const contracts = {
  basketball: [13, 9, 520000, 18, ['PG', 'SF', 'C']],
  soccer: [23, 18, 600000, 20, ['GK', 'DEF', 'MID', 'FWD']],
  volleyball: [17, 13, 440000, 15, ['S', 'OH', 'MB']],
  football: [46, 40, 750000, 25, ['QB', 'WR', 'OL', 'DL', 'DB']],
  baseball: [27, 22, 600000, 18, ['P', 'C', 'IF', 'OF']],
  softball: [21, 16, 500000, 16, ['P', 'C', 'IF', 'OF']]
};
function create(sport, sample, version) {
  const org = { sport, homeCity: 'Fictional Harbor', nickname: 'Pilots', logoId: 'pilots',
    primaryColor: '#0D2C6C', secondaryColor: '#61AEE1' };
  const state = createFixtureLeague(League, { sport, organization: org,
    seed: 'fictional-recruiting-balance-' + sample + '-' + sport, leagueId: 'balance-sample' }, version);
  return { org, state, view: s => League.project(s, org) };
}
function checkStats(player, family) {
  const { stats: s, position, report } = player;
  assert.ok(s.gp >= report.observedGames && s.gp <= report.availability.total);
  assert.equal(s.gp, report.availability.played);
  assert.deepEqual(report.interviews.map(q => q.id), ['role', 'adjustment', 'availability']);
  assert.ok(report.interviews[2].answer.includes(String(s.gp)));
  assert.doesNotMatch(JSON.stringify(report), /recommend(ed)? signing|hidden rating|archetype|undervalued|future ability|guaranteed|injury/i);
  if (family === 'basketball') {
    assert.equal(s.points, 2*s.fgm+s.threePm+s.ftm);
    assert.equal(s.rebounds, s.offensiveRebounds+s.defensiveRebounds);
    assert.ok(s.fgm-s.threePm <= s.fga-s.threePa && s.threePm <= s.threePa && s.ftm <= s.fta);
  } else if (family === 'soccer') {
    assert.ok(s.shots >= s.shotsOnTarget && s.shotsOnTarget >= s.goals);
    if (position === 'GK') assert.equal(s.minutes, s.gp*90);
    else assert.ok(s.keyPasses+s.assists <= s.passCompletions && s.passCompletions <= s.passAttempts);
  } else if (family === 'volleyball') {
    assert.ok(s.kills+s.attackErrors <= s.attacks && s.sets <= s.gp*5);
    assert.equal(s.blocks, s.soloBlocks + s.blockAssists);
    if (position === 'L') assert.equal(s.blocks, 0);
  } else if (family === 'football') {
    assert.ok(s.passAttempts+s.rushAttempts <= s.snaps && s.passCompletions <= s.passAttempts);
    if (position === 'K') assert.equal(s.snaps, s.fgAttempts+s.extraPointAttempts);
    if (position === 'P') assert.equal(s.snaps, s.punts);
    if (s.targets) assert.ok(s.receptions <= s.targets && s.targets+s.rushAttempts <= s.snaps);
  } else {
    assert.ok(s.hits <= s.ab && s.doubles+s.triples+s.hr <= s.hits);
    if (s.ab) assert.equal(s.plateAppearances, s.ab+s.walks+s.hbp+s.sacFlies+s.sacHits);
    if (position === 'P') {
      assert.equal(s.ip, Math.floor(s.outs / 3) + '.' + s.outs % 3);
      assert.equal(s.era, Math.round((family === 'softball' ? 21 : 27)*s.earnedRuns/s.outs*100)/100);
    }
  }
}
// Independently consider each possible extra position. Compare every backend
// price decision with the least expensive coverage of those final positions.
function costAfter(league, player) {
  const required = league.openings.map(o => o.position);
  const useExtra = !required.includes(player.position);
  if (useExtra && !league.discretionary.available) return Infinity;
  if (!useExtra) required.splice(required.indexOf(player.position), 1);
  const extras = !useExtra && league.discretionary.available ? league.config.positions.map(p => p.position) : [null];
  return Math.min(...extras.map(extra => {
    const pool = league.candidates.filter(p => p.id !== player.id);
    return required.concat(extra || []).reduce((sum, position) => {
      const cheapest = pool.filter(p => p.position === position).sort((a,b) => a.salary-b.salary)[0];
      if (!cheapest) return Infinity;
      pool.splice(pool.indexOf(cheapest), 1);
      return sum + cheapest.salary;
    }, 0);
  }));
}
function sign(f, state, p) {
  const next = League.apply(state, f.org, {type: 'sign', playerId: p.id, recordedAt: at});
  const l = f.view(next), preview = p.signingPreview;
  assert.equal(l.budget, preview.budgetAfter);
  assert.equal(l.totalSpots-l.roster.length, preview.spotsAfter);
  assert.deepEqual(l.openings, preview.openingsAfter);
  assert.equal(l.discretionary.available, preview.discretionaryAvailableAfter);
  assert.equal(l.discretionary.playerId === p.id, preview.usesDiscretionary);
  assert.deepEqual(l.roster.at(-1).report, p.report);
  assert.equal(l.roster.at(-1).portraitId, p.portraitId);
  assert.equal(League.completion(next).week1, l.complete);
  return [next, l];
}
for (const sport of sports) test(sport + ' • 50 fictional markets, eligibility, spending and contrasting strategies', () => {
  const family = sport.replace(/^(mens|womens)-/, '');
  const [total, returning, budget, count, required] = contracts[family];
  const orders = new Set(), profiles = new Map(), initial = [], alternatives = [];
  let firstCheapest = 0, firstConstrained = 0, reversals = 0, blocked = 0;
  for (let sample = 0; sample < 50; sample++) {
    const f = create(sport, sample);
    assert.equal(f.state.generatorVersion, 4);
    const view = f.view(f.state);
    assert.deepEqual(view, f.view(structuredClone(f.state)));
    assert.deepEqual([view.totalSpots,view.roster.length,view.budget,view.candidates.length], [total,returning,budget,count]);
    assert.deepEqual(view.openings.map(o => o.position), required);
    assert.ok(view.openings.every(o => o.count === 1));
    assert.deepEqual(view.discretionary, { available: true, playerId: null });
    const visible = view.roster.concat(view.candidates);
    const players = visible.concat(...view.opponents.map(o => o.roster));
    assert.equal(new Set(players.map(p => p.id)).size, players.length);
    assert.equal(new Set(players.map(p => p.name)).size, players.length);
    assert.equal(new Set(visible.map(p => p.portraitId)).size, visible.length);
    assert.ok(visible.every(p => p.portraitId));
    assert.ok(view.opponents.every(o => o.roster.length === total));
    const viable = view.candidates.filter(p => p.recruitable);
    initial.push(viable.length);
    assert.equal(viable.length, count);
    orders.add(viable.map(p => p.id).join(','));
    const byPrice = (a,b) => a.salary-b.salary;
    if (viable[0].salary === Math.min(...viable.map(p => p.salary))) firstCheapest++;
    let highestRequired = 0;
    const rates = Week2.catalog(sport);
    for (const {position} of view.config.positions) {
      const group = viable.filter(p => p.position === position);
      assert.ok(group.length >= (required.includes(position) ? 3 : 2));
      if (required.includes(position)) {
        alternatives.push(group.length);
        highestRequired += Math.max(...group.map(p => p.salary));
      }
      assert.ok(new Set(group.map(p => p.salary)).size > 1);
      assert.equal(new Set(group.map(p => p.report.interviews[0].answer)).size, group.length);
      assert.ok(new Set(group.map(p => p.report.strengths[0])).size >= 2);
      if (!profiles.has(position)) profiles.set(position, new Set());
      const eligibleRates = rates.filter(r => r.positions.includes(position));
      for (const p of group) {
        checkStats(p, family);
        assert.equal(p.signingPreview.usesDiscretionary, !required.includes(position));
        assert.ok(eligibleRates.some(rate => Week2.calculate(p,rate).value !== null));
        profiles.get(position).add(p.report.interviews[0].answer);
      }
      if (eligibleRates.some(rate => {
        const rows = group.map(p => Week2.calculate(p, rate)).filter(r => r.value !== null);
        return rows.some(x => rows.some(y => x.numerator > y.numerator && x.value < y.value));
      })) reversals++;
    }
    assert.ok(highestRequired + Math.max(...viable.filter(p => !required.includes(p.position) ||
      p.salary < Math.max(...viable.filter(q => q.position === p.position).map(q => q.salary))).map(p => p.salary)) > budget);
    let constrained = false;
    // First displayed eligible vs. low cost vs. required-first and flexible-first.
    for (let strategy = 0; strategy < 3; strategy++) {
      let state = f.state, l = view;
      while (!l.complete) {
        const legal = l.candidates.filter(p => p.recruitable);
        if (strategy === 0) for (const p of l.candidates) {
          const minimum = costAfter(l,p);
          assert.equal(p.recruitable, minimum <= l.budget - p.salary);
          if (p.recruitable) continue;
          assert.equal(p.signingPreview, null);
          assert.ok(p.signingBlockReason);
          if (Number.isFinite(minimum)) {
            blocked++;
            if (l.candidates.indexOf(p) < l.candidates.indexOf(legal[0])) constrained = true;
            if (p.salary <= l.budget) assert.ok(p.signingBlockReason.includes('$' + minimum.toLocaleString('en-US')));
          }
        }
        assert.ok(legal.length);
        let p = legal[0];
        if (strategy === 1) p = legal.sort(byPrice)[0];
        if (strategy === 2) {
          const extras = legal.filter(q => q.signingPreview.usesDiscretionary);
          const pending = legal.filter(q => !q.signingPreview.usesDiscretionary);
          // A repeated required role can only consume the extra spot after
          // the first player fills that role. Alternate early and late depth.
          if (sample % 2 && extras.length) {
            p = extras.sort(byPrice)[0];
          } else if (pending.length) {
            p = pending.sort(byPrice).find(q => q.position === l.openings.at(-1).position);
          } else p = extras.sort(byPrice).find(q => required.includes(q.position));
        }
        assert.ok(p);
        [state,l] = sign(f,state,p);
      }
      assert.equal(l.roster.length, total);
      assert.equal(new Set(l.roster.map(p => p.number)).size, total);
      assert.equal(l.recruitingHistory.length, count);
      assert.equal(l.recruitingHistory.filter(e => e.discretionary).length, 1);
      assert.equal(l.recruitingHistory.filter(e => e.status === 'signed').length, required.length + 1);
      assert.ok(l.candidates.every(p => !p.recruitable));
      assert.ok(l.budget >= 0);
      if (strategy === 2) {
        const early = view.config.positions.length > required.length ? 0 : 1;
        assert.equal(state.signedIds.indexOf(l.discretionary.playerId), sample % 2 ? early : required.length);
      }
      if (!sample && strategy === 2) {
        const reset = Reset.resetFrom(state, f.org, 'week1').league;
        assert.equal(reset.generatorVersion, 4);
        assert.equal(f.view(reset).budget, budget);
        assert.deepEqual(f.view(reset).candidates, view.candidates);
      }
    }
    if (constrained) firstConstrained++;
  }
  assert.equal(orders.size, 50);
  assert.ok(firstCheapest < 15 && firstConstrained > 0 && blocked > 0 && reversals > 0);
  assert.ok([...profiles.values()].every(answers => answers.size >= 5));
  console.log(sport, JSON.stringify({ mean: initial.reduce((a,b) => a+b)/50, min: Math.min(...initial), max: Math.max(...initial),
    required: [Math.min(...alternatives),Math.max(...alternatives)], firstCheapest, firstConstrained, reversals }));
});

test('v4 rechecks eligibility on save, including full rosters and duplicate or unaffordable choices', () => {
  for (const sport of sports) {
    const f = create(sport, 'server-guard');
    let state = f.state, view = f.view(state);
    const errors = new Set();
    while (!view.complete) {
      const before = structuredClone(state);
      for (const p of view.candidates.filter(p => !p.recruitable)) {
        const code = !Number.isFinite(costAfter(view,p)) ? 'NO_OPENING' :
          p.salary > view.budget ? 'INSUFFICIENT_FUNDS' : 'NO_VALID_COMPLETION';
        errors.add(code);
        assert.throws(() => League.apply(state, f.org, { type: 'sign', playerId: p.id }),
          e => e.code === code && e.message === p.signingBlockReason);
        assert.throws(() => League.validate({...state, signedIds: [...state.signedIds,p.id]}, f.org), e => e.code === 'VALIDATION');
      }
      assert.deepEqual(state, before);
      const options = view.candidates.filter(p => p.recruitable).sort((a,b) => b.salary-a.salary);
      const player = options.find(p => p.signingPreview.usesDiscretionary) || options[0];
      [state,view] = sign(f,state,player);
      assert.throws(() => League.apply(state, f.org, {type:'sign',playerId:player.id}), e => e.code === 'ALREADY_SIGNED');
    }
    assert.ok(errors.has('NO_OPENING') && errors.has('NO_VALID_COMPLETION'), sport);
    assert.throws(() => League.apply(state, f.org, {type:'sign',playerId:view.candidates[0].id}), e => e.code === 'ROSTER_FULL');
  }
});

test('maximum football shortlist and interview history survives compact storage, reload and reset', () => {
  const f = create('football','history');
  let state = f.state;
  const candidates = f.view(state).candidates;
  for (const p of candidates) {
    state = League.apply(state,f.org,{type:'shortlist',playerId:p.id,selected:true,recordedAt:at});
    for (const q of p.report.interviews)
      state = League.apply(state,f.org,{type:'interview',playerId:p.id,questionId:q.id,recordedAt:at});
  }
  assert.equal(state.shortlistIds.length,25);
  const view = f.view(JSON.parse(JSON.stringify(state)));
  assert.equal(view.recruitingHistory.length,25);
  for (const e of view.recruitingHistory) {
    assert.deepEqual(e.player.report, candidates.find(p => p.id === e.player.id).report);
    assert.equal(e.status,'shortlisted');
    assert.deepEqual(e.interviews,['role','adjustment','availability'].map(questionId => ({questionId,recordedAt:at})));
  }
  assert.equal(Reset.resetFrom(state, f.org,'week1').league.recruitingEvents.length,0);
  for (const row of [null,['interview','c-1',at],['shortlist','c-1',at,'yes'],['sign','c-1',at,'other']])
    assert.throws(() => League.validate({...state,recruitingEvents:[row]},f.org), e=>e.code==='VALIDATION');
});
