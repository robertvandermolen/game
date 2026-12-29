import { renderFacility, bindFacility, facilitySaved } from "./facility.js?v=20261228-playoffs";
import { renderPlayoffs } from "./playoffs.js?v=20261228-playoffs";
import { renderOffseason } from "./offseason.js?v=20261228-offseason";
import { createPlayoffQueue, createOffseasonQueue } from "./playoff-sync.js?v=20261228-offseason";
import { renderTrainingRoom, bindTrainingRoom } from "./training-room.js?v=20261228-playoffs";
import { renderTicketOffice, bindTicketOffice } from "./ticket-office.js?v=20261228-playoffs";
import { renderGamePlan, bindGamePlan } from "./game-plan.js?v=20261228-playoffs";
import { renderMeeting, bindMeeting } from "./meeting.js?v=20261228-offseason";
import { createCoachSync } from "./coach-sync.js?v=20261228-training";
import { bindCoach, renderCoach } from "./coach.js?v=20261228-playoffs";
import { renderNavigation, renderFrontOffice, sectionAllowed } from "./navigation.js?v=20261228-offseason";
import { nextStep } from "./next-step.js?v=20261228-offseason";
import { renderGameDay, bindGameDay, renderMatchupStart } from "./game-day.js?v=20261228-playoffs";
import { renderWeekStatus } from "./week-status.js?v=20261224-completion";
import { athleticText, escapeText as esc } from "./athletic-type.js?v=20261221-week2";
import { renderLogo } from "./branding.js?v=20261221-week2";
import { createPortraitObserver } from "./player-portraits.js?v=20261225-analytics";
import { sportFamily, sportLabel } from "./catalog.js?v=20261221-week2";

import { bindStatHelp, statHelp, statTerm } from "./stat-help.js?v=20261228-training";
import { renderPoll, bindPoll } from "./poll.js?v=20261228-playoffs";
import { currentLeague, renderOpeningFive, bindOpeningReveal, renderSeasonHome, renderSchedule, renderSeasonAnalysis, renderSeasonResults, renderPlayerSeason, bindSeasonEvents } from "./season.js?v=20261228-playoffs";

import { bindSportsCentral } from "./broadcast.js?v=20261228-training";
import { renderPressRow, bindPressRow } from "./press-row.js?v=20261228-training";

import { renderBoardReport, bindBoardReport } from "./board-report.js?v=20261228-playoffs";
import { workingButton, workingNotice } from "./working.js?v=20261223-progress";

// New mutations get a visible default. Long forms also mark the active button.
function saveProgress({ type, confirmed, step, film, gamePlan, ticketOffice, trainingRoom, simulation, control }) {
  const mode = confirmed ? "confirm" : "draft";
  if (trainingRoom && ["plan","start","simulate"].includes(step)) {
    return [step === "plan" ? "Confirming workloads…" : step === "start" ? "Starting the game…" : "Simulating and recording the final…",
      '[data-tr="' + step + '"]'];
  }
  if (ticketOffice && ["start","simulate"].includes(step)) {
    return [step === "start" ? "Locking ticket sales and starting play…" : "Simulating the game and recording sales…",
      '[data-to="' + step + '"]'];
  }
  if (gamePlan && ["start","simulate","resume"].includes(step)) {
    const message = step === "start" ? "Starting the game…" : step === "simulate" ?
      "Simulating to the break…" : simulation ? "Playing to the final…" : "Resuming play…";
    return [message, '[data-gp="' + (control || step) + '"]'];
  }
  switch (type) {
    case "boardReport": return step === "start" ? ["Preparing your report…", "[data-bm-start]"] : [confirmed ? "Confirming your Board Report…" : "Saving report draft…", '[data-save-report="' + mode + '"]'];
    case "playingTime": return ["Saving playing-time decision…", '[data-save-playing-time="' + mode + '"]'];
    case "lineup": return ["Saving lineup…", '[data-save-lineup="' + mode + '"]'];
    case "opening": return ["Playing games 6 and 7 and saving league results…", "[data-poll-open]"];
    case "ballot": return [confirmed ? "Submitting your ballot and counting votes…" : "Saving your ballot draft…", '[data-save-ballot="' + mode + '"]'];
    case "practice": return ["Confirming your practice schedule…", '[data-pf-save="' + step + '"]'];
    case "fixture":
    case "coach": return [{ draft: "Saving your lineup…", start: "Starting the game…",
      delegate: "Playing the assistant’s calls…", choose: "Saving your call…", continue: "Setting your coaching pace…", simulate: "Simulating play…",
      finish: "Recording the final…", review: film ? "Scheduling practice…" : "Saving Coaching Review…" }[step],
      '[data-coach-save="' + step + '"], [data-pf-save="' + step + '"]'];
    case "gameDay": return [{ prepare: "Simulating league games and updating the poll…", draft: "Saving Game Day draft…",
      lock: "Locking rankings and predictions…", simulate: "Simulating the league round…" }[step], '[data-day-save="' + step + '"]'];
    case "nightOff": return ["Playing the night’s games and counting votes…", "[data-poll-night]"];
    case "season": return ["Simulating your first five games…", "[data-season-start]"];
    case "sign": return ["Confirming signing…"];
    case "interview": return ["Saving interview selection…"];
    case "shortlist": return ["Updating shortlist…"];
    default: return ["Saving progress…"];
  }
}

const LOCK_COPY = "Unlocks later in the semester";
const ARROW = '<svg viewBox="0 0 24 20" aria-hidden="true"><path d="M2 10h19m-7-7 7 7-7 7" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
const LOCK = '<svg viewBox="0 0 20 24" aria-hidden="true"><path d="M5 10V6a5 5 0 0 1 10 0v4M4 10h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M10 14v4" stroke="currentColor" stroke-width="2.4"/></svg>';
const DISCLAIMER = "Names, interviews, statistics and scouting reports are fictional. Photographs courtesy of SMWC Athletics.";
const knownPages = new Set(["home", "front-office", "schedule", "opening-five", "roster", "recruiting", "team-stats", "recruiting-history", "lineup", "season-analysis", "playing-time", "results", "press-row", "board-report", "board-meeting-2", "board-meeting-3", "coaches-poll", "game-day", "coach", "facility", "fixture", "game-plan", "fixture-plan", "ticket-office", "fixture-tickets", "training-room", "fixture-training", "playoffs", "offseason", "board-final"]);
const tabs = new Set(["overview", "statistics", "scouting", "game-log", "advanced"]);
export const FEATURE_ROUTES = Object.freeze({ "team-stats": "teamStats", "game-log": "gameLog", advanced: "advancedAnalytics", "recruiting-history": "recruitingHistory", lineup: "startingLineup", "season-analysis": "performanceAnalysis", "playing-time": "playingTime", schedule: "currentSeason", "opening-five": "currentSeason", results: "currentSeason", "press-row": "currentSeason", "board-report": "boardReports", "board-meeting-2": "boardFollowUp", "board-meeting-3": "boardThird", "coaches-poll": "coachesPoll", "game-day": "gameDay", coach: "coach", facility:"practiceFacility", fixture:"practiceFacility", "game-plan":"gamePlan", "fixture-plan":"gamePlan", "ticket-office":"ticketOffice", "fixture-tickets":"ticketOffice", "training-room":"trainingRoom", "fixture-training":"trainingRoom", playoffs:"playoffs", offseason:"offseason", "board-final":"boardFinal" });

