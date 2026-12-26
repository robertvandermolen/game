// Nonplayable Week 7 fixtures. All players, games and storage rows are fictional.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import { runInNewContext } from 'node:vm';
import { validateCoach, validateSeason, validateGameDay, validatePoll } from '../site/assets/api.js';
import { coachFixture, sports } from './fixtures/coach.cjs';
import { save, pick } from './fixtures/meetings.cjs';
const require = createRequire(import.meta.url);
const League = require('../backend/apps_script/League.gs');
const Coach = require('../backend/apps_script/Coach.gs');
const Engine = require('../backend/apps_script/Continuous.gs');
const Season = require('../backend/apps_script/Season.gs');
const Reset = require('../backend/apps_script/WeekReset.gs');
const Film = require('../site/assets/live-film.js');
const clone = x => JSON.parse(JSON.stringify(x));
const bad = { code: 'VALIDATION' };
const finish = { stage: 'finish', step: 'finish' };
const action = (g, change) => ({ stage: 'call', index: g.calls.length, eventIndex: g.tape.length, ...change });
const choose = (g, i = 0, fields = {}) => action(g, { step: 'choose', optionId: g.pending.options[i].id, ...fields });
const delegate = (g, fields = {}) => action(g, { step: 'delegate', scope: 'game', plan: 0, watch: false,
  frequency: 0, returnClose: false, ...fields });
const submit = (f, change) => { f.state = League.apply(f.state, f.org, { type: 'coach', change }); };
const validate = (f, raw) => validateCoach(raw, f.league.sportKey, f.league.roster);
function read(f) {
  const prior = JSON.stringify(f.state);
  const raw = League.projectCoach(f.state, f.league);
  assert.doesNotMatch(JSON.stringify(raw), /"(?:seed|cursor|session|random|philosophies|requestId|codeHash)":/);
  assert.equal(JSON.stringify(f.state), prior);
  return validate(f, raw);
}

// Run the production row codec with local binary primitives. No spreadsheet or transport.
const adapter = { Utilities: {
  DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
  computeDigest: (name, text) => [...createHash(name).update(text).digest()],
  newBlob: bytes => ({ getBytes: () => Buffer.from(bytes), getDataAsString: () => Buffer.from(bytes).toString('utf8') }),
  gzip(blob) { return this.newBlob(gzipSync(blob.getBytes())); },
  ungzip(blob) { return this.newBlob(gunzipSync(blob.getBytes())); },
  base64EncodeWebSafe: bytes => bytes.toString('base64url'),
  base64DecodeWebSafe: value => Buffer.from(value, 'base64url')
} };
runInNewContext(readFileSync(require.resolve('../backend/apps_script/Code.gs'), 'utf8'), adapter);
function reopen(f) {
  const state = { league: f.state };
  const row = adapter.gameCells_({ gameId: 'fixture', codeHash: 'fictional-hash', enabled: true, state }, ['reserved'], 6);
  assert.equal(row[4], 'reserved');
  assert.ok(row.every(cell => String(cell).length < 49000));
  assert.equal(JSON.parse(row[3]).format, 'sm400-segments-v2');
  const restored = clone(adapter.readGameState_(row));
  assert.deepEqual(restored, clone(state));
  f.state = League.validate(restored.league, f.org);
}

// The only source for these replays is the public response. Exhaust each recorded
// sample array exactly, checking both the visual transition and the official result.
function replay(view) {
  const { game } = view, before = JSON.stringify(view);
  const f = Film.open({ ...view, usageAdjustment: view.plan?.applies ? view.plan : null });
  f.replay(game.opening, read => {
    f.start(read);
    f.stop();
    if (f.s.scene.ceremony) { f.run(0, read); f.stop(); }
  })();
  const forecasts = c => {
    const scene = f.s.scene;
    assert.equal(c.metric, scene.metric);
    assert.deepEqual(c.options.map(o => o.label), scene.choices.map(o => o.name));
    for (const [i, o] of c.options.entries()) {
      const shown = scene.choices[i];
      if (shown.display) assert.equal(o.display, shown.display);
      else assert.equal(o.chance, shown.p);
      for (const key of ['win', 'draw']) {
        const mean = o.branches.reduce((sum, branch) => sum + branch.chance * branch[key], 0);
        assert.ok(Math.abs(mean - o[key]) <= 1.1e-6);
      }
      assert.ok(o.win + o.draw <= 1.000001);
    }
  };
  for (const [j, e] of game.events.entries()) {
    assert.equal(f.s.mode, 'turn');
    assert.deepEqual(f.s.board.slice(0, 2), e.scoreBefore);
    f.aim(e.aim);
    assert.deepEqual(f.active(), e.active);
    assert.equal(f.s.scene.choices[e.choice].name, e.title);
    if (e.automatic) {
      assert.equal(e.callIndex, null);
      assert.ok(e.plan);
    } else {
      const c = game.calls[e.callIndex];
      assert.equal(c.eventIndex, j);
      assert.equal(c.selection, c.options[e.choice].id);
      assert.equal(c.afterWin, e.win);
      assert.equal(c.afterDraw, e.draw);
      assert.equal(c.outcome, e.outcome);
      forecasts(c);
    }
    f.replay(e.film, read => { f.run(e.choice, read); f.stop(); })();
    assert.deepEqual(f.s.shots, e.kinds);
    assert.deepEqual(f.s.board.slice(0, 2), e.score);
    assert.deepEqual(f.deltas(), e.deltas);
  }
  assert.equal(f.s.mode, game.finished ? 'end' : 'turn');
  if (game.pending) forecasts(game.pending);
  assert.equal(JSON.stringify(view), before);
}

