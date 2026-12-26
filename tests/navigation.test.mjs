// Nonplayable controller checks use only fictional records, the pure server
// projection and mocked calls. No browser, transport or persisted student data.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { click, controllerHarness } from "./fixtures/controller.mjs";
import { validateRecord } from "../site/assets/api.js";

const require = createRequire(import.meta.url);
const { fixture, selection, sports, at } = require("./fixtures/board.cjs");
const LeagueCore = require("../backend/apps_script/League.gs");
const Week2Core = require("../backend/apps_script/Week2.gs");
const ranking = require("../site/assets/rankings.js");
const Storage = vm.runInNewContext(
  readFileSync(new URL("../backend/apps_script/Core.gs", import.meta.url), "utf8") + "\nSportsStorage",
  { LeagueCore, Week2Core }
);
const all = [1, 2, 3, 4, 5, 6];

function project(org, league, open = all) {
  const organization = { ...org, organizationId: "10000000-0000-4000-8000-000000000001", creationStatus: "created", createdAt: at };
  const row = { gameId: "league-001", state: { sport: org.sport, organization, league, version: 8, updatedAt: at, receipts: [] } };
  const weeks = Object.fromEntries([...all, 7, 8].map(n => ["week" + n, open.includes(n)]));
  const { features } = Storage.normalizeFeatures({ weeks });
  return validateRecord(structuredClone(Storage.publicRecord(row, features)));
}

// Install student write methods before mounting so even an unexpected mutation
// on direct entry shows up. Never accept a write as part of browsing.
function browse(record, run, hash = "#/home") {
  const writes = [];
  const actions = ["sign", "shortlist", "recordInterview", "saveLineup", "ensureSeason", "savePlayingTime",
    "saveBoardReport", "advancePoll", "saveBallot", "saveGameDay", "saveCoach"];
  const methods = Object.fromEntries(actions.map(name => [name, async () => writes.push(name)]));
  const env = controllerHarness(record, 1280, { hash, methods });
  const find = selector => env.root.querySelector(selector);
  const press = (selector, area = env.root) => {
    const button = area.querySelector(selector);
    assert.ok(button && !button.disabled, "Expected an enabled button " + selector + " on " + env.location.hash);
    click(env, button);
  };
  try {
    run({ ...env, find, press });
    assert.deepEqual(writes, [], "Opening a page must not save, advance or play");
    assert.deepEqual(env.session.record, record);
  } finally {
    env.controller.dispose();
  }
}

function resume(record, week, page, control) {
  browse(record, ({ root, location, find, press }) => {
    assert.equal(root.querySelectorAll("[data-continue]").length, 1);
    const next = find("[data-continue]");
    const label = week === 3 && record.league.season ? "Adjust Playing Time" : [4,8].includes(week)
      ? "Continue Week " + week + " Report" : "Continue Week " + week;
    assert.equal(next.textContent.trim(), label);
    assert.equal(next.dataset.route, page);
    press("[data-continue]");
    assert.equal(location.hash.split("?")[0], "#/" + page);
    assert.ok(find(control), "Week " + week + " should open " + control);
  });
}

function decisions(state) {
  return state.week2.decisions.map(({ slotId, starterId, alternativeId, rateId }) =>
    ({ slotId, starterId, alternativeId, rateId }));
}

function earlyLeague(org) {
  const early = LeagueCore.create({ sport: org.sport, organization: org, seed: "navigation-fixture-" + org.sport, leagueId: "fixture-league" });
  const playerId = LeagueCore.project(early, org).candidates.find(p => p.recruitable).id;
  return LeagueCore.apply(early, org, { type: "sign", playerId, recordedAt: at });
}

