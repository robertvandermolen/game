// Pure rendering and mocked transport only. No playable environment or live data.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { createSession, validateRecord, ApiError } from "../site/assets/api.js";
import { activeReport, editReport, renderBoardReport } from "../site/assets/board-report.js";
import { meeting1, reportSelection, selectedEvidence } from "../site/assets/board-data.js";
import { featuresForProgress, parseManagementRoute, routeAllowed } from "../site/assets/management.js";
const { fixture, sports, selection, at } = createRequire(import.meta.url)("./fixtures/board.cjs");
const ctx = vm.createContext({});
for (const file of ["League", "Week2", "Season", "News", "Board", "Core"]) {
  vm.runInContext(readFileSync(new URL("../backend/apps_script/" + file + ".gs", import.meta.url), "utf8"), ctx);
}
const flags = { recruiting: false, statisticalRates: false, currentSeason: false, boardReports: true };
function incoming(f, features = flags) {
  const organization = { ...f.org, organizationId: "10000000-0000-4000-8000-000000000001", creationStatus: "created", createdAt: at };
  const row = { gameId: "league-001", state: { sport: f.org.sport, organization, league: f.state, version: f.version || 10, updatedAt: at, receipts: [] } };
  return JSON.parse(JSON.stringify(ctx.SportsStorage.publicRecord(row, features)));
}
function choose(f, edits, confirm) {
  f.state = ctx.LeagueCore.apply(f.state, f.org, { type: "boardReport", meetingId: meeting1.id, selection: edits, confirm, recordedAt: at });
  f.version = (f.version || 10) + 1;
}
const board = f => validateRecord(incoming(f)).league.boardReports.meeting1;
const route = parseManagementRoute("#/board-report");

test("the builder gives exact requirements and one next action, reserving completion for confirmation", () => {
  const { evidence } = fixture("womens-basketball");
  const meeting = { evidence }, view = {}, picks = selection(evidence, "comparison", "target");
  const render = () => renderBoardReport(meeting, view);
  const start = render();
  assert.match(start, /one piece of evidence per section/);
  assert.match(start, /confirm your report.*finish Week 4/);
  for (const pair of ["1 signing.*1 evidence type", "1 starter.*1 rate", "1 statistic.*1 view"]) {
    assert.match(start, new RegExp(pair));
  }
  assert.match(start, /data-report-next="1"[^>]*disabled/);
  assert.match(start, /data-export-report="pptx"[^>]*disabled/);
  assert.match(start, /all 3 sections for editable slides/);
  assert.match(start, /data-save-report="confirm"[^>]*disabled hidden/);
  editReport(view, "recruitId", picks.recruitId);
  assert.match(render(), /Select one type of evidence/);
  editReport(view, "recruiting", "comparison");
  assert.match(render(), /Choose one unsigned player/);
  assert.match(render(), /0 of 3 sections ready/);
  editReport(view, "alternativeId", picks.alternativeId);
  assert.match(render(), /data-report-next="1"[^>]*>Next · Starting lineup/);
  assert.doesNotMatch(render(), /data-report-next="1"[^>]*disabled/);
  view.section = 1;
  editReport(view, "slotId", picks.slotId);
  assert.match(render(), /Select one rate for both players/);
  editReport(view, "rateId", picks.rateId);
  assert.match(render(), /2 of 3 sections ready/);
  assert.match(render(), /data-report-next="2"[^>]*>Next · Playing time/);
  view.section = 2;
  editReport(view, "statisticId", picks.statisticId);
  assert.match(render(), /Select one way to display/);
  editReport(view, "playingTime", "target");
  assert.match(render(), /Enter a threshold to finish/);
  assert.match(render(), /data-save-report="confirm"[^>]*disabled/);
  editReport(view, "target", "", true);
  assert.match(render(), /aria-invalid="true"/);
  assert.match(render(), /data-save-report="draft"[^>]*disabled/);
  editReport(view, "playingTime", "games");
  assert.equal(view.targetError, false);
  assert.doesNotMatch(render(), /data-report-target|data-report-next|data-save-report="draft"[^>]*disabled/);
  editReport(view, "playingTime", "target");
  editReport(view, "target", "0");
  assert.match(render(), /3 of 3 sections ready/);
  assert.match(render(), /Review &amp; confirm/);
  const draft = { evidence, draft: { selection: view.selection } };
  const saved = renderBoardReport(draft);
  assert.match(saved, /Draft · Saved/);
  assert.match(saved, /Download PowerPoint/);
  assert.doesNotMatch(saved, /data-export-report="pptx"[^>]*disabled/);
  assert.match(saved, /Ready for review. Confirm and save to finish Week 4/);
  assert.doesNotMatch(saved, /WEEK 4 COMPLETE|data-report-next|data-save-report="confirm"[^>]*(disabled|hidden)/);
  const revision = renderBoardReport({ ...draft, confirmed: { evidence, selection: picks } });
  assert.match(revision, /Revision · Saved/);
  assert.match(revision, /Week 4 is complete.*stays on file until you reconfirm/);
  assert.match(revision, /Review &amp; reconfirm/);
});

