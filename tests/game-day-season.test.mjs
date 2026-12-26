// Recorded, fictional fixtures only. No transport or playable environment.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { validatePoll, validateSeason } from '../site/assets/api.js';
import { currentLeague, renderPlayerSeason, renderSeasonHome, renderSeasonResults } from '../site/assets/season.js';
import { renderPressRow } from '../site/assets/press-row.js';
const require = createRequire(import.meta.url);
const Season = require('../backend/apps_script/Season.gs');
const News = require('../backend/apps_script/News.gs');
const Poll = require('../backend/apps_script/Poll.gs');
const Day = require('../backend/apps_script/GameDay.gs');
const Rank = require('../site/assets/rankings.js');
const { fixture, sports } = require('./fixtures/board.cjs');

function reserves(league, ids) {
  const used = new Set(ids);
  return ids.map(id => {
    const player = league.roster.find(p => p.id === id);
    const alternative = league.roster.find(p => p.position === player.position && !used.has(p.id));
    if (!alternative) return id;
    used.add(alternative.id);
    return alternative.id;
  });
}
const rejection = e => e.leagueCode === 'VALIDATION';

for (const sport of sports) test(sport + ' saves game-specific starters and reports only observed upsets and movements', () => {
  const { league, state } = fixture(sport), world = { ...league, season: state.season };
  const season = validateSeason(Season.project(world.season, world));
  const opening = Poll.advance(world, null, 'opening');
  const next = { poll: Poll.save(world, opening, opening.teamIds, 'student:record', true) };
  Day.apply(world, next, { stage: 'prepare', step: 'prepare' });
  const legacy = structuredClone(next.poll.segments), original = structuredClone(world.season);
  const fixed = original.starters[0], changed = reserves(league, fixed);
  assert.notDeepEqual(changed, fixed);
  assert.ok(Season.validStarters(world, changed));
  for (const bad of [changed.slice(1), [changed[1], ...changed.slice(1)], [changed[1], changed[0], ...changed.slice(2)],
    ['not-on-roster', ...changed.slice(1)], null]) {
    assert.equal(Season.validStarters(world, bad), false);
    assert.throws(() => Season.playSegment(world, legacy, 11, bad), rejection);
  }
  const control = Season.playSegment(world, legacy, 11, fixed);
  // A single final can legitimately stay the same. Across independent game
  // contexts a new lineup must be capable of changing the actual score.
  const changesScore = Array.from({ length: 20 }, (_, i) => i).some(i => {
    const game = starters => Season.simulateGame({ sportKey: sport, engineVersion: 2, gameIndex: 7,
      seed: 'fictional-score-' + i, home: { roster: league.roster, starters },
      away: { roster: league.opponents[0].roster, starters: original.starters[1] } });
    const a = game(fixed), b = game(changed);
    return a.homeScore !== b.homeScore || a.awayScore !== b.awayScore;
  });
  assert.ok(changesScore);
  const p = Day.project(world, next.poll, next.gameDay).predictions[0];
  const upsetId = p.picks.poll === p.homeId ? p.awayId : p.homeId;
  Day.apply(world, next, { stage: 'first', step: 'simulate', starterIds: changed, upsetId });
  const first = next.poll.segments.at(-1);
  assert.equal(first.engineVersion, 2);
  assert.deepEqual(first, Season.playSegment(world, legacy, 11, changed));
  assert.notDeepEqual(first.games[0], control.games[0]);
  assert.deepEqual(first.games[1], control.games[1], 'A lineup change cannot affect an unrelated fixture');
  const firstEdition = Poll.project(world, next.poll, next.gameDay.history).media.stories.filter(s => s.eventId.startsWith('event-day-'));
  assert.equal(firstEdition.filter(s => s.category === 'gamePick').length, 1);
  assert.ok(!firstEdition.some(s => s.category === 'gameForecast'));
  const formula = { ...Rank.defaults(sport), name: 'The Woods Index' };
  Day.apply(world, next, { stage: 'lab', step: 'lock', formula });
  Day.apply(world, next, { stage: 'second', step: 'simulate', starterIds: fixed });
  assert.equal(Day.complete(next.gameDay, next.poll), true);
  assert.equal(Day.project(world, next.poll, next.gameDay).stage, 'complete');
  assert.equal(next.gameDay.version, 2);
  assert.equal(next.gameDay.reviewed, undefined);
  assert.deepEqual(next.poll.ballot, next.poll.editions[0].ballot);
  assert.deepEqual(next.poll.editions.at(-1).votes[0].order, next.poll.ballot.order);
  assert.throws(() => Day.apply(world, next, { stage: 'results', step: 'review' }), rejection);
  assert.throws(() => Day.apply(world, next, { stage: 'ballot', step: 'ballot', order: opening.teamIds, evidenceId: 'student:record', confirmed: true }), rejection);
  Day.validate(world, next.poll, next.gameDay);
  Poll.validate(next.poll, world);
  assert.deepEqual(legacy, next.poll.segments.slice(0, 2));
  assert.deepEqual(world.season, original);
  for (const alter of [part => { part.starterIds[0] = 'not-on-roster'; }, part => { part.engineVersion = 1; },
    part => { delete part.starterIds; }]) {
    const damaged = structuredClone(next.poll.segments);
    alter(damaged[2]);
    assert.throws(() => Season.validateSegments(damaged, world), rejection);
  }
  const snapshot = structuredClone(next);
  const full = Poll.project(world, next.poll, next.gameDay.history);
  const poll = validatePoll(full, sport, season);
  const gameDay = Day.project(world, next.poll, next.gameDay);
  const merged = currentLeague({ ...league, season, poll, gameDay });
  const { games } = merged.season;
  assert.equal(games.length, 24);
  assert.equal(merged.season.completedGames, 9);
  assert.deepEqual(merged.season.players, season.players);
  assert.deepEqual(merged.season.players.map(p => p.logs.length), season.players.map(() => 5));
  const boxes = games.flatMap(g => g.boxScores.filter(b => b.teamId === 'student'));
  for (const [i, box] of boxes.entries()) {
    const ids = i === 7 ? changed : fixed;
    assert.deepEqual(box.players.filter(p => p.starter).map(p => p.playerId).sort(), [...ids].sort());
    if (i < 7) continue;
    assert.ok(box.players.some(p => p.participated && !p.starter));
    assert.ok(box.players.every(p => !p.starter || p.participated));
    if (['baseball', 'softball'].includes(sport)) {
      const firstPitcher = box.players.find(p => p.starter && p.position === 'P');
      assert.ok(firstPitcher.stats.outs >= 12);
    }
    for (const [key, total] of Object.entries(box.totals)) {
      assert.equal(total, box.players.reduce((n, p) => n + (p.stats[key] || 0), 0));
    }
  }
  const home = renderSeasonHome(merged);
  assert.match(home, /Player totals · Through round 12/);
  assert.doesNotMatch(home, /undefined|NaN/);
  const playerId = changed.find(id => !fixed.includes(id));
  const log = renderPlayerSeason(merged, playerId);
  assert.match(log, /Season total/);
  assert.match(log, /Opening five · Week 3 analysis/);
  for (const g of games.filter(g => g.round > 10 && [g.homeId, g.awayId].includes('student'))) {
    assert.ok(log.includes(g.date));
    assert.ok(log.includes('data-season-game="' + g.id + '"'));
    assert.ok(renderSeasonResults(merged, g.id).includes(g.date));
  }
  const { media } = poll, stories = media.stories.filter(s => s.eventId.startsWith('event-day-'));
  const byCategory = category => stories.filter(s => s.category === category);
  assert.deepEqual(stories.filter(s => s.round === 11), firstEdition);
  assert.equal(byCategory('gameForecast').length, 1);
  assert.ok(byCategory('gameForecast')[0].post.includes(formula.name) || !Rank.compare([gameDay.history[1].score]).winners.length);
  assert.ok(media.ticker.some(item => item.storyId?.startsWith('event-day-')));
  assert.ok(media.featuredIds.some(id => id.startsWith('event-day-')));
  assert.equal(new Set(media.featuredIds).size, media.featuredIds.length);
  assert.ok(media.featuredIds.every(id => media.stories.some(s => s.id === id)));
  assert.match(renderPressRow(merged), /data-route="game-day"/);
  for (const story of stories) {
    assert.equal(story.date, 'Season Day ' + story.round * 7);
    const day = gameDay.history.find(item => item.round === story.round);
    assert.ok(day);
    for (const record of story.graphic.records) {
      const r = day.after.teams.find(t => t.teamId === record.teamId);
      for (const key of ['wins', 'losses', 'draws']) assert.equal(record[key], r[key]);
    }
    if (!story.gameId) continue;
    const g = day.score.games.find(item => item.id === story.gameId);
    assert.ok(g);
    assert.ok(story.post.includes(String(g.homeScore)) && story.post.includes(String(g.awayScore)));
    const id = story.teamId;
    if (story.category === 'gamePick') {
      assert.equal(id, upsetId);
      assert.equal(story.headline.includes('called the upset'), g.winnerId === id);
    }
    if (story.category === 'pollUpset' || story.category === 'eloUpset') {
      const pick = story.category === 'pollUpset' ? g.picks.poll : g.picks.elo;
      assert.equal(g.winnerId, id);
      assert.ok(pick && id !== pick);
    }
    if (story.category === 'eloSwing') {
      assert.equal(g.winnerId, id);
      const value = snap => snap.teams.find(t => t.teamId === id).elo;
      assert.equal(story.graphic.value, '+' + (value(day.after) - value(day.before)).toFixed(1));
    }
  }
  assert.doesNotMatch(JSON.stringify(stories), /undefined|NaN|private|seed|votes|unranked|injur|controvers|guarantee/i);
  assert.deepEqual(next, snapshot);
});