for (const sport of sports) test(sport + " resumes saved work across all six weeks without playing or saving", () => {
  const { org, state, evidence } = fixture(sport, { generatorVersion: 3 });
  const apply = (league, action) => LeagueCore.apply(league, org, { recordedAt: at, ...action });
  resume(project(org, earlyLeague(org)), 1, "recruiting", "[data-sign]");
  const lineup = apply(state, { type: "lineup", decisions: decisions(state).slice(0, 1), confirm: false });
  resume(project(org, lineup), 2, "lineup", '[data-decision-index="1"]');
  const ready = structuredClone(state);
  delete ready.season;
  const opener = project(org, ready);
  assert.equal(opener.league.simulation.stage, "season");
  assert.ok(opener.league.simulation.fixtures.every(g => !("homeScore" in g) && !("awayScore" in g)));
  browse(opener, ({ find, press }) => {
    press("[data-continue]");
    assert.match(find("[data-simulation]").textContent, /Your team · 5 games.*Elsewhere in the league · 9 games/s);
    assert.equal(find("[data-season-start]").textContent.trim(), "Simulate First 5 Games");
    assert.equal(find('[data-review-before-sim][data-route="playing-time"]'), null);
    press('[data-review-before-sim][data-route="lineup"]');
    assert.ok(find("[data-save-lineup]"));
    press("[data-return-before-sim]");
    assert.ok(find("[data-season-start]"));
  });
  const { starterId, reserveId, statisticId, adjustment } = state.season.decision;
  const unconfirmed = structuredClone(state);
  unconfirmed.season.decision = null;
  const plan = apply(unconfirmed, { type: "playingTime", decision: { starterId, reserveId, statisticId, adjustment }, confirm: false });
  resume(project(org, plan), 3, "playing-time", '[data-save-playing-time="confirm"]');
  const report = { type: "boardReport", meetingId: "meeting1", selection: selection(evidence), confirm: true };
  const draft = apply(state, { ...report, confirm: false, selection: { ...report.selection, statisticId: null, playingTime: null } });
  const legacy = project(org, draft);
  resume(legacy, 4, "board-report", "[data-report-section]");
  delete legacy.league.boardReports.meeting1.brief;
  resume(legacy, 4, "board-report", '[data-report-section="2"][aria-pressed="true"]');
  const board = apply(draft, report);
  const nextTwo = project(org, board);
  resume(nextTwo, 5, "coaches-poll", "[data-poll-open]");
  browse(nextTwo, ({ find, press }) => {
    assert.equal(find("[data-poll-open]").textContent.trim(), "Simulate 2 Games");
    for (const page of ["lineup", "playing-time"]) {
      assert.match(find("[data-simulation]").textContent, /Your team · 2 games.*Elsewhere in the league · 2 games/s);
      press('[data-review-before-sim][data-route="' + page + '"]');
      assert.ok(find("[data-save-" + page + "]"));
      press("[data-return-before-sim]");
      assert.ok(find("[data-poll-open]"));
    }
  }, "#/coaches-poll");
  const opening = apply(board, { type: "pollAdvance", checkpoint: "opening" });
  const order = opening.poll.teamIds;
  const ranked = apply(opening, { type: "ballot", order: order.slice(0, 2), evidenceId: null, confirm: false });
  resume(project(org, ranked), 5, "coaches-poll", "[data-poll-add]");
  const voted = apply(ranked, { type: "ballot", order, evidenceId: order[0] + ":record", confirm: true });
  const bye = project(org, voted);
  browse(bye, ({find}) => {
    assert.match(find('[data-day-save="prepare"]').textContent, /Simulate League Games .* View Matchups/);
    assert.match(find('[data-assignment-week="6"]').textContent, /Your team has a bye.*Elsewhere in the league · 2 games/s);
    assert.ok(!find("[data-continue]"));
  });
  for (const page of ["game-day", "coaches-poll"]) browse(bye, ({ find }) => {
    assert.match(find("[data-simulation]").textContent, /Your team · 0 games · Bye.*Elsewhere in the league · 2 games/s);
    assert.equal(find("[data-review-before-sim]"), null);
  }, "#/" + page);
});

