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

// Check every offered justification against the final scores alone. Build
// the pools by listing each qualifying appearance, without using standings.
function checkEvidence(poll, id) {
  const soccer = poll.sportKey.endsWith("soccer"), volleyball = poll.sportKey.endsWith("volleyball");
  const games = soccer || volleyball ? "matches" : "games";
  const unit = soccer ? "goals" : volleyball ? "sets" : ["baseball", "softball"].includes(poll.sportKey) ? "runs" : "points";
  const results = team => poll.schedule.filter(g => g.status === "final" && [g.homeId, g.awayId].includes(team)).map(g => {
    const home = team === g.homeId;
    const [a, b] = home ? [g.homeScore, g.awayScore] : [g.awayScore, g.homeScore];
    return { game: g.id, other: home ? g.awayId : g.homeId, win: a > b, draw: a === b,
      detail: `${a > b ? "W" : a === b ? "D" : "L"} ${a}–${b} · ${g.date}` };
  });
  const own = results(id);
  const adjusted = g => results(g.other).filter(appearance => appearance.other !== id);
  const samples = { record: own, recent: own.slice(-3), sos: own.flatMap(adjusted), qow: own.filter(g => g.win).flatMap(adjusted) };
  const order = [id, ...poll.teams.map(t => t.id).filter(t => t !== id)];
  const choices = poll.evidence.filter(e => e.teamId === id);
  assert.equal(choices.length, own.length + Object.values(samples).filter(sample => sample.length).length);
  for (const e of choices) {
    const key = e.id.slice(id.length + 1);
    const view = { tab: "ballot", order, evidenceId: e.id };
    const html = renderPoll({ poll }, view);
    const card = html.match(/<section class="cp-evidence">.*?<\/section>/s)[0];
    assert.match(card, /data-stat-term data-stat-help data-stat-info/);
    assert.ok(card.includes(e.detail));
    assert.ok(renderPoll({ poll }, { ...view, review: true }).includes(card));
    assert.doesNotMatch(card, /undefined|NaN|Infinity|÷ 0 /);
    if (!soccer) assert.doesNotMatch(card, /draw|½|W–L–D/i);
    const sample = samples[key];
    if (!sample) {
      assert.equal(e.detail, own.find(g => g.game === key).detail);
      assert.ok(card.includes("Final score in " + unit));
      assert.doesNotMatch(card, /÷/);
      continue;
    }
    const wins = sample.filter(g => g.win).length, draws = sample.filter(g => g.draw).length;
    const numerator = draws ? `(${wins} + ½ × ${draws})` : wins;
    const percentage = (100 * ((wins + draws / 2) / sample.length)).toFixed(1) + "%";
    assert.ok(card.includes(`${numerator} ÷ ${sample.length} = ${percentage}`));
    if (key === "sos" || key === "qow") {
      assert.ok(card.includes(key.toUpperCase() + " = "));
      assert.ok(card.includes("÷ pooled " + games));
      assert.ok(card.includes("Exclude all " + games));
      assert.ok(card.includes(key === "sos" ? "once per meeting" : "once per win over that opponent"));
      assert.match(card, /See how each opponent counts/);
      const contributions = [...card.matchAll(/<small>\d+ × .*? = ([\d.]+)<\/small>/g)].map(match => Number(match[1]));
      const sum = parity => contributions.reduce((n, v, i) => i % 2 === parity ? n + v : n, 0);
      assert.equal(sum(0), wins + draws / 2);
      assert.equal(sum(1), sample.length);
      if (soccer) assert.match(card, /\(pooled wins \+ ½ × pooled draws\)/);
    } else {
      const record = wins + "–" + (sample.length - draws - wins) + (draws ? "–" + draws : "");
      const expected = record + ": " + numerator + " ÷ " + sample.length + " = " + percentage;
      assert.equal(e.detail, expected);
      assert.ok(html.includes(expected + "</option>"));
      assert.ok(card.includes("Win % = " + (soccer ? "(wins + ½ × draws)" : volleyball ? "match wins" : "wins") + " ÷ " + games + " played"));
      if (soccer) {
        assert.ok(card.includes(draws ? "W–L–D" : "W–L (0 draws)"));
        assert.match(card, /Standings points = 3 × wins \+ draws/);
      }
      if (key === "recent") assert.ok(card.includes("Last 3 " + games));
    }
  }
}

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
  for (const label of ["Team record", "Strength of schedule", "Quality of wins", "Winning percentage"]) {
    assert.ok(opening.includes('data-stat-name="' + label + '"'));
  }
  assert.match(opening, /<th scope="col"><button type="button" class="stat-term"/);
  assert.doesNotMatch(opening, /data-poll-night|undefined/);
  for (const id of poll.teams.map(t => t.id)) {
    checkEvidence(poll, id);
    const pair = [id, poll.teams.find(t => t.id !== id).id];
    const compare = renderPoll({ poll }, { tab: "compare", pair, focusId: id, stat: "sos" });
    assert.match(compare, /Head-to-head results/);
    assert.match(compare, /Full schedule/);
    assert.match(compare, /after exclusions/);
    const sos = poll.standings.find(s => s.teamId === id).sos;
    const games = /soccer|volleyball/.test(sport) ? "matches" : "games";
    assert.ok(compare.includes("÷ " + sos.played + " " + games + " = " + (100 * sos.value).toFixed(1) + "%"));
    if (!sport.endsWith("soccer")) assert.doesNotMatch(compare, /draw|½/i);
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
  assert.match(after, /Through round 9/);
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
  const playerSeason = renderPlayerSeason(extended, season.players[0].id);
  assert.match(playerSeason, /Through round 10/);
  assert.match(playerSeason, /Opening five · Week 3 analysis/);
  for (const game of night.games.filter(g => [g.homeId, g.awayId].includes("student"))) {
    assert.ok(playerSeason.includes('data-season-game="' + game.id + '"'));
  }
  const { games, media, ...restricted } = night;
  assert.doesNotMatch(renderPoll({ poll: restricted }, { tab: "compare" }), /data-season-game/);
});

