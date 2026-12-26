// Fictional Week 7 record, in-memory storage and mocked transport only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { setTimeout as pause } from 'node:timers/promises';
import { coachFixture } from './fixtures/coach.cjs';
import { createCoachSync } from '../site/assets/coach-sync.js';
import { validateCoach } from '../site/assets/api.js';
import '../site/assets/live-decisions.js';

const Coach = createRequire(import.meta.url)('../backend/apps_script/Coach.gs');
const { state, world, league } = coachFixture('womens-soccer', { generatorVersion: 4 });
const film = coach => coach.game.events.map(e => [e.choice, e.film, e.score, e.deltas, e.syncNonce]);
const choose = ({ coach: { game } }) => ({ stage: 'call', step: 'choose', index: game.calls.length,
  eventIndex: game.events.length, optionId: game.pending.options[0].id });
async function until(done) {
  for (let i = 0; i < 300 && !done(); i++) await pause(5);
  assert.ok(done(), 'expected sync transition');
}

function fixture(t) {
  const disk = new Map(), browser = Object.assign(new EventTarget(), {
    navigator: { onLine: true }, localStorage: {
      getItem: k => disk.get(k) ?? null, setItem: (k,v) => disk.set(k,v), removeItem: k => disk.delete(k)
    }
  });
  let server;
  function reset() {
    server = structuredClone(state);
    Coach.apply(world, server, { stage: 'pregame', step: 'start', starterIds: server.gameDay.starterIds });
  }
  reset();
  const read = () => ({ gameId: 'fictional', league: {
    coach: validateCoach(Coach.project(world, server), league.sportKey, league.roster)
  } });
  const requests = [], posts = [];
  const commit = body => {
    requests.push(structuredClone(body));
    Coach.apply(world, server, body);
    return read();
  };
  const session = { saveCoach: commit, refresh: read };
  function open() {
    const sync = createCoachSync({ session, record: read(), browser, redraw() {}, reload() {},
      post: () => posts.push(read().league.coach.stage) });
    t.after(() => sync?.dispose());
    return sync;
  }
  const entries = () => JSON.parse([...disk.values()][0] || '[]');
  return { open, browser, disk, entries, session, requests, posts, read, commit, reset };
}

test('a held response confirms only the submitted plays while more calls continue', async t => {
  const f = fixture(t), s = f.open();
  let release;
  f.session.saveCoach = body => new Promise(resolve => { release = () => resolve(f.commit(body)); });
  assert.ok(s.play(choose(s)));
  s.flush();
  await until(() => s.writing);
  assert.ok(s.play(choose(s)));
  const local = film(s.coach), entries = f.entries();
  assert.equal(s.status.count, 2);
  assert.deepEqual(Object.keys(entries[0]).sort(), ['action','nonce']);
  f.session.saveCoach = f.commit;
  release();
  await until(() => !s.writing);
  assert.deepEqual(f.requests[0].entries, entries.slice(0, 1));
  assert.deepEqual(f.entries(), entries.slice(1));
  assert.deepEqual(film(s.coach), local);
  assert.equal(s.status.count, 1);
  s.flush();
  await until(() => !s.pending);
  assert.deepEqual(f.requests[1].entries, entries.slice(1));
  assert.deepEqual(film(f.read().league.coach), local);
  assert.equal(s.status.state, 'saved');
  assert.equal(f.disk.size, 0);
});

test('offline refresh restores every choice and skips a committed prefix by nonce', async t => {
  const f = fixture(t);
  f.browser.navigator.onLine = false;
  const s = f.open();
  for (let i = 0; i < 3; i++) assert.ok(s.play(choose(s)));
  const local = film(s.coach), entries = f.entries();
  assert.equal(s.status.state, 'offline');
  s.dispose();
  const offline = f.open();
  await until(() => !offline.loading);
  assert.deepEqual(film(offline.coach), local);
  assert.equal(f.requests.length, 0);
  offline.dispose();
  f.commit({ stage: 'call', step: 'batch', syncId: s.id, entries: entries.slice(0, 2) });
  const restored = f.open();
  await until(() => !restored.loading);
  assert.deepEqual(film(restored.coach), local);
  assert.deepEqual(f.entries(), entries.slice(2));
  f.browser.navigator.onLine = true;
  f.browser.dispatchEvent(new Event('online'));
  await until(() => !restored.pending);
  assert.equal(f.requests.length, 2);
  assert.deepEqual(film(f.read().league.coach), local);
});

