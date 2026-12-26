import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { controllerRecord, controllerHarness, click } from "./fixtures/controller.mjs";
import { validateLeague } from "../site/assets/api.js";
import { money } from "../site/assets/management.js";
import { createFixtureLeague } from "./fixtures/league.cjs";

const require = createRequire(import.meta.url);
const League = require("../backend/apps_script/League.gs");
const Week2 = require("../backend/apps_script/Week2.gs");
const sports = ["mens-basketball", "womens-basketball", "mens-soccer", "womens-soccer",
  "mens-volleyball", "womens-volleyball", "football", "baseball", "softball"];

function recruitingFixture(sport, version = 4) {
  const record = controllerRecord("USD", sport), organization = record.organization;
  record.features.recruiting = record.features.recruitingHistory = true;
  let state = createFixtureLeague(League, { sport, organization, seed: "test-recruiting-board-" + sport,
    leagueId: "test-recruiting-board" }, version);
  function project() {
    const league = Week2.gateLeague(League.project(state, organization), false);
    league.opponents = league.opponents.map(({ id, roster, lastSeasonRecord, ...team }) =>
      ({ id, team, lastSeasonRecord, rosterCount: roster.length }));
    record.league = validateLeague(league);
  }
  function sign(playerId) {
    state = League.apply(state, organization, { type: "sign", playerId });
    record.version++;
    project();
  }
  project();
  return { record, sign };
}

function openBoard({ record, sign }, width = 1280) {
  const env = controllerHarness(record, width);
  Object.defineProperty(env.session, "record", { get: () => structuredClone(record) });
  env.session.sign = async id => sign(id);
  return { ...env, find: selector => env.root.querySelector(selector),
    rows: () => env.root.querySelectorAll("[data-select-player]").map(row => row.dataset.selectPlayer),
    dialog: env.document.body.querySelector("dialog") };
}

for (const sport of sports) test(sport + " filters by real openings, confirms the cost and updates the extra spot only after a saved signing", async () => {
  const fixture = recruitingFixture(sport);
  const { record } = fixture, first = record.league;
  const env = openBoard(fixture, 375);
  const { find, rows, dialog } = env;
  const need = key => find('[data-recruit-need="' + key + '"]');
  try {
    assert.ok(find(".recruiting-banner").textContent.includes(money(first.budget)));
    assert.match(find(".recruiting-banner").textContent, new RegExp("Open roster spots" + (first.totalSpots - first.roster.length)));
    assert.ok(need(""));
    assert.deepEqual(rows(), first.candidates.map(p => p.id));
    assert.match(find(".recruit-key").textContent, /◆ Required position.*★ Shortlist/);
    const positions = find("#recruit-position").querySelectorAll("option").slice(1);
    assert.deepEqual(positions.map(item => item.value), first.config.positions.map(p => p.position));
    assert.deepEqual(positions.filter(item => item.textContent.startsWith("◆")).map(item => item.value), first.openings.map(p => p.position));
    for (const item of first.openings) {
      assert.ok(need(item.position).textContent.includes(item.label));
      click(env, need(item.position));
      assert.equal(find("#recruit-position").value, item.position);
      assert.equal(need(item.position).getAttribute("aria-pressed"), "true");
      assert.deepEqual(rows(), first.candidates.filter(p => p.position === item.position).map(p => p.id));
    }
    click(env, need(""));
    assert.deepEqual(rows(), first.candidates.map(p => p.id));
    assert.equal(find("[data-rate-statistic], .rate-calculation"), null);

    const position = first.openings[0].position;
    function cheapest() {
      return record.league.candidates.filter(p => p.position === position && p.recruitable).sort((a,b) => a.salary - b.salary)[0];
    }
    for (const extra of [false, true]) {
      const player = cheapest();
      click(env, find('[data-select-player="' + player.id + '"]'));
      assert.equal(env.document.activeElement, find(".roster-sidebar"));
      click(env, find("[data-back-to-recruits]"));
      assert.equal(env.document.activeElement.dataset.select, player.id);
      click(env, find("[data-sign]"));
      assert.equal(dialog.open, true);
      const preview = player.signingPreview;
      assert.equal(preview.usesDiscretionary, extra);
      assert.ok(dialog.textContent.includes(money(player.salary)));
      assert.ok(dialog.textContent.includes(money(preview.budgetAfter)));
      assert.ok(dialog.textContent.includes(preview.openingsAfter.map(item => item.position).join(" · ")));
      assert.ok(dialog.textContent.includes("Open spots after signing" + preview.spotsAfter));
      assert.match(dialog.textContent, extra ? /Used by this signing/ : /Still available/);
      click(env, dialog.querySelector("[data-confirm-sign]"));
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(dialog.open, false);
      assert.ok(find(".signing-result").textContent.includes(player.name));
      assert.ok(find(".recruiting-banner").textContent.includes(money(preview.budgetAfter)));
      assert.equal(need(position), null);
      assert.equal(!!need(""), !extra);
      const option = find("#recruit-position").querySelector('option[value="' + position + '"]');
      if (extra) {
        assert.equal(option, null);
        assert.ok(find(".used").textContent.includes(position));
        assert.ok(record.league.candidates.filter(p => p.position === position).every(p => !rows().includes(p.id)));
      } else assert.equal(option.textContent.includes("◆"), false);
    }
    env.navigate("#/recruiting-history");
    assert.equal(find(".history-table").querySelector("tbody").querySelectorAll("tr").length, first.candidates.length);
    assert.match(find(".history-table").textContent, /Signed · Additional spot/);
    const finances = () => find(".history-finances").querySelectorAll("dd").map(n => n.textContent);
    const amounts = () => [first.startingBudget, first.startingBudget - record.league.budget, record.league.budget].map(n => money(n));
    assert.deepEqual(finances(), amounts());
    while (!record.league.complete) fixture.sign(record.league.candidates.find(p => p.recruitable).id);
    env.navigate("#/home");
    assert.doesNotMatch(env.root.textContent, /recruiting (budget|funds)|budget left/i);
    assert.equal(find(".banner-numbers").querySelectorAll("dt").length, 2);
    env.navigate("#/recruiting-history");
    assert.deepEqual(finances(), amounts());
    assert.match(find(".history-finances").textContent, /Original recruiting budget.*Total recruiting expenditures.*Unspent recruiting funds/s);
    assert.equal(find(".rate-calculation"), null);
  } finally { env.controller.dispose(); }
});

