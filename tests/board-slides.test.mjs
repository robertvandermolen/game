// Nonplayable, fictional data only. Inspect the actual OOXML, including the
// spreadsheets PowerPoint opens when a student chooses Edit Data.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { selectedEvidence } from "../site/assets/board-data.js";
import { slideBytes } from "../site/assets/board-slides.js";

const require = createRequire(import.meta.url);
const { fixture, selection, sports, at } = require("./fixtures/board.cjs");
const Board = require("../backend/apps_script/Board.gs");
const inspector = fileURLToPath(new URL("./inspect_board_slides.py", import.meta.url));
const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

async function inspect(report, portraits = new Map(), logo = null) {
  const before = structuredClone(report);
  const input = Buffer.from(await slideBytes(report, { logo, portraits }));
  assert.deepEqual(report, before, "downloading must never change a draft or a confirmation");
  const slides = JSON.parse(execFileSync("python3", [inspector], { input }));
  assert.equal(slides.length, 4);
  for (const slide of slides) {
    assert.ok(slide.text.trim(), "native editable text on each slide");
    assert.doesNotMatch(slide.text, /undefined|NaN|Infinity|recommended|correct choice|grade:/i);
  }
  return slides;
}

function includes(text, value) {
  assert.ok(text.toLowerCase().includes(String(value).toLowerCase()), JSON.stringify({ value, text }));
}

for (const sport of sports) test(sport + " · editable PowerPoints use only the selected board evidence", async () => {
  const { evidence, state, league } = fixture(sport, { branding: { homeCity: "St. René & Co.", nickname: "Wolves" } });
  for (const [index, source] of ["scouting", "history", "cost", "comparison"].entries()) {
    const mode = ["distribution", "games", "spread", "target"][index];
    const picks = selection(evidence, source, mode);
    const slot = evidence.lineups[index % 3];
    const stats = evidence.decision.statistics;
    const stat = index === 0 ? stats[0] : index === 3 ? stats.find(item => item.lowerIsBetter) || stats.at(-1) : stats.at(-1);
    Object.assign(picks, { slotId: slot.slotId, rateId: slot.rates.at(-1).id, statisticId: stat.id });
    const confirmed = index % 2 === 0;
    const boardReports = Board.save(state, league, { meetingId: "meeting1", recordedAt: at, selection: picks, confirm: confirmed });
    const meeting = Board.project({ ...state, boardReports }, league).meeting1;
    const edition = confirmed ? meeting.confirmed : meeting.draft;
    const report = { evidence: edition.evidence ?? meeting.evidence, selection: edition.selection, confirmed };
    const { recruit, alternative, lineup, rate } = selectedEvidence(report.evidence, report.selection);
    const decision = report.evidence.decision;
    // The file must exclude private fields and facts outside the chosen evidence.
    report.evidence.team.organizationId = report.accessCode = "PRIVATE_FIXTURE";
    for (const player of report.evidence.recruits) if (player !== recruit) player.name = "PRIVATE_FIXTURE";
    if (source !== "scouting") recruit.concern = "PRIVATE_FIXTURE";
    for (const comparison of lineup.rates) if (comparison !== rate) comparison.label = "PRIVATE_FIXTURE";
    const [cover, signing, starters, usage] = await inspect(report);
    includes(cover.text, report.evidence.team.name);
    assert.match(cover.text, /Board Meeting 1/i);
    if (!confirmed) assert.match(cover.text, /draft/i);
    else assert.doesNotMatch(cover.text, /draft/i);
    includes(signing.text, recruit.name);
    if (source === "scouting") {
      includes(signing.text, recruit.strength);
      includes(signing.text, recruit.concern);
    }
    if (source === "history") includes(signing.text, recruit.history);
    if (source === "cost") includes(signing.text, recruit.cost.toLocaleString("en-US"));
    if (source === "comparison") includes(signing.text, alternative.name);
    assert.ok(starters.tables, "native Week 2 table");
    const factor = rate.format === "percent1" ? 100 : 1;
    assert.deepEqual(starters.charts, [[[rate.starter.value / factor, rate.alternative.value / factor]]]);
    for (const side of ["starter", "alternative"]) {
      includes(starters.text, lineup[side].name);
      includes(starters.text, rate[side].display);
      includes(starters.text, rate[side].formula);
    }
    includes(usage.text, decision.starter.name);
    includes(usage.text, decision.reserve.name);
    includes(usage.text, stat.label);
    assert.match(usage.text, /playing time/i);
    assert.match(usage.text, /future games/i);
    if (mode === "distribution") {
      // Integer totals across the five games include ties, zeroes and DNPs.
      const series = [stat.starter.values, stat.reserve.values];
      const bins = [...new Set(series.flat().filter(Number.isFinite))].sort((a, b) => a - b);
      assert.deepEqual(usage.charts[0], series.map(values => bins.map(x => values.filter(n => n === x).length)));
    } else assert.ok(usage.tables, "native table for " + mode);
    if (mode === "target") for (const side of [stat.starter, stat.reserve]) {
      const hits = side.values.filter(n => Number.isFinite(n) && (stat.lowerIsBetter ? n <= picks.target : n >= picks.target));
      includes(usage.text, hits.length + " of " + side.n);
    }
  }
});