test("waiting, closed scouting, independently relocked and out-of-order weeks hide inaccessible tools", () => {
  const { org, state } = fixture("softball");
  const early = earlyLeague(org);
  browse(project(org, early, []), ({ root, find, press }) => {
    assert.equal(find("[data-continue]"), null);
    assert.ok(find(".assignment-status"));
    press('[data-route="roster"]');
    assert.ok(find("#roster-position"));
    assert.equal(find('[data-route="recruiting"]'), null);
    assert.equal(find('[data-route="lineup"]'), null);
    press('[data-route="front-office"]');
    assert.equal(root.querySelectorAll(".office-tile").length, 0);
  });
  browse(project(org, early, [1, 6]), ({ root, find, press }) => {
    assert.ok(find(".assignment-notice"));
    press('[data-route="front-office"]');
    assert.deepEqual(root.querySelectorAll(".office-tile").map(el => el.dataset.route).sort(), ["recruiting", "recruiting-history"]);
    press('.office-tile[data-route="recruiting-history"]');
    assert.ok(find("[data-history-status]"));
  });
  browse(project(org, state, [1, 2, 3]), ({ find, navigate, location }) => {
    assert.equal(find("[data-continue]"), null);
    assert.match(find(".assignment-status").textContent, /Week 3/i);
    for (const path of ["recruiting", "recruiting-history", "board-report", "coaches-poll", "game-day?section=elo"]) {
      navigate("#/" + path);
      assert.equal(location.hash, "#/home");
    }
  });
  browse(project(org, state, [1, 2, 4, 6]), ({ find, press, navigate, location }) => {
    press('[data-route="front-office"]');
    assert.ok(find('.office-tile[data-route="board-report"]'));
    assert.equal(find('.office-tile[data-route="press-row"]'), null);
    for (const page of ["schedule", "results", "press-row", "season-analysis", "playing-time", "game-day"]) {
      navigate("#/" + page);
      assert.equal(location.hash, "#/home");
    }
  });
});

test("My Team retains filters, Game Day links to recorded results and Front Office opens existing tools", () => {
  const { org, state } = fixture("baseball");
  browse(project(org, state), ({ find, press, location }) => {
    const nav = () => find(".management-header").querySelector("nav");
    assert.deepEqual(nav().querySelectorAll("[data-route]").map(el => el.textContent.trim()), ["Team Home", "My Team", "Game Day", "Front Office"]);
    assert.equal(nav().querySelector("[data-logout]"), null);
    assert.ok(find("[data-logout]"));
    press('[data-route="roster"]', nav());
    assert.equal(nav().querySelector("[aria-current]").dataset.route, "roster");
    const position = find("#roster-position");
    position.value = "P";
    position.trigger("change");
    for (const page of ["lineup", "season-analysis", "playing-time", "roster"]) {
      press('[data-route="' + page + '"]', find(".section-nav"));
      assert.equal(location.hash, "#/" + page);
    }
    assert.equal(find("#roster-position").value, "P");
    press('[data-route="schedule"]', nav());
    assert.ok(find("[data-season-game]"));
    assert.equal(find("[data-day-save]"), null);
    press("[data-season-game]");
    assert.ok(find(".season-box-score"));
    press('[data-route="front-office"]', nav());
    press('.office-tile[data-route="press-row"]');
    assert.ok(find("[data-press-story]"));
    press('[data-route="front-office"]', nav());
    assert.ok(find('.office-tile[data-route="board-report"][data-bm-start]'));
    assert.match(find("[data-bm-start]").textContent, /Start Week 4 Report/);
  });
});

