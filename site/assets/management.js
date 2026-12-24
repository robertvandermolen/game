import { renderGameDay, bindGameDay } from "./game-day.js?v=20261224-game6";
import { renderWeekStatus } from "./week-status.js?v=20261224-completion";
import { athleticText, escapeText as esc } from "./athletic-type.js?v=20261221-week2";
import { renderLogo } from "./branding.js?v=20261221-week2";
import { createPortraitObserver } from "./player-portraits.js?v=20261224-portraits";
import { sportFamily, sportLabel } from "./catalog.js?v=20261221-week2";

import { statHelp } from "./stat-help.js?v=20261223-week3";
import { renderPoll, bindPoll } from "./poll.js?v=20261224-game6";
import { currentLeague, renderSeasonHome, renderSeasonAnalysis, renderSeasonResults, renderPlayerSeason, bindSeasonEvents } from "./season.js?v=20261224-game6";

import { bindSportsCentral } from "./broadcast.js?v=20261223-aspn-final";
import { renderPressRow, bindPressRow } from "./press-row.js?v=20261224-game6";

import { renderBoardReport, bindBoardReport } from "./board-report.js?v=20261224-completion";
import { workingButton, workingNotice } from "./working.js?v=20261223-progress";

// New mutations get a visible default. Long forms also mark the active button.
function saveProgress({ type, confirmed, step }) {
  const mode = confirmed ? "confirm" : "draft";
  switch (type) {
    case "boardReport": return [confirmed ? "Confirming your Board Report…" : "Saving report draft…", '[data-save-report="' + mode + '"]'];
    case "playingTime": return ["Saving playing-time decision…", '[data-save-playing-time="' + mode + '"]'];
    case "lineup": return ["Saving lineup…", '[data-save-lineup="' + mode + '"]'];
    case "opening": return ["Playing games 6 and 7 and saving league results…", "[data-poll-open]"];
    case "ballot": return [confirmed ? "Submitting your ballot and counting votes…" : "Saving your ballot draft…", '[data-save-ballot="' + mode + '"]'];
    case "gameDay": return [{ prepare: "Playing the night off…", draft: "Saving Game Day draft…",
      lock: "Locking rankings and predictions…", simulate: "Simulating the league round…",
      review: "Saving your results review…" }[step], '[data-day-save="' + step + '"]'];
    case "nightOff": return ["Playing the night’s games and counting votes…", "[data-poll-night]"];
    case "season": return ["Saving the opening five games…"];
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
const knownPages = new Set(["home", "roster", "recruiting", "team-stats", "recruiting-history", "lineup", "season-analysis", "playing-time", "results", "press-row", "board-report", "coaches-poll", "game-day"]);
const tabs = new Set(["overview", "statistics", "scouting", "game-log", "advanced"]);
export const FEATURE_ROUTES = Object.freeze({ "team-stats": "teamStats", "game-log": "gameLog", advanced: "advancedAnalytics", "recruiting-history": "recruitingHistory", lineup: "startingLineup", "season-analysis": "performanceAnalysis", "playing-time": "playingTime", results: "currentSeason", "press-row": "currentSeason", "board-report": "boardReports", "coaches-poll": "coachesPoll", "game-day": "gameDay" });

export function parseManagementRoute(hash) {
  const raw = String(hash || "").replace(/^#\/?/, "");
  const [path, query = ""] = raw.split("?");
  const parts = path.split("/").filter(Boolean);
  const page = knownPages.has(parts[0]) ? parts[0] : "home";
  const params = new URLSearchParams(query);
  const playerId = (page === "roster" || page === "recruiting") && parts.length === 3 && parts[1] === "player" && /^[a-zA-Z0-9_-]{1,80}$/.test(parts[2] || "") ? parts[2] : null;
  const requestedTab = params.get("tab");
  return { page, playerId, tab: tabs.has(requestedTab) ? requestedTab : (page === "recruiting" && playerId ? "scouting" : "overview") };
}

export function featuresForProgress(league, features = {}, progression = null) {
  const available = { ...features };
  if (league?.complete !== true) {
    available.statisticalRates = false;
    available.playerComparisons = false;
    available.startingLineup = false;
    available.teamStats = false;
    available.advancedAnalytics = false;
    available.gameLog = false;
  }
  if (league?.complete !== true || !(progression?.completedWeeks?.week2 ?? (league?.lineup?.confirmed === true))) {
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
  return available;
}

export function recruitingClosed(league, features) {
  return league?.complete === true && features?.startingLineup === true;
}

export function routeAllowed(route, features, league = undefined, progression = null) {
  if (league !== undefined) features = featuresForProgress(league, features, progression);
  if (recruitingClosed(league, features) && ["recruiting", "recruiting-history"].includes(route.page)) return false;
  if (route.page === "recruiting" && features?.recruiting === false) return false;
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
  if (column.rateId) {
    const observation = player.rateValues?.[column.rateId];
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
export function filterAndSortPlayers(players, { position = "", shortlistOnly = false, shortlistIds = [], sortKey = null, direction = "asc" } = {}) {
  const filtered = players.filter(player => (!position || player.position === position) && (!shortlistOnly || shortlistIds.includes(player.id)));
  if (!sortKey) return filtered;
  const sign = direction === "desc" ? -1 : 1;
  return filtered.map((player, index) => ({ player, index, value: rawPlayerValue(player, sortKey, { shortlistIds }) }))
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
  let statHelpAnchor = null, statHelpPinned = false, statHelpCloseTimer;
  const comparisons = { roster: [null, null], history: [null, null] };
  let historyStatus = "";
  let lineupDraft = null;
  let seasonDraft = null;
  let reportView = {};
  let dayView = {};
  let pollView = {}, pollAttemptedVersion = null, pollCleanup = null;
  const seasonAnalysisView = {};
  let selectedGame = null;
  let seasonAttemptedVersion = null;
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
  const blocked = () => busy || session.busy || session.hasPendingSave || conflict;

  function canvas(player, className = "") {
    return '<canvas class="player-portrait ' + className + '" width="300" height="375" data-player-id="' + esc(player.id) + '" role="img" aria-label="' + esc("Fictional player " + player.name) + '"></canvas>';
  }

  function navigation() {
    return '<header class="management-header"><div class="management-brand"><span>' + athleticText("SM 400", { stretch: true }) + '</span><strong>SPORTS ANALYTICS</strong></div><nav aria-label="Team navigation">' +
      [["home", "Team home"], ["roster", "Roster"], ["recruiting", "Recruiting"], ["recruiting-history", "Recruiting history"], ["lineup", "Starting lineup"], ["season-analysis", "Performances"], ["playing-time", "Playing time"], ["results", "Results"], ["press-row", "Press Row"], ["board-report", "Board Report"], ["coaches-poll", "Coaches Poll"], ["game-day", "Game Day"], ["team-stats", "Team stats"]].filter(([key]) => routeAllowed({ page: key }, features(), league(), record()?.progression)).map(([key, label]) =>
        !routeAllowed({ page: key }, features(), league(), record()?.progression) ? lockButton(label, key, "nav-lock") :
          '<button type="button" data-route="' + key + '" class="' + (route.page === key ? "is-current" : "") + '"' + (route.page === key ? ' aria-current="page"' : "") + '>' + label + '</button>'
      ).join("") + '</nav><button type="button" class="management-logout" data-logout' + (busy ? " disabled" : "") + '>Log out</button></header>';
  }

  function banner() {
    const state = league();
    const org = organization();
    const current = (((features().coachesPoll || features().gameDay) && state?.poll) || (features().currentSeason && state?.season))?.standings?.find(team => team.teamId === "student");
    const last = current || state?.lastSeasonRecord;
    const seasonRecord = last ? last.wins + "–" + last.losses + (last.draws ? "–" + last.draws : "") : "—";
    return '<section class="team-banner" aria-label="Organization summary"><div class="banner-watermark" data-team-logo></div><div class="banner-identity"><div class="banner-logo" data-team-logo></div><div><p>' + esc(state?.sportLabel || sportLabel(org.sport)) + '</p><h1>' + esc(org.homeCity + " " + org.nickname) + '</h1></div></div><dl class="banner-numbers"><div><dt>' + (current ? "Current season" : "Last season") + '</dt><dd>' + seasonRecord + '</dd></div><div><dt>Roster</dt><dd>' + (state ? state.roster.length + " / " + state.totalSpots : "—") + '</dd></div><div><dt>Recruiting budget</dt><dd>' + (state ? formatMoney(state.budget) : "—") + '</dd></div></dl></section>';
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
    return '<ul class="open-positions">' + state.openings.filter((item) => item.count > 0).map((item) => '<li><strong>' + esc(item.position) + '</strong><span>' + esc(item.label) + (item.count > 1 ? " × " + item.count : "") + '</span></li>').join("") + '</ul>';
  }

  function footer() {
    return '<footer class="management-footer">' + DISCLAIMER + '<span>Currency: ' + esc(league()?.config?.currencyLabel || "USD") + '. Existing annual payroll is separate from recruiting funds.</span></footer>';
  }

  function homeAssignment() {
    const state = league();
    const recruitingOpen = features().recruiting !== false;
    const lineupOpen = features().startingLineup === true;
    const unlockedWeeks = record()?.progression?.unlockedWeeks || record()?.weeks || {
      week1: recruitingOpen, week2: record()?.features?.startingLineup === true, week3: record()?.features?.currentSeason === true, week4: record()?.features?.boardReports === true, week5: record()?.features?.coachesPoll === true,
    };
    const currentWeek = record()?.progression ? record().progression.currentWeek :
      (!state.complete ? 'week1' : lineupOpen && state.lineup?.confirmed !== true ? 'week2' : features().playingTime && state.season?.decision?.confirmed !== true ? 'week3' : features().boardReports && !state.boardReports.meeting1.confirmed ? 'week4' : features().coachesPoll && !state.poll?.ballot?.confirmed ? 'week5' : null);
    const currentNumber = Number(currentWeek?.replace('week', ''));
    const laterNumber = Object.entries(unlockedWeeks).filter(([key, open]) => open === true && /^week(?:[1-9]|1[0-6])$/.test(key) && Number(key.replace('week', '')) > currentNumber).map(([key]) => Number(key.replace('week', ''))).sort((a, b) => a - b)[0];
    const behind = currentNumber > 0 && laterNumber !== undefined;
    const catchUp = currentNumber === 1 ? (recruitingOpen ? 'Finish recruiting to move on to your starting lineup.' : 'Ask your instructor to reopen Week 1 so you can finish recruiting.') : (unlockedWeeks?.[currentWeek] === false ? 'Ask your instructor to reopen Week ' + currentNumber + ' so you can finish it.' : currentNumber === 2 ? 'Confirm and save your starting lineup to finish Week 2.' : 'Finish your current assignment before moving on.');
    const notice = behind ? '<section class="management-panel assignment-notice" role="status" aria-labelledby="assignment-notice-title"><p class="round-eyebrow">Catch up</p><h2 id="assignment-notice-title">YOU’RE BEHIND ON ASSIGNMENTS</h2><p>Week ' + laterNumber + ' is open, but Week ' + currentNumber + ' is unfinished. ' + catchUp + '</p></section>' : '';
    // All current and future assignment cards share the same catch-up notice.
    function currentAssignment() {
      if (currentWeek === 'week1' && !state.complete && recruitingOpen) {
        const vacancies = state.totalSpots - state.roster.length;
        return '<section class="management-panel next-step" data-assignment-week="1"><p class="round-eyebrow">Week 1</p><h2>BUILD YOUR NEXT ROSTER</h2><p class="next-copy">Fill ' + vacancies + ' open ' + (vacancies === 1 ? 'spot' : 'spots') + '. Compare the reports before you sign.</p>' + openings() + '<button class="management-primary" type="button" data-route="recruiting">' + (behind ? 'Finish Week 1' : 'View recruiting board') + ARROW + '</button></section>';
      }
      if (currentWeek === 'week2' && state.complete && lineupOpen && state.lineup?.confirmed !== true) {
        return '<section class="management-panel next-step" data-assignment-week="2"><p class="round-eyebrow">Week 2 · Overrated?</p><h2>CHOOSE YOUR STARTERS</h2><p class="next-copy">' + (state.lineup?.decisions?.length || 0) + ' of 3 starting decisions completed.</p><button type="button" class="management-primary" data-route="lineup">Manage starting lineup ' + ARROW + '</button></section>';
      }
      if (currentWeek === 'week3' && state.complete && features().playingTime && state.season?.decision?.confirmed !== true) {
        return '<section class="management-panel next-step" data-assignment-week="3"><p class="round-eyebrow">Week 3 · Boom or Bust?</p><h2>WHO DESERVES MORE PLAYING TIME?</h2><p class="next-copy">Your opening five games are in. Compare a starter and a reserve, then save one playing-time decision.</p><button type="button" class="management-primary" data-route="playing-time">Review performances and decide ' + ARROW + '</button></section>';
      }
      if (currentWeek === 'week4' && features().boardReports && !state.boardReports.meeting1.confirmed) {
        const resume = state.boardReports.meeting1.draft || reportView.dirty;
        return '<section class="management-panel next-step board-assignment" data-assignment-week="4"><div><p class="round-eyebrow">Week 4 · The Board Meeting</p><h2>Prepare Your Board Report</h2><p class="next-copy">Choose evidence for one signing, one starter comparison and your playing-time decision. Complete all three sections, then confirm your report to finish Week 4.</p></div><button type="button" class="management-primary" data-route="board-report">' + (resume ? 'Continue report' : 'Build report') + ARROW + '</button></section>';
      }
      if (currentWeek === 'week5' && features().coachesPoll) {
        const resume = state.poll?.ballot || pollView.dirty;
        return '<section class="management-panel next-step board-assignment poll-assignment" data-assignment-week="5"><div><p class="round-eyebrow">Week 5 · Who’s Number One?</p><h2>If everybody played tomorrow, who would you pick to win?</h2><p class="next-copy">' +
          (!state.poll ? 'Opening the poll plays games 6 and 7. ' : '') + 'Rank all five teams, choose one piece of evidence for your No. 1 and submit your ballot.</p></div><button type="button" class="management-primary" data-route="coaches-poll">' + (resume ? 'Continue ballot' : 'Open Coaches Poll') + ARROW + '</button></section>';
      }
      if (currentWeek === 'week6' && features().gameDay) {
        const stage = state.gameDay.stage;
        const action = { prepare: "Play the night off to reach your first matchup.", first: "Review the matchups and call one upset.",
          lab: "Test your ranking system against the first round.", second: "Review your locked predictions and play the next round.",
          results: "Compare the three forecasts and review your results.", ballot: "Update your Coaches Poll ballot and choose evidence for No. 1." }[stage];
        return '<section class="management-panel next-step board-assignment poll-assignment" data-assignment-week="6"><div><p class="round-eyebrow">Week 6 · Game Day</p><h2>How Much Is an Upset Worth?</h2><p class="next-copy">' +
          action + '</p></div><button type="button" class="management-primary" data-route="game-day">Open Game Day' + ARROW + '</button></section>';
      }
      const waitingForRecruiting = !state.complete;
      return '<section class="management-panel assignment-status"><h2>' + (waitingForRecruiting ? 'YOUR TEAM IS READY' : behind ? 'ASSIGNMENT WAITING' : 'YOU’RE UP TO DATE') + '</h2><p class="next-copy">' + (waitingForRecruiting ? 'Week 1 recruiting is currently locked. ' + (behind ? 'Your instructor needs to reopen it before you can continue.' : 'Your assignment will appear here when it opens.') : lineupOpen ? 'You’ve completed all available game assignments.' : 'Your next assignment will appear here when it opens.') + '</p></section>';
    }
    return notice + currentAssignment();
  }

  function home() {
    const state = league();
    if (features().currentSeason) return renderSeasonHome(latestLeague(), homeAssignment());
    const last = state.lastSeasonRecord;
    return '<main class="management-main home-layout">' + homeAssignment() +
      '<section class="management-panel season-summary"><h2>LAST SEASON</h2><p class="season-record">' + last.wins + '–' + last.losses + (last.draws ? '–' + last.draws : '') + '</p><p>' + esc(state.history?.[0]?.seasonLabel || "Last season") + '</p><dl class="home-totals"><div><dt>Existing annual payroll</dt><dd>' + formatMoney(state.payroll) + '</dd></div><div><dt>Recruiting funds remaining</dt><dd>' + formatMoney(state.budget) + '</dd></div></dl><button type="button" class="management-secondary" data-route="roster">Review current roster ' + ARROW + '</button></section>' +
      '<section class="management-panel league-history"><h2>YOUR LEAGUE</h2><p class="muted">Last season’s opponents</p><div class="opponent-grid">' + (state.opponents || []).map((opponent) => {
        const team = opponent.team || opponent;
        const name = team.name || ((team.homeCity || "") + " " + (team.nickname || ""));
        const history = opponent.lastSeasonRecord || opponent.record;
        return '<div><strong>' + esc(name) + '</strong><span>' + (history ? history.wins + "–" + history.losses + (history.draws ? "–" + history.draws : "") : esc(opponent.seasonLabel || "Last season")) + '</span></div>';
      }).join("") + '</div></section></main>';
  }

  function boardColumns(recruiting) {
    return [{ key: "number", label: "#", sortLabel: "jersey number" }, { key: "name", label: "Player" }, { key: "position", label: "Pos", sortLabel: "position" }, { key: "age", label: "Age" },
      ...columnsFor(league()).slice(0, recruiting ? 3 : 5), ...rateColumns(recruiting ? "recruiting" : "roster"), { key: "salary", label: recruiting ? "Signing cost" : "Salary", className: "money-cell" },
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

  function positionOptions(players, position) {
    const roles = [...new Map(players.map(player => [player.position, player.positionLabel])).entries()];
    return '<option value="">All positions</option>' + roles.map(([key, label]) => '<option value="' + esc(key) + '"' + (position === key ? " selected" : "") + '>' + esc(key + " · " + label) + '</option>').join("");
  }

  function table(players, recruiting) {
    const state = league();
    const cols = [...columnsFor(state).slice(0, recruiting ? 3 : 5), ...rateColumns(recruiting ? "recruiting" : "roster")];
    return mobileSortControls(recruiting) + '<div class="table-scroll" tabindex="0" role="region" aria-label="' + (recruiting ? "Available recruits" : "Current roster") + ' table"><table class="player-table" aria-label="' + (recruiting ? "Available recruits" : "Current roster") + '"><thead><tr>' + boardColumns(recruiting).map(column => sortHeader(column, recruiting ? "recruiting" : "roster")).join("") + '</tr></thead><tbody>' +
      players.map((player) => {
        const selected = (recruiting ? selectedRecruit : selectedRoster) === player.id;
        return '<tr data-select-player="' + esc(player.id) + '" class="' + (selected ? "is-selected" : "") + '" aria-selected="' + selected + '"><td class="number-cell" data-label="Number">' + esc(player.number) + '</td><td class="player-cell"><button type="button" class="player-select" data-select="' + esc(player.id) + '" data-focus-key="select-' + esc(player.id) + '" aria-pressed="' + selected + '">' + canvas(player, "portrait-thumb") + '<span class="player-name"><strong>' + esc(player.name) + '</strong>' + (recruiting ? '<small class="recruit-availability">Availability: ' + player.report.availability.played + '/' + player.report.availability.total + ' last season</small>' : "") + '</span></button></td><td data-label="Position">' + esc(player.position) + '</td><td data-label="Age">' + player.age + '</td>' +
          cols.map((column) => '<td class="' + (column.className || '') + '" data-label="' + esc(column.label) + '">' + statCell(player, column) + '</td>').join("") + '<td class="money-cell" data-label="' + (recruiting ? "Signing cost" : "Annual salary") + '">' + formatMoney(player.salary) + '</td>' +
          (recruiting ? '<td class="shortlist-cell"><button type="button" class="shortlist-star" data-shortlist="' + esc(player.id) + '" data-focus-key="shortlist-' + esc(player.id) + '" aria-pressed="' + state.shortlistIds.includes(player.id) + '" aria-label="' + (state.shortlistIds.includes(player.id) ? "Remove " : "Add ") + esc(player.name) + (state.shortlistIds.includes(player.id) ? " from shortlist" : " to shortlist") + '"' + (blocked() ? " disabled" : "") + '>' + (state.shortlistIds.includes(player.id) ? "★" : "☆") + '</button></td>' : "") + '</tr>';
      }).join("") + '</tbody></table></div>';
  }

  function playerSummary(player, recruiting) {
    const extraStats = columnsFor(league(), true).filter((column) => column.key !== "gp").slice(0, 4);
    return '<section class="management-panel selection-panel"><div class="selection-identity">' + canvas(player, "portrait-selected") + '<div><p class="player-role">#' + esc(player.number) + ' &nbsp; / &nbsp; ' + esc(player.position) + '</p><h3>' + esc(player.name) + '</h3><p>' + esc(player.positionLabel) + '</p><p class="muted player-bio">' + heightLabel(player.heightIn) + ' &nbsp; · &nbsp; Age ' + player.age + '<br>' + player.experience + ' years pro</p></div></div><dl class="mini-stats">' +
      extraStats.map((column) => '<div><dt>' + esc(column.label) + '</dt><dd>' + esc(statValue(player, column, league().config?.currency || "USD")) + '</dd></div>').join("") +
      '</dl><button type="button" class="management-secondary" data-profile="' + esc(player.id) + '">View ' + (recruiting ? "scouting report" : "player profile") + ' ' + ARROW + '</button>' +
      (recruiting ? '<p class="availability-line">' + esc(player.report?.availability?.note || "Available for this recruiting round.") + '</p>' : "") + '</section>';
  }

  function roster() {
    const state = league();
    const available = features();
    const filtered = filterAndSortPlayers(state.roster, boardState.roster);
    const selected = filtered.find((player) => player.id === selectedRoster) || filtered[0];
    if (selected) selectedRoster = selected.id;
    const positionFilter = '<label>Position<select id="roster-position" data-position-board="roster" data-focus-key="roster-position-filter">' + positionOptions(state.roster, boardState.roster.position) + '</select></label>';
    const playerTable = filtered.length ? table(filtered, false) : '<div class="management-panel empty-state"><h3>No players in this view</h3><p>Choose another position or show all positions.</p></div>';
    const payroll = '<p class="payroll-caption">Existing annual payroll: <strong>' + formatMoney(state.payroll) + '</strong></p>';
    const sidebar = '<aside class="roster-sidebar">' + (selected ? playerSummary(selected, false) : "") +
      '<section class="management-panel open-spots"><h2>OPEN ROSTER SPOTS</h2>' + openings() + (!routeAllowed({ page: 'recruiting' }, available, state) ? '' : '<button class="management-primary" type="button" data-route="recruiting">View recruiting board ' + ARROW + '</button>') + '</section></aside>';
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

  function recruiting() {
    const state = league();
    const filtered = filterAndSortPlayers(state.candidates, { ...boardState.recruiting, shortlistOnly, shortlistIds: state.shortlistIds });
    const selected = filtered.find((player) => player.id === selectedRecruit) || filtered[0];
    if (selected) selectedRecruit = selected.id;
    return '<main class="management-main recruiting-main">' +
      (state.complete ? recruitingStatus() : signingSummary ? '<section class="signing-result" role="status" tabindex="-1"><h2>SIGNING CONFIRMED</h2><p>' + esc(signingSummary.name) + ' joined your roster. ' + formatMoney(state.budget) + ' remaining · ' + (state.totalSpots - state.roster.length) + ' open spots.</p><button type="button" class="text-button" data-route="roster">View updated roster ' + ARROW + '</button></section>' : "") +
      '<div class="roster-layout"><section class="player-list"><div class="section-heading"><h2>RECRUITING BOARD</h2>' +
      (state.complete ? '<button type="button" class="text-button" data-route="roster">View updated roster ' + ARROW + '</button>' : '') +
      '<button type="button" class="text-button" data-route="recruiting-history">Recruiting history</button></div><div class="recruit-filters"><label>Position<select id="recruit-position" data-position-board="recruiting" data-focus-key="position-filter">' + positionOptions(state.candidates, boardState.recruiting.position) +
      '</select></label><button type="button" class="filter-toggle' + (shortlistOnly ? " is-active" : "") + '" id="shortlist-filter" aria-pressed="' + shortlistOnly + '" data-focus-key="shortlist-filter">Shortlist (' + state.shortlistIds.length + ')</button><span>' + filtered.length + ' available</span></div>' +
      (features().statisticalRates ? rateControls("recruiting", state.candidates) : "") + (filtered.length ? table(filtered, true) : '<div class="management-panel empty-state"><h3>' + (state.complete ? "All required spots are filled" : "No recruits in this view") + '</h3><p>' + (state.complete ? "Review your completed roster." : "Try another position or switch off the shortlist filter.") + '</p></div>') +
      '<p class="payroll-caption">Signing cost equals one season’s salary. Each signing uses recruiting funds once.</p></section><aside class="roster-sidebar">' + (selected ? playerSummary(selected, true) + signingCard(selected) : "") +
      '<section class="management-panel open-spots"><h2>' + (state.complete ? "ROSTER COMPLETE" : "OPEN ROSTER SPOTS") + '</h2>' + openings() + '</section></aside></div></main>';
  }

  function signingCard(player) {
    const state = league();
    const possible = player.recruitable === true && !state.complete;
    return '<section class="management-panel signing-card"><div class="signing-cost"><span>Signing cost</span><strong>' + formatMoney(player.salary) + '</strong></div><p>' + formatMoney(state.budget - player.salary) + ' left if signed</p><div class="signing-buttons"><button type="button" class="management-secondary" data-shortlist="' + esc(player.id) + '" data-focus-key="shortlist-profile-' + esc(player.id) + '" aria-pressed="' + state.shortlistIds.includes(player.id) + '"' + (blocked() ? " disabled" : "") + '>' +
      (state.shortlistIds.includes(player.id) ? "Remove from shortlist" : "+ Add to shortlist") + '</button><button type="button" class="management-primary" data-sign="' + esc(player.id) + '" data-focus-key="sign-' + esc(player.id) + '"' + (!possible || blocked() ? " disabled" : "") + '>Sign player ' + ARROW + '</button></div>' +
      (!possible ? '<p class="signing-reason">' + esc(player.signingBlockReason || (state.complete ? "All roster spots are filled." : "This signing does not fill an available position.")) + '</p>' : "") + '</section>';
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
      (!recruitingProfile ? '<button type="button" class="management-logout" data-logout' + (busy ? " disabled" : "") + '>Log out</button>' : "") + '</div><div class="profile-layout"><aside class="profile-sidebar"><section class="portrait-card">' + canvas(player) +
      '<div class="portrait-caption"><div class="profile-team-logo" data-logo-id="' + esc(team.logoId || organization().logoId) + '" data-logo-primary="' + esc(team.primaryColor || organization().primaryColor) + '" data-logo-secondary="' + esc(team.secondaryColor || organization().secondaryColor) + '"></div><p class="player-role">#' + esc(player.number) + ' &nbsp; / &nbsp; ' + esc(player.positionLabel) + '</p><h1>' + esc(player.name) + '</h1><p class="portrait-team-name">' + esc(team.name || ((team.homeCity || "") + " " + (team.nickname || ""))) + '</p></div></section>' +
      (recruitingProfile ? signingCard(player) : "") + '</aside><div class="profile-content"><nav class="profile-tabs" role="tablist" aria-label="Player profile sections">' + tabMarkup + '</nav><div class="profile-sections" role="tabpanel">' + detail + '</div></div></div></main>';
  }

  function statistics(player, all) {
    const cols = columnsFor(league(), true);
    return '<section class="management-panel statistics-panel"><div class="panel-title"><h2>LAST SEASON</h2><span>' + player.stats.gp + ' games played</span></div><dl class="profile-statistics' + (all ? " full-statistics" : "") + '">' +
      cols.map((column) => '<div><dt>' + esc(column.label) + '</dt><dd>' + esc(statValue(player, column, league().config?.currency || "USD")) + '</dd></div>').join("") + '</dl></section>';
  }

  function report(player, recruitingProfile) {
    const notes = player.report;
    const available = notes.availability;
    const menu = notes.interviews || [];
    const current = menu.find((item) => item.id === interviews.get(player.id)) || menu[0];
    return '<section class="management-panel scout-notes"><div class="panel-title"><h2>SCOUT’S NOTES</h2><span>Last season / ' + notes.observedGames + ' games observed</span></div><div class="scout-columns"><div><h3>STRENGTHS</h3>' + notes.strengths.map((note) => '<p>' + esc(note) + '</p>').join("") + '</div><div><h3>CONCERNS</h3>' + notes.concerns.map((note) => '<p>' + esc(note) + '</p>').join("") + '</div></div></section>' +
      (recruitingProfile && current ? '<section class="management-panel interview-panel"><h2>PLAYER INTERVIEW</h2><label class="interview-label" for="interview-question">Choose a question<select id="interview-question" data-player="' + esc(player.id) + '" data-focus-key="interview-question">' + menu.map((item) => '<option value="' + esc(item.id) + '"' + (current.id === item.id ? " selected" : "") + '>' + esc(item.question) + '</option>').join("") + '</select></label><h3>' + esc(current.question) + '</h3><blockquote>' + esc(current.answer) + '</blockquote></section>' : "") +
      '<section class="management-panel coach-panel"><div class="panel-title"><h2>COACH’S PERSPECTIVE</h2><span>Head coach / Season review</span></div><blockquote>' + esc(notes.coach) + '</blockquote></section><section class="management-panel availability-panel"><h2>AVAILABILITY</h2><strong>' + available.played + ' of ' + available.total + ' games played</strong><p>' + esc(available.note) + '</p></section>';
  }

  function selectedRate(board, players = []) {
    const current = rateState[board];
    const position = boardState[board]?.position;
    const options = (league().rates || []).filter(rate => (!position || rate.positions.includes(position)) && (!players.length || players.some(player => Object.hasOwn(player.rateValues || {}, rate.id))));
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
    const rates = (league().rates || []).filter(rate => (!position || rate.positions.includes(position)) && players.some(player => Object.hasOwn(player.rateValues || {}, rate.id)));
    const statistics = [...new Set(rates.map(rate => rate.statistic))];
    return '<div class="rate-controls"><label>Statistic<select data-rate-statistic="' + board + '" data-focus-key="rate-statistic-' + board + '">' + statistics.map(stat => '<option value="' + esc(stat) + '"' + (current.statistic === stat ? ' selected' : '') + '>' + esc(stat) + '</option>').join('') + '</select></label><label>Denominator<select data-rate-denominator="' + board + '" data-focus-key="rate-denominator-' + board + '">' + rates.filter(rate => rate.statistic === current.statistic).map(rate => '<option value="' + esc(rate.id) + '"' + (chosen.id === rate.id ? ' selected' : '') + '>' + esc(rate.denominatorLabel) + '</option>').join('') + '</select></label></div>';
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
    return esc(statValue(player, column, league().config.currency)) + (observation ? '<small class="rate-calculation">' + esc(column.mode === 'totals' ? 'Out of ' + (observation.denominator ?? 'Unavailable') : observation.formula) + '</small>' : '');
  }

  function comparisonPanel(players, context) {
    if (!players.length) return '';
    const ids = comparisons[context];
    if (!players.some(player => player.id === ids[0])) ids[0] = players[0].id;
    if (!players.some(player => player.id === ids[1])) ids[1] = (players.find(player => player.id !== ids[0]) || players[0]).id;
    const choices = ids.map(id => players.find(player => player.id === id));
    const cols = [...columnsFor(league(), true), ...rateColumns(context)];
    return '<section class="management-panel comparison-panel"><h2>PLAYER COMPARISON</h2><div class="comparison-pickers">' + choices.map((player, index) => '<label>' + (index ? 'Compare with' : 'Player') + '<select data-compare-context="' + context + '" data-compare-index="' + index + '" data-focus-key="compare-' + context + '-' + index + '">' + players.map(item => '<option value="' + esc(item.id) + '"' + (item.id === player.id ? ' selected' : '') + '>' + esc(item.name + ' · ' + item.position) + '</option>').join('') + '</select></label>').join('') + '</div><div class="table-scroll" tabindex="0" role="region" aria-label="Player comparison"><table class="comparison-table"><thead><tr><th scope="col">Last season</th>' + choices.map(player => '<th scope="col">' + esc(player.name) + '</th>').join('') + '</tr></thead><tbody>' + cols.map(col => '<tr><th scope="row">' + esc(col.label) + '</th>' + choices.map(player => '<td>' + statCell(player, col) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div></section>';
  }

  function historyDetails(entry) {
    const player = entry.player, notes = player.report;
    const interviews = (entry.interviews || []).map(item => item.questionId);
    const answers = notes.interviews.filter(item => interviews.includes(item.id));
    return '<article class="management-panel history-player"><div class="selection-identity">' + canvas(player, 'portrait-selected') + '<div><p class="player-role">' + esc(entry.status === 'available' ? 'Other available recruit' : entry.status === 'signed' ? 'Signed recruit' : 'Shortlisted recruit') + '</p><h3>' + esc(player.name) + '</h3><p>' + esc(player.positionLabel) + '</p></div></div><dl class="home-totals"><div><dt>' + (entry.status === 'signed' ? 'Signing cost' : 'Recruiting cost') + '</dt><dd>' + (entry.cost == null ? 'Unavailable' : formatMoney(entry.cost)) + '</dd></div></dl><h4>SCOUTING REPORT</h4>' + notes.strengths.map(note => '<p>' + esc(note) + '</p>').join('') + notes.concerns.map(note => '<p>' + esc(note) + '</p>').join('') + '<blockquote>' + esc(notes.coach) + '</blockquote><h4>RECORDED INTERVIEWS</h4>' + (answers.length ? answers.map(item => '<p><strong>' + esc(item.question) + '</strong></p><blockquote>' + esc(item.answer) + '</blockquote>').join('') : entry.interviewHistoryAvailable ? '<p>No interview selections recorded.</p>' : '<p>Historical interview selections unavailable.</p>') + (!entry.interviewHistoryAvailable && answers.length ? '<p>Earlier interview activity unavailable.</p>' : '') + '</article>';
  }

  function recruitingHistory() {
    const entries = league().recruitingHistory || [];
    const current = boardState.history;
    const filtered = filterAndSortPlayers(entries.filter(entry => !historyStatus || (historyStatus === "considered" ? entry.considered && entry.status !== "signed" : entry.status === historyStatus)).map(entry => entry.player), current);
    const columns = [...columnsFor(league()), ...rateColumns('history')];
    const choices = comparisons.history;
    const comparisonPlayers = entries.map(entry => entry.player);
    if (!choices[0]) choices[0] = entries.find(entry => entry.status === 'signed')?.player.id;
    if (!choices[1]) choices[1] = entries.find(entry => entry.status !== 'signed')?.player.id;
    const comparison = comparisonPanel(comparisonPlayers, 'history');
    return '<main class="management-main"><div class="section-heading"><h2>RECRUITING HISTORY</h2><p>Original recruiting records</p></div><div class="recruit-filters"><label>Position<select data-position-board="history" data-focus-key="history-position">' + positionOptions(comparisonPlayers, current.position) + '</select></label><label>Status<select data-history-status data-focus-key="history-status"><option value="">All recruits</option>' + [['signed', 'Signed'], ['shortlisted', 'Shortlisted'], ['available', 'Other available recruits'], ['considered', 'Other recruits with recorded activity']].map(([key, label]) => '<option value="' + key + '"' + (historyStatus === key ? ' selected' : '') + '>' + label + '</option>').join('') + '</select></label><span>' + filtered.length + ' recruits</span></div>' +
      (features().statisticalRates ? rateControls('history', comparisonPlayers) : '') + '<div class="table-scroll" tabindex="0" role="region" aria-label="Recruiting history"><table class="player-table history-table"><thead><tr>' + [{ key: 'name', label: 'Player' }, { key: 'position', label: 'Position' }, ...columns, { key: 'salary', label: 'Recruiting cost' }].map(column => sortHeader(column, 'history')).join('') + '<th scope="col">Status</th></tr></thead><tbody>' + filtered.map(player => {
        const entry = entries.find(item => item.player.id === player.id);
        return '<tr><td>' + esc(player.name) + '</td><td>' + esc(player.position) + '</td>' + columns.map(column => '<td>' + statCell(player, column) + '</td>').join('') + '<td>' + (entry.cost == null ? 'Unavailable' : formatMoney(entry.cost)) + '</td><td>' + esc(entry.status === 'available' ? entry.considered ? 'Available · recorded activity' : 'Other available' : entry.status === 'signed' ? 'Signed' : 'Shortlisted') + '</td></tr>';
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
    const rates = (state.rates || []).filter(rate => starter && alternative && Number.isFinite(starter.rateValues?.[rate.id]?.value) && Number.isFinite(alternative.rateValues?.[rate.id]?.value));
    const option = (value, label, selected, disabled = false) => '<option value="' + esc(value) + '"' + (selected ? ' selected' : '') + (disabled ? ' disabled' : '') + '>' + esc(label) + '</option>';
    const select = (field, label, options) => '<label>' + label + '<select data-decision-index="' + index + '" data-decision-field="' + field + '" data-focus-key="decision-' + index + '-' + field + '"' + (blocked() ? ' disabled' : '') + '><option value="">Choose…</option>' + options + '</select></label>';
    return '<section class="management-panel decision-editor"><div class="panel-title"><h3>STARTING DECISION ' + (index + 1) + '</h3><span>Student selection</span></div><div class="decision-controls">' +
      select('slotId', 'Starting role', slots.map(item => { const count = state.roster.filter(player => item.positions.includes(player.position)).length; return option(item.id, item.label + ' · ' + count + ' eligible', item.id === decision.slotId, count < 2 || decisions.some((other, i) => i !== index && other.slotId === item.id)); }).join('')) +
      select('starterId', 'Your starter', eligible.map(player => option(player.id, player.name + ' · ' + player.position, player.id === decision.starterId, otherStarters.includes(player.id))).join('')) +
      select('alternativeId', 'Alternative considered', eligible.filter(player => player.id !== decision.starterId).map(player => option(player.id, player.name + ' · ' + player.position, player.id === decision.alternativeId)).join('')) +
      select('rateId', 'Supporting rate', rates.map(rate => option(rate.id, rate.label, rate.id === decision.rateId)).join('')) + '</div>' +
      (starter && alternative ? '<div class="table-scroll" tabindex="0" role="region" aria-label="Eligible player totals"><table class="comparison-table"><thead><tr><th scope="col">Last season totals</th><th scope="col">' + esc(starter.name) + '</th><th scope="col">' + esc(alternative.name) + '</th></tr></thead><tbody>' + columnsFor(state, true).filter(column => [starter, alternative].some(player => player.stats[column.key] != null)).map(column => '<tr><th scope="row">' + esc(column.label) + '</th><td>' + statCell(starter, column) + '</td><td>' + statCell(alternative, column) + '</td></tr>').join('') + '</tbody></table></div>' : '') +
      (starter && alternative && decision.rateId ? '<div class="decision-evidence">'  + [starter, alternative].map(player => { const observation = player.rateValues?.[decision.rateId]; return '<div><strong>' + esc(player.name) + '</strong><span>' + esc(observation?.display || '—') + '</span><small>' + esc(observation?.formula || 'Unavailable') + '</small></div>'; }).join('') + '</div>' : '<p class="muted">Choose a role to see eligible players from your roster.</p>') + '</section>';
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
    return '<section class="management-panel"><h2>SAVED DECISIONS</h2><div class="saved-decisions">' + saved.map((decision, index) => '<article><h3>DECISION ' + (index + 1) + ' · ' + esc(league().lineupConfig.slots.find(slot => slot.id === decision.slotId)?.label || decision.slotId) + '</h3><p>' + esc((league().rates || []).find(rate => rate.id === decision.rateId)?.label || decision.rateId) + '</p>' + [decision.starter, decision.alternative].map((player, playerIndex) => '<p><strong>' + (playerIndex ? 'Alternative: ' : 'Starter: ') + esc(player.name) + '</strong><br>' + esc(player.display) + '<small class="rate-calculation">' + esc(player.formula) + '</small></p>').join('') + '</article>').join('') + '</div></section>';
  }

  function teamStats() {
    const state = league();
    return '<main class="management-main"><section class="management-panel"><h2>LAST SEASON · TEAM STATS</h2><p>' + esc(state.history?.[0]?.seasonLabel || "Last season") + '</p><div class="table-scroll"><table class="player-table"><thead><tr><th>Player</th>' + columnsFor(state).map((column) => '<th>' + esc(column.label) + '</th>').join("") + '</tr></thead><tbody>' + state.roster.map((player) => '<tr><td>' + esc(player.name) + '</td>' + columnsFor(state).map((column) => '<td>' + esc(statValue(player, column, league().config?.currency || "USD")) + '</td>').join("") + '</tr>').join("") + '</tbody></table></div></section></main>';
  }

  function render(options) {
    if (disposed) return;
    renderingRecord = session.record;
    try { renderFrame(options); } finally { renderingRecord = null; }
  }

  function renderFrame({ top = false } = {}) {
    if (disposed || !record()?.organization) return;
    const generation = ++revision;
    observer?.();
    observer = null;
    mediaCleanup?.(); mediaCleanup = null;
    pollCleanup?.(); pollCleanup = null;
    const focusKey = (root.contains(document.activeElement) ? document.activeElement.dataset?.focusKey : null) || focusToRestore;
    const state = league();
    if (recruitingClosed(state, features()) && ['recruiting', 'recruiting-history'].includes(route.page) || state?.complete !== true && route.page === 'lineup' || ['season-analysis', 'playing-time', 'results', 'press-row', 'board-report', 'coaches-poll', 'game-day'].includes(route.page) && !routeAllowed(route, features(), state, record()?.progression)) {
      route = { page: 'home', playerId: null, tab: 'overview' };
      history.replaceState(null, '', '#/home');
    }
    document.body.dataset.screen = "management";
    const completedWeeks = record()?.progression?.completedWeeks;
    const ownedProfile = route.page === "roster" && route.playerId && state;
    let content;
    if (!state) content = '<main class="management-main"><section class="management-panel loading-league"><h2>YOUR TEAM</h2><p role="status">' + (busy ? '<span class="work-spinner" aria-hidden="true"></span>' + esc(message) : "Your league is waiting to be initialized.") + '</p>' + (!busy ? '<button type="button" class="management-primary" data-initialize' + (blocked() ? " disabled" : "") + '>Load league ' + ARROW + '</button>' : "") + '</section></main>';
    else if (!routeAllowed(route, features(), state, record()?.progression)) content = '<main class="management-main"><section class="management-panel locked-section"><div class="large-lock">' + LOCK + '</div><h2>' + LOCK_COPY + '</h2><button type="button" class="management-secondary" data-route="home">Back to team home</button></section></main>';
    else if (route.playerId) {
      const source = route.page === "roster" ? state.roster : state.candidates;
      const player = source.find((item) => item.id === route.playerId);
      content = player ? profile(player, route.page === "recruiting") : '<main class="management-main"><section class="management-panel"><h2>PLAYER NO LONGER IN THIS VIEW</h2><p>The saved roster or recruiting board changed.</p><button type="button" class="management-secondary" data-route="' + route.page + '">Back to ' + (route.page === "roster" ? "roster" : "recruiting") + '</button></section></main>';
    } else if (route.page === "season-analysis") content = renderSeasonAnalysis(state, seasonAnalysisView);
    else if (route.page === "playing-time") {
      if (!seasonDraft) seasonDraft = state.season?.decision ? { ...state.season.decision } : {};
      content = renderSeasonAnalysis(state, seasonDraft, {
        completedWeeks, assignment: true, blocked: blocked(), readOnly: typeof session.savePlayingTime !== "function",
        week5Open: record()?.progression?.unlockedWeeks.week5 === true
      });
    } else if (route.page === "results") content = renderSeasonResults(latestLeague(), selectedGame);
    else if (route.page === "press-row") content = renderPressRow(latestLeague(), pressRowView);
    else if (route.page === "game-day") content = renderGameDay(state, dayView, {
      completedWeeks, readOnly: typeof session.saveGameDay !== "function", blocked: blocked(), busy
    });
    else if (route.page === "coaches-poll") content = renderPoll(state, pollView, {
      completedWeeks, readOnly: typeof session.advancePoll !== "function" || typeof session.saveBallot !== "function",
      blocked: blocked(), busy
    });
    else if (route.page === "board-report") content = renderBoardReport(state.boardReports.meeting1, reportView, { completedWeeks, blocked: blocked(), readOnly: typeof session.saveBoardReport !== "function" });
    else content = route.page === "roster" ? roster() : route.page === "recruiting" ? recruiting() : route.page === "team-stats" ? teamStats() : route.page === "recruiting-history" ? recruitingHistory() : route.page === "lineup" ? lineup() : home();
    clearTimeout(statHelpCloseTimer);
    statHelpAnchor = null; statHelpPinned = false;
    root.innerHTML = '<div class="management-shell">' + (ownedProfile ? "" : navigation() + banner()) + feedback() + content + footer() + '<div id="stat-tooltip" class="stat-tooltip" role="tooltip" hidden></div></div>';
    if (busy && pendingControl) {
      const control = root.querySelector(pendingControl);
      if (control) workingButton(control, route.page === "game-day" ? message : "Saving…");
    }
    const interview = root.querySelector("#interview-question");
    if (interview) interview.disabled = blocked();
    bind();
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
    if (top) window.scrollTo(0, 0);
    if (["board-report", "coaches-poll", "game-day"].includes(route.page)) {
      const nav = root.querySelector(".management-header")?.querySelector("nav");
      if (nav) nav.scrollLeft = nav.scrollWidth;
    }
    if (route.page === "press-row" && pressRowView.storyId) {
      const story = [...root.querySelectorAll("[data-press-story]")].find(element => element.dataset.pressStory === pressRowView.storyId);
      story?.scrollIntoView?.({ block: "center", behavior: "instant" }); story?.focus({ preventScroll: true });
    }
    if (focusKey) [...root.querySelectorAll("[data-focus-key]")].find((element) => element.dataset.focusKey === focusKey && !element.disabled)?.focus({ preventScroll: true });
    if (!busy && focusToRestore === "save-error") {
      root.querySelector(".management-feedback")?.focus();
      focusToRestore = null;
    } else if (!busy && !session.hasPendingSave) {
      if (focusToRestore === "signed-summary") root.querySelector(".signing-result")?.focus({ preventScroll: false });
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

  function navigate(page, playerId = null, tab = null) {
    if (disposed) return;
    focusToRestore = null;
    const next = "#/" + page + (playerId ? "/player/" + encodeURIComponent(playerId) : "") + (tab ? "?tab=" + tab : "");
    if (location.hash === next) { route = parseManagementRoute(next); render({ top: true }); }
    else location.hash = next;
  }

  function hideStatHelp() {
    clearTimeout(statHelpCloseTimer);
    const tooltip = root.querySelector('#stat-tooltip');
    if (tooltip) tooltip.hidden = true;
    statHelpAnchor = null; statHelpPinned = false;
  }

  function showStatHelp(trigger, pinned = false) {
    clearTimeout(statHelpCloseTimer);
    if (disposed) return;
    const tooltip = root.querySelector('#stat-tooltip');
    if (!tooltip) return;
    if (!pinned && statHelpPinned && statHelpAnchor === trigger) return;
    statHelpAnchor = trigger; statHelpPinned = pinned;
    tooltip.innerHTML = '<strong>' + esc(trigger.dataset.statName) + '</strong><span>' + esc(trigger.dataset.statDescription) + '</span>';
    tooltip.hidden = false;
    const anchor = trigger.getBoundingClientRect(), box = tooltip.getBoundingClientRect();
    const viewportWidth = window.innerWidth, viewportHeight = window.innerHeight;
    tooltip.style.left = Math.max(12, Math.min(anchor.left + anchor.width / 2 - box.width / 2, viewportWidth - box.width - 12)) + 'px';
    const top = anchor.top - box.height - 10;
    tooltip.style.top = Math.max(12, Math.min(top >= 12 ? top : anchor.bottom + 10, viewportHeight - box.height - 12)) + 'px';
  }

  function leaveStatHelp(event) {
    if (statHelpPinned) return;
    const next = event.relatedTarget, tooltip = root.querySelector('#stat-tooltip');
    if (next && (tooltip?.contains(next) || statHelpAnchor?.closest('.stat-heading')?.contains(next))) return;
    clearTimeout(statHelpCloseTimer);
    statHelpCloseTimer = setTimeout(hideStatHelp, 150);
  }

  function outsideStatHelp(event) {
    if (statHelpAnchor && !statHelpAnchor.closest('.stat-heading')?.contains(event.target) && !root.querySelector('#stat-tooltip')?.contains(event.target)) hideStatHelp();
  }

  function bind() {
    if (route.page === "board-report" && features().boardReports) {
      bindBoardReport(root, league().boardReports.meeting1, reportView, () => {
        if (!busy && !error && !session.hasPendingSave) message = "";
        render();
      }, (selection, confirmed) => void mutate(() => session.saveBoardReport("meeting1", selection, confirmed), { type: "boardReport", confirmed }), league().roster);
    }
    if (route.page === "game-day" && features().gameDay) {
      bindGameDay(root, dayView, () => {
        if (!busy && !error && !session.hasPendingSave) message = "";
        render();
      }, {
        save: change => void mutate(() => session.saveGameDay(change), { type: "gameDay", step: change.step }),
        ballot: () => {
          pollView.tab = league().gameDay.stage === "complete" ? "official" : "ballot";
          pollView.edition = null;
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
        save: (order, evidenceId, confirmed) => void mutate(() => league().gameDay?.stage === "ballot"
          ? session.saveGameDay({ stage: "ballot", step: "ballot", order, evidenceId, confirmed })
          : session.saveBallot(order, evidenceId, confirmed), { type: "ballot", confirmed })
      });
    }
    if (features().currentSeason && league()?.season) {
      const broadcastCleanup = bindSportsCentral(root, {
        onStory: id => { pressRowView.filter = 'for-you'; pressRowView.storyId = id; navigate('press-row'); },
        onGame: id => { if (latestLeague().season.games.some(game => game.id === id)) { selectedGame = id; navigate('results'); } }
      });
      const feedCleanup = bindPressRow(root, pressRowView, () => render());
      mediaCleanup = () => { broadcastCleanup?.(); feedCleanup?.(); };

      const view = route.page === 'playing-time' ? seasonDraft : seasonAnalysisView;
      bindSeasonEvents(root, view || {}, () => render(), (decision, confirmed) => void mutate(() => session.savePlayingTime(decision, confirmed), { type: 'playingTime', confirmed }), league().season, route.page === 'playing-time');
      root.querySelectorAll('[data-season-game]').forEach(button => button.addEventListener('click', () => { selectedGame = button.dataset.seasonGame; navigate('results'); }));
      root.querySelectorAll('[data-season-player]').forEach(button => button.addEventListener('click', () => navigate('roster', button.dataset.seasonPlayer, 'game-log')));
    }
    root.querySelectorAll('[data-stat-help]').forEach(trigger => {
      trigger.addEventListener('mouseenter', () => showStatHelp(trigger));
      trigger.addEventListener('focus', () => showStatHelp(trigger));
      trigger.addEventListener('mouseleave', leaveStatHelp);
      trigger.addEventListener('blur', leaveStatHelp);
      trigger.addEventListener('keydown', event => { if (event.key === 'Escape') { hideStatHelp(); event.preventDefault(); } });
    });
    root.querySelectorAll('[data-stat-info]').forEach(button => button.addEventListener('click', () => {
      if (statHelpPinned && statHelpAnchor === button) hideStatHelp();
      else showStatHelp(button, true);
    }));
    root.querySelector('#stat-tooltip')?.addEventListener('mouseenter', () => clearTimeout(statHelpCloseTimer));
    root.querySelector('#stat-tooltip')?.addEventListener('mouseleave', leaveStatHelp);
    root.querySelectorAll("[data-route]").forEach((button) => button.addEventListener("click", () => navigate(button.dataset.route)));
    root.querySelectorAll("[data-logout]").forEach((button) => button.addEventListener("click", () => {
      if (reportView.dirty && !window.confirm("Log out and discard your unsaved Board Report edits?")) return;
      if (dayView.dirty && !window.confirm("Log out and discard your unsaved Game Day edits?")) return;
      if (pollView.dirty && !window.confirm("Log out and discard your unsaved ballot?")) return;
      if (!busy) { dispose(); onLogout(); }
    }));
    root.querySelectorAll("[data-lock]").forEach((button) => button.addEventListener("click", () => button.parentElement.classList.toggle("is-open")));
    root.querySelectorAll("[data-select-player]").forEach((row) => row.addEventListener("click", (event) => {
      if (event.target.closest("[data-shortlist]")) return;
      if (route.page === "roster") selectedRoster = row.dataset.selectPlayer;
      else selectedRecruit = row.dataset.selectPlayer;
      render();
    }));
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
    root.querySelectorAll("[data-decision-field]").forEach(select => select.addEventListener("change", () => {
      const decision = draftDecisions()[Number(select.dataset.decisionIndex)], field = select.dataset.decisionField;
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
    if (reportView.dirty && (intent.type === "lineup" || intent.type === "playingTime") &&
        !window.confirm("Saving this decision will discard unsaved Board Report edits. Continue?")) return;
    focusToRestore = document.activeElement?.dataset?.focusKey || (intent.type === "sign" ? "sign-" + intent.playerId : null);
    lastIntent = intent;
    beginWork(...saveProgress(intent));
    try {
      await operation();
      if (disposed) return;
      saved(intent);
    } catch (failure) {
      if (!disposed) failed(failure);
    } finally {
      busy = false;
      if (!disposed) { if (dialog.open) dialog.close(); render(); void initializeSeason(); }
    }
  }

  function saved(intent) {
    conflict = false;
    error = false;
    message = "Progress saved";
    if (intent?.type === "lineup" || intent?.type === "playingTime") {
      const lineup = intent.type === "lineup";
      if (lineup) lineupDraft = null;
      else seasonDraft = null;
      reportView = {};
      if (route.page === (lineup ? "lineup" : "playing-time")) {
        message = "";
        focusToRestore = "week-status";
      }
    }
    if (intent?.type === "season") message = "Your opening five games are saved.";
    if (intent?.type === "gameDay") {
      dayView = {};
      pollView = {};
      message = { draft: "Game Day draft saved.", prepare: "The night off is final.", lock: "Formula and predictions locked.",
        review: "Results reviewed. Your next ballot is ready.", simulate: "Round saved. All scores are final." }[intent.step];
      if (route.page === "game-day" && intent.step !== "draft") focusToRestore = "game-day";
    }
    if (intent?.type === "opening") message = "Games 6 and 7 are final. Your playing-time decision was in effect.";
    if (intent?.type === "ballot" || intent?.type === "nightOff") {
      const published = intent.confirmed || intent.type === "nightOff";
      pollView = { tab: published ? "official" : "ballot", reveal: intent.confirmed && route.page === "coaches-poll" };
      if (published && route.page === "coaches-poll") focusToRestore = intent.confirmed ? "week-status" : "poll-complete";
      message = intent.type === "nightOff" ? "Night off complete. The new Coaches Poll is in." :
        intent.confirmed ? "" : "Ballot draft saved.";
    }
    if (intent?.type === "boardReport") {
      reportView = intent.confirmed ? {} : { section: reportView.section, page: reportView.page };
      if (intent.confirmed && route.page === "board-report") focusToRestore = "week-status";
      message = intent.confirmed ? "" : "Board Report draft saved.";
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
    const accessChanged = failure.code === "FEATURE_LOCKED" && ["gameDay", "ballot", "playingTime"].includes(lastIntent?.type);
    conflict = conflict || accessChanged || failure.code === "CONFLICT" || failure.code === "FINALIZED" || failure.code === "ALREADY_SIGNED";
    message = accessChanged && lastIntent?.type !== "playingTime" ? "Access changed. Reload your saved progress." : accessChanged ? "Playing-time changes are locked. Reload saved progress to see your current access." :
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
    finally { busy = false; if (!disposed) { render(); void initializeSeason(); } }
  }

  async function reload() {
    if (disposed || busy) return;
    if (reportView.dirty && !window.confirm("Reload saved progress and discard unsaved Board Report edits?")) return;
    if (dayView.dirty && !window.confirm("Reload saved progress and discard Game Day edits?")) return;
    if (pollView.dirty && !window.confirm("Reload saved progress and discard your unsaved ballot?")) return;
    beginWork("Loading saved progress…");
    try {
      await session.refresh();
      if (disposed) return;
      conflict = false; error = false; message = ""; lastIntent = null; signingSummary = null; lineupDraft = null; seasonDraft = null; reportView = {}; seasonAttemptedVersion = null; pollView = {}; dayView = {}; pollAttemptedVersion = null;
      if (!record().organization) { busy = false; dispose(); onLogout(); return; }
    } catch (failure) { if (!disposed) failed(failure); }
    finally { busy = false; if (!disposed) { render(); void initializeSeason(); } }
  }

  async function initialize() {
    if (disposed || blocked() || league()) return;
    lastIntent = { type: "initialize" };
    beginWork("Loading your league…");
    try { await session.ensureLeague(); if (!disposed) { message = ""; lastIntent = null; } }
    catch (failure) { if (!disposed) failed(failure); }
    finally { busy = false; if (!disposed) render(); }
  }

  async function initializeSeason() {
    if (disposed || blocked()) return;
    // A read (including instructor preview) never plays the next games.
    if (route.page === "coaches-poll" && features().coachesPoll && !league()?.poll &&
        typeof session.advancePoll === "function" && typeof session.saveBallot === "function" &&
        pollAttemptedVersion !== record()?.version) {
      pollAttemptedVersion = record().version;
      await mutate(() => session.advancePoll("opening"), { type: "opening" });
      return;
    }
    if (!features().currentSeason || league()?.season || typeof session.ensureSeason !== 'function' || seasonAttemptedVersion === record()?.version) return;
    seasonAttemptedVersion = record().version;
    await mutate(() => session.ensureSeason(), { type: 'season' });
  }

  function openSigning(id) {
    if (blocked() || disposed || dialog.open) return;
    const player = league().candidates.find((item) => item.id === id);
    if (!player || player.recruitable !== true) return;
    signingSnapshot = { playerId: id, version: record().version };
    dialog.innerHTML = '<div class="signing-confirmation"><h2 id="signing-heading">CONFIRM SIGNING</h2><p class="confirm-player">' + esc(player.name) + '</p><p>' + esc(player.positionLabel) + ' · ' + esc(player.team.name) + '</p><dl><div><dt>Signing cost</dt><dd>' + formatMoney(player.salary) + '</dd></div><div><dt>Remaining recruiting funds</dt><dd>' + formatMoney(league().budget - player.salary) + '</dd></div><div><dt>Open spots after signing</dt><dd>' + (league().totalSpots - league().roster.length - 1) + '</dd></div></dl><p>This uses one open ' + esc(player.position) + ' spot. Existing payroll and recruiting funds are separate.</p><span class="sr-only" role="status" data-sign-status></span><div class="confirmation-actions"><button type="button" class="text-button" data-cancel-sign>Keep scouting</button><button type="button" class="management-primary" data-confirm-sign>Confirm signing ' + ARROW + '</button></div></div>';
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
    route = parseManagementRoute(location.hash);
    signingSummary = null;
    if (route.page !== "coaches-poll") pollView.reveal = false;
    if (!busy && !error && !session.hasPendingSave) message = "";
    render({ top: true });
    if (route.page === "coaches-poll") void initializeSeason();
  }

  function warnUnsavedReport(event) {
    if (reportView.dirty || pollView.dirty || dayView.dirty) { event.preventDefault(); event.returnValue = ""; }
  }

  function dispose() {
    if (disposed) return;
    hideStatHelp();
    disposed = true; revision += 1; observer?.(); mediaCleanup?.(); mediaCleanup = null; pollCleanup?.(); pollCleanup = null; dialog.close(); dialog.remove();
    window.removeEventListener("beforeunload", warnUnsavedReport);
    window.removeEventListener("hashchange", onHashChange);
    window.removeEventListener('resize', hideStatHelp);
    window.removeEventListener('scroll', hideStatHelp, true);
    window.removeEventListener('pointerdown', outsideStatHelp);
    history.replaceState(null, "", location.pathname + location.search);
  }

  window.addEventListener("beforeunload", warnUnsavedReport);
  window.addEventListener("hashchange", onHashChange);
  window.addEventListener('resize', hideStatHelp);
  window.addEventListener('scroll', hideStatHelp, true);
  window.addEventListener('pointerdown', outsideStatHelp);
  render({ top: true });
  if (!league()) void initialize();
  else void initializeSeason();
  return Object.freeze({ dispose, get busy() { return busy; } });
}
