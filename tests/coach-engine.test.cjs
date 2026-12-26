'use strict';
// Unconnected engine exercises. Only recorded fictional events are inspected.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { fixture, sports } = require('./fixtures/board.cjs');
const engine = require('../backend/apps_script/CoachEngine.gs');

function context(sportKey) {
  const { state, league } = fixture(sportKey);
  return { sportKey, home: 0, seed: 'example', win: 0.55, draw: 0,
    players: [league.roster, league.opponents[0].roster], starters: state.season.starters.slice(0, 2),
    usageAdjustment: state.season.decision.usageAdjustment };
}
const copy = value => JSON.parse(JSON.stringify(value));
const bad = e => e.leagueCode === 'VALIDATION';
function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 0.000002, actual + ' vs ' + expected);
}

function reconcile(input, view, game) {
  const [a,b] = view.score;
  const f = input.sportKey.replace(/^(mens|womens)-/, '');
  assert.equal(view.statsVersion,view.version === 2 ? 3 : 2);
  assert.equal(game.details.statsVersion,view.statsVersion);
  if (view.version === 2) assert.ok(view.calls.length >= 8);
  else assert.equal(view.calls.length, 3);
  assert.equal(view.pending, null);
  assert.equal(view.win, +(a > b));
  assert.equal(view.draw, +(a === b));
  if (f !== 'soccer') assert.notEqual(a, b);
  const boxes = input.home ? [game.away, game.home] : [game.home, game.away];
  const totals = boxes.map(() => ({})), roster = input.players.map(rows => new Set(rows.map(p => p.id)));
  const ledger = input.players.map(rows => new Map(rows.map(p => [p.id, {}])));
  for (const [j, e] of view.events.entries()) {
    assert.ok(e.active[e.side].includes(e.playerId));
    assert.ok(e.active[1-e.side].includes(e.defenderId));
    assert.ok(e.win >= 0 && e.draw >= 0 && e.win + e.draw <= 1.000001);
    assert.ok(e.beats.every(([fraction],i,beats) => fraction >= 0 && fraction <= 1 && (!i || beats[i-1][0] <= fraction)));
    assert.ok(e.seconds > 0 && !/undefined|NaN/.test(e.headline + e.description + e.outcome));
    const previous = view.events[j-1];
    assert.deepEqual(e.scoreBefore, previous && !(f === 'volleyball' && e.period !== previous.period) ?
      previous.score : [0,0]);
    e.active.forEach((ids, i) => {
      assert.equal(new Set(ids).size, ids.length);
      for (const id of ids) assert.ok(roster[i].has(id));
    });
    for (const [side, id, delta] of e.deltas) for (const [key, n] of Object.entries(delta)) {
      const record = ledger[side].get(id);
      assert.ok(Number.isInteger(n) && n > 0);
      record[key] = (record[key] || 0) + n;
      totals[side][key] = (totals[side][key] || 0) + n;
    }
  }
  for (const [i, rows] of boxes.entries()) {
    assert.equal(rows.length, input.players[i].length);
    for (const row of rows) {
      const {gp, ...facts} = row.stats;
      assert.ok(gp === 0 || gp === 1);
      assert.deepEqual(ledger[i].get(row.player.id), facts);
    }
    const score = view.score[i], t = totals[i], opponent = totals[1-i], d = game.details;
    assert.equal(i === input.home ? game.homeScore : game.awayScore, score);
    if (f === 'basketball') {
      assert.equal(t.points, score);
      assert.equal(t.points, 2*t.fgm + (t.threePm || 0) + (t.ftm || 0));
      assert.equal(t.minutes, 200 + 25*d.overtimes);
      assert.equal(new Set(view.events.map(e => e.period)).size,
        (input.sportKey.startsWith('mens-') ? 2 : 4) + d.overtimes);
    } else if (f === 'soccer') {
      assert.equal(t.goals || 0, score);
      assert.equal(t.minutes, 990);
      assert.equal((t.saves || 0) + (t.goalsAllowed || 0), opponent.shotsOnTarget || 0);
      assert.ok(rows.filter(r => r.stats.gp).length <= 16);
      assert.equal(view.events.at(-1).clockEnd, '0:00');
    } else if (f === 'volleyball') {
      const spot = +(input.home !== i);
      assert.ok(d.sets.length >= 3 && d.sets.length <= 5);
      d.sets.forEach((pair,j) => {
        assert.ok(Math.max(...pair) >= (j === 4 ? 15 : 25));
        assert.ok(Math.abs(pair[0] - pair[1]) >= 2);
      });
      assert.equal(d.sets.filter(s => s[spot] > s[1-spot]).length, score);
      assert.equal(d.sets.reduce((n, set) => n+set[spot], 0),
        t.kills + (t.aces || 0) + (d.statsVersion>=2?0:t.blocks || 0) + (opponent.attackErrors || 0) + (opponent.serviceErrors || 0));
      assert.equal(t.kills, t.assists);
    } else if (f === 'football') {
      assert.equal(t.passAttempts,t.targets);
      assert.equal(t.passBlockSnaps,5*t.passAttempts);
      assert.equal(t.passYards, t.receivingYards);
      assert.equal(t.passCompletions, t.receptions);
      assert.equal(t.passTd, t.receivingTd);
      assert.equal(score, ((t.rushTd || 0)+(t.passTd || 0))*6 + (t.fgMade || 0)*3 +
        (t.extraPoints || 0) + 2*d.twoPoints[+(i !== input.home)]);
      for (const e of view.events) {
        assert.ok(e.down >= 1 && e.down <= 4 && e.toGo >= 1 && e.toGo <= e.yard);
        assert.ok(e.yard >= 1 && e.yard <= 99);
      }
    } else {
      const line = i === input.home ? d.lineScore.home : d.lineScore.away;
      assert.equal(line.length, d.innings);
      assert.equal(line.reduce((n,r) => n + (r || 0), 0), score);
      assert.ok(d.innings >= (f === 'baseball' ? 9 : 7));
      assert.equal(t.runs || 0, score);
      assert.equal(t.rbi || 0, score);
      assert.equal(opponent.earnedRuns || 0, score);
      assert.equal(opponent.hitsAllowed, t.hits);
      assert.equal(opponent.walksAllowed, t.walks);
      assert.equal(t.plateAppearances, t.ab + (t.walks || 0) + (t.sacHits || 0));
      assert.equal(t.plateAppearances,opponent.battersFaced);
      assert.equal(t.battingStrikeouts,opponent.strikeouts);
      assert.equal(t.putouts,t.outs);
      assert.equal(t.caughtStealing,opponent.runnersCaught);
      assert.equal(t.steals,opponent.stealsAllowed);
    }
  }
}