for (const sport of sports) test(sport + " · personal evidence, anonymous drafts and confirmed editions remain separate", () => {
  const f = fixture(sport), { evidence } = f;
  const meeting = board(f);
  assert.deepEqual(meeting.evidence, evidence);
  const blank = {}, first = renderBoardReport(meeting, blank);
  assert.match(first, /0 of 3 sections ready/);
  assert.equal(first.match(/data-report-pick="recruitId"/g).length, evidence.recruits.length);
  assert.ok(Object.values(blank.selection).every(value => value === null));
  assert.match(first, /data-save-report="confirm"[^>]*disabled/);
  assert.doesNotMatch(first, /data-sign=|data-shortlist=|data-save-lineup=|data-save-playing-time=/);
  const partial = { recruitId: evidence.recruits[0].id, recruiting: "scouting" };
  choose(f, partial, false);
  const draft = board(f);
  const draftHtml = renderBoardReport(draft);
  assert.match(draftHtml, /Draft · Saved/);
  assert.match(draftHtml, /1 of 3 sections ready/);
  assert.match(draftHtml, /Choose one of your three Week 2 starters/);
  assert.ok(renderBoardReport(draft, { section: 0 }).includes(evidence.recruits[0].strength));
  const resume = {};
  const twoReady = { ...selection(evidence), statisticId: null, playingTime: null, target: null };
  renderBoardReport({ evidence, draft: { selection: twoReady } }, resume);
  assert.equal(resume.section, 2);
  assert.equal(resume.page, 2);
  assert.match(draftHtml, /Download PDF/);
  assert.match(draftHtml, /Print/);
  assert.match(draftHtml, /data-export-report="pptx"[^>]*disabled/);
  for (const recruiting of Object.keys(meeting1.recruiting)) {
    for (const playingTime of Object.keys(meeting1.playingTime)) {
      const edits = selection(evidence, recruiting, playingTime);
      const view = { selection: edits };
      assert.equal(selectedEvidence(evidence, edits).complete, true);
      for (let section = 0; section < 3; section++) {
        const html = renderBoardReport(draft, { ...view, section });
        assert.match(html, /3 of 3 sections ready/);
        assert.doesNotMatch(html, /data-save-report="confirm"[^>]*disabled|data-export-report="pptx"[^>]*disabled|NaN|undefined|Infinity|recommended/i);
        if (section === 1) assert.match(html, /Week 2 selection/);
        if (section === 2) assert.match(html, /in future games/);
      }
    }
  }
  const edits = selection(evidence, "comparison", "target");
  choose(f, edits, true);
  const confirmed = board(f);
  const archived = activeReport(confirmed, {});
  assert.equal(archived.confirmed, true);
  assert.equal(archived.evidence.recruits.length, 1);
  assert.deepEqual(archived.selection, edits);
  assert.match(renderBoardReport(confirmed), /WEEK 4 COMPLETE/);
  assert.match(renderBoardReport(confirmed), /Editing the slides won’t change your confirmed report/);
  assert.doesNotMatch(renderBoardReport(confirmed), /data-export-report="pptx"[^>]*disabled/);
  assert.doesNotMatch(renderBoardReport(confirmed), /data-save-report=/);
  const review = renderBoardReport(confirmed, {}, { readOnly: true });
  assert.doesNotMatch(review, /data-switch-report|data-save-report/);
  assert.match(review, /Read-only preview/);
  const version = { archive: false };
  activeReport(confirmed, version);
  editReport(version, "recruiting", "cost");
  assert.equal(version.selection.alternativeId, null);
  assert.equal(confirmed.confirmed.selection.recruiting, "comparison");
  choose(f, version.selection, false);
  const revised = board(f);
  assert.equal(activeReport(revised, {}).selection.recruiting, "cost");
  assert.deepEqual(activeReport(revised, { archive: true }), archived);
});

