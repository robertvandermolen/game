import { renderOffseason } from "./offseason.js?v=20261228-offseason";
import { renderPlayoffs } from "./playoffs.js?v=20261228-playoffs";
import { renderTrainingRoom, bindTrainingRoom } from "./training-room.js?v=20261228-playoffs";
import { renderTicketOffice, bindTicketOffice } from "./ticket-office.js?v=20261228-playoffs";
import { renderGamePlan, bindGamePlan } from "./game-plan.js?v=20261228-playoffs";
import { renderFacility, bindFacility } from "./facility.js?v=20261228-playoffs";
import { renderMeeting, bindMeeting } from "./meeting.js?v=20261228-offseason";
import { bindStatHelp } from "./stat-help.js?v=20261228-playoffs";
import { renderCoach, bindCoach } from "./coach.js?v=20261228-playoffs";
import { renderGameDay, bindGameDay } from "./game-day.js?v=20261228-playoffs";
import { SPORT_IDS, sportLabel } from "./catalog.js?v=20261224-poll";
import { createAdminSession, ADMIN_URL, ADMIN_TIME_ZONE, isAdminLocation, localDate, csvDocument, filteredAccounts, accountTargets, chosenAccessCodes, activityRequest, beginGoogleSignIn, finishGoogleSignIn } from "./admin-api.js?v=20261229-league-id";
import { workingButton, workingNotice } from "./working.js?v=20261224-poll";
import { escapeText as esc } from "./athletic-type.js?v=20261224-poll";
import { renderLogo, createAssetLoader } from "./branding.js?v=20261224-poll";
import { createPortraitObserver } from "./player-portraits.js?v=20261225-analytics";
import { statValue, money, heightLabel, filterAndSortPlayers, featuresForProgress } from "./management.js?v=20261228-offseason";
import { previewReport, downloadReport, printReport } from "./board-pdf.js?v=20261228-training";
import { meeting1 } from "./board-data.js?v=20261224-poll";
import { activeReport } from "./board-report.js?v=20261228-playoffs";

import { renderOpeningFive, renderSeasonHome, renderSeasonResults, renderSeasonAnalysis, renderPlayerSeason, bindSeasonEvents, currentLeague } from "./season.js?v=20261228-playoffs";
import { renderPoll, renderPollEvidence, bindPoll } from "./poll.js?v=20261228-playoffs";

import { bindSportsCentral } from "./broadcast.js?v=20261228-training";
import { renderPressRow, bindPressRow } from "./press-row.js?v=20261228-training";

const NAV = [["dashboard", "Dashboard", "▦"], ["accounts", "Accounts", "▤"], ["activity", "Activity History", "◷"], ["controls", "Game Controls", "⚑"], ["backups", "Backups", "▱"], ["settings", "Settings", "⚙"]];
const FEATURES = [{ key: "recruiting", label: "Recruiting" }, { key: "teamStats", label: "Team statistics" }, { key: "advancedAnalytics", label: "Advanced analytics" }, { key: "gameLog", label: "Game log" }];
const WEEKS = [
  { key: "week1", label: "Week 1 · Recruiting", description: "Recruiting, scouting reports, interviews, shortlisting, signing and recruiting history.", implemented: true },
  { key: "week2", label: "Week 2 · Overrated?", description: "Statistical rates, player comparisons and three starting lineup decisions.", implemented: true },
  { key: "week3", label: "Week 3 · Boom or Bust?", description: "Student-initiated opening games, current-season performance, league news and ongoing playing-time decisions.", implemented: true },
  { key: "week4", label: "Week 4 · The Board Meeting", description: "Select evidence from Weeks 1–3 and confirm a two-page report for Board Meeting 1.", implemented: true },
  { key: "week5", label: "Week 5 · Who's Number One?", description: "Compare the teams, rank the full league and confirm a Coaches Poll ballot with evidence for the top choice. The night off is optional.", implemented: true },
  { key: "week6", label: "Week 6 · Can You Beat the Experts?", description: "Pick an upset, build and lock a ranking system, then finish the second round to compare predictions.", implemented: true },
  { key: "week7", label: "Week 7 · Do You Play It Safe?", description: "Coach a scheduled game and save a practice plan in the Film Room. Earlier reviews remain complete.", implemented: true },
  { key: "week8", label: "Week 8 · Board Meeting 2", description: "Investigate rankings, team development and evidence from the saved coaching review.", implemented: true },
  { key:"week9", label:"Week 9 · Did It Actually Work?", description:"Confirm a 60-minute practice schedule and play or simulate two official games.", implemented:true },
  { key:"week10", label:"Week 10 · Pick Your Poison", description:"Scout each opponent, set a game plan and coach or simulate two games.", implemented:true },
  { key:"week11", label:"Week 11 · Fill the Seats", description:"Price tickets, select promotions and compare two home games.", implemented:true },
  { key:"week12", label:"Week 12 · The Third Board Meeting", description:"Choose evidence, graphs and recommendations from practice, game plans and ticket sales. Confirm the third board report.", implemented:true },
  { key:"week13", label:"Week 13 · Running on Empty", description:"Manage workloads for three players and finish two games in the Training Room.", implemented:true },
  { key:"week14", label:"Week 14 · Can We Make the Playoffs?", description:"Finish the regular season, predict all 11 winners and simulate four tournament rounds. All students complete the challenge.", implemented:true },
  { key:"week15", label:"Week 15 · Is It Worth It?", description:"Choose three contracts and prepare the final board report.", implemented:true },
];
const weekFlags = (value = {}) => value.weeks || { week1: value.features?.recruiting !== false, week2: false, week3: false, week4: false, week5: false, week6: false, week7: false, week8: false, week9: false, week10: false, week11: false, week12: false, week13: false, week14: false, week15: false };
const weekCatalog = () => (controls.weekCatalog || WEEKS).filter(week => week.implemented);
const SPORTS = SPORT_IDS;
const root = document.getElementById("admin-app");
const loadAdminLogo = createAssetLoader({ fetchFn: (url, options) => fetch(new URL(url, new URL("../", ADMIN_URL)), options) });
let session, overview = {}, accounts = [], activity = [], controls = {}, backups = [], detail = null;
let section = "dashboard", detailTab = "overview", playerId = null, preview = false, busy = false, notice = "", noticeError = false, observer, expiresTimer, revision = 0;
let busyLabel = "";
let selected = new Set(), issued = [], issuanceVisible = new Set();
let authInfo = {}, accountCursor = null, activityCursor = null, activityMeta = {}, adminVersion = 0;
let previewPlayerTab = "overview", previewQuestion = "", seasonGameId = null;
const seasonView = {};
let dayView = {};
let facilityView = {}, planView = {}, ticketView = {}, trainingView = {}, coachView = {}, coachCleanup = null, meetingView = {};
let pollView = {};
const pressRowView = { filter: "for-you", storyId: null };
let mediaCleanup = null, disposeStatHelp = null, assignmentCleanup = null;
let inspectedGameId = null, readEpoch = 0, requestQueue = Promise.resolve(), resetWeekDialog = null;
let lastVerifiedAt = 0, pendingVerification = null;
const READ_TTL = 60 * 1000, readCache = new Map(), pendingReads = new Map();
const GOOGLE_AUTO_KEY = "sm400-instructor-google-auto";
const previewBoards = { roster: { position: "", sortKey: null, direction: "asc" }, recruiting: { position: "", sortKey: null, direction: "asc" } };
const accountFilter = { search: "", status: "", sport: "", boardReport: "", poll: "", sortKey: "gameId", direction: "asc" };
const selectedWeeks = new Set();
const activityFilter = { gameId: "", eventType: "", sport: "", from: "", to: "" };
const button = (text, data, style = "") => '<button type="button" class="button ' + style + '" ' + data + (busy || session?.hasPending && /data-(?:create-accounts|change-code|change-league-id|rename-team|reset-week|bulk|account-operation|global-feature|global-week|selected-weeks|override|create-backup)(?:[=\s]|$)/.test(data) ? " disabled" : "") + '>' + esc(text) + '</button>';
const badge = status => '<span class="badge ' + esc(status || "") + '">' + esc(status || "Unknown") + '</span>';
const unavailable = text => '<div class="empty-state"><p>' + esc(text) + '</p></div>';
const title = key => NAV.find(item => item[0] === key)?.[1] || "Account inspection";
const selectOptions = (values, chosen, all = "All") => '<option value="">' + all + '</option>' + values.map(value => { const key = typeof value === "string" ? value : value.key ?? value.batchId; const label = typeof value === "string" ? value : value.label ?? value.name ?? key; return '<option value="' + esc(key) + '"' + (chosen === key ? " selected" : "") + '>' + esc(label) + '</option>'; }).join("");

function clearPrivateState() {
  pollView = {}; dayView = {}; coachView = {}; facilityView = {}; planView = {}; ticketView = {}; trainingView = {}; meetingView = {};
  assignmentCleanup?.(); assignmentCleanup = null;
  mediaCleanup?.(); mediaCleanup = null;
  disposeStatHelp?.(); disposeStatHelp = null;
  coachCleanup?.(); coachCleanup = null;
  if (document.fullscreenElement === root) void document.exitFullscreen();
  root.classList?.remove("c7-expanded");
  observer?.(); observer = null; revision++; clearTimeout(expiresTimer); clearWeekResetReview();
  for (const dialog of document.querySelectorAll(".admin-dialog")) dialog.remove();
  overview = {}; accounts = []; activity = []; controls = {}; backups = []; detail = null; inspectedGameId = null; selected.clear(); selectedWeeks.clear(); issued = []; issuanceVisible.clear();
  invalidateReads();
  lastVerifiedAt = 0; pendingVerification = null;
  activityMeta = {}; accountCursor = null; activityCursor = null; adminVersion = 0;
  Object.assign(accountFilter, { search: "", status: "", sport: "", boardReport: "", poll: "", sortKey: "gameId", direction: "asc" });
  for (const key of Object.keys(activityFilter)) activityFilter[key] = "";
}
function inlineWait(label) {
  return '<span class="admin-wait" role="status"><span class="work-spinner" aria-hidden="true"></span>' + esc(label) + '</span>';
}
function loginScreen(message = "", waiting = "Loading Google sign-in…") {
  clearPrivateState();
  root.innerHTML = '<main class="admin-login"><div class="login-card"><div class="login-brand"><strong>SM 400</strong><span>Sports Analytics · Instructor</span></div><h1>Instructor sign in</h1><p>Manage anonymous accounts and game progress.</p><div id="google-signin">' + inlineWait(waiting) + '</div><p class="login-note">Instructor authorization is checked by the server. Student access codes do not grant access. Your session expires automatically.</p><p role="status" class="login-note">' + esc(message) + '</p><a href="../">Return to game</a></div></main>';
  renderGoogleSignIn();
}
function rememberGoogle(enabled) {
  try { if (enabled) localStorage.setItem(GOOGLE_AUTO_KEY, "true"); else localStorage.removeItem(GOOGLE_AUTO_KEY); } catch {}
}
function googleRemembered() {
  try { return localStorage.getItem(GOOGLE_AUTO_KEY) === "true"; } catch { return false; }
}
function setLoginBusy() {
  for (const control of root.querySelectorAll(".login-card button")) control.disabled = busy;
}
function renderGoogleSignIn() {
  const google = document.getElementById("google-signin");
  if (!google || authInfo.googleConfigured === undefined) return;
  if (!authInfo.googleConfigured) { google.innerHTML = '<p class="login-note">Google sign-in is temporarily unavailable. Please try again later.</p>'; return; }
  google.innerHTML = '<div class="google-actions"><button class="button primary" type="button" id="google-login">Sign in with Google</button><button class="button small" type="button" id="google-switch">Use another Google account</button></div><p class="login-note google-note">Google sign-in can resume automatically on this browser. Log out to stop automatic sign-in.</p>';
  document.getElementById("google-login").addEventListener("click", () => void startGoogle());
  document.getElementById("google-switch").addEventListener("click", () => void startGoogle({ switchAccount: true }));
  setLoginBusy();
}
async function startGoogle(options = {}) {
  if (busy || session.authenticated || session.hasPending || issued.length) return;
  busy = true;
  workingButton(document.getElementById(options.switchAccount ? "google-switch" : "google-login"), "Connecting to Google…");
  setLoginBusy();
  try { location.assign(await queueRequest(() => beginGoogleSignIn(session, options))); }
  catch (error) { busy = false; loginScreen(error.message); }
}
function armExpiration() {
  clearTimeout(expiresTimer);
  if (session?.authenticated) expiresTimer = setTimeout(() => { session.clear(); loginScreen("Your instructor session expired. Sign in again."); }, Math.min(session.expiresAt - Date.now(), 15 * 60 * 1000));
}
function feedback() {
  if (busy) return workingNotice(busyLabel);
  return notice || session.hasPending ? '<div class="admin-feedback' + (noticeError ? " error" : "") + '" role="status" aria-live="polite"><p>' + esc(notice || "Operation not confirmed. Retry the same request before making another change.") + '</p>' + (session.hasPending ? '<div class="action-row">' + button("Retry same operation", "data-retry", "small") + '</div>' : "") + '</div>' : "";
}
function render() {
  if (!session?.authenticated) { loginScreen(notice); return; }
  assignmentCleanup?.(); assignmentCleanup = null;
  mediaCleanup?.(); mediaCleanup = null;
  disposeStatHelp?.(); disposeStatHelp = null;
  coachCleanup?.(); coachCleanup = null;
  observer?.(); observer = null; const epoch = ++revision;
  const focused = root.contains(document.activeElement) ? document.activeElement.dataset?.focus : null;
  const content = section === "account" ? accountDetail() : section === "accounts" ? accountPage() : section === "activity" ? activityPage() : section === "controls" ? controlsPage() : section === "backups" ? backupsPage() : section === "settings" ? settingsPage() : dashboardPage();
  root.innerHTML = '<div class="admin-layout"><aside class="admin-sidebar"><div class="admin-brand"><div><strong>SM 400</strong><span>Instructor Dashboard</span></div><button type="button" class="mobile-nav-toggle" aria-label="Toggle navigation" aria-expanded="false">Menu</button></div><nav class="admin-nav" aria-label="Instructor navigation">' + NAV.map(([key, label, icon]) => '<button type="button" data-nav="' + key + '" class="' + (section === key || section === "account" && key === "accounts" ? "is-current" : "") + '"' + (busy ? " disabled" : "") + '><span class="nav-symbol" aria-hidden="true">' + icon + '</span>' + label + '</button>').join("") + '</nav><div class="sidebar-bottom">Private instructor session<br>Expires ' + esc(localDate(new Date(session.expiresAt).toISOString())) + button("Log out", "data-logout") + '</div></aside><div class="admin-workspace"><header class="admin-topbar"><div><h1>' + esc(title(section)) + '</h1><p>SMWC Sports Analytics · Anonymous accounts</p></div><div class="topbar-actions">' + button("Refresh", "data-refresh", "small") + button("Log out", "data-logout", "small") + '</div></header><main class="admin-content">' + feedback() + readStatus() + content + '</main><footer class="admin-footer">Times shown in America/Indiana/Indianapolis. No student identities or grades are collected. Grading remains in Canvas.</footer></div></div>';
  if (section === "account") {
    root.insertAdjacentHTML?.("beforeend", '<div id="stat-tooltip" class="stat-tooltip" role="tooltip" hidden></div>');
    if (root.querySelector("#stat-tooltip")) disposeStatHelp = bindStatHelp(root);
  }
  bind();
  armExpiration();
  if (focused) [...root.querySelectorAll("[data-focus]")].find(element => element.dataset.focus === focused)?.focus({ preventScroll: true });
  for (const element of [...root.querySelectorAll("[data-logo], [data-preview-logo]"), ...root.querySelectorAll("[data-team-logo]")]) {
    const account = accounts.find(item => item.gameId === element.dataset.logo) || detail?.account;
    const branding = account?.branding || account?.organization || (account?.logoId ? account : null) || detail?.record?.organization;
    if (branding?.logoId) renderLogo(branding.logoId, branding, { loadSvg: loadAdminLogo }).then(svg => { if (revision === epoch && root.contains(element)) element.innerHTML = svg; }).catch(() => {});
  }
  for (const element of root.querySelectorAll('[data-logo-id]')) {
    renderLogo(element.dataset.logoId, { primaryColor: element.dataset.logoPrimary, secondaryColor: element.dataset.logoSecondary }, { loadSvg: loadAdminLogo }).then(svg => { if (revision === epoch && root.contains(element)) element.innerHTML = svg; }).catch(() => {});
  }
  if (detailTab === 'press-row' && pressRowView.storyId) {
    const story = [...root.querySelectorAll('[data-press-story]')].find(element => element.dataset.pressStory === pressRowView.storyId);
    story?.scrollIntoView?.({ block: 'center', behavior: 'instant' }); story?.focus({ preventScroll: true });
  }
  if (detail?.record?.league) observer = createPortraitObserver(root, element => {
    const league = detail.record.league, player = [...league.roster, ...league.candidates].find(item => item.id === element.dataset.playerId); if (!player) return null;
    const team = player.team || detail.record.organization;
    return { sport: league.sportKey, portraitId: player.portraitId, number: player.number, playerName: player.name, team: { name: team.nickname || team.name, primary: team.primaryColor, secondary: team.secondaryColor } };
  });
}
function dashboardPage() {
  const summary = overview.summary || {};
  const cards = [
    ["Total accounts", summary.total ?? accounts.length], ["Active", summary.active], ["Disabled", summary.disabled],
    ["Never logged in", summary.neverLoggedIn], ["Team creation complete", summary.teamsCreated], ["Recruiting complete", summary.recruitingComplete],
    ["Week 2 lineups confirmed", summary.lineupsConfirmed], ["Week 3 decisions confirmed", summary.playingTimeConfirmed], ["Week 4 reports confirmed", summary.boardReportsConfirmed],
    ["Week 5 ballots confirmed", summary.pollsConfirmed],
    ["Week 6 complete", summary.gameDaysCompleted ?? 0],
    ["Week 7 complete", summary.coachReviewsCompleted ?? 0], ["Week 8 reports confirmed", summary.followUpsConfirmed ?? 0], ["Week 9 complete", summary.practiceCompleted ?? 0], ["Week 10 complete", summary.gamePlanCompleted ?? 0], ["Week 11 complete", summary.ticketOfficeCompleted ?? 0], ["Week 12 reports confirmed", summary.thirdReportsConfirmed ?? 0], ["Week 13 complete", summary.trainingRoomCompleted ?? 0],
    ["Week 14 complete", summary.playoffsCompleted ?? 0],
    ["Week 15 rosters confirmed", summary.rostersConfirmed ?? 0], ["Final reports confirmed", summary.finalReportsConfirmed ?? 0]
  ];
  const unknown = summary.unknownLoginHistory ?? 0;
  const historyNote = '<p class="table-note">Login recording began ' + esc(localDate(overview.historyAvailableFrom)) + '. “Never logged in” excludes ' + esc(unknown) + ' existing account' + (unknown === 1 ? '' : 's') + ' with unknown earlier login history; their earlier use cannot be determined.</p>';
  return '<div class="page-intro"><div><h2>Your game at a glance</h2><p>Review progress and open an account to inspect its fictional organization.</p></div>' + button("Create accounts", "data-create-accounts", "primary") + '</div><dl class="summary-grid">' + cards.map(([label, value]) => '<div class="summary-card"><dt>' + label + '</dt><dd>' + esc(value ?? "—") + '</dd></div>').join("") + '</dl>' + historyNote + '<div class="two-columns"><section class="panel"><div class="panel-heading"><h2>Recent activity</h2>' + button("View all", 'data-nav="activity"', "link") + '</div>' + activityTable(overview.recentActivity || []) + '</section><section class="panel"><div class="panel-heading"><h2>Game availability</h2>' + button("Manage", 'data-nav="controls"', "link") + '</div>' + weeklySummary(overview.weeks ? overview : controls.weeks ? controls : overview) + '<p class="table-note">Individual account overrides are shown in Game Controls.</p></section></div>' + issuancePanel();
}
function weeklySummary(value) {
  const flags = weekFlags(value);
  return '<dl class="metric-list">' + (value.weekCatalog || WEEKS).filter(week => week.implemented).map(week => '<div><dt>' + esc(week.label) + '</dt><dd>' + badge(flags[week.key] ? "active" : "locked") + '</dd></div>').join("") + '</dl><p class="table-note">Team creation, customization, team home and the basic roster are always available.</p>';
}

