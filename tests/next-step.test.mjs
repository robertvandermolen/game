// Pure fictional league records only. Use the backend's own completion, access
// and projection rules followed by the student's normal response validation.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import { nextStep } from "../site/assets/next-step.js";
import { validateRecord } from "../site/assets/api.js";
import { stageForRecord } from "../site/assets/progression.js";

const require = createRequire(import.meta.url);
const { sports, fixture, at, selection } = require("./fixtures/board.cjs");
const League = require("../backend/apps_script/League.gs");
const Week2 = require("../backend/apps_script/Week2.gs");
const Reset = require("../backend/apps_script/WeekReset.gs");
const scope = { LeagueCore: League, Week2Core: Week2 };
runInNewContext(await readFile(new URL("../backend/apps_script/Core.gs", import.meta.url), "utf8"), scope);
const Storage = scope.SportsStorage;
const all = [1, 2, 3, 4, 5, 6];
function project(state, open) {
  const weeks = Object.fromEntries(all.map(n => ["week" + n, open.includes(n)]));
  const row = { gameId: "league-001", state: { version: 1, updatedAt: at, receipts: [], ...state } };
  return validateRecord(Storage.publicRecord(row, Storage.normalizeFeatures({ weeks }).features));
}

test("no Continue target for an unregistered week or an unavailable tool", () => {
  const record = { league: { complete: true }, features: { startingLineup: true },
    progression: { currentWeek: "week2", unlockedWeeks: { week2: true, week8: true, week16: true },
      completedWeeks: { week1: true, week2: false }, availableWeeks: { week2: false } } };
  assert.deepEqual(nextStep(record), { week: 2, laterWeek: 8, latest: 1, task: null, status: "waiting" });
  record.progression.availableWeeks.week2 = true;
  assert.equal(nextStep(record, { startingLineup: false }).task, null);
  record.progression.currentWeek = "week8";
  record.progression.availableWeeks.week8 = true;
  assert.deepEqual(nextStep(record), { week: 8, laterWeek: 16, latest: 1, task: null, status: "waiting" });
});

