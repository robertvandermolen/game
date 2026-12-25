import { statTerm } from './stat-help.js?v=20261225-analytics';
import { escapeText as esc } from './athletic-type.js?v=20261221-week2';

const color = value => /^#[a-f\d]{6}$/i.test(value || '') ? value : '#173c62';
const number = value => Number.isFinite(value) ? new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(value) : '—';
const recordLabel = row => `${row.wins}–${row.losses}${row.draws ? '–' + row.draws : ''}`;
const teamFor = (season, id) => season?.teams?.find(team => team.id === id);

/** Original geometric four-letter mark, without an external font or image. */
export function aspnMark({ compact = false } = {}) {
  return '<span class="aspn-mark' + (compact ? ' aspn-mark--compact' : '') + '" role="img" aria-label="ASPN, All Sports Programming Network"><svg viewBox="0 0 142 46" aria-hidden="true" focusable="false"><path class="aspn-shield" d="M0 0h142v34l-12 12H0z"/><g class="aspn-letters" fill-rule="evenodd"><path d="M12 10h16l6 25h-7l-1-6H15l-2 6H6zm5 6-1 7h8l-1-7zM40 10h24v6H47v4h13l4 4v7l-4 4H39v-6h18v-4H43l-4-4v-7zM70 10h20l5 5v11l-5 5H77v4h-7zm7 6v9h10v-9zM101 10h7l13 15V10h7v25h-7l-13-15v15h-7z"/></g><path class="aspn-signal" d="M135 4h3v15h-3zM130 8h3v11h-3z"/></svg></span>';
}
export function logo(team, extra = '') {
  if (!team) return '<span class="broadcast-team-placeholder" aria-hidden="true">◆</span>';
  if (!team.logoId) return '<span class="broadcast-team-placeholder" aria-hidden="true">' + esc(team.name.split(/\s+/).map(word => word[0]).join('').slice(0, 3)) + '</span>';
  return '<span class="broadcast-team-logo ' + extra + '" data-logo-id="' + esc(team.logoId || 'foxes') + '" data-logo-primary="' + color(team.primaryColor) + '" data-logo-secondary="' + color(team.secondaryColor || '#d7e4f0') + '" aria-hidden="true"></span>';
}
function storyTeams(season, story) {
  const ids = story.graphic?.teamIds?.length ? story.graphic.teamIds : story.teamIds?.length ? story.teamIds : [story.teamId];
  return [...new Set(ids)].map(id => teamFor(season, id)).filter(Boolean).slice(0, 2);
}
// Published graphics store human-readable metric names. Only annotate
// known recorded statistics, preserving historical wording and units.
function playerMetric(graphic, player, sportKey) {
  const key = {
    points:'points', saves:'saves', goals:'goals', assists:'assists', digs:'digs', kills:'kills',
    'passing yards':'passYards', 'rushing yards':'rushYards', 'receiving yards':'receivingYards',
    tackles:'tackles', 'sacks allowed':'sacksAllowed', 'field goals made':'fgMade',
    'punting yards':'puntYards', 'pitching strikeouts':'strikeouts', hits:'hits'
  }[graphic.label];
  return typeof key === "string" ? statTerm(graphic.label, key, sportKey, [], true)
    : esc(graphic.label || player?.position || 'Recorded performance');
}
function teamCard(team, records, score = null) {
  const record = records.find(row => row.teamId === team.id);
  return '<div class="broadcast-team">' + logo(team) + '<strong>' + esc(team.name) + '</strong>' + (score !== null ? '<b class="broadcast-score">' + number(score) + '</b>' : record ? '<span class="broadcast-record">' + statTerm(recordLabel(record), 'record', '', [], true) + '</span>' : '') + '</div>';
}