// Keep all action targets and selections bound to the permanent account key.
const leagueIdFor = account => account.leagueId || account.gameId;
function issuedLeagueId(item) {
  return accounts.find(account => account.gameId === item.gameId)?.leagueId || leagueIdFor(item);
}
function leagueIdButton(account, style = "") {
  return button("Edit league ID", 'data-change-league-id="' + esc(account.gameId) + '" aria-label="Edit league ID for ' + esc(leagueIdFor(account)) + '"', style);
}
function issuancePanel() {
  if (!issued.length) return "";
  return '<section class="panel issuance-panel"><div class="panel-heading"><h2>Newly issued access codes</h2>' + button("Download codes CSV", "data-codes-csv", "small") + '</div><p class="warning-note">Save these codes now. Existing hashes cannot be reversed. Codes are cleared from this page when you log out.</p><div class="table-wrap"><table class="admin-table"><thead><tr><th>League ID</th><th>Access code</th><th>Actions</th></tr></thead><tbody>' + issued.map(item => '<tr><td>' + esc(issuedLeagueId(item)) + '</td><td><div class="issued-code"><code>' + (issuanceVisible.has(item.gameId) ? esc(item.accessCode) : "••••••••••••••••••••") + '</code></div></td><td>' + button(issuanceVisible.has(item.gameId) ? "Hide" : "Reveal", 'data-reveal="' + esc(item.gameId) + '"', "small") + ' ' + button("Copy", 'data-copy-code="' + esc(item.gameId) + '"', "small") + '</td></tr>').join("") + '</tbody></table></div></section>';
}
function accountPage() {
  const rows = filteredAccounts(accounts, accountFilter);
  const columns = [["gameId", "League ID"], ["status", "Status"], ["sport", "Sport"], ["teamName", "Team"], ["lastLoginAt", "Latest login"], ["loginCount", "Recorded logins"], ["stage", "Progress"]];
  return '<div class="page-intro"><div><h2>Student accounts</h2><p>Edit a league ID to organize your records. Students still sign in with their access codes.</p></div><div class="action-row">' + button("Export accounts", "data-accounts-csv") + button("Create accounts", "data-create-accounts", "primary") + '</div></div>' + issuancePanel() + '<section class="panel"><div class="table-toolbar"><label class="field grow">Search<input data-account-filter="search" data-focus="account-search" type="search" value="' + esc(accountFilter.search) + '" placeholder="League ID or fictional team"></label><label class="field">Status<select data-account-filter="status">' + selectOptions(["active", "disabled", "archived"], accountFilter.status) + '</select></label><label class="field">Sport<select data-account-filter="sport">' + selectOptions(SPORTS.map(key => ({key, label: sportLabel(key)})), accountFilter.sport) + '</select></label><label class="field">Week 4 report<select data-account-filter="boardReport">' + selectOptions([{ key: "confirmed", label: "Confirmed" }, { key: "pending", label: "Not confirmed" }, { key: "draft", label: "Has a draft" }], accountFilter.boardReport) + '</select></label><label class="field">Week 5 ballot<select data-account-filter="poll">' + selectOptions([{ key: "confirmed", label: "Confirmed" }, { key: "pending", label: "Not confirmed" }, { key: "draft", label: "Has a draft" }], accountFilter.poll) + '</select></label></div><div class="action-row panel-heading"><span>' + rows.length + (rows.length === 1 ? ' account · ' : ' accounts · ') + selected.size + ' selected</span><select class="control" id="bulk-operation" aria-label="Bulk operation"><option value="">Choose action</option>' + ["disable", "reactivate", "archive", "restore", "reset", "regenerate", "delete"].map(value => '<option>' + value + '</option>').join("") + '</select>' + button("Apply to selected", "data-bulk") + '</div><div class="table-wrap" tabindex="0" role="region" aria-label="Student accounts"><table class="admin-table"><thead><tr><th><input type="checkbox" data-select-all aria-label="Select all visible accounts"' + (rows.length && rows.every(item => selected.has(item.gameId)) ? " checked" : "") + '></th>' + columns.map(([key, label]) => '<th scope="col" aria-sort="' + (accountFilter.sortKey === key ? accountFilter.direction === "asc" ? "ascending" : "descending" : "none") + '"><button type="button" data-account-sort="' + key + '">' + label + (accountFilter.sortKey === key ? accountFilter.direction === "asc" ? " ↑" : " ↓" : "") + '</button></th>').join("") + '<th>Access code</th></tr></thead><tbody>' + rows.map(account => '<tr><td><input type="checkbox" data-select-account="' + esc(account.gameId) + '" aria-label="Select ' + esc(leagueIdFor(account)) + '"' + (selected.has(account.gameId) ? " checked" : "") + '></td><td><button type="button" class="account-link" data-account="' + esc(account.gameId) + '">' + esc(leagueIdFor(account)) + '</button><div class="team-name-action">' + leagueIdButton(account, "small") + '</div></td><td>' + badge(account.status) + '</td><td>' + esc(account.sport ? sportLabel(account.sport) : "Not selected") + '</td><td class="wrap"><span class="account-avatar" data-logo="' + esc(account.gameId) + '"></span>' + esc(account.teamName || "Not created") + (account.organization ? '<div class="team-name-action">' + button("Edit team name", 'data-rename-team="' + esc(account.gameId) + '"', "small") + '</div>' : '') + '</td><td>' + esc(localDate(account.lastLoginAt)) + '</td><td>' + esc(account.loginCount ?? 0) + '</td><td>' + esc(progress(account)) + '</td><td>' + button("Change access code", 'data-change-code="' + esc(account.gameId) + '"', "small") + '</td></tr>').join("") + '</tbody></table></div>' + (!rows.length ? unavailable("No matching accounts.") : "") + (accountCursor ? button("Load more accounts", "data-more-accounts") : "") + '<p class="table-note">Login history predating activity recording is unavailable. A missing timestamp does not establish that an account was never used.</p></section>';
}
function progress(account) {
  if (account.offseasonComplete) return "Week 15 complete · " + (account.finalReportConfirmed ?
    account.finalReportDraft ? "Final report confirmed, revision in progress" : "Final report confirmed" :
    account.finalReportDraft ? "Final report draft" : "Ready for final report");
  if (account.offseasonOffers != null || account.availableWeeks?.week15 && account.playoffsComplete)
    return "Week 15 · " + (account.offseasonOffers || 0) + " of 3 offers";
  if (account.playoffsComplete) return "Week 14 complete";
  if (Number.isInteger(account.playoffStage)) {
    const stage = ["Opening round", "League finals", "National semifinals", "National championship"][account.playoffStage];
    const left = account.playoffPicksRemaining;
    const status = !left ? "Ready to simulate" : account.playoffStage === 0
      ? (11 - left) + "/11 picks" : left + (left === 1 ? " replacement" : " replacements") + " left";
    return "Week 14 · " + stage + " · " + status;
  }
  if (account.availableWeeks?.week14 && account.trainingRoomComplete) return "Week 14 · Regular season to finish";
  if (account.trainingRoomComplete) return "Week 13 complete";
  if (account.trainingRoomStarted) return "Week 13 · Training Room · " + account.trainingRoomGames + "/2 games";
  if (account.thirdReportConfirmed) return account.thirdReportDraft ? "Week 12 confirmed · Revision in draft" : "Week 12 report confirmed";
  if (account.thirdReportDraft) return "Week 12 report in draft";
  if (account.ticketOfficeComplete) return "Week 11 complete";
  if (account.ticketOfficeStarted) return "Week 11 · Ticket Office · " + account.ticketOfficeGames + "/2 games";
  if (account.gamePlanComplete) return "Week 10 complete";
  if (account.gamePlanStarted) return "Week 10 · Game Plan · " + account.gamePlanGames + "/2 games";
  if (account.practiceComplete) return "Week 9 complete";
  if (account.practiceScheduled) return "Week 9 · Schedule confirmed · " + account.practiceGames + "/2 games";
  if (account.followUpConfirmed) return account.followUpDraft ? "Week 8 confirmed · Revision in draft" : "Week 8 report confirmed";
  if (account.followUpDraft) return "Week 8 report in draft";
  if (account.coachComplete) return "Week 7 complete";
  if (account.coachStarted) return "Week 7 in progress";
  if (account.gameDayComplete) return "Week 6 complete";
  if (account.gameDayStarted) return "Week 6 in progress";
  if (account.pollConfirmed) return "Week 5 ballot confirmed";
  if (account.pollDraft) return "Week 5 ballot in draft";
  if (account.pollStarted) return "Week 5 in progress";
  if (account.boardReportConfirmed) return account.boardReportDraft ? "Week 4 confirmed · Revision in draft" : "Week 4 report confirmed";
  if (account.boardReportDraft) return "Week 4 report in draft";
  if (account.playingTimeConfirmed) return "Week 3 confirmed";
  if (account.seasonGamesPlayed) return account.seasonGamesPlayed + " season games played";
  if (account.lineupConfirmed) return "Lineup confirmed";
  if (account.lineupProgress) return account.lineupProgress + " / 3 lineup decisions";
  return account.recruitingComplete ? "Recruiting complete" : account.stage === "team-home" ? "Team created" : account.stage === "team-creation" ? "Team setup" : "Not started";
}
function activityTable(rows) {
  if (!rows.length) return unavailable("No recorded activity in this view. Earlier events were not reconstructed.");
  const body = rows.map(event => {
    const details = event.details || {};
    // Older events refer to retired storage keys. Only a deletion receipt
    // records which dashboard ID the instructor actually removed.
    const label = value => !details.deletedLeagueIds && value.endsWith(" (deleted)") ? "Deleted account" : value;
    const account = label(event.leagueId || event.gameId || "Instructor");
    const names = (event.leagueIds || details.gameIds || []).map(label);
    const type = event.type === "accounts.changeLeagueId" ? "League ID changed" : event.eventType || event.type || event.action || "Activity";
    const summary = event.message || event.summary || [
      details.weeks ? (details.count ? "League overrides" : "Class defaults") + " · " + weekNames(details.weeks) +
        " · " + (details.enabled === null ? "Use class default" : details.enabled ? "Unlocked" : "Locked") : "",
      details.playerId ? "Player " + details.playerId : "",
      typeof details.selected === "boolean" ? details.selected ? "Added to shortlist" : "Removed from shortlist" : "",
      details.playoffRounds != null ? details.playoffRounds + "/4 tournament rounds complete" : details.stage || "",
      details.count > 1 ? details.count + " accounts" : "",
      details.newLeagueId ? details.previousLeagueId + " → " + details.newLeagueId : names.length === 1 && names[0] === account ? "" : names.join(", ")
    ].filter(Boolean).join(" · ");
    return '<tr><td>' + esc(localDate(event.at || event.createdAt || event.timestamp)) + '</td><td>' +
      esc(account) + '</td><td>' + esc(type) + '</td><td class="wrap">' + esc(summary) + '</td></tr>';
  }).join("");
  return '<div class="table-wrap"><table class="admin-table"><thead><tr><th>Time</th><th>Account</th><th>Event</th><th>Details</th></tr></thead><tbody>' + body + '</tbody></table></div>';
}
function activityPage() {
  const retention = '<p class="table-note">Recording began ' + esc(localDate(activityMeta.historyAvailableFrom)) + '. Retains up to ' + esc(activityMeta.activityRetentionLimit ?? 20000) + ' recent events.' + (activityMeta.activityDroppedBefore ? ' Events through ' + esc(localDate(activityMeta.activityDroppedBefore)) + ' have passed the rolling retention limit; earlier events may remain only in private backups.' : '') + '</p>';
  return '<section class="panel"><div class="panel-heading"><h2>Activity history</h2></div><p class="table-note">Only events recorded after this feature was introduced are available. No IP addresses, locations or device fingerprints are collected.</p>' + retention + '<form id="activity-filter" class="table-toolbar"><label class="field">Account<select name="gameId">' + selectOptions(accounts.map(account => ({ key: account.gameId, label: leagueIdFor(account) })), activityFilter.gameId) + '</select></label><label class="field">Event<input name="eventType" value="' + esc(activityFilter.eventType) + '" placeholder="All event types"></label><label class="field">Sport<select name="sport">' + selectOptions(SPORTS.map(key => ({key, label: sportLabel(key)})), activityFilter.sport) + '</select></label><label class="field">From<input name="from" type="date" value="' + esc(activityFilter.from) + '"></label><label class="field">Through<input name="to" type="date" value="' + esc(activityFilter.to) + '"></label><button class="button" type="submit"' + (busy ? " disabled" : "") + '>Apply filters</button></form>' + activityTable(activity) + (activityCursor ? button("Load older activity", "data-more-activity") : "") + '</section>';
}
function weekNames(keys) {
  return (keys.length === 1 ? "Week " : "Weeks ") + keys.map(key => key.replace("week", "")).join(", ");
}
function checkedWeeks() {
  return weekCatalog().filter(week => selectedWeeks.has(week.key)).map(week => week.key);
}
function controlsBlocked() {
  return busy || session?.hasPending || pendingReads.has("controls") || !Number.isSafeInteger(controls.featureVersion);
}
function controlsPage() {
  const weeks = weekFlags(controls), catalog = weekCatalog(), chosen = checkedWeeks();
  const disabled = controlsBlocked() ? " disabled" : "";
  const group = accounts.filter(account => selected.has(account.gameId));
  const toolbar = '<div class="week-toolbar" role="group" aria-label="Class access for selected weeks">' +
    '<div class="action-row"><label class="week-check"><input type="checkbox" data-all-weeks' + disabled +
    '>Select all</label><span role="status" data-week-count>' + chosen.length + ' of ' + catalog.length + ' selected</span>' +
    button("Clear", 'data-clear-weeks' + (chosen.length ? disabled : ' disabled'), "link") + '</div>' +
    '<div class="action-row">' + button("Unlock selected", 'data-selected-weeks="true"' + (chosen.length ? disabled : ' disabled'), "primary") +
    button("Lock selected", 'data-selected-weeks="false"' + (chosen.length ? disabled : ' disabled')) + '</div></div>';
  const rows = catalog.map(week => {
    const key = esc(week.key), name = esc(week.label);
    return '<div class="feature-row week-row"><div><label class="week-check"><input type="checkbox" data-check-week="' + key +
      '"' + (selectedWeeks.has(week.key) ? ' checked' : '') + disabled + '><strong>' + name + '</strong></label>' +
      '<p>' + esc(week.description) + '</p><small>Class default: ' + (weeks[week.key] ? 'Unlocked' : 'Locked') + '</small></div>' +
      button('Unlock', 'data-global-week="' + key + '" data-enabled="true" aria-label="Unlock ' + name + '"' + disabled, 'small') +
      button('Lock', 'data-global-week="' + key + '" data-enabled="false" aria-label="Lock ' + name + '"' + disabled, 'small') + '</div>';
  }).join("");
  return '<section class="panel"><div class="panel-heading"><h2>Weekly progression</h2></div>' +
    '<p>Check weeks to change their class defaults together, or use the buttons beside one week. Individual overrides and saved progress stay in place.</p>' +
    '<p class="table-note">Students must finish earlier weeks first. Always available: login, sport selection, team creation and customization, team home and basic roster access.</p>' +
    '<div class="week-list">' + toolbar + '<div class="feature-grid">' + rows + '</div></div>' +
    '<p class="table-note">Week 4 starts locked. A student needs completed recruiting, a confirmed lineup and a confirmed playing-time decision to open the report. Week 5 starts locked and requires all four earlier assignments, including a confirmed Board Report. Week 6 starts locked and requires a confirmed first ballot. Week 7 requires both managed rounds and the locked ranking system. Week 8 starts locked and requires a saved Coaching Review. Week 9 starts locked and requires all eight earlier assignments. Week 10 starts locked and requires the Week 9 practice schedule and both finals. Week 11 starts locked and requires both Game Plan finals. Week 12 starts locked and requires all eleven earlier assignments, including both Ticket Office finals. Week 13 starts locked and requires the confirmed third board report and all earlier assignments. Week 14 starts locked and requires both Training Room finals and all earlier assignments. Week 15 starts locked and requires the completed Bracket Challenge. Confirming next season’s roster opens the final report immediately. Week 16 remains locked and has no separate preparation requirement.</p></section>' +
    '<section class="panel"><div class="panel-heading"><h2>Individual league overrides</h2></div>' +
    '<p>Choose one league or check multiple leagues in the table. To apply the same override to several weeks, check them above and choose “Selected weeks” here.</p>' +
    '<div class="table-toolbar week-overrides"><label class="field grow">League or selected group<select id="override-target"' + disabled +
    '><option value="selected">Selected accounts (' + group.length + ')</option>' +
    accounts.map(account => '<option value="' + esc(account.gameId) + '">' + esc(leagueIdFor(account) + ' · ' + (account.teamName || account.status)) + '</option>').join('') +
    '</select></label><label class="field">Week<select id="override-week"' + disabled + '>' +
    catalog.map(week => '<option value="' + esc(week.key) + '">' + esc(week.label) + '</option>').join('') +
    '<option value="selected" data-override-weeks' + (chosen.length ? '' : ' disabled') + '>Selected weeks (' + chosen.length + ')</option></select></label>' +
    '<label class="field">Availability<select id="override-value"' + disabled + '><option value="true">Unlocked</option><option value="false">Locked</option>' +
    '<option value="default">Use class default</option></select></label>' + button('Apply override', 'data-override' + disabled, 'primary') + '</div>' +
    '<div class="table-wrap"><table class="admin-table"><thead><tr><th>League</th>' + catalog.map(week => '<th>' + esc(week.label) + '</th>').join('') +
    '</tr></thead><tbody>' + accounts.map(account => '<tr><td><label class="week-check"><input type="checkbox" data-override-account="' +
      esc(account.gameId) + '"' + (selected.has(account.gameId) ? ' checked' : '') + disabled + '>' + esc(leagueIdFor(account)) + '</label></td>' +
      catalog.map(week => {
        const flags = account.effectiveWeeks || weeks, overrides = account.weekOverrides || {};
        const source = Object.hasOwn(overrides, week.key) ? 'Individual override' :
          week.key === 'week1' && Object.hasOwn(account.featureOverrides || {}, 'recruiting') ? 'Preserved recruiting override' : 'Class default';
        return '<td>' + (flags[week.key] ? 'Unlocked' : 'Locked') + '<br><small>' + source + '</small>' +
          (flags[week.key] && account.availableWeeks?.[week.key] === false ? '<br><small>Waiting for earlier work</small>' : '') + '</td>';
      }).join('') + '</tr>').join('') + '</tbody></table></div></section>';
}