for (const sport of sports) test(sport + " resumes the next saved step through all six weeks", () => {
  for (const open of [[], all]) {
    const setup = project({ sport }, open);
    assert.equal(stageForRecord(setup), "team-creation");
    assert.equal(nextStep(setup).task, null);
  }
  const f = fixture(sport);
  const organization = { ...f.org, organizationId: "10000000-0000-4000-8000-000000000001",
    creationStatus: "created", createdAt: at };
  let league = Reset.resetFrom(f.state, organization, "week1").league;
  const save = (type, action) => {
    league = League.apply(league, organization, { type, recordedAt: at, ...action });
  };
  let useLegacy = false;
  const read = (open = all) => {
    const record = project({ sport, organization, league }, open);
    if (useLegacy && record.league.boardReports?.meeting1) delete record.league.boardReports.meeting1.brief;
    return record;
  };
  function check(week, page, focus, open) {
    const record = read(open), before = JSON.stringify(record);
    const step = nextStep(record);
    assert.deepEqual([step.week, step.status, step.task?.page, step.task?.focus], [week, "active", page, focus]);
    assert.ok(step.task.description.trim());
    assert.equal(JSON.stringify(record), before, "navigation is read-only");
    assert.deepEqual(nextStep(JSON.parse(before)), step, "fresh session, same destination");
    return record.league;
  }
  function caughtUp(latest) {
    const step = nextStep(read(all.slice(0, latest)));
    assert.deepEqual([step.status, step.task, step.latest], ["caught-up", null, latest]);
  }
  assert.equal(nextStep(read([])).status, "waiting");
  const blocked = nextStep(read([6]));
  assert.deepEqual([blocked.week, blocked.laterWeek, blocked.status, blocked.task], [1, 6, "waiting", null]);
  for (const playerId of f.state.signedIds) {
    check(1, "recruiting", null);
    save("sign", { playerId });
  }
  caughtUp(1);
  const choices = f.state.week2.decisions.map(({ slotId, starterId, alternativeId, rateId }) =>
    ({ slotId, starterId, alternativeId, rateId }));
  for (const n of [0, 1, 2, 3]) {
    if (n) save("lineup", { decisions: choices.slice(0, n), confirm: false });
    check(2, "lineup", n === 3 ? "confirm-lineup" : "decision-" + n);
  }
  save("lineup", { decisions: choices, confirm: true });
  caughtUp(2);
  check(3, "playing-time", "open-season");
  save("seasonAdvance");
  const { season } = check(3, "playing-time", "compare", [3, 6]);
  const pair = season.pairs[0];
  const decision = { starterId: pair.starterId, reserveId: pair.reserveId, statisticId: pair.statisticIds[0], adjustment: "same" };
  save("playingTime", { decision, confirm: false });
  check(3, "playing-time", "confirm-playing-time");
  save("playingTime", { decision, confirm: true });
  caughtUp(3);

  check(4, "board-report", "brief-start", [4, 6]);
  useLegacy = true;
  const meeting = check(4, "board-report", "report-0", [4, 6]).boardReports.meeting1;
  const full = selection(meeting.evidence, "comparison", "target");
  const report = (edits, confirm = false) => save("boardReport", { meetingId: "meeting1", selection: { ...full, ...edits }, confirm });
  for (const [gap, focus] of [[{ alternativeId: null }, "report-0"], [{ rateId: null }, "report-1"],
    [{ target: null }, "report-2"], [{ target: 0 }, "confirm-report"]]) {
    report(gap);
    check(4, "board-report", focus);
  }
  const stale = read();
  stale.league.boardReports.meeting1.draft.staleSections = ["lineup"];
  assert.equal(nextStep(stale).task.focus, "report-1");
  report({}, true);
  report({ rateId: null });
  useLegacy = false;
  caughtUp(4);

  check(5, "coaches-poll", "open-poll");
  save("pollAdvance", { checkpoint: "opening" });
  const day = (stage, step, rest) => save("gameDay", { change: { stage, step, ...rest } });
  function vote(week) {
    const open = [week];
    const { poll } = check(week, "coaches-poll", "rank", open);
    const order = poll.teams.map(t => t.id), proof = order[0] + ":record";
    function choose(order, evidenceId, confirm = false) {
      save("ballot", { order, evidenceId, confirm });
    }
    choose(order.slice(0, 3), null);
    check(week, "coaches-poll", "rank", open);
    choose(order, null);
    check(week, "coaches-poll", "evidence", open);
    choose(order, proof);
    check(week, "coaches-poll", "review-ballot", open);
    choose(order, proof, true);
  }
  vote(5);
  caughtUp(5);
  check(6, "game-day", "prepare");
  day("prepare", "prepare");
  const { gameDay: first, roster } = check(6, "game-day", "matchup");
  const upsetId = first.predictions.flatMap(g => [g.homeId, g.awayId].filter(id =>
    [g.picks.poll, g.picks.elo].some(pick => pick && pick !== id)))[0];
  const pick = { upsetId, starterIds: first.starterIds };
  day("first", "draft", pick);
  check(6, "game-day", "matchup");
  day("first", "simulate", pick);
  check(6, "game-day", "lab");
  const formula = { ...globalThis.RankingCore.defaults(sport), name: "" };
  day("lab", "draft", { formula });
  check(6, "game-day", "lock");
  formula.name = "Hills Index";
  day("lab", "lock", { formula });
  const { starterIds } = check(6, "game-day", "matchup").gameDay;
  const reserve = roster.find(p => !starterIds.includes(p.id) && roster.some(s => starterIds.includes(s.id) && s.position === p.position));
  starterIds[starterIds.findIndex(id => roster.find(p => p.id === id).position === reserve.position)] = reserve.id;
  day("second", "draft", { starterIds });
  check(6, "game-day", "lineup");
  day("second", "simulate", { starterIds });
  caughtUp(6);

  const archive = structuredClone(league.gameDay);
  save("lineup", { decisions: choices.slice(0, 2), confirm: false });
  assert.equal(check(2, "lineup", "decision-2").gameDay, undefined);
  save("lineup", { decisions: choices, confirm: true });
  caughtUp(6);
  assert.deepEqual(league.gameDay, archive);
  league = Reset.resetFrom(league, organization, "week4").league;
  check(4, "board-report", "brief-start");
});

test("Team Home follows the saved coaching engine and only counts personal decisions", () => {
  const record = { features: { coach: true }, league: { coach: { stage: "call" } },
    progression: { currentWeek: "week7", completedWeeks: {}, unlockedWeeks: { week7: true }, availableWeeks: { week7: true } } };
  for (const [version, minimum] of [[undefined, 3], [1, 3], [2, 8], [3, 8]]) {
    const game = record.league.coach.game = { version, calls: [], automaticCount: 4 };
    assert.match(nextStep(record).task.description, new RegExp("call 1 of " + minimum));
    game.calls.length = minimum - 1;
    assert.match(nextStep(record).task.description, new RegExp("call " + minimum + " of " + minimum));
    game.calls.length = minimum;
    assert.doesNotMatch(nextStep(record).task.description, /call [0-9]+ of/);
  }
});
