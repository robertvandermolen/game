// Pure rendering and fictional records. No interactive application or network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { renderPoll, moveTeam, bindPoll } from "../site/assets/poll.js";
import { routeAllowed, parseManagementRoute } from "../site/assets/management.js";
import { currentLeague, renderSeasonHome, renderSeasonResults, renderPlayerSeason } from "../site/assets/season.js";
import { renderPressRow } from "../site/assets/press-row.js";
import { validateSeason, validatePoll } from "../site/assets/api.js";
const require = createRequire(import.meta.url);
const { fixture, sports } = require("./fixtures/board.cjs");
const Poll = require("../backend/apps_script/Poll.gs"), Season = require("../backend/apps_script/Season.gs");

test("direct navigation requires Week 5 access and all four completions", () => {
  const route = parseManagementRoute("#/coaches-poll");
  assert.equal(route.page, "coaches-poll");
  const league = { complete: true };
  const flags = { coachesPoll: true };
  const facts = { completedWeeks: { week1: true, week2: true, week3: true, week4: true },
    unlockedWeeks: { week5: true }, availableWeeks: { week5: true } };
  assert.equal(routeAllowed(route, flags, league, facts), true);
  assert.equal(routeAllowed(route, {}, league, facts), false);
  assert.equal(routeAllowed(route, flags, league), false);
  for (const section of Object.keys(facts)) for (const key of Object.keys(facts[section])) {
    const changed = structuredClone(facts);
    changed[section][key] = false;
    assert.equal(routeAllowed(route, flags, league, changed), false);
  }
  assert.doesNotMatch(renderPoll(league, {}, { readOnly: true }), /data-poll-open/);
});

