/* Pure data/rendering checks, no interactive application or live student account. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { validateSeason } from '../site/assets/api.js';
import { renderSeasonHome } from '../site/assets/season.js';
import { renderPressRow } from '../site/assets/press-row.js';
const require = createRequire(import.meta.url);
const League = require('../backend/apps_script/League.gs');
const Week2 = require('../backend/apps_script/Week2.gs');
const Season = require('../backend/apps_script/Season.gs');
function fixture(sport) {
  const org = { sport, homeCity: 'Fictional Bay', nickname: 'Foxes', logoId: 'foxes', primaryColor: '#183D82', secondaryColor: '#78C5FC' };
  let state = League.create({ sport, organization: org, seed: 'season-ui-fictional-0001-' + sport, leagueId: 'fictional-league' });
  while (!League.completion(state).week1) {
    const candidate = League.project(state, org).candidates.find(player => player.recruitable);
    assert.ok(candidate);
    state = League.apply(state, org, { type: 'sign', playerId: candidate.id, recordedAt: '2026-12-23T18:00:00Z' });
  }
  let league = League.project(state, org);
  const decisions = [], used = new Set();
  for (const slot of Week2.lineupConfig(sport).slots) {
    const available = league.roster.filter(player => slot.positions.includes(player.position));
    const starter = available.find(player => !used.has(player.id));
    const alternative = available.find(player => player.id !== starter?.id);
    const rate = Week2.catalog(sport).find(rate => starter && alternative && Week2.calculate(starter, rate)?.value != null && Week2.calculate(alternative, rate)?.value != null);
    if (!starter || !alternative || !rate) continue;
    decisions.push({ slotId: slot.id, starterId: starter.id, alternativeId: alternative.id, rateId: rate.id }); used.add(starter.id);
    if (decisions.length === 3) break;
  }
  state = League.apply(state, org, { type: 'lineup', decisions, confirm: true, recordedAt: '2026-12-23T18:00:00Z' });
  league = League.project(state, org);
  const saved = Season.start(league, 'fictional-private-season-seed-' + sport);
  league.season = validateSeason({ ...Season.project(saved, league), seed: 'must-not-copy', hiddenAttributes: { answer: 1 } });
  return { league, saved, org };
}


test('media projections preserve completed legacy archives and strip unknown transport fields', () => {
  const { league, saved } = fixture('mens-volleyball');
  const legacy = structuredClone(saved); legacy.news = require('../backend/apps_script/News.gs').unpack(legacy.newsPacked); delete legacy.newsPacked;
  const before = JSON.stringify(legacy), raw = Season.project(legacy, league);
  raw.media.privateSeed = 'private'; raw.media.stories[0].privateAnswer = 'hidden';
  const view = validateSeason(raw);
  assert.equal(JSON.stringify(legacy), before);
  assert.deepEqual(view.news, legacy.news.map(({gameId,playerId,...story}) => ({...story,...(gameId == null?{}:{gameId}),...(playerId == null?{}:{playerId})})));
  assert.equal(view.media.privateSeed, undefined); assert.equal(view.media.stories[0].privateAnswer, undefined);
  assert.ok(view.media.featuredIds.length >= 4);
  const active = {...league,season:view};
  assert.match(renderSeasonHome(active), /Sports Central/i); assert.doesNotMatch(renderSeasonHome(active), /THE SPORTS WIRE|season-news-grid/);
  assert.match(renderPressRow(active), /Press Row/);
});

test('transport rejects unsupported media, unknown story links, colors and future publication facts', () => {
  const { league } = fixture('mens-basketball');
  for (const change of [media => { media.version=2; }, media => { media.featuredIds[0]='unknown'; }, media => { media.stories[0].round=999; }, media => { media.stories[0].teamIds=['unknown']; }, media => { media.stories[0].gameId='unknown'; }, media => { media.stories[0].author.color='url(https://example.test)'; }, media => { media.stories[0].graphic.playerId='private-unknown'; }]) {
    const value=structuredClone(league.season);change(value.media);assert.throws(()=>validateSeason(value));
  }
  const old=structuredClone(league.season);delete old.media;assert.equal(validateSeason(old).media,undefined);
});

test('an older feed hides league position in early coverage and preserves the later poll edition', () => {
  const { league } = fixture("womens-soccer");
  const media = league.season.media;
  const rank = { ...media.stories[0], category: "race", id: "race", headline: "Formal ranking headline", post: "Formal ranking post" };
  media.stories.unshift(rank);
  media.featuredIds = [rank.id, ...media.featuredIds.slice(0,5)];
  media.ticker.unshift({ type: "story", storyId: rank.id, label: "Formal ranking ticker" });
  const before = structuredClone(league);
  assert.doesNotMatch(renderSeasonHome(league), /Formal ranking/);
  assert.doesNotMatch(renderPressRow(league), /Formal ranking/);
  const late = { ...league, poll: {}, season: { ...league.season, completedGames: 7 } };
  assert.match(renderSeasonHome(late), /Formal ranking headline/);
  assert.match(renderSeasonHome(late), /Formal ranking ticker/);
  assert.match(renderPressRow(late), /Formal ranking post/);
  assert.deepEqual(league, before);
  const legacy = { ...league, season: { ...league.season, media: undefined, news: [rank] } };
  assert.doesNotMatch(renderSeasonHome(legacy), /Formal ranking/);
  assert.doesNotMatch(renderPressRow(legacy), /Formal ranking/);
});