test("Week 6 rankings open at the authorized stage, followed by automatic completion and a reopened lineup", () => {
  const { org, state, evidence } = fixture("womens-soccer");
  let saved = state;
  const apply = action => { saved = LeagueCore.apply(saved, org, { ...action, recordedAt: at }); };
  const day = (stage, step, fields) => apply({ type: "gameDay", change: { stage, step, ...fields } });
  apply({ type: "boardReport", meetingId: "meeting1", selection: selection(evidence), confirm: true });
  const before = project(org, saved);
  browse(before, ({ find }) => assert.ok(find("[data-poll-open]")), "#/coaches-poll");
  apply({ type: "pollAdvance", checkpoint: "opening" });
  const order = saved.poll.teamIds, evidenceId = order[0] + ":record";
  apply({ type: "ballot", order, evidenceId, confirm: true });
  day("prepare", "prepare");
  const first = project(org, saved);
  resume(first, 6, "game-day", "[data-day-pick]");
  browse(first, ({ find, press, navigate }) => {
    press('[data-route="front-office"]');
    assert.ok(find('.office-tile[data-section="elo"]'));
    assert.equal(find('.office-tile[data-section="custom"]'), null);
    navigate("#/game-day?section=custom");
    assert.equal(find("[data-day-weight]"), null);
  });
  browse(first, ({ find, press }) => {
    assert.match(find("[data-simulation]").textContent, /Your team · 1 game.*Elsewhere in the league · 1 game/s);
    press("[data-review-starters]");
    assert.ok(find(".gd-lineup").open);
    const pick = find("[data-day-pick]").dataset.dayPick;
    press("[data-day-pick]");
    press('[data-review-before-sim][data-route="playing-time"]');
    assert.ok(find('[data-week-complete="3"]'));
    press("[data-return-before-sim]");
    assert.equal(find('[data-day-pick="' + pick + '"]').attributes["aria-pressed"], "true");
    assert.ok(!find('[data-day-save="simulate"]').disabled);
  }, "#/game-day");
  const { predictions: [game], starterIds } = first.league.gameDay;
  const upsetId = game.picks.poll === game.homeId ? game.awayId : game.homeId;
  day("first", "simulate", { starterIds, upsetId });
  const lab = project(org, saved);
  resume(lab, 6, "game-day", "[data-day-build]");
  browse(lab, ({ find, press, location }) => {
    for (const key of ["elo", "custom", "comparison"]) {
      press('[data-route="front-office"]');
      press('.office-tile[data-section="' + key + '"]');
      assert.equal(location.hash, "#/game-day?section=" + key);
      assert.ok(find(key === "custom" ? "[data-day-weight]" : ".gd-ratings"));
    }
    press('[data-route="home"]');
    press("[data-continue]");
    assert.ok(find("[data-day-weight]"), "A prior history view must not hide the lab");
    find("[data-logout]").trigger("click");
    assert.equal(location.hash, "");
  });
  resume(lab, 6, "game-day", "[data-day-build]");
  day("lab", "lock", { formula: { ...ranking.defaults(org.sport), name: "Coastal Index" } });
  resume(project(org, saved), 6, "game-day", '[data-day-save="simulate"]');
  day("second", "simulate", { starterIds });
  const relocked = project(org, saved, [6]);
  assert.equal(relocked.progression.completedWeeks.week6, true);
  browse(relocked, ({ find }) => {
    assert.ok(find('[data-week-complete="6"]'));
    assert.equal(find("[data-day-save]"), null);
    assert.ok(find(".gd-tally"));
  }, "#/game-day");
  const complete = project(org, saved);
  browse(complete, ({ find }) => {
    assert.equal(find("[data-continue]"), null);
    assert.match(find(".assignment-status").textContent, /Week 6/i);
  });
  browse(project(org, saved, [...all, 7, 8]), ({ find, press }) => {
    assert.match(find("[data-simulation]").textContent, /Your team · 1 game.*Elsewhere in the league · 1 game/s);
    assert.ok(find('[data-coach-save="start"]'));
    press("[data-review-starters]");
    press('[data-review-before-sim][data-route="playing-time"]');
    assert.ok(find('[data-save-playing-time="confirm"]'));
    press("[data-return-before-sim]");
    assert.ok(find('[data-coach-save="start"]'));
  }, "#/coach");
  apply({ type: "lineup", decisions: decisions(saved), confirm: false });
  const reopened = project(org, saved);
  resume(reopened, 2, "lineup", '[data-save-lineup="confirm"]');
  browse(reopened, ({ root, find, press, navigate, location }) => {
    assert.ok(find(".assignment-notice"));
    press('[data-route="front-office"]');
    assert.equal(root.querySelectorAll(".office-tile").length, 0);
    for (const path of ["game-day?section=comparison", "schedule", "coaches-poll", "playing-time", "board-report", "press-row"]) {
      navigate("#/" + path);
      assert.equal(location.hash, "#/home");
    }
  });
  apply({ type: "lineup", decisions: decisions(saved), confirm: true });
  const restored = project(org, saved);
  assert.deepEqual(restored.league.gameDay, complete.league.gameDay);
  assert.deepEqual(restored.league.poll, complete.league.poll);
  assert.deepEqual(restored.league.season, complete.league.season);
});


