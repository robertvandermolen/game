// Pure season and display contracts. All games and identities are fictional.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { validateCoach, validateGameDay, validatePoll, validateSeason } from '../site/assets/api.js';
import { currentLeague, renderPlayerSeason } from '../site/assets/season.js';
import { coachFixture, historicalStart, sports } from './fixtures/coach.cjs';
const require = createRequire(import.meta.url);
const League = require('../backend/apps_script/League.gs');
const Coach = require('../backend/apps_script/Coach.gs');
const Season = require('../backend/apps_script/Season.gs');
const Poll = require('../backend/apps_script/Poll.gs');
const Reset = require('../backend/apps_script/WeekReset.gs');
const Rank = require('../site/assets/rankings.js');
const bad = e => e.code === 'VALIDATION';
const copy = value => JSON.parse(JSON.stringify(value));

function change(f, state, action) {
  return League.apply(state, f.org, { type: 'coach', change: action });
}
function read(f, state) {
  const frozen = JSON.stringify(state);
  const raw = League.projectCoach(state, f.league);
  const result = validateCoach(raw, f.league.sportKey, f.league.roster);
  assert.doesNotMatch(JSON.stringify(raw), /"(?:seed|cursor|random|session|votes|philosophies|weights|requestId|codeHash)":/);
  assert.equal(JSON.stringify(state), frozen);
  return result;
}