function checkFinal(f, view, initial) {
  assert.equal(view.stage, 'finish');
  assert.deepEqual(f.state.poll, initial.poll);
  assert.deepEqual(f.state.gameDay, initial.gameDay);
  const previous = League.projectPoll(initial, f.league);
  submit(f, finish);
  assert.throws(() => submit(f, finish), bad);
  assert.equal(League.completion(f.state).week7, false);
  const season = validateSeason(Season.project(initial.season, f.league));
  const poll = validatePoll(League.projectPoll(f.state, f.league), view.sportKey, season);
  const day = validateGameDay(League.projectGameDay(f.state, f.league), poll, f.league.roster);
  assert.deepEqual(day.history.slice(0, 2), League.projectGameDay(initial, f.league).history);
  assert.deepEqual(poll.editions.slice(0, 4), previous.editions);
  assert.equal(poll.editions.at(-1).checkpoint, 'coach');
  assert.equal(poll.completedGames, 10);
  const matches = poll.games.filter(g => g.id === view.gameId);
  assert.equal(matches.length, 1);
  const [final] = matches;
  assert.equal(final.homeId, view.teams[view.home].id);
  assert.equal(final.awayId, view.teams[1 - view.home].id);
  assert.deepEqual([final.homeScore, final.awayScore], [view.game.score[view.home], view.game.score[1 - view.home]]);
  assert.ok(poll.media.stories.some(s => s.gameId === view.gameId));
  for (const [side, team] of view.teams.entries()) {
    const box = final.boxScores.find(b => b.teamId === team.id);
    const ids = box.players.filter(p => p.starter).map(p => p.playerId);
    assert.deepEqual(ids.sort(), [...view.starters[side]].sort());
    const counts = {};
    for (const e of view.game.events) for (const [i, id, delta] of e.deltas) {
      if (side !== i) continue;
      const row = counts[id] ||= {};
      for (const [key, n] of Object.entries(delta)) row[key] = (row[key] || 0) + n;
    }
    for (const p of box.players) {
      const observed = counts[p.playerId];
      assert.equal(p.participated, !!observed);
      if (observed) for (const [key, n] of Object.entries(observed)) {
        assert.equal(p.stats[key], n, team.id + ' ' + p.playerId + ' ' + key);
      }
    }
  }
}

