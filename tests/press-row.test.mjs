/* Nonplayable feed fixtures: no server, browser session or live account. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { renderPressRow, pressRowStories, bindPressRow } from '../site/assets/press-row.js';
const author = (id, name) => ({ id, name, handle: '@' + id, initials: name.slice(0, 2), role: 'Fictional coverage', tagline: 'Watching the league.' });
const league = {
  sportKey: 'womens-volleyball',
  season: {
    teams: [{ id: 'student', name: 'Fictional Foxes' }, { id: 'peaks', name: 'Fictional Peaks' }],
    players: [{ id: 'own-player', name: 'Fixture Player' }],
    games: [{ id: 'own-final', homeId: 'peaks', awayId: 'student', homeScore: 3, awayScore: 2 }, { id: 'league-final', homeId: 'peaks', awayId: 'wings', homeScore: 1, awayScore: 3 }],
    media: { version: 1, editionLabel: 'Season Day 42 edition', stories: [
      { id: 'early', round: 1, date: 'Season Day 7', category: 'reserve', post: 'A useful outing from the bench.', headline: 'A new contribution', summary: 'The reserve recorded 12 kills.', involvesStudent: true, teamId: 'student', playerId: 'own-player', gameId: 'own-final', author: author('mila', 'Mila Torres'), graphic: { type: 'player' } },
      { id: 'latest', round: 6, date: 'Season Day 42', category: 'upset', post: 'The Peaks have a result to answer for.', headline: 'A close finish', summary: 'The final was 3–2.', involvesStudent: true, teamIds: ['student', 'peaks'], gameId: 'own-final', author: author('homefield', 'Homefield Dispatch'), graphic: { type: 'score' } },
      { id: 'league', round: 5, date: 'Season Day 35', category: 'winningStreak', post: 'Three straight wins for the Wings.', headline: 'A run takes shape', summary: 'The Wings won each of their last three games.', involvesStudent: false, teamIds: ['wings'], gameId: 'league-final', author: author('aspn', 'ASPN'), graphic: { type: 'streak' } },
      { id: 'numbers', round: 4, date: 'Season Day 28', category: 'variation', post: 'The range is worth another look.', headline: 'A wider range', summary: 'Recorded totals range from 4 to 12.', involvesStudent: true, teamId: 'student', playerId: 'own-player', author: author('lens', 'The Performance Lens'), graphic: { type: 'player' } },
      { id: 'opinion', round: 3, date: 'Season Day 21', category: 'rematch', post: 'Anyone else have the return meeting circled?', headline: 'The next meeting', summary: 'The teams meet again in the recorded schedule.', involvesStudent: false, teamIds: ['peaks', 'wings'], playerId: 'opponent-player', author: author('dex', 'Dex Rowan'), graphic: { type: 'matchup' } },
    ] },
  },
};

test('Press Row sorts chronologically and filters own-team and league coverage without changing the source', () => {
  const before = JSON.stringify(league);
  assert.deepEqual(Array.from(pressRowStories(league), story => story.id), ['latest', 'league', 'numbers', 'opinion', 'early']);
  assert.deepEqual(Array.from(pressRowStories(league, 'your-team'), story => story.id), ['latest', 'numbers', 'early']);
  assert.deepEqual(Array.from(pressRowStories(league, 'league'), story => story.id), ['league', 'opinion']);
  assert.equal(JSON.stringify(league), before);
});

test('feed has distinct fictional identities, dates, occasional graphics and valid read-only result/player/statistic links', () => {
  const html = renderPressRow(league);
  for (const name of ['ASPN', 'Homefield Dispatch', 'The Performance Lens', 'Mila Torres', 'Dex Rowan']) assert.ok(html.includes(name));
  for (const style of ['aspn', 'homefield', 'lens', 'beat', 'opinion']) assert.ok(html.includes('press-avatar-' + style));
  assert.match(html, /Newest first/);
  assert.match(html, /Season Day 42/);
  assert.match(html, /data-season-game="own-final"/);
  assert.match(html, /data-season-player="own-player"/);
  assert.doesNotMatch(html, /data-season-player="opponent-player"/);
  assert.match(html, /data-route="season-analysis"/);
  assert.match(html, /read-only feed/);
  assert.doesNotMatch(html, /<input|<textarea|<form|style=|<script|https?:/);
  const cards = html.match(/class="press-post(?: is-selected)?"/g) || [];
  const graphics = html.match(/class="media-graphic /g) || [];
  assert.equal(cards.length, 5); assert.ok(graphics.length > 0 && graphics.length < cards.length);
});

test('featured coverage opens the matching article and safely escapes every editorial field', () => {
  const selected = renderPressRow(league, { filter: 'for-you', storyId: 'numbers' });
  assert.match(selected, /class="press-post is-selected" data-press-story="numbers" tabindex="-1"/);
  assert.match(selected, /<details class="press-coverage" open>/);
  const dangerous = structuredClone(league);
  dangerous.season.media.stories = [{ id: '" onfocus="bad', round: 1, date: '<date>', post: '<img src=x onerror=bad>', headline: '<script>bad</script>', summary: 'A & B', author: author('lens', '<name>') }];
  const html = renderPressRow(dangerous);
  assert.match(html, /&lt;img src=x onerror=bad&gt;/);
  assert.match(html, /&lt;script&gt;bad&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<script>|<img|data-press-story="" onfocus=/);
});

test('opponent performances link to their recorded box score while only owned players open student analysis', () => {
  const opponents = structuredClone(league);
  opponents.season.media.stories = [{ id: 'opponent-performance', round: 5, date: 'Season Day 35', category: 'individual',
    post: 'The Wings reserve recorded 17 kills.', headline: 'A useful contribution', summary: 'Seventeen kills in the completed game.',
    involvesStudent: false, teamId: 'wings', teamIds: ['wings'], gameId: 'league-final', playerId: 'opponent-player',
    author: author('lens', 'The Performance Lens'), graphic: { type: 'player', teamIds: ['wings'], playerId: 'opponent-player' } }];
  const opponentHtml = renderPressRow(opponents);
  assert.match(opponentHtml, /data-season-game="league-final"/);
  assert.doesNotMatch(opponentHtml, /data-route="season-analysis"|data-season-player=/);
  opponents.season.media.stories[0].playerId = 'own-player';
  const ownHtml = renderPressRow(opponents);
  assert.match(ownHtml, /data-route="season-analysis"/);
  assert.match(ownHtml, /data-season-player="own-player"/);
});

test('legacy saved articles display without a media edition and absent seasons cannot expose news', () => {
  const old = { season: { games: league.season.games, players: [], news: [{ id: 'archive', round: 2, date: 'Season Day 14', category: 'recap', headline: 'Archived title', paragraphs: ['A recorded result.', 'Existing text is preserved.'], outlet: { id: 'courtside', name: 'Homefield Dispatch' }, teamId: 'peaks', gameId: 'own-final' }] } };
  assert.equal(pressRowStories(old, 'your-team').length, 1);
  assert.match(renderPressRow(old), /Existing text is preserved/);
  assert.match(renderPressRow(old), /@homefielddispatch/);
  assert.doesNotMatch(renderPressRow({}), /Archived title|data-press-story=/);
  assert.match(renderPressRow({ season: { news: [], players: [], games: [] } }, { filter: 'league' }), /No coverage in this view yet/);
});

test('filter controls update only in-memory feed state and dispose their listeners', () => {
  const controls = ['for-you', 'your-team', 'league', 'unsupported'].map(filter => ({ dataset: { pressFilter: filter }, listeners: new Map(), addEventListener(type, fn) { this.listeners.set(type, fn); }, removeEventListener(type, fn) { assert.equal(this.listeners.get(type), fn); this.listeners.delete(type); } }));
  const view = { filter: 'for-you', storyId: 'latest' }; let renders = 0;
  const dispose = bindPressRow({ querySelectorAll: () => controls }, view, () => renders++);
  controls[0].listeners.get('click')(); controls[3].listeners.get('click')(); assert.equal(renders, 0);
  controls[1].listeners.get('click')(); assert.deepEqual(view, { filter: 'your-team', storyId: null }); assert.equal(renders, 1);
  controls[2].listeners.get('click')(); assert.equal(view.filter, 'league'); assert.equal(renders, 2);
  dispose(); assert.ok(controls.every(control => control.listeners.size === 0));
});