test("Week 4 projection rejects invalid evidence, strips private data and requires all earlier completion facts even if flags are set", () => {
  const f = fixture("football", { generatorVersion: 1 });
  const raw = incoming(f);
  const e = raw.league.boardReports.meeting1.evidence;
  Object.assign(e, { seed: "SECRET", alternateLeague: "extra" });
  e.lineups[0].rates[0].starter.receipts = ["SECRET"];
  e.decision.statistics[0].reserve.ranking = 42;
  const record = validateRecord(raw);
  assert.doesNotMatch(JSON.stringify(record.league.boardReports), /SECRET|ranking|alternateLeague/);
  assert.equal(record.league.season, undefined);
  assert.equal(routeAllowed(route, record.features, record.league, record.progression), true);
  for (const path of ["week1", "week2", "week3"]) {
    const cloned = structuredClone(raw);
    cloned.progression.completedWeeks[path] = false;
    assert.equal(routeAllowed(route, record.features, record.league, cloned.progression), false);
    assert.throws(() => validateRecord(cloned), { code: "TRANSPORT" });
  }
  for (const mutate of [
    raw => { raw.features.boardReports = false; },
    raw => { raw.progression.availableWeeks.week4 = false; },
    raw => { raw.league.boardReports.meeting1.evidence.decision.statistics[0].starter.values[1] = Infinity; },
    raw => { raw.league.boardReports.meeting1.evidence.sportKey = "softball"; },
  ]) {
    const cloned = structuredClone(raw); mutate(cloned);
    assert.throws(() => validateRecord(cloned), { code: "TRANSPORT" });
  }
  const locked = validateRecord(incoming(f, { ...flags, boardReports: false }));
  assert.equal(locked.league.boardReports, undefined);
  assert.equal(featuresForProgress(locked.league, flags, locked.progression).boardReports, false);
});