function saveWeekAccess(fields) {
  if (controlsBlocked()) return;
  const keys = fields.weeks || [fields.week];
  if (!keys.length) return;
  const scope = fields.targets ? "League overrides" : "Class defaults";
  const setting = fields.enabled === null ? "Using class defaults" : fields.enabled ? "Unlocked" : "Locked";
  const message = scope + " · " + weekNames(keys) + " · " + setting;
  const pending = fields.enabled === null ? "Restoring class defaults…" :
    (fields.enabled ? "Unlocking " : "Locking ") + (keys.length === 1 ? weekNames(keys) : keys.length + " weeks") + "…";
  const request = fields.targets ? fields : { ...fields, expectedFeatureVersion: controls.featureVersion };
  return perform(async () => {
    const data = await adminCall("admin.controls.set", request);
    rememberResult(data);
    // Keep the confirmed settings visible even if the subsequent read fails.
    if (!data.replayed) controls = { ...controls, weeks: data.weeks, features: data.features, featureVersion: data.featureVersion };
    await loadSection("controls", { force: true });
  }, message, pending).then(() => root.querySelector(".admin-feedback")?.scrollIntoView?.({ block: "nearest" }));
}

function bindWeekControls() {
  const all = root.querySelector("[data-all-weeks]");
  if (!all) return;
  const boxes = [...root.querySelectorAll("[data-check-week]")];
  const actions = root.querySelectorAll("[data-selected-weeks]");
  const clear = root.querySelector("[data-clear-weeks]");
  const option = root.querySelector("[data-override-weeks]");
  function sync() {
    const keys = checkedWeeks(), count = keys.length;
    all.checked = count > 0 && count === boxes.length;
    all.indeterminate = count > 0 && !all.checked;
    root.querySelector("[data-week-count]").textContent = count + " of " + boxes.length + " selected";
    for (const control of [clear, ...actions]) control.disabled = !count || controlsBlocked();
    option.disabled = !count;
    option.textContent = count ? "Selected weeks (" + keys.map(key => key.slice(4)).join(", ") + ")" : "Selected weeks (0)";
  }
  function selectAll(checked) {
    selectedWeeks.clear();
    for (const box of boxes) {
      box.checked = checked;
      if (checked) selectedWeeks.add(box.dataset.checkWeek);
    }
    sync();
  }
  all.addEventListener("change", () => selectAll(all.checked));
  clear.addEventListener("click", () => { selectAll(false); all.focus(); });
  for (const box of boxes) box.addEventListener("change", () => {
    if (box.checked) selectedWeeks.add(box.dataset.checkWeek);
    else selectedWeeks.delete(box.dataset.checkWeek);
    sync();
  });
  sync();
  for (const action of actions) action.addEventListener("click", () =>
    void saveWeekAccess({ weeks: checkedWeeks(), enabled: action.dataset.selectedWeeks === "true" }));
  for (const item of root.querySelectorAll("[data-global-week]")) item.addEventListener("click", () =>
    void saveWeekAccess({ week: item.dataset.globalWeek, enabled: item.dataset.enabled === "true" }));

  // Start with Accounts selections, but never add override targets to the
  // separate account management selection used for destructive operations.
  const group = root.querySelector("#override-target");
  const leagues = [...root.querySelectorAll("[data-override-account]")];
  for (const league of leagues) league.addEventListener("change", () => {
    group.value = "selected";
    group.options[0].textContent = "Selected accounts (" + leagues.filter(box => box.checked).length + ")";
  });
  root.querySelector("[data-override]").addEventListener("click", () => {
    const week = root.querySelector("#override-week").value;
    const value = root.querySelector("#override-value").value;
    const ids = new Set(leagues.filter(box => box.checked).map(box => box.dataset.overrideAccount));
    const targets = accounts.filter(account => group.value === "selected" ? ids.has(account.gameId) : account.gameId === group.value);
    if (!targets.length || targets.length > 100 || (week === "selected" && !checkedWeeks().length)) {
      notice = !targets.length ? "Choose a league or check accounts in the table." :
        targets.length > 100 ? "Choose at most 100 leagues." : "Check at least one week or choose a single week.";
      noticeError = true; render(); root.querySelector(".admin-feedback")?.scrollIntoView?.({ block: "nearest" }); return;
    }
    void saveWeekAccess({ ...(week === "selected" ? { weeks: checkedWeeks() } : { week }),
      enabled: value === "default" ? null : value === "true", targets: accountTargets(targets) });
  });
}

