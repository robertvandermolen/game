import { athleticText, escapeText as esc } from "./athletic-type.js?v=20261220-leagues";
import { renderLogo } from "./branding.js?v=20261220-leagues";
import { createPortraitObserver } from "./player-portraits.js?v=20261220-leagues";
import { sportFamily, sportLabel } from "./catalog.js?v=20261220-leagues";

const LOCK_COPY = "Unlocks later in the semester";
const ARROW = '<svg viewBox="0 0 24 20" aria-hidden="true"><path d="M2 10h19m-7-7 7 7-7 7" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
const LOCK = '<svg viewBox="0 0 20 24" aria-hidden="true"><path d="M5 10V6a5 5 0 0 1 10 0v4M4 10h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M10 14v4" stroke="currentColor" stroke-width="2.4"/></svg>';
const DISCLAIMER = "Names, interviews, statistics and scouting reports are fictional. Photographs courtesy of SMWC Athletics.";
const knownPages = new Set(["home", "roster", "recruiting", "team-stats"]);
const tabs = new Set(["overview", "statistics", "scouting", "game-log", "advanced"]);
export const FEATURE_ROUTES = Object.freeze({ "team-stats": "teamStats", "game-log": "gameLog", advanced: "advancedAnalytics" });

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

export function routeAllowed(route, features) {
  if (route.page === "recruiting" && features?.recruiting === false) return false;
  const feature = FEATURE_ROUTES[route.playerId ? route.tab : route.page];
  return !feature || features?.[feature] === true;
}

export function money(value, currency = "USD") {
  return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(value || 0);
}

export function heightLabel(inches) {
  return Math.floor(inches / 12) + "′ " + (inches % 12) + "″";
}