test('future managed rounds retain starter histories, bound display size and keep ticker references intact', () => {
  const { league, state } = fixture('womens-soccer');
  const world = { ...league, season: state.season }, ids = state.season.starters[0];
  const opening = Poll.advance(world, null, 'opening');
  const poll = Poll.advance(world, Poll.save(world, opening, opening.teamIds, 'student:record', true), 'nightOff');
  const history = [], parts = poll.segments.slice();
  const formula = { ...Rank.defaults(world.sportKey), name: 'The Woods Index' };
  let view = Season.extendedHistory(world, parts);
  for (let round = 11; round <= 30; round++) {
    const before = Rank.snapshot(view, poll.editions, round - 1, Poll);
    const predictions = Rank.predict(before, view.schedule, formula);
    const starterIds = round % 2 ? ids : reserves(world, ids);
    parts.push(Season.playSegment(world, parts, round, starterIds));
    view = Season.extendedHistory(world, parts);
    history.push({ round, before, predictions, starterIds, formula, upsetId: null,
      after: Rank.snapshot(view, poll.editions, round, Poll), score: Rank.score(predictions, view.games) });
    const student = view.games.find(g => g.round === round && [g.homeId, g.awayId].includes('student'));
    if (student) {
      const starters = student.boxScores.find(b => b.teamId === 'student').players.filter(p => p.starter);
      assert.deepEqual(starters.map(p => p.playerId).sort(), [...starterIds].sort());
    }
  }
  Season.validateSegments(parts, world);
  assert.equal(view.completedGames, 24);
  view.standings = Poll.standings(view.teams, view.games, world.sportKey);
  const media = News.gameDayEdition(view, history, poll.editions);
  assert.ok(media.stories.length <= 80);
  assert.ok(media.stories.some(s => s.round === 30 && s.category === 'gameForecast'));
  const storyIds = new Set(media.stories.map(s => s.id));
  assert.ok(media.ticker.every(item => !item.storyId || storyIds.has(item.storyId)));
  assert.ok(media.featuredIds.every(id => storyIds.has(id)));
  assert.equal(history.length, 20);
});