for (const sport of sports) test(sport + " standings, comparisons, editing, historical editions, night off and coverage", () => {
  const f = fixture(sport);
  const league = { ...f.league, season: f.state.season };
  const season = validateSeason(Season.project(f.state.season, f.league));
  const project = save => validatePoll(Poll.project(league, save), sport, season);
  const saved = Poll.advance(league, null, "opening"), poll = project(saved);
  const opening = renderPoll({ poll }, {});
  assert.match(opening, /If everybody played tomorrow/);
  assert.match(opening, /Games 6 &amp; 7/);
  assert.match(opening, /data-poll-stat="qow"/);
  assert.match(opening, /data-poll-stat="sos"/);
  assert.doesNotMatch(opening, /data-poll-night|undefined/);
  for (const id of poll.teams.map(t => t.id)) {
    const pair = [id, poll.teams.find(t => t.id !== id).id];
    const compare = renderPoll({ poll }, { tab: "compare", pair, focusId: id, stat: "sos" });
    assert.match(compare, /Head-to-head results/);
    assert.match(compare, /Full schedule/);
    assert.match(compare, /after exclusions/);
    const sos = poll.standings.find(s => s.teamId === id).sos;
    assert.ok(compare.includes("÷ " + sos.played + " games = " + (100 * sos.value).toFixed(1) + "%"));
  }
  const view = { tab: "ballot" };
  const draft = () => renderPoll({ poll }, view);
  assert.match(draft(), /0 of 5 ranked/);
  assert.match(draft(), /data-poll-review disabled/);
  assert.deepEqual(view.order, []);
  const ids = [...view.ids].reverse();
  moveTeam(view, "unknown", 0);
  assert.deepEqual(view.order, []);
  ids.forEach((id, i) => moveTeam(view, id, i));
  assert.deepEqual(view.order, ids);
  assert.match(draft(), /data-poll-review disabled/);
  assert.match(draft(), /draggable="true"/);
  assert.match(draft(), /data-poll-move="down"/);
  view.evidenceId = poll.evidence.find(e => e.teamId === ids[0]).id;
  moveTeam(view, ids[1], 0);
  assert.equal(view.evidenceId, null, "changing the leader clears the previous support");
  moveTeam(view, ids[2], -1);
  assert.equal(view.order.length, 4);
  const partial = Poll.save(league, saved, view.order, null, false);
  const restored = {};
  assert.match(renderPoll({ poll: project(partial) }, restored), /4 of 5 ranked · Draft saved/);
  moveTeam(restored, ids[2], 4);
  const fact = poll.evidence.find(e => e.teamId === restored.order[0]);
  restored.evidenceId = fact.id;
  restored.review = true;
  const review = renderPoll({ poll }, restored);
  assert.ok(review.includes(fact.detail));
  assert.match(review, /Confirm and submit ballot/);
  assert.doesNotMatch(review, /data-poll-night/);
  const first = Poll.save(league, partial, restored.order, fact.id, true);
  const published = project(first);
  const reveal = renderPoll({ poll: published }, { reveal: true });
  assert.match(reveal, /Skip reveal/);
  assert.ok(reveal.indexOf("#5<") < reveal.indexOf("#1<"));
  const official = renderPoll({ poll: published }, {});
  assert.match(official, /Week 5 complete/);
  assert.match(official, /data-poll-night/);
  assert.match(official, /1st place votes/);
  assert.doesNotMatch(official, /data-save-ballot|undefined/);
  const night = project(Poll.advance(league, first, "nightOff"));
  const after = renderPoll({ poll: night }, {});
  assert.match(after, /Before · Poll 1/);
  assert.match(after, /After · Poll 2/);
  assert.doesNotMatch(after, /data-poll-night|undefined/);
  assert.ok(after.includes(fact.detail));
  assert.doesNotMatch(renderPoll({ poll: night }, { tab: "official", edition: 1 }), /Before · Poll 1/);
  for (const data of [project(partial), published, night]) for (const tab of ["standings", "compare", "ballot", "official"]) {
    assert.doesNotMatch(renderPoll({ poll: data }, { tab }, { readOnly: true }),
      /data-poll-night|data-save-ballot|data-poll-add|data-poll-move|data-poll-review|data-poll-open/);
  }
  const extended = currentLeague({ ...f.league, season, poll: night });
  assert.equal(extended.season.completedGames, 7);
  assert.equal(season.completedGames, 5);
  assert.equal(extended.season.games.length, season.games.length + night.games.length);
  assert.equal(currentLeague(extended), extended);
  assert.ok(extended.season.players.every(player => player.logs.length === 5));
  assert.equal(new Set(extended.season.media.stories.map(item => item.id)).size, extended.season.media.stories.length);
  const home = renderSeasonHome(extended);
  assert.match(home, /7 games completed/);
  assert.match(home, /ASPN Coaches Poll/);
  assert.match(renderPressRow(extended), /See Coaches Poll/);
  assert.match(renderSeasonResults(extended, night.games[0].id), /GAME RESULT/);
  assert.match(renderPlayerSeason(extended, season.players[0].id), /After the opening five/);
  const { games, media, ...restricted } = night;
  assert.doesNotMatch(renderPoll({ poll: restricted }, { tab: "compare" }), /data-season-game/);
});

test("dragging, up and down controls share a stable order and ignore foreign drops", () => {
  const events = new Map();
  function fake(dataset) {
    return { dataset, addEventListener(name, fn) { events.set(name, fn); } };
  }
  const items = new Map([["[data-drag]", [fake({drag:"b"})]], ["[data-drop]", [fake({ drop: "0" })]]]);
  const root = { querySelector: () => ({querySelectorAll: key => items.get(key) ?? []}) };
  const view = {canEdit:true, ids:["a","b"], order:["a","b"], evidenceId:"a:record"};
  bindPoll(root, view, () => {});
  const transfer = { dataTransfer: { setData() {} }, preventDefault() {} };
  events.get("drop")(transfer);
  assert.deepEqual(view.order, ["a","b"]);
  events.get("dragstart")(transfer);
  events.get("drop")(transfer);
  assert.deepEqual(view.order, ["b","a"]);
  assert.equal(view.evidenceId, null);
});