function run(input, i) {
  input = { ...input, home:i%2, seed:'week-seven-season-game-' + i };
  const starterId = input.starters[0][(i+1)%input.starters[0].length];
  const position = input.players[0].find(p => p.id === starterId).position;
  const reserveId = input.players[0].find(p => p.position === position && !input.starters[0].includes(p.id))?.id;
  input.usageAdjustment = reserveId ? {position, starterId, reserveId,
    direction:['more','same','less'][Math.floor(i/2)%3]} : null;
  let saved = engine.startLegacy(input);
  for (let n = 0; n < 3; n++) {
    const call = saved.pending;
    assert.equal(saved.calls.length, n);
    assert.equal(call.eventIndex, saved.tape.length);
    assert.ok(call.options.length >= 2 && call.options.length <= 3);
    for (const o of call.options) {
      near(o.branches.reduce((sum,b) => sum+b.chance, 0), 1);
      near(o.branches.reduce((sum,b) => sum+b.win*b.chance, 0), o.win);
      near(o.branches.reduce((sum,b) => sum+b.draw*b.chance, 0), o.draw);
      near(o.branches.reduce((sum,b) => sum+(b.success?b.chance:0), 0), o.chance);
    }
    const option = call.options[Math.floor(i/(n+1))%call.options.length];
    if (i === 0) {
      const before = engine.project(input, saved);
      assert.deepEqual(before.pending, call);
      assert.equal(before.events.length, call.eventIndex);
      assert.equal(call.event.outcome, undefined);
      assert.equal(call.selection, undefined);
      assert.throws(() => engine.result(input, saved), bad);
      assert.throws(() => engine.choose(input, saved, 'unavailable'), bad);
      const alternate = engine.choose(input, saved, call.options[1].id);
      assert.equal(engine.project(input, alternate).events[call.eventIndex].play, call.options[1].play);
      assert.deepEqual(engine.project(input, saved), before);
      const replay = engine.choose(input, copy(saved), option.id);
      const next = engine.choose(input, saved, option.id);
      assert.deepEqual(next, replay);
      assert.deepEqual(engine.project(input, next).events.slice(0,call.eventIndex), before.events);
      saved = next;
    } else saved = engine.choose(input, saved, option.id);
    const outcome = saved.calls[n];
    assert.equal(outcome.selection, option.id);
    assert.ok(option.branches.some(b => b.win === outcome.afterWin && b.draw === outcome.afterDraw));
  }
  assert.ok(saved.finished);
  assert.ok(JSON.stringify(saved).length < 140000);
  assert.throws(() => engine.choose(input, saved, 'again'), bad);
  const view = engine.project(input, saved), result = engine.result(input, saved);
  assert.deepEqual(view.calls.map(c => view.events[c.eventIndex].callIndex), [0,1,2]);
  reconcile(input, view, result);
  return {view,result};
}