export function statValue(player, column, currency = "USD") {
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

function columnsFor(league, detail = false) {
  const configured = detail ? league.config?.statColumns : league.config?.rosterColumns;
  const result = Array.isArray(configured) ? configured : [];
  return result.filter((column) => column && typeof column.key === "string" && !["name", "number", "position", "age", "salary"].includes(column.key));
}

function lockButton(label, target, extraClass = "") {
  return '<span class="feature-lock ' + extraClass + '"><button type="button" data-lock="' + esc(target) + '" aria-disabled="true" aria-describedby="lock-' + esc(target) + '">' + esc(label) + LOCK + '</button><span role="tooltip" class="lock-tooltip" id="lock-' + esc(target) + '">' + LOCK_COPY + '</span></span>';
}

export function createManagement({ root, session, onLogout }) {
  let disposed = false;
  let revision = 0;
  let observer = null;
  let route = parseManagementRoute(location.hash);
  let selectedRoster = null;
  let selectedRecruit = null;
  const boardState = { roster: { position: "", sortKey: null, direction: "asc" }, recruiting: { position: "", sortKey: null, direction: "asc" } };
  let shortlistOnly = false;
  let busy = false;
  let conflict = false;
  let message = "";
  let error = false;
  let lastIntent = null;
  let signingSnapshot = null;
  let signingSummary = null;
  let focusToRestore = null;
  const interviews = new Map();
  const dialog = document.createElement("dialog");
  dialog.id = "recruit-signing";
  dialog.className = "management-dialog";
  dialog.setAttribute("aria-labelledby", "signing-heading");
  document.body.append(dialog);
  dialog.addEventListener("cancel", (event) => { if (busy) event.preventDefault(); });

  const record = () => session.record;
  const league = () => record()?.league;
  const features = () => record()?.features || {};
  const organization = () => record()?.organization;
  const formatMoney = (value) => money(value, league()?.config?.currency || "USD");
  const blocked = () => busy || session.busy || session.hasPendingSave || conflict;

  function canvas(player, className = "") {
    return '<canvas class="player-portrait ' + className + '" width="300" height="375" data-player-id="' + esc(player.id) + '" role="img" aria-label="' + esc("Fictional player " + player.name) + '"></canvas>';
  }

  function navigation() {
    return '<header class="management-header"><div class="management-brand"><span>' + athleticText("SM 400", { stretch: true }) + '</span><strong>SPORTS ANALYTICS</strong></div><nav aria-label="Team navigation">' +
      [["home", "Team home"], ["roster", "Roster"], ["team-stats", "Team stats"], ["recruiting", "Recruiting"]].map(([key, label]) =>
        key === "team-stats" && !features().teamStats ? lockButton(label, key, "nav-lock") :
          '<button type="button" data-route="' + key + '" class="' + (route.page === key ? "is-current" : "") + '"' + (route.page === key ? ' aria-current="page"' : "") + '>' + label + '</button>'
      ).join("") + '</nav><button type="button" class="management-logout" data-logout' + (busy ? " disabled" : "") + '>Log out</button></header>';
  }

  function banner() {
    const state = league();
    const org = organization();
    const last = state?.lastSeasonRecord;
    const seasonRecord = last ? last.wins + "–" + last.losses + (last.draws ? "–" + last.draws : "") : "—";
    return '<section class="team-banner" aria-label="Organization summary"><div class="banner-watermark" data-team-logo></div><div class="banner-identity"><div class="banner-logo" data-team-logo></div><div><p>' + esc(state?.sportLabel || sportLabel(org.sport)) + '</p><h1>' + esc(org.homeCity + " " + org.nickname) + '</h1></div></div><dl class="banner-numbers"><div><dt>Last season</dt><dd>' + seasonRecord + '</dd></div><div><dt>Roster</dt><dd>' + (state ? state.roster.length + " / " + state.totalSpots : "—") + '</dd></div><div><dt>Recruiting budget</dt><dd>' + (state ? formatMoney(state.budget) : "—") + '</dd></div></dl></section>';
  }

  function feedback() {
    return '<div class="management-feedback' + (error ? " is-error" : "") + '" aria-live="polite" role="status"><span>' + esc(message) + '</span>' +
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

  function home() {
    const state = league();
    const last = state.lastSeasonRecord;
    const vacancies = state.totalSpots - state.roster.length;
    return '<main class="management-main home-layout"><section class="management-panel next-step"><p class="round-eyebrow">Week 1</p><h2>' + (state.complete ? "YOUR ROSTER IS READY" : "BUILD YOUR NEXT ROSTER") + '</h2><p class="next-copy">' +
      (state.complete ? 'Your recruiting round is complete. Review your signings and the roster.' : 'Fill ' + vacancies + ' open ' + (vacancies === 1 ? "spot" : "spots") + '. Compare the reports before you sign.') +
      '</p>' + openings() + '<button class="management-primary" type="button" data-route="' + (state.complete ? "roster" : "recruiting") + '">' + (state.complete ? "View your roster" : "View recruiting board") + ARROW + '</button></section>' +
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
      ...columnsFor(league()).slice(0, recruiting ? 3 : 5), { key: "salary", label: recruiting ? "Signing cost" : "Salary", className: "money-cell" },
      ...(recruiting ? [{ key: "shortlist", label: "Shortlist", compact: true, className: "shortlist-heading" }] : [])];
  }

  function sortHeader(column, board) {
    const current = boardState[board];
    const active = current.sortKey === column.key;
    const direction = active ? current.direction === "asc" ? "ascending" : "descending" : "none";
    const nextDirection = active && current.direction === "asc" ? "descending" : "ascending";
    return '<th scope="col" class="' + (column.className || "") + '" aria-sort="' + direction + '"><button type="button" class="column-sort' + (active ? " is-sorted" : "") + '" data-sort-board="' + board + '" data-sort-key="' + esc(column.key) + '" data-focus-key="sort-' + board + '-' + esc(column.key) + '" aria-label="Sort by ' + esc(column.sortLabel || column.label) + ', ' + nextDirection + '">' +
      (column.compact ? '<span aria-hidden="true">★</span><span class="sr-only">Shortlist</span>' : esc(column.label)) + '<span class="sort-indicator" aria-hidden="true">' + (active && current.direction === "desc" ? "↓" : "↑") + '</span></button></th>';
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
    const cols = columnsFor(state).slice(0, recruiting ? 3 : 5);
    return mobileSortControls(recruiting) + '<div class="table-scroll" tabindex="0" role="region" aria-label="' + (recruiting ? "Available recruits" : "Current roster") + ' table"><table class="player-table" aria-label="' + (recruiting ? "Available recruits" : "Current roster") + '"><thead><tr>' + boardColumns(recruiting).map(column => sortHeader(column, recruiting ? "recruiting" : "roster")).join("") + '</tr></thead><tbody>' +
      players.map((player) => {
        const selected = (recruiting ? selectedRecruit : selectedRoster) === player.id;
        return '<tr data-select-player="' + esc(player.id) + '" class="' + (selected ? "is-selected" : "") + '" aria-selected="' + selected + '"><td class="number-cell" data-label="Number">' + esc(player.number) + '</td><td class="player-cell"><button type="button" class="player-select" data-select="' + esc(player.id) + '" data-focus-key="select-' + esc(player.id) + '" aria-pressed="' + selected + '">' + canvas(player, "portrait-thumb") + '<span class="player-name"><strong>' + esc(player.name) + '</strong>' + (recruiting ? '<small class="recruit-availability">Availability: ' + player.report.availability.played + '/' + player.report.availability.total + ' last season</small>' : "") + '</span></button></td><td data-label="Position">' + esc(player.position) + '</td><td data-label="Age">' + player.age + '</td>' +
          cols.map((column) => '<td data-label="' + esc(column.label) + '">' + esc(statValue(player, column, league().config?.currency || "USD")) + '</td>').join("") + '<td class="money-cell" data-label="' + (recruiting ? "Signing cost" : "Annual salary") + '">' + formatMoney(player.salary) + '</td>' +
          (recruiting ? '<td class="shortlist-cell"><button type="button" class="shortlist-star" data-shortlist="' + esc(player.id) + '" data-focus-key="shortlist-' + esc(player.id) + '" aria-pressed="' + state.shortlistIds.includes(player.id) + '" aria-label="' + (state.shortlistIds.includes(player.id) ? "Remove " : "Add ") + esc(player.name) + (state.shortlistIds.includes(player.id) ? " from shortlist" : " to shortlist") + '"' + (blocked() ? " disabled" : "") + '>' + (state.shortlistIds.includes(player.id) ? "★" : "☆") + '</button></td>' : "") + '</tr>';
      }).join("") + '</tbody></table></div>';
  }

  function playerSummary(player, recruiting) {
    const extraStats = sportFamily(league().sportKey) === "basketball" ? [
      { key: "minPerGame", label: "MIN", format: "decimal1" },
      { key: "threePct", label: "3PT %", format: "percent1" },
      { key: "ftPct", label: "FT %", format: "percent1" },
      { key: "turnoversPerGame", label: "TOV", format: "decimal1" },
    ] : columnsFor(league(), true).filter((column) => column.key !== "gp").slice(0, 4);
    return '<section class="management-panel selection-panel"><div class="selection-identity">' + canvas(player, "portrait-selected") + '<div><p class="player-role">#' + esc(player.number) + ' &nbsp; / &nbsp; ' + esc(player.position) + '</p><h3>' + esc(player.name) + '</h3><p>' + esc(player.positionLabel) + '</p><p class="muted player-bio">' + heightLabel(player.heightIn) + ' &nbsp; · &nbsp; Age ' + player.age + '<br>' + player.experience + ' years pro</p></div></div><dl class="mini-stats">' +
      extraStats.map((column) => '<div><dt>' + esc(column.label) + '</dt><dd>' + esc(statValue(player, column, league().config?.currency || "USD")) + '</dd></div>').join("") +
      '</dl><button type="button" class="management-secondary" data-profile="' + esc(player.id) + '">View ' + (recruiting ? "scouting report" : "player profile") + ' ' + ARROW + '</button>' +
      (recruiting ? '<p class="availability-line">' + esc(player.report?.availability?.note || "Available for this recruiting round.") + '</p>' : "") + '</section>';
  }

  function roster() {
    const state = league();
    const filtered = filterAndSortPlayers(state.roster, boardState.roster);
    const selected = filtered.find((player) => player.id === selectedRoster) || filtered[0];
    if (selected) selectedRoster = selected.id;
    return '<main class="management-main roster-layout"><section class="player-list"><div class="section-heading"><h2>CURRENT ROSTER</h2><p>Last season</p></div><div class="recruit-filters roster-filters"><label>Position<select id="roster-position" data-position-board="roster" data-focus-key="roster-position-filter">' + positionOptions(state.roster, boardState.roster.position) + '</select></label><span>' + filtered.length + ' players</span></div>' +
      (filtered.length ? table(filtered, false) : '<div class="management-panel empty-state"><h3>No players in this view</h3><p>Choose another position or show all positions.</p></div>') +
      '<p class="payroll-caption">Existing annual payroll: <strong>' + formatMoney(state.payroll) + '</strong></p></section><aside class="roster-sidebar">' +
      (selected ? playerSummary(selected, false) : "") + '<section class="management-panel open-spots"><h2>OPEN ROSTER SPOTS</h2>' + openings() + '<button class="management-primary" type="button" data-route="recruiting">View recruiting board ' + ARROW + '</button></section></aside></main>';
  }

  function recruiting() {
    const state = league();
    const filtered = filterAndSortPlayers(state.candidates, { ...boardState.recruiting, shortlistOnly, shortlistIds: state.shortlistIds });
    const selected = filtered.find((player) => player.id === selectedRecruit) || filtered[0];
    if (selected) selectedRecruit = selected.id;
    return '<main class="management-main recruiting-main">' +
      (signingSummary ? '<section class="signing-result" role="status" tabindex="-1"><h2>' + (state.complete ? "RECRUITING COMPLETE" : "SIGNING CONFIRMED") + '</h2><p>' + esc(signingSummary.name) + ' joined your roster. ' + formatMoney(state.budget) + ' remaining · ' + (state.totalSpots - state.roster.length) + ' open spots.</p><button type="button" class="text-button" data-route="roster">View updated roster ' + ARROW + '</button></section>' : "") +
      '<div class="roster-layout"><section class="player-list"><div class="section-heading"><h2>RECRUITING BOARD</h2></div><div class="recruit-filters"><label>Position<select id="recruit-position" data-position-board="recruiting" data-focus-key="position-filter">' + positionOptions(state.candidates, boardState.recruiting.position) +
      '</select></label><button type="button" class="filter-toggle' + (shortlistOnly ? " is-active" : "") + '" id="shortlist-filter" aria-pressed="' + shortlistOnly + '" data-focus-key="shortlist-filter">Shortlist (' + state.shortlistIds.length + ')</button><span>' + filtered.length + ' available</span></div>' +
      (filtered.length ? table(filtered, true) : '<div class="management-panel empty-state"><h3>' + (state.complete ? "All required spots are filled" : "No recruits in this view") + '</h3><p>' + (state.complete ? "Review your completed roster." : "Try another position or switch off the shortlist filter.") + '</p></div>') +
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
    const tabMarkup = regularTabs.map(([key, label]) => FEATURE_ROUTES[key] && !features()[FEATURE_ROUTES[key]] ? lockButton(label, key) : '<button type="button" role="tab" data-tab="' + key + '" data-focus-key="profile-tab-' + key + '" aria-selected="' + (selectedTab === key) + '" class="' + (selectedTab === key ? "is-current" : "") + '">' + label + '</button>').join("");
    const detail = selectedTab === "scouting" ? report(player, recruitingProfile) :
      selectedTab === "statistics" ? statistics(player, true) :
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
    const cols = !all && sportFamily(league().sportKey) === "basketball" ? [
      { key: "minPerGame", label: "MIN", format: "decimal1" },
      { key: "ppg", label: "PTS", format: "decimal1" },
      { key: "rpg", label: "REB", format: "decimal1" },
      { key: "apg", label: "AST", format: "decimal1" },
      { key: "fgPct", label: "FG %", format: "percent1" },
      { key: "threePct", label: "3PT %", format: "percent1" },
      { key: "ftPct", label: "FT %", format: "percent1" },
      { key: "turnoversPerGame", label: "TOV", format: "decimal1" },
    ] : columnsFor(league(), true);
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

  function teamStats() {
    const state = league();
    return '<main class="management-main"><section class="management-panel"><h2>LAST SEASON · TEAM STATS</h2><p>' + esc(state.history?.[0]?.seasonLabel || "Last season") + '</p><div class="table-scroll"><table class="player-table"><thead><tr><th>Player</th>' + columnsFor(state).map((column) => '<th>' + esc(column.label) + '</th>').join("") + '</tr></thead><tbody>' + state.roster.map((player) => '<tr><td>' + esc(player.name) + '</td>' + columnsFor(state).map((column) => '<td>' + esc(statValue(player, column, league().config?.currency || "USD")) + '</td>').join("") + '</tr>').join("") + '</tbody></table></div></section></main>';
  }

  function render({ top = false } = {}) {
    if (disposed || !record()?.organization) return;
    const generation = ++revision;
    observer?.();
    observer = null;
    const focusKey = (root.contains(document.activeElement) ? document.activeElement.dataset?.focusKey : null) || focusToRestore;
    const state = league();
    document.body.dataset.screen = "management";
    const ownedProfile = route.page === "roster" && route.playerId && state;
    let content;
    if (!state) content = '<main class="management-main"><section class="management-panel loading-league"><h2>YOUR TEAM</h2><p>' + (busy ? "Loading your league…" : "Your league is waiting to be initialized.") + '</p>' + (!busy ? '<button type="button" class="management-primary" data-initialize' + (blocked() ? " disabled" : "") + '>Load league ' + ARROW + '</button>' : "") + '</section></main>';
    else if (!routeAllowed(route, features())) content = '<main class="management-main"><section class="management-panel locked-section"><div class="large-lock">' + LOCK + '</div><h2>' + LOCK_COPY + '</h2><button type="button" class="management-secondary" data-route="home">Back to team home</button></section></main>';
    else if (route.playerId) {
      const source = route.page === "roster" ? state.roster : state.candidates;
      const player = source.find((item) => item.id === route.playerId);
      content = player ? profile(player, route.page === "recruiting") : '<main class="management-main"><section class="management-panel"><h2>PLAYER NO LONGER IN THIS VIEW</h2><p>The saved roster or recruiting board changed.</p><button type="button" class="management-secondary" data-route="' + route.page + '">Back to ' + (route.page === "roster" ? "roster" : "recruiting") + '</button></section></main>';
    } else content = route.page === "roster" ? roster() : route.page === "recruiting" ? recruiting() : route.page === "team-stats" ? teamStats() : home();
    root.innerHTML = '<div class="management-shell">' + (ownedProfile ? "" : navigation() + banner()) + feedback() + content + footer() + '</div>';
    bind();
    observer = createPortraitObserver(root, (element) => {
      const player = [...(state?.roster || []), ...(state?.candidates || [])].find((item) => item.id === element.dataset.playerId);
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
    if (focusKey) [...root.querySelectorAll("[data-focus-key]")].find((element) => element.dataset.focusKey === focusKey && !element.disabled)?.focus({ preventScroll: true });
    if (!busy && !session.hasPendingSave) {
      if (focusToRestore === "signed-summary") root.querySelector(".signing-result")?.focus({ preventScroll: false });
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

  function bind() {
    root.querySelectorAll("[data-route]").forEach((button) => button.addEventListener("click", () => navigate(button.dataset.route)));
    root.querySelectorAll("[data-logout]").forEach((button) => button.addEventListener("click", () => {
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
    root.querySelector("#shortlist-filter")?.addEventListener("click", () => { shortlistOnly = !shortlistOnly; render(); });
    root.querySelector("#interview-question")?.addEventListener("change", (event) => { interviews.set(event.target.dataset.player, event.target.value); render(); });
    root.querySelector("[data-retry]")?.addEventListener("click", () => void retry());
    root.querySelector("[data-reload]")?.addEventListener("click", () => void reload());
    root.querySelector("[data-initialize]")?.addEventListener("click", () => void initialize());
  }

  async function mutate(operation, intent) {
    if (disposed || blocked()) return;
    focusToRestore = document.activeElement?.dataset?.focusKey || (intent.type === "sign" ? "sign-" + intent.playerId : null);
    busy = true;
    lastIntent = intent;
    message = intent.type === "sign" ? "Confirming signing…" : "Saving shortlist…";
    error = false;
    render();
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
    if (intent?.type === "sign") {
      const signed = league().roster.find((player) => player.id === intent.playerId);
      signingSummary = { name: signed?.name || "The player" };
      focusToRestore = "signed-summary";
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
    // A failed refresh cannot make a known-stale record safe to edit again.
    conflict = conflict || failure.code === "CONFLICT" || failure.code === "FINALIZED" || failure.code === "ALREADY_SIGNED";
    message = conflict ? "Your saved game changed elsewhere. Reload saved progress before continuing." :
      session.hasPendingSave ? "Save not confirmed. Retry the same save or reload saved progress." :
        failure.message || "Unable to save. Please try again.";
    if (!session.hasPendingSave) lastIntent = null;
  }

  async function retry() {
    if (disposed || busy || !session.hasPendingSave) return;
    const intent = lastIntent;
    busy = true; message = "Confirming save…"; render();
    try { await session.retry(); if (!disposed) saved(intent); }
    catch (failure) { if (!disposed) failed(failure); }
    finally { busy = false; if (!disposed) render(); }
  }

  async function reload() {
    if (disposed || busy) return;
    busy = true; message = "Loading saved progress…"; render();
    try {
      await session.refresh();
      if (disposed) return;
      conflict = false; error = false; message = ""; lastIntent = null;
      if (!record().organization) { busy = false; dispose(); onLogout(); return; }
    } catch (failure) { if (!disposed) failed(failure); }
    finally { busy = false; if (!disposed) render(); }
  }

  async function initialize() {
    if (disposed || blocked() || league()) return;
    busy = true; message = ""; lastIntent = { type: "initialize" }; render();
    try { await session.ensureLeague(); if (!disposed) { message = ""; lastIntent = null; } }
    catch (failure) { if (!disposed) failed(failure); }
    finally { busy = false; if (!disposed) render(); }
  }

  function openSigning(id) {
    if (blocked() || disposed || dialog.open) return;
    const player = league().candidates.find((item) => item.id === id);
    if (!player || player.recruitable !== true) return;
    signingSnapshot = { playerId: id, version: record().version };
    dialog.innerHTML = '<div class="signing-confirmation"><h2 id="signing-heading">CONFIRM SIGNING</h2><p class="confirm-player">' + esc(player.name) + '</p><p>' + esc(player.positionLabel) + ' · ' + esc(player.team.name) + '</p><dl><div><dt>Signing cost</dt><dd>' + formatMoney(player.salary) + '</dd></div><div><dt>Remaining recruiting funds</dt><dd>' + formatMoney(league().budget - player.salary) + '</dd></div><div><dt>Open spots after signing</dt><dd>' + (league().totalSpots - league().roster.length - 1) + '</dd></div></dl><p>This uses one open ' + esc(player.position) + ' spot. Existing payroll and recruiting funds are separate.</p><div class="confirmation-actions"><button type="button" class="text-button" data-cancel-sign>Keep scouting</button><button type="button" class="management-primary" data-confirm-sign>Confirm signing ' + ARROW + '</button></div></div>';
    dialog.querySelector("[data-cancel-sign]").addEventListener("click", () => { dialog.close(); signingSnapshot = null; });
    dialog.querySelector("[data-confirm-sign]").addEventListener("click", () => {
      if (blocked() || !signingSnapshot) return;
      if (record().version !== signingSnapshot.version) { dialog.close(); message = "Your game changed. Review the current signing cost."; render(); return; }
      dialog.querySelectorAll("button").forEach((button) => { button.disabled = true; });
      void mutate(() => session.sign(id), { type: "sign", playerId: id });
    });
    dialog.showModal();
    dialog.querySelector("[data-cancel-sign]").focus();
  }

  function onHashChange() {
    if (disposed) return;
    route = parseManagementRoute(location.hash);
    if (!error && !session.hasPendingSave) message = "";
    render({ top: true });
  }

  function dispose() {
    if (disposed) return;
    disposed = true; revision += 1; observer?.(); dialog.close(); dialog.remove();
    window.removeEventListener("hashchange", onHashChange);
    history.replaceState(null, "", location.pathname + location.search);
  }

  window.addEventListener("hashchange", onHashChange);
  render({ top: true });
  if (!league()) void initialize();
  return Object.freeze({ dispose, get busy() { return busy; } });
}