function backupsPage() {
  return '<section class="panel"><div class="panel-heading"><h2>Private record backups</h2>' + button("Create backup", "data-create-backup", "primary") + '</div><p class="warning-note">Backups contain private account data. Download them only to a private location. Destructive bulk operations create a backup on the server before changing accounts.</p><div class="table-wrap"><table class="admin-table"><thead><tr><th>Created</th><th>Reason</th><th>Accounts</th><th>Download</th></tr></thead><tbody>' + backups.map(backup => '<tr><td>' + esc(localDate(backup.createdAt)) + '</td><td>' + esc(backup.reason || "Instructor backup") + '</td><td>' + esc(backup.count ?? "—") + '</td><td>' + button("Download JSON", 'data-download-backup="' + esc(backup.backupId) + '"', "small") + '</td></tr>').join("") + '</tbody></table></div>' + (!backups.length ? unavailable("No dashboard backups are recorded yet. Existing private backups remain preserved.") : "") + '</section>';
}
function settingsPage() {
  return '<section class="panel"><h2>Security and privacy</h2><dl class="metric-list"><div><dt>Dashboard</dt><dd>' + esc(ADMIN_URL) + '</dd></div><div><dt>Display time zone</dt><dd>' + ADMIN_TIME_ZONE + '</dd></div><div><dt>Session expiration</dt><dd>' + esc(localDate(new Date(session.expiresAt).toISOString())) + '</dd></div><div><dt>Student account model</dt><dd>Anonymous instructor-chosen or generated access codes</dd></div></dl><p>Administrative authorization is enforced by the backend for every request. Existing code hashes cannot be revealed. Newly issued codes are available only in this session.</p><p>Student names, email addresses, IDs and grades do not belong in this system. All grading remains in Canvas.</p><p class="table-note">No hidden teaching attributes or future simulation mechanics have been fabricated. Instructor-only fields will appear when implemented on the server.</p></section>';
}
function rosterOpenings(league) {
  const roles = league.openings.filter(item => item.count > 0).map(item => item.label + " × " + item.count);
  if (league.discretionary?.available) roles.push("Any position × 1");
  return roles.join(", ") || "Roster complete";
}
function accountDetail() {
  if (!detail) return pendingReads.has(readKey()) ? "" : unavailable("Choose an account to inspect.");
  if (preview) return studentPreview(detail.record || {});
  const account = detail.account, record = detail.record || {}, org = record.organization;
  const league = inspectionLeague(detail);
  const reviewingAssignment = ["board-report", "board-meeting-2", "board-meeting-3", "coaches-poll", "game-day", "coach", "facility", "game-plan", "ticket-office", "training-room", "playoffs", "offseason", "board-final"].includes(detailTab);
  const inspectCandidates = detail.progress?.recruitingHistory?.filter(entry => entry.status !== 'signed').map(entry => entry.player) || league?.candidates || [];
  const tabs = [["overview", "Overview"], ["roster", "Roster"], ["recruiting", "Recruiting"], ["lineup", "Week 2 lineup"], ["season", "Current season"], ["performance", "Week 3 decision"], ["board-report", "Week 4 report"], ["coaches-poll", "Week 5 poll"], ["game-day", "Week 6 Game Day"], ["coach", "Week 7 coaching"], ["board-meeting-2", "Week 8 report"], ["facility", "Week 9 practice"], ["game-plan", "Week 10 game plan"], ["ticket-office", "Week 11 ticket sales"], ["board-meeting-3", "Week 12 report"], ["training-room", "Week 13 workloads"], ["playoffs", "Week 14 bracket"], ["offseason", "Week 15 offseason"], ["board-final", "Final board report"], ["press-row", "Press Row"], ["decisions", "Decisions & activity"], ["instructor", "Instructor only"]];
  const intro = '<div class="page-intro"><div class="account-brand"><div class="account-logo" data-logo="' + esc(account.gameId) + '"></div><div><h2>' + esc(account.teamName || leagueIdFor(account)) + '</h2><p>' + esc(leagueIdFor(account) + " · " + (account.sport || "Sport not selected")) + ' ' + badge(account.status) + '</p></div></div>' + '<div class="action-row">' + (!reviewingAssignment ? leagueIdButton(account) : '') + (org && !reviewingAssignment ? button("Edit team name", 'data-rename-team="' + esc(account.gameId) + '"') : '') + button("View as Student", "data-preview") + '</div></div>';
  let body;
  if (playerId && league) {
    const player = [...league.roster, ...inspectCandidates].find(item => item.id === playerId);
    body = player ? inspectedPlayer(player, league) : unavailable("This player is no longer in the current projection.");
  } else if (["roster", "recruiting"].includes(detailTab)) body = league ?
    (detailTab === "recruiting" ? recruitingFinances(league) : "") +
    inspectedPlayers(detailTab === "roster" ? league.roster : inspectCandidates, league) :
    unavailable("No league has been initialized. Instructor inspection does not initialize or advance it.");
  else if (meetingId(detailTab)) body = meetingInspection(detail.progress?.boardReports);
  else if (detailTab === "offseason") body = league?.offseason
    ? '<div class="inspection-banner">Read only · ' + esc(progress(account)) + '</div><div data-offseason-inspection></div>'
    : unavailable("No offseason selections have been saved.");
  else if (detailTab === "playoffs") body = league?.playoffs
    ? '<div class="inspection-banner">Read only · ' + esc(progress(account)) + '</div><div data-bracket-inspection></div>'
    : unavailable("No Week 14 results or bracket picks have been saved.");
  else if (detailTab === "training-room") body = league?.trainingRoom
    ? inspectTraining(league,record) : unavailable("No saved Training Room plan.");
  else if (detailTab === "ticket-office") body = league?.ticketOffice
    ? inspectTickets(league,record) : unavailable("No ticket sales on file.");
  else if (detailTab === "game-plan") body = league?.gamePlan
    ? inspectPlan(league,record) : unavailable("No game plan on file.");
  else if (detailTab === "facility") body = league?.practice
    ? inspectFacility(league,record)
    : unavailable("No practice schedule on file.");
  else if (detailTab === "coach") body = league?.coach
    ? seasonPresentation(renderCoach(league.coach, coachView, { readOnly: true, inspect: true, completedWeeks:record.progression?.completedWeeks }))
    : unavailable("No Week 7 lineup, calls or review have been saved.");
  else if (detailTab === "game-day") body = dayInspection(league, account);
  else if (detailTab === "coaches-poll") body = pollInspection(league?.poll, account.pollConfirmed);
  else if (detailTab === "lineup") body = lineupProgress(league, detail.progress?.lineup);
  else if (detailTab === "press-row") body = seasonPresentation(renderPressRow(currentResults(league), pressRowView));
  else if (detailTab === "season" || detailTab === "performance") body = seasonInspection(league, detail.progress?.season, detailTab === "performance");
  else if (detailTab === "decisions") body = '<section class="panel"><h2>Recorded decisions</h2><h3>Signed recruits</h3><p>' + esc((detail.decisionHistory?.signedPlayerIds || []).map(id => (league?.roster.find(player => player.id === id)?.name || id) + (league?.discretionary?.playerId === id ? " (additional spot)" : "")).join(", ") || "None") + '</p><h3>Current shortlist</h3><p>' + esc((detail.decisionHistory?.shortlistedPlayerIds || []).map(id => inspectCandidates.find(player => player.id === id)?.name || id).join(", ") || "None") + '</p><p class="table-note">' + esc(detail.decisionHistory?.historicalEventsBeforeTracking || "Earlier events were not recorded.") + '</p><h3>Account activity</h3>' + activityTable(detail.activity || []) + '</section>';
  else if (detailTab === "instructor") body = '<section class="panel"><h2>Instructor-only information</h2><p>' + esc(detail.instructorOnly?.note || "Underlying teaching mechanics are not implemented in this milestone.") + '</p></section>';
  else body = '<section class="panel"><h2>Organization overview</h2><dl class="detail-grid">' + [["Team", account.teamName || "Not created"], ["Sport", account.sport || "Not selected"], ["Progress", progress(account)], ["Created", localDate(account.createdAt)], ["First login", localDate(account.firstLoginAt)], ["Latest login", localDate(account.lastLoginAt)], ["Recorded logins", account.loginCount ?? 0], ["League ID", leagueIdFor(account)], ["Last season", league ? league.lastSeasonRecord.wins + "–" + league.lastSeasonRecord.losses + (league.lastSeasonRecord.draws != null ? "–" + league.lastSeasonRecord.draws : "") : "Not available"], ["Recruiting funds", league ? money(league.budget, league.config.currency) : "Not initialized"], ["Annual payroll", league ? money(league.payroll, league.config.currency) : "Not initialized"], ["Roster", league ? league.roster.length + " / " + league.totalSpots : "Not initialized"]].map(([key, value]) => '<div><dt>' + key + '</dt><dd>' + esc(value) + '</dd></div>').join("") + '</dl>' + (league ? '<h3>Open roster positions</h3><p>' + esc(rosterOpenings(league)) + '</p><h3>Shortlisted recruits</h3><p>' + esc(league.candidates.filter(player => league.shortlistIds.includes(player.id)).map(player => player.name).join(", ") || "None") + '</p>' : "") + '<p class="table-note">Viewing this account does not count as a login or change student progress. Earlier activity and hidden attributes are not reconstructed.</p></section>';
  const inspection = intro + '<nav class="detail-tabs" aria-label="Account inspection">' + tabs.map(([key, label]) => '<button type="button" data-detail-tab="' + key + '" class="' + (detailTab === key ? "is-current" : "") + '">' + label + '</button>').join("") + '</nav>' + body;
  if (reviewingAssignment) return inspection;
  return inspection + weekResetPanel(detail) + '<section class="panel"><h2>Account actions</h2><div class="action-row">' + button("Change access code", 'data-change-code="' + esc(account.gameId) + '"') + ["disable", "reactivate", "archive", "restore", "reset", "regenerate", "delete"].map(operation => button(operation, 'data-account-operation="' + operation + '" data-game="' + esc(account.gameId) + '"', operation === "delete" ? "danger" : "")).join("") + '</div></section>';
}
// Inspector-only projections can contain saved work from a relocked week.
// Student preview always starts from the separate, access-checked record.
function inspectionLeague(value) {
  const league = value.record?.league;
  if (!league) return null;
  return { ...league, season: value.progress?.season || league.season, poll: value.progress?.poll || league.poll, gameDay: value.progress?.gameDay || league.gameDay, coach: value.progress?.coach || league.coach, practice:value.progress?.practice || league.practice, fixtures:value.progress?.fixtures || league.fixtures, gamePlan:value.progress?.gamePlan || league.gamePlan, ticketOffice:value.progress?.ticketOffice || league.ticketOffice, trainingRoom:value.progress?.trainingRoom || league.trainingRoom, playoffs:value.progress?.playoffs || league.playoffs, offseason:value.progress?.offseason || league.offseason };
}
function currentResults(league) {
  return league?.poll ? currentLeague(league) : league;
}
function dayInspection(league, account) {
  const d = league?.gameDay;
  if (!d || !account.gameDayStarted) return unavailable("No Game Day decisions have been saved.");
  const f = d.formula, edition = league.poll.editions.find(e => e.checkpoint === "forecast");
  const b = edition?.ballot;
  const team = id => esc(league.poll.teams.find(t => t.id === id)?.name || "No pick");
  const heading = '<section class="panel"><h2>Week 6 · Can You Beat the Experts?</h2><p>' +
    (account.gameDayComplete ? 'Complete' : 'In progress') + ' · Read only</p>';
  const model = f ? '<h3>' + esc(f.name || 'Untitled') + (d.stage === "lab" ? ' · Draft' : ' · Locked') +
    '</h3><p>Win % ' + f.winPct + ' · Margin ' + f.margin + ' · Schedule ' + f.sos + ' · Elo ' + f.elo +
    ' · Cap ' + f.cap + ' ' + globalThis.RankingCore.limits(league.sportKey).unit + '</p>' : '';
  const vote = b ? '<h3>' + (edition.carriedFrom ? 'Standing ballot · Carried from Poll ' + esc(edition.carriedFrom) :
    'Historical Week 6 ballot · Submitted') + '</h3><p>' +
    b.order.map(team).join(' → ') + '</p>' + renderPollEvidence(league.poll, b, edition) : '';
  return heading + '<p>Upset prediction · ' + team(d.upsetId) + '</p>' + model + vote + '</section>' +
    seasonPresentation(renderGameDay(league, dayView, { readOnly: true, completedWeeks: account.progression?.completedWeeks }));
}
function pollInspection(poll, complete) {
  const heading = '<div class="panel-heading"><div><h2>Week 5 · Who’s Number One?</h2><p class="table-note">ASPN Coaches Poll · Read only</p></div>' +
    '<span class="badge ' + (complete ? 'active' : 'locked') + '">' + (complete ? 'Complete' : 'Not confirmed') + '</span></div>';
  if (!poll) return '<section class="panel">' + heading + '<p>No Week 5 games or ballots have been saved. Inspection never advances the season.</p></section>';
  const team = id => {
    const item = poll.teams.find(value => value.id === id);
    if (!item) return 'Unavailable';
    return '<span class="account-avatar" aria-hidden="true" data-logo-id="' + esc(item.logoId) + '" data-logo-primary="' +
      esc(item.primaryColor) + '" data-logo-secondary="' + esc(item.secondaryColor) + '"></span>' + esc(item.name);
  };
  const evidence = (ballot, edition) => renderPollEvidence(poll, ballot, edition) || 'No evidence selected.';
  // Use the submitted first ballot for Week 5 even after a later edition.
  const ballot = poll.editions[0]?.ballot || poll.ballot;
  const ballotPanel = !ballot ? '<p>No ballot saved.</p>' :
    '<div class="report-columns"><div><h3>' + (ballot.confirmed ? 'Submitted ballot' : 'Saved draft') + '</h3>' +
    (ballot.order.length ? '<ol class="poll-inspection-order">' + ballot.order.map(id => '<li>' + team(id) + '</li>').join('') + '</ol>' : '<p>No teams ranked.</p>') +
    '</div><div><h3>Evidence for No. 1</h3>' + evidence(ballot, poll.editions[0]) + '</div></div>';
  const percent = value => Number.isFinite(value) ? (100 * value).toFixed(1) + '%' : 'Unavailable';
  const movement = value => value == null ? 'First poll' : value > 0 ? '↑ ' + value : value < 0 ? '↓ ' + Math.abs(value) : 'No change';
  const editionPanels = poll.editions.slice().reverse().map(edition => {
    const label = 'Edition ' + edition.number + (edition.checkpoint === 'nightOff' ? ' · Night off' : '') + ' · Round ' + edition.round;
    const rows = edition.rankings.map(row => {
      const rank = edition.ballot?.order.indexOf(row.teamId) ?? -1;
      const record = row.wins + '–' + row.losses + (row.draws || poll.sportKey.endsWith('soccer') ? '–' + row.draws : '');
      return '<tr' + (row.teamId === 'student' ? ' class="poll-inspection-home"' : '') + '><th scope="row">' + team(row.teamId) + '</th>' +
        [row.rank, movement(row.movement), rank < 0 ? 'Unavailable' : rank + 1, row.points, row.firstPlaceVotes, record, percent(row.sos), percent(row.qow)]
          .map(value => '<td>' + esc(value) + '</td>').join('') + '</tr>';
    }).join('');
    return '<section class="panel poll-inspection-edition"><h3>' + esc(label) + '</h3><div class="table-wrap" tabindex="0" role="region" aria-label="' +
      esc('Official Coaches Poll ' + label) + '"><table class="admin-table"><thead><tr>' +
      ['Team', 'Poll rank', 'Movement', 'Ballot rank', 'Points', '1st-place votes', 'Record', 'Schedule strength', 'Quality of wins']
        .map(value => '<th scope="col">' + value + '</th>').join('') + '</tr></thead><tbody>' + rows + '</tbody></table></div>' +
      (edition.number > 1 ? '<details><summary>Ballot evidence for this edition</summary>' + evidence(edition.ballot, edition) + '</details>' : '') + '</section>';
  }).join('');
  return '<section class="panel">' + heading + ballotPanel + '</section>' + (editionPanels ?
    '<h2>Official Coaches Poll history</h2><p class="table-note">Newest first. Movement compares each team with its rank in the previous edition. The student’s team is highlighted.</p>' + editionPanels :
    '<section class="panel"><h3>Official Coaches Poll</h3><p>No edition has been published.</p></section>');
}
function meetingId(page) {
  return page === "board-report" ? "meeting1" : page === "board-meeting-2" ? "meeting2" :
    page === "board-meeting-3" ? "meeting3" : page === "board-final" ? "meeting4" : null;
}
function meetingInspection(reports) {
  const id = meetingId(detailTab), meeting = reports?.[id];
  if (meeting?.brief?.bank && (id !== "meeting1" || !meetingView.legacy)) {
    const view = meetingView[detailTab] ||= {};
    return renderMeeting(meeting, view, {readOnly:true, completedWeeks:detail.record.progression?.completedWeeks});
  }
  if (id === "meeting4") return unavailable("The final report opens on roster confirmation.");
  if (id === "meeting3") return unavailable("No Week 12 draft or confirmed report has been saved.");
  if (id === "meeting2") return unavailable("No Week 8 report has been started.");
  return (meetingView.legacy ? button("Return to new report","data-new-report") : "") + reportInspection(meeting);
}
function reportInspection(meeting, definition = meeting1) {
  const versions = ['confirmed', 'draft'].filter(key => meeting?.[key]);
  const heading = '<div><h2>' + esc(definition.title) + '</h2><p class="table-note">Saved reports · Read only</p></div>';
  if (!versions.length) return '<section class="panel">' + heading + '<p>No draft or confirmed report has been saved.</p></section>';
  return '<section class="panel report-inspection" data-report-inspection><div class="panel-heading">' + heading +
    '<div class="action-row">' + button('Download PDF', 'data-report-download', 'small') + button('Print', 'data-report-print', 'small') + '</div></div>' +
    '<div class="action-row" role="group" aria-label="Report version">' + versions.map((key, index) =>
      button((key === 'confirmed' ? 'Confirmed' : 'Draft') + ' · ' + localDate(meeting[key].updatedAt),
        'data-report-version="' + key + '" aria-pressed="' + (index === 0) + '"', 'small')).join('') +
    '</div><p role="status" data-report-status></p><div class="report-sheets" data-report-sheets></div></section>';
}
function bindReportInspection(panel, meeting, definition = meeting1) {
  const pageCount = definition.pages;
  const versions = [...panel.querySelectorAll('[data-report-version]')];
  const sheets = panel.querySelector('[data-report-sheets]'), status = panel.querySelector('[data-report-status]');
  const downloadButton = panel.querySelector('[data-report-download]'), printButton = panel.querySelector('[data-report-print]');
  let report, versionNotice;
  function show(key) {
    const saved = meeting?.[key], confirmed = key === 'confirmed';
    const evidence = confirmed ? saved?.evidence : meeting?.evidence;
    // Use the same rules as the student preview for changed decisions. A
    // draft can have stale sections. A confirmation always uses its archive.
    report = evidence && saved ? activeReport(meeting, { archive: confirmed }) : null;
    for (const item of versions) item.setAttribute('aria-pressed', String(item.dataset.reportVersion === key));
    downloadButton.disabled = printButton.disabled = !report || busy;
    versionNotice = report ? '' : 'This version’s supporting evidence is unavailable.';
    if (report && !confirmed && saved.staleSections?.length) {
      versionNotice = 'Earlier decisions have changed. The affected draft sections need new selections.';
    }
    status.textContent = versionNotice;
    // Each version gets new page elements, so slow artwork loads cannot
    // replace a newer selection or repaint the dashboard after logout.
    sheets.replaceChildren();
    if (!report) return;
    for (let index = 1; index <= pageCount; index++) {
      const page = document.createElement('div');
      page.setAttribute('role', 'group');
      page.setAttribute('aria-label', 'Report page ' + index + ' of ' + pageCount);
      page.innerHTML = inlineWait('Preparing page ' + index + '…');
      sheets.append(page);
      previewReport(page, report, index).catch(() => { page.textContent = 'Page ' + index + ' could not be displayed.'; });
    }
  }
  for (const item of versions) item.addEventListener('click', () => show(item.dataset.reportVersion));
  for (const [control, run] of [[downloadButton, downloadReport], [printButton, printReport]]) {
    control.addEventListener('click', async () => {
      if (control.disabled || !report || !session?.authenticated || busy || !root.contains(panel)) return;
      const version = report;
      const label = control === downloadButton ? 'Preparing PDF…' : 'Preparing print preview…';
      const restore = workingButton(control, label);
      status.textContent = label;
      for (const item of versions) item.disabled = true;
      downloadButton.disabled = printButton.disabled = true;
      try {
        await run(version);
        if (version === report) status.textContent = versionNotice;
      } catch {
        if (version === report) status.textContent = 'The document could not be prepared. Try again.';
      } finally {
        restore();
        for (const item of versions) item.disabled = busy;
        downloadButton.disabled = printButton.disabled = !report || busy;
      }
    });
  }
  show(versions[0].dataset.reportVersion);
}
function weekResetCatalog(value) {
  return (Array.isArray(value?.weekReset?.catalog) ? value.weekReset.catalog : []).filter(week =>
    week && /^week(?:[1-9]|1[0-6])$/.test(week.key) && typeof week.label === 'string' && typeof week.available === 'boolean');
}
function weekResetPanel(value) {
  const catalog = weekResetCatalog(value);
  if (!catalog.length) return '';
  const enabled = catalog.some(week => week.available);
  return '<section class="panel week-reset-panel"><div class="panel-heading"><h2>Reset a week</h2></div><p>Return this account to the beginning of an assignment. Review the affected work before confirming.</p>' +
    (enabled ? '<div class="table-toolbar"><label class="field grow">Return to<select id="week-reset-choice"' + (busy || session?.hasPending ? ' disabled' : '') + '><option value="">Choose a week</option>' + catalog.map(week => '<option value="' + esc(week.key) + '"' + (!week.available ? ' disabled' : '') + '>' + esc(week.label + (!week.available && week.reason ? ' · ' + week.reason : '')) + '</option>').join('') + '</select></label>' + button('Review reset', 'data-reset-week="' + esc(value.account.gameId) + '" disabled', 'danger') + '</div>' : '<p class="table-note">' + esc(value.weekReset?.reason || 'No recorded assignment is currently available to reset.') + '</p>') +
    '<p class="table-note">A verified private backup is required before a reset. The access code and team identity are preserved.</p></section>';
}
function resetWeekPlan(response, week) {
  const plan = response?.plan;
  if (!plan || plan.week !== week || typeof plan.label !== 'string' || typeof plan.canReset !== 'boolean' || typeof plan.hasChanges !== 'boolean' ||
      !Array.isArray(plan.affectedWeeks) || !Array.isArray(plan.preserved) || plan.affectedWeeks.some(item => !item || typeof item.key !== 'string' || typeof item.label !== 'string' || typeof item.summary !== 'string') ||
      plan.preserved.some(item => typeof item !== 'string') || plan.confirmation !== 'RESET WEEK ' + week.replace('week', '')) throw new Error('The reset preview could not be verified. Refresh this account before trying again.');
  return structuredClone(plan);
}
function clearWeekResetReview() {
  if (!resetWeekDialog) return;
  resetWeekDialog.close?.(); resetWeekDialog.remove(); resetWeekDialog = null;
}
async function reviewWeekReset(gameId) {
  if (busy || session.hasPending || preview || detail?.account?.gameId !== gameId) return;
  const week = document.getElementById('week-reset-choice')?.value;
  if (!weekResetCatalog(detail).some(item => item.key === week && item.available)) {
    notice = 'Choose a recorded week to reset.'; noticeError = true; render(); return;
  }
  const account = structuredClone(detail.account), target = accountTargets([account])[0];
  await perform(async () => {
    const plan = resetWeekPlan(await adminCall('admin.accounts.resetWeekPreview', { target, week }), week);
    if (!session.authenticated || preview || detail?.account?.gameId !== gameId) return;
    if (!plan.canReset || !plan.hasChanges) { notice = plan.reason || 'There is no recorded work to reset for this week.'; return; }
    clearWeekResetReview();
    const name = account.teamName || leagueIdFor(account);
    resetWeekDialog = dialogForm('Reset ' + plan.label, '<p>Account: <strong>' + esc(name) + '</strong><br>' + esc(leagueIdFor(account)) + '</p><div class="week-reset-summary"><h3>Work affected by this reset</h3><ul>' +
      plan.affectedWeeks.map(item => '<li><strong>' + esc(item.label) + '</strong><p>' + esc(item.summary) + '</p></li>').join('') + '</ul><h3>Preserved</h3><ul>' + plan.preserved.map(item => '<li>' + esc(item) + '</li>').join('') +
      '</ul></div><p class="warning-note">The server must create and verify a private backup before changing this account. Confirm only after reviewing the affected work above.</p>', 'Reset ' + plan.label, async () => {
        rememberResult(await adminCall('admin.accounts.resetWeek', { target, week, confirmation: plan.confirmation }));
        preview = false; detailTab = 'overview'; playerId = null; seasonGameId = null;
        for (const key of Object.keys(seasonView)) delete seasonView[key];
        await loadSection('account', { force: true });
        notice = plan.label + ' reset. The account can repeat its assignment when that week is unlocked.';
      }, { pending: 'Resetting weekly progress…', expected: plan.confirmation, destructive: true, validate: () => {
        if (!session.authenticated || preview || detail?.account?.gameId !== target.gameId || detail.account.accountVersion !== target.expectedVersion || detail.account.recordVersion !== target.expectedRecordVersion)
          throw new Error('This account changed after the preview. Close this dialog, refresh and review the reset again.');
      } });
  }, '', 'Checking affected weeks…');
}
function seasonInspection(league, savedSeason, performance = false) {
  const season = savedSeason || league?.season;
  if (!season || !league) return '<section class="panel"><h2>Current season</h2><p>No current-season results have been saved.</p><p class="table-note">Inspection does not start or advance simulations. The student must choose Simulate First 5 Games to start the season.</p></section>';
  const projected = { ...league, season };
  const banner = '<div class="inspection-banner">Saved season · Read only. Viewing results and comparisons never advances games or changes a decision.</div>';
  if (performance) {
    const original = season.originalDecision || (season.decision?.confirmed && season.decision);
    const active = season.activeDecision || original;
    const revised = active && original && ["starterId", "reserveId", "statisticId", "adjustment", "updatedAt"]
      .some(key => active[key] !== original[key]);
    const assignment = playingTimeSnapshot(original || season.decision, original && "Week 3 · Original confirmation");
    const currentPlan = revised ? playingTimeSnapshot(active, "Current confirmed plan") : "";
    const draft = original && season.decision?.confirmed === false ? playingTimeSnapshot(season.decision, "Latest draft") : "";
    return banner + assignment + currentPlan + draft + seasonPresentation(renderSeasonAnalysis(projected, seasonView, { readOnly: true }));
  }
  const current = currentResults(projected);
  return banner + seasonPresentation(renderSeasonHome(current) + renderSeasonResults(current, seasonGameId));
}
function inspectTraining(league,record) {
  if (!trainingView.broadcast)
    return seasonPresentation(renderTrainingRoom(league,trainingView,{readOnly:true,blocked:busy,completedWeeks:record.progression?.completedWeeks}));
  return button("← Back to Training Room","data-return-training","small") + seasonPresentation(renderCoach(
    trainingView.broadcast,trainingView.fixture,{readOnly:true,completedWeeks:record.progression?.completedWeeks}));
}
function inspectTickets(league,record) {
  if (!ticketView.broadcast)
    return seasonPresentation(renderTicketOffice(league,ticketView,{readOnly:true,blocked:busy,completedWeeks:record.progression?.completedWeeks}));
  return button("← Back to Ticket Office","data-return-tickets","small") + seasonPresentation(renderCoach(
    ticketView.broadcast,ticketView.fixture,{readOnly:true,completedWeeks:record.progression?.completedWeeks}));
}
function inspectPlan(league,record) {
  if (!planView.broadcast)
    return seasonPresentation(renderGamePlan(league,planView,{readOnly:true,blocked:busy,completedWeeks:record.progression?.completedWeeks}));
  return button("← Back to Game Plan","data-return-plan","small") + seasonPresentation(renderCoach(
    planView.broadcast,planView.fixture,{readOnly:true,completedWeeks:record.progression?.completedWeeks}));
}
function inspectFacility(league,record) {
  if (!facilityView.broadcast)
    return seasonPresentation(renderFacility(league,facilityView,{readOnly:true,blocked:busy,completedWeeks:record.progression?.completedWeeks}));
  return button("← Back to practice","data-return-practice","small") + seasonPresentation(renderCoach(
    facilityView.broadcast,fixtureView(),{readOnly:true,completedWeeks:record.progression?.completedWeeks,
      preview:facilityView.broadcast.preview,drills:league.practice.proposals.map(p=>p.drill)}));
}
function fixtureView() { return facilityView.fixture || (facilityView.fixture={}); }
function seasonPresentation(content) { return '<div class="admin-season-view management-shell">' + content.replace(/<main\b/g, '<div').replaceAll('</main>', '</div>') + '</div>'; }
function playingTimeSnapshot(decision, title) {
  if (!decision) return '<section class="panel"><h2>Week 3 · Who Deserves More Playing Time?</h2><p>No playing-time draft has been saved.</p></section>';
  const snapshot = decision.snapshot || {}, adjustment = { more: 'Give the reserve more playing time', same: 'Maintain the current distribution', less: 'Give the reserve less playing time' }[decision.adjustment] || 'Not selected';
  const participant = (value, fallback) => value?.name || value?.player?.name || fallback || 'Not selected';
  const statistic = snapshot.statistic?.label || snapshot.statistic?.statistic || decision.statisticId || 'Not selected';
  const comparison = snapshot.comparison || {};
  const summary = (value) => value ? '<dl class="detail-grid">' + [['Observations', value.n],
    ...(snapshot.statistic?.kind === 'rate' || value.rate ?
      [['Pooled rate', value.rate?.display], ['Calculation', value.rate?.formula]] : [['Total', value.total]]),
    ['Average', value.average], ['Highest', value.highest], ['Lowest', value.lowest], ['Range', value.range], ['Sample standard deviation', value.sampleSD]].map(([key, total]) => '<div><dt>' + esc(key) + '</dt><dd>' + esc(total == null ? 'Unavailable' : typeof total === 'number' ? Number(total.toFixed(3)) : total) + '</dd></div>').join('') + '</dl>' : '<p>Statistical snapshot unavailable.</p>';
  return '<section class="panel"><div class="panel-heading"><h2>' + esc(title || 'Week 3 · Who Deserves More Playing Time?') + '</h2>' + badge(decision.confirmed ? 'confirmed' : 'draft') + '</div><p>' + (decision.confirmed ? 'Confirmed decision' : 'Saved draft') + ' · ' + esc(adjustment) + '</p><p>Supporting statistic: ' + esc(statistic) + '</p><div class="report-columns"><div><h3>Starter · ' + esc(participant(snapshot.starter, decision.starterId)) + '</h3>' + summary(comparison.starter || snapshot.starter?.analysis) + '</div><div><h3>Reserve · ' + esc(participant(snapshot.reserve, decision.reserveId)) + '</h3>' + summary(comparison.reserve || snapshot.reserve?.analysis) + '</div></div>' + (decision.usageAdjustment ? '<p class="table-note">Adjustments apply only to games started under that plan when the players keep their roles.</p>' : '') + '<p class="table-note">Saved ' + esc(localDate(decision.updatedAt)) + '. This review records no grade or recommended choice.</p></section>';
}
function lineupProgress(league, savedLineup) {
  if (!league && !savedLineup) return unavailable("No league has been initialized. Inspection does not initialize it.");
  const lineup = savedLineup || league?.lineup || {}, choices = lineup.decisions || [], slots = league?.lineupConfig?.slots || [];
  const findPlayer = id => league?.roster?.find(player => player.id === id)?.name || id || "Unfilled";
  const snapshot = value => value ? '<strong>' + esc(value.name) + '</strong><p>' + esc(value.formula || value.display || "Unavailable") + '</p>' + (value.statistics ? '<small>' + Object.entries(value.statistics).map(([key, total]) => esc(key) + ': ' + esc(total ?? "Unavailable")).join(' · ') + '</small>' : '') : 'Unavailable';
  return '<section class="panel"><div class="panel-heading"><h2>Week 2 · Starting decisions</h2>' + badge(lineup.confirmed ? "active" : "locked") + '</div><p>' + choices.length + ' of 3 starting decisions completed · ' + (lineup.confirmed ? 'Lineup confirmed' : 'Lineup not confirmed') + '</p>' + (lineup.updatedAt ? '<p class="table-note">Saved ' + esc(localDate(lineup.updatedAt)) + '</p>' : '') + '<div class="lineup-decisions">' + choices.map((choice, index) => '<article class="lineup-decision"><h3>' + (index + 1) + '. ' + esc(slots.find(slot => slot.id === choice.slotId)?.label || choice.slotId) + '</h3><p>' + esc(choice.rateLabel || choice.rateId) + '</p><div class="report-columns"><div><h4>Selected starter</h4>' + snapshot(choice.starter) + '</div><div><h4>Alternative considered</h4>' + snapshot(choice.alternative) + '</div></div><p class="table-note">Recorded ' + esc(localDate(choice.recordedAt)) + '</p></article>').join('') + '</div>' + (!choices.length ? '<p class="table-note">No starting decisions have been saved.</p>' : '') + '<h3 class="lineup-heading">' + (lineup.confirmed ? 'Confirmed lineup' : 'Current lineup') + '</h3><div class="table-wrap"><table class="admin-table"><thead><tr><th>Role</th><th>Starter</th><th>Selected by</th></tr></thead><tbody>' + (lineup.assignments || []).map(assignment => '<tr><td>' + esc(slots.find(slot => slot.id === assignment.slotId)?.label || assignment.slotId) + '</td><td>' + esc(findPlayer(assignment.playerId)) + '</td><td>' + (assignment.source === 'student' ? 'Student' : 'Automatically assigned') + '</td></tr>').join('') + '</tbody></table></div>' + (lineup.unfilledSlotIds?.length ? '<p class="table-note">Unfilled roles: ' + esc(lineup.unfilledSlotIds.join(', ')) + '. Saved choices are retained.</p>' : '') + '</section>';
}