export function parseManagementRoute(hash) {
  const raw = String(hash || "").replace(/^#\/?/, "");
  const [path, query = ""] = raw.split("?");
  const parts = path.split("/").filter(Boolean);
  const page = knownPages.has(parts[0]) ? parts[0] : "home";
  const params = new URLSearchParams(query);
  const playerId = (page === "roster" || page === "recruiting") && parts.length === 3 && parts[1] === "player" && /^[a-zA-Z0-9_-]{1,80}$/.test(parts[2] || "") ? parts[2] : null;
  const requestedTab = params.get("tab");
  const section = page === "game-day" && params.get("section");
  return { page, playerId, ...(section ? { section } : {}), tab: tabs.has(requestedTab) ? requestedTab : (page === "recruiting" && playerId ? "scouting" : "overview") };
}

export function featuresForProgress(league, features = {}, progression = null) {
  const available = { ...features };
  // Legacy records can omit progression. Current projections must satisfy
  // both the feature flag and the server's effective weekly permission.
  const unavailable = key => progression?.unlockedWeeks?.[key] === false || progression?.availableWeeks?.[key] === false;
  if (unavailable("week1")) {
    available.recruiting = false;
    available.recruitingHistory = false;
  }
  if (league?.complete !== true || progression?.completedWeeks?.week1 === false || unavailable("week2")) {
    available.statisticalRates = false;
    available.playerComparisons = false;
    available.startingLineup = false;
    available.teamStats = false;
    available.advancedAnalytics = false;
  }
  if (league?.complete !== true || progression?.completedWeeks?.week1 === false || unavailable("week3") || !(progression?.completedWeeks?.week2 ?? (league?.lineup?.confirmed === true))) {
    available.currentSeason = false;
    available.performanceAnalysis = false;
    available.playingTime = false;
    available.gameLog = false;
  }
  // Prior weeks may have been relocked. The completion facts still apply.
  if (!league?.boardReports?.meeting1 || league.complete !== true ||
      progression?.availableWeeks?.week4 !== true || progression.unlockedWeeks?.week4 !== true ||
      !["week1", "week2", "week3"].every(key => progression.completedWeeks?.[key] === true)) {
    available.boardReports = false;
  }
  if (league?.complete !== true || progression?.availableWeeks?.week5 !== true ||
      progression.unlockedWeeks?.week5 !== true ||
      !["week1", "week2", "week3", "week4"].every(key => progression.completedWeeks?.[key] === true)) {
    available.coachesPoll = false;
  }
  if (!league?.gameDay || league.complete !== true || progression?.availableWeeks?.week6 !== true ||
      progression.unlockedWeeks?.week6 !== true ||
      !["week1", "week2", "week3", "week4", "week5"].every(key => progression.completedWeeks?.[key] === true)) {
    available.gameDay = false;
  }
  if (!league?.coach || !league.complete || progression?.availableWeeks?.week7 !== true ||
      progression.unlockedWeeks?.week7 !== true ||
      !["week1", "week2", "week3", "week4", "week5", "week6"].every(k => progression.completedWeeks?.[k] === true)) {
    available.coach = false;
  }
  if (!league?.boardReports?.meeting2?.brief || !league.complete || progression?.availableWeeks?.week8 !== true ||
      progression.unlockedWeeks?.week8 !== true ||
      !["week1","week2","week3","week4","week5","week6","week7"].every(k => progression.completedWeeks?.[k] === true)) {
    available.boardFollowUp = false;
  }
  if (!league?.practice || !league.fixtures || !league.complete || !progression?.availableWeeks?.week9 ||
      !progression.unlockedWeeks?.week9 || !Array.from({length:8},(_,i)=>progression.completedWeeks?.["week"+(i+1)]).every(Boolean))
    available.practiceFacility = false;
  if (!league?.gamePlan || !league.complete || progression?.availableWeeks?.week10 !== true ||
      progression.unlockedWeeks?.week10 !== true || !Array.from({length:9},(_,i)=>progression.completedWeeks?.["week"+(i+1)]).every(v=>v===true))
    available.gamePlan = false;
  if (!league?.ticketOffice || !league.complete || progression?.availableWeeks?.week11 !== true ||
      progression.unlockedWeeks?.week11 !== true || !Array.from({length:10},(_,i)=>progression.completedWeeks?.["week"+(i+1)]).every(v=>v===true))
    available.ticketOffice = false;
  if (!league?.boardReports?.meeting3?.brief?.bank || !league.complete || progression?.availableWeeks?.week12 !== true ||
      progression.unlockedWeeks?.week12 !== true || !Array.from({length:11},(_,i)=>progression.completedWeeks?.["week"+(i+1)]).every(v=>v===true))
    available.boardThird = false;
  if (!league?.trainingRoom || !league.complete || progression?.availableWeeks?.week13 !== true ||
      progression.unlockedWeeks?.week13 !== true || !Array.from({length:12},(_,i)=>progression.completedWeeks?.["week"+(i+1)]).every(v=>v===true))
    available.trainingRoom = false;
  if (!league?.playoffs || !league.complete || progression?.availableWeeks?.week14 !== true ||
      progression.unlockedWeeks?.week14 !== true || !Array.from({length:13},(_,i)=>progression.completedWeeks?.["week"+(i+1)]).every(v=>v===true))
    available.playoffs = false;
  if (!league?.offseason || !league.complete || progression?.availableWeeks?.week15 !== true ||
      progression.unlockedWeeks?.week15 !== true || !Array.from({length:14},(_,i)=>progression.completedWeeks?.["week"+(i+1)]).every(v=>v===true))
    available.offseason = false;
  if (!available.offseason || !league.offseason.confirmed || !progression.completedWeeks.week15 ||
      !league.boardReports?.meeting4?.brief?.bank) available.boardFinal = false;
  return available;
}

export function recruitingClosed(league, features) {
  return league?.complete === true && features?.startingLineup === true;
}

export function routeAllowed(route, features, league = undefined, progression = null) {
  if (league !== undefined) features = featuresForProgress(league, features, progression);
  if (!knownPages.has(route.page) && !Object.hasOwn(FEATURE_ROUTES, route.page)) return false;
  if (route.section && (route.page !== "game-day" || !sectionAllowed(route.section, league?.gameDay))) return false;
  if (recruitingClosed(league, features) && ["recruiting", "recruiting-history"].includes(route.page)) return false;
  if (["recruiting", "recruiting-history"].includes(route.page) && features?.recruiting === false) return false;
  if (route.playerId && route.tab === "scouting" && features?.recruiting === false) return false;
  const feature = FEATURE_ROUTES[route.playerId ? route.tab : route.page];
  // Both weeks use the same voting interface with separate save gates.
  if (feature === "coachesPoll" && features?.gameDay) return true;
  return !feature || features?.[feature] === true;
}

export function money(value, currency = "USD") {
  return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(value || 0);
}

export function heightLabel(inches) {
  return Math.floor(inches / 12) + "′ " + (inches % 12) + "″";
}

export function statValue(player, column, currency = "USD") {
  if (column.positions && !column.positions.includes(player.position)) return "—";
  if (column.rateId) {
    const observation = player.rateValues?.[column.rateId];
    if (observation?.components && column.mode === "totals") return observation.components.map(c => c.numerator ?? "—").join(" · ");
    return observation ? column.mode === "totals" ? observation.numerator == null ? "—" : String(observation.numerator) : observation.display : "—";
  }
  const stats = player.stats || {};
  const rate = (numerator, denominator, multiplier = 1) => Number.isFinite(numerator) && Number.isFinite(denominator) && denominator > 0 ? multiplier * numerator / denominator : null;
  const derived = {
    minPerGame: rate(stats.minutes, stats.gp),
    turnoversPerGame: rate(stats.turnovers, stats.gp),
    threePct: rate(stats.threePm, stats.threePa, 100),
    ftPct: rate(stats.ftm, stats.fta, 100),
  };
  const value = derived[column.key] ?? stats[column.key] ?? player[column.key] ?? "—";
  if (value === "—" || value == null || (typeof value === "number" && !Number.isFinite(value))) return "—";
  if (column.format === "money" || column.key === "salary") return Number.isFinite(value) ? money(value, currency) : "—";
  if (typeof value !== "number") return String(value);
  if (column.format === "percent" || column.format === "percent1") return value.toFixed(1);
  if (column.format === "decimal" || column.format === "average" || column.format === "decimal1") return value.toFixed(1);
  if (column.format === "decimal2") return value.toFixed(2);
  if (column.format === "three-decimal" || column.format === "decimal3") return value.toFixed(3).replace(/^0/, "");
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

export function rawPlayerValue(player, key, { shortlistIds = [] } = {}) {
  if (key === "shortlist") return shortlistIds.includes(player.id) ? 1 : 0;
  if (key.startsWith("rate:") || key.startsWith("total:")) {
    const mode = key.slice(0, key.indexOf(":")), id = key.slice(key.indexOf(":") + 1);
    const observation = player.rateValues?.[id];
    const value = mode === "rate" ? observation?.value : observation?.numerator;
    return Number.isFinite(value) ? value : null;
  }
  const stats = player.stats || {};
  const rate = (numerator, denominator, multiplier = 1) => Number.isFinite(numerator) && Number.isFinite(denominator) && denominator > 0 ? multiplier * numerator / denominator : null;
  const derived = {
    minPerGame: rate(stats.minutes, stats.gp), turnoversPerGame: rate(stats.turnovers, stats.gp),
    threePct: rate(stats.threePm, stats.threePa, 100), ftPct: rate(stats.ftm, stats.fta, 100),
  };
  let value = Object.hasOwn(derived, key) ? derived[key] : Object.hasOwn(stats, key) ? stats[key] : Object.hasOwn(player, key) ? player[key] : null;
  if (key === "number") value = /^\d+$/.test(String(value)) ? Number(value) : null;
  // Baseball innings encode completed innings plus outs, rather than tenths.
  if (key === "ip" && typeof value === "string") {
    const parts = /^(\d+)\.([012])$/.exec(value);
    value = parts ? Number(parts[1]) * 3 + Number(parts[2]) : null;
  }
  return typeof value === "number" ? Number.isFinite(value) ? value : null : typeof value === "string" && value.trim() ? value : null;
}

const playerCollator = new Intl.Collator("en-US", { sensitivity: "base", numeric: true });
export function filterAndSortPlayers(players, { position = "", shortlistOnly = false, shortlistIds = [], sortKey = null, direction = "asc", columns = [] } = {}) {
  const filtered = players.filter(player => (!position || player.position === position) && (!shortlistOnly || shortlistIds.includes(player.id)));
  if (!sortKey) return filtered;
  const sign = direction === "desc" ? -1 : 1;
  const roles = columns.find(c => c.key === sortKey)?.positions;
  return filtered.map((player, index) => ({ player, index,
    value: roles && !roles.includes(player.position) ? null : rawPlayerValue(player, sortKey, { shortlistIds }) }))
    .sort((a, b) => {
      // Keep absent observations at the end in either direction, and retain the
      // saved order for ties so sorting never invents a secondary player rank.
      if (a.value === null || b.value === null) return a.value === b.value ? a.index - b.index : a.value === null ? 1 : -1;
      const order = typeof a.value === "number" && typeof b.value === "number" ? a.value - b.value : playerCollator.compare(String(a.value), String(b.value));
      return order * sign || a.index - b.index;
    }).map(item => item.player);
}

export function previewLineup(players, slots, decisions) {
  const fixed = new Map(decisions.map(decision => [decision.slotId, decision.starterId]));
  const reserved = new Set(fixed.values());
  const used = new Map();
  const eligible = slot => players.filter(player => !reserved.has(player.id) && slot.positions.includes(player.position));
  const fill = (slot, seen) => {
    for (const player of eligible(slot)) {
      if (seen.has(player.id)) continue;
      seen.add(player.id);
      const oldSlot = used.get(player.id);
      if (!oldSlot || fill(oldSlot, seen)) { used.set(player.id, slot); return true; }
    }
    return false;
  };
  for (const slot of slots.filter(slot => !fixed.has(slot.id))) fill(slot, new Set());
  return slots.map(slot => ({ slotId: slot.id, playerId: fixed.get(slot.id) || [...used].find(([, value]) => value.id === slot.id)?.[0] || null, source: fixed.has(slot.id) ? "student" : "automatic" }));
}

function columnsFor(league, detail = false) {
  const configured = detail ? league.config?.statColumns : league.config?.rosterColumns;
  const result = Array.isArray(configured) ? configured : [];
  return result.filter((column) => column && !["ppg", "rpg", "apg", "fgPct", "threePct", "ftPct", "minPerGame", "turnoversPerGame", "savePct", "hitPct", "avg", "obp", "slg", "era"].includes(column.key) && typeof column.key === "string" && !["name", "number", "position", "age", "salary"].includes(column.key));
}

function lockButton(label, target, extraClass = "") {
  return '<span class="feature-lock ' + extraClass + '"><button type="button" data-lock="' + esc(target) + '" aria-disabled="true" aria-describedby="lock-' + esc(target) + '">' + esc(label) + LOCK + '</button><span role="tooltip" class="lock-tooltip" id="lock-' + esc(target) + '">' + LOCK_COPY + '</span></span>';
}

export function createManagement({ root, session, onLogout }) {
  let disposed = false;
  let revision = 0;
  let observer = null, mediaCleanup = null;
  const pressRowView = { filter: "for-you", storyId: null };
  let route = parseManagementRoute(location.hash);
  let selectedRoster = null;
  let selectedRecruit = null;
  const boardState = { history: { position: "", sortKey: null, direction: "asc" }, roster: { position: "", sortKey: null, direction: "asc" }, recruiting: { position: "", sortKey: null, direction: "asc" } };
  let shortlistOnly = false;
  let busy = false;
  let pendingControl;
  let conflict = false;
  let message = "";
  let error = false;
  let lastIntent = null;
  let signingSnapshot = null;
  let signingSummary = null;
  let focusToRestore = null;
  const interviews = new Map();
  const rateState = { roster: { statistic: "", rateId: "" }, recruiting: { statistic: "", rateId: "" }, history: { statistic: "", rateId: "" } };
  let disposeStatHelp;
  const comparisons = { roster: [null, null], history: [null, null] };
  let historyStatus = "";
  let lineupDraft = null;
  const expandedRates = new Set();
  let seasonDraft = null;
  let reportView = {}, secondView = {}, thirdView = {}, finalView = {}, returnFromReplay = false, sourceReport = null;
  const meetingKey = (page = route.page) => page === "board-final" ? "meeting4" : page === "board-meeting-3" ? "meeting3" :
    page === "board-meeting-2" ? "meeting2" : page === "board-report" ? "meeting1" : null;
  const meetingView = (id = meetingKey()) => id === "meeting4" ? finalView : id === "meeting3" ? thirdView : id === "meeting2" ? secondView : reportView;
  const unsavedReports = () => reportView.dirty || secondView.dirty || thirdView.dirty || finalView.dirty || reportView.old?.dirty;
  let dayView = {};
  let coachView = {}, coachCleanup = null;
  let facilityView = {}, fixtureView = {}, gamePlanView = {}, ticketView = {}, trainingView = {}, recording = null;
  let sync = null, storageUnavailable = false;
  let pollView = {}, pollCleanup = null;
  let resumeTask = null;
  const seasonAnalysisView = {}, openingView = {};
  let fromOpening = false;
  let selectedGame = null;
  // In-memory return path keeps unsubmitted Game Day and coaching lineups intact.
  let simulationReturn = null;
  const dialog = document.createElement("dialog");
  dialog.id = "recruit-signing";
  dialog.className = "management-dialog";
  dialog.setAttribute("aria-labelledby", "signing-heading");
  document.body.append(dialog);
  dialog.addEventListener("cancel", (event) => { if (busy) event.preventDefault(); });

  // The session returns a deep clone. Reuse one snapshot within a render, even
  // when navigation, analysis and the report all need the same league.
  let renderingRecord = null;
  const record = () => renderingRecord || session.record;
  const league = () => record()?.league;
  const features = () => featuresForProgress(league(), record()?.features || {}, record()?.progression);
  const latestLeague = () => (features().coachesPoll || features().gameDay) && league()?.poll ? currentLeague(league()) : league();
  const organization = () => record()?.organization;
  const formatMoney = (value) => money(value, league()?.config?.currency || "USD");
  const blocked = () => busy || session.busy || session.hasPendingSave || conflict || !!(sync?.pending || sync?.blocked);
  const coachBlocked = () => sync ? busy || conflict || sync.loading : blocked();

  function closeSync() {
    sync?.dispose();
    sync = null;
    storageUnavailable = false;
  }

  function saveFacility(change) {
    if (change.type === "fixture") {
      const {type, ...action} = change;
      return saveCoach(action,true);
    }
    void mutate(() => session.savePractice(change), {type:"practice",step:change.type,change});
  }

  async function replayFixture(id) {
    if (blocked()) return;
    const origin = route.page;
    beginWork("Opening the recorded game…");
    try {
      const result = await session.replayFixture(id);
      if (!disposed && route.page === origin && ["facility","game-plan","ticket-office","training-room"].includes(origin)) {
        recording = result;
        fixtureView = {replay:0};
        message = "";
        navigate(origin === "training-room" ? "fixture-training" : origin === "ticket-office" ? "fixture-tickets" : origin === "facility" ? "fixture" : "fixture-plan");
      }
    } catch (failure) { if (!disposed) failed(failure); }
    finally { busy=false; if (!disposed) render(); }
  }

  function saveCoach(change, fixture = false, control) {
    if (sync && sync.fixture === fixture && !busy) {
      if (change.stage === "finish") return sync.finish();
      if (change.stage === "call") {
        if (sync.play(change)) {
          // Play the new segment now. Confirmations update the small status
          // independently and must never replay or interrupt the action.
          const view = fixture ? fixtureView : coachView;
          const next = {speed:view.speed,justSaved:true,group:change.step==="delegate"?view.group:null};
          if (fixture) fixtureView = next; else coachView = next;
          message = "";
          error = false;
        }
        render();
        return;
      }
    }
    if (fixture) {
      const training = league().trainingRoom?.next;
      const ticket = league().ticketOffice?.next;
      const plan = league().gamePlan?.next;
      if (change.stage === "pregame") change = {...change,gameId:change.gameId || training?.gameId || ticket?.gameId || plan?.gameId || league().fixtures.next.gameId};
      return void mutate(() => session.saveFixture(change), {type:"fixture",step:change.step,change,
        trainingRoom:!!training,ticketOffice:!!ticket,gamePlan:!!plan,simulation:plan?.mode==="simulate",control});
    }
    void mutate(() => session.saveCoach(change), {type:"coach",step:change.step,film:change.version==="film-v1"});
  }

  function postFinal() {
    if (disposed || !sync || sync.pending) return;
    const fixture = sync.fixture;
    closeSync();
    saveCoach({stage:"finish",step:"finish"},fixture);
  }

  function prepareSync(saved) {
    const trainingRoom = !!saved?.league?.trainingRoom?.next?.game;
    const ticketOffice = !!saved?.league?.ticketOffice?.next?.game;
    const gamePlan = !!saved?.league?.gamePlan?.next?.game;
    const fixture = trainingRoom || ticketOffice || gamePlan || !!saved?.league?.fixtures?.next?.game;
    const coach = trainingRoom ? saved.league.trainingRoom.next : ticketOffice ? saved.league.ticketOffice.next : gamePlan ? saved.league.gamePlan.next : fixture ? saved.league.fixtures.next : saved?.league?.coach;
    if (!coach?.game?.syncId || coach.game.version!==3 || !["call","finish"].includes(coach.stage) ||
        !saved.features[trainingRoom ? "trainingRoom" : ticketOffice ? "ticketOffice" : gamePlan ? "gamePlan" : fixture ? "practiceFacility" : "coach"] || typeof session[fixture ? "saveFixture" : "saveCoach"]!=="function") {
      closeSync();
      return;
    }
    if (sync && sync.id!==coach.game.syncId) closeSync();
    if (busy || conflict || sync || session.hasPendingSave || storageUnavailable) return;
    sync = createCoachSync({session,fixture,gamePlan,ticketOffice,trainingRoom,record:saved,post:postFinal,reload:reloadCoach,
      redraw:force => {
        if (!disposed && (force || route.page!==(trainingRoom ? "fixture-training" : ticketOffice ? "fixture-tickets" : gamePlan ? "fixture-plan" : fixture ? "fixture" : "coach"))) render();
      }});
    storageUnavailable = !sync;
  }

  async function reloadCoach() {
    if (!sync || disposed || busy || sync.writing) return;
    if (!window.confirm("Reload the official game? This replaces any conflicting plays on this device with the saved game.")) return;
    busy = true;
    try {
      await session.refresh();
      if (disposed) return;
      sync.discard();
      fixtureView = {};
      gamePlanView = {}; ticketView = {}; trainingView = {};
      closeSync();
      coachView = {};
      message = "";
      lastIntent = null;
      conflict = error = false;
      if (!record().organization) { busy=false; dispose(); onLogout(); return; }
    } catch {
      message = "Could not reload the game. Your pending plays are still on this device.";
      error = true;
    } finally {
      busy = false;
      if (!disposed) render();
    }
  }

  function canvas(player, className = "") {
    return '<canvas class="player-portrait ' + className + '" width="300" height="375" data-player-id="' + esc(player.id) + '" role="img" aria-label="' + esc("Fictional player " + player.name) + '"></canvas>';
  }

  function allowed(page, section) {
    return routeAllowed({ page, section }, features(), league(), record()?.progression);
  }

  function banner() {
    const state = league();
    const org = organization();
    const current = (((features().coachesPoll || features().gameDay) && state?.poll) || (features().currentSeason && state?.season))?.standings?.find(team => team.teamId === "student");
    const last = current || state?.lastSeasonRecord;
    const seasonRecord = last ? last.wins + "–" + last.losses + (last.draws ? "–" + last.draws : "") : "—";
    const board = route.page === "recruiting" && state && !state.complete;
    const budget = !state || state.complete ? "" : '<div><dt>' + (board ? "Budget left" : "Recruiting budget") + '</dt><dd>' + formatMoney(state.budget) + '</dd></div>';
    const roster = board ? state.totalSpots - state.roster.length : state ? state.roster.length + " / " + state.totalSpots : "—";
    return '<section class="team-banner' + (board ? " recruiting-banner" : "") + '" aria-label="Organization summary"><div class="banner-watermark" data-team-logo></div><div class="banner-identity"><div class="banner-logo" data-team-logo></div><div><p>' + esc(state?.sportLabel || sportLabel(org.sport)) + '</p><h1>' + esc(org.homeCity + " " + org.nickname) + '</h1></div></div><dl class="banner-numbers"><div><dt>' + (current ? "Current season" : "Last season") + '</dt><dd>' + seasonRecord + '</dd></div><div><dt>' + (board ? "Open roster spots" : "Roster") + '</dt><dd>' + roster + '</dd></div>' + budget + '</dl></section>';
  }

  function beginWork(label, selector) {
    busy = true;
    error = false;
    pendingControl = selector;
    message = label;
    render();
  }

  function feedback() {
    // The signing dialog and initial league loader have their own status.
    if (busy) return dialog.open || !league() ? "" : workingNotice(message);
    if (sync && (sync.pending || sync.blocked)) {
      const destination = sync.trainingRoom ? "fixture-training" : sync.ticketOffice ? "fixture-tickets" : sync.gamePlan ? "fixture-plan" : sync.fixture ? "fixture" : "coach";
      if (route.page === destination) return error ? '<div class="management-feedback is-error" role="alert">' + esc(message) + '</div>' : "";
      const info = sync.status;
      if (route.page === "game-plan" && sync.gamePlan && sync.coach.stage === "break") {
        return '<div class="management-feedback" role="status" data-break-sync></div>';
      }
      return '<div class="management-feedback" role="status"><span>' + esc(info.message) +
        '</span><button type="button" data-route="' + destination + '">Return to coached game</button></div>';
    }
    if (["coach","fixture","fixture-plan","fixture-tickets","fixture-training"].includes(route.page) && storageUnavailable && !error)
      return '<div class="management-feedback" role="status">Browser storage is unavailable. Each play will wait for confirmation.</div>';
    // The final signing may close Recruiting immediately. Acknowledge it once
    // on arrival without adding a completed assignment to Team Home.
    if (!error && route.page === "home" && signingSummary && recruitingClosed(league(), features())) return recruitingStatus();
    return '<div class="management-feedback' + (error ? " is-error" : "") + '" tabindex="-1" aria-live="polite" role="status"><span>' + esc(message) + '</span>' +
      (session.hasPendingSave ? '<button type="button" data-retry' + (busy ? " disabled" : "") + '>Retry save</button>' : "") +
      (conflict || session.hasPendingSave ? '<button type="button" data-reload' + (busy ? " disabled" : "") + '>Reload saved progress</button>' : "") + '</div>';
  }

  function openings() {
    const state = league();
    if (state.complete) return '<p class="roster-complete">All roster spots are filled.</p>';
    const additional = state.discretionary?.available ? '<li><strong>+1</strong><span>Any position</span></li>' : "";
    return '<ul class="open-positions">' + state.openings.filter((item) => item.count > 0).map((item) => '<li><strong>' + esc(item.position) + '</strong><span>' + esc(item.label) + (item.count > 1 ? " × " + item.count : "") + '</span></li>').join("") + additional + '</ul>';
  }

  function footer() {
    return '<footer class="management-footer">' + DISCLAIMER + '<span>Currency: ' + esc(league()?.config?.currencyLabel || "USD") + (league()?.complete ? "." : ". Existing annual payroll is separate from recruiting funds.") + '</span></footer>';
  }

  function homeAssignment() {
    const { week, laterWeek, latest, task, status } = nextStep(record(), features());
    const locked = (record().progression?.unlockedWeeks || record().weeks)?.["week" + week] === false ||
      week === 1 && !allowed("recruiting");
    const catchUp = locked ? "Ask your instructor to reopen Week " + week + " so you can finish it." :
      week === 2 ? "Confirm and save your starting lineup to finish Week 2." :
      "Finish your current assignment before moving on.";
    const notice = laterWeek ? `<section class="management-panel assignment-notice" role="status" aria-labelledby="assignment-notice-title">
      <h2 id="assignment-notice-title">YOU’RE BEHIND ON ASSIGNMENTS</h2>
      <p>Week ${laterWeek} is open, but Week ${week} is unfinished. ${catchUp}</p></section>` : "";
    if (task && allowed(task.page)) {
      const title = { 1: "Build your roster", 2: "Choose your starters", 3: league().season ? "Week 3 · Boom or Bust?" : "Start your season",
        4: "Prepare Your Board Report", 5: "Coaches Poll", 6: "How much is an upset worth?", 7: "Do You Play It Safe?", 8: "Board Meeting 2", 9: "Did It Actually Work?", 10: "Pick Your Poison", 11: "Fill the Seats", 12: "The Third Board Meeting", 13: "Running on Empty", 14: "Can We Make the Playoffs?", 15: "Is It Worth It?" }[week];
      if (week === 6 && task.focus === "prepare") {
        return notice + `<div class="home-bye coaches-poll" data-assignment-week="6">${renderMatchupStart({
          poll: league().poll, readOnly: typeof session.saveGameDay !== "function", blocked: blocked()
        })}</div>`;
      }
      const start = task.focus === "brief-start" && typeof session.saveBoardReport === "function";
      const label = week === 3 && league().season ? "Adjust Playing Time" :
        week === 4 || week === 8 || week === 12 ? (start ? "Start" : "Continue") + " Week " + week + " Report" : "Continue Week " + week;
      return notice + `<section class="management-panel next-step" data-assignment-week="${week}">
        <div><h2>${title || "Next assignment"}</h2>
        <button type="button" class="management-primary" data-continue data-route="${task.page}" aria-describedby="next-action"${start ? " data-bm-start" : ""}${blocked() ? " disabled" : ""}>${label}${ARROW}</button>
        <p class="next-copy" id="next-action">${esc(task.description)}
          ${week === 3 && league().season && allowed("opening-five") ? '<a class="next-summary" href="#/opening-five">Opening Five results →</a>' : ""}</p></div>
        ${week === 1 ? openings() : ""}
      </section>`;
    }
    if (latest===15 && allowed("board-final")) {
      const ready=league().boardReports.meeting4.brief.confirmed;
      return notice + `<section class="management-panel assignment-status"><h2>Week 15 complete</h2>
        <p>Present at your scheduled final exam. Your offseason roster is final.</p>
        <button type="button" data-route="board-final" class="text-button">${ready ? "View" : "Prepare"} your final board report →</button></section>`;
    }
    const caughtUp = status === "caught-up";
    const heading = caughtUp ? '<span aria-hidden="true">✓</span> You’re all caught up!' :
      !league().complete ? "YOUR TEAM IS READY" : "ASSIGNMENT WAITING";
    const detail = caughtUp ? "Week " + latest + " complete. " :
      !league().complete ? "Week 1 recruiting is currently locked. " : "";
    return notice + `<section class="management-panel assignment-status">
      <h2>${heading}</h2><p class="next-copy">${detail}Your next assignment will appear here when it opens.</p></section>`;
  }

  function home() {
    const state = league();
    // Reprints are ordinary links. A completed week never owns an assignment card.
    const reprints = [[4,"board-report"], [8,"board-meeting-2"], [12,"board-meeting-3"]].filter(([week,page]) =>
      record().progression?.completedWeeks?.["week" + week] && allowed(page));
    const links = reprints.length ? `<nav class="home-reports" aria-label="Confirmed reports">${reprints.map(([week,page]) =>
      `<button type="button" class="text-button" data-route="${page}">✓ View Board Report · Week ${week}</button>`).join("")}</nav>` : "";
    const assignments = homeAssignment() + links;
    if (features().currentSeason && state.season) return renderSeasonHome(latestLeague(), assignments, {
      openingLink: record().progression?.completedWeeks?.week3 ?? !!(state.season.activeDecision || state.season.decision?.confirmed)
    });
    const last = state.lastSeasonRecord;
    return '<main class="management-main home-layout">' + assignments +
      '<section class="management-panel season-summary"><h2>LAST SEASON</h2><p class="season-record">' + last.wins + '–' + last.losses + (last.draws ? '–' + last.draws : '') + '</p><p>' + esc(state.history?.[0]?.seasonLabel || "Last season") + '</p><dl class="home-totals"><div><dt>Existing annual payroll</dt><dd>' + formatMoney(state.payroll) + '</dd></div>' + (state.complete ? "" : '<div><dt>Recruiting funds remaining</dt><dd>' + formatMoney(state.budget) + '</dd></div>') + '</dl><button type="button" class="management-secondary" data-route="roster">Review current roster ' + ARROW + '</button></section>' +
      '<section class="management-panel league-history"><h2>YOUR LEAGUE</h2><p class="muted">Last season’s opponents</p><div class="opponent-grid">' + (state.opponents || []).map((opponent) => {
        const team = opponent.team || opponent;
        const name = team.name || ((team.homeCity || "") + " " + (team.nickname || ""));
        const history = opponent.lastSeasonRecord || opponent.record;
        return '<div><strong>' + esc(name) + '</strong><span>' + (history ? history.wins + "–" + history.losses + (history.draws ? "–" + history.draws : "") : esc(opponent.seasonLabel || "Last season")) + '</span></div>';
      }).join("") + '</div></section></main>';
  }

  function labelFor(column) {
    return statTerm(column.label, column, league().sportKey, league().rates);
  }

  // Only the order of already eligible columns is a presentation choice.
  // The backend supplies each role, opportunity and rate calculation.
  function roleColumns(position) {
    const sport = sportFamily(league().sportKey);
    const focus = {
      PG: "assists turnovers points minutes", SG: "points threePm threePa fga", SF: "points rebounds steals assists",
      PF: "rebounds offensiveRebounds blocks points", C: sport === "basketball" ? "rebounds blocks points fgm" : "runnersCaught stealsAllowed hits ab",
      GK: "saves goalsAllowed cleanSheets minutes", DEF: "tacklesWon interceptions clearances minutes",
      MID: "passCompletions passAttempts keyPasses assists", FWD: "goals shots shotsOnTarget assists",
      S: "assists sets digs aces", L: "digs receptions receptionErrors sets", MB: "blocks kills attacks sets",
      OH: "kills attackErrors attacks digs", OPP: "kills attackErrors attacks blocks",
      QB: "passCompletions passAttempts passYards interceptionsThrown", RB: "rushYards rushAttempts receptions rushTd",
      WR: "receptions targets receivingYards receivingTd", TE: "receptions targets receivingYards receivingTd",
      OL: "sacksAllowed passBlockSnaps snaps", DL: "tackles sacks snaps", LB: "tackles sacks interceptions snaps", DB: "interceptions tackles snaps",
      K: "fgMade fgAttempts extraPoints extraPointAttempts", P: sport === "football" ? "punts puntYards inside20" : "ip strikeouts earnedRuns walksAllowed",
      IF: "hits ab fieldingAssists errors", OF: "hits ab hr steals",
    };
    const order = ["gp", ...(focus[position] || "").split(" ")];
    const weight = key => order.includes(key) ? order.indexOf(key) : order.length;
    return columnsFor(league(), true).filter(c => !c.positions || c.positions.includes(position))
      .sort((a,b) => weight(a.key) - weight(b.key));
  }
  function boardTotals(recruiting) {
    const position = boardState[recruiting ? "recruiting" : "roster"].position;
    return (position ? roleColumns(position) : columnsFor(league())).slice(0, recruiting ? 3 : 5);
  }
  function sharedRates(players, selected) {
    if (!players.length || !features().statisticalRates) return [];
    const position = players[0].position;
    const first = {
      PG: ["astTo","assists:gp","turnovers:gp"], SG: ["efgPct","tsPct","threePm:threePa"],
      SF: ["tsPct","rebounds:gp","steals:gp"], PF: ["offensiveRebounds:gp","tsPct","blocks:gp"],
      C: sportFamily(league().sportKey) === "basketball" ? ["rebounds:gp","blocks:gp","tsPct"] : ["caughtStealingPct","fieldingPct"],
      DEF: ["tacklesWonPct","interceptions90","clearances90"], MID: ["passPct","keyPasses90","assists90"],
      FWD: ["goals90","goals:shots","shotsOnTarget:shots"], L: ["digs:sets","receptionErrorPct"],
      MB: ["blocks:sets","hitting:attacks"], QB: ["passYards:passAttempts","passCompletions:passAttempts","interceptionsThrown:passAttempts"],
      RB: ["rushYards:rushAttempts","rushTd:rushAttempts","catchPct"], DB: ["interceptions:gp","tackles100"],
      WR: ["catchPct","yardsTarget","receivingYards:receptions"], TE: ["yardsTarget","catchPct","receivingYards:receptions"],
      DL: ["sacks100","tackles100"], LB: ["tackles100","sacks100","interceptions:gp"],
      OPP: ["hitting:attacks","kills:sets","blocks:sets"], OH: ["hitting:attacks","kills:sets","receptionErrorPct"],
      S: ["assists:sets","digs:sets","aces:sets"], GK: ["saves:shotsFaced","goalsAllowed90","saves:gp"],
    }[position] || [];
    const order = r => first.includes(r.id) ? first.indexOf(r.id) : first.length;
    const observed = (league().rates || []).filter(r => r.positions.includes(position) &&
      players.every(p => Number.isFinite(p.rateValues?.[r.id]?.value))).sort((a,b) => order(a)-order(b));
    if (players.length === 1) return observed;
    const useful = observed.filter(r => r.id === selected || players.some(p => p.rateValues[r.id].value !== 0));
    // A sparse position may have only observed zero production. Its
    // opportunities and the valid zero still support a lineup decision.
    return useful.length ? useful : observed;
  }
  function rateTable(players, rates, selected) {
    if (!rates.length) return "";
    const row = r => '<tr' + (r.id === selected ? ' class="rate-chosen"' : '') + '><th scope="row">' +
      statTerm(r.label, "rate:" + r.id, league().sportKey, rates) + '</th>' + players.map(p => {
        const value = p.rateValues[r.id];
        return '<td><strong>' + esc(value.display) + '</strong><small class="rate-calculation">' + esc(value.formula) + '</small></td>';
      }).join("") + '</tr>';
    const table = list => '<div class="table-scroll" tabindex="0" role="region" aria-label="Last season rates"><table class="comparison-table role-rates"><thead><tr><th scope="col">Last season · Rates</th>' +
      players.map(p => '<th scope="col">' + esc(p.name) + '</th>').join("") + '</tr></thead><tbody>' + list.map(row).join("") + '</tbody></table></div>';
    const count = ["baseball","softball"].includes(league().sportKey) ? 7 : 4;
    const top = rates.filter((r,i) => i < count || r.id === selected), more = rates.filter(r => !top.includes(r));
    return table(top) + (more.length ? '<details class="role-more"><summary>More rates for ' + esc(players[0].positionLabel || players[0].position) + ' (' + more.length + ')</summary>' + table(more) + '</details>' : '');
  }

  function boardColumns(recruiting) {
    return [{ key: "number", label: "#", sortLabel: "jersey number" }, { key: "name", label: "Player" }, { key: "position", label: "Pos", sortLabel: "position" }, { key: "age", label: "Age" },
      ...boardTotals(recruiting), ...rateColumns(recruiting ? "recruiting" : "roster"), { key: "salary", label: recruiting ? "Signing cost" : "Salary", className: "money-cell" },
      ...(recruiting ? [{ key: "shortlist", label: "Shortlist", compact: true, className: "shortlist-heading" }] : [])];
  }

  function sortHeader(column, board) {
    const current = boardState[board];
    const active = current.sortKey === column.key;
    const direction = active ? current.direction === "asc" ? "ascending" : "descending" : "none";
    const nextDirection = active && current.direction === "asc" ? "descending" : "ascending";
    const help = statHelp(column, league().sportKey, league().rates || []);
    const helpAttributes = help ? ' data-stat-help data-stat-name="' + esc(help.name) + '" data-stat-description="' + esc(help.description) + '" aria-describedby="stat-tooltip"' : '';
    return '<th scope="col" class="' + (column.className || "") + ' stat-heading" aria-sort="' + direction + '"><button type="button" class="column-sort' + (active ? " is-sorted" : "") + '" data-sort-board="' + board + '" data-sort-key="' + esc(column.key) + '" data-focus-key="sort-' + board + '-' + esc(column.key) + '" aria-label="Sort by ' + esc(help?.name || column.sortLabel || column.label) + ', ' + nextDirection + '"' + helpAttributes + '>' +
      (column.compact ? '<span aria-hidden="true">★</span><span class="sr-only">Shortlist</span>' : esc(column.label)) + '<span class="sort-indicator" aria-hidden="true">' + (active && current.direction === "desc" ? "↓" : "↑") + '</span></button>' + (help ? '<button type="button" class="stat-info" data-stat-info' + helpAttributes + ' data-focus-key="stat-help-' + board + '-' + esc(column.key) + '" aria-label="About ' + esc(help.name) + '">?</button>' : '') + '</th>';
  }

  function mobileSortControls(recruiting) {
    const board = recruiting ? "recruiting" : "roster", current = boardState[board];
    return '<div class="mobile-sort-controls"><label>Sort by<select data-sort-select="' + board + '" data-focus-key="sort-select-' + board + '"><option value="">Original order</option>' +
      boardColumns(recruiting).map(column => '<option value="' + esc(column.key) + '"' + (current.sortKey === column.key ? " selected" : "") + '>' + esc(column.sortLabel || column.label) + '</option>').join("") +
      '</select></label><button type="button" class="sort-direction" data-sort-direction="' + board + '" data-focus-key="sort-direction-' + board + '" aria-label="Sort ' + (current.direction === "asc" ? "descending" : "ascending") + '"' + (!current.sortKey ? " disabled" : "") + '><span aria-hidden="true">' + (current.direction === "asc" ? "↑" : "↓") + '</span> ' + (current.direction === "asc" ? "Ascending" : "Descending") + '</button></div>';
  }

  function positionOptions(players, position, recruiting = false) {
    const state = league();
    const roles = new Map(players.map(player => [player.position, player.positionLabel]));
    const order = recruiting ? state.config.positions.map(item => item.position).filter(key => roles.has(key)) : [...roles.keys()];
    return '<option value="">All positions</option>' + order.map(key => {
      const required = recruiting && state.openings.some(item => item.position === key && item.count > 0);
      const filled = recruiting && !required && !state.discretionary?.available;
      const available = !recruiting || players.some(player => player.position === key && player.recruitable);
      const name = (required ? "◆ " : "") + key + " · " + roles.get(key) + (filled ? " · Filled" : available ? "" : " · Over budget");
      return '<option value="' + esc(key) + '"' + (position === key ? " selected" : "") + '>' + esc(name) + '</option>';
    }).join("");
  }

  function recruitStatus(player, state) {
    const open = state.openings.some(item => item.position === player.position && item.count > 0);
    const reason = !open && !state.discretionary?.available ? "Position filled" : "Budget shortfall";
    const slot = player.signingPreview?.usesDiscretionary ? "Additional spot" : "◆ Required";
    return '<small class="recruit-slot' + (player.recruitable ? "" : " is-blocked") + '">' + (player.recruitable ? slot : reason) + '</small>';
  }

  function table(players, recruiting) {
    const state = league();
    const cols = [...boardTotals(recruiting), ...rateColumns(recruiting ? "recruiting" : "roster")];
    return mobileSortControls(recruiting) + '<div class="table-scroll" tabindex="0" role="region" aria-label="' + (recruiting ? "Recruiting board" : "Current roster") + ' table"><table class="player-table" aria-label="' + (recruiting ? "Recruiting board" : "Current roster") + '"><thead><tr>' + boardColumns(recruiting).map(column => sortHeader(column, recruiting ? "recruiting" : "roster")).join("") + '</tr></thead><tbody>' +
      players.map((player) => {
        const selected = (recruiting ? selectedRecruit : selectedRoster) === player.id;
        return '<tr data-select-player="' + esc(player.id) + '" class="' + (selected ? "is-selected" : "") + '" aria-selected="' + selected + '"><td class="number-cell" data-label="Number">' + esc(player.number) + '</td><td class="player-cell"><button type="button" class="player-select" data-select="' + esc(player.id) + '" data-focus-key="select-' + esc(player.id) + '" aria-pressed="' + selected + '">' + canvas(player, "portrait-thumb") + '<span class="player-name"><strong>' + esc(player.name) + '</strong>' + (recruiting ? recruitStatus(player, state) : "") + '</span></button></td><td data-label="Position">' + esc(player.position) + '</td><td data-label="Age">' + player.age + '</td>' +
          cols.map((column) => '<td class="' + (column.className || '') + '" data-label="' + esc(column.label) + '">' + statCell(player, column) + '</td>').join("") + '<td class="money-cell" data-label="' + (recruiting ? "Signing cost" : "Annual salary") + '">' + formatMoney(player.salary) + '</td>' +
          (recruiting ? '<td class="shortlist-cell"><button type="button" class="shortlist-star" data-shortlist="' + esc(player.id) + '" data-focus-key="shortlist-' + esc(player.id) + '" aria-pressed="' + state.shortlistIds.includes(player.id) + '" aria-label="' + (state.shortlistIds.includes(player.id) ? "Remove " : "Add ") + esc(player.name) + (state.shortlistIds.includes(player.id) ? " from shortlist" : " to shortlist") + '"' + (blocked() ? " disabled" : "") + '>' + (state.shortlistIds.includes(player.id) ? "★" : "☆") + '</button></td>' : "") + '</tr>';
      }).join("") + '</tbody></table></div>';
  }

  function playerSummary(player, recruiting) {
    const extraStats = roleColumns(player.position).filter(column => column.key !== "gp" && player.stats[column.key] != null).slice(0, 4);
    return '<section class="management-panel selection-panel"><div class="selection-identity">' + canvas(player, "portrait-selected") + '<div><p class="player-role">#' + esc(player.number) + ' &nbsp; / &nbsp; ' + esc(player.position) + '</p><h3>' + esc(player.name) + '</h3><p>' + esc(player.positionLabel) + '</p><p class="muted player-bio">' + heightLabel(player.heightIn) + ' &nbsp; · &nbsp; Age ' + player.age + '<br>' + player.experience + ' years pro</p></div></div><dl class="mini-stats">' +
      extraStats.map((column) => '<div><dt>' + labelFor(column) + '</dt><dd>' + esc(statValue(player, column, league().config?.currency || "USD")) + '</dd></div>').join("") +
      '</dl><button type="button" class="management-secondary" data-profile="' + esc(player.id) + '">View ' + (recruiting ? "scouting report" : "player profile") + ' ' + ARROW + '</button>' +
      (recruiting ? '<p class="availability-line">Played ' + player.report.availability.played + ' of ' + player.report.availability.total + ' games last season.</p>' : "") + '</section>';
  }

  function roster() {
    const state = league();
    const available = features();
    const filtered = filterAndSortPlayers(state.roster, { ...boardState.roster, columns: boardTotals(false) });
    const selected = filtered.find((player) => player.id === selectedRoster) || filtered[0];
    if (selected) selectedRoster = selected.id;
    const positionFilter = '<label>Position<select id="roster-position" data-position-board="roster" data-focus-key="roster-position-filter">' + positionOptions(state.roster, boardState.roster.position) + '</select></label>';
    const playerTable = filtered.length ? table(filtered, false) : '<div class="management-panel empty-state"><h3>No players in this view</h3><p>Choose another position or show all positions.</p></div>';
    const payroll = '<p class="payroll-caption">Existing annual payroll: <strong>' + formatMoney(state.payroll) + '</strong></p>';
    const sidebar = '<aside class="roster-sidebar">' + (selected ? playerSummary(selected, false) : "") +
      '<section class="management-panel open-spots"><h2>OPEN ROSTER SPOTS</h2>' + openings() + (!routeAllowed({ page: 'recruiting' }, available, state) ? '' : '<button class="management-primary" type="button" data-route="recruiting">View recruiting board ' + ARROW + '</button>') +
      (allowed("recruiting-history") ? '<button type="button" class="text-button" data-route="recruiting-history">Recruiting history →</button>' : "") + '</section></aside>';
    if (available.statisticalRates !== true) {
      return '<main class="management-main roster-layout"><section class="player-list"><div class="section-heading"><h2>CURRENT ROSTER</h2><p>Last season</p></div><div class="recruit-filters roster-filters">' + positionFilter + '<span>' + filtered.length + ' players</span></div>' +
        playerTable + payroll + '</section>' + sidebar + '</main>';
    }
    return '<main class="management-main roster-layout roster-workspace"><section class="player-list"><div class="section-heading"><div><h2>CURRENT ROSTER</h2><p>Last season</p></div><span class="roster-count">' + filtered.length + ' players</span></div><div class="roster-toolbar"><div class="recruit-filters roster-filters">' + positionFilter + '</div>' +
      rateControls("roster", state.roster) + '</div>' + playerTable + payroll + '</section><div class="roster-details' + (available.playerComparisons ? ' has-comparison' : '') + '">' + sidebar +
      (available.playerComparisons ? comparisonPanel(state.roster, "roster") : "") + '</div></main>';
  }

  function recruitingStatus() {
    return renderWeekStatus(1, {
      completedWeeks: record()?.progression?.completedWeeks, confirmed: league().complete,
      detail: (signingSummary ? signingSummary.name + " joined your team. " : "") + "Your roster is full. All signings are final."
    });
  }

  function recruitingNeeds(state) {
    const required = state.openings.filter(item => item.count > 0);
    const additional = state.discretionary;
    const option = (key, label, count) => {
      const active = key && boardState.recruiting.position === key;
      const pressed = key ? ' aria-pressed="' + !!active + '"' : ' aria-label="Any position, one additional spot available. Show all positions."';
      return `<button class="recruit-need${key ? "" : " extra"}" type="button" data-recruit-need="${esc(key)}" data-focus-key="need-${esc(key)}"${pressed}>
        <strong>${esc(key || "+1")}</strong><span>${esc(label)}<small>${esc(count)}</small></span></button>`;
    };
    const tiles = required.map(item => option(item.position, item.label, item.count + " needed"));
    if (additional?.available) tiles.push(option("", "Any position", "1 available"));
    else if (additional) {
      const signed = state.roster.find(player => player.id === additional.playerId);
      tiles.push(`<div class="recruit-need used"><strong aria-hidden="true">✓</strong><span>Any position<small>Used${signed ? " · " + esc(signed.position) : ""}</small></span></div>`);
    }
    const hint = !additional?.available ? "Only players at open positions can sign." : required.length
      ? "Sign in any order. A player fills a required spot at their position before using your extra spot."
      : "All required positions filled. Choose one more player at any position.";
    return `<div class="recruit-needs" role="group" aria-label="Filter by open roster spot">${tiles.join("")}</div>
      <p class="recruit-key" id="recruit-key"><span>◆ Required position</span><span>★ Shortlist</span>${hint}</p>`;
  }

  function recruiting() {
    const state = league();
    const historyLink = allowed("recruiting-history") ? '<button type="button" class="text-button" data-route="recruiting-history">Recruiting history</button>' : "";
    const rosterLink = '<button type="button" class="text-button" data-route="roster">View updated roster ' + ARROW + '</button>';
    if (state.complete) {
      return `<main class="management-main recruiting-main">${recruitingStatus()}<div class="section-heading"><h2>RECRUITING BOARD</h2>${rosterLink}${historyLink}</div></main>`;
    }
    // Keep a closed position's existing shortlist entries inspectable. Every
    // original player also remains in Recruiting History until Week 2 opens.
    const pool = state.discretionary?.available || shortlistOnly ? state.candidates :
      state.candidates.filter(player => state.openings.some(item => item.position === player.position && item.count > 0));
    const current = boardState.recruiting;
    if (current.position && !pool.some(player => player.position === current.position)) current.position = "";
    // A position change or signing can remove the sorted stat from this view.
    if (current.sortKey && !boardColumns(true).some(col => col.key === current.sortKey)) {
      current.sortKey = null;
      current.direction = "asc";
    }
    const filtered = filterAndSortPlayers(pool, { ...current, columns: boardTotals(true), shortlistOnly, shortlistIds: state.shortlistIds });
    const selected = filtered.find(player => player.id === selectedRecruit) || filtered[0];
    if (selected) selectedRecruit = selected.id;
    const eligible = filtered.filter(player => player.recruitable).length;
    const summary = signingSummary ? `<section class="signing-result" role="status" tabindex="-1"><strong>Signing confirmed</strong>
      <span>${esc(signingSummary.name)} joined your roster.</span>${rosterLink}</section>` : "";
    return `<main class="management-main recruiting-main">
      ${summary}
      <div class="section-heading"><h2>RECRUITING BOARD</h2>${historyLink}</div>
      ${recruitingNeeds(state)}
      <div class="roster-layout"><section class="player-list" aria-label="Recruits">
        <div class="recruit-filters">
          <label>Position<select id="recruit-position" data-position-board="recruiting" data-focus-key="position-filter" aria-describedby="recruit-key">${positionOptions(pool, current.position, true)}</select></label>
          <button type="button" class="filter-toggle${shortlistOnly ? " is-active" : ""}" id="shortlist-filter" aria-pressed="${shortlistOnly}" data-focus-key="shortlist-filter">Shortlist (${state.shortlistIds.length})</button>
          <span role="status">${eligible} of ${filtered.length} eligible to sign</span>
        </div>
        ${features().statisticalRates ? rateControls("recruiting", pool) : ""}
        ${filtered.length ? table(filtered, true) : '<div class="management-panel empty-state"><h3>No recruits in this view</h3><p>Try another position or switch off the shortlist filter.</p></div>'}
        <p class="payroll-caption">Signing cost equals one season’s salary. Each signing uses recruiting funds once.</p>
      </section>
      ${selected ? `<aside class="roster-sidebar" tabindex="-1" aria-label="Selected recruit">
        <button type="button" class="text-button back-to-recruits" data-back-to-recruits>↑ Back to recruits</button>
        ${playerSummary(selected, true)}${signingCard(selected)}
      </aside>` : ""}
      </div></main>`;
  }

  function signingImpact(player) {
    return player.signingPreview?.usesDiscretionary ? "Uses your additional roster spot." :
      "Fills your required " + player.positionLabel.toLowerCase() + " position.";
  }

  function signingCard(player) {
    const state = league();
    const possible = player.recruitable === true && !state.complete;
    const marked = state.shortlistIds.includes(player.id);
    // Keep the earlier, required-only projection usable during release.
    const balance = player.signingPreview?.budgetAfter ?? state.budget - player.salary;
    const reason = player.signingBlockReason || (state.complete ? "All roster spots are filled." : "No open spot for this position.");
    return `<section class="management-panel signing-card">
      <div class="signing-cost"><span>Signing cost</span><strong>${formatMoney(player.salary)}</strong></div>
      ${possible ? `<p><strong>${formatMoney(balance)}</strong> left if signed</p><p class="signing-impact">${esc(signingImpact(player))}</p>` :
        `<p class="signing-reason" id="signing-reason">${esc(reason)}</p>`}
      <div class="signing-buttons">
        <button type="button" class="management-secondary" data-shortlist="${esc(player.id)}" data-focus-key="shortlist-profile-${esc(player.id)}" aria-pressed="${marked}"${blocked() ? " disabled" : ""}>${marked ? "Remove from shortlist" : "+ Add to shortlist"}</button>
        ${possible ? `<button type="button" class="management-primary" data-sign="${esc(player.id)}" data-focus-key="sign-${esc(player.id)}"${blocked() ? " disabled" : ""}>Sign player ${ARROW}</button>` :
          `<button type="button" class="signing-unavailable" data-sign="${esc(player.id)}" aria-describedby="signing-reason" disabled>Signing unavailable</button>`}
      </div></section>`;
  }

  function profile(player, recruitingProfile) {
    const state = league();
    const selectedTab = route.tab;
    const regularTabs = [["overview", "Overview"], ["statistics", "Statistics"], ["scouting", "Scouting report"], ["game-log", "Game log"], ["advanced", "Advanced analytics"]];
    const tabMarkup = regularTabs.filter(([key]) => routeAllowed({ page: route.page, playerId: player.id, tab: key }, features(), state, record()?.progression)).map(([key, label]) => (key === "scouting" && features().recruiting === false || FEATURE_ROUTES[key] && !features()[FEATURE_ROUTES[key]]) ? lockButton(label, key) : '<button type="button" role="tab" data-tab="' + key + '" data-focus-key="profile-tab-' + key + '" aria-selected="' + (selectedTab === key) + '" class="' + (selectedTab === key ? "is-current" : "") + '">' + label + '</button>').join("");
    const detail = selectedTab === "scouting" ? report(player, recruitingProfile) :
      selectedTab === "statistics" ? statistics(player, true) :
      selectedTab === "game-log" && features().currentSeason ? renderPlayerSeason(latestLeague(), player.id) :
      selectedTab === "game-log" ? '<section class="management-panel"><h2>SEASON HISTORY</h2><p>Last season: ' + player.stats.gp + ' games played.</p><p class="muted">Detailed game-by-game logs have not been added to this milestone.</p></section>' :
      selectedTab === "advanced" ? '<section class="management-panel"><h2>ADVANCED ANALYTICS</h2><p>Your instructor has enabled this section.</p><p class="muted">Analytical tools will be introduced in a later milestone.</p></section>' :
      '<section class="management-panel details-panel"><h2>PLAYER DETAILS</h2><dl class="profile-details">' +
      [["Age", player.age], ["Height", heightLabel(player.heightIn)], ["Weight", player.weightLb + " lb"], ["Experience", player.experience + " years"], ["Position", player.position]].map(([label, value]) => '<div><dt>' + label + '</dt><dd>' + esc(value) + '</dd></div>').join("") +
      '</dl></section>' + statistics(player, false) + '<section class="management-panel contract-panel"><h2>' + (recruitingProfile ? "ASKING CONTRACT" : "CONTRACT") + '</h2><dl><div><dt>Annual salary</dt><dd>' + formatMoney(player.salary) + '</dd></div><div><dt>Years ' + (recruitingProfile ? "requested" : "remaining") + '</dt><dd>' + player.contractYears + '</dd></div></dl></section>';
    const team = player.team || organization();
    return '<main class="management-main profile-main"><div class="profile-back"><button type="button" data-back-list>← &nbsp; Back to ' + (recruitingProfile ? "recruiting board" : "roster") + '</button>' +
      '</div><div class="profile-layout"><aside class="profile-sidebar"><section class="portrait-card">' + canvas(player) +
      '<div class="portrait-caption"><div class="profile-team-logo" data-logo-id="' + esc(team.logoId || organization().logoId) + '" data-logo-primary="' + esc(team.primaryColor || organization().primaryColor) + '" data-logo-secondary="' + esc(team.secondaryColor || organization().secondaryColor) + '"></div><p class="player-role">#' + esc(player.number) + ' &nbsp; / &nbsp; ' + esc(player.positionLabel) + '</p><h1>' + esc(player.name) + '</h1><p class="portrait-team-name">' + esc(team.name || ((team.homeCity || "") + " " + (team.nickname || ""))) + '</p></div></section>' +
      (recruitingProfile ? signingCard(player) : "") + '</aside><div class="profile-content"><nav class="profile-tabs" role="tablist" aria-label="Player profile sections">' + tabMarkup + '</nav><div class="profile-sections" role="tabpanel">' + detail + '</div></div></div></main>';
  }

  function statistics(player, all) {
    const cols = roleColumns(player.position).filter(c => player.stats[c.key] != null);
    return '<section class="management-panel statistics-panel"><div class="panel-title"><h2>LAST SEASON</h2><span>' + player.stats.gp + ' games played</span></div><dl class="profile-statistics' + (all ? " full-statistics" : "") + '">' +
      (all ? cols : cols.slice(0, 6)).map((column) => '<div><dt>' + labelFor(column) + '</dt><dd>' + esc(statValue(player, column, league().config?.currency || "USD")) + '</dd></div>').join("") + '</dl>' + (all ? rateTable([player], sharedRates([player])) : "") + '</section>';
  }

  function noteText(value) {
    return esc(value).replace(/\bERA\b/g, () => statTerm("ERA", "era", league().sportKey));
  }
  function report(player, recruitingProfile) {
    const notes = player.report;
    const available = notes.availability;
    const menu = notes.interviews || [];
    const current = menu.find((item) => item.id === interviews.get(player.id)) || menu[0];
    return '<section class="management-panel scout-notes"><div class="panel-title"><h2>SCOUT’S NOTES</h2><span>Last season / ' + notes.observedGames + ' games observed</span></div><div class="scout-columns"><div><h3>STRENGTHS</h3>' + notes.strengths.map((note) => '<p>' + noteText(note) + '</p>').join("") + '</div><div><h3>CONCERNS</h3>' + notes.concerns.map((note) => '<p>' + noteText(note) + '</p>').join("") + '</div></div></section>' +
      (recruitingProfile && current ? '<section class="management-panel interview-panel"><h2>PLAYER INTERVIEW</h2><label class="interview-label" for="interview-question">Choose a question<select id="interview-question" data-player="' + esc(player.id) + '" data-focus-key="interview-question">' + menu.map((item) => '<option value="' + esc(item.id) + '"' + (current.id === item.id ? " selected" : "") + '>' + esc(item.question) + '</option>').join("") + '</select></label><h3>' + esc(current.question) + '</h3><blockquote>' + esc(current.answer) + '</blockquote></section>' : "") +
      '<section class="management-panel coach-panel"><div class="panel-title"><h2>COACH’S PERSPECTIVE</h2><span>Head coach / Season review</span></div><blockquote>' + noteText(notes.coach) + '</blockquote></section><section class="management-panel availability-panel"><h2>AVAILABILITY</h2><strong>' + available.played + ' of ' + available.total + ' games played</strong><p>' + esc(available.note) + '</p></section>';
  }

  function selectedRate(board, players = []) {
    const current = rateState[board];
    const position = boardState[board]?.position;
    const options = (league().rates || []).filter(rate => (!position || rate.positions.includes(position)) && (!players.length || players.some(player => Number.isFinite(player.rateValues?.[rate.id]?.value))));
    if (!options.length) return null;
    if (!options.some(rate => rate.statistic === current.statistic)) current.statistic = options[0].statistic;
    const denominators = options.filter(rate => rate.statistic === current.statistic);
    if (!denominators.some(rate => rate.id === current.rateId)) current.rateId = denominators[0].id;
    return denominators.find(rate => rate.id === current.rateId);
  }

  function rateControls(board, players) {
    const current = rateState[board], chosen = selectedRate(board, players);
    if (!chosen) return '';
    const position = boardState[board]?.position;
    const rates = (league().rates || []).filter(rate => (!position || rate.positions.includes(position)) && players.some(player => Number.isFinite(player.rateValues?.[rate.id]?.value)));
    const statistics = [...new Set(rates.map(rate => rate.statistic))];
    return '<div class="rate-controls"><label>Statistic<select data-rate-statistic="' + board + '" data-focus-key="rate-statistic-' + board + '">' + statistics.map(stat => '<option value="' + esc(stat) + '"' + (current.statistic === stat ? ' selected' : '') + '>' + esc(stat) + '</option>').join('') + '</select></label><label>Denominator<select data-rate-denominator="' + board + '" data-focus-key="rate-denominator-' + board + '">' + rates.filter(rate => rate.statistic === current.statistic).map(rate => '<option value="' + esc(rate.id) + '"' + (chosen.id === rate.id ? ' selected' : '') + '>' + esc(rate.denominatorLabel) + '</option>').join('') + '</select></label><span class="rate-term">' + statTerm(chosen.label, "rate:" + chosen.id, league().sportKey, rates) + '</span></div>';
  }

  function rateColumns(board) {
    if (!features().statisticalRates) return [];
    const rate = selectedRate(board);
    return rate ? [
      { key: 'total:' + rate.id, rateId: rate.id, mode: 'totals', className: 'rate-cell rate-total', label: statHelp({ key: 'total:' + rate.id, rateId: rate.id, mode: 'totals' }, league().sportKey, league().rates)?.name || rate.statistic + ' total' },
      { key: 'rate:' + rate.id, rateId: rate.id, mode: 'rates', className: 'rate-cell calculated-rate', label: rate.label },
    ] : [];
  }

  function statCell(player, column) {
    const observation = column.rateId ? player.rateValues?.[column.rateId] : null;
    if (observation?.components && column.mode === 'totals') {
      return esc(statValue(player, column)) + '<small class="rate-calculation">Out of ' + esc(observation.components.map(c => c.denominator ?? "—").join(" · ")) + '</small>';
    }
    return esc(statValue(player, column, league().config.currency)) + (observation ? '<small class="rate-calculation">' + esc(column.mode === 'totals' ? 'Out of ' + (observation.denominator ?? 'Unavailable') : observation.formula) + '</small>' : '');
  }

  function comparisonPanel(players, context) {
    if (!players.length) return '';
    const ids = comparisons[context];
    const position = boardState[context].position;
    const group = players.filter(p => !position || p.position === position);
    const first = group.find(p => p.id === ids[0]) || group[0];
    if (!first) return "";
    ids[0] = first.id;
    const others = group.filter(p => p.id !== first.id && p.position === first.position);
    ids[1] = (others.find(p => p.id === ids[1]) || others[0])?.id;
    const choices = [first, others.find(p => p.id === ids[1])];
    const comparable = !!choices[1];
    const cols = comparable ? roleColumns(first.position).filter(c => choices.every(p => p.stats[c.key] != null)) : [];
    const rates = comparable ? sharedRates(choices, rateState[context].rateId) : [];
    return '<section class="management-panel comparison-panel"><h2>PLAYER COMPARISON</h2><div class="comparison-pickers">' + choices.map((player, index) => '<label>' + (index ? 'Compare with' : 'Player') + '<select data-compare-context="' + context + '" data-compare-index="' + index + '" data-focus-key="compare-' + context + '-' + index + '">' + (index ? others : group).map(item => '<option value="' + esc(item.id) + '"' + (item.id === player.id ? ' selected' : '') + '>' + esc(item.name + ' · ' + item.position) + '</option>').join('') + '</select></label>').join('') + '</div>' + (!comparable ? '<p>No other player at this position is available to compare.</p>' : '<div class="table-scroll" tabindex="0" role="region" aria-label="Player comparison"><table class="comparison-table"><thead><tr><th scope="col">Last season</th>' + choices.map(player => '<th scope="col">' + esc(player.name) + '</th>').join('') + '</tr></thead><tbody>' + cols.map(col => '<tr><th scope="row">' + labelFor(col) + '</th>' + choices.map(player => '<td>' + statCell(player, col) + '</td>').join('') + '</tr>').join('') +  '</tbody></table></div>' + rateTable(choices, rates, rateState[context].rateId)) + '</section>';
  }

  function historyDetails(entry) {
    const player = entry.player, notes = player.report;
    const interviews = (entry.interviews || []).map(item => item.questionId);
    const answers = notes.interviews.filter(item => interviews.includes(item.id));
    return '<article class="management-panel history-player"><div class="selection-identity">' + canvas(player, 'portrait-selected') + '<div><p class="player-role">' + esc(entry.status === 'available' ? 'Other available recruit' : entry.status === 'signed' ? entry.discretionary ? 'Signed · Additional spot' : 'Signed recruit' : 'Shortlisted recruit') + '</p><h3>' + esc(player.name) + '</h3><p>' + esc(player.positionLabel) + '</p></div></div><dl class="home-totals"><div><dt>' + (entry.status === 'signed' ? 'Signing cost' : 'Recruiting cost') + '</dt><dd>' + (entry.cost == null ? 'Unavailable' : formatMoney(entry.cost)) + '</dd></div></dl><h4>SCOUTING REPORT</h4>' + notes.strengths.map(note => '<p>' + noteText(note) + '</p>').join('') + notes.concerns.map(note => '<p>' + noteText(note) + '</p>').join('') + '<blockquote>' + noteText(notes.coach) + '</blockquote><h4>RECORDED INTERVIEWS</h4>' + (answers.length ? answers.map(item => '<p><strong>' + esc(item.question) + '</strong></p><blockquote>' + esc(item.answer) + '</blockquote>').join('') : entry.interviewHistoryAvailable ? '<p>No interview selections recorded.</p>' : '<p>Historical interview selections unavailable.</p>') + (!entry.interviewHistoryAvailable && answers.length ? '<p>Earlier interview activity unavailable.</p>' : '') + '</article>';
  }

  function recruitingHistory() {
    const { startingBudget, budget, recruitingHistory: entries = [] } = league();
    const finances = `<dl class="history-finances">
      <div><dt>Original recruiting budget</dt><dd>${formatMoney(startingBudget)}</dd></div>
      <div><dt>Total recruiting expenditures</dt><dd>${formatMoney(startingBudget - budget)}</dd></div>
      <div><dt>Unspent recruiting funds</dt><dd>${formatMoney(budget)}</dd></div>
    </dl>`;
    const current = boardState.history;
    const filtered = filterAndSortPlayers(entries.filter(entry => !historyStatus || (historyStatus === "considered" ? entry.considered && entry.status !== "signed" : entry.status === historyStatus)).map(entry => entry.player), { ...current, columns: columnsFor(league(), true) });
    const columns = [...columnsFor(league()), ...rateColumns('history')];
    const choices = comparisons.history;
    const comparisonPlayers = entries.map(entry => entry.player);
    if (!choices[0]) choices[0] = entries.find(entry => entry.status === 'signed')?.player.id;
    if (!choices[1]) choices[1] = entries.find(entry => entry.status !== 'signed')?.player.id;
    const comparison = comparisonPanel(comparisonPlayers, 'history');
    return '<main class="management-main"><div class="section-heading"><h2>RECRUITING HISTORY</h2><p>Original recruiting records</p></div>' + finances + '<div class="recruit-filters"><label>Position<select data-position-board="history" data-focus-key="history-position">' + positionOptions(comparisonPlayers, current.position) + '</select></label><label>Status<select data-history-status data-focus-key="history-status"><option value="">All recruits</option>' + [['signed', 'Signed'], ['shortlisted', 'Shortlisted'], ['available', 'Other available recruits'], ['considered', 'Other recruits with recorded activity']].map(([key, label]) => '<option value="' + key + '"' + (historyStatus === key ? ' selected' : '') + '>' + label + '</option>').join('') + '</select></label><span>' + filtered.length + ' recruits</span></div>' +
      (features().statisticalRates ? rateControls('history', comparisonPlayers) : '') + '<div class="table-scroll" tabindex="0" role="region" aria-label="Recruiting history"><table class="player-table history-table"><thead><tr>' + [{ key: 'name', label: 'Player' }, { key: 'position', label: 'Position' }, ...columns, { key: 'salary', label: 'Recruiting cost' }].map(column => sortHeader(column, 'history')).join('') + '<th scope="col">Status</th></tr></thead><tbody>' + filtered.map(player => {
        const entry = entries.find(item => item.player.id === player.id);
        return '<tr><td>' + esc(player.name) + '</td><td>' + esc(player.position) + '</td>' + columns.map(column => '<td>' + statCell(player, column) + '</td>').join('') + '<td>' + (entry.cost == null ? 'Unavailable' : formatMoney(entry.cost)) + '</td><td>' + esc(entry.status === 'available' ? entry.considered ? 'Available · recorded activity' : 'Other available' : entry.status === 'signed' ? entry.discretionary ? 'Signed · Additional spot' : 'Signed' : 'Shortlisted') + '</td></tr>';
      }).join('') + '</tbody></table></div>' + (!entries.length ? '<p class="empty-state">Recruiting records unavailable.</p>' : '') + '<p class="muted history-note">Other available recruits were on the board; this does not mean you considered them. Previously unrecorded activity is unavailable.</p>' + comparison + '<div class="history-details">' + choices.map(id => entries.find(entry => entry.player.id === id)).filter(Boolean).map(historyDetails).join('') + '</div></main>';
  }

  function draftDecisions() {
    if (lineupDraft === null) lineupDraft = (league().lineup?.decisions || []).map(({ slotId, starterId, alternativeId, rateId }) => ({ slotId, starterId, alternativeId, rateId }));
    while (lineupDraft.length < 3) lineupDraft.push({ slotId: '', starterId: '', alternativeId: '', rateId: '' });
    return lineupDraft;
  }

  function completeDecisions() {
    const state = league();
    return draftDecisions().filter(decision => {
      const slot = state.lineupConfig?.slots.find(item => item.id === decision.slotId);
      const starter = state.roster.find(player => player.id === decision.starterId);
      const alternative = state.roster.find(player => player.id === decision.alternativeId);
      return slot && starter && alternative && starter.id !== alternative.id && slot.positions.includes(starter.position) && slot.positions.includes(alternative.position) && Number.isFinite(starter.rateValues?.[decision.rateId]?.value) && Number.isFinite(alternative.rateValues?.[decision.rateId]?.value);
    });
  }

  function decisionEditor(decision, index) {
    const state = league(), decisions = draftDecisions();
    const slots = state.lineupConfig.slots;
    const slot = slots.find(item => item.id === decision.slotId);
    const eligible = slot ? state.roster.filter(player => slot.positions.includes(player.position)) : [];
    const otherStarters = decisions.filter((item, i) => i !== index).map(item => item.starterId);
    const starter = eligible.find(player => player.id === decision.starterId), alternative = eligible.find(player => player.id === decision.alternativeId);
    const rates = starter && alternative ? sharedRates([starter, alternative],decision.rateId) : [];
    const count = state.sportKey === 'softball' && starter?.position === 'P' ? 8 :
      ['baseball','softball'].includes(state.sportKey) ? 7 : 6;
    const expanded = expandedRates.has(index);
    const visible = rates.filter((rate,i) => expanded || i < count || rate.id === decision.rateId);
    const option = (value, label, selected, disabled = false) => '<option value="' + esc(value) + '"' + (selected ? ' selected' : '') + (disabled ? ' disabled' : '') + '>' + esc(label) + '</option>';
    const select = (field, label, options) => '<label>' + label + '<select data-decision-index="' + index + '" data-decision-field="' + field + '" data-focus-key="decision-' + index + '-' + field + '"' + (blocked() ? ' disabled' : '') + '><option value="">Choose…</option>' + options + '</select></label>';
    return '<section class="management-panel decision-editor"><div class="panel-title"><h3>STARTING DECISION ' + (index + 1) + '</h3><span>Student selection</span></div><div class="decision-controls">' +
      select('slotId', 'Starting role', slots.map(item => { const count = state.roster.filter(player => item.positions.includes(player.position)).length; return option(item.id, item.label + ' · ' + count + ' eligible', item.id === decision.slotId, count < 2 || decisions.some((other, i) => i !== index && other.slotId === item.id)); }).join('')) +
      select('starterId', 'Your starter', eligible.map(player => option(player.id, player.name + ' · ' + player.position, player.id === decision.starterId, otherStarters.includes(player.id))).join('')) +
      select('alternativeId', 'Alternative considered', eligible.filter(player => player.id !== decision.starterId).map(player => option(player.id, player.name + ' · ' + player.position, player.id === decision.alternativeId)).join('')) +
      select('rateId', 'Supporting rate', visible.map(rate => option(rate.id, rate.label, rate.id === decision.rateId)).join('')) + '</div>' +
      (rates.length > count ? '<button type="button" class="text-button" data-more-rates="' + index + '" data-focus-key="more-rates-' + index +
        '" aria-expanded="' + expanded + '"' + (blocked() ? ' disabled' : '') + '>' + (expanded ? 'Fewer supporting rates' : 'More supporting rates') + '</button>' : '') +
      (starter && alternative ? rateTable([starter, alternative], rates, decision.rateId) + '<div class="table-scroll" tabindex="0" role="region" aria-label="Eligible player totals"><table class="comparison-table"><thead><tr><th scope="col">Last season totals</th><th scope="col">' + esc(starter.name) + '</th><th scope="col">' + esc(alternative.name) + '</th></tr></thead><tbody>' + roleColumns(starter.position).filter(column => [starter, alternative].every(player => player.stats[column.key] != null)).map(column => '<tr><th scope="row">' + labelFor(column) + '</th><td>' + statCell(starter, column) + '</td><td>' + statCell(alternative, column) + '</td></tr>').join('') + '</tbody></table></div>' : '') +
      (starter && alternative && decision.rateId ? '<div class="decision-evidence">'  + [starter, alternative].map(player => { const observation = player.rateValues?.[decision.rateId]; return '<div><strong>' + esc(player.name) + '</strong><span>' + esc(observation?.display || '—') + '</span><small>' + esc(observation?.formula || 'Unavailable') + '</small></div>'; }).join('') + '</div>' : starter && alternative ? '<p class="muted">Select a supporting rate above.</p>' : '<p class="muted">Choose a role and two players to compare their evidence.</p>') + '</section>';
  }

  function lineup() {
    const state = league();
    if (!state.lineupConfig) return '<main class="management-main"><section class="management-panel"><h2>STARTING LINEUP</h2><p>Lineup configuration unavailable.</p></section></main>';
    const decisions = draftDecisions(), completed = completeDecisions();
    const unique = new Set(completed.map(item => item.slotId)).size === completed.length && new Set(completed.map(item => item.starterId)).size === completed.length;
    const assignments = previewLineup(state.roster, state.lineupConfig.slots, completed);
    const missing = assignments.filter(item => !item.playerId);
    const changed = decisions.some((choice, i) => Object.keys(choice).some(key =>
      choice[key] !== (state.lineup?.decisions[i]?.[key] || "")));
    const status = renderWeekStatus(2, {
      completedWeeks: record()?.progression?.completedWeeks, confirmed: state.lineup?.confirmed,
      draft: !!state.lineup?.updatedAt,
      detail: changed ? "Your confirmed lineup is on file. You have unsaved changes. Confirm again to replace it." :
        "Your starting lineup is confirmed. You can revise it while Week 2 is open.",
      nextStep: (changed ? "You have unsaved changes. " : "Draft saved. ") + "Confirm your lineup to finish Week 2."
    });
    return '<main class="management-main"><div class="section-heading"><h2>STARTING LINEUP</h2><p>Week 2 · Overrated?</p></div>' +
      status + '<section class="management-panel lineup-heading"><h3>' + esc(state.lineupConfig.label) + '</h3><p class="lineup-progress" role="status">' + completed.length + ' of 3 starting decisions completed</p><p>Choose three starters, an alternative for each, and a supporting rate. The remaining roles fill automatically.</p></section>' + decisions.map(decisionEditor).join('') +
      '<section class="management-panel"><h2>COMPLETE LINEUP</h2><div class="table-scroll" tabindex="0" role="region" aria-label="Starting lineup preview"><table class="comparison-table"><thead><tr><th scope="col">Role</th><th scope="col">Starter</th><th scope="col">Selection</th></tr></thead><tbody>' + assignments.map(item => '<tr><th scope="row">' + esc(state.lineupConfig.slots.find(slot => slot.id === item.slotId).label) + '</th><td>' + esc(state.roster.find(player => player.id === item.playerId)?.name || 'Unfilled · no eligible roster player') + '</td><td><span class="selection-badge ' + item.source + '">' + (item.source === 'student' ? 'Your choice' : 'Automatic') + '</span></td></tr>').join('') + '</tbody></table></div>' +
      (missing.length ? '<p class="muted">' + missing.length + ' role(s) lack eligible roster coverage. Your three decisions can still be saved; no additional recruiting is required.</p>' : '') +
      (state.lineup?.confirmed ? '<p class="draft-warning">Saving a draft reopens Week 2 and pauses access to later weeks until you confirm again.</p>' : '') +
      '<div class="lineup-actions"><button type="button" class="management-secondary" data-save-lineup="draft"' + (blocked() || !unique ? ' disabled' : '') + '>Save draft</button><button type="button" class="management-primary" data-save-lineup="confirm"' + (blocked() || completed.length !== 3 || !unique ? ' disabled' : '') + '>Confirm and save lineup ' + ARROW + '</button></div><p class="muted">Each saved decision records both players’ totals, opportunities and rate at that time.</p></section>' + savedDecisionSummary() + '</main>';
  }

  function savedDecisionSummary() {
    const saved = league().lineup?.decisions || [];
    if (!saved.length) return '';
    return '<section class="management-panel"><h2>SAVED DECISIONS</h2><div class="saved-decisions">' + saved.map((decision, index) => '<article><h3>DECISION ' + (index + 1) + ' · ' + esc(league().lineupConfig.slots.find(slot => slot.id === decision.slotId)?.label || decision.slotId) + '</h3><p>' + statTerm(decision.rateLabel || decision.rateId, 'rate:' + decision.rateId, league().sportKey, league().rates) + '</p>' + [decision.starter, decision.alternative].map((player, playerIndex) => '<p><strong>' + (playerIndex ? 'Alternative: ' : 'Starter: ') + esc(player.name) + '</strong><br>' + esc(player.display) + '<small class="rate-calculation">' + esc(player.formula) + '</small></p>').join('') + '</article>').join('') + '</div></section>';
  }

  function teamStats() {
    const state = league();
    return '<main class="management-main"><section class="management-panel"><h2>LAST SEASON · TEAM STATS</h2><p>' + esc(state.history?.[0]?.seasonLabel || "Last season") + '</p><div class="table-scroll"><table class="player-table"><thead><tr><th>Player</th>' + columnsFor(state).map((column) => '<th>' + labelFor(column) + '</th>').join("") + '</tr></thead><tbody>' + state.roster.map((player) => '<tr><td>' + esc(player.name) + '</td>' + columnsFor(state).map((column) => '<td>' + esc(statValue(player, column, league().config?.currency || "USD")) + '</td>').join("") + '</tr>').join("") + '</tbody></table></div></section></main>';
  }

  function simulationReview(state) {
    const lineup = allowed("lineup"), playingTime = !!state.season && allowed("playing-time");
    return { lineup, playingTime,
      lineupChanged: lineup && lineupDraft?.some((choice, i) => Object.keys(choice).some(key =>
        choice[key] !== (state.lineup?.decisions[i]?.[key] || ""))),
      timeChanged: playingTime && seasonDraft && ["starterId", "reserveId", "statisticId", "adjustment"].some(key =>
        seasonDraft[key] !== state.season.decision?.[key]) };
  }

  function returnBar() {
    if (sourceReport && allowed(sourceReport)) return '<div class="sim-return">' +
      '<button type="button" data-return-third>← Return to report</button><span>' +
      (sourceReport==="board-final" ? "Final Board Meeting" : "Board Meeting 3") + '</span></div>';
    if (!simulationReturn || route.page !== simulationReturn.review || !allowed(simulationReturn.page)) return "";
    const title = { "playing-time": "season opener", "coaches-poll": "games 6 and 7",
      "game-day": "Game Day", coach: "pregame", fixture: "pregame", facility: "Practice Facility", "game-plan":"Game Plan", "ticket-office":"Ticket Office", "training-room":"Training Room", playoffs:"Bracket Challenge" }[simulationReturn.page];
    return `<div class="sim-return">
      <button type="button" data-return-before-sim${busy ? " disabled" : ""}>← Back to ${title}</button>
      <span>Confirm any changes you want to use before returning.</span>
      </div>`;
  }

  function render(options) {
    if (disposed) return;
    renderingRecord = session.record;
    prepareSync(renderingRecord);
    if (sync?.gamePlan && ["game-plan","fixture-plan"].includes(route.page)) renderingRecord.league.gamePlan.next = sync.coach;
    if (sync?.trainingRoom && route.page === "fixture-training") renderingRecord.league.trainingRoom.next = sync.coach;
    if (sync?.ticketOffice && route.page === "fixture-tickets") renderingRecord.league.ticketOffice.next = sync.coach;
    if (sync?.fixture && !sync.trainingRoom && !sync.ticketOffice && !sync.gamePlan && route.page === "fixture") renderingRecord.league.fixtures.next = sync.coach;
    if (sync && !sync.fixture && route.page === "coach")
      renderingRecord.league.coach = sync.coach;
    try { renderFrame(options); } finally { renderingRecord = null; }
  }

  function renderFrame({ top = false } = {}) {
    if (disposed || !record()?.organization) return;
    const generation = ++revision;
    observer?.();
    observer = null;
    mediaCleanup?.(); mediaCleanup = null;
    pollCleanup?.(); pollCleanup = null;
    coachCleanup?.(); coachCleanup = null;
    const focusKey = (root.contains(document.activeElement) ? document.activeElement.dataset?.focusKey : null) || focusToRestore;
    const state = league();
    if (state && !routeAllowed(route, features(), state, record()?.progression)) {
      route = { page: 'home', playerId: null, tab: 'overview' };
      history.replaceState(null, '', '#/home');
    }
    if (route.page === "fixture" && !recording && !state?.fixtures?.next) {
      route = parseManagementRoute("#/facility");
      history.replaceState(null, "", "#/facility");
    }
    if (route.page === "fixture-training" && !recording && !state?.trainingRoom?.next?.game) {
      route = parseManagementRoute("#/training-room");
      history.replaceState(null, "", "#/training-room");
    }
    if (route.page === "fixture-tickets" && !recording && !state?.ticketOffice?.next?.game) {
      route = parseManagementRoute("#/ticket-office");
      history.replaceState(null, "", "#/ticket-office");
    }
    // Show the final recorded sequence before the coaching break. Reopening
    // at that checkpoint goes straight to the assistant with no extra recap.
    if (["game-plan","fixture-plan"].includes(route.page) && !recording) {
      const next = state?.gamePlan?.next;
      const playing = ["call","finish"].includes(next?.stage) ||
        next?.stage === "break" && next.mode === "play" && fixtureView.justSaved;
      const page = playing ? "fixture-plan" : "game-plan";
      if (page !== route.page) {
        route = parseManagementRoute("#/" + page);
        history.replaceState(null, "", "#/" + page);
        if (!playing) gamePlanView.enter = true;
      }
    }
    if (state && !state.season && features().currentSeason && allowed("playing-time") &&
        ["schedule", "results", "opening-five", "season-analysis", "press-row"].includes(route.page)) {
      route = parseManagementRoute("#/playing-time");
      history.replaceState(null, "", "#/playing-time");
    }
    if (!["fixture","fixture-plan","fixture-tickets","fixture-training"].includes(route.page) && (route.page !== "coach" || !["call","finish"].includes(state?.coach?.stage) && coachView.replay == null)) {
      if (document.fullscreenElement === root) void document.exitFullscreen();
      root.classList?.remove("c7-expanded");
    }
    document.body.dataset.screen = "management";
    const completedWeeks = record()?.progression?.completedWeeks;
    const ownedProfile = route.page === "roster" && route.playerId && state;
    let content;
    if (!state) content = '<main class="management-main"><section class="management-panel loading-league"><h2>YOUR TEAM</h2><p role="status">' + (busy ? '<span class="work-spinner" aria-hidden="true"></span>' + esc(message) : "Your league is waiting to be initialized.") + '</p>' + (!busy ? '<button type="button" class="management-primary" data-initialize' + (blocked() ? " disabled" : "") + '>Load league ' + ARROW + '</button>' : "") + '</section></main>';
    else if (route.page === "front-office") content = renderFrontOffice(allowed, state, nextStep(record(), features()).task, typeof session.saveBoardReport === "function");
    else if (route.page === "opening-five") content = renderOpeningFive(state, openingView, {
      completedWeeks, reveal: focusToRestore === "opening-games" && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    });
    else if (route.page === "schedule") content = renderSchedule(latestLeague());
    else if (route.playerId) {
      const source = route.page === "roster" ? state.roster : state.candidates;
      const player = source.find((item) => item.id === route.playerId);
      content = player ? profile(player, route.page === "recruiting") : '<main class="management-main"><section class="management-panel"><h2>PLAYER NO LONGER IN THIS VIEW</h2><p>The saved roster or recruiting board changed.</p><button type="button" class="management-secondary" data-route="' + route.page + '">Back to ' + (route.page === "roster" ? "roster" : "recruiting") + '</button></section></main>';
    } else if (route.page === "season-analysis") content = renderSeasonAnalysis(state, seasonAnalysisView);
    else if (route.page === "playing-time") {
      if (!seasonDraft) seasonDraft = state.season?.decision ? { ...state.season.decision } : {};
      content = renderSeasonAnalysis(state, seasonDraft, {
        completedWeeks, assignment: true, blocked: blocked(), review: simulationReview(state),
        readOnly: state.season ? typeof session.savePlayingTime !== "function" : typeof session.ensureSeason !== "function"
      });
    } else if (route.page === "results") content = renderSeasonResults(latestLeague(), selectedGame, { fromOpening });
    else if (route.page === "press-row") content = renderPressRow(latestLeague(), pressRowView);
    else if (route.page === "facility") content = renderFacility(state,facilityView,{
      completedWeeks,blocked:blocked(),readOnly:typeof session.savePractice !== "function",review:simulationReview(state)
    });
    else if (route.page === "offseason") content = '<main data-offseason></main>';
    else if (route.page === "playoffs") content = '<main data-playoffs></main>';
    else if (route.page === "training-room") content = renderTrainingRoom(state,trainingView,{
      completedWeeks,blocked:blocked(),readOnly:typeof session.saveFixture !== "function",review:simulationReview(state)
    });
    else if (route.page === "ticket-office") content = renderTicketOffice(state,ticketView,{
      completedWeeks,blocked:blocked(),readOnly:typeof session.saveFixture !== "function",review:simulationReview(state)
    });
    else if (route.page === "game-plan") content = renderGamePlan(state,gamePlanView,{
      completedWeeks,blocked:blocked(),readOnly:typeof session.saveFixture !== "function",review:simulationReview(state)
    });
    else if (["fixture","fixture-plan","fixture-tickets","fixture-training"].includes(route.page) && !sync?.loading) {
      const planned = route.page === "fixture-plan";
      const training = route.page === "fixture-training";
      const ticket = route.page === "fixture-tickets";
      const game = recording || (training ? state.trainingRoom : ticket ? state.ticketOffice : planned ? state.gamePlan : state.fixtures).next;
      const back = training ? '<button type="button" class="management-secondary" data-route="training-room">← Training Room</button>' :
        ticket ? '<button type="button" class="management-secondary" data-route="ticket-office">← Ticket Office</button>' :
        planned ? '<button type="button" class="management-secondary" data-route="game-plan">← Game Plan</button>' :
        '<button type="button" class="management-secondary" data-route="facility">← Practice Facility</button>';
      content = (planned && !recording ? "" : '<div class="management-main bm-old bm-film-return">'+back+'</div>') +
        renderCoach(game,fixtureView,{completedWeeks,blocked:coachBlocked(),readOnly:!!recording || typeof session.saveFixture !== "function",
          preview:game.preview,review:simulationReview(state),drills:state.practice?.proposals.map(p=>p.drill)});
    }
    else if (["fixture","fixture-plan","fixture-tickets","fixture-training","coach"].includes(route.page) && sync?.loading) content = workingNotice("Restoring your plays…");
    else if (route.page === "coach") content = renderCoach(state.coach, coachView, {
      completedWeeks, blocked: coachBlocked(), readOnly: typeof session.saveCoach !== "function",
      preview: state.simulation, review: simulationReview(state)
    });
    else if (route.page === "game-day") content = renderGameDay(state, dayView, {
      section: route.section || "work", completedWeeks, coachAvailable: allowed("coach") && !!state.coach, review: simulationReview(state), readOnly: typeof session.saveGameDay !== "function", blocked: blocked(), busy
    });
    else if (route.page === "coaches-poll") content = renderPoll(state, pollView, {
      completedWeeks, review: simulationReview(state), readOnly: typeof session.advancePoll !== "function" || typeof session.saveBallot !== "function",
      blocked: blocked(), busy
    });
    else if (meetingKey()) {
      const current = state.boardReports[meetingKey()], view = meetingView();
      const options = {completedWeeks, blocked:blocked(), readOnly:typeof session.saveBoardReport !== "function",
        coach:features().coach ? state.coach : null,
        canVisit:target => !!meetingDestination(target)};
      if (current.brief && !view.legacy) content = renderMeeting(current,view,options);
      else if (view.legacy) content = '<div class="management-main bm-old"><button type="button" class="management-secondary" data-new-report>← Return to the new report</button></div>' +
        renderBoardReport(current, view.old ||= {}, {...options, readOnly:options.readOnly || !!current.brief?.bank});
      else content = renderBoardReport(current,view,options);
    }
    else content = route.page === "roster" ? roster() : route.page === "recruiting" ? recruiting() : route.page === "team-stats" ? teamStats() : route.page === "recruiting-history" ? recruitingHistory() : route.page === "lineup" ? lineup() : home();
    if (route.page === "coach" && returnFromReplay && features().boardFollowUp)
      content = '<div class="management-main bm-old bm-film-return"><button class="management-secondary" type="button" data-bm-back>← Return to meeting evidence</button></div>' + content;
    disposeStatHelp?.();
    root.innerHTML = '<div class="management-shell">' + renderNavigation(route, allowed, state, busy) + (ownedProfile || route.page === "opening-five" || ["coach","facility","fixture","game-plan","fixture-plan","ticket-office","fixture-tickets","training-room","fixture-training","playoffs","offseason"].includes(route.page) || meetingKey() && state?.boardReports?.[meetingKey()]?.brief ? "" : banner()) + feedback() + returnBar() + content + footer() + '<div id="stat-tooltip" class="stat-tooltip" role="tooltip" hidden></div></div>';
    root.style.setProperty?.("--club-primary", organization().primaryColor);
    root.style.setProperty?.("--club-secondary", organization().secondaryColor);
    bind();
    if (busy && pendingControl) {
      const control = root.querySelector(pendingControl);
      if (control) workingButton(control, ["game-day", "coach", "fixture", "facility","game-plan","fixture-plan","ticket-office","fixture-tickets","training-room","fixture-training"].includes(route.page) || lastIntent?.step === "start" || lastIntent?.step === "prepare" ? message : "Saving…");
    }
    const interview = root.querySelector("#interview-question");
    if (interview) interview.disabled = blocked();
    observer = createPortraitObserver(root, (element) => {
      const player = [...(state?.roster || []), ...(state?.candidates || []), ...(state?.recruitingHistory || []).map(entry => entry.player)].find((item) => item.id === element.dataset.playerId);
      if (!player) return null;
      const team = player.team || organization();
      return { sport: state.sportKey, portraitId: player.portraitId, number: player.number, team: { name: team.nickname || team.name || organization().nickname, primary: team.primaryColor || organization().primaryColor, secondary: team.secondaryColor || organization().secondaryColor }, playerName: player.name };
    });
    for (const target of root.querySelectorAll("[data-team-logo], [data-logo-id]")) {
      const org = organization();
      const palette = target.dataset.logoId ? { primaryColor: target.dataset.logoPrimary, secondaryColor: target.dataset.logoSecondary } : org;
      renderLogo(target.dataset.logoId || org.logoId, palette).then((svg) => {
        if (!disposed && revision === generation && root.contains(target)) target.innerHTML = svg;
      }).catch(() => { if (!disposed && revision === generation) target.textContent = ""; });
    }
    if (meetingKey() && meetingView().sourcesOpen) {
      const directory = root.querySelector(".bm-sources");
      if (directory) directory.open = true;
      delete meetingView().sourcesOpen;
    }
    if (top) window.scrollTo(0, 0);
    if (top && route.page === "game-day" && (route.section === "lineup" || resumeTask?.selector === ".gd-lineup")) {
      const lineup = root.querySelector(".gd-lineup");
      if (lineup) lineup.open = true;
      if (!resumeTask) focusSection(".gd-lineup");
    }
    if (top && route.page === "game-day" && !route.section && resumeTask?.selector !== ".gd-lineup") {
      root.querySelector(".game-day")?.scrollIntoView?.({ block: "start" });
    } else if (top && resumeTask?.page === route.page) {
      if (resumeTask.expand) {
        const section = root.querySelectorAll(resumeTask.expand)[resumeTask.index ?? 0];
        const details = section?.matches("details") ? section : section?.querySelector("details");
        if (details) details.open = true;
      }
      focusSection(resumeTask.selector, resumeTask.index);
    }
    if ((top && !resumeTask || focusToRestore === "coach") && ["coach","fixture","fixture-plan","fixture-tickets","fixture-training"].includes(route.page))
      (root.querySelector(".c7-stage, .c7-film") || root.querySelector(".c7"))?.scrollIntoView?.({ block: "start", behavior: "instant" });
    if (top) resumeTask = null;
    if (route.page === "press-row" && pressRowView.storyId) {
      const story = [...root.querySelectorAll("[data-press-story]")].find(element => element.dataset.pressStory === pressRowView.storyId);
      story?.scrollIntoView?.({ block: "center", behavior: "instant" }); story?.focus({ preventScroll: true });
    }
    if (focusKey) [...root.querySelectorAll("[data-focus-key]")].find((element) => element.dataset.focusKey === focusKey && !element.disabled)?.focus({ preventScroll: true });
    if (!busy && focusToRestore === "save-error") {
      root.querySelector(".management-feedback")?.focus();
      focusToRestore = null;
    } else if (!busy && !session.hasPendingSave) {
      if (focusToRestore === "opening-games" || focusToRestore === "opening-summary") {
        window.scrollTo(0, 0);
        root.querySelector("[data-skip-opening], .opening-title")?.focus({ preventScroll: true });
      }
      if (focusToRestore === "signed-summary") root.querySelector(".signing-result")?.focus({ preventScroll: false });
      if (focusToRestore === "builder") {
        window.scrollTo(0, 0);
        root.querySelector(".bm h2")?.setAttribute("tabindex", "-1");
        root.querySelector(".bm h2")?.focus({ preventScroll: true });
      }
      if (focusToRestore === "poll-results") focusSection(".cp-new-results");
      if (focusToRestore === "game-day") root.querySelector(".game-day")?.scrollIntoView?.({ block: "start" });
      if (focusToRestore === "poll-complete") {
        root.querySelector(".cp-reveal, .cp-night, .cp-official")?.focus();
      }
      if (focusToRestore === "week-status") {
        const status = root.querySelector(".week-status");
        status?.focus({ preventScroll: true });
        status?.scrollIntoView?.({ block: "start" });
      }
      focusToRestore = null;
    }
  }

  function focusSection(selector, index) {
    if (!selector) return;
    const target = index == null ? root.querySelector(selector) : root.querySelectorAll(selector)[index];
    if (!target) return;
    if (target.tabIndex < 0) target.tabIndex = -1;
    target.focus({ preventScroll: true });
    // A film review can be taller than the viewport. Keep the week status
    // and final score visible when returning from Continue Week 7.
    // Long source tables should open at their headings, below Return to report.
    if (sourceReport) target.style.scrollMarginTop = "6em";
    target.scrollIntoView?.({ block: sourceReport || target.dataset?.filmRoom !== undefined || selector === ".bm-prep" ? "start" : "center" });
  }

  function startReport(page) {
    const id = page === "board-meeting-2" ? "meeting2" : page === "board-report" ? "meeting1" : null;
    const brief = league()?.boardReports?.[id]?.brief;
    if (!id || !allowed(page) || !brief || brief.bank || typeof session.saveBoardReport !== "function") return;
    void mutate(() => session.saveBoardReport(id, { version: 2, start: true }, false),
      { type: "boardReport", id, confirmed: false, step: "start" });
  }

  function openReport(page) {
    const id = meetingKey(page);
    const report = league().boardReports?.[id];
    const view = meetingView(id);
    if (!report?.brief) return;
    view.legacy = !report.brief.bank && !!(report.confirmed || report.draft);
    if (report.brief.confirmed) { view.archive = true; view.cue = null; }
  }

  // A frozen report can outlive access to its original screens. Keep the
  // report extracts, but link only to currently available source data.
  function meetingDestination(target) {
    const {league: state, features: flags, progression} = record();
    const access = featuresForProgress(state, flags, progression);
    if (!(meetingKey()==="meeting4" ? access.boardFinal : access.boardThird) || typeof target !== "string") return null;
    const [source,arg] = target.split("/");
    const index = arg == null ? undefined : Number(arg);
    const show = (page, options = {}) => routeAllowed({page, ...options}, access, state, progression)
      ? {page, ...options} : null;
    // Week 11 ends at round 20. Relocks can trim the live poll to an
    // earlier checkpoint even though the report retains its saved figures.
    const currentPoll = state.poll?.throughRound >= 20;
    const fullSeason = currentPoll && state.season && state.poll.games;
    switch (source) {
      case "board-report": case "board-meeting-2": case "board-meeting-3":
      case "coach": case "training-room": case "lineup": case "playing-time":
      case "offseason": case "playoffs": return show(source);
      case "results": return fullSeason && show("results");
      case "standings": return fullSeason && show("home", {selector:".season-standings"});
      case "player-totals": return fullSeason && show("home", {selector:".season-history",expand:".season-history"});
      case "rankings": return currentPoll && show("game-day", {section:"elo"});
      case "coaches-poll": return currentPoll && show("coaches-poll");
      case "roster": return show("roster");
      case "player": return state.roster.some(player => player.id === arg) &&
        show("roster", {playerId:arg,tab:access.gameLog ? "game-log" : "statistics"});
      case "season-analysis": return state.season && show("season-analysis");
      case "facility": return state.fixtures?.summary && show("facility", {selector:".pf-quote"});
      case "practice-proposal": {
        const proposal = state.practice?.proposals[index];
        return proposal && show("facility", {proposalId:proposal.id,selector:".pf-body"});
      }
      case "practice-report": {
        const metrics = state.fixtures?.summary?.metrics;
        return metrics && (arg == null || metrics[index]) &&
          show("facility", {selector:".pf-report",metric:index ?? 0,expand:".pf-panel"});
      }
      case "game-plan": return state.gamePlan?.summary && show("game-plan", {selector:".gp-results"});
      case "scouting": return state.gamePlan?.results[index] &&
        show("game-plan", {selector:".gp-review",expand:".gp-review",index});
      case "ticket-office": return show("ticket-office");
      case "ticket-history": return show("ticket-office", {selector:".to-history",expand:".to-history"});
      case "ticket": return state.ticketOffice?.results[index] &&
        show("ticket-office", {selector:".to-receipt",receipt:index});
      case "ticket-comparison": return state.ticketOffice?.summary && show("ticket-office", {selector:".to-report"});
      default: return null;
    }
  }
  function visitEvidence(target) {
    if (!["meeting3","meeting4"].includes(meetingKey()) || blocked()) return;
    const destination = meetingDestination(target);
    if (!destination) return;
    const {page, proposalId, metric, receipt, playerId, tab, section} = destination;
    if (page === "results") selectedGame = null;
    if (page === "coaches-poll") pollView = {tab:"official"};
    if (page === "facility") Object.assign(facilityView, proposalId ?
      {page:"evidence",back:"summary",proposalId,filter:{}} : {page:"summary",metric:metric ?? 0});
    if (page === "ticket-office") Object.assign(ticketView, {prepare:false,result:receipt,
      revealed:league().ticketOffice.results[receipt ?? 1].gameId});
    meetingView().sourcesOpen = !!root.querySelector(".bm-sources")?.open;
    sourceReport = route.page;
    if (meetingKey(page)) openReport(page);
    resumeTask = destination;
    navigate(page, playerId, tab, section);
  }

  // Only explicitly labelled Start/Simulate controls can write from Team Home. Re-evaluate the
  // current record on click, without discarding existing in-session edits.
  function resume() {
    const saved = record();
    const access = featuresForProgress(saved.league, saved.features, saved.progression);
    const { task } = nextStep(saved, access);
    if (!task || !routeAllowed(task, access, saved.league, saved.progression)) return render();
    const { page, focus } = task;
    if (focus === "original-draft") openReport(page);
    if (page === "board-meeting-3") {
      delete thirdView.cue;
      delete thirdView.step;
      delete thirdView.page;
    }
    // Continue returns to the current decision even after visiting evidence.
    // Keep any minutes edited in this tab.
    if (page === "facility") facilityView.page = saved.league.practice.plan ? "games" : "plan";
    if (page === "ticket-office") ticketView.prepare = true;
    const targets = {
      offers: ".os", bracket: ".po", training: ".training-room", tickets: ".ticket-office",
      "brief-start":"[data-bm-start]", "brief-edit":"[data-bm-editor]", coach: ".c7", "confirm-lineup": ".lineup-actions", compare: ".season-comparison-controls",
      "confirm-playing-time": ".season-coaching", "confirm-report": ".br-actions",
      "open-season": "[data-simulation]", "open-poll": "[data-simulation]", rank: ".cp-workspace", evidence: ".cp-select-proof",
      "review-ballot": "[data-poll-review]", prepare: ".gd-bye", matchup: ".gd-away, .gd-intro",
      lineup: ".gd-lineup", lab: ".gd-results, .gd-lab", lock: ".gd-lab", results: ".gd-results"
    };
    let selector = targets[focus];
    if (focus?.startsWith("decision-")) selector = '[data-decision-index="' + focus.slice(-1) + '"]';
    if (focus?.startsWith("report-")) {
      reportView.section = Number(focus.slice(-1));
      reportView.page = null; // The shared report layout resolves its page.
      selector = '[data-report-section="' + reportView.section + '"]';
    }
    if (page === "coaches-poll" && focus !== "open-poll") {
      Object.assign(pollView, { tab: "ballot", review: false, edition: null });
    }
    resumeTask = { page, selector };
    navigate(page);
  }

  function navigate(page, playerId = null, tab = null, section = null) {
    if (disposed) return;
    focusToRestore = null;
    const next = "#/" + page + (playerId ? "/player/" + encodeURIComponent(playerId) : "") +
      (tab ? "?tab=" + tab : section ? "?section=" + encodeURIComponent(section) : "");
    if (location.hash === next) { route = parseManagementRoute(next); render({ top: true }); }
    else location.hash = next;
  }

  // The two draft screens are mutually exclusive. Finish any in-flight
  // write before navigating, opening a profile or signing out.
  let pickQueue = null, revealPlayoffs = false;
  async function confirmRoster(picks) {
    if (busy || disposed) return;
    const intent = {type:"offseason",step:"confirm"};
    busy=true;
    lastIntent=intent;
    try {
      await pickQueue.finalize(picks);
      if (!disposed) saved(intent);
    } catch (failure) {
      if (!disposed) failed(failure);
      throw failure;
    } finally {
      busy=false;
      closePicks();
      if (!disposed) render({top:true});
    }
  }
  function closePicks() {
    pickQueue?.dispose();
    pickQueue = null;
  }
  function draftError(failure) {
    if (disposed) return;
    closePicks();
    lastIntent = {type:route.page,step:"save"};
    failed(failure);
    if (!busy) render();
  }
  async function postPlayoffs(step,picks) {
    if (busy || disposed) return;
    const intent = {type:"playoffs",step};
    busy=true;
    lastIntent=intent;
    message=step==="finish" ? "Finishing the regular season…" : "Simulating the round…";
    try {
      if (step==="finish") await session.savePlayoffs({stage:-1,step});
      else await pickQueue.simulate(picks);
      if (!disposed) saved(intent);
    } catch (failure) {
      if (!disposed) failed(failure);
      throw failure;
    } finally {
      busy=false;
      closePicks();
      if (!disposed) render();
    }
  }
  async function leavePicks(control,leave) {
    if (busy) return;
    if (!pickQueue?.pending) { closePicks(); return leave(); }
    const restore=workingButton(control,route.page==="offseason" ? "Saving offers…" : "Saving picks…");
    busy=true;
    try {
      await pickQueue.flush();
      closePicks();
      busy=false;
      if (!disposed) leave();
    } catch { busy=false; if (!disposed) render(); }
    finally { restore(); }
  }

  function bind() {
    if (route.page==="offseason" && features().offseason) {
      const display=record(), market=display.league.offseason;
      const readOnly=typeof session.saveOffseason!=="function";
      const disabled=busy || conflict || (session.hasPendingSave && !pickQueue);
      if (!readOnly && !disabled && !market.confirmed) {
        pickQueue ||= createOffseasonQueue(session,display,draftError);
        market.picks=pickQueue.picks;
      }
      coachCleanup=renderOffseason(root.querySelector("[data-offseason]"),display,{
        readOnly,blocked:disabled,restoring:pickQueue?.pending ? pickQueue.flush() : null,
        save:picks=>pickQueue.save(picks),confirm:confirmRoster,
        openProfile:id=>leavePicks(root.querySelector("[data-logout]"),()=>navigate("roster",id,features().gameLog?"game-log":"statistics")),
        openBoard:()=>{ if (allowed("board-final") && !blocked()) navigate("board-final"); }
      });
    }
    if (route.page==="playoffs" && features().playoffs) {
      const display=record(), p=display.league.playoffs;
      const readOnly=typeof session.savePlayoffs!=="function";
      const disabled=busy || conflict || (session.hasPendingSave && !pickQueue);
      if (!readOnly && !disabled && p.stage>=0 && p.stage<4) {
        pickQueue ||= createPlayoffQueue(session,display,draftError);
        p.picks=pickQueue.picks;
      }
      coachCleanup=renderPlayoffs(root.querySelector("[data-playoffs]"),display,{
        readOnly,blocked:disabled,review:{...simulationReview(display.league),practiceFacility:allowed("facility")},
        restoring:pickQueue?.pending ? pickQueue.flush() : null, reveal:revealPlayoffs,
        save:picks=>pickQueue.save(picks),
        simulate:picks=>postPlayoffs("simulate",picks), finish:()=>postPlayoffs("finish")
      });
      revealPlayoffs=false;
    }
    if (meetingKey()) {
      const id = meetingKey(), current = league().boardReports[id], view = meetingView();
      const repaint = () => {
        if (!busy && !error && !session.hasPendingSave) message = "";
        render();
      };
      const save = (selection, confirmed) => void mutate(() => session.saveBoardReport(id, selection, confirmed),
        { type:"boardReport", id, confirmed, step:selection.start ? "start" : "save" });
      if (current.brief && !view.legacy) bindMeeting(root,current,view,{
        render:repaint, save, visit:visitEvidence, readOnly:typeof session.saveBoardReport !== "function",
        replay: source => {
          if (!features().coach || league().coach?.gameId !== source.gameId || !league().coach.review) return;
          const {review, game} = league().coach;
          if (review.version === "film-v1") {
            const clip = review.clips.find(c => c.id === source.clipId && c.anchor !== null &&
              c.anchor === source.eventIndex && c.start === source.start && c.end === source.end);
            if (!clip) return;
            coachView = { filmOpen:clip.id, filmAutoplay:"full" };
          } else {
            const selectedCall = game.calls.findIndex(call => call.eventIndex === source.eventIndex);
            if (selectedCall < 0) return;
            coachView = { replay:source.eventIndex, replaySingle:true, selectedCall };
          }
          returnFromReplay = true;
          navigate("coach");
        }
      });
      else {
        root.querySelector("[data-new-report]")?.addEventListener("click", () => { view.legacy = false; repaint(); });
        bindBoardReport(root,current,view.legacy ? view.old : view,repaint,view.legacy && current.brief?.bank ? () => {} : save,league().roster);
      }
    }
    root.querySelector("[data-return-third]")?.addEventListener("click", () => {
      if (!sourceReport || !allowed(sourceReport)) return;
      resumeTask = {page:sourceReport, selector:meetingView(meetingKey(sourceReport)).cue == null ? ".bm-prep" : ".bm-evidence"};
      navigate(sourceReport);
    });
    root.querySelector("[data-bm-back]")?.addEventListener("click", () => {
      returnFromReplay = false;
      coachView = {};
      navigate("board-meeting-2");
    });
    if (route.page === "facility" && features().practiceFacility) {
      coachCleanup = bindFacility(root,league(),facilityView,{redraw:()=>render(),save:saveFacility,
        play:()=>{ recording=null; navigate("fixture"); },replay:replayFixture,
        readOnly:typeof session.savePractice !== "function",blocked:blocked()});
    }
    if (route.page === "training-room" && features().trainingRoom) {
      coachCleanup = bindTrainingRoom(root,league(),trainingView,{
        redraw:()=>render(), save:(change,control)=>saveCoach(change,true,control),
        play:()=>{ recording=null; navigate("fixture-training"); }, replay:replayFixture,
        readOnly:typeof session.saveFixture !== "function", blocked:blocked()
      });
    }
    if (route.page === "ticket-office" && features().ticketOffice) {
      coachCleanup = bindTicketOffice(root,league(),ticketView,{
        redraw:()=>render(), save:(change,control)=>saveCoach(change,true,control),
        play:()=>{ recording=null; navigate("fixture-tickets"); }, replay:replayFixture,
        readOnly:typeof session.saveFixture !== "function", blocked:blocked()
      });
    }
    if (route.page === "game-plan" && features().gamePlan) {
      const disposePlan = bindGamePlan(root,league(),gamePlanView,{
        redraw:()=>render(),save:(change,control)=>saveCoach(change,true,control),
        replay:typeof session.replayFixture === "function" ? replayFixture : null,
        readOnly:typeof session.saveFixture !== "function",blocked:blocked()
      });
      const notice = root.querySelector("[data-break-sync]");
      const unsubscribe = notice && sync?.subscribe(info=>{
        notice.innerHTML = info.state === "pending" ? workingNotice("Saving plays before the break…") :
          '<span>'+esc(info.message)+'</span>' + (info.canRetry ? '<button type="button" data-play-retry>Retry save</button>' :
            sync?.blocked ? '<button type="button" data-play-reload>Reload saved game</button>' : "");
        notice.querySelector("[data-play-retry]")?.addEventListener("click",()=>sync.retry());
        notice.querySelector("[data-play-reload]")?.addEventListener("click",()=>sync.reload());
      });
      coachCleanup = ()=>{disposePlan?.();unsubscribe?.();};
    }
    if (["fixture","fixture-plan","fixture-tickets","fixture-training"].includes(route.page) && allowed(route.page) && !sync?.loading) {
      const fixtures = route.page === "fixture-training" ? league().trainingRoom : route.page === "fixture-tickets" ? league().ticketOffice : route.page === "fixture-plan" ? league().gamePlan : league().fixtures;
      coachCleanup = bindCoach(root,recording || fixtures.next,fixtureView,()=>render(),{
        blocked:coachBlocked(),readOnly:!!recording || typeof session.saveFixture !== "function",sync:recording ? null : sync,save:change=>saveCoach(change,true)
      });
    }
    if (route.page === "coach" && features().coach && !sync?.loading) {
      coachCleanup = bindCoach(root, league().coach, coachView, () => render(), {
        blocked: coachBlocked(), readOnly: typeof session.saveCoach !== "function",
        sync:sync?.fixture ? null : sync, save: saveCoach
      });
    }
    if (route.page === "home" && features().gameDay && league()?.gameDay?.stage === "prepare") {
      root.querySelector('[data-day-save="prepare"]')?.addEventListener("click", () => {
        if (allowed("game-day") && league().gameDay?.stage === "prepare" && typeof session.saveGameDay === "function")
          void mutate(() => session.saveGameDay({ stage: "prepare", step: "prepare" }), { type: "gameDay", step: "prepare" });
      });
    }
    if (route.page === "game-day" && features().gameDay) {
      bindGameDay(root, dayView, () => {
        if (!busy && !error && !session.hasPendingSave) message = "";
        render();
      }, {
        selectTab: tab => navigate("game-day", null, null, tab === "history" ? (league().gameDay.history.length ? "comparison" : "elo") : null),
        save: change => void mutate(() => session.saveGameDay(change), { type: "gameDay", step: change.step }),
        openPoll: () => {
          pollView = { tab: "official" };
          navigate("coaches-poll");
        }
      });
    }
    if (route.page === "coaches-poll" && (features().coachesPoll || features().gameDay)) {
      pollCleanup = bindPoll(root, pollView, () => {
        if (!busy && !error && !session.hasPendingSave) message = "";
        render();
      }, {
        advance: checkpoint => features().gameDay && !features().coachesPoll
          ? void mutate(() => session.saveGameDay({ stage: "prepare", step: "prepare" }), { type: "nightOff" })
          : void mutate(() => session.advancePoll(checkpoint), { type: checkpoint }),
        save: (order, evidenceId, confirmed) => void mutate(() => session.saveBallot(order, evidenceId, confirmed), { type: "ballot", confirmed })
      });
    }
    root.querySelector("[data-season-start]")?.addEventListener("click", () => {
      if (features().currentSeason && !league()?.season && typeof session.ensureSeason === "function") {
        void mutate(() => session.ensureSeason(), { type: "season" });
      }
    });
    root.querySelector("[data-return-before-sim]")?.addEventListener("click", () => {
      if (busy || !simulationReturn || !allowed(simulationReturn.page)) return;
      const { page } = simulationReturn;
      resumeTask = { page, selector: "[data-simulation]" };
      simulationReturn = null;
      navigate(page);
    });
    if (features().currentSeason && league()?.season) {
      const broadcastCleanup = bindSportsCentral(root, {
        onStory: id => { pressRowView.filter = 'for-you'; pressRowView.storyId = id; navigate('press-row'); },
        onGame: id => { if (latestLeague().season.games.some(game => game.id === id)) { selectedGame = id; navigate('results'); } }
      });
      const feedCleanup = bindPressRow(root, pressRowView, () => render());
      const revealCleanup = route.page === "opening-five" && bindOpeningReveal(root, () => {
        focusToRestore = "opening-summary";
        render();
      });
      mediaCleanup = () => { broadcastCleanup?.(); feedCleanup?.(); if (revealCleanup) revealCleanup(); };

      const view = route.page === "opening-five" ? openingView : route.page === 'playing-time' ? seasonDraft : seasonAnalysisView;
      bindSeasonEvents(root, view || {}, () => render(), (decision, confirmed) => void mutate(() => session.savePlayingTime(decision, confirmed), { type: 'playingTime', confirmed }), league().season, route.page === 'playing-time', league().sportKey);
      root.querySelectorAll('[data-season-game]').forEach(button => button.addEventListener('click', () => { selectedGame = button.dataset.seasonGame; navigate('results'); }));
      root.querySelectorAll('[data-season-player]').forEach(button => button.addEventListener('click', () => navigate('roster', button.dataset.seasonPlayer, button.dataset.playerTab || 'game-log')));
    }
    disposeStatHelp = bindStatHelp(root, window);
    root.querySelectorAll("[data-route]").forEach(button => button.addEventListener("click", () => {
      if (pickQueue) {
        return void leavePicks(button,()=>navigate(button.dataset.route,null,null,button.dataset.section));
      }
      if (button.dataset.bmStart !== undefined) return startReport(button.dataset.route);
      if (button.dataset.continue !== undefined) return resume();
      if (meetingKey(button.dataset.route)) openReport(button.dataset.route);
      if (button.dataset.byePoll !== undefined) Object.assign(pollView, { tab: "official", edition: Number(button.dataset.byePoll) });
      if (button.dataset.reviewBeforeSim !== undefined) {
        if (busy || !allowed(button.dataset.route)) return;
        simulationReturn = { page: route.page, review: button.dataset.route };
      }
      navigate(button.dataset.route, null, null, button.dataset.section);
    }));
    root.querySelectorAll("[data-logout]").forEach((button) => button.addEventListener("click", () => {
      if (pickQueue) return void leavePicks(button,()=>{ dispose(); onLogout(); });
      if (unsavedReports() && !window.confirm("Log out and discard your unsaved Board Report edits?")) return;
      if (dayView.dirty && !window.confirm("Log out and discard your unsaved Game Day edits?")) return;
      if (pollView.dirty && !window.confirm("Log out and discard your unsaved ballot?")) return;
      if (sync?.pending || sync?.writing) {
        if (sync.writing) {
          const done = workingButton(button,"Saving plays…");
          const unsubscribe = sync.subscribe(() => {
            if (sync.writing) return;
            unsubscribe();
            done();
          });
          return;
        }
        if (!window.confirm("Some plays are still on this device. Log back in here to finish saving them. Log out now?")) return;
      }
      if (!busy) { dispose(); onLogout(); }
    }));
    root.querySelectorAll("[data-lock]").forEach((button) => button.addEventListener("click", () => button.parentElement.classList.toggle("is-open")));
    root.querySelectorAll("[data-select-player]").forEach((row) => row.addEventListener("click", (event) => {
      if (event.target.closest("[data-shortlist]")) return;
      if (route.page === "roster") selectedRoster = row.dataset.selectPlayer;
      else selectedRecruit = row.dataset.selectPlayer;
      render();
      // The sidebar follows the whole table on phones. Bring the selected
      // recruit into view and provide a route back to the same row.
      if (route.page === "recruiting" && window.innerWidth <= 760) focusSection(".roster-sidebar");
    }));
    root.querySelector("[data-back-to-recruits]")?.addEventListener("click", () => {
      focusSection('[data-select="' + selectedRecruit + '"]');
    });
    root.querySelectorAll("[data-profile]").forEach((button) => button.addEventListener("click", () => navigate(route.page, button.dataset.profile, route.page === "recruiting" ? "scouting" : "overview")));
    root.querySelectorAll("[data-shortlist]").forEach((button) => button.addEventListener("click", (event) => {
      event.stopPropagation();
      const id = button.dataset.shortlist;
      void mutate(() => session.shortlist(id, !league().shortlistIds.includes(id)), { type: "shortlist", playerId: id });
    }));
    root.querySelectorAll("[data-sign]").forEach((button) => button.addEventListener("click", () => openSigning(button.dataset.sign)));
    root.querySelectorAll("[data-tab]").forEach((button) => button.addEventListener("click", () => navigate(route.page, route.playerId, button.dataset.tab)));
    const profileTabs = root.querySelector(".profile-tabs");
    profileTabs?.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      const buttons = [...profileTabs.querySelectorAll("button")];
      const current = buttons.indexOf(document.activeElement);
      if (current < 0) return;
      event.preventDefault();
      const next = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : (current + (event.key === "ArrowRight" ? 1 : -1) + buttons.length) % buttons.length;
      buttons[next].focus();
    });
    root.querySelector("[data-back-list]")?.addEventListener("click", () => navigate(route.page));
    root.querySelectorAll("[data-recruit-need]").forEach(button => button.addEventListener("click", () => {
      const key = button.dataset.recruitNeed;
      shortlistOnly = false;
      boardState.recruiting.position = key === boardState.recruiting.position ? "" : key;
      render();
    }));
    root.querySelectorAll("[data-position-board]").forEach((select) => select.addEventListener("change", (event) => {
      boardState[select.dataset.positionBoard].position = event.target.value;
      render();
    }));
    root.querySelectorAll("[data-sort-key]").forEach((button) => button.addEventListener("click", () => {
      const current = boardState[button.dataset.sortBoard];
      current.direction = current.sortKey === button.dataset.sortKey && current.direction === "asc" ? "desc" : "asc";
      current.sortKey = button.dataset.sortKey;
      render();
    }));
    root.querySelectorAll("[data-sort-select]").forEach((select) => select.addEventListener("change", (event) => {
      const current = boardState[select.dataset.sortSelect];
      current.sortKey = event.target.value || null;
      current.direction = "asc";
      render();
    }));
    root.querySelectorAll("[data-sort-direction]").forEach((button) => button.addEventListener("click", () => {
      const current = boardState[button.dataset.sortDirection];
      if (!current.sortKey) return;
      current.direction = current.direction === "asc" ? "desc" : "asc";
      render();
    }));
    root.querySelectorAll("[data-rate-statistic], [data-rate-denominator]").forEach(select => select.addEventListener("change", () => {
      const board = select.dataset.rateStatistic || select.dataset.rateDenominator;
      const current = rateState[board];
      const field = select.dataset.rateStatistic ? "statistic" : "rateId";
      current[field] = select.value;
      if (boardState[board].sortKey?.startsWith("rate:") || boardState[board].sortKey?.startsWith("total:")) boardState[board].sortKey = null;
      render();
    }));
    root.querySelectorAll("[data-compare-context]").forEach(select => select.addEventListener("change", () => {
      comparisons[select.dataset.compareContext][Number(select.dataset.compareIndex)] = select.value;
      render();
    }));
    root.querySelector("[data-history-status]")?.addEventListener("change", event => { historyStatus = event.target.value; render(); });
    root.querySelectorAll("[data-more-rates]").forEach(button => button.addEventListener("click", () => {
      const index = Number(button.dataset.moreRates);
      if (expandedRates.has(index)) expandedRates.delete(index);
      else expandedRates.add(index);
      focusToRestore = "decision-" + index + "-rateId";
      render();
    }));
    root.querySelectorAll("[data-decision-field]").forEach(select => select.addEventListener("change", () => {
      const decision = draftDecisions()[Number(select.dataset.decisionIndex)], field = select.dataset.decisionField;
      if (field !== "rateId") expandedRates.delete(Number(select.dataset.decisionIndex));
      decision[field] = select.value;
      if (field === "slotId") Object.assign(decision, { starterId: "", alternativeId: "", rateId: "" });
      if (field === "starterId") { if (decision.starterId === decision.alternativeId) decision.alternativeId = ""; decision.rateId = ""; }
      if (field === "alternativeId") decision.rateId = "";
      render();
    }));
    root.querySelectorAll("[data-save-lineup]").forEach(button => button.addEventListener("click", () => {
      const decisions = completeDecisions().map(({ slotId, starterId, alternativeId, rateId }) => ({ slotId, starterId, alternativeId, rateId }));
      const confirmed = button.dataset.saveLineup === "confirm";
      void mutate(() => session.saveLineup(decisions, confirmed), { type: "lineup", confirmed });
    }));
    root.querySelector("#shortlist-filter")?.addEventListener("click", () => { shortlistOnly = !shortlistOnly; render(); });
    root.querySelector("#interview-question")?.addEventListener("change", (event) => { const playerId = event.target.dataset.player, questionId = event.target.value;
      interviews.set(playerId, questionId);
      if (session.recordInterview) void mutate(() => session.recordInterview(playerId, questionId), { type: "interview", playerId });
      else render(); });
    root.querySelector("[data-retry]")?.addEventListener("click", () => void retry());
    root.querySelector("[data-reload]")?.addEventListener("click", () => void reload());
    root.querySelector("[data-initialize]")?.addEventListener("click", () => void initialize());
  }

  async function mutate(operation, intent) {
    if (disposed || blocked()) return;
    if (reportView.dirty && !reportView.ids && intent.type === "lineup" &&
        !window.confirm("Saving this decision will discard unsaved Board Report edits. Continue?")) return;
    focusToRestore = document.activeElement?.dataset?.focusKey || (intent.type === "sign" ? "sign-" + intent.playerId : null);
    lastIntent = intent;
    // Keep the tactical preview moving on the mounted canvas while the
    // original request waits. The viewer already owns the working notice.
    if (["coach","fixture"].includes(intent.type) && ["choose","delegate"].includes(intent.step) && (intent.type==="fixture" || league()?.coach?.game?.version===3)) {
      busy=true;error=false;message=saveProgress(intent)[0];
    } else beginWork(...saveProgress(intent));
    try {
      await operation();
      if (disposed) return;
      saved(intent);
    } catch (failure) {
      if (!disposed) failed(failure);
    } finally {
      busy = false;
      if (!disposed) { if (dialog.open) dialog.close(); render(); }
    }
  }

  function saved(intent) {
    conflict = false;
    error = false;
    message = "Progress saved";
    if (intent?.type==="offseason") {
      closePicks();
      message="";
      if (league()?.offseason?.confirmed && allowed("board-final")) {
        route=parseManagementRoute("#/board-final");
        history.replaceState(null,"","#/board-final");
        focusToRestore="week-status";
      }
    }
    if (intent?.type==="playoffs") {
      closePicks();
      revealPlayoffs=route.page==="playoffs" && intent.step!=="save";
      message="";
    }
    if (intent?.type === "lineup" || intent?.type === "playingTime") {
      const lineup = intent.type === "lineup";
      if (lineup) lineupDraft = null;
      else seasonDraft = null;
      // Board Meeting 1 cites the original Week 3 decision.
      if (lineup && !reportView.ids) reportView = {};
      if (route.page === (lineup ? "lineup" : "playing-time")) {
        message = "";
        focusToRestore = "week-status";
      }
    }
    if (intent?.type === "season" || intent?.type === "opening" || intent?.step === "simulate" || intent?.step === "start") {
      simulationReturn = null;
    }
    if (intent?.type === "season") {
      message = "Your opening five games are final.";
      if (route.page === "playing-time" && league()?.season && allowed("opening-five")) {
        message = "";
        route = parseManagementRoute("#/opening-five");
        history.replaceState(null, "", "#/opening-five");
        focusToRestore = "opening-games";
      }
    }
    if (intent?.type === "fixture" && intent.trainingRoom) {
      message = "";
      const here = ["training-room","fixture-training"].includes(route.page);
      if (["simulate","finish","plan"].includes(intent.step)) {
        const posted = intent.step !== "plan";
        trainingView = {enter:true,result:posted ? league()?.trainingRoom?.results.length : null};
        fixtureView = {}; pollView = {}; dayView = {}; recording = null;
        if (here && record().progression.completedWeeks.week13) focusToRestore = "week-status";
      } else {
        const opening = intent.step === "start" && here;
        fixtureView = {speed:fixtureView.speed, opening, justSaved:!opening && route.page === "fixture-training",
          group:intent.step==="delegate" ? fixtureView.group : null};
        if (opening) {
          route = parseManagementRoute("#/fixture-training");
          history.replaceState(null,"","#/fixture-training");
        }
        if (here) focusToRestore = "coach";
      }
    } else if (intent?.type === "fixture" && intent.ticketOffice) {
      message = "";
      const final = ["simulate","finish"].includes(intent.step);
      const inOffice = ["ticket-office","fixture-tickets"].includes(route.page);
      if (final) {
        ticketView = {enter:true};
        fixtureView = {}; pollView = {}; dayView = {}; recording = null;
        if (inOffice && record().progression.completedWeeks.week11) focusToRestore = "week-status";
      } else {
        const opening = intent.step === "start" && inOffice;
        fixtureView = {speed:fixtureView.speed, opening, justSaved:!opening && route.page === "fixture-tickets",
          group:intent.step==="delegate" ? fixtureView.group : null};
        if (opening) {
          route = parseManagementRoute("#/fixture-tickets");
          history.replaceState(null,"","#/fixture-tickets");
        }
        if (inOffice) focusToRestore = "coach";
      }
    } else if (intent?.type === "fixture" && intent.gamePlan) {
      message = "";
      const next = league()?.gamePlan?.next;
      const live = ["choose","delegate"].includes(intent.step) && route.page === "fixture-plan";
      fixtureView = {speed:fixtureView.speed,opening:intent.step==="start" && route.page==="game-plan",
        justSaved:live,group:live && intent.step==="delegate" ? fixtureView.group : null};
      if (!live) gamePlanView = {enter:true};
      if (next?.stage === "pregame" || !next) {
        pollView = {}; dayView = {}; recording = null;
        if (record().progression.completedWeeks.week10 && ["game-plan","fixture-plan"].includes(route.page))
          focusToRestore = "week-status";
      } else if (next.stage === "call") focusToRestore = "coach";
    } else if (intent?.type === "practice" || intent?.type === "fixture") {
      message = "";
      const final = ["simulate","finish"].includes(intent.step);
      if (final || intent.type === "practice") {
        if (league()?.practice) facilitySaved(league(),facilityView,intent.change);
        if (final) {
          pollView = {}; dayView = {}; fixtureView = {}; recording = null;
          if (route.page === "fixture") {
            route = parseManagementRoute("#/facility");
            history.replaceState(null,"","#/facility");
          }
          if (record().progression.completedWeeks.week9 && route.page === "facility") focusToRestore = "week-status";
        }
      } else {
        fixtureView = {speed:fixtureView.speed,opening:intent.step==="start" && route.page==="fixture",
          justSaved:["choose","delegate"].includes(intent.step) && route.page==="fixture",
          group:intent.step==="delegate"?fixtureView.group:null};
        if (intent.step==="draft") message="Starting lineup saved.";
        if (route.page === "fixture") focusToRestore = "coach";
      }
    }
    if (intent?.type === "coach") {
      // Only the newly acknowledged call gets automatic playback. Opening a
      // saved game always goes straight to the actual unresolved situation.
      coachView = { speed: coachView.speed, justCalled: intent.step === "choose" && route.page === "coach",
        opening:intent.step==="start"&&route.page==="coach",
        justSaved:["choose","delegate"].includes(intent.step)&&route.page==="coach",
        group:intent.step==="delegate"?coachView.group:null };
      pollView = {};
      dayView = {};
      message = intent.step === "draft" ? "Starting lineup saved." : "";
      if (route.page === "coach") focusToRestore = intent.step === "review" ? "week-status" : "coach";
    }
    if (intent?.type === "gameDay") {
      dayView = {};
      pollView = {};
      message = { draft: "Game Day draft saved.", prepare: "The night off is final.", lock: "Formula and predictions locked.",
        simulate: "" }[intent.step];
      if (intent.step === "prepare" && league()?.gameDay?.stage === "first" && allowed("game-day")) {
        route = parseManagementRoute("#/game-day");
        history.replaceState(null, "", "#/game-day");
        message = "";
      }
      if (route.page === "game-day" && intent.step !== "draft") {
        if (route.section) {
          route = parseManagementRoute("#/game-day");
          history.replaceState(null, "", "#/game-day");
        }
        focusToRestore = league()?.gameDay?.stage === "complete" ? "week-status" : "game-day";
      }
    }
    if (intent?.type === "opening") {
      pollView = { tab: "standings" };
      message = "";
      if (route.page === "coaches-poll") focusToRestore = "poll-results";
    }
    if (intent?.type === "ballot" || intent?.type === "nightOff") {
      const published = intent.confirmed || intent.type === "nightOff";
      pollView = { tab: published ? "official" : "ballot", reveal: intent.confirmed && route.page === "coaches-poll" };
      if (published && route.page === "coaches-poll") focusToRestore = intent.confirmed ? "week-status" : "poll-complete";
      message = intent.type === "nightOff" ? "Night off complete. The new Coaches Poll is in." :
        intent.confirmed ? "" : "Ballot draft saved.";
    }
    if (intent?.type === "boardReport") {
      const old = meetingView(intent.id);
      const next = intent.confirmed ? {} : { section:old.section, page:old.page, step:old.step };
      if (old.legacy && intent.step !== "start" && !league()?.boardReports?.[intent.id]?.brief?.bank) {
        next.legacy = true;
        if (!intent.confirmed) next.old = { section:old.old?.section, page:old.old?.page };
      }
      if (intent.id === "meeting4") finalView = next;
      else if (intent.id === "meeting3") thirdView = next;
      else if (intent.id === "meeting2") secondView = next;
      else reportView = next;
      if (intent.confirmed && meetingKey() === intent.id) focusToRestore = "week-status";
      message = intent.confirmed || intent.step === "start" ? "" : "Board Report draft saved.";
      if (intent.step === "start" && league()?.boardReports?.[intent.id]?.brief?.bank) {
        const page = intent.id === "meeting2" ? "board-meeting-2" : "board-report";
        if (allowed(page)) {
          route = parseManagementRoute("#/" + page);
          history.replaceState(null, "", "#/" + page);
          focusToRestore = "builder";
        }
      }
    }
    if (intent?.type === "sign") {
      const signed = league().roster.find((player) => player.id === intent.playerId);
      signingSummary = { name: signed?.name || "The player" };
      focusToRestore = league().complete ? "week-status" : "signed-summary";
      message = "";
      selectedRoster = intent.playerId;
      selectedRecruit = null;
      boardState.recruiting.position = "";
      shortlistOnly = false;
      route = { page: "recruiting", playerId: null, tab: "overview" };
      history.replaceState(null, "", "#/recruiting");
    }
    lastIntent = null;
  }

  function failed(failure) {
    error = true;
    focusToRestore = "save-error";
    // A failed refresh cannot make a known-stale record safe to edit again.
    const accessChanged = failure.code === "FEATURE_LOCKED" && ["offseason", "playoffs", "boardReport", "gameDay", "coach", "practice", "fixture", "ballot", "playingTime", "season", "opening", "nightOff"].includes(lastIntent?.type);
    conflict = conflict || accessChanged || failure.code === "CONFLICT" || failure.code === "FINALIZED" || failure.code === "ALREADY_SIGNED";
    message = accessChanged ? "Access changed. Reload your saved progress." :
      conflict ? "Your saved game changed elsewhere. Reload saved progress before continuing." :
      session.hasPendingSave ? "Save not confirmed. Retry the same save or reload saved progress." :
        failure.message || "Unable to save. Please try again.";
    if (!session.hasPendingSave) lastIntent = null;
  }

  async function retry() {
    if (disposed || busy || !session.hasPendingSave) return;
    const intent = lastIntent;
    beginWork("Confirming save…");
    try { await session.retry(); if (!disposed) saved(intent); }
    catch (failure) { if (!disposed) failed(failure); }
    finally { busy = false; if (!disposed) { render(); } }
  }

  async function reload() {
    if (disposed || busy) return;
    if (unsavedReports() && !window.confirm("Reload saved progress and discard unsaved Board Report edits?")) return;
    if (dayView.dirty && !window.confirm("Reload saved progress and discard Game Day edits?")) return;
    if (pollView.dirty && !window.confirm("Reload saved progress and discard your unsaved ballot?")) return;
    beginWork("Loading saved progress…");
    try {
      await session.refresh();
      if (disposed) return;
      conflict = false; error = false; message = ""; lastIntent = null; signingSummary = null; lineupDraft = null; seasonDraft = null; reportView = {}; secondView = {}; thirdView = {}; finalView = {}; sourceReport = null; returnFromReplay = false; simulationReturn = null; pollView = {}; dayView = {}; coachView = {}; facilityView = {}; gamePlanView = {}; ticketView = {}; trainingView = {}; fixtureView = {}; recording = null;
      if (!record().organization) { busy = false; dispose(); onLogout(); return; }
    } catch (failure) { if (!disposed) failed(failure); }
    finally { busy = false; if (!disposed) { render(); } }
  }

  async function initialize() {
    if (disposed || blocked() || league()) return;
    lastIntent = { type: "initialize" };
    beginWork("Loading your league…");
    try { await session.ensureLeague(); if (!disposed) { message = ""; lastIntent = null; } }
    catch (failure) { if (!disposed) failed(failure); }
    finally { busy = false; if (!disposed) render(); }
  }

  function openSigning(id) {
    if (blocked() || disposed || dialog.open) return;
    const saved = record(), state = saved.league;
    const player = state.candidates.find(item => item.id === id);
    if (!player || player.recruitable !== true || state.complete) return;
    signingSnapshot = { playerId: id, version: saved.version };
    // The previous server sent only required vacancies and signed cost.
    // New leagues always carry the server's exact post-signing projection.
    const preview = player.signingPreview || {
      budgetAfter: state.budget - player.salary, spotsAfter: state.totalSpots - state.roster.length - 1,
      openingsAfter: state.openings.map(item => ({ ...item, count: item.count - Number(player.position === item.position) }))
    };
    const remaining = preview.openingsAfter.filter(item => item.count > 0)
      .map(item => item.position + (item.count > 1 ? " × " + item.count : "")).join(" · ");
    const extraStatus = preview.usesDiscretionary ? "Used by this signing" :
      preview.discretionaryAvailableAfter ? "Still available" : "Already used";
    dialog.innerHTML = `<div class="signing-confirmation">
      <h2 id="signing-heading">CONFIRM SIGNING</h2>
      <p class="confirm-player">${esc(player.name)}</p><p>${esc(player.positionLabel)} · ${esc(player.team.name)}</p>
      <p class="signing-impact">${esc(signingImpact(player))}</p>
      <dl>
        <div><dt>Signing cost</dt><dd>${formatMoney(player.salary)}</dd></div>
        <div><dt>Remaining recruiting funds</dt><dd>${formatMoney(preview.budgetAfter)}</dd></div>
        <div><dt>Open spots after signing</dt><dd>${preview.spotsAfter}</dd></div>
        <div><dt>Required positions left</dt><dd>${esc(remaining || "None")}</dd></div>
        ${state.discretionary ? `<div><dt>Additional spot</dt><dd>${extraStatus}</dd></div>` : ""}
      </dl>
      <p>Signings are final. Existing payroll and recruiting funds are separate.</p>
      <span class="sr-only" role="status" data-sign-status></span>
      <div class="confirmation-actions"><button type="button" class="text-button" data-cancel-sign>Keep scouting</button><button type="button" class="management-primary" data-confirm-sign>Confirm signing ${ARROW}</button></div></div>`;
    dialog.querySelector("[data-cancel-sign]").addEventListener("click", () => { dialog.close(); signingSnapshot = null; });
    dialog.querySelector("[data-confirm-sign]").addEventListener("click", () => {
      if (blocked() || !signingSnapshot) return;
      if (record().version !== signingSnapshot.version) { dialog.close(); message = "Your game changed. Review the current signing cost."; render(); return; }
      dialog.querySelector("[data-cancel-sign]").disabled = true;
      workingButton(dialog.querySelector("[data-confirm-sign]"), "Signing…");
      dialog.querySelector("[data-sign-status]").textContent = "Signing " + player.name + "…";
      void mutate(() => session.sign(id), { type: "sign", playerId: id });
    });
    dialog.showModal();
    dialog.querySelector("[data-cancel-sign]").focus();
  }

  function onHashChange() {
    if (disposed) return;
    if (pickQueue && !busy) {
      if (pickQueue.pending) {
        const hash=location.hash;
        history.replaceState(null,"","#/"+route.page);
        void leavePicks(root.querySelector("[data-logout]"),()=>{ location.hash=hash; });
        return;
      }
      closePicks();
    }
    fromOpening = route.page === "opening-five";
    const fromFixture = ["fixture","fixture-plan","fixture-tickets","fixture-training"].includes(route.page) && route.page;
    const fromCoach = route.page === "coach";
    route = parseManagementRoute(location.hash);
    if (fromFixture && route.page !== fromFixture) {
      if (sync?.fixture) sync.flush();
      if (recording) fixtureView = {};
      recording = null;
    }
    if (fromCoach && route.page !== "coach" && league()?.coach?.game) {
      sync?.flush();
      delete coachView.cursor;
      delete coachView.justCalled;
      delete coachView.replay;
      delete coachView.replaySingle;
      delete coachView.filmAutoplay;
      returnFromReplay = false;
    }
    if (sourceReport && (route.page === sourceReport || route.page === "front-office" || !allowed(sourceReport))) sourceReport = null;
    if (route.page === simulationReturn?.page || route.page === "home") simulationReturn = null;
    signingSummary = null;
    if (route.page !== "coaches-poll") pollView.reveal = false;
    if (!busy && !error && !session.hasPendingSave) message = "";
    render({ top: true });
  }

  function warnUnsavedReport(event) {
    if (unsavedReports() || pollView.dirty || dayView.dirty || sync?.pending || pickQueue?.pending && !pickQueue.durable) { event.preventDefault(); event.returnValue = ""; }
  }

  function dispose() {
    if (disposed) return;
    disposeStatHelp?.();
    closeSync();
    closePicks();
    disposed = true; revision += 1; observer?.(); mediaCleanup?.(); mediaCleanup = null; pollCleanup?.(); pollCleanup = null;
    coachCleanup?.(); coachCleanup = null;
    if (document.fullscreenElement === root) void document.exitFullscreen();
    root.classList?.remove("c7-expanded"); dialog.close(); dialog.remove();
    window.removeEventListener("beforeunload", warnUnsavedReport);
    window.removeEventListener("hashchange", onHashChange);
    history.replaceState(null, "", location.pathname + location.search);
  }

  window.addEventListener("beforeunload", warnUnsavedReport);
  window.addEventListener("hashchange", onHashChange);
  render({ top: true });
  if (!league()) void initialize();
  return Object.freeze({ dispose, get busy() { return busy; } });
}