test("A draft survives logout and login; edits stay local, retries reuse the request and completed reports reprint independently", async () => {
  const a = fixture("womens-soccer"), b = fixture("womens-soccer", { seed: "different-soccer-fixture" });
  const requests = [], seen = new Set();
  const api = {
    makeRequest: (action, fields) => ({ action, ...fields, requestId: String(requests.length + 1) }),
    async send(request) {
      requests.push(request);
      const f = request.accessCode === "A" ? a : b;
      if (request.action === "student.league.boardReport" && !seen.has(request.requestId)) {
        assert.equal(request.expectedVersion, f.version || 10);
        assert.equal(request.meeting, "meeting1");
        seen.add(request.requestId);
        choose(f, request.selection, request.confirmed);
        if (seen.size === 1) throw new ApiError("TRANSPORT", "Lost response", { uncertain: true });
      }
      return { record: incoming(f) };
    },
  };
  const session = createSession(api);
  await session.login("A");
  const view = {};
  activeReport(session.record.league.boardReports.meeting1, view);
  editReport(view, "recruitId", a.evidence.recruits[0].id);
  editReport(view, "recruiting", "scouting");
  await assert.rejects(session.saveBoardReport("meeting1", view.selection, true), { code: "VALIDATION" });
  await assert.rejects(session.saveBoardReport("meeting2", view.selection, false), { code: "VALIDATION" });
  assert.equal(requests.length, 1);
  await assert.rejects(session.saveBoardReport("meeting1", { ...view.selection, recommendation: "ignore", evidence: "ignore" }), { code: "TRANSPORT" });
  assert.equal(session.hasPendingSave, true);
  assert.deepEqual(requests[1].selection, view.selection);
  editReport(view, "recruiting", "cost");
  assert.equal(requests[1].selection.recruiting, "scouting");
  await session.retry();
  assert.equal(requests[1], requests[2]);
  session.logout();
  assert.equal(session.record, null);
  await session.login("A");
  assert.equal(session.record.league.boardReports.meeting1.draft.selection.recruiting, "scouting");
  assert.equal(session.record.progression.completedWeeks.week4, false);
  await session.saveBoardReport("meeting1", selection(a.evidence), true);
  const printed = activeReport(session.record.league.boardReports.meeting1, {});
  assert.equal(printed.confirmed, true);
  assert.equal(session.record.progression.completedWeeks.week4, true);
  session.logout();
  await session.login("B");
  assert.equal(session.record.league.boardReports.meeting1.confirmed, null);
  assert.notDeepEqual(session.record.league.boardReports.meeting1.evidence, a.evidence);
  session.logout();
  await session.login("A");
  assert.deepEqual(activeReport(session.record.league.boardReports.meeting1, {}), printed);
  assert.equal(seen.size, 2);
});

test("Invalid thresholds stay out of saves; zero and negative targets count, and edited source decisions require fresh evidence", () => {
  const f = fixture("mens-basketball"), s = selection(f.evidence, "comparison", "target");
  const stat = f.evidence.decision.statistics.find(stat => stat.lowerIsBetter);
  s.statisticId = stat.id;
  const view = { section: 2, selection: s };
  for (const value of ["1.2345", "1000001", "-1000001", "Infinity", "not numeric"]) {
    editReport(view, "target", value);
    assert.equal(view.targetError, true);
    assert.equal(view.selection.target, null);
  }
  for (const value of ["-0.123", "0", "1000000"]) {
    editReport(view, "target", value);
    assert.equal(view.selection.target, Number(value));
    assert.equal(view.targetError, false);
    const result = selectedEvidence(f.evidence, view.selection);
    assert.ok(result.complete);
    const html = renderBoardReport({ evidence: f.evidence }, view);
    assert.match(html, /At or below/);
    assert.ok(html.includes("Starter · " + stat.starter.values.filter(n => Number.isFinite(n) && n <= Number(value)).length + " of " + stat.starter.n));
  }
  for (const invalid of ["", "constructor", -1000001, NaN, 0.12345]) assert.equal(reportSelection({ ...s, target: invalid }), null);
  choose(f, s, true);
  const previous = board(f);
  previous.confirmed.staleSections = ["lineup", "decision"];
  assert.deepEqual(activeReport(previous, {}).selection, s);
  const current = activeReport(previous, { archive: false });
  assert.equal(current.selection.recruitId, s.recruitId);
  for (const key of ["slotId", "rateId", "statisticId", "playingTime", "target"]) assert.equal(current.selection[key], null);
  assert.match(renderBoardReport(previous, { archive: false }), /Earlier decisions changed/);
  assert.match(renderBoardReport(previous, { archive: false }), /data-export-report="pptx"[^>]*disabled/);
  assert.doesNotMatch(renderBoardReport(previous, { archive: true }), /data-export-report="pptx"[^>]*disabled/);
});