function checkReview(f, view, initial) {
  const { calls } = view.game, defend = calls.length - 1;
  // A receive/defer or penalty ruling can be a fixed result instead of an odds card.
  const fixed = calls.findIndex((c, i) => i !== defend && c.options.some(o => o.display));
  const reconsider = fixed < 0 ? 0 : fixed;
  const review = { stage: 'review', step: 'review', defend, reconsider };
  for (const index of [defend, -1, calls.length]) assert.throws(() => submit(f, { ...review, reconsider: index }), bad);
  assert.throws(() => submit(f, review), bad);
  // New recordings go through scheduling. Preserve the full legacy board
  // check below by reopening the equivalent previously saved v3 review.
  const current = {...f, state:clone(f.state)};
  const film = read(current).film;
  assert.equal(film.clips.length, 3);
  assert.equal(new Set(film.clips.map(c => c.skill)).size, 3);
  const chosen = film.clips.find(c => c.owner === 'staff') || film.clips[0];
  assert.equal(chosen.owner, view.game.automaticCount ? 'staff' : 'student');
  submit(current, require('./fixtures/film.cjs').practice(film, chosen, 1));
  const practice = read(current);
  assert.equal(practice.review.minutes, 30);
  assert.equal(practice.review.clipId, chosen.id);
  assert.equal(practice.review.emphasisId, chosen.emphases[1].id);
  assert.deepEqual(practice.game, view.game);
  const report = save(current, 8);
  save(current, 8, pick(report.bank), true);
  reopen(current);
  assert.equal(League.completion(current.state).week8, true);
  assert.deepEqual(read(current), practice);
  assert.deepEqual(Reset.resetFrom(current.state, current.org, 'week7').league, initial);
  delete f.state.coach.film;
  f.state.coach.review = {defend,reconsider};
  f.state = League.validate(f.state, f.org);
  assert.equal(League.completion(f.state).week7, true);
  assert.equal(League.completion(f.state).week8, false);
  const { bank } = save(f, 8);
  for (const key of ['defend', 'reconsider']) {
    const c = calls[review[key]], group = bank.groups.find(g => g.key === key);
    assert.ok(group.options.length);
    for (const o of group.options) {
      assert.deepEqual(o.panel.prep[0].replay, { gameId: view.gameId, eventIndex: c.eventIndex });
    }
    const facts = bank.sources[key + 'Facts'];
    assert.deepEqual(facts.rows.map(row => row[0]), c.options.map(o => o.label));
    assert.ok(bank.sources[key + 'Stage'].rows.at(-1)[0].includes(c.outcome));
    assert.equal(bank.sources[key + 'Risks'].rows.length, c.options.flatMap(o => o.branches).length);
    assert.doesNotMatch(JSON.stringify(group), /undefined|NaN/);
  }
  save(f, 8, pick(bank), true);
  reopen(f);
  assert.equal(League.completion(f.state).week8, true);
  const complete = read(f);
  assert.equal(complete.stage, 'complete');
  assert.deepEqual(complete.review, { defend, reconsider });
  assert.deepEqual(complete.game, view.game);
  assert.deepEqual(Reset.resetFrom(f.state, f.org, 'week7').league, initial);
}

function started(sport) {
  const f = coachFixture(sport, { generatorVersion: 4 }), initial = clone(f.state);
  const pre = read(f);
  assert.equal(pre.stage, 'pregame');
  const start = { stage: 'pregame', step: 'start', starterIds: pre.starterIds };
  submit(f, start);
  assert.throws(() => submit(f, start), bad);
  const opening = read(f);
  assert.equal(opening.game.version, 3);
  assert.equal(opening.game.returnClose, true);
  assert.equal(opening.game.events.length, 0);
  assert.equal(opening.game.calls.length, 0);
  assert.deepEqual(opening.game.score, [0, 0]);
  for (const field of ['teams', 'home', 'gameId', 'win', 'draw', 'plan', 'starters']) {
    assert.deepEqual(opening[field], pre[field]);
  }
  replay(opening);
  return { f, initial, opening };
}