test("Week 5 impact preserves diamond formatting, scale, missing observations and actual zero", () => {
  const f = fixture("baseball"), league = { ...f.league, season: f.state.season };
  const poll = Poll.project(league, Poll.advance(league, null, "opening"));
  const impact = poll.impact;
  const logs = impact.players[0].logs;
  for (const [key, format, value, expected] of [
    ...["battingAverage", "onBase", "slugging", "ops", "iso", "fieldingPct"].map(key => [key, "decimal3", .325, ".325"]),
    ["ops", "decimal3", 1.1, "1.100"], ["era", "decimal2", 3, "3.00"], ["walkPct", "percent1", 7.6, "7.6%"],
    ["battingAverage", "decimal3", 0, ".000"], ["battingAverage", "decimal3", null, "—"]
  ]) {
    Object.assign(impact, { statisticId: "rate:" + key, statisticFormat: format, statisticLabel: key });
    Object.assign(logs[0], { participated: true, value });
    assert.ok(renderPoll({ poll }).includes("<td>" + expected + "</td>"));
  }
});

test("a carried ballot keeps its original opponent pool and never shows the later breakdown", () => {
  const f = fixture("womens-soccer");
  const league = { ...f.league, season: f.state.season };
  const opening = Poll.advance(league, null, "opening");
  const submitted = Poll.save(league, opening, opening.teamIds, "student:sos", true);
  const before = Poll.project(league, submitted);
  const after = Poll.project(league, Poll.advance(league, submitted, "nightOff"));
  const original = before.ballot.evidence.detail;
  assert.notEqual(after.evidence.find(e => e.id === "student:sos").detail, original);
  assert.match(renderPoll({ poll: before }, {}), /See how each opponent counts/);
  for (const view of [{ tab: "ballot" }, { tab: "official", edition: 1 }, { tab: "official", edition: 2 }]) {
    const html = renderPoll({ poll: after }, view);
    assert.ok(html.includes(original));
    assert.match(html, /Through round 9/);
    assert.doesNotMatch(html, /See how each opponent counts/);
  }
});

test("a missing opponent denominator stays unavailable", () => {
  const teams = ["student", "A"].map(id => ({ id, name: id }));
  const schedule = [{ id: "only", homeId: "student", awayId: "A", homeScore: 1, awayScore: 0, status: "final", date: "Season Day 7" }];
  const sportKey = "mens-soccer";
  const poll = { sportKey, teams, schedule, standings: Poll.standings(teams, schedule, sportKey), editions: [], throughRound: 1 };
  for (const stat of ["sos", "qow"]) {
    const html = renderPoll({ poll }, { tab: "standings", focusId: "student", stat });
    assert.match(html, /No qualifying matches. This percentage is unavailable/);
    assert.doesNotMatch(html, /÷ 0|NaN|Infinity/);
  }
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
