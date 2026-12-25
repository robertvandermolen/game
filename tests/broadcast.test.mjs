/* Nonplayable fixtures exercise rendering and motion controls without a server. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { aspnMark, renderMediaGraphic, renderSportsCentral, bindSportsCentral } from '../site/assets/broadcast.js';

function league(sportKey = 'mens-basketball') {
  const teams = [{ id: 'student', name: 'Fictional Bay Foxes', logoId: 'foxes', primaryColor: '#173c62', secondaryColor: '#75c1eb' }, { id: 'rivals', name: 'Fictional Ridge Owls', logoId: 'owls', primaryColor: '#693051', secondaryColor: '#f4de8e' }];
  const stories = ['score', 'player', 'streak', 'matchup', 'standings', 'score'].map((type, index) => ({ id: 'story-' + index, headline: ['Foxes take the result', 'A new personal high', 'Three straight', 'The rematch awaits', 'At the top', 'Fine margins'][index], summary: 'Recorded league results provide the context.', involvesStudent: true, teamId: 'student', teamIds: ['student', 'rivals'], gameId: type === 'score' ? 'game-1' : null, playerId: type === 'player' ? 'player-1' : null, graphic: { type, teamIds: ['student', 'rivals'], playerId: type === 'player' ? 'player-1' : null, value: type === 'player' ? '26' : type === 'streak' ? '3' : null, label: type === 'player' ? 'points' : null, records: [{ teamId: 'student', wins: 2, losses: 1, draws: 0 }, { teamId: 'rivals', wins: 1, losses: 2, draws: 0 }] } }));
  return { sportKey, roster: [{ id: 'player-1', name: 'Fictional Player', position: 'G', portraitId: 'saved-portrait' }], season: { teams, games: [{ id: 'game-1', date: 'Season Day 21', homeId: 'student', awayId: 'rivals', homeScore: sportKey.includes('volleyball') ? 3 : 82, awayScore: sportKey.includes('volleyball') ? 1 : 79 }], standings: [{ teamId: 'student', wins: 4, losses: 1 }], media: { version: 1, stories, featuredIds: stories.map(story => story.id), editionLabel: 'Season Day 35', ticker: [{ id: 'ticker-final', type: 'final', label: 'Foxes 82 · Owls 79', teamIds: ['student', 'rivals'], gameId: 'game-1', storyId: null }, { id: 'ticker-story', type: 'story', label: 'A new personal high', teamIds: ['student'], gameId: null, storyId: 'story-1' }, { id: 'ticker-upcoming', type: 'upcoming', label: 'Owls at Foxes · Season Day 42', teamIds: ['rivals', 'student'], gameId: null, storyId: null }] } } };
}

class Element {
  constructor(dataset = {}) { this.dataset = dataset; this.map = new Map(); this.all = new Map(); this.events = new Map(); this.attrs = {}; this.classes = new Set(); this.classList = { toggle: (name, force) => force ? this.classes.add(name) : this.classes.delete(name) }; this.style = { values: {}, setProperty: (name, value) => { this.style.values[name] = value; } }; this.innerHTML = '<button>result</button>'; this.scrollWidth = 400; this.clientWidth = 700; this.textContent = ''; }
  querySelector(selector) { return this.map.get(selector) || null; }
  querySelectorAll(selector) { return this.all.get(selector) || []; }
  setAttribute(name, value) { this.attrs[name] = value; }
  addEventListener(name, handler) { if (!this.events.has(name)) this.events.set(name, new Set()); this.events.get(name).add(handler); }
  removeEventListener(name, handler) { this.events.get(name)?.delete(handler); }
  fire(name, event = {}) { for (const handler of [...(this.events.get(name) || [])]) handler(event); }
  contains(value) { return value === this || this.children?.includes(value); }
  insertAdjacentHTML(where, html) { assert.equal(where, 'beforeend'); this.innerHTML += html; this.scrollWidth *= 2; }
}
function controller({ reduced = false, count = 4, hasCarousel = true } = {}) {
  const root = new Element(), carousel = new Element(), ticker = new Element(), track = new Element(), pause = new Element(), next = new Element(), previous = new Element(), position = new Element(), status = new Element(), tickerTrack = new Element(), tickerPause = new Element(), first = new Element(), copy = new Element(), viewport = new Element(), palette = new Element({ broadcastPrimary: '#4d2e77' });
  const timers = new Map(); let timerId = 0;
  const window = new Element(), document = new Element(), motion = new Element(); motion.matches = reduced;
  window.matchMedia = () => motion; window.setTimeout = (fn, duration) => { assert.equal(duration, 8000); const id = ++timerId; timers.set(id, fn); return id; }; window.clearTimeout = id => timers.delete(id); document.defaultView = window; root.ownerDocument = document;
  root.map.set('[data-broadcast-carousel]', hasCarousel ? carousel : null); root.map.set('[data-sports-ticker]', ticker); root.all.set('[data-broadcast-primary]', [palette]);
  const dots = Array.from({ length: count }, (_, index) => new Element({ broadcastIndex: String(index) }));
  const controls = Array.from({ length: count }, () => new Element());
  const slides = controls.map(control => { const slide = new Element(); slide.all.set('button,a,[tabindex]', [control]); return slide; });
  for (const [selector, value] of [['[data-broadcast-track]', track], ['[data-broadcast-pause]', pause], ['[data-broadcast-position]', position], ['[data-broadcast-status]', status], ['[data-broadcast-next]', next], ['[data-broadcast-previous]', previous]]) carousel.map.set(selector, value);
  carousel.all.set('[data-broadcast-slide]', slides); carousel.all.set('[data-broadcast-index]', dots);
  const copyButton = new Element(); copy.all.set('button,a,[tabindex]', [copyButton]);
  for (const [selector, value] of [['[data-ticker-track]', tickerTrack], ['[data-ticker-pause]', tickerPause], ['[data-ticker-group]', first], ['[data-ticker-copy]', copy], ['[data-ticker-viewport]', viewport]]) ticker.map.set(selector, value);
  const selected = [], games = [], cleanup = bindSportsCentral(root, { onStory: id => selected.push(id), onGame: id => games.push(id) });
  return { root, carousel, ticker, track, pause, next, previous, position, status, tickerTrack, tickerPause, first, copy, copyButton, viewport, palette, controls, slides, dots, window, document, motion, timers, selected, games, cleanup, tick() { const [id, fn] = timers.entries().next().value; timers.delete(id); fn(); } };
}

test('original ASPN identity, one visible feature and six bounded variants use saved assets across nine sports', () => {
  assert.match(aspnMark(), /All Sports Programming Network/);
  for (const sport of ['mens-basketball', 'womens-basketball', 'mens-soccer', 'womens-soccer', 'mens-volleyball', 'womens-volleyball', 'football', 'baseball', 'softball']) {
    const data = league(sport), html = renderSportsCentral(data);
    assert.equal((html.match(/data-broadcast-slide /g) || []).length, 6);
    assert.equal((html.match(/aria-hidden="true" inert/g) || []).length, 5);
    assert.match(html, /data-player-id="player-1"/); assert.match(html, /data-logo-id="foxes"/);
    assert.match(html, /data-ticker-copy aria-hidden="true"/); assert.match(html, /data-broadcast-game="game-1"/);
    assert.doesNotMatch(html, /\sstyle=|\sonclick=|https?:\/\/|\blive game/i);
    const score = renderMediaGraphic(data, data.season.media.stories[0]);
    assert.match(score, /Final · Season Day 21/);
    if (sport.includes('volleyball')) { assert.match(score, />3<\/b>/); assert.match(score, />1<\/b>/); }
  }
  assert.equal(renderSportsCentral({}), '');
});
test('graphics use historical records, escaped facts and team fallback for unavailable portraits', () => {
  const data = league(); const story = data.season.media.stories[3];
  const html = renderMediaGraphic(data, story, { compact: true });
  assert.match(html, /data-stat-name="Team record"/); assert.match(html, /2–1/); assert.doesNotMatch(html, /4–1/); assert.match(html, /media-graphic--compact/);
  const player = data.season.media.stories[1]; data.roster = []; player.playerName = '<fictional>'; player.headline = '<unsafe>'; player.summary = '& nothing invented';
  const fallback = renderMediaGraphic(data, player);
  assert.match(fallback, /data-stat-name="Points scored"/); assert.doesNotMatch(fallback, /<canvas/); assert.match(fallback, /broadcast-player-fallback/); assert.match(fallback, /&lt;fictional&gt;/);
  const feature = renderSportsCentral(data); assert.match(feature, /&lt;unsafe&gt;/); assert.match(feature, /&amp; nothing invented/);
});
test('eight-second rotation, manual navigation and dots retain one focusable slide without auto announcements', () => {
  const c = controller(); assert.equal(c.timers.size, 1); c.tick();
  assert.equal(c.track.style.values['--broadcast-index'], '1'); assert.equal(c.status.textContent, '');
  assert.equal(c.slides[1].attrs['aria-hidden'], 'false'); assert.equal(c.controls[1].tabIndex, 0); assert.equal(c.controls[0].tabIndex, -1);
  c.previous.fire('click'); assert.equal(c.track.style.values['--broadcast-index'], '0');
  c.previous.fire('click'); assert.equal(c.track.style.values['--broadcast-index'], '3');
  c.dots[2].fire('click'); assert.equal(c.track.style.values['--broadcast-index'], '2'); assert.equal(c.dots[2].attrs['aria-pressed'], 'true');
  assert.equal(c.status.textContent, 'Featured story 3 of 4'); c.cleanup(); assert.equal(c.timers.size, 0);
});
test('hover, keyboard focus, manual pause and background visibility stop stories; ticker pauses independently', () => {
  const c = controller(); c.carousel.fire('mouseenter'); assert.equal(c.timers.size, 0); assert.equal(c.ticker.classes.has('is-paused'), false);
  c.carousel.fire('mouseleave'); assert.equal(c.timers.size, 1); c.carousel.fire('focusin'); assert.equal(c.timers.size, 0);
  c.carousel.fire('focusout', { relatedTarget: null }); c.pause.fire('click'); assert.equal(c.timers.size, 0); assert.equal(c.pause.textContent, 'Play');
  c.tickerPause.fire('click'); assert.equal(c.ticker.classes.has('is-paused'), true); c.pause.fire('click'); assert.equal(c.timers.size, 1);
  c.document.hidden = true; c.document.fire('visibilitychange'); assert.equal(c.timers.size, 0); c.document.hidden = false; c.document.fire('visibilitychange'); assert.equal(c.timers.size, 1);
  c.cleanup(); assert.equal(c.root.events.get('click').size, 0);
});
test('reduced motion stops both automatic experiences while manual controls and dynamic preferences work', () => {
  const c = controller({ reduced: true }); assert.equal(c.timers.size, 0); assert.equal(c.pause.disabled, true); assert.equal(c.tickerPause.disabled, true); assert.equal(c.ticker.classes.has('is-reduced-motion'), true);
  c.next.fire('click'); assert.equal(c.track.style.values['--broadcast-index'], '1'); assert.equal(c.timers.size, 0);
  c.motion.matches = false; c.motion.fire('change'); assert.equal(c.timers.size, 1); assert.equal(c.pause.disabled, false); c.cleanup();
});
test('ticker groups match, fill the viewport, preserve rendered logos on resize and expose only one keyboard copy', () => {
  const c = controller(); assert.ok(c.first.scrollWidth >= c.viewport.clientWidth + 150); assert.equal(c.first.innerHTML, c.copy.innerHTML); assert.equal(c.copyButton.tabIndex, -1); assert.match(c.tickerTrack.style.values['--ticker-duration'], /s$/);
  c.first.innerHTML = '<svg>approved logo</svg>'; c.first.scrollWidth = 2000; c.window.fire('resize'); assert.equal(c.copy.innerHTML, '<svg>approved logo</svg>');
  c.cleanup();
});
test('touch swipes advance horizontally, preserve vertical scrolling and route only explicit facts', () => {
  const c = controller(); const story = { dataset: { broadcastStory: 'story-2' } }; c.root.children = [story];
  c.root.fire('click', { target: { closest: selector => selector === '[data-broadcast-story]' ? story : null } }); assert.deepEqual(c.selected, ['story-2']);
  c.root.fire('click', { target: { closest: selector => selector === '[data-stat-help]' ? {} : story } });
  assert.deepEqual(c.selected, ['story-2']);
  const game = { dataset: { broadcastGame: 'game-1' } }; c.root.children.push(game); c.root.fire('click', { target: { closest: selector => selector === '[data-broadcast-game]' ? game : null } }); assert.deepEqual(c.games, ['game-1']);
  c.carousel.fire('pointerdown', { pointerType: 'touch', clientX: 170, clientY: 20 }); c.carousel.fire('pointerup', { clientX: 80, clientY: 25 }); assert.equal(c.track.style.values['--broadcast-index'], '1');
  c.carousel.fire('pointerdown', { pointerType: 'touch', clientX: 170, clientY: 20 }); c.carousel.fire('pointerup', { clientX: 160, clientY: 180 }); assert.equal(c.track.style.values['--broadcast-index'], '1');
  let prevented = false; c.root.fire('click', { target: { closest: () => story }, preventDefault() { prevented = true; } }); assert.equal(prevented, true); assert.equal(c.selected.length, 1); c.cleanup();
});
test('Press Row-only graphics receive safe palette colors without creating timers', () => {
  const c = controller({ hasCarousel: false }); assert.equal(c.palette.style.values['--broadcast-team-color'], '#4d2e77'); assert.equal(c.timers.size, 0); c.cleanup();
});
test('styles keep motion independent, seamless and reduced, with responsive single-story layouts', async () => {
  const css = await fs.readFile(new URL('../site/assets/broadcast.css', import.meta.url), 'utf8');
  assert.match(css, /translate3d\(-50%,0,0\)/); assert.match(css, /animation-play-state: paused/); assert.match(css, /prefers-reduced-motion: reduce/); assert.match(css, /@media \(max-width: 480px\)/); assert.match(css, /\.broadcast-slide \{ flex: 0 0 100%/);
});
