import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { statHelp, seasonStatHelp, reportTerm } from "../site/assets/stat-help.js";
const require = createRequire(import.meta.url);
const League = require("../backend/apps_script/League.gs");
const Week2 = require("../backend/apps_script/Week2.gs");
const sports = ['mens-basketball', 'womens-basketball', 'mens-soccer', 'womens-soccer', 'mens-volleyball', 'womens-volleyball', 'football', 'baseball', 'softball'];

test("current and historical ranking tables distinguish Elo rank from rating points", () => {
  for (const sport of sports) {
    assert.match(statHelp({key:"eloRank"},sport).description,/higher Elo rating.*share a place/);
    assert.match(reportTerm("Elo rank",sport),/data-stat-name="Elo rank"/);
    assert.match(reportTerm("Elo",sport,"Pregame ranks · lower is better"),/data-stat-name="Elo rank"/);
    assert.match(reportTerm("Elo",sport,"Locked before Round 12"),/data-stat-name="Elo rating"/);
  }
});

// Check published definitions against the real configuration, not a duplicated
// list of expected stat keys. Fixtures are pure and never serve a game.
test("stat help covers every configured statistic and every rate in all nine sports", () => {
  for (const sport of sports) {
    const organization = { sport, homeCity: "Fixture City", nickname: "Mustangs", primaryColor: "#0D2C6C", secondaryColor: "#61AEE1", logoId: "mustangs" };
    const state = League.create({ sport, organization, seed: "stat-help-fictional-seed-01", leagueId: "stat-help-fictional-league" });
    for (const allowed of [false, true]) {
      const league = Week2.gateLeague(League.project(state, organization), allowed);
      for (const column of [...league.config.rosterColumns, ...league.config.statColumns]) {
        const help = statHelp(column, sport, league.rates);
        assert.ok(help?.name && help?.description, sport + ": " + column.key);
        assert.equal(help.description.includes("undefined"), false);
      }
    }
    for (const rate of Week2.catalog(sport)) {
      // Match the validated student projection, which omits expression terms.
      const publicRate = Object.fromEntries(Object.entries(rate).filter(([key]) => !["numeratorTerms", "denominatorTerms"].includes(key)));
      for (const mode of ["totals", "rates"]) {
        const help = statHelp({ key: (mode === "totals" ? "total:" : "rate:") + rate.id, mode, rateId: rate.id }, sport, [publicRate]);
        assert.ok(help.name && help.description, sport + ": " + rate.id);
        assert.doesNotMatch(help.description, /undefined|\[object Object\]/);
        for (const term of [...rate.numeratorTerms, ...rate.denominatorTerms]) assert.ok(statHelp({ key: term.key }, sport), sport + ": raw denominator " + term.key);
      }
    }
  }
});

test("stat explanations distinguish sport meanings without showing calculated rates in raw definitions", () => {
  assert.equal(statHelp({ key: "gp" }, "basketball").name, "Games played");
  assert.match(statHelp({ key: "gp" }, "volleyball").description, /matches/);
  assert.match(statHelp({ key: "assists" }, "volleyball").description, /kill/);
  assert.match(statHelp({ key: "assists" }, "soccer").description, /goal/);
  assert.match(statHelp({ key: "blocks" }, "basketball").description, /field-goal/);
  assert.match(statHelp({ key: "blocks" }, "volleyball").description, /net/);
  assert.match(statHelp({ key: "fgm" }, "basketball").description, /two-point/);
  assert.match(statHelp({ key: "fgMade" }, "football").description, /kicks/);
  assert.match(statHelp({ key: "ip" }, "baseball").description, /not decimal tenths/);
  for (const key of ["gp", "fga", "shots", "attacks", "ab", "outs"]) assert.doesNotMatch(statHelp({ key }, "basketball").description, /divided|percentage|best|recommended/);
  for (const key of ["name", "position", "number", "salary", "age", "unknown"]) assert.equal(statHelp({ key }, "basketball"), null);
});

test("selected totals and rates explain composite numerators, denominators and proper scaling", () => {
  const lookup = (sport, id, mode = "rates") => statHelp({ key: (mode === "rates" ? "rate:" : "total:") + id }, sport, Week2.catalog(sport));
  assert.match(lookup("basketball", "points:minutes").description, /points scored.*divided by.*minutes played/i);
  assert.match(lookup("basketball", "fgm:fga").description, /multiplied by 100 to show a percentage/);
  assert.match(lookup("volleyball", "hitting:attacks").description, /kills − attack errors/);
  assert.equal(lookup("baseball", "battingAverage", "totals").name, "Hits total");
  assert.match(lookup("baseball", "onBase").description, /hits \+ walks \+ hit by pitch/);
  assert.match(lookup("baseball", "onBase").description, /at-bats \+ walks \+ hit by pitch \+ sacrifice flies/);
  assert.match(lookup("baseball", "slugging").description, /hits \+ doubles \+ 2 × triples \+ 3 × home runs/);
  assert.match(lookup("baseball", "strikeouts:innings").description, /multiplied by 3/);
  assert.match(lookup("baseball", "era").description, /multiplied by 27 \(nine innings\)/);
  assert.match(lookup("softball", "era").description, /multiplied by 21 \(seven innings\)/);
  assert.match(lookup("soccer", "saves:shotsFaced").description, /goalkeeper saves \+ goals allowed/);
  assert.equal(statHelp({ key: "rate:unknown" }, "basketball", []), null);
});


test("current-season stat help covers simulation opportunities and preserves sport meanings without historical copy", () => {
  const newKeys = ['snaps', 'plateAppearances', 'runs', 'hitsAllowed', 'walksAllowed', 'pointsAllowed', 'extraPoints', 'extraPointAttempts', 'offensiveRebounds', 'defensiveRebounds', 'shotsFaced'];
  for (const sport of sports) {
    for (const key of ['gp', 'minutes', 'goals', ...newKeys]) {
      const help = seasonStatHelp({ key }, sport);
      assert.ok(help?.name && help.description);
      assert.doesNotMatch(help.description, /last season|last-season/i);
    }
    for (const rate of Week2.catalog(sport)) {
      const help = seasonStatHelp({ key: 'total:' + rate.id, mode: 'totals', rateId: rate.id }, sport, [rate]);
      assert.doesNotMatch(help.description, /last season|last-season/i);
      assert.match(help.description, /current-season total/);
    }
  }
  assert.match(seasonStatHelp({ key: 'assists' }, 'soccer').description, /goal/);
  assert.match(seasonStatHelp({ key: 'assists' }, 'volleyball').description, /kill/);
  assert.match(seasonStatHelp({ key: 'blocks' }, 'volleyball').description, /net/);
});