function studentPreview(record) {
  const league = record.league, org = record.organization, draft = record.teamDraft || {}, stage = record.stage || (org ? "team-home" : record.sport ? "team-creation" : "sport-selection");
  const teamName = org ? org.homeCity + " " + org.nickname : "Your organization";
  const intro = '<div class="page-intro"><div class="account-brand">' + (org ? '<div class="account-logo" data-preview-logo></div>' : '') + '<div><h2>' + esc(teamName) + '</h2><p>' + esc(league?.sportLabel || record.sport || "Sports Analytics") + '</p></div></div>' + button("Exit student view", "data-preview") + '</div><div class="inspection-banner" role="status"><strong>Instructor preview · Read only</strong><br>This view cannot save setup, sign players, simulate games or change the student’s progress.</div>';
  const footer = '<p class="table-note">Names, interviews, statistics and scouting reports are fictional. Photographs courtesy of SMWC Athletics.</p>';
  if (stage === "sport-selection") return intro + '<section class="panel"><h2>Choose your sport</h2><p>A sport has not been selected.</p><div class="action-row">' + SPORTS.map(sport => '<span class="badge">' + esc(sportLabel(sport)) + '</span>').join('') + '</div><p class="table-note">Sport selection is available to the student. Setup controls are unavailable in this read-only preview.</p></section>';
  if (stage === "team-creation") return intro + '<section class="panel"><h2>Create your team</h2><dl class="detail-grid">' + [["Home city", draft.homeCity || "Not entered"], ["Nickname", draft.nickname || "Not entered"], ["Primary color", draft.primaryColor || "Not selected"], ["Secondary color", draft.secondaryColor || "Not selected"]].map(([key, value]) => '<div><dt>' + key + '</dt><dd>' + esc(value) + '</dd></div>').join('') + '</dl><p class="table-note">Team setup is in progress. This preview does not create a team or save draft changes.</p></section>';
  if (!league) return intro + '<section class="panel"><h2>Your team</h2><p>The fictional league has not been initialized.</p><p class="table-note">Read-only inspection does not initialize a league or advance progress.</p></section>';
  const studentFeatures = featuresForProgress(league, record.features || {}, record.progression);
  const current = studentFeatures.coachesPoll || studentFeatures.gameDay ? currentResults(league) : { ...league, poll: undefined };
  const recruitingFinished = league.complete === true && studentFeatures?.startingLineup === true;
  const pages = [
    ['overview', 'Team home'], ['roster', 'Roster'], ['team-stats', 'Team stats', 'teamStats'],
    ['recruiting', 'Recruiting', 'recruiting'], ['lineup', 'Starting lineup', 'startingLineup'],
    ...(league.season ? [['opening-five', 'Opening Five', 'currentSeason']] : []),
    ['season', 'Results', 'currentSeason'], ['performance', 'Performance', 'performanceAnalysis'],
    ['press-row', 'Press Row', 'currentSeason'], ['playing-time', 'Playing-time decision', 'playingTime'],
    ['board-report', 'Board Report', 'boardReports'], ['board-meeting-2', 'Week 8 report', 'boardFollowUp'], ['coaches-poll', 'Coaches Poll', studentFeatures.gameDay ? 'gameDay' : 'coachesPoll'], ['game-day', 'Game Day', 'gameDay'], ['coach', 'Week 7 coaching', 'coach'], ['facility','Practice Facility','practiceFacility'], ['game-plan','Game Plan','gamePlan'], ['ticket-office','Ticket Office','ticketOffice'], ['board-meeting-3','Week 12 report','boardThird'], ['training-room','Training Room','trainingRoom'], ['playoffs','Bracket Challenge','playoffs'], ['offseason','Offseason','offseason'], ['board-final','Final Board Meeting','boardFinal']
  ].filter(([key]) => !recruitingFinished || key !== 'recruiting');
  const canOpen = ([, , feature]) => !feature || (feature === 'recruiting' ? studentFeatures[feature] !== false : studentFeatures[feature] === true);
  const active = pages.find(([key]) => key === detailTab) || pages[0];
  const page = active[0], locked = !canOpen(active);
  const tabs = '<nav class="detail-tabs" aria-label="Student game sections">' + pages.filter(canOpen).map(([key, label]) =>
    '<button type="button" data-detail-tab="' + key + '" class="' + (page === key ? 'is-current' : '') + '">' + label + '</button>'
  ).join('') + '</nav>';
  let content;
  if (locked) content = '<section class="panel"><h2>Unlocks later in the semester</h2><p>This section is currently locked.</p></section>';
  else if (page === "press-row") content = seasonPresentation(renderPressRow(current, pressRowView));
  else if (page === "offseason" && league.offseason) content = '<div data-offseason-inspection></div>';
  else if (page === "playoffs" && league.playoffs) content = '<div data-bracket-inspection></div>';
  else if (page === "training-room" && league.trainingRoom) content = inspectTraining(league,record);
  else if (page === "ticket-office" && league.ticketOffice) content = inspectTickets(league,record);
  else if (page === "game-plan" && league.gamePlan) content = inspectPlan(league,record);
  else if (page === "facility" && league.practice) content = inspectFacility(league,record);
  else if (page === "coach") content = seasonPresentation(renderCoach(league.coach, coachView, { readOnly: true, preview: league.simulation, completedWeeks:record.progression?.completedWeeks }));
  else if (page === "game-day") content = seasonPresentation(renderGameDay(league, dayView, { readOnly: true, completedWeeks: record.progression?.completedWeeks }));
  else if (page === "coaches-poll") content = seasonPresentation(renderPoll(league, pollView, { readOnly: true, completedWeeks: record.progression?.completedWeeks }));
  else if (meetingId(page)) content = meetingInspection(league.boardReports);
  else if (page === "lineup") content = lineupProgress(league);
  else if (page === "opening-five") content = seasonPresentation(renderOpeningFive(league, seasonView, { completedWeeks: record.progression?.completedWeeks }));
  else if (page === "season") content = seasonPresentation(renderSeasonResults(current, seasonGameId));
  else if (page === "performance" || page === "playing-time") content = seasonPresentation(renderSeasonAnalysis(league, seasonView, { completedWeeks: record.progression?.completedWeeks, assignment: page === "playing-time", readOnly: true }));
  else if (playerId && ["roster", "recruiting"].includes(page)) {
    const player = (page === "roster" ? league.roster : league.candidates).find(item => item.id === playerId);
    content = player ? studentPlayer(player, current, studentFeatures, page === "recruiting") : unavailable("Player not found in this view.");
  } else if (["roster", "recruiting", "team-stats"].includes(page)) {
    const board = page === "recruiting" ? "recruiting" : "roster", players = board === "roster" ? league.roster : league.candidates, state = previewBoards[board];
    const columns = [{ key: "number", label: "Number" }, { key: "name", label: "Player" }, { key: "position", label: "Position" }, { key: "age", label: "Age" }, ...league.config.rosterColumns, { key: "salary", label: board === "roster" ? "Salary" : "Signing cost" }];
    const roles = [...new Set(players.map(player => player.position))];
    const filters = '<div class="table-toolbar"><label class="field">Position<select data-preview-position="' + board + '">' + selectOptions(roles, state.position, "All positions") + '</select></label><label class="field">Sort by<select data-preview-sort="' + board + '"><option value="">Original order</option>' + columns.map(column => '<option value="' + esc(column.key) + '"' + (state.sortKey === column.key ? ' selected' : '') + '>' + esc(column.label) + '</option>').join('') + '</select></label>' + button(state.direction === 'asc' ? 'Ascending ↑' : 'Descending ↓', 'data-preview-direction="' + board + '"') + '</div>';
    const filtered = filterAndSortPlayers(players, state);
    const needs = board !== "recruiting" ? "" : league.complete ? recruitingFinances(league) :
      '<p class="table-note">' + esc(money(league.budget, league.config.currency) + " left · " + rosterOpenings(league)) + '</p>';
    content = needs + filters + inspectedPlayers(filtered, league) + (board === 'recruiting' ? '<p class="table-note">Signing and shortlist changes are unavailable in read-only preview. Current shortlist: ' + esc(league.candidates.filter(player => league.shortlistIds.includes(player.id)).map(player => player.name).join(', ') || 'None') + '</p>' : '');
  } else {
    const last = league.lastSeasonRecord;
    const week1Open = studentFeatures?.recruiting !== false;
    const week2Open = studentFeatures?.startingLineup === true;
    const week1Done = league.complete === true, week2Done = record.progression?.completedWeeks?.week2 ?? (league.lineup?.confirmed === true);
    const week3Done = record.progression?.completedWeeks?.week3 ?? league.season?.originalDecision?.confirmed ?? (league.season?.decision?.confirmed === true);
    const week4Done = record.progression?.completedWeeks?.week4 ?? !!league.boardReports?.meeting1?.confirmed;
    const week5Done = record.progression?.completedWeeks?.week5 === true;
    const week5Open = week1Done && week2Done && week3Done && week4Done && studentFeatures.coachesPoll === true;
    const week4Open = week1Done && week2Done && week3Done && studentFeatures.boardReports === true;
    const week3Open = week1Done && week2Done && studentFeatures.currentSeason === true;
    const week2Unlocked = record.progression?.unlockedWeeks?.week2 ?? record.weeks?.week2 ?? (record.features?.startingLineup === true);
    const unlockedWeeks = record.progression?.unlockedWeeks || record.weeks || { week2: week2Unlocked };
    const currentWeek = record.progression ? record.progression.currentWeek :
      !week1Done ? 'week1' : !week2Done ? 'week2' : !week3Done ? 'week3' : !week4Done ? 'week4' : !week5Done ? 'week5' : null;
    const currentNumber = Number(currentWeek?.replace('week', ''));
    const laterNumber = Object.entries(unlockedWeeks).filter(([key, open]) => open && Number(key.replace('week', '')) > currentNumber).map(([key]) => Number(key.replace('week', ''))).sort((a, b) => a - b)[0];
    const behind = currentNumber > 0 && laterNumber !== undefined;
    const catchUp = currentNumber === 1 ? (week1Open ? 'Complete Week 1 recruiting to catch up.' : 'Ask your instructor to reopen Week 1 so you can finish recruiting.') : (unlockedWeeks[currentWeek] === false ? 'Ask your instructor to reopen Week ' + currentNumber + ' so you can finish it.' : currentNumber === 2 ? 'Confirm and save your starting lineup to finish Week 2.' : 'Finish your current assignment before moving on.');
    const notice = behind ? '<section class="panel assignment-notice" role="status"><p class="table-note">ASSIGNMENT PROGRESS</p><h2>YOU’RE BEHIND ON ASSIGNMENTS</h2><p>Week ' + laterNumber + ' is open, but Week ' + currentNumber + ' is unfinished. ' + catchUp + '</p></section>' : '';
    let assignment;
    if (!week1Done && week1Open) assignment = '<section class="panel preview-assignment" data-week-assignment="week1"><p class="table-note">Week 1</p><h2>Build your next roster</h2><h3>Open roster spots</h3><p>' + esc(rosterOpenings(league)) + '</p>' + button('View recruiting board', 'data-detail-tab="recruiting"') + '</section>';
    else if (week1Done && week2Open && !week2Done) assignment = '<section class="panel preview-assignment" data-week-assignment="week2"><p class="table-note">Week 2 · Overrated?</p><h2>Choose your starters</h2><p>' + (league.lineup?.decisions?.length || 0) + ' of 3 starting decisions completed. Confirm and save the lineup to finish Week 2.</p>' + button('Manage starting lineup', 'data-detail-tab="lineup"') + '</section>';
    else if (week3Open && !league.season && !week3Done) assignment = '<section class="panel preview-assignment" data-week-assignment="week3"><p class="table-note">Week 3 · Boom or Bust?</p><h2>Start your season</h2><p>Review the starting lineup before simulating the first five games.</p>' + button('View season opener', 'data-detail-tab="playing-time"') + '</section>';
    else if (week3Open && !week3Done) assignment = '<section class="panel preview-assignment" data-week-assignment="week3"><p class="table-note">Week 3 · Boom or Bust?</p><h2>Who Deserves More Playing Time?</h2><p>Compare a starter and a reserve across your opening five games, then confirm one playing-time decision.</p>' + button('Review playing time', 'data-detail-tab="playing-time"') + '</section>';
    else if (week4Open && !week4Done) assignment = '<section class="panel preview-assignment" data-week-assignment="week4"><p class="table-note">Week 4 · The Board Meeting</p><h2>Prepare Your Board Report</h2><p>Choose evidence for one signing, one starter comparison and your playing-time decision. Complete all three sections, then confirm your report to finish Week 4.</p>' + button('View Board Report', 'data-detail-tab="board-report"') + '</section>';
    else if (week5Open && !week5Done) assignment = '<section class="panel preview-assignment" data-week-assignment="week5"><p class="table-note">Week 5 · Who’s Number One?</p><h2>If everybody played tomorrow, who would you pick to win?</h2><p>' +
      (league.poll ? '' : 'The student must choose Simulate 2 Games before voting. ') + 'Rank all five teams, choose one piece of evidence for your No. 1 and submit your ballot.</p>' + button('View Coaches Poll', 'data-detail-tab="coaches-poll"') + '</section>';
    else if (studentFeatures.offseason && currentWeek === 'week15') assignment = '<section class="panel preview-assignment" data-week-assignment="week15"><h2>Is It Worth It?</h2>' + button('Offseason','data-detail-tab="offseason"') + '</section>';
    else if (studentFeatures.playoffs && currentWeek === 'week14') assignment = '<section class="panel preview-assignment" data-week-assignment="week14"><h2>Can We Make the Playoffs?</h2>' + button('Bracket Challenge','data-detail-tab="playoffs"') + '</section>';
    else if (studentFeatures.trainingRoom && currentWeek === 'week13') assignment = '<section class="panel preview-assignment" data-week-assignment="week13"><h2>Running on Empty</h2>' + button('Training Room','data-detail-tab="training-room"') + '</section>';
    else if (studentFeatures.boardThird && currentWeek === 'week12') assignment = '<section class="panel preview-assignment" data-week-assignment="week12"><h2>The Third Board Meeting</h2>' + button('View report','data-detail-tab="board-meeting-3"') + '</section>';
    else if (studentFeatures.ticketOffice && currentWeek === 'week11') assignment = '<section class="panel preview-assignment" data-week-assignment="week11"><h2>Fill the Seats</h2>' + button('Ticket Office','data-detail-tab="ticket-office"') + '</section>';
    else if (studentFeatures.gamePlan && currentWeek === 'week10') assignment = '<section class="panel preview-assignment" data-week-assignment="week10"><h2>Pick Your Poison</h2>' + button('Game Plan','data-detail-tab="game-plan"') + '</section>';
    else if (studentFeatures.practiceFacility && currentWeek === 'week9') assignment = '<section class="panel preview-assignment" data-week-assignment="week9"><h2>Did It Actually Work?</h2>' + button('Practice Facility','data-detail-tab="facility"') + '</section>';
    else if (studentFeatures.boardFollowUp && currentWeek === 'week8') assignment = '<section class="panel preview-assignment" data-week-assignment="week8"><h2>Board Meeting 2</h2>' + button('View report', 'data-detail-tab="board-meeting-2"') + '</section>';
    else if (studentFeatures.coach && currentWeek === 'week7') assignment = '<section class="panel preview-assignment" data-week-assignment="week7"><p>Week 7 · Game Day</p><h2>Do You Play It Safe?</h2>' + button('View game', 'data-detail-tab="coach"') + '</section>';
    else if (studentFeatures.gameDay && currentWeek === 'week6') assignment = '<section class="panel preview-assignment" data-week-assignment="week6"><p class="table-note">Week 6 · Game Day</p><h2>Can You Beat the Experts?</h2>' + button('Open Game Day', 'data-detail-tab="game-day"') + '</section>';
    else assignment = '<section class="panel" role="status"><h2>' + (behind ? 'Assignment waiting' : week1Done ? 'You’re up to date' : 'Your team is ready') + '</h2><p>' + (!week1Done && !week1Open && week2Open ? 'Ask your instructor to reopen Week 1 so you can finish recruiting.' : !behind && week1Done && week2Open && week2Done ? 'All currently available assignments are complete.' : 'Your next assignment will appear here when it opens.') + '</p></section>';
    content = week3Open && league.season ? notice + seasonPresentation(renderSeasonHome(current, assignment)) : notice + assignment + '<section class="panel"><h2>Team overview</h2><dl class="detail-grid">' + [["Last season", last.wins + "–" + last.losses + (last.draws != null ? "–" + last.draws : "")], ["Roster", league.roster.length + " / " + league.totalSpots], ...(!week1Done ? [["Recruiting funds", money(league.budget, league.config.currency)]] : []), ["Existing annual payroll", money(league.payroll, league.config.currency)]].map(([key, value]) => '<div><dt>' + key + '</dt><dd>' + esc(value) + '</dd></div>').join('') + '</dl>' + button('View your roster', 'data-detail-tab="roster"') + '</section>';
  }
  return intro + tabs + content + footer;
}
function recruitingFinances(league) {
  const entries = [["Original recruiting budget", league.startingBudget],
    ["Total recruiting expenditures", league.startingBudget - league.budget], ["Unspent recruiting funds", league.budget]];
  return '<section class="panel"><h2>Recruiting history</h2><dl class="detail-grid">' +
    entries.map(([label, value]) => '<div><dt>' + label + '</dt><dd>' +
      (Number.isFinite(value) ? esc(money(value, league.config.currency)) : 'Unavailable') + '</dd></div>').join('') + '</dl></section>';
}
function studentPlayer(player, league, features, recruit) {
  const tabs = [["overview", "Overview"], ["statistics", "Statistics"], ["scouting", "Scouting report"], ["game-log", "Game log"], ["advanced", "Advanced analytics"]];
  const active = tabs.some(([key]) => key === previewPlayerTab) ? previewPlayerTab : 'overview';
  const lockedFeature = { 'game-log': 'gameLog', advanced: 'advancedAnalytics' }[active];
  const header = '<section class="panel">' + button('← Back to list', 'data-back-players', 'link') + '<div class="player-card"><canvas width="300" height="375" data-player-id="' + esc(player.id) + '" aria-label="Fictional player ' + esc(player.name) + '"></canvas><div><h2>' + esc(player.name) + '</h2><p>' + esc(player.positionLabel + " · Age " + player.age + " · " + heightLabel(player.heightIn)) + '</p><p>' + esc(money(player.salary, league.config.currency)) + ' annual salary</p></div></div><nav class="detail-tabs" aria-label="Player profile sections">' + tabs.filter(([key]) => { const feature = { 'game-log': 'gameLog', advanced: 'advancedAnalytics' }[key]; return !feature || features[feature] === true; }).map(([key, label]) => { const feature = { 'game-log': 'gameLog', advanced: 'advancedAnalytics' }[key], locked = feature && features[feature] !== true; return '<button type="button" data-preview-player-tab="' + key + '" class="' + (active === key ? 'is-current' : '') + '"' + (locked ? ' title="Unlocks later in the semester" aria-label="' + label + ' · Unlocks later in the semester"' : '') + '>' + label + (locked ? ' 🔒' : '') + '</button>'; }).join('') + '</nav>';
  let content;
  if (lockedFeature && features[lockedFeature] !== true) content = '<h3>Unlocks later in the semester</h3><p>This section is currently locked.</p>';
  else if (active === 'scouting') {
    const report = player.report, questions = report.interviews || [], question = questions.find(item => item.id === previewQuestion) || questions[0];
    content = '<div class="report-columns"><div><h3>Strengths</h3>' + report.strengths.map(note => '<p>' + esc(note) + '</p>').join('') + '</div><div><h3>Concerns</h3>' + report.concerns.map(note => '<p>' + esc(note) + '</p>').join('') + '</div></div><blockquote class="report-quote">' + esc(report.coach) + '</blockquote><p>' + esc(report.availability.played + ' / ' + report.availability.total + ' games · ' + report.availability.note) + '</p>' + (recruit && question ? '<label class="field">Interview question<select data-preview-question>' + questions.map(item => '<option value="' + esc(item.id) + '"' + (item.id === question.id ? ' selected' : '') + '>' + esc(item.question) + '</option>').join('') + '</select></label><h3>' + esc(question.question) + '</h3><p>' + esc(question.answer) + '</p>' : '');
  } else if (active === 'game-log' && features.currentSeason === true && league.season) content = seasonPresentation(renderPlayerSeason(league, player.id));
  else if (active === 'game-log') content = '<h3>Season history</h3><p>Last season: ' + esc(player.stats.gp) + ' games played.</p><p>Detailed game-by-game logs have not been added to this milestone.</p>';
  else if (active === 'advanced') content = '<h3>Advanced analytics</h3><p>Your instructor has enabled this section. Analytical tools will be introduced in a later milestone.</p>';
  else content = (active === 'overview' ? '<h3>Player details</h3><p>' + esc(player.weightLb + ' lb · ' + player.experience + ' years experience · ' + player.contractYears + ' contract years') + '</p>' : '') + '<h3>Last season</h3><dl class="detail-grid">' + league.config.statColumns.map(column => '<div><dt>' + esc(column.label) + '</dt><dd>' + esc(statValue(player, column, league.config.currency)) + '</dd></div>').join('') + '</dl>';
  const impact = player.signingPreview?.usesDiscretionary ? "Uses the additional spot." : "Fills a required position.";
  const signing = recruit ? '<p>' + esc(player.recruitable ? impact : player.signingBlockReason || "Unavailable") + '</p>' : "";
  return header + signing + content + '</section>';
}
function inspectedPlayers(players, league) {
  const columns = league.config.rosterColumns;
  return '<section class="panel"><h2>' + (detailTab === "roster" ? "Current roster" : detailTab === "team-stats" ? "Last season · Team stats" : "Recruiting pool") + '</h2><div class="table-wrap"><table class="admin-table"><thead><tr><th>Player</th><th>Position</th><th>Age</th>' + columns.map(column => '<th>' + esc(column.label) + '</th>').join("") + '<th>' + (detailTab === "recruiting" ? "Signing cost" : "Salary") + '</th></tr></thead><tbody>' + players.map(player => '<tr><td><button type="button" class="account-link" data-player="' + esc(player.id) + '">' + esc(player.number + " · " + player.name) + '</button></td><td>' + esc(player.position) + '</td><td>' + player.age + '</td>' + columns.map(column => '<td>' + esc(statValue(player, column, league.config.currency)) + '</td>').join("") + '<td>' + esc(money(player.salary, league.config.currency)) + '</td></tr>').join("") + '</tbody></table></div></section>';
}
function inspectedPlayer(player, league) {
  const report = player.report;
  return '<section class="panel">' + button("← Back to list", "data-back-players", "link") + '<div class="player-card"><canvas width="300" height="375" data-player-id="' + esc(player.id) + '" aria-label="Fictional player ' + esc(player.name) + '"></canvas><div><h2>' + esc(player.name) + '</h2><p>' + esc(player.positionLabel + " · Age " + player.age + " · " + heightLabel(player.heightIn)) + '</p><p>' + esc(money(player.salary, league.config.currency)) + ' annual salary</p><dl class="detail-grid">' + league.config.statColumns.map(column => '<div><dt>' + esc(column.label) + '</dt><dd>' + esc(statValue(player, column, league.config.currency)) + '</dd></div>').join("") + '</dl></div></div><div class="report-columns"><div><h3>Strengths</h3>' + report.strengths.map(note => '<p>' + esc(note) + '</p>').join("") + '</div><div><h3>Concerns</h3>' + report.concerns.map(note => '<p>' + esc(note) + '</p>').join("") + '</div></div><blockquote class="report-quote">' + esc(report.coach) + '</blockquote><p>' + esc(report.availability.played + " / " + report.availability.total + " games · " + report.availability.note) + '</p>' + (report.interviews || []).map(item => '<h3>' + esc(item.question) + '</h3><p>' + esc(item.answer) + '</p>').join("") + '<p class="table-note">Names, interviews, statistics and scouting reports are fictional. Photographs courtesy of SMWC Athletics.</p></section>' + ((detail?.progress?.season || league.season) ? seasonPresentation(renderPlayerSeason({ ...league, season: detail?.progress?.season || league.season }, player.id)) : '');
}