for (const sport of sports) {
  test(sport + ' · call every play, restore a partial save, replay and post one final through Board Meeting 2', () => {
    const { f, initial, opening } = started(sport);
    const game = () => f.state.coach.game;
    const pitch = sport === 'baseball' || sport === 'softball';
    for (const invalid of [finish, delegate(game()), delegate(game(), { scope: 'period' }),
      choose(game(), 0, { aim: [0, 0] }), choose(game(), 0, { score: [100, 0] }),
      choose(game(), 0, { optionId: 'unknown' }), choose(game(), 0, { eventIndex: 1 })]) {
      assert.throws(() => Coach.apply(f.world, f.state, invalid), bad);
    }
    assert.deepEqual(read(f), opening);
    while (!game().finished) {
      const i = game().calls.length;
      assert.equal(game().tape.length, i);
      assert.ok(i < 16000);
      const aim = pitch && !i ? { aim: [377, 473] } : {};
      const change = choose(game(), i % game().pending.options.length, aim);
      if (i === 8) {
        const before = read(f), alternate = clone(f.state);
        assert.equal(before.stage, 'call');
        replay(before);
        reopen(f);
        assert.deepEqual(read(f), before);
        submit(f, change);
        Coach.apply(f.world, alternate, change);
        assert.deepEqual(f.state.coach, alternate.coach);
        assert.throws(() => submit(f, change), bad);
        const delta = Coach.delta(f.world, f.state, i, i);
        assert.equal(delta.game.events.length, 1);
        assert.equal(delta.game.calls.length, 1);
        const merged = { ...before, stage: delta.stage, game: { ...delta.game,
          calls: before.game.calls.concat(delta.game.calls), events: before.game.events.concat(delta.game.events) } };
        assert.deepEqual(validate(f, merged), read(f));
      } else {
        Coach.apply(f.world, f.state, change);
      }
      assert.equal(game().calls.length, i + 1);
      assert.equal(game().automaticCount, 0);
      if (aim.aim) assert.deepEqual(game().tape[0].aim, aim.aim);
    }
    const view = read(f);
    assert.ok(view.game.calls.length > 8);
    replay(view);
    checkFinal(f, view, initial);
    checkReview(f, view, initial);
  });

  test(sport + ' · short assignment, watched batches, skipped batch and manual takeover', () => {
    const { f, initial } = started(sport);
    const game = () => f.state.coach.game;
    submit(f, delegate(game(), { scope: 'unit', plan: 1, returnClose: true }));
    const n = game().tape.length;
    assert.ok(n > 0);
    assert.equal(game().automaticCount, n);
    assert.equal(game().calls.length, 0);
    for (let i = 0; i < 8; i++) {
      assert.throws(() => Coach.apply(f.world, f.state, delegate(game())), bad);
      Coach.apply(f.world, f.state, choose(game()));
    }
    const checkpoint = clone(f.state);
    for (const frequency of [25, 50, 75, 100]) {
      const branch = clone(checkpoint);
      Coach.apply(f.world, branch, delegate(game(), { frequency, plan: 1 }));
      const active = branch.coach.game;
      assert.equal(active.frequency, frequency);
      assert.equal(active.calls.length, 8);
      assert.equal(active.finished, false);
      if (frequency === 100) assert.deepEqual(active.tape, game().tape);
      else assert.equal(active.policy.plan, 1);
      Coach.apply(f.world, branch, choose(active, 0, { manual: true }));
      assert.equal(branch.coach.game.policy, null);
      assert.equal(branch.coach.game.tape.length, active.tape.length + 1);
      assert.equal(branch.coach.game.calls.length, 9);
    }
    for (const change of [delegate(game(), { frequency: 42 }), delegate(game(), { plan: 3 }),
      delegate(game(), { scope: 'half' }), delegate(game(), { watch: 1 })]) {
      assert.throws(() => Coach.apply(f.world, f.state, change), bad);
    }
    submit(f, delegate(game()));
    const view = read(f);
    assert.ok(view.game.finished);
    assert.equal(view.game.calls.length, 8);
    assert.equal(view.game.automaticCount, view.game.events.length - 8);
    let watched = checkpoint.coach.game;
    while (!watched.finished) {
      Coach.apply(f.world, checkpoint, delegate(watched, { watch: true }));
      const next = checkpoint.coach.game;
      assert.ok(next.tape.length > watched.tape.length && next.tape.length <= game().tape.length);
      assert.equal(next.resume, !next.finished);
      watched = next;
    }
    for (const key of ['tape', 'score', 'details', 'calls', 'automaticCount']) {
      assert.deepEqual(watched[key], game()[key], key);
    }
    replay(view);
    checkFinal(f, view, initial);
    checkReview(f, view, initial);
  });

  test(sport + ' · a close-game return pauses before the decision, and repeated short stretches protect all eight calls', () => {
    const { opening } = started(sport);
    const seed = [2, 2, 0, 2, 0, 0, 0, 1, 2][sports.indexOf(sport)];
    const input = { ...opening, seed: 'close-' + seed, usageAdjustment: opening.plan };
    let g = Engine.start(input);
    g = Engine.apply(input, g, delegate(g, { scope: 'unit', returnClose: true }));
    for (let i = 0; i < 8; i++) g = Engine.apply(input, g, choose(g));
    const paused = Engine.apply(input, g, delegate(g, { returnClose: true }));
    assert.ok(paused.pending?.closeReturn && paused.reason);
    assert.equal(paused.calls.length, 8);
    const played = Engine.apply(input, paused, choose(paused));
    assert.equal(played.calls[8].eventIndex, paused.tape.length);
    assert.equal(played.calls[8].closeReturn, true);
    const direct = Engine.apply(input, g, delegate(g));
    const resumed = Engine.apply(input, paused, delegate(paused));
    assert.ok(direct.finished && resumed.finished);
    assert.deepEqual(resumed.tape, direct.tape);

    const locked = { ...input, seed: 'minimum' + sport };
    g = Engine.start(locked);
    while (g.calls.length < 8) {
      assert.ok(!g.finished && g.tape.length < 16000);
      try {
        g = Engine.apply(locked, g, delegate(g, { scope: 'unit' }));
      } catch (error) {
        assert.equal(error.code, 'VALIDATION');
        assert.match(error.message, /handoff/);
        g = Engine.apply(locked, g, choose(g));
      }
    }
    assert.ok(g.automaticCount > 0);
    if (!g.finished) g = Engine.apply(locked, g, delegate(g));
    assert.ok(g.finished);
    assert.equal(g.calls.length, 8);
    Engine.validate(locked, g);
  });
}