test("an eligible student's direct entry, refresh and review are inert until a single explicit season start", async () => {
  const { org, state, evidence } = fixture("football");
  const ready = structuredClone(state);
  delete ready.season;
  const projected = project(org, ready);
  const wait = Promise.withResolvers();
  let calls = 0;
  const env = controllerHarness(projected, 375, { hash: "#/playing-time",
    methods: { ensureSeason: async () => { calls++; await wait.promise; } } });
  const find = key => env.root.querySelector(key);
  try {
    assert.ok(find("[data-season-start]"));
    await env.controller.testing.reload();
    env.navigate("#/home");
    click(env, find("[data-continue]"));
    assert.equal(calls, 0);
    const play = find("[data-season-start]");
    click(env, play);
    assert.match(find(".working-notice").textContent, /Simulating your first five/);
    assert.ok(find("[data-season-start]").disabled);
    click(env, play);
    assert.equal(calls, 1);
    wait.resolve();
    await new Promise(resolve => setImmediate(resolve));
  } finally { env.controller.dispose(); }
  browse(project(org, ready, [3]), ({ find }) => {
    assert.ok(find("[data-season-start]"));
    assert.equal(find("[data-review-before-sim]"), null);
  }, "#/playing-time");
  const report = LeagueCore.apply(state, org, { type: "boardReport", meetingId: "meeting1",
    selection: selection(evidence), confirm: true, recordedAt: at });
  browse(project(org, report, [5]), ({ find }) => {
    assert.ok(find("[data-poll-open]"));
    assert.equal(find("[data-review-before-sim]"), null);
  }, "#/coaches-poll");
});

test("Week 8 direct routes follow the unlock, Continue resumes the draft and completed reports leave Team Home", () => {
  const {ready,save,pick} = require("./fixtures/meetings.cjs");
  const f = ready("softball",8);
  const direct = "#/board-meeting-2";
  const open = () => project(f.org,f.state,[8]);
  browse(project(f.org,f.state),({find,location}) => {
    assert.equal(location.hash,"#/home");
    assert.equal(find("[data-bm-start]"),null);
    assert.equal(find('[data-route="board-meeting-2"]'),null);
  },direct);
  browse(open(), ({find}) => {
    assert.equal(find("[data-bm-start]").textContent.trim(), "Start Week 8 Report");
    assert.equal(find("[data-bm-editor]"),null);
  },direct);
  const {bank} = save(f,8);
  const ids = pick(bank);
  save(f,8,{team:ids.team});
  resume(open(),8,"board-meeting-2",'[data-bm-step="1"][aria-pressed="true"]');
  save(f,8,ids,true);
  browse(open(),({find,navigate}) => {
    assert.equal(find("[data-continue]"),null);
    navigate("#/front-office");
    assert.ok(find('.office-tile[data-route="board-meeting-2"]'));
    assert.equal(find('.office-tile[data-route="board-report"]'),null);
    navigate(direct);
    assert.ok(find('[data-week-complete="8"]'));
    assert.ok(find(".bm-prep"));
    assert.ok(find("[data-bm-switch]"));
  });
});

