// Fictional records and pure render functions only. No server or browser is started.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { bindGameDay, renderGameDay } from "../site/assets/game-day.js";
import { validateGameDay, validatePoll, validateSeason } from "../site/assets/api.js";
import { renderPoll } from "../site/assets/poll.js";
import { parseManagementRoute, routeAllowed } from "../site/assets/management.js";
const require = createRequire(import.meta.url);
const { fixture, sports } = require("./fixtures/board.cjs");
const Poll = require("../backend/apps_script/Poll.gs");
const Season = require("../backend/apps_script/Season.gs");
const Day = require("../backend/apps_script/GameDay.gs");
const ranking = globalThis.RankingCore;

test("Game Day navigation waits for the Week 6 unlock and every earlier confirmation", () => {
  const route = parseManagementRoute("#/game-day");
  const flags = { gameDay: true, coachesPoll: false };
  const facts = { unlockedWeeks: { week6: true }, availableWeeks: { week6: true },
    completedWeeks: { week1: true, week2: true, week3: true, week4: true, week5: true } };
  const league = { complete: true, gameDay: { stage: "prepare" } };
  assert.equal(route.page, "game-day");
  assert.equal(routeAllowed(route, flags, league, facts), true);
  assert.equal(routeAllowed(parseManagementRoute("#/coaches-poll"), flags, league, facts), true);
  assert.equal(routeAllowed(route, {}, league, facts), false);
  assert.equal(routeAllowed(route, flags, {}, facts), false);
  assert.equal(routeAllowed(route, flags, league), false);
  assert.equal(renderGameDay({}), "");
  for (const section of Object.keys(facts)) for (const key of Object.keys(facts[section])) {
    const partial = structuredClone(facts);
    partial[section][key] = false;
    assert.equal(routeAllowed(route, flags, league, partial), false);
  }
});

function pregame(sport) {
  const { league, state } = fixture(sport);
  const world = { ...league, season: state.season };
  const opening = validateSeason(Season.project(state.season, league));
  const first = Poll.advance(world, null, "opening");
  let record = { poll: Poll.save(world, first, first.teamIds, "student:record", true) };
  const save = change => {
    record = Day.apply(world, structuredClone(record), change);
    Day.validate(world, record.poll, record.gameDay);
  };
  const project = () => {
    const poll = validatePoll(Poll.project(world, record.poll, record.gameDay?.history), sport, opening);
    const raw = Day.project(world, record.poll, record.gameDay);
    return { roster: league.roster, poll, gameDay: validateGameDay(raw, poll, league.roster) };
  };
  return { save, project };
}

// Bind individual controls against a minimal event target and inspect the
// mutation. The mock never accepts a save or stores browser data.
function event(view, kind, data, value = "", options = {}) {
  let change = null;
  const events = {};
  const el = { dataset: { ["day" + kind]: data }, value, addEventListener(type, fn) { events[type] = fn; } };
  const area = { querySelectorAll: s => s === "[data-day-" + kind.toLowerCase() + "]" ? [el] : [], ...options };
  const root = { querySelector: () => area };
  bindGameDay(root, view, () => {}, { save: c => change = c });
  for (const fn of Object.values(events)) fn();
  return change;
}