/** Shared factual graphic for Sports Central and occasional Press Row embeds. */
export function renderMediaGraphic(league, story, { compact = false } = {}) {
  const season = league?.season, graphic = story?.graphic || {};
  const type = ['score', 'matchup', 'player', 'streak', 'standings'].includes(graphic.type) ? graphic.type : story?.playerId ? 'player' : story?.gameId ? 'score' : 'standings';
  const teams = storyTeams(season, story || {}), records = Array.isArray(graphic.records) ? graphic.records : [];
  const game = season?.games?.find(game => game.id === story?.gameId);
  const player = league?.roster?.find(player => player.id === (graphic.playerId || story?.playerId));
  const className = 'media-graphic media-graphic--' + type + (compact ? ' media-graphic--compact' : '');
  if (type === 'player') {
    const own = teams.find(team => team.id === 'student') || teams[0];
    return '<div class="' + className + '" data-broadcast-primary="' + color(own?.primaryColor) + '"><div class="broadcast-player-image">' + (player ? '<canvas class="player-portrait broadcast-portrait" width="300" height="375" data-player-id="' + esc(player.id) + '" role="img" aria-label="' + esc('Fictional player ' + player.name) + '"></canvas>' : logo(own, 'broadcast-player-fallback')) + '</div><div class="broadcast-player-stat"><span>' + esc(player?.name || story.playerName || own?.name || 'Player spotlight') + '</span>' + (graphic.value != null ? '<strong>' + esc(String(graphic.value)) + '</strong>' : '') + '<small>' + playerMetric(graphic, player, league.sportKey) + '</small>' + (own ? '<span class="broadcast-player-team">' + esc(own.name) + '</span>' : '') + '</div></div>';
  }
  if ((type === 'score' && game) || type === 'matchup') {
    const matchup = game && type === 'score' ? [teamFor(season, game.awayId), teamFor(season, game.homeId)].filter(Boolean) : teams;
    return '<div class="' + className + '" data-broadcast-primary="' + color(matchup[0]?.primaryColor) + '"><div class="broadcast-matchup-label">' + (game && type === 'score' ? 'Final · ' + esc(game.date) : 'Up next') + '</div><div class="broadcast-matchup">' + matchup.map((team, index) => teamCard(team, records, game && type === 'score' ? index ? game.homeScore : game.awayScore : null)).join('<span class="broadcast-versus" aria-hidden="true">' + (type === 'score' ? '–' : 'VS') + '</span>') + '</div>' + (graphic.label ? '<p class="broadcast-graphic-caption">' + esc(graphic.label) + '</p>' : '') + '</div>';
  }
  const lead = teams[0], record = lead && records.find(row => row.teamId === lead.id);
  return '<div class="' + className + '" data-broadcast-primary="' + color(lead?.primaryColor) + '">' + (lead ? logo(lead, 'broadcast-feature-logo') : '') + '<div class="broadcast-stat-lockup"><strong>' + esc(String(graphic.value != null ? graphic.value : record ? recordLabel(record) : 'League focus')) + '</strong><span>' + esc(graphic.label || lead?.name || 'The season so far') + '</span></div>' + (lead && graphic.label ? '<p class="broadcast-graphic-caption">' + esc(lead.name) + '</p>' : '') + '</div>';
}
// Keep older projected feeds and saved articles compatible with the same
// course boundary as the server. The full archive remains untouched.
export function coverageAvailable(league, story) {
  return !!league.poll && league.season.completedGames > 5 ||
    !["standings", "race"].includes(story.category);
}
function edition(league) {
  const season = league?.season, media = season?.media;
  if (media?.version === 1 && Array.isArray(media.stories)) {
    const stories = media.stories.filter(story => coverageAvailable(league, story));
    if (stories.length === media.stories.length) return media;
    const ids = new Set(stories.map(story => story.id));
    return { ...media, stories, ticker: (media.ticker || []).filter(t => !t.storyId || ids.has(t.storyId)) };
  }
  // Legacy saved archive remains presentable during a compatible rollout.
  const stories = (season?.news || []).filter(story => coverageAvailable(league, story)).map(story => ({ ...story, summary: story.preview, teamIds: [story.teamId], involvesStudent: story.teamId === 'student', graphic: { type: story.playerId ? 'player' : story.gameId ? 'score' : 'standings' } }));
  return { stories, featuredIds: stories.slice(-6).reverse().map(story => story.id), ticker: [], editionLabel: 'Your league, in focus' };
}
function tickerItem(item, season) {
  const teams = (item.teamIds || []).map(id => teamFor(season, id)).filter(Boolean);
  const content = '<span class="ticker-kind">' + esc(item.type === 'final' ? 'Final' : item.type === 'upcoming' ? 'Up next' : 'In focus') + '</span><span class="ticker-logos">' + teams.map(team => logo(team)).join('') + '</span><span>' + esc(item.label) + '</span>';
  const action = item.gameId ? ' data-broadcast-game="' + esc(item.gameId) + '"' : item.storyId ? ' data-broadcast-story="' + esc(item.storyId) + '"' : '';
  return action ? '<button type="button" class="sports-ticker-item"' + action + '>' + content + '</button>' : '<span class="sports-ticker-item">' + content + '</span>';
}
export function renderSportsCentral(league) {
  if (!league?.season) return '';
  const media = edition(league), byId = new Map(media.stories.map(story => [story.id, story]));
  const stories = (media.featuredIds || []).map(id => byId.get(id)).filter(Boolean).slice(0, 6);
  if (!stories.length) return '';
  const ticker = (media.ticker || []).slice(0, 14);
  return '<section class="sports-central" aria-label="ASPN Sports Central"><header class="sports-central-header"><div class="sports-central-brand">' + aspnMark() + '<div><p>All Sports Programming Network</p><h2>Sports Central</h2></div></div><div class="sports-central-edition"><span>' + esc(media.editionLabel || 'Your league, in focus') + '</span><button type="button" data-route="press-row">Press Row <span aria-hidden="true">↗</span></button></div></header>' +
    '<div class="broadcast-carousel" data-broadcast-carousel role="region" aria-roledescription="carousel" aria-label="Featured league coverage"><div class="broadcast-viewport"><div class="broadcast-track" data-broadcast-track>' + stories.map((story, index) => '<article class="broadcast-slide" data-broadcast-slide data-broadcast-primary="' + color(storyTeams(league.season, story)[0]?.primaryColor) + '" role="group" aria-roledescription="slide" aria-label="' + (index + 1) + ' of ' + stories.length + '"' + (index ? ' aria-hidden="true" inert' : '') + '><div class="broadcast-story" data-broadcast-story="' + esc(story.id) + '"><div class="broadcast-copy"><div class="broadcast-kicker"><span>Sports Central</span><span>' + (story.involvesStudent ? 'Your team' : 'Around the league') + '</span></div><h3>' + esc(story.headline) + '</h3><p>' + esc(story.summary || story.preview || '') + '</p><button type="button" class="broadcast-coverage-link" aria-label="Read the coverage · ' + esc(story.headline) + '">Read the coverage <span aria-hidden="true">↗</span></button></div>' + renderMediaGraphic(league, story) + '</div></article>').join('') + '</div></div>' +
    '<div class="broadcast-controls"><span class="broadcast-position" data-broadcast-position>01 <span>/ ' + String(stories.length).padStart(2, '0') + '</span></span><div class="broadcast-dots" role="group" aria-label="Choose featured story">' + stories.map((story, index) => '<button type="button" data-broadcast-index="' + index + '" aria-label="Story ' + (index + 1) + ': ' + esc(story.headline) + '" aria-pressed="' + (index === 0) + '"><span></span></button>').join('') + '</div><div class="broadcast-playback"><button type="button" data-broadcast-previous aria-label="Previous featured story">←</button><button type="button" class="broadcast-motion" data-broadcast-pause aria-pressed="false" aria-label="Pause automatic stories">Pause</button><button type="button" data-broadcast-next aria-label="Next featured story">→</button></div><span class="broadcast-sr-only" data-broadcast-status role="status" aria-live="polite"></span></div></div>' +
    (ticker.length ? '<div class="sports-ticker" data-sports-ticker role="region" aria-label="League scores and developments"><div class="sports-ticker-brand">' + aspnMark({ compact: true }) + '<span>Scoreboard</span></div><div class="sports-ticker-viewport" data-ticker-viewport tabindex="0" aria-label="Scroll league ticker when paused"><div class="sports-ticker-track" data-ticker-track><div class="sports-ticker-group" data-ticker-group>' + ticker.map(item => tickerItem(item, league.season)).join('') + '</div><div class="sports-ticker-group sports-ticker-copy" data-ticker-copy aria-hidden="true">' + ticker.map(item => tickerItem(item, league.season)).join('') + '</div></div></div><button type="button" class="ticker-pause" data-ticker-pause aria-label="Pause sports ticker" aria-pressed="false">Pause ticker</button></div>' : '') + '</section>';
}