for (const sport of sports) {
  test(sport + ' · pregame uses Week 6 records, starting roles, plan, forecasts and roster numbers', () => {
    const f = coachFixture(sport), { state, world } = f;
    const p = read(f, state);
    assert.equal(p.stage, 'pregame');
    assert.equal(p.game, null);
    assert.equal(p.review, null);
    assert.equal(state.coach, undefined);
    assert.equal(League.completion(state).week7, false);
    const day = League.projectGameDay(state, f.league);
    const poll = League.projectPoll(state, f.league);
    const fixture = poll.schedule.find(g => g.status === 'scheduled' && [g.homeId, g.awayId].includes('student'));
    assert.equal(p.gameId, fixture.id);
    assert.equal(p.teams[p.home].id, fixture.homeId);
    assert.equal(p.teams[1 - p.home].id, fixture.awayId);
    assert.equal(p.round, 13);
    assert.equal(p.pollNumber, 4);
    const before = Rank.rank(day.snapshot, day.formula);
    const prediction = Rank.predict(day.snapshot, poll.schedule, day.formula).find(g => g.id === p.gameId);
    assert.equal(p.win, p.home === 0 ? prediction.homeWin : prediction.awayWin);
    assert.equal(p.draw, prediction.draw);
    for (const t of p.teams) {
      const row = before.find(r => r.teamId === t.id);
      for (const key of ['wins','losses','draws','played','pollRank','elo','eloRank']) assert.equal(t[key], row[key]);
      assert.equal(t.customRank, row.rank);
      assert.equal(t.form, row.margins.slice(-5).map(n => n > 0 ? 'W' : n < 0 ? 'L' : 'D').join(' '));
      for (const key of ['strength','weakness']) assert.match(t[key], /per game \(No\. [1-5]\)/);
    }
    assert.deepEqual(p.players[0].map(q => [q.id, q.number]), world.roster.map(q => [q.id, q.number]));
    assert.deepEqual(p.starterIds, state.gameDay.starterIds);
    const { starterId, reserveId } = world.season.decision;
    assert.equal(p.plan.applies, true);
    const swapped = p.starterIds.map(id => id === starterId ? reserveId : id);
    const draft = { stage: 'pregame', step: 'draft', starterIds: swapped };
    const saved = change(f, state, draft);
    assert.equal(read(f, saved).plan.applies, false);
    assert.deepEqual(read(f, saved).starterIds, swapped);
    assert.deepEqual(Coach.throughWeek6(saved), state);
    assert.deepEqual(saved.gameDay, state.gameDay);
    for (const caller of [{ ...draft, optionId: 'chosen' }, { ...draft, starterIds: swapped.slice(1) },
      { ...draft, starterIds: swapped.map(() => swapped[0]) },
      { ...draft, starterIds: [...swapped].reverse() }, { stage: 'finish', step: 'finish' }]) {
      assert.throws(() => Coach.apply(world, copy(state), caller), bad);
    }
    assert.throws(() => Poll.advance(world, state.poll, 'coach', swapped), bad);
    const damaged = copy(saved);
    damaged.coach.forecast.predictions[0].draw += 0.1;
    assert.throws(() => League.validate(damaged, f.org), bad);
  });

  test(sport + ' · resumable version 2 coached game posts exactly one final and preserves earlier history', () => {
    const f = coachFixture(sport), original = copy(f.state);
    const pregame = read(f, original), starterIds = pregame.starterIds;
    const start = { stage: 'pregame', step: 'start', starterIds };
    let state = historicalStart({...f, state:copy(original)}, starterIds);
    const first = read(f, state), firstSave = copy(state);
    assert.equal(first.stage, 'call');
    assert.throws(() => Coach.apply(f.world, copy(state), start), bad);
    const before = League.projectPoll(original, f.league);
    const oldDay = League.projectGameDay(original, f.league);
    let view = first;
    for (let i = 0; i < 8; i++) {
      const call = view.game.pending;
      assert.equal(view.stage, 'call');
      assert.equal(view.game.calls.length, i);
      assert.equal(call.eventIndex, view.game.events.length);
      assert.equal(view.game.finished, false);
      const option = call.options[(sports.indexOf(sport) + i) % call.options.length];
      const request = { stage: 'call', step: 'choose', index: i, optionId: option.id };
      for (const invalid of [{ ...request, index: i + 1 }, { ...request, optionId: 'unknown' },
        { ...request, success: true }, { stage: 'finish', step: 'finish' }]) {
        assert.throws(() => Coach.apply(f.world, copy(state), invalid), bad);
      }
      const resumed = copy(state);
      const applied = change(f, resumed, request);
      assert.deepEqual(resumed, state, 'new mutations leave older revisions unchanged');
      assert.deepEqual(applied.poll, original.poll);
      assert.deepEqual(applied.gameDay, original.gameDay);
      assert.equal(League.completion(applied).week7, false);
      const next = read(f, applied);
      assert.equal(next.game.calls[i].selection, option.id);
      assert.deepEqual(next.game.calls[i].options, call.options);
      assert.deepEqual(next.game.events.slice(0, call.eventIndex), view.game.events);
      assert.equal(next.game.events[call.eventIndex].callIndex, i);
      assert.deepEqual(read(f, copy(applied)), next);
      assert.throws(() => Coach.apply(f.world, copy(applied), request), bad);
      state = applied;
      view = next;
    }
    assert.equal(view.game.awaitingControls, true);
    state = change(f, state, { stage: 'call', step: 'simulate', index: 8, frequency: 0, returnClose: false });
    view = read(f, state);
    assert.equal(view.stage, 'finish');
    assert.equal(view.game.finished, true);
    assert.equal(view.game.pending, null);
    assert.deepEqual(League.projectPoll(state, f.league), before);
    const finish = { stage: 'finish', step: 'finish' };
    const posted = change(f, state, finish);
    const watch = read(f, posted);
    assert.equal(watch.stage, 'review');
    assert.equal(League.completion(posted).week7, false);
    assert.throws(() => Coach.apply(f.world, copy(posted), finish), bad);
    const day = League.projectGameDay(posted, f.league);
    const poll = League.projectPoll(posted, f.league);
    const season = validateSeason(Season.project(original.season, f.league));
    const post = validatePoll(poll, sport, season);
    assert.deepEqual(validateGameDay(day, post, f.league.roster), day);
    assert.deepEqual(day.history.slice(0, 2), oldDay.history);
    assert.equal(day.history.length, 3);
    assert.deepEqual(day.history.at(-1).before, oldDay.snapshot);
    assert.deepEqual(day.history.at(-1).after, day.snapshot);
    assert.deepEqual(day.history.at(-1).score, Rank.score(day.history.at(-1).predictions, post.games));
    assert.deepEqual(post.editions.slice(0,4), before.editions);
    assert.deepEqual(post.editions.at(-1).ballot, before.ballot);
    assert.equal(post.editions.at(-1).checkpoint, 'coach');
    assert.equal(post.games.length, before.games.length + 2);
    assert.equal(post.completedGames, 10);
    assert.ok(post.schedule.filter(m => m.round > pregame.round).every(m => m.status === 'scheduled'));
    const own = post.games.filter(g => g.id === pregame.gameId);
    assert.equal(own.length, 1);
    const box = own[0].boxScores.find(b => b.teamId === 'student');
    assert.deepEqual(box.players.filter(p => p.starter).map(p => p.playerId).sort(), [...starterIds].sort());
    assert.deepEqual([own[0].homeScore, own[0].awayScore], [view.game.score[pregame.home], view.game.score[1 - pregame.home]]);
    for (const [side,team] of pregame.teams.entries()) {
      const final = own[0].boxScores.find(b => b.teamId === team.id);
      const counts = {};
      for (const e of view.game.events) for (const [index,id,stats] of e.deltas) {
        if (index !== side) continue;
        const row = counts[id] ||= {};
        for (const [key,n] of Object.entries(stats)) row[key] = (row[key] || 0) + n;
      }
      for (const [id,stats] of Object.entries(counts)) {
        const player = final.players.find(p => p.playerId === id);
        assert.ok(player.participated);
        for (const [key,n] of Object.entries(stats)) assert.equal(player.stats[key], n, id + ' · ' + key);
      }
      if (sport === 'baseball' || sport === 'softball') {
        assert.ok('steals' in final.totals && 'sacHits' in final.totals);
        assert.equal('steals' in before.games[0].boxScores[0].totals, false);
      }
    }
    assert.ok(post.media.stories.some(s => s.gameId === pregame.gameId && s.eventId.startsWith('event-day-')));
    const merged = currentLeague({ ...f.league, season, poll: post, gameDay: day });
    assert.match(renderPlayerSeason(merged, starterIds[0]), new RegExp(pregame.gameId));
    for (const choices of [[0,0],[1,8],[-1,1],[0,'2']]) {
      const request = { stage: 'review', step: 'review', defend: choices[0], reconsider: choices[1] };
      assert.throws(() => Coach.apply(f.world, copy(posted), request), bad);
    }
    const review = { stage: 'review', step: 'review', defend: 0, reconsider: 2 };
    const complete = change(f, posted, review);
    assert.throws(() => Coach.apply(f.world, copy(complete), review), bad);
    assert.equal(League.completion(complete).week7, true);
    assert.equal(read(f, complete).stage, 'complete');
    assert.deepEqual(read(f, complete).review, { defend: 0, reconsider: 2 });
    assert.deepEqual(read(f, complete).game, watch.game);
    assert.deepEqual(Coach.throughWeek6(complete), original);
    assert.deepEqual(Reset.resetFrom(complete, f.org, 'week7').league, original);
    const cascade = Reset.resetFrom(complete, f.org, 'week6');
    assert.equal(cascade.league.coach, undefined);
    assert.equal(cascade.league.gameDay, undefined);
    assert.equal(cascade.league.poll.checkpoint, 'opening');
    assert.ok(cascade.plan.laterProgressWeeks.includes('week7'));
    assert.deepEqual(Reset.resetFrom(firstSave, f.org, 'week7').league, original);
    const damaged = copy(complete);
    damaged.coach.history[0].score.games[0].homeScore++;
    assert.throws(() => League.validate(damaged, f.org), bad);
    assert.deepEqual(f.state, original);
    assert.ok(JSON.stringify(complete).length < 12 * 40000, 'coached archive fits segmented storage');
  });
}