test("partial selections cannot produce a deck, including a missing alternative or a blank threshold", async () => {
  const { evidence } = fixture("mens-basketball");
  const selected = selection(evidence, "comparison", "target");
  for (const field of Object.keys(selected)) {
    const report = { evidence, selection: { ...selected, [field]: null }, confirmed: false };
    await assert.rejects(slideBytes(report, { logo: null, portraits: new Map() }), undefined, field);
  }
});

test("embedded portraits belong to the selected roster entries and chart data retains real zeroes", async () => {
  const { evidence } = fixture("womens-basketball");
  const picks = selection(evidence, "comparison", "target");
  picks.target = 0;
  const { rate, recruit, alternative, lineup } = selectedEvidence(evidence, picks);
  Object.assign(rate.starter, { numerator: 0, value: 0, display: "0.00", formula: "0 / " + rate.starter.denominator + " = 0.00" });
  const { starter, reserve } = evidence.decision;
  const people = [recruit, alternative, lineup.starter, lineup.alternative, starter, reserve];
  const portraits = new Map(people.map(p => [p.id, { data: png, width: 300, height: 375, number: "12" }]));
  const slides = await inspect({ evidence, selection: picks, confirmed: false }, portraits, png);
  assert.deepEqual(slides.map(s => s.images), [1, 2, 3, 3], "crest on every slide and the five selected portraits");
  assert.deepEqual(slides.map(s => s.cards), [0, 1, 2, 2]);
  assert.ok(slides[2].charts.flat(2).includes(0));
});

test("a reserve with one observed zero keeps DNP, undefined rates and missing sample SD distinct", async () => {
  const { state, league } = fixture("mens-basketball");
  state.season.decision.snapshot.reserve.logs.forEach((log, i) => {
    log.participated = i !== 2;
    log.statistics.fgm = 0;
    log.statistics.fga = i === 3 ? 4 : 0;
  });
  const { evidence } = Board.project(state, league).meeting1;
  async function slide(mode) {
    const picks = selection(evidence, "scouting", mode);
    picks.statisticId = "rate:fgm:fga";
    if (mode === "target") picks.target = 0;
    return (await inspect({ evidence, selection: picks, confirmed: false }))[3].text;
  }
  assert.match(await slide("games"), /N\/A 0.*DNP.*0\.0% 4.*Reserve 1 observation/);
  assert.match(await slide("spread"), /Sample standard deviation.*N\/A/);
  assert.match(await slide("target"), /Reserve 1 of 1/);
});