/** Presentation only: no request, save, initialization or simulation. */
export function bindSportsCentral(root, { onStory, onGame } = {}) {
  root.querySelectorAll('[data-broadcast-primary]').forEach(element => element.style.setProperty('--broadcast-team-color', color(element.dataset.broadcastPrimary)));
  const carousel = root.querySelector('[data-broadcast-carousel]');
  if (!carousel) return () => {};
  const view = root.ownerDocument?.defaultView || globalThis, document = root.ownerDocument || view.document;
  const track = carousel.querySelector('[data-broadcast-track]'), slides = [...carousel.querySelectorAll('[data-broadcast-slide]')], dots = [...carousel.querySelectorAll('[data-broadcast-index]')];
  const pause = carousel.querySelector('[data-broadcast-pause]'), position = carousel.querySelector('[data-broadcast-position]'), status = carousel.querySelector('[data-broadcast-status]');
  const ticker = root.querySelector('[data-sports-ticker]'), tickerTrack = ticker?.querySelector('[data-ticker-track]'), tickerPause = ticker?.querySelector('[data-ticker-pause]');
  const motion = view.matchMedia?.('(prefers-reduced-motion: reduce)');
  const state = { index: 0, paused: false, hover: false, focus: false, tickerPaused: false, tickerHover: false, tickerFocus: false, reduced: motion?.matches === true, hidden: document?.hidden === true };
  const disposers = []; let timer = null, disposed = false, touch = null, swipeUntil = 0;
  function listen(target, event, handler, options) { if (!target?.addEventListener) return; target.addEventListener(event, handler, options); disposers.push(() => target.removeEventListener(event, handler, options)); }
  function schedule() {
    if (timer !== null) view.clearTimeout(timer); timer = null;
    if (!disposed && slides.length > 1 && !state.paused && !state.hover && !state.focus && !state.reduced && !state.hidden) timer = view.setTimeout(() => { timer = null; select(state.index + 1, false); }, 8000);
  }
  function select(next, announce = true) {
    state.index = (next + slides.length) % slides.length; track.style.setProperty('--broadcast-index', String(state.index));
    slides.forEach((slide, index) => { slide.setAttribute('aria-hidden', String(index !== state.index)); slide.inert = index !== state.index; slide.querySelectorAll('button,a,[tabindex]').forEach(control => { control.tabIndex = index === state.index ? 0 : -1; }); });
    dots.forEach((dot, index) => dot.setAttribute('aria-pressed', String(index === state.index)));
    if (position) position.innerHTML = String(state.index + 1).padStart(2, '0') + ' <span>/ ' + String(slides.length).padStart(2, '0') + '</span>';
    if (announce && status) status.textContent = 'Featured story ' + (state.index + 1) + ' of ' + slides.length;
    schedule();
  }
  function sync() {
    carousel.classList.toggle('is-reduced-motion', state.reduced);
    if (pause) { pause.disabled = state.reduced || slides.length < 2; pause.textContent = state.reduced ? 'Motion reduced' : state.paused ? 'Play' : 'Pause'; pause.setAttribute('aria-pressed', String(state.paused || state.reduced)); pause.setAttribute('aria-label', state.reduced ? 'Automatic stories disabled for reduced motion' : state.paused ? 'Play automatic stories' : 'Pause automatic stories'); }
    if (ticker) {
      ticker.classList.toggle('is-paused', state.tickerPaused || state.tickerHover || state.tickerFocus || state.reduced || state.hidden); ticker.classList.toggle('is-reduced-motion', state.reduced);
      if (tickerPause) { tickerPause.disabled = state.reduced; tickerPause.textContent = state.reduced ? 'Motion reduced' : state.tickerPaused ? 'Play ticker' : 'Pause ticker'; tickerPause.setAttribute('aria-pressed', String(state.tickerPaused || state.reduced)); tickerPause.setAttribute('aria-label', state.reduced ? 'Sports ticker stopped for reduced motion' : state.tickerPaused ? 'Play sports ticker' : 'Pause sports ticker'); }
    } schedule();
  }
  function sizeTicker() {
    const first = ticker?.querySelector('[data-ticker-group]'), copy = ticker?.querySelector('[data-ticker-copy]'), viewport = ticker?.querySelector('[data-ticker-viewport]');
    if (!first || !copy || !viewport) return;
    let repeats = 0;
    while (first.scrollWidth > 0 && first.scrollWidth < viewport.clientWidth + 150 && repeats++ < 8) first.insertAdjacentHTML('beforeend', '<span class="sports-ticker-repeat" aria-hidden="true">' + first.innerHTML + '</span>');
    first.querySelectorAll('.sports-ticker-repeat button,.sports-ticker-repeat a,.sports-ticker-repeat [tabindex]').forEach(control => { control.tabIndex = -1; });
    copy.innerHTML = first.innerHTML; copy.querySelectorAll('button,a,[tabindex]').forEach(control => { control.tabIndex = -1; });
    tickerTrack.style.setProperty('--ticker-duration', Math.max(35, first.scrollWidth / 38) + 's');
  }
  listen(carousel.querySelector('[data-broadcast-previous]'), 'click', () => select(state.index - 1));
  listen(carousel.querySelector('[data-broadcast-next]'), 'click', () => select(state.index + 1));
  dots.forEach(dot => listen(dot, 'click', () => select(Number(dot.dataset.broadcastIndex))));
  listen(pause, 'click', () => { state.paused = !state.paused; sync(); });
  listen(carousel, 'mouseenter', () => { state.hover = true; sync(); }); listen(carousel, 'mouseleave', () => { state.hover = false; sync(); });
  listen(carousel, 'focusin', () => { state.focus = true; sync(); }); listen(carousel, 'focusout', event => { if (!carousel.contains(event.relatedTarget)) { state.focus = false; sync(); } });
  listen(carousel, 'pointerdown', event => { if (event.pointerType === 'touch') touch = { x: event.clientX, y: event.clientY }; });
  listen(carousel, 'pointerup', event => { if (!touch) return; const dx = event.clientX - touch.x, dy = event.clientY - touch.y; touch = null; if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) { swipeUntil = Date.now() + 500; select(state.index + (dx < 0 ? 1 : -1)); } });
  listen(carousel, 'pointercancel', () => { touch = null; });
  listen(tickerPause, 'click', () => { state.tickerPaused = !state.tickerPaused; sync(); });
  listen(ticker, 'mouseenter', () => { state.tickerHover = true; sync(); }); listen(ticker, 'mouseleave', () => { state.tickerHover = false; sync(); });
  listen(ticker, 'focusin', () => { state.tickerFocus = true; sync(); }); listen(ticker, 'focusout', event => { if (!ticker.contains(event.relatedTarget)) { state.tickerFocus = false; sync(); } });
  listen(root, 'click', event => { if (Date.now() < swipeUntil) { event.preventDefault?.(); return; } if (event.target.closest?.('[data-stat-help]')) return; const story = event.target.closest?.('[data-broadcast-story]'), game = event.target.closest?.('[data-broadcast-game]'); if (story && root.contains(story)) onStory?.(story.dataset.broadcastStory); else if (game && root.contains(game)) onGame?.(game.dataset.broadcastGame); });
  listen(document, 'visibilitychange', () => { state.hidden = document.hidden; sync(); }); listen(view, 'resize', sizeTicker);
  const motionChange = () => { state.reduced = motion.matches; sync(); };
  if (motion?.addEventListener) listen(motion, 'change', motionChange); else if (motion?.addListener) { motion.addListener(motionChange); disposers.push(() => motion.removeListener(motionChange)); }
  sizeTicker(); sync();
  return () => { disposed = true; if (timer !== null) view.clearTimeout(timer); disposers.splice(0).forEach(dispose => dispose()); };
}