for (const sport of sports) test(sport + ' · legacy event tape, outcomes, duration, conditional forecasts and final box', () => {
  const input = context(sport);
  const seeds = sport === 'football' ? [0,1,3,5,6,16,41,62,75] : [0,1,2,3,4,5,6,8,9,10];
  const outcomes = new Set();
  const histories = seeds.map(n => run(input,n));
  for (const {view} of histories) {
    for (const call of view.calls) outcomes.add(view.events[call.eventIndex].success);
  }
  assert.deepEqual(outcomes, new Set([true,false]));
  const seconds = histories.map(({view}) => view.events.reduce((n,e) => n + e.seconds, 0));
  const mean = seconds.reduce((a,b) => a+b) / seconds.length;
  assert.ok(mean >= 600 && mean <= 900, sport + ' mean duration ' + mean);
  if (sport === 'football') assert.ok(histories.some(h => h.result.details.overtimes >= 3));
  if (sport === 'mens-basketball') assert.ok(histories.some(h => h.result.details.overtimes > 0));
  if (sport.endsWith('-volleyball')) assert.ok(histories.some(h => h.result.details.sets.length === 5));
  if (sport.endsWith('-soccer')) assert.ok(histories.some(h => h.view.draw === 1));
  if (sport === 'baseball' || sport === 'softball') {
    assert.ok(histories.some(h => h.result.details.innings > h.result.details.regulationInnings));
  }
});

test('Down two at the horn · a more likely basket can have a lower estimated chance of winning', () => {
  const input = {...context('mens-basketball'),seed:'meeting-29',win:0.5};
  let saved = engine.startLegacy(input);
  saved = engine.choose(input, saved, 'press');
  saved = engine.choose(input, saved, 'jumper');
  const call = saved.pending, [two,,three] = call.options;
  assert.equal(call.event.scoreBefore[1]-call.event.scoreBefore[0],2);
  assert.equal(call.event.clockEnd,'0:00');
  assert.ok(two.chance > three.chance);
  assert.ok(two.win < three.win);
  near(two.win,two.chance*0.5);
  near(three.win,three.chance);
  assert.equal(two.branches[1].win,0);
  assert.equal(three.branches[0].win,1);
  const alt = engine.choose(input,saved,three.id);
  assert.equal(alt.calls[2].selection,'three');
  const corrupted = copy(alt);
  corrupted.calls[2].afterWin = 0.3;
  assert.throws(() => engine.validate(input,corrupted),bad);
});