test("football keeps a blocked candidate inspectable with the server's reason and no signing action", () => {
  const fixture = recruitingFixture("football");
  const { record } = fixture;
  for (let index = 0; index < 3; index++) {
    const expensive = record.league.candidates.filter(p => p.recruitable && !p.signingPreview.usesDiscretionary)
      .sort((a,b) => b.salary - a.salary)[0];
    fixture.sign(expensive.id);
  }
  const blocked = record.league.candidates.find(p => !p.recruitable &&
    record.league.openings.some(item => item.position === p.position));
  assert.ok(blocked);
  const env = openBoard(fixture);
  try {
    const row = env.find('[data-select-player="' + blocked.id + '"]');
    assert.match(row.textContent, /Budget shortfall/);
    click(env, row);
    assert.equal(env.find(".signing-reason").textContent, blocked.signingBlockReason);
    assert.equal(env.find("[data-sign]").disabled, true);
    assert.equal(env.find("[data-sign]").textContent, "Signing unavailable");
    click(env, env.find("[data-sign]"));
    env.controller.testing.openSigning(blocked.id);
    assert.equal(env.dialog.open, false);
    click(env, env.find("[data-profile]"));
    assert.equal(env.find(".signing-reason").textContent, blocked.signingBlockReason);
    assert.equal(env.find("[data-sign]").disabled, true);
  } finally { env.controller.dispose(); }
});

test("legacy projections and the earlier server preserve the required-only roster and never promise an extra spot", () => {
  for (const version of [1, 2, 3]) {
    const fixture = recruitingFixture("womens-basketball", version);
    const league = fixture.record.league;
    if (version === 1) for (const player of league.candidates) delete player.signingPreview;
    const env = openBoard(fixture);
    try {
      assert.equal(league.totalSpots, 12);
      assert.equal(league.budget, 420000);
      assert.equal(env.find('[data-recruit-need=""]'), null);
      assert.equal(env.rows().length, league.candidates.filter(p => league.openings.some(item => p.position === item.position)).length);
      const player = league.candidates.find(p => p.recruitable);
      env.controller.testing.openSigning(player.id);
      assert.doesNotMatch(env.dialog.textContent, /Additional spot|Any position/);
      assert.ok(env.dialog.textContent.includes(money(league.budget - player.salary)));
      assert.match(env.dialog.textContent, /Open spots after signing2/);
    } finally { env.controller.dispose(); }
  }
});