for (const week of [4, 8]) test("Week " + week + " starts once on an intentional assignment action and opens the saved builder", async () => {
  const {ready, save, pick} = require("./fixtures/meetings.cjs");
  const f = ready("softball", week, {generatorVersion:4});
  const before = project(f.org, f.state, [week]);
  const page = week === 4 ? "board-report" : "board-meeting-2";
  const key = week === 4 ? "meeting1" : "meeting2";
  const {bank} = save(f, week);
  const after = project(f.org, f.state, [week]);
  for (const hash of ["#/home", "#/front-office"]) {
    const wait = Promise.withResolvers();
    let count = 0;
    const env = controllerHarness(before, 390, { hash, methods: {
      async saveBoardReport(meeting, selection, confirmed) {
        count++;
        assert.equal(meeting, key);
        assert.deepEqual(structuredClone(selection), {version:2, start:true});
        assert.equal(confirmed, false);
        await wait.promise;
        Object.defineProperty(env.session,"record",{get: () => structuredClone(after)});
      }
    }});
    try {
      const find = s => env.root.querySelector(s);
      await env.controller.testing.reload();
      assert.equal(count, 0);
      const button = find("[data-bm-start]");
      assert.match(button.textContent, new RegExp("Start Week " + week + " Report"));
      click(env, button);
      click(env, button);
      assert.equal(count, 1);
      assert.match(find(".working-notice").textContent, /Preparing your report/);
      assert.equal(find("[data-bm-start]").disabled, true);
      assert.ok(!find("[data-bm-editor]"));
      wait.resolve();
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(env.location.hash, "#/" + page);
      assert.ok(find("[data-bm-editor]"));
      assert.match(find(".bm-introduction").textContent, /two-page handout and four editable slides/);
      assert.ok(!find("[data-bm-start]"));
      env.navigate("#/home");
      click(env, find("[data-continue]"));
      assert.ok(find("[data-bm-editor]"));
      assert.equal(count,1);
    } finally { env.controller.dispose(); }
  }
  save(f,week,pick(bank),true);
  browse(project(f.org,f.state,[week]),({find,press}) => {
    assert.match(find(".home-reports").textContent,/✓ View Board Report/);
    press('[data-route="' + page + '"]',find(".home-reports"));
    assert.ok(find('[data-week-complete="' + week + '"]'));
  });
});

test("Week 6 entry plays only a pending bye, then shows the two recorded polls and the underdogs", async () => {
  const {ready,save,pick} = require("./fixtures/meetings.cjs");
  const f = ready("mens-soccer",4,{generatorVersion:4});
  save(f,4,pick(save(f,4).bank),true);
  const apply = change => { f.state = LeagueCore.apply(f.state, f.org, {...change, recordedAt:at}); };
  apply({type:"pollAdvance",checkpoint:"opening"});
  apply({type:"ballot",order:f.state.poll.teamIds,evidenceId:"student:record",confirm:true});
  const before = project(f.org,f.state,[6]);
  const original = structuredClone(f.state);
  apply({type:"gameDay",change:{stage:"prepare",step:"prepare"}});
  const after = project(f.org,f.state,[6]);
  const alternative = LeagueCore.apply(original,f.org,{type:"pollAdvance",checkpoint:"nightOff",recordedAt:at});
  const optional = project(f.org,alternative,[5,6]);
  assert.deepEqual(after.league.gameDay, optional.league.gameDay);
  assert.deepEqual(after.league.poll.editions, optional.league.poll.editions);
  for (const hash of ["#/home","#/game-day"]) {
    const wait = Promise.withResolvers();
    let calls = 0;
    const env = controllerHarness(before,390,{hash,methods:{async saveGameDay(change) {
      calls++;
      assert.deepEqual(structuredClone(change),{stage:"prepare",step:"prepare"});
      await wait.promise;
      Object.defineProperty(env.session,"record",{get: () => structuredClone(after)});
    }}});
    try {
      const find = s => env.root.querySelector(s);
      assert.equal(calls,0);
      const start = find('[data-day-save="prepare"]');
      click(env,start);
      click(env,start);
      assert.equal(calls,1);
      assert.ok(find('[data-day-save="prepare"]').disabled);
      assert.match(find(".working-notice").textContent,/Simulating league games/);
      wait.resolve();
      await new Promise(resolve=>setImmediate(resolve));
      assert.equal(env.location.hash,"#/game-day");
      assert.ok(find("[data-day-pick]"));
      assert.match(find(".gd-away").textContent,/While you were away/);
      assert.equal(find('[data-day-save="prepare"]'),null);
      click(env,find("[data-bye-poll]"));
      assert.equal(find("[data-poll-edition]").value,"2");
      assert.equal(calls,1);
    } finally {env.controller.dispose();}
  }
  browse(optional,({find,press})=>{
    assert.equal(find('[data-day-save="prepare"]'),null);
    press("[data-continue]");
    assert.ok(find("[data-day-pick]"));
    assert.ok(find(".gd-away"));
  });
});