const {inputFor,run:pairedStudy} = require('./calibrate-coaching.cjs');
for (const sport of sports) test(sport + ' · mandatory calls, adaptive control, close returns and paired involvement', () => {
  const data = pairedStudy(inputFor(sport,0),0,true);
  assert.equal(data.firstEvent,0);
  assert.ok(data.eighth[3] < data.events * 0.84);
  const fractions = data.matched.map(m=>m.personal/m.eligible);
  assert.ok(fractions.every((f,i) => !i || fractions[i-1] < f));
  let example=false;
  for (let i=0;i<25 && !example;i++) {
    const input=inputFor(sport,i);
    let g=engine.start(input);
    const seen=new Set();
    const automatic = {frequency:0,returnClose:true};
    for (let index=0;index<8;index++) {
      const {eventIndex,options}=g.pending;
      assert.equal(eventIndex,g.tape.length);
      assert.equal(g.calls.length,index);
      assert.ok(!g.awaitingControls && !g.pending.closeReturn);
      assert.throws(()=>engine.control(input,g,automatic),bad);
      assert.throws(()=>engine.choose(input,g,options[0].id,automatic),bad);
      for (const o of options) {
        seen.add(o.id);
        near(o.branches.reduce((sum,b)=>sum+b.chance,0),1);
        near(o.branches.reduce((sum,b)=>sum+b.chance*b.win,0),o.win);
        near(o.branches.reduce((sum,b)=>sum+b.chance*b.draw,0),o.draw);
      }
      g=engine.choose(input,g,options[(i+index)%options.length].id);
    }
    assert.ok(seen.size>=5,Array.from(seen).join(' '));
    assert.ok(g.awaitingControls && g.returnClose && g.frequency===50 && g.automaticCount>0);
    assert.throws(()=>engine.choose(input,g,g.pending.options[0].id),bad);
    assert.throws(()=>engine.control(input,g,{frequency:90,returnClose:false}),bad);
    if (!i) {
      let user=engine.control(input,g,{frequency:100,returnClose:true});
      for (let j=0;j<16;j++) {
        assert.ok(!user.pending.closeReturn);
        user=engine.choose(input,user,user.pending.options[0].id,{frequency:j===15?75:100,returnClose:false});
      }
      assert.equal(user.frequency,75);
      const end=engine.control(input,user,{frequency:0,returnClose:false});
      assert.equal(end.calls.length,24);
      assert.equal(end.finished,true);
      const damaged=copy(end);
      damaged.calls[9].eventIndex=damaged.calls[8].eventIndex;
      assert.throws(()=>engine.validate(input,damaged),bad);
    }
    let next=engine.control(input,g,automatic);
    if (!next.finished) {
      example=true;
      const p=next.pending;
      assert.ok(p.closeReturn && p.options.length>1 && !p.selection && !p.event.outcome);
      assert.equal(p.eventIndex,next.tape.length);
      const declined=engine.control(input,next,{frequency:0,returnClose:false});
      assert.ok(declined.finished && declined.calls.length===8);
      assert.ok(copy(engine.project(input,declined)).events[p.eventIndex].automatic);
      const resumed=engine.choose(input,copy(next),p.options[0].id,automatic);
      assert.deepEqual(engine.choose(input,next,p.options[0].id,automatic),resumed);
      assert.equal(resumed.frequency,0);
      assert.equal(resumed.calls[8].eventIndex,p.eventIndex);
      assert.ok(resumed.calls[8].closeReturn);
      next=resumed.finished?resumed:engine.control(input,resumed,{frequency:0,returnClose:false});
      assert.ok(next.finished && next.calls.length===9);
    }
    const view=engine.project(input,next);
    reconcile(input,view,engine.result(input,next));
    assert.equal(view.events.filter(e=>e.callIndex!==null).length,view.calls.length);
    assert.equal(view.events.filter(e=>e.automatic).length,view.automaticCount);
  }
  assert.ok(example,'a real close-game return occurred');
});