test('a lost confirmation retries the same receipt before posting the final once', async t => {
  const f = fixture(t), s = f.open();
  let saved, retries = 0;
  f.session.saveCoach = body => {
    saved = f.commit(body);
    f.session.hasPendingSave = true;
    throw Object.assign(new Error('Interrupted'), { uncertain: true });
  };
  f.session.retry = () => { retries++; return saved; };
  for (let i = 0; i < 8; i++) assert.ok(s.play(choose(s)));
  assert.ok(s.play({ stage: 'call', step: 'delegate', index: 8, eventIndex: 8,
    scope: 'game', frequency: 0, returnClose: false, plan: 0, watch: false }));
  const local = film(s.coach);
  assert.equal(s.status.count, local.length);
  assert.ok(local.length > 9);
  s.finish();
  s.finish();
  await until(() => s.status.canRetry);
  assert.deepEqual(f.posts, []);
  assert.equal(s.status.count, local.length);
  s.retry();
  await until(() => f.posts.length > 0);
  s.finish();
  assert.deepEqual(f.posts, ['finish']);
  assert.equal(retries, 1);
  assert.equal(f.requests.length, 1);
  assert.deepEqual(film(s.coach), local);
  assert.equal(s.pending, false);
});

test('another tab owns its queue, and a reset starts a separate recording', t => {
  const f = fixture(t), a = f.open(), b = f.open();
  assert.ok(a.play(choose(a)));
  const saved = f.entries();
  assert.equal(b.play(choose(b)), false);
  assert.equal(b.status.state, 'conflict');
  b.discard();
  assert.deepEqual(f.entries(), saved);
  f.reset();
  const fresh = f.open();
  assert.notEqual(fresh.id, a.id);
  assert.equal(fresh.coach.game.events.length, 0);
  assert.equal(fresh.pending, false);
  assert.deepEqual(f.entries(), saved);
});

test('unavailable storage falls back before play and a later write failure preserves the last call', t => {
  const f = fixture(t), s = f.open();
  assert.ok(s.play(choose(s)));
  const before = film(s.coach);
  f.browser.localStorage.setItem = () => { throw Error('Full'); };
  assert.equal(s.play(choose(s)), false);
  assert.equal(s.status.state, 'error');
  assert.deepEqual(film(s.coach), before);
  assert.equal(f.entries().length, 1);
  f.browser.localStorage.getItem = () => { throw Error('Unavailable'); };
  assert.equal(f.open(), null);
});

for (const same of [true, false]) {
  test('a version conflict refresh ' + (same ? 'resumes after a matching prefix' : 'rejects a competing play'), async t => {
    const f = fixture(t), s = f.open();
    for (let i = 0; i < 2; i++) assert.ok(s.play(choose(s)));
    const local = film(s.coach), entries = f.entries();
    let refreshed = 0;
    f.session.refresh = () => { refreshed++; return f.read(); };
    f.session.saveCoach = body => {
      const first = structuredClone(body.entries[0]);
      if (!same) first.nonce = first.nonce.replace(/^./, c => c === '0' ? '1' : '0');
      f.commit({ ...body, entries: [first] });
      throw Object.assign(new Error('Version changed'), { code: 'CONFLICT' });
    };
    s.flush();
    await until(() => refreshed === 1 && !s.writing);
    assert.deepEqual(film(s.coach), local);
    if (same) {
      assert.deepEqual(f.entries(), entries.slice(1));
      f.session.saveCoach = f.commit;
      s.flush();
      await until(() => !s.pending);
      assert.deepEqual(f.requests[1].entries, entries.slice(1));
      assert.deepEqual(film(f.read().league.coach), local);
    } else {
      assert.equal(s.status.state, 'conflict');
      assert.equal(s.play(choose(s)), false);
      assert.deepEqual(f.entries(), entries);
    }
  });
}