function invalidateReads() {
  readEpoch++; readCache.clear(); pendingReads.clear();
}
function queueRequest(operation) {
  const request = requestQueue.catch(() => {}).then(operation);
  requestQueue = request.catch(() => {});
  return request;
}
const WRITE_ACTIONS = new Set(["admin.accounts.resetWeek", "admin.accounts.create", "admin.accounts.change", "admin.accounts.rename", "admin.accounts.changeLeagueId", "admin.controls.set", "admin.backups.create"]);
async function adminCall(action, fields = {}) {
  const write = WRITE_ACTIONS.has(action);
  if (write) invalidateReads();
  try { const data = await queueRequest(() => session.call(action, fields)); lastVerifiedAt = Date.now(); return data; }
  finally { if (write) invalidateReads(); }
}
function verifyActivity() {
  if (!session.authenticated || busy || session.hasPending || pendingVerification || Date.now() - lastVerifiedAt < READ_TTL) return;
  lastVerifiedAt = Date.now();
  const verification = queueRequest(() => session.verify());
  pendingVerification = verification;
  void verification.catch(readFailure).finally(() => { if (pendingVerification === verification) pendingVerification = null; });
}
function readKey(next = section) {
  if (next === "account") return "account:" + inspectedGameId;
  if (next === "activity") return "activity:" + JSON.stringify(activityFilter);
  return next;
}
function applySectionData(next, data) {
  if (Number.isSafeInteger(data.adminVersion)) adminVersion = Math.max(adminVersion, data.adminVersion);
  if (next === "dashboard") { overview = data; if (!accounts.length || data.accounts?.length === data.summary?.total) accounts = data.accounts || []; }
  else if (next === "accounts") { accounts = data.accounts; accountCursor = null; }
  else if (next === "activity") { activity = data.activity || []; activityCursor = data.nextCursor; activityMeta = data; }
  else if (next === "controls") { controls = data.controls; accounts = data.accounts; }
  else if (next === "backups") backups = data.backups;
  else if (next === "account") { clearWeekResetReview(); pollView = {}; dayView = {}; coachView = {}; facilityView = {}; planView = {}; ticketView = {}; trainingView = {}; meetingView = {}; detail = data; rememberResult({ accounts: [data.account] }); }
  if (next === "accounts" || next === "controls" || next === "dashboard" && data.accounts?.length === data.summary?.total) {
    const present = new Set(accounts.map(account => account.gameId));
    issued = issued.filter(item => present.has(item.gameId));
    for (const id of issuanceVisible) if (!present.has(id)) issuanceVisible.delete(id);
    for (const id of selected) if (!present.has(id)) selected.delete(id);
    if (!present.has(activityFilter.gameId)) activityFilter.gameId = "";
  }
}
async function fetchAllAccounts() {
  const all = []; let cursor = null, version;
  do { const data = await adminCall("admin.accounts.list", { limit: 50, ...(cursor ? { cursor } : {}) }); all.push(...data.accounts); cursor = data.nextCursor; version = data.adminVersion; } while (cursor);
  return { accounts: all, adminVersion: version };
}
async function fetchSection(next, gameId, filters, force) {
  if (next === "dashboard") return adminCall("admin.dashboard.overview");
  if (next === "accounts") return fetchAllAccounts();
  if (next === "activity") return adminCall("admin.activity.list", { ...activityRequest(filters), limit: 200 });
  if (next === "controls") {
    const result = await adminCall("admin.controls.get"), cached = readCache.get("accounts");
    const accountData = !force && cached && Date.now() - cached.fetchedAt < READ_TTL ? cached.value : Array.isArray(result.accounts) && !result.nextCursor ? { accounts: result.accounts, adminVersion: result.adminVersion } : await fetchAllAccounts();
    return { controls: result, accounts: accountData.accounts, adminVersion: accountData.adminVersion };
  }
  if (next === "backups") {
    const all = []; let cursor = null, version;
    do { const data = await adminCall("admin.backups.list", { limit: 50, ...(cursor ? { cursor } : {}) }); all.push(...data.backups); version = data.adminVersion; cursor = data.nextCursor; } while (cursor);
    return { backups: all, adminVersion: version };
  }
  if (next === "account") return adminCall("admin.accounts.detail", { gameId });
  return {};
}
async function loadOverview() {
  detail = null; inspectedGameId = null;
  await loadSection("dashboard", { force: true });
}
async function loadSection(next = section, { force = false } = {}) {
  section = next;
  const key = readKey(next), epoch = readEpoch, cached = readCache.get(key);
  if (cached) applySectionData(next, cached.value);
  if (next === "settings" || !force && cached && Date.now() - cached.fetchedAt < READ_TTL) { render(); return; }
  let pending = pendingReads.get(key);
  if (!pending) {
    const filters = { ...activityFilter }, gameId = inspectedGameId;
    pending = fetchSection(next, gameId, filters, force).then(value => {
      if (epoch === readEpoch && session.authenticated) {
        const fetchedAt = Date.now();
        readCache.set(key, { value, fetchedAt });
        if (next === "controls" || next === "dashboard" && Array.isArray(value.accounts) && value.accounts.length === value.summary?.total) readCache.set("accounts", { value: { accounts: value.accounts, adminVersion: value.adminVersion }, fetchedAt });
      }
      return value;
    });
    pendingReads.set(key, pending);
  }
  render();
  try {
    const data = await pending;
    if (epoch === readEpoch && session.authenticated && section === next && readKey() === key) applySectionData(next, data);
  } catch (error) {
    if (epoch === readEpoch) throw error;
  } finally {
    if (pendingReads.get(key) === pending) pendingReads.delete(key);
    if (epoch === readEpoch && session.authenticated && section === next && readKey() === key) render();
  }
}
function navigate(next) {
  if (busy) return;
  if (next !== "controls") selectedWeeks.clear();
  clearWeekResetReview();
  detail = null; inspectedGameId = null; preview = false; playerId = null; notice = ""; noticeError = false;
  void loadSection(next).catch(readFailure);
}
function readFailure(error) {
  clearWeekResetReview();
  if (!session.authenticated) { loginScreen(error.message); return; }
  notice = error.message || "This view could not be refreshed. Try Refresh again."; noticeError = true; render();
}
function readStatus() {
  const key = readKey(), cached = readCache.get(key);
  // A write can refresh this view before finishing. Announce only the write in that case.
  if (pendingReads.has(key)) return busy ? "" : workingNotice((cached ? "Refreshing " : "Loading ") + title(section).toLowerCase() + "…");
  return cached ? '<p class="read-status">Fetched ' + esc(localDate(new Date(cached.fetchedAt).toISOString())) + ' · Refresh for the latest records</p>' : "";
}
async function perform(operation, success = "", pending = "Saving changes…") {
  if (busy) return;
  busy = true; busyLabel = pending; noticeError = false; notice = ""; render();
  try { await operation(); if (success && !notice) notice = success; }
  catch (error) { clearWeekResetReview(); notice = error.code === "CONFLICT" ? (section === "controls" ? "Access settings or an account changed. Refresh Game Controls and review your selection." : "This account changed since it was displayed. Refresh and review its current state before trying again.") : error.message || "Operation could not be confirmed."; noticeError = true; }
  finally { busy = false; busyLabel = ""; if (!session.authenticated) loginScreen(notice); else render(); }
}
function rememberResult(data) {
  if (Number.isSafeInteger(data.adminVersion)) adminVersion = data.adminVersion;
  if (data.selectedWeeks) selectedWeeks.clear();
  if (data.deletedIds?.length) {
    const deleted = new Set(data.deletedIds);
    accounts = accounts.filter(account => !deleted.has(account.gameId));
    issued = issued.filter(item => !deleted.has(item.gameId));
    for (const id of deleted) { issuanceVisible.delete(id); selected.delete(id); }
    if (deleted.has(activityFilter.gameId)) activityFilter.gameId = "";
    if (deleted.has(inspectedGameId)) { inspectedGameId = null; detail = null; section = "accounts"; }
    overview = {}; activity = []; activityMeta = {}; activityCursor = null; controls = {};
  }
  if (data.accounts) { for (const account of data.accounts) { const index = accounts.findIndex(item => item.gameId === account.gameId); if (index >= 0) accounts[index] = account; else accounts.push(account); } }
  for (const item of data.issued || []) if (typeof item.accessCode === "string") { issued = issued.filter(old => old.gameId !== item.gameId); issued.push({ gameId: item.gameId, accessCode: item.accessCode }); }
  if (data.codesUnavailable) { notice = "The operation was saved, but its one-time code response was lost. Affected accounts: " + (data.accounts || []).map(leagueIdFor).join(", ") + ". Existing code hashes cannot be recovered. If you chose the code, keep your private copy; otherwise use Change access code to set a replacement and save the updated issuance CSV."; noticeError = true; }
}
function download(name, contents, type) { const url = URL.createObjectURL(new Blob([contents], { type })); const link = document.createElement("a"); link.href = url; link.download = name; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
function accountsCsv() { download("sm400-accounts.csv", csvDocument(["leagueId", "status", "batchId", "sport", "teamName", "createdAt", "firstLoginAt", "lastLoginAt", "loginCount", "progress"], accounts.map(account => [leagueIdFor(account), account.status, account.batchId, account.sport, account.teamName, account.createdAt, account.firstLoginAt, account.lastLoginAt, account.loginCount, progress(account)])), "text/csv;charset=utf-8"); }
function dialogForm(heading, content, submitLabel, callback, { expected = "", destructive = false, validate = () => {}, pending = "Saving account changes…" } = {}) {
  const dialog = document.createElement("dialog"); dialog.className = "admin-dialog"; dialog.setAttribute("aria-labelledby", "admin-dialog-heading");
  dialog.innerHTML = '<form class="dialog-content"><h2 id="admin-dialog-heading">' + esc(heading) + '</h2>' + content + (expected ? '<label class="field">Type ' + esc(expected) + ' to confirm<input name="confirmation" autocomplete="off" required></label>' : "") + '<p role="status" class="dialog-error"></p><div class="action-row"><button type="button" class="button" data-cancel>Cancel</button><button type="submit" class="button ' + (destructive ? "danger" : "primary") + '">' + esc(submitLabel) + '</button></div></form>';
  document.body.append(dialog); const previous = document.activeElement;
  const close = () => { dialog.close(); dialog.remove(); previous?.isConnected && previous.focus(); };
  dialog.querySelector("[data-cancel]").addEventListener("click", close); dialog.addEventListener("cancel", close);
  dialog.querySelector("form").addEventListener("submit", event => { event.preventDefault(); const data = new FormData(event.target); if (expected && data.get("confirmation") !== expected) { dialog.querySelector(".dialog-error").textContent = "The confirmation does not match."; return; } try { validate(data); } catch (error) { dialog.querySelector(".dialog-error").textContent = error.message; return; } close(); void perform(() => callback(data), "Operation confirmed.", pending); });
  dialog.showModal(); dialog.querySelector("input,textarea,select,button")?.focus();
  return dialog;
}
function createAccounts() {
  const dialog = dialogForm("Create anonymous accounts", '<p>Create accounts without changing existing leagues. Save the issued codes privately before logging out.</p><label class="field">Access codes<select name="codeMode"><option value="chosen">Choose my own codes</option><option value="random">Generate random codes</option></select></label><label class="field" data-chosen-codes>Chosen access codes (one per line)<textarea name="accessCodes" rows="5" autocomplete="off" autocapitalize="off" spellcheck="false" required aria-describedby="chosen-code-help"></textarea><span id="chosen-code-help">Enter 1–30 unique codes, one per line. Any code you choose is allowed, including a single number. Codes are case-sensitive.</span></label><label class="field" data-random-quantity hidden>Quantity<input name="quantity" type="number" min="1" max="30" value="1" disabled></label>', "Create accounts", async form => {
    const codes = form.get("codeMode") === "chosen" ? chosenAccessCodes(form.get("accessCodes")) : null;
    rememberResult(await adminCall("admin.accounts.create", { quantity: codes ? codes.length : Number(form.get("quantity")), ...(codes ? { accessCodes: codes } : {}), expectedAdminVersion: adminVersion })); section = "accounts"; await loadSection("accounts");
  }, { pending: "Creating accounts…", validate: form => { if (form.get("codeMode") === "chosen") chosenAccessCodes(form.get("accessCodes")); } });
  dialog.querySelector('[name="codeMode"]').addEventListener("change", event => {
    const chosen = event.target.value === "chosen", codes = dialog.querySelector('[name="accessCodes"]'), quantity = dialog.querySelector('[name="quantity"]');
    dialog.querySelector("[data-chosen-codes]").hidden = !chosen; dialog.querySelector("[data-random-quantity]").hidden = chosen;
    codes.disabled = !chosen; codes.required = chosen; quantity.disabled = chosen; quantity.required = !chosen;
    dialog.querySelector(".dialog-error").textContent = "";
  });
}
function editLeagueId(gameId) {
  if (busy || session.hasPending || preview) return;
  const account = detail?.account.gameId === gameId ? detail.account : accounts.find(item => item.gameId === gameId);
  if (!account) return;
  const target = accountTargets([account])[0], current = leagueIdFor(account);
  const dialog = dialogForm("Edit league ID",
    '<p>Change <strong>' + esc(current) + '</strong>' + (account.teamName ? ' for ' + esc(account.teamName) : '') +
    '. The access code, saved progress and weekly settings stay the same.</p>' +
    '<label class="field">New league ID<input name="leagueId" value="' + esc(current) +
    '" maxlength="24" autocomplete="off" autocapitalize="off" spellcheck="false" required aria-describedby="league-id-help"></label>' +
    '<p id="league-id-help">Use a unique anonymous ID like <strong>west-07</strong>. Start with a letter or digit. Use up to 24 letters, digits, hyphens or underscores. Leave out student information and access codes.</p>',
    "Save league ID", async form => {
      const leagueId = form.get("leagueId").trim();
      const data = await adminCall("admin.accounts.changeLeagueId", { target, leagueId });
      rememberResult(data);
      if (accountFilter.search && !filteredAccounts([data.accounts[0]], accountFilter).length) accountFilter.search = "";
      await loadSection(section === "account" ? "account" : "accounts", { force: true });
      notice = "League ID changed from " + current + " to " + leagueId + ". The access code is unchanged.";
    }, { pending: "Saving league ID…", validate: form => {
      const value = form.get("leagueId").trim();
      if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,23}$/.test(value)) throw new Error("Use 1–24 letters, digits, hyphens or underscores. Start with a letter or digit.");
      if (value === current) throw new Error("Enter a different league ID.");
      if (accounts.some(item => item.gameId !== gameId && leagueIdFor(item).toLowerCase() === value.toLowerCase()))
        throw new Error("This league ID is already in use.");
    } });
  dialog.querySelector('[name="leagueId"]').select();
}
function editTeamName(gameId) {
  if (busy || session.hasPending) return;
  const account = detail?.account.gameId === gameId ? detail.account : accounts.find(item => item.gameId === gameId);
  const organization = account?.organization || (detail?.account.gameId === gameId ? detail.record?.organization : null);
  if (!account || !organization) return;
  const target = accountTargets([account])[0];
  dialogForm("Edit team name", '<p>Account: <strong>' + esc(leagueIdFor(account)) + '</strong></p><p>Update the fictional home city and nickname. The access code, team colors, roster and saved progress are preserved.</p><label class="field">Home city<input name="homeCity" value="' + esc(organization.homeCity) + '" maxlength="48" autocomplete="off" required></label><label class="field">Team nickname<input name="nickname" value="' + esc(organization.nickname) + '" maxlength="32" autocomplete="off" required></label>', "Save team name", async form => {
    rememberResult(await adminCall("admin.accounts.rename", { target, homeCity: form.get("homeCity").trim(), nickname: form.get("nickname").trim() }));
    await loadSection(section === "account" ? "account" : "accounts", { force: true });
    notice = "Team name updated. The access code and saved progress are preserved.";
  }, { pending: "Saving team name…", validate: form => { if (!form.get("homeCity").trim() || !form.get("nickname").trim()) throw new Error("Enter a home city and team nickname."); } });
}
function changeAccessCode(gameId) {
  const account = accounts.find(item => item.gameId === gameId);
  if (!account) return;
  const targets = accountTargets([account]);
  dialogForm("Change access code", '<p>Account: <strong>' + esc(leagueIdFor(account)) + '</strong></p><p>The old code will stop working. The team, league and saved progress are preserved. A private backup is required before the change.</p><label class="field">New access code<input name="accessCode" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" required aria-describedby="change-code-help"><span id="change-code-help">Use any code you choose, including a single number. Codes are case-sensitive.</span></label><label class="field">Enter the new code again<input name="repeatCode" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" required></label>', "Save access code", async form => {
    rememberResult(await adminCall("admin.accounts.change", { operation: "set-code", targets, accessCode: form.get("accessCode"), confirmation: "CHANGE CODE" }));
    detail = null; section = "accounts"; await loadSection("accounts"); notice = "Access code changed. Saved progress is preserved. Save the updated code privately.";
  }, { pending: "Changing access code…", expected: "CHANGE CODE", destructive: true, validate: form => { chosenAccessCodes(form.get("accessCode")); if (form.get("accessCode") !== form.get("repeatCode")) throw new Error("The two new access codes do not match."); } });
}
function changeAccounts(operation, targets) {
  if (!operation || !targets.length) { notice = "Select at least one account and an operation."; noticeError = true; render(); return; }
  if (targets.length > 100) { notice = "Select at most 100 accounts for one operation."; noticeError = true; render(); return; }
  const expected = ["reset", "regenerate", "delete"].includes(operation) ? operation.toUpperCase() + (operation === "delete" && targets.length > 1 ? " " + targets.length : "") : "";
  const frozen = accountTargets(targets);
  dialogForm(operation[0].toUpperCase() + operation.slice(1) + " " + targets.length + " account" + (targets.length === 1 ? "" : "s"), '<p>Affected accounts: ' + esc(targets.map(leagueIdFor).join(", ")) + '</p><p>' + esc(operation === "reset" ? "Game progress will be cleared; the access code is preserved." : operation === "regenerate" ? "A replacement code will be issued; the old code stops working. Game progress is preserved." : operation === "delete" ? "Permanently remove the selected accounts, access codes, saved progress, recordings and individual settings from the live game. Their league IDs will be available again. Private backups and audit history remain. You cannot undo this here." : "Game records are preserved.") + '</p>' + (targets.length > 1 && ["reset", "regenerate", "delete", "archive"].includes(operation) ? '<p class="warning-note">A private server backup is required before this bulk change.</p>' : ""), "Confirm " + operation, async () => {
    const fields = { operation, targets: frozen, confirmation: expected };
    const data = await adminCall("admin.accounts.change", fields);
    rememberResult(data); selected.clear(); detail = null; section = "accounts"; await loadSection("accounts");
  }, { expected, pending: operation === "delete" ? "Backing up and deleting accounts…" : "Saving account changes…", destructive: ["reset", "regenerate", "delete"].includes(operation) });
}
function bind() {
  if (meetingId(detailTab)) {
    const reports = preview ? detail?.record?.league?.boardReports : detail?.progress?.boardReports;
    const meeting = reports?.[meetingId(detailTab)];
    if (meeting?.brief?.bank && (detailTab !== "board-report" || !meetingView.legacy) && root.querySelector('.bm')) {
      const view = meetingView[detailTab];
      bindMeeting(root,meeting,view,{ readOnly:true, render:() => { meetingView.legacy = view.legacy; render(); } });
    }
    root.querySelector('[data-new-report]')?.addEventListener('click', () => {
      meetingView.legacy = meetingView[detailTab].legacy = false;
      render();
    });
  }
  const report = root.querySelector('[data-report-inspection]');
  if (report && detailTab === 'board-report') {
    const reports = preview ? detail?.record?.league?.boardReports : detail?.progress?.boardReports;
    bindReportInspection(report, reports?.meeting1);
  }
  const shownLeague = preview ? detail?.record?.league : detail && inspectionLeague(detail);
  const offers = root.querySelector('[data-offseason-inspection]');
  if (offers && detailTab === 'offseason' && shownLeague?.offseason) {
    assignmentCleanup = renderOffseason(offers, { ...detail.record, league: shownLeague }, {
      readOnly:true, loadSvg:loadAdminLogo
    });
  }
  const bracket = root.querySelector('[data-bracket-inspection]');
  if (bracket && detailTab === 'playoffs' && shownLeague?.playoffs) {
    assignmentCleanup = renderPlayoffs(bracket, { ...detail.record, league: shownLeague }, {
      readOnly: true, loadSvg: loadAdminLogo
    });
  }
  const inspectingPlan = detailTab === 'game-plan' && !!shownLeague?.gamePlan;
  const inspectingTickets = detailTab === 'ticket-office' && !!shownLeague?.ticketOffice;
  const inspectingTraining = detailTab === 'training-room' && !!shownLeague?.trainingRoom;
  if (inspectingTraining || inspectingTickets || inspectingPlan || detailTab === 'facility' && shownLeague?.practice) {
    const currentView = () => inspectingTraining ? trainingView : inspectingTickets ? ticketView : inspectingPlan ? planView : facilityView;
    const current = currentView();
    const fixtures = inspectingTraining ? shownLeague.trainingRoom : inspectingTickets ? shownLeague.ticketOffice : inspectingPlan ? shownLeague.gamePlan : shownLeague.fixtures;
    const bindView = inspectingTraining ? bindTrainingRoom : inspectingTickets ? bindTicketOffice : inspectingPlan ? bindGamePlan : bindFacility;
    if (current.broadcast) {
      root.querySelector(inspectingTraining ? "[data-return-training]" : inspectingTickets ? "[data-return-tickets]" : inspectingPlan ? "[data-return-plan]" : "[data-return-practice]")?.addEventListener("click",()=>{
        delete current.broadcast; delete current.fixture; render();
      });
      coachCleanup = bindCoach(root,current.broadcast,current.fixture || (current.fixture={}),()=>render(),{readOnly:true});
    } else coachCleanup = bindView(root,shownLeague,current,{readOnly:true,loadSvg:loadAdminLogo,blocked:busy,redraw:()=>render(),
      play:()=>{current.broadcast=fixtures.next;current.fixture={};render();},
      replay:fixtureId=>{
        const gameId=detail.account.gameId;
        void perform(async()=>{
          const data=await adminCall("admin.accounts.recording",{gameId,fixtureId,preview});
          if (current !== currentView() || gameId !== detail?.account.gameId) return;
          current.broadcast=data.replay;
          current.fixture={replay:0};
        },"","Opening the recorded game…");
      }
    });
  }
  if (detailTab === 'coach' && shownLeague?.coach && root.querySelector('.c7')) {
    coachCleanup = bindCoach(root, shownLeague.coach, coachView, () => render(), { readOnly: true, inspect: !preview });
  }
  if (detailTab === 'game-day' && shownLeague?.gameDay) {
    bindGameDay(root, dayView, () => render(), {
      openPoll: () => { pollView = { tab: "official" }; detailTab = "coaches-poll"; render(); }
    });
  }
  if (preview && detailTab === 'coaches-poll' && shownLeague?.poll && (detail.record.features?.coachesPoll || detail.record.features?.gameDay)) {
    mediaCleanup = bindPoll(root, pollView, () => render());
  }
  if (shownLeague?.season) {
    const broadcastCleanup = bindSportsCentral(root, {
      onStory: id => { pressRowView.filter = 'for-you'; pressRowView.storyId = id; detailTab = 'press-row'; playerId = null; render(); },
      onGame: id => { if (currentResults(shownLeague).season?.games.some(game => game.id === id)) { seasonGameId = id; detailTab = 'season'; playerId = null; render(); } }
    });
    const feedCleanup = bindPressRow(root, pressRowView, () => render());
    const pollCleanup = mediaCleanup;
    mediaCleanup = () => { broadcastCleanup?.(); feedCleanup?.(); pollCleanup?.(); };
    bindSeasonEvents(root, seasonView, () => render());
    for (const element of root.querySelectorAll('[data-season-game]')) element.addEventListener('click', () => { seasonGameId = element.dataset.seasonGame; detailTab = 'season'; playerId = null; render(); });
    for (const element of root.querySelectorAll('[data-season-player]')) element.addEventListener('click', () => { detailTab = 'roster'; playerId = element.dataset.seasonPlayer; previewPlayerTab = element.dataset.playerTab || 'game-log'; render(); });
    for (const element of root.querySelectorAll('[data-route]')) element.addEventListener('click', () => { detailTab = { 'season-analysis': 'performance', 'playing-time': preview ? 'playing-time' : 'performance', 'season-results': 'season', 'press-row': 'press-row', 'coaches-poll': 'coaches-poll', 'game-day': 'game-day', roster: 'roster', home: 'overview' }[element.dataset.route] || 'overview'; playerId = null; render(); });
  }
  root.querySelector(".mobile-nav-toggle")?.addEventListener("click", event => { const open = root.querySelector(".admin-sidebar").classList.toggle("is-open"); event.currentTarget.setAttribute("aria-expanded", String(open)); });
  for (const element of root.querySelectorAll("[data-nav]")) element.addEventListener("click", () => navigate(element.dataset.nav));
  for (const element of root.querySelectorAll("[data-logout]")) element.addEventListener("click", () => { if (busy) return; rememberGoogle(false); busy = true; busyLabel = "Signing out…"; invalidateReads(); render(); void queueRequest(() => session.logout()).catch(() => session.clear()).finally(() => { busy = false; busyLabel = ""; loginScreen("Signed out."); }); });
  root.querySelector("[data-refresh]")?.addEventListener("click", () => { if (busy) return; notice = ""; noticeError = false; void loadSection(section, { force: true }).catch(readFailure); });
  root.querySelector("[data-retry]")?.addEventListener("click", () => void perform(async () => { invalidateReads(); try { rememberResult(await queueRequest(() => session.retry())); } finally { invalidateReads(); } await loadSection(section, { force: true }); }, "Operation confirmed.", "Retrying operation…"));
  for (const element of root.querySelectorAll("[data-create-accounts]")) element.addEventListener("click", () => createAccounts());
  for (const element of root.querySelectorAll("[data-accounts-csv]")) element.addEventListener("click", accountsCsv);
  root.querySelector("[data-codes-csv]")?.addEventListener("click", () => download("sm400-new-access-codes.csv", csvDocument(["leagueId", "accessCode"], issued.map(item => [issuedLeagueId(item), item.accessCode])), "text/csv;charset=utf-8"));
  for (const element of root.querySelectorAll("[data-reveal]")) element.addEventListener("click", () => { const id = element.dataset.reveal; if (issuanceVisible.has(id)) issuanceVisible.delete(id); else issuanceVisible.add(id); render(); });
  for (const element of root.querySelectorAll("[data-copy-code]")) element.addEventListener("click", () => { const code = issued.find(item => item.gameId === element.dataset.copyCode)?.accessCode; if (code) void navigator.clipboard.writeText(code).then(() => { notice = "Access code copied."; noticeError = false; render(); }).catch(() => { notice = "Copy was unavailable. Reveal the code or download the CSV."; noticeError = true; render(); }); });
  for (const element of root.querySelectorAll("[data-account-filter]")) element.addEventListener(element.tagName === "INPUT" ? "input" : "change", () => { accountFilter[element.dataset.accountFilter] = element.value; render(); });
  for (const element of root.querySelectorAll("[data-account-sort]")) element.addEventListener("click", () => { const key = element.dataset.accountSort; accountFilter.direction = accountFilter.sortKey === key && accountFilter.direction === "asc" ? "desc" : "asc"; accountFilter.sortKey = key; render(); });
  for (const element of root.querySelectorAll("[data-select-account]")) element.addEventListener("change", () => { if (element.checked) selected.add(element.dataset.selectAccount); else selected.delete(element.dataset.selectAccount); render(); });
  root.querySelector("[data-select-all]")?.addEventListener("change", event => { for (const account of filteredAccounts(accounts, accountFilter)) if (event.target.checked) selected.add(account.gameId); else selected.delete(account.gameId); render(); });
  root.querySelector("[data-bulk]")?.addEventListener("click", () => changeAccounts(document.getElementById("bulk-operation").value, accounts.filter(account => selected.has(account.gameId))));
  for (const element of root.querySelectorAll("[data-account-operation]")) element.addEventListener("click", () => changeAccounts(element.dataset.accountOperation, accounts.filter(account => account.gameId === element.dataset.game)));
  for (const element of root.querySelectorAll("[data-change-code]")) element.addEventListener("click", () => changeAccessCode(element.dataset.changeCode));
  for (const element of root.querySelectorAll("[data-change-league-id]")) element.addEventListener("click", () => editLeagueId(element.dataset.changeLeagueId));
  for (const element of root.querySelectorAll("[data-rename-team]")) element.addEventListener("click", () => editTeamName(element.dataset.renameTeam));
  root.querySelector('#week-reset-choice')?.addEventListener('change', event => { const review = root.querySelector('[data-reset-week]'); if (review) review.disabled = !event.target.value || busy || session.hasPending; });
  for (const element of root.querySelectorAll('[data-reset-week]')) element.addEventListener('click', () => void reviewWeekReset(element.dataset.resetWeek));
  for (const element of root.querySelectorAll("[data-account]")) element.addEventListener("click", () => {
    if (busy) return;
    clearWeekResetReview(); seasonGameId = null; for (const key of Object.keys(seasonView)) delete seasonView[key];
    pressRowView.filter = "for-you"; pressRowView.storyId = null;
    inspectedGameId = element.dataset.account; detail = null; detailTab = "overview"; preview = false; playerId = null; notice = ""; noticeError = false;
    for (const board of Object.values(previewBoards)) Object.assign(board, { position: "", sortKey: null, direction: "asc" });
    void loadSection("account").catch(readFailure);
  });
  root.querySelector("[data-preview]")?.addEventListener("click", () => { clearWeekResetReview(); pollView = {}; dayView = {}; coachView = {}; facilityView = {}; planView = {}; ticketView = {}; trainingView = {}; meetingView = {}; preview = !preview; detailTab = "overview"; playerId = null; render(); });
  for (const element of root.querySelectorAll("[data-detail-tab]")) element.addEventListener("click", () => { detailTab = element.dataset.detailTab; playerId = null; render(); });
  for (const element of root.querySelectorAll("[data-player]")) element.addEventListener("click", () => { playerId = element.dataset.player; previewPlayerTab = detailTab === "recruiting" ? "scouting" : "overview"; previewQuestion = ""; render(); });
  for (const element of root.querySelectorAll("[data-preview-player-tab]")) element.addEventListener("click", () => { previewPlayerTab = element.dataset.previewPlayerTab; render(); });
  root.querySelector("[data-preview-question]")?.addEventListener("change", event => { previewQuestion = event.target.value; render(); });
  for (const element of root.querySelectorAll("[data-preview-position]")) element.addEventListener("change", () => { previewBoards[element.dataset.previewPosition].position = element.value; render(); });
  for (const element of root.querySelectorAll("[data-preview-sort]")) element.addEventListener("change", () => { previewBoards[element.dataset.previewSort].sortKey = element.value || null; render(); });
  for (const element of root.querySelectorAll("[data-preview-direction]")) element.addEventListener("click", () => { const board = previewBoards[element.dataset.previewDirection]; board.direction = board.direction === 'asc' ? 'desc' : 'asc'; render(); });
  root.querySelector("[data-back-players]")?.addEventListener("click", () => { playerId = null; render(); });
  root.querySelector("#activity-filter")?.addEventListener("submit", event => { event.preventDefault(); const form = new FormData(event.target); for (const key of Object.keys(activityFilter)) activityFilter[key] = form.get(key) || ""; if (!busy) void loadSection("activity").catch(readFailure); });
  root.querySelector("[data-more-activity]")?.addEventListener("click", () => void perform(async () => { const data = await adminCall("admin.activity.list", { ...activityRequest(activityFilter), limit: 200, cursor: activityCursor }); const value = { ...activityMeta, activity: [...activity, ...data.activity], nextCursor: data.nextCursor }; readCache.set(readKey(), { value, fetchedAt: Date.now() }); applySectionData("activity", value); }, "", "Loading more activity…"));
  bindWeekControls();
  for (const element of root.querySelectorAll("[data-global-feature]")) element.addEventListener("click", () => void perform(async () => { controls = await adminCall("admin.controls.set", { feature: element.dataset.globalFeature, enabled: element.dataset.enabled === "true", expectedFeatureVersion: controls.featureVersion ?? overview.featureVersion }); await loadSection("controls"); }, "Default availability updated.", "Saving class access…"));
  for (const element of root.querySelectorAll("[data-create-backup]")) element.addEventListener("click", () => void perform(async () => { rememberResult(await adminCall("admin.backups.create", { expectedAdminVersion: adminVersion })); section = "backups"; await loadSection("backups"); }, "Private backup created.", "Creating private backup…"));
  for (const element of root.querySelectorAll("[data-download-backup]")) element.addEventListener("click", () => void perform(async () => { const data = await adminCall("admin.backups.download", { backupId: element.dataset.downloadBackup }); download("sm400-private-backup.json", JSON.stringify(data.snapshot, null, 2), "application/json"); }, "Private backup downloaded.", "Preparing backup download…"));
}