test('The calendar respects byes and venue changes, including the round 16 bye', () => {
  const schedule = Season.calendar(1);
  for (let after = 7; after < 30; after++) {
    const next = schedule.find(g => g.round > after && [g.home,g.away].includes(0));
    assert.deepEqual(Season.nextStudentFixture(after), next);
  }
  assert.equal(Season.nextStudentFixture(15).round, 17);
  assert.equal(Season.nextStudentFixture(13).away, 0);
  assert.throws(() => Season.nextStudentFixture(30), bad);
});

test('A later coached away fixture can follow a bye without a second automatic student result', () => {
  const { state, world } = coachFixture('mens-soccer');
  const segments = copy(state.poll.segments);
  const ids = state.gameDay.starterIds;
  for (let round = 13; round <= 20; round++) segments.push(Season.playSegment(world, segments, round, ids));
  const previous = copy(segments);
  const fixture = Season.nextStudentFixture(20);
  const view = Season.extendedHistory(world, segments);
  const game = view.games.find(g => g.round === 12 && g.awayId === 'student');
  // Reuse a known fictional score vector as the supplied final for these
  // same two sides. Never simulate an independent score for the target.
  const rows = box => box.players.map(p => ({ player: { id: p.playerId }, stats: p.stats }));
  const result = { homeScore: game.homeScore, awayScore: game.awayScore, details: game.details,
    home: rows(game.boxScores[0]), away: rows(game.boxScores[1]) };
  const recorded = Season.playSegment(world, segments, fixture.round, ids, { id: fixture.id, result });
  assert.equal(recorded.fromRound, 21);
  assert.equal(recorded.throughRound, 22);
  assert.equal(recorded.games.length, 4);
  assert.equal(recorded.games.filter(g => g[1] === 0 || g[2] === 0).length, 1);
  assert.equal(recorded.coachedGameId, fixture.id);
  assert.deepEqual(recorded.games.find(g => g[2] === 0).slice(1), segments[3].games.find(g => g[2] === 0).slice(1));
  Season.validateSegments([...segments,recorded], world);
  assert.deepEqual(segments, previous);
  assert.throws(() => Season.playSegment(world, segments, 22, ids, { id: game.id, result }), bad);
  assert.throws(() => Season.playSegment(world, segments, 21, ids, { id: fixture.id, result }), bad);
});