for (const sport of sports) test(sport + " Game Day from the optional bye to the locked forecast and automatic completion", () => {
  const { save, project } = pregame(sport);
  const show = (stage, view = {}, options = {}) => {
    const league = project();
    assert.equal(league.gameDay.stage, stage);
    const before = structuredClone(league);
    const html = renderGameDay(league, view, options);
    assert.deepEqual(league, before, "renders never write to the source");
    assert.doesNotMatch(html, /NaN|undefined|Infinity|<script|style=/);
    assert.match(html, /How Much Is an Upset Worth/);
    const preview = {};
    const readOnly = renderGameDay(league, preview, { readOnly: true });
    assert.doesNotMatch(readOnly, /data-day-save|data-day-reset/);
    assert.equal(event(preview, "Save", "simulate"), null);
    const pending = {};
    renderGameDay(league, pending, { busy: true });
    assert.equal(event(pending, "Save", "simulate"), null);
    return html;
  };
  const bye = {};
  assert.match(show("prepare", bye), /Simulate League Games &amp; View Matchups/);
  save(event(bye, "Save", "prepare"));
  const first = {};
  const initial = show("first", first);
  assert.match(initial, /data-day-save="simulate"[^>]* disabled/);
  assert.match(initial, /Your matchup/);
  assert.match(initial, /Around the league/);
  assert.match(initial, /data-stat-name="Pregame win probability"/);
  assert.match(initial, /data-stat-name="Elo rating"/);
  assert.equal(initial.includes('data-stat-name="Draw probability"'), sport.endsWith("soccer"));
  assert.doesNotMatch(initial, /data-day-weight|data-day-name/);
  assert.equal((initial.match(/data-day-starter/g) || []).length, first.starterIds.length);
  const picks = first.day.predictions.flatMap(g => [g.homeId, g.awayId].filter(id =>
    [g.picks.elo, g.picks.poll].some(pick => pick && pick !== id)));
  assert.equal((initial.match(/data-day-pick/g) || []).length, picks.length);
  assert.equal(initial.includes("Elo expectation"), sport.endsWith("soccer"));
  event(first, "Pick", picks[0]);
  const sub = first.roster.find(p => !first.starterIds.includes(p.id));
  const slot = first.starterIds.findIndex(id => first.roster.find(p => p.id === id).position === sub.position);
  event(first, "Starter", String(slot), sub.id);
  assert.equal(first.dirty, true);
  save(event(first, "Save", "draft"));
  const resumed = {};
  const ready = show("first", resumed);
  assert.equal(resumed.upsetId, picks[0]);
  assert.equal(resumed.starterIds[slot], sub.id);
  assert.match(ready, /aria-pressed="true"/);
  assert.match(ready, /data-day-save="simulate"[^>]*>Simulate Round/);
  save(event(resumed, "Save", "simulate"));

  const lab = {}, firstResults = show("lab", lab);
  assert.match(firstResults, /Build My Ranking System/);
  assert.doesNotMatch(firstResults, /data-day-weight/);
  assert.equal((firstResults.match(/class="gd-delta"/g) || []).length, 4);
  assert.match(firstResults, /hypothetical rematch/);
  event(lab, "Build");
  const editor = show("lab", lab);
  assert.match(editor, /Upcoming predictions/);
  assert.match(editor, /What if they played tonight/);
  assert.equal((editor.match(/data-day-team=/g) || []).length, 2);
  assert.equal((editor.match(/data-day-call=/g) || []).length, 3);
  assert.equal(new Set(lab.pair).size, 2);
  assert.doesNotMatch(editor, /data-day-build|Week 6 checklist/);
  assert.equal((editor.match(/type="range"/g) || []).length, 5);
  assert.match(editor, /Retrospective test · Round 11/);
  for (const label of ["Factor weight", "Scaled value", "Weighted points", "Prediction accuracy", "Strength of schedule", "Capped margin of victory"]) {
    assert.ok(editor.includes('data-stat-name="' + label + '"'));
  }
  assert.match(editor, /information through round 10/);
  assert.match(editor, /data-day-save="lock"[^>]* disabled/);
  assert.match(editor, new RegExp(ranking.limits(sport).unit));
  const widgets = new Map();
  const options = { querySelector(selector) {
    if (!widgets.has(selector)) widgets.set(selector, { querySelectorAll() { return []; } });
    return widgets.get(selector);
  } };
  event(lab, "Name", "", "<unsafe>", options);
  assert.equal(widgets.get('[data-day-save="lock"]').disabled, true);
  assert.doesNotMatch(widgets.get("[data-day-replay]").innerHTML, /<unsafe>/);
  event(lab, "Name", "", "Field & Court", options);
  for (const key of ["winPct", "margin", "sos", "elo"]) event(lab, "Weight", key, "0", options);
  assert.match(widgets.get("[data-day-live]").innerHTML, /at least one/);
  assert.equal(widgets.get('[data-day-save="lock"]').disabled, true);
  event(lab, "Weight", "margin", "80", options);
  event(lab, "Weight", "cap", "1", options);
  assert.equal(widgets.get('[data-day-save="lock"]').disabled, false);
  const firstRound = lab.day.history[0], finals = firstRound.score.games;
  const trial = ranking.score(ranking.predict(firstRound.before, finals, lab.formula), finals);
  const preview = ranking.predict(lab.day.snapshot, lab.day.predictions, lab.formula);
  const live = widgets.get("[data-day-preview]").innerHTML;
  for (const g of preview) assert.ok(live.includes(`data-day-call="${g.id}" data-winner="${g.picks.custom || ""}"`));
  const before = structuredClone(lab.pair);
  assert.equal(event(lab, "Team", "0", before[1], options), null);
  assert.deepEqual(lab.pair, before.reverse());
  assert.equal(widgets.get("[data-day-preview]").innerHTML, live);
  assert.deepEqual(Object.keys(event(lab, "Save", "lock")).sort(), ["formula", "stage", "step"]);
  const replay = widgets.get("[data-day-replay]").innerHTML;
  assert.ok(replay.includes(trial.totals.custom.attempts ?
    `${trial.totals.custom.correct} / ${trial.totals.custom.attempts} correct` : "No scored picks"));
  assert.match(replay, /Field &amp; Court/);
  save(event(lab, "Save", "draft"));
  const restored = {};
  const lockPage = show("lab", restored);
  assert.deepEqual(restored.formula, lab.formula);
  assert.match(lockPage, /Lock In My Rankings/);
  save(event(restored, "Save", "lock"));
  const second = {};
  const locked = show("second", second);
  assert.match(locked, /Field &amp; Court · Locked/);
  assert.doesNotMatch(locked, /data-day-name|data-day-weight|data-day-pick/);
  const roundTwo = event(second, "Save", "simulate");
  assert.deepEqual(Object.keys(roundTwo).sort(), ["stage", "step", "starterIds"].sort());
  save(roundTwo);

  const status = { completedWeeks: { week6: true } };
  const results = show("complete", {}, status);
  assert.match(results, /Final results/);
  assert.match(results, /Predictions saved before play/);
  assert.match(results, /data-week-complete="6"/);
  assert.match(results, /Field &amp; Court/);
  assert.doesNotMatch(results, /data-day-ballot|data-day-weight|data-day-save|reviewed the results/i);
  const published = renderPoll(project(), { tab: "ballot" }, status);
  assert.doesNotMatch(published, /data-poll-add|data-save-ballot/);
  assert.deepEqual(project().poll.ballot, project().poll.editions[0].ballot);
  const bad = project();
  bad.gameDay.history[1].formula.margin = 0;
  assert.throws(() => validateGameDay(bad.gameDay, bad.poll, bad.roster));
  for (const round of [0, 11, 12]) {
    const history = show("complete", { tab: "history", round }, status);
    assert.match(history, /Season accuracy/);
    assert.match(history, /Elo rankings/);
    assert.match(history, /data-stat-name="Change in Elo rating"/);
    assert.match(history, /Previous/);
    assert.match(history, /My rank|Round 11 · Pregame/);
    if (round) assert.match(history, /Pregame expectations and Elo changes/);
    assert.doesNotMatch(history, /data-day-save/);
  }
});