if (!isAdminLocation(location.href)) root.innerHTML = '<main class="admin-login"><div class="login-card"><h1>Instructor Dashboard</h1><p>Use the existing SM 400 instructor dashboard.</p><a class="button primary" href="' + ADMIN_URL + '">Open instructor dashboard</a></div></main>';
else {
  const callbackUrl = location.href;
  const callbackParams = new URL(callbackUrl).searchParams;
  if (callbackParams.has("code") || callbackParams.has("error")) history.replaceState(null, "", location.pathname + location.hash);
  try {
    const response = await fetch(new URL("./config.json", import.meta.url), { cache: "no-store" });
    if (!response.ok) throw Error("Unavailable");
    const config = await response.json(); session = createAdminSession(config.apiUrl);
    const callbackPresent = callbackParams.has("code") || callbackParams.has("error");
    loginScreen("", callbackPresent ? "Completing Google sign-in…" : "Loading Google sign-in…");
    busy = callbackPresent; setLoginBusy();
    try {
      const signedIn = await queueRequest(() => finishGoogleSignIn(session, callbackUrl));
      busy = false;
      if (signedIn) {
        // A successful redirect skips authInfo(). Keep the sign-in buttons
        // available after logout or expiry without another configuration read.
        authInfo = { googleConfigured: true };
        rememberGoogle(true); lastVerifiedAt = Date.now(); armExpiration(); await loadOverview().catch(readFailure); render();
      }
      else {
        if (callbackPresent) loginScreen("Choose Sign in with Google to continue.");
        authInfo = await queueRequest(() => session.authInfo());
        if (!session.authenticated) renderGoogleSignIn();
        if (!callbackPresent && !busy && !session.authenticated && authInfo.googleConfigured && googleRemembered()) void startGoogle({ silent: true });
      }
    } catch (error) {
      busy = false; session.clear(); loginScreen(error.message);
      try { authInfo = await queueRequest(() => session.authInfo()); }
      catch { authInfo = { googleConfigured: false }; }
      renderGoogleSignIn();
    }
    let hiddenAt = 0;
    for (const eventName of ["pointerdown", "keydown"]) root.addEventListener(eventName, event => { if (event.isTrusted) verifyActivity(); });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) { hiddenAt = Date.now(); return; }
      if (!hiddenAt || Date.now() - hiddenAt < READ_TTL || !session.authenticated || busy || session.hasPending) return;
      hiddenAt = 0;
      verifyActivity();
    });
  }
  catch { busy = false; root.innerHTML = '<main class="admin-login"><div class="login-card"><h1>Instructor Dashboard</h1><p>The dashboard is temporarily unavailable. Please try again later.</p></div></main>'; }
}