test('Legacy calls survive reopening, posting, review, Board Meeting 2 and an authorized reset to the new engine', () => {
  const {legacyStart} = require('./fixtures/coach.cjs');
  const {save,pick} = require('./fixtures/meetings.cjs');
  const f = coachFixture('football',{generatorVersion:2});
  const original=copy(f.state);
  legacyStart(f);
  const current=()=>read(f,f.state);
  const send=action=>{ f.state=change(f,copy(f.state),action); };
  for (let index=0;index<3;index++) {
    const before=current().game;
    assert.equal(before.version,undefined);
    assert.throws(()=>change(f,f.state,{stage:'call',step:'simulate',frequency:0,returnClose:false,index}),bad);
    send({stage:'call',step:'choose',index,optionId:before.pending.options[0].id});
    assert.deepEqual(current().game.events.slice(0,before.events.length),before.events);
  }
  send({stage:'finish',step:'finish'});
  send({stage:'review',step:'review',defend:1,reconsider:2});
  const finished=copy(f.state.coach);
  const {bank}=save(f,8);
  save(f,8,pick(bank),true);
  assert.deepEqual(f.state.coach,finished);
  assert.equal(current().game.calls.length,3);
  assert.equal(League.completion(f.state).week8,true);
  f.state=Reset.resetFrom(f.state,f.org,'week7').league;
  assert.deepEqual(f.state,original);
  send({stage:'pregame',step:'start',starterIds:current().starterIds});
  assert.equal(current().game.version,3);
  assert.equal(current().game.calls.length,0);
});
