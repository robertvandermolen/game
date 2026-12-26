import { escapeText as esc } from "./athletic-type.js?v=20261221-week2";
import { aspnMark, renderMediaGraphic, coverageAvailable } from "./broadcast.js?v=20261225-sideline";

export const PRESS_FILTERS = Object.freeze([
  { id: "for-you", label: "For You" },
  { id: "your-team", label: "Your Team" },
  { id: "league", label: "Around the League" },
]);
const PERSONALITIES = {
  aspn: { id: "aspn", name: "ASPN", handle: "@aspnsports", initials: "A", role: "National desk", tagline: "The stories shaping your league." },
  homefield: { id: "homefield", name: "Homefield Dispatch", handle: "@homefielddispatch", initials: "HD", role: "Local coverage", tagline: "Your team, from every angle." },
  lens: { id: "lens", name: "The Performance Lens", handle: "@performancelens", initials: "PL", role: "Statistics & analysis", tagline: "Context behind the numbers." },
  beat: { id: "beat", name: "Mila Torres", handle: "@milatorres", initials: "MT", role: "Beat reporter", tagline: "Following the players and the story." },
  opinion: { id: "opinion", name: "Dex Rowan", handle: "@dexrowan", initials: "DR", role: "Commentary", tagline: "A point of view. A reason to discuss." },
};
function personality(story) {
  const source = story.author || story.outlet || {};
  const identity = String(source.id || "") + " " + String(source.name || "");
  const key = /homefield|courtside/i.test(identity) ? "homefield" : /lens/i.test(identity) ? "lens" : /mila|torres|beat/i.test(identity) ? "beat" : /dex|rowan|opinion/i.test(identity) ? "opinion" : "aspn";
  const fallback = PERSONALITIES[key];
  return { ...fallback, ...source, style: key, handle: source.handle || fallback.handle, initials: source.initials || fallback.initials, role: source.role || fallback.role, tagline: source.tagline || fallback.tagline };
}
function avatar(author, small = false) {
  const motif = author.style === "lens" ? '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M6 25V7M6 25h21M10 20l5-7 5 3 7-10" fill="none" stroke="currentColor" stroke-width="2.5"/><circle cx="15" cy="13" r="2" fill="currentColor"/></svg>' :
    author.style === "homefield" ? '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="m4 15 12-9 12 9M8 13v13h16V13M13 26v-9h6v9" fill="none" stroke="currentColor" stroke-width="2.2"/></svg>' :
      author.style === "aspn" ? aspnMark({ compact: true }) : '<span>' + esc(author.initials) + '</span>';
  return '<span class="press-avatar press-avatar-' + author.style + (small ? ' press-avatar-small' : '') + '" aria-hidden="true">' + motif + '</span>';
}
function storiesFor(league) {
  const season = league?.season;
  if (!season) return [];
  const source = Array.isArray(season.media?.stories) ? season.media.stories : Array.isArray(season.news) ? season.news : [];
  return source.filter(story => coverageAvailable(league, story)).map((story, index) => {
    const game = season.games?.find(game => game.id === story.gameId);
    const own = story.involvesStudent === true || story.teamId === "student" || story.teamIds?.includes("student") || game && [game.homeId, game.awayId].includes("student");
    const post = story.post || story.summary || (story.paragraphs || []).filter(Boolean).slice(0, 2).join(" ") || story.preview || story.headline || "";
    return { ...story, id: String(story.id || "coverage-" + index), post, involvesStudent: !!own, author: personality(story), sourceOrder: index };
  }).filter(story => story.post).sort((a, b) => (Number(b.round) || 0) - (Number(a.round) || 0) || a.sourceOrder - b.sourceOrder);
}
export function pressRowStories(league, filter = "for-you") {
  const stories = storiesFor(league);
  return filter === "your-team" ? stories.filter(story => story.involvesStudent) : filter === "league" ? stories.filter(story => !story.involvesStudent) : stories;
}
function coverage(story, selected) {
  const paragraphs = Array.isArray(story.paragraphs) ? story.paragraphs.filter(paragraph => paragraph && paragraph !== story.post) : story.summary && story.summary !== story.post ? [story.summary] : [];
  if (!story.headline && !paragraphs.length) return "";
  return '<details class="press-coverage"' + (selected ? ' open' : '') + '><summary>Read coverage<span aria-hidden="true"> +</span></summary><div>' + (story.headline ? '<h3>' + esc(story.headline) + '</h3>' : '') + paragraphs.map(paragraph => '<p>' + esc(paragraph) + '</p>').join("") + '</div></details>';
}
function postCard(league, story, index, selected) {
  const season = league.season, author = story.author;
  const knownGame = story.gameId && season.games?.some(game => game.id === story.gameId);
  const knownPlayer = story.playerId && (season.players || []).some(player => player.id === story.playerId);
  const visual = story.graphic && (selected || index % 3 === 0 || ["upset", "rivalry", "rematch"].includes(story.category));
  return '<article class="press-post' + (selected ? ' is-selected' : '') + '" data-press-story="' + esc(story.id) + '" tabindex="-1" aria-label="Post by ' + esc(author.name) + '">' +
    '<div class="press-post-rail">' + avatar(author) + '</div><div class="press-post-content"><header class="press-post-byline"><div><strong>' + esc(author.name) + '</strong><span class="press-handle">' + esc(author.handle) + '</span></div><span class="press-post-date">' + esc(story.date || "Season date unavailable") + '</span></header>' +
    '<p class="press-post-role">' + esc(author.role) + (story.involvesStudent ? '<span>Your team</span>' : '') + '</p><p class="press-post-text">' + esc(story.post) + '</p>' +
    (visual ? '<div class="press-post-graphic">' + renderMediaGraphic(league, story, { compact: true }) + '</div>' : '') + coverage(story, selected) +
    '<footer class="press-post-links">' + (knownGame ? '<button type="button" data-season-game="' + esc(story.gameId) + '"><svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="3" width="12" height="10" rx="1"/><path d="M8 3v10M4 7h2m4 0h2"/></svg>Game result</button>' : '') +
    (league.poll && story.category?.startsWith("poll") ? '<button type="button" data-route="coaches-poll">See Coaches Poll →</button>' : '') +
    (league.gameDay && story.eventId?.startsWith("event-day-") ? '<button type="button" data-route="game-day">Game Day →</button>' : '') +
    (knownPlayer ? '<button type="button" data-season-player="' + esc(story.playerId) + '"><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="5" r="2.5"/><path d="M3 14v-2a5 5 0 0 1 10 0v2"/></svg>Player log</button>' : '') +
    (knownPlayer ? '<button type="button" data-route="season-analysis"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 13h12M4 11V7m4 4V3m4 8V5"/></svg>Explore performances</button>' : '') + '</footer></div></article>';
}
export function renderPressRow(league, view = {}) {
  const season = league?.season;
  if (!season) return '<main class="management-main press-row"><section class="management-panel"><h2>Press Row</h2><p>Your league’s coverage will appear with the saved opening games.</p></section></main>';
  const filter = PRESS_FILTERS.some(item => item.id === view.filter) ? view.filter : "for-you";
  const all = storiesFor(league), stories = pressRowStories(league, filter);
  const authors = Array.from(new Map(all.map(story => [story.author.style, story.author])).values());
  return '<main class="management-main press-row"><header class="press-row-heading"><div><p class="press-row-kicker"><span aria-hidden="true"></span>The conversation around your league</p><h2>Press Row<span aria-hidden="true"> /</span></h2><p>Big results. Different perspectives. Your league’s media desk.</p></div><button type="button" class="text-button" data-route="home">Team home <span aria-hidden="true">↗</span></button></header>' +
    '<div class="press-row-layout"><section class="press-feed" aria-label="Fictional sports media feed"><nav class="press-filters" aria-label="Coverage filters">' + PRESS_FILTERS.map(item => '<button type="button" data-press-filter="' + item.id + '" data-focus-key="press-filter-' + item.id + '" data-focus="press-filter-' + item.id + '" aria-pressed="' + (filter === item.id) + '"' + (filter === item.id ? ' class="is-current"' : '') + '>' + item.label + '</button>').join("") + '</nav>' +
    '<div class="press-feed-meta"><span>' + esc(season.media?.editionLabel || "Opening-season edition") + '</span><span>' + stories.length + ' post' + (stories.length === 1 ? '' : 's') + ' · Newest first</span></div>' +
    (stories.length ? stories.map((story, index) => postCard(league, story, index, story.id === view.storyId)).join("") : '<div class="press-empty"><h3>No coverage in this view yet.</h3><p>Choose another filter to see the stories published around your league.</p></div>') + '</section>' +
    '<aside class="press-desk" aria-label="The media desk"><div class="press-desk-title"><span class="press-desk-rule" aria-hidden="true"></span><h3>The desk</h3></div><p class="press-desk-intro">The voices following the season.</p>' + authors.map(author => '<div class="press-desk-person">' + avatar(author, true) + '<div><strong>' + esc(author.name) + '</strong><span>' + esc(author.role) + '</span><p>' + esc(author.tagline) + '</p></div></div>').join("") +
    '<div class="press-fiction-note"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8"/><path d="M10 9v6m0-10v1"/></svg><p>All media accounts and posts are fictional. Coverage follows your independent league. This is a read-only feed.</p></div></aside></div></main>';
}
export function bindPressRow(root, view, onchange) {
  const listeners = [];
  root.querySelectorAll("[data-press-filter]").forEach(button => {
    const listener = () => {
      const filter = button.dataset.pressFilter;
      if (!PRESS_FILTERS.some(item => item.id === filter) || view.filter === filter) return;
      view.filter = filter; view.storyId = null; onchange?.();
    };
    button.addEventListener("click", listener);
    listeners.push(() => button.removeEventListener("click", listener));
  });
  return () => listeners.forEach(remove => remove());
}
