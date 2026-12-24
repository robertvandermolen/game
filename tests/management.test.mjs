import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { createRequire } from "node:module";
const Week2Core = createRequire(import.meta.url)("../backend/apps_script/Week2.gs");
const SeasonCore = createRequire(import.meta.url)("../backend/apps_script/Season.gs");
const SportsStorage = createRequire(import.meta.url)("../backend/apps_script/Core.gs");
import { renderPoll, bindPoll } from "../site/assets/poll.js";
import { currentLeague, renderSeasonHome, renderSeasonAnalysis, renderSeasonResults, renderPlayerSeason, bindSeasonEvents } from "../site/assets/season.js";
import { workingButton, workingNotice } from "../site/assets/working.js";
import { renderWeekStatus } from "../site/assets/week-status.js";
import { bindBoardReport, renderBoardReport } from "../site/assets/board-report.js";
import { meeting1, reportSelection, selectedEvidence } from "../site/assets/board-data.js";
const boardFixtures = createRequire(import.meta.url)("./fixtures/board.cjs");
import { renderPressRow } from "../site/assets/press-row.js";
import { statHelp } from "../site/assets/stat-help.js";
import { athleticText, escapeText } from "../site/assets/athletic-type.js";
import { parseManagementRoute, routeAllowed, recruitingClosed, featuresForProgress, statValue, money, heightLabel, rawPlayerValue, filterAndSortPlayers, previewLineup } from "../site/assets/management.js";

test("management routes restore list and profile destinations, default recruit reports and allowlisted tabs", () => {
  for (const page of ["home", "roster", "recruiting", "team-stats"]) {
    assert.deepEqual(parseManagementRoute("#/" + page), { page, playerId: null, tab: "overview" });
  }
  assert.deepEqual(parseManagementRoute("#roster/player/fictional_02-A"), { page: "roster", playerId: "fictional_02-A", tab: "overview" });
  assert.deepEqual(parseManagementRoute("#/recruiting/player/candidate-02"), { page: "recruiting", playerId: "candidate-02", tab: "scouting" });
  for (const tab of ["overview", "statistics", "scouting", "game-log", "advanced"]) {
    assert.deepEqual(parseManagementRoute("#/roster/player/fictional-02?tab=" + tab), { page: "roster", playerId: "fictional-02", tab });
  }
  assert.equal(parseManagementRoute("#/recruiting/player/candidate-02?tab=unsupported").tab, "scouting");
  assert.equal(parseManagementRoute("#/roster/player/fictional-02?tab=unsupported").tab, "overview");
  assert.equal(parseManagementRoute("#/roster/player/fictional-02?tab=%61dvanced").tab, "advanced");
  assert.equal(parseManagementRoute("#/roster/player/" + "a".repeat(80)).playerId, "a".repeat(80));
});

test("unknown and malformed hashes have safe destinations and reject malformed player IDs", () => {
  for (const hash of [null, undefined, "", "#", "#/unknown", "#/%E0%A4%A", "#/../private", "#/constructor", "#/https://example.test"]) {
    assert.deepEqual(parseManagementRoute(hash), { page: "home", playerId: null, tab: "overview" });
  }
  for (const id of ["", "..", ".", "a".repeat(81), "%2e%2e", "..%2fsecret", "a%2Fb", "a%5Cb", "a b", "<script>", "José", "x.y", "a\\b"]) {
    const route = parseManagementRoute("#/roster/player/" + id);
    assert.equal(route.playerId, null, id);
    assert.equal(route.page, "roster");
  }
  for (const page of ["home", "team-stats"]) assert.equal(parseManagementRoute("#/" + page + "/player/valid-id").playerId, null);
  assert.equal(parseManagementRoute("#/roster/coach/valid-id").playerId, null);
});

test("extra profile path components cannot smuggle a valid ID through a traversal-shaped route", () => {
  for (const hash of ["#/roster/player/valid-id/extra", "#/roster/player/valid-id/../../advanced", "#/recruiting/player/valid-id/%2e%2e/secret"]) {
    assert.equal(parseManagementRoute(hash).playerId, null, hash);
  }
});

test("every later feature is locked on direct navigation unless its own flag is literally true", () => {
  const cases = [
    { page: "team-stats", feature: "teamStats" },
    { page: "game-log", feature: "gameLog" },
    { page: "advanced", feature: "advancedAnalytics" },
  ];
  for (const { page, feature } of cases) {
    const route = { page, playerId: null, tab: "overview" };
    for (const features of [undefined, {}, { [feature]: false }, { [feature]: "true" }, { [feature]: 1 }, { traditionalScouting: true }]) assert.equal(routeAllowed(route, features), false, page);
    assert.equal(routeAllowed(route, { [feature]: true }), true, page);
    for (const other of cases.filter(item => item.feature !== feature)) assert.equal(routeAllowed(route, { [other.feature]: true }), false, page + " needs its own flag");
  }
  assert.equal(routeAllowed(parseManagementRoute("#/team-stats"), {}), false);
  // Unsupported top-level feature URLs normalize to home, never to restricted content.
  for (const path of ["game-log", "advanced"]) assert.equal(parseManagementRoute("#/" + path).page, "home");
});

test("roster and recruit profile tabs enforce locks independently of list navigation and other flags", () => {
  for (const page of ["roster", "recruiting"]) {
    assert.equal(routeAllowed(parseManagementRoute("#/" + page), {}), true);
    for (const tab of ["overview", "statistics", "scouting"]) assert.equal(routeAllowed(parseManagementRoute("#/" + page + "/player/p-02?tab=" + tab), {}), true);
    for (const [tab, feature] of [["game-log", "gameLog"], ["advanced", "advancedAnalytics"]]) {
      const route = parseManagementRoute("#/" + page + "/player/p-02?tab=" + tab);
      assert.equal(routeAllowed(route, undefined), false);
      assert.equal(routeAllowed(route, { teamStats: true }), false);
      assert.equal(routeAllowed(route, { [feature]: true }), true);
      assert.equal(routeAllowed(route, { [feature]: false }), false, "disabling access relocks an existing URL");
    }
  }
});

const formats = [
  ["money", 125000.4, "$125,000", "$0"],
  ["percent", 42.56, "42.6", "0.0"],
  ["percent1", 42.56, "42.6", "0.0"],
  ["decimal", 14.86, "14.9", "0.0"],
  ["average", 14.86, "14.9", "0.0"],
  ["decimal1", 14.86, "14.9", "0.0"],
  ["decimal2", 3.456, "3.46", "0.00"],
  ["three-decimal", 0.2876, ".288", ".000"],
  ["decimal3", 0.2876, ".288", ".000"],
];

test("all nine stat formats preserve numeric zero and render sport-appropriate precision", () => {
  for (const [format, numeric, expected, zero] of formats) {
    assert.equal(statValue({ stats: { sample: numeric } }, { key: "sample", format }), expected, format);
    assert.equal(statValue({ stats: { sample: 0 } }, { key: "sample", format }), zero, format + " zero");
  }
  assert.equal(statValue({ stats: { gp: 30 } }, { key: "gp" }), "30");
  assert.equal(statValue({ stats: { sacks: 4.5 } }, { key: "sacks" }), "4.5");
  assert.equal(statValue({ stats: { ip: "22.1" } }, { key: "ip" }), "22.1", "baseball innings are outs notation, not a rounded decimal");
  assert.equal(statValue({ salary: 85000, stats: {} }, { key: "salary" }), "$85,000");
  assert.equal(statValue({ salary: 85000, stats: {} }, { key: "salary" }, "EUR"), "€85,000");
  assert.equal(statValue({ stats: { sample: 125000 } }, { key: "sample", format: "money" }, "EUR"), "€125,000");
  assert.equal(statValue({ age: 26, stats: {} }, { key: "age" }), "26");
  assert.equal(statValue({ gp: 99, stats: { gp: 0 } }, { key: "gp" }), "0", "a legitimate zero stat takes precedence over a player fallback");
});

test("all nine stat formats show an em dash for absent, null or non-finite numeric observations", () => {
  for (const [format] of formats) for (const value of [undefined, null, NaN, Infinity, -Infinity]) {
    assert.equal(statValue({ stats: { sample: value } }, { key: "sample", format }), "—", format + " " + value);
  }
  assert.equal(statValue({}, { key: "sample" }), "—");
  assert.equal(statValue({ salary: null, stats: {} }, { key: "salary" }), "—");
});

test("basketball derived figures use the same totals and leave undefined rates unreported", () => {
  const player = { stats: { gp: 20, minutes: 627, turnovers: 43, threePm: 31, threePa: 87, ftm: 48, fta: 57 } };
  assert.equal(statValue(player, { key: "minPerGame", format: "decimal1" }), "31.4");
  assert.equal(statValue(player, { key: "turnoversPerGame", format: "decimal1" }), "2.1");
  assert.equal(statValue(player, { key: "threePct", format: "percent1" }), "35.6");
  assert.equal(statValue(player, { key: "ftPct", format: "percent1" }), "84.2");
  const keys = ["minPerGame", "turnoversPerGame", "threePct", "ftPct"];
  for (const key of keys) {
    assert.equal(statValue({ stats: { gp: 0, threePa: 0, fta: 0 } }, { key, format: "decimal1" }), "—", key + " zero denominator");
    assert.equal(statValue({ stats: { gp: 20, threePa: 10, fta: 10 } }, { key, format: "decimal1" }), "—", key + " missing numerator");
    assert.equal(statValue({ stats: { gp: 20, minutes: null, turnovers: null, threePa: 10, threePm: null, fta: 10, ftm: null } }, { key, format: "decimal1" }), "—", key + " null numerator");
    assert.equal(statValue({ stats: { gp: 20, minutes: 0, turnovers: 0, threePa: 10, threePm: 0, fta: 10, ftm: 0 } }, { key, format: "decimal1" }), "0.0", key + " genuine zero");
  }
});

test("currency formatting distinguishes recruiting funds, negative previews and configurable currency", () => {
  assert.equal(money(420000), "$420,000");
  assert.equal(money(0), "$0");
  assert.equal(money(null), "$0");
  assert.equal(money(undefined), "$0");
  assert.equal(money(-15000), "-$15,000");
  assert.equal(money(125000.6), "$125,001");
  assert.equal(money(2500, "EUR"), "€2,500");
});

test("player heights remain readable across sport sizes and foot boundaries", () => {
  assert.equal(heightLabel(59), "4′ 11″");
  assert.equal(heightLabel(60), "5′ 0″");
  assert.equal(heightLabel(68), "5′ 8″");
  assert.equal(heightLabel(71.5), "5′ 11.5″");
  assert.equal(heightLabel(72), "6′ 0″");
  assert.equal(heightLabel(84), "7′ 0″");
});

// Run the real controller with a small DOM adapter. Exposing its closures is the
// only controller change: rendering, guards, mutation handling and event binding
// remain the production implementation. This establishes behavior, not layout.
const controllerSource = (await readFile(new URL("../site/assets/management.js", import.meta.url), "utf8"))
  .replace(/^import .+;\n/gm, "")
  .replace(/^export /gm, "")
  .replace("return Object.freeze({ dispose, get busy() { return busy; } });", "return Object.freeze({ dispose, get busy() { return busy; }, testing: { mutate, reload, retry, blocked, openSigning } });");
const leagueSource = await readFile(new URL("../backend/apps_script/League.gs", import.meta.url), "utf8");
const leagueContext = vm.createContext({});
vm.runInContext(leagueSource, leagueContext);
const LeagueCore = leagueContext.LeagueCore;
const clone = value => structuredClone(value);
const fixtureOrganization = { organizationId: "org-controller-fixture", sport: "basketball", homeCity: "Fictional Grove", nickname: "Mustangs", primaryColor: "#183D82", secondaryColor: "#78C5FC", logoId: "mustangs", creationStatus: "created", createdAt: "2026-12-19T18:00:00.000Z" };
function controllerRecord(currency = "USD", sport = "basketball") {
  const organization = { ...fixtureOrganization, sport: sport.replace(/^(mens|womens)-/, "") };
  const state = LeagueCore.create({ sport, organization, seed: "isolated-controller-seed-01", leagueId: "isolated-controller-league-01" });
  const league = Week2Core.gateLeague(clone(LeagueCore.project(state, organization)), false);
  league.config.currency = currency;
  league.config.currencyLabel = currency;
  return { gameId: "league-001", version: 2, sport: organization.sport, organization, league, features: { traditionalScouting: true, teamStats: false, gameLog: false, advancedAnalytics: false } };
}

const decodeText = value => value.replace(/&(?:amp|lt|gt|quot|#39);/g, entity => ({ "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'" })[entity]);
const voidElements = new Set(["input", "br", "hr", "img", "meta", "link"]);
class ControllerElement {
  constructor(document, tag = "div", attributes = {}) {
    this.ownerDocument = document;
    this.tagName = tag;
    this.attributes = { ...attributes };
    this.dataset = {};
    for (const [key, value] of Object.entries(attributes)) if (key.startsWith("data-")) this.dataset[key.slice(5).replace(/-([a-z])/g, (_, letter) => letter.toUpperCase())] = value;
    this.disabled = Object.hasOwn(attributes, "disabled");
    this.children = [];
    this.listeners = new Map();
    this.open = false;
    this.style = {};
    this.classList = { toggle: (key, enabled) => {
      const names = new Set((this.attributes.class || "").split(/\s+/).filter(Boolean));
      if (enabled) names.add(key); else names.delete(key);
      this.attributes.class = [...names].join(" ");
    }, add() {}, remove() {} };
  }
  getBoundingClientRect() { return { left: 100, top: 150, bottom: 190, width: 150, height: 40 }; }
  setAttribute(key, value) { this.attributes[key] = String(value); }
  getAttribute(key) { return this.attributes[key] ?? null; }
  set value(value) { this.currentValue = value; }
  get value() {
    if (this.currentValue !== undefined) return this.currentValue;
    if (this.tagName === "select") {
      const options = this.querySelectorAll("option");
      return (options.find(option => Object.hasOwn(option.attributes, "selected")) || options[0])?.attributes.value || "";
    }
    return this.attributes.value || "";
  }
  addEventListener(key, callback) { this.listeners.set(key, callback); }
  trigger(key, fields = {}) {
    const listener = this.listeners.get(key);
    assert.equal(typeof listener, "function", `${key} must use a real controller listener`);
    return listener({ currentTarget: this, target: this, preventDefault() {}, stopPropagation() {}, ...fields });
  }
  append(...elements) { for (const element of elements) { element.parentElement = this; this.children.push(element); } }
  remove() { if (this.parentElement) this.parentElement.children = this.parentElement.children.filter(child => child !== this); }
  showModal() { this.open = true; }
  close() { this.open = false; }
  focus() { this.ownerDocument.activeElement = this; }
  contains(element) { return this === element || this.children.some(child => typeof child !== "string" && child.contains(element)); }
  set textContent(value) { this.children = [String(value)]; }
  get textContent() { return this.children.map(child => typeof child === "string" ? child : child.textContent).join(""); }
  get innerHTML() { return escapeText(this.textContent); } // The adapter only needs restored button labels.
  set innerHTML(markup) {
    this.children = [];
    const stack = [this]; let end = 0;
    for (const match of String(markup).matchAll(/<(\/)?([A-Za-z][\w:-]*)([^>]*)>/g)) {
      if (match.index > end) stack.at(-1).children.push(decodeText(markup.slice(end, match.index)));
      end = match.index + match[0].length;
      if (match[1]) { if (stack.length > 1) stack.pop(); continue; }
      const attributes = Object.fromEntries([...match[3].matchAll(/([\w:-]+)(?:\s*=\s*"([^"]*)")?/g)].map(attribute => [attribute[1], decodeText(attribute[2] || "")]));
      const child = new ControllerElement(this.ownerDocument, match[2], attributes);
      stack.at(-1).append(child);
      if (!voidElements.has(match[2]) && !/\/\s*$/.test(match[3])) stack.push(child);
    }
    if (end < markup.length) stack.at(-1).children.push(decodeText(markup.slice(end)));
  }
  matches(selector) {
    const tag = selector.match(/^[a-z][\w-]*/i)?.[0];
    if (tag && tag !== this.tagName) return false;
    const id = selector.match(/#([\w-]+)/)?.[1];
    if (id && id !== this.attributes.id) return false;
    for (const [, name] of selector.matchAll(/\.([\w-]+)/g)) if (!(this.attributes.class || "").split(/\s+/).includes(name)) return false;
    for (const [, key, value] of selector.matchAll(/\[([^\]=]+)(?:="([^"]*)")?\]/g)) if (!Object.hasOwn(this.attributes, key) || value !== undefined && this.attributes[key] !== value) return false;
    return true;
  }
  querySelectorAll(selector) {
    const selectors = selector.split(",").map(item => item.trim());
    const found = [];
    for (const child of this.children) if (typeof child !== "string") {
      if (selectors.some(item => child.matches(item))) found.push(child);
      found.push(...child.querySelectorAll(selector));
    }
    return found;
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  closest(selector) { return this.matches(selector) ? this : this.parentElement?.closest(selector) || null; }
}

function controllerHarness(initialRecord = controllerRecord(), width = 1280) {
  let record = clone(initialRecord);
  const document = { activeElement: null, createElement(tag) { return new ControllerElement(document, tag); } };
  document.body = document.createElement("body");
  document.body.dataset = {};
  const root = document.createElement("div"); document.body.append(root);
  const listeners = new Map();
  const mediaBindings = { last: null, disposals: 0 };
  const location = { hash: "#/recruiting", pathname: "/game/", search: "" };
  const session = {
    get record() { return clone(record); },
    busy: false, hasPendingSave: false,
    refresh: async () => { record.version++; },
    retry: async () => { session.hasPendingSave = false; record.version++; },
  };
  const context = vm.createContext({ document, location, URLSearchParams, Intl, console, statHelp, renderWeekStatus, renderPoll, bindPoll, currentLeague, workingButton, workingNotice, renderBoardReport, bindBoardReport, renderPressRow, bindSportsCentral: (_root, options) => { mediaBindings.last = options; return () => mediaBindings.disposals++; }, bindPressRow: () => () => {}, renderSeasonHome, renderSeasonAnalysis, renderSeasonResults, renderPlayerSeason, bindSeasonEvents, setTimeout, clearTimeout, esc: escapeText, athleticText,
    window: { innerWidth: width, innerHeight: 844, scrollTo() {}, addEventListener: (name, fn) => listeners.set(name, fn), removeEventListener: name => listeners.delete(name) },
    history: { replaceState(_state, _title, url) { location.hash = url.startsWith("#") ? url : ""; } },
    createPortraitObserver: () => () => {}, renderLogo: async () => "",
  });
  vm.runInContext(controllerSource + "\nglobalThis.controllerFactory = createManagement;", context);
  const controller = context.controllerFactory({ root, session, onLogout() {} });
  return { root, document, session, controller, location, mediaBindings, flushHash() { listeners.get("hashchange")(); }, navigate(hash) { location.hash = hash; listeners.get("hashchange")(); } };
}

for (const failureCode of ["CONFLICT", "FINALIZED", "ALREADY_SIGNED"]) test(`${failureCode}: failed reload preserves blocking and recovery; successful reload restores controls`, async () => {
  const env = controllerHarness();
  const candidate = env.session.record.league.candidates.find(player => player.recruitable);
  try {
    await env.controller.testing.mutate(async () => { throw Object.assign(Error("Stale fixture"), { code: failureCode }); }, { type: "shortlist", playerId: candidate.id });
    assert.equal(env.controller.testing.blocked(), true);
    assert.ok(env.root.querySelector("[data-reload]"));
    assert.ok(env.root.querySelectorAll("[data-shortlist]").length > 0, "the board contains actual shortlist controls");
    assert.ok(env.root.querySelectorAll("[data-shortlist]").every(button => button.disabled));
    let attempts = 0;
    await env.controller.testing.mutate(async () => { attempts++; }, { type: "shortlist", playerId: candidate.id });
    assert.equal(attempts, 0, "known stale state cannot issue another mutation");
    env.session.refresh = async () => { throw Object.assign(Error("Offline fixture"), { code: "TRANSPORT", uncertain: true }); };
    await env.controller.testing.reload();
    assert.equal(env.controller.testing.blocked(), true, "failed refresh must not clear a known conflict");
    const reload = env.root.querySelector("[data-reload]");
    assert.ok(reload, "reload remains available after a failed refresh");
    assert.equal(reload.disabled, false);
    assert.ok(env.root.querySelectorAll("[data-shortlist]").every(button => button.disabled));
    env.session.refresh = async () => {};
    await env.controller.testing.reload();
    assert.equal(env.controller.testing.blocked(), false);
    assert.equal(env.root.querySelector("[data-reload]"), null);
    assert.equal(env.root.querySelector("[data-retry]"), null);
    assert.ok(env.root.querySelectorAll("[data-shortlist]").every(button => !button.disabled));
    await env.controller.testing.mutate(async () => { attempts++; }, { type: "shortlist", playerId: candidate.id });
    assert.equal(attempts, 1, "successful refresh restores normal mutation flow");
  } finally { env.controller.dispose(); }
});

test("uncertain save remains blocked through failed retry and failed reload, then pending retry recovers", async () => {
  const env = controllerHarness();
  const candidate = env.session.record.league.candidates[0];
  try {
    await env.controller.testing.mutate(async () => { env.session.hasPendingSave = true; throw Object.assign(Error("Response lost fixture"), { code: "TRANSPORT", uncertain: true }); }, { type: "shortlist", playerId: candidate.id });
    assert.equal(env.controller.testing.blocked(), true);
    assert.ok(env.root.querySelector("[data-retry]"));
    assert.ok(env.root.querySelector("[data-reload]"));
    let retries = 0;
    env.session.retry = async () => { retries++; throw Object.assign(Error("Still offline fixture"), { code: "TRANSPORT", uncertain: true }); };
    await env.controller.testing.retry();
    assert.equal(retries, 1);
    assert.equal(env.controller.testing.blocked(), true);
    assert.ok(env.root.querySelector("[data-retry]"));
    env.session.refresh = async () => { throw Object.assign(Error("Read failed fixture"), { code: "TRANSPORT", uncertain: true }); };
    await env.controller.testing.reload();
    assert.ok(env.root.querySelector("[data-retry]"));
    assert.ok(env.root.querySelector("[data-reload]"));
    env.session.retry = async () => { retries++; env.session.hasPendingSave = false; };
    await env.controller.testing.retry();
    assert.equal(retries, 2);
    assert.equal(env.controller.testing.blocked(), false);
    assert.equal(env.root.querySelector("[data-retry]"), null);
    assert.equal(env.root.querySelector("[data-reload]"), null);
    assert.match(env.root.textContent, /Progress saved/);
  } finally { env.controller.dispose(); }
});

test("configured EUR renders throughout home, roster, recruiting, player contract and signing confirmation", () => {
  const record = controllerRecord("EUR");
  const env = controllerHarness(record);
  try {
    for (const route of ["#/home", "#/roster", "#/recruiting", "#/roster/player/" + record.league.roster[0].id]) {
      env.navigate(route);
      assert.ok(env.root.textContent.includes("€"), route + " formats actual money with configured currency");
      assert.equal(env.root.textContent.includes("$"), false, route + " does not silently use USD");
      assert.match(env.root.textContent, /Currency: EUR/);
    }
    env.navigate("#/recruiting");
    const player = record.league.candidates.find(candidate => candidate.recruitable);
    assert.ok(player);
    env.controller.testing.openSigning(player.id);
    const dialog = env.document.body.querySelector("dialog");
    assert.equal(dialog.open, true);
    assert.ok(dialog.textContent.includes(money(player.salary, "EUR")));
    assert.ok(dialog.textContent.includes(money(record.league.budget - player.salary, "EUR")));
    assert.equal(dialog.textContent.includes("$"), false);
  } finally { env.controller.dispose(); }
});

const sportVariants = ['mens-basketball', 'womens-basketball', 'mens-soccer', 'womens-soccer', 'mens-volleyball', 'womens-volleyball', 'football', 'baseball', 'softball'];
const playerIds = players => players.map(player => player.id);
const comparisonValue = (player, key) => {
  if (key === 'number') return Number(player.number);
  const value = Object.hasOwn(player.stats || {}, key) ? player.stats[key] : player[key];
  if (key === 'ip' && typeof value === 'string') {
    const [innings, outs] = value.split('.').map(Number);
    return innings * 3 + outs;
  }
  return value;
};
function assertOrdered(players, key, direction, original) {
  const originalIndex = new Map(original.map((player, index) => [player.id, index]));
  const present = value => value != null && (typeof value !== 'number' || Number.isFinite(value));
  let missing = false;
  let previous;
  for (const player of players) {
    const value = comparisonValue(player, key);
    if (!present(value)) { missing = true; continue; }
    assert.equal(missing, false, key + ' keeps missing values after all observations');
    if (previous) {
      const prior = comparisonValue(previous, key);
      const comparison = typeof value === 'string' ? prior.localeCompare(value, 'en', { sensitivity: 'base', numeric: true }) : prior - value;
      assert.ok(direction === 'asc' ? comparison <= 0 : comparison >= 0, key + ' ' + direction + ' compares raw observations');
      if (comparison === 0) assert.ok(originalIndex.get(previous.id) < originalIndex.get(player.id), 'Equal values retain their original order');
    }
    previous = player;
  }
}

test('all nine sports sort every configured statistic plus numeric and text player columns in both directions', () => {
  for (const sport of sportVariants) {
    const league = controllerRecord('USD', sport).league;
    for (const players of [league.roster, league.candidates]) {
      const original = JSON.stringify(players);
      for (const key of new Set(['name', 'position', 'number', 'age', 'salary', ...league.config.statColumns.map(column => column.key)])) {
        for (const direction of ['asc', 'desc']) {
          const sorted = filterAndSortPlayers(players, { sortKey: key, direction });
          assert.notEqual(sorted, players, 'Sorting returns a new array');
          assert.deepEqual([...playerIds(sorted)].sort(), [...playerIds(players)].sort(), sport + ' retains all players');
          assertOrdered(sorted, key, direction, players);
        }
      }
      assert.equal(JSON.stringify(players), original, sport + ' source records remain untouched');
    }
  }
});

test('sorting uses raw numeric values, genuine zeros, baseball outs and stable missing-value placement', () => {
  const players = [
    { id: 'ten', name: 'Zulu', number: '10', salary: 100000, stats: { sample: 10, ip: '22.2' } },
    { id: 'zero', name: 'Alpha', number: '02', salary: 9000, stats: { sample: 0, ip: '9.1' } },
    { id: 'two', name: 'Beta', number: '01', salary: 85000, stats: { sample: 2, ip: '100.0' } },
    { id: 'same', name: 'Beta', number: '03', salary: 85000, stats: { sample: 2, ip: '22.1' } },
    { id: 'null', name: 'Missing', number: '04', stats: { sample: null } },
    { id: 'missing', name: 'Absent', number: '05', stats: {} },
    { id: 'invalid', name: 'Invalid', number: '06', stats: { sample: NaN } },
  ];
  assert.deepEqual(playerIds(filterAndSortPlayers(players, { sortKey: 'sample' })), ['zero', 'two', 'same', 'ten', 'null', 'missing', 'invalid']);
  assert.deepEqual(playerIds(filterAndSortPlayers(players, { sortKey: 'sample', direction: 'desc' })), ['ten', 'two', 'same', 'zero', 'null', 'missing', 'invalid']);
  assert.deepEqual(playerIds(filterAndSortPlayers(players.slice(0, 4), { sortKey: 'salary' })), ['zero', 'two', 'same', 'ten']);
  assert.deepEqual(playerIds(filterAndSortPlayers(players.slice(0, 4), { sortKey: 'number' })), ['two', 'zero', 'same', 'ten']);
  assert.deepEqual(playerIds(filterAndSortPlayers(players.slice(0, 4), { sortKey: 'name' })), ['zero', 'two', 'same', 'ten']);
  assert.deepEqual(playerIds(filterAndSortPlayers(players.slice(0, 4), { sortKey: 'ip' })), ['zero', 'same', 'ten', 'two']);
  assert.equal(rawPlayerValue(players[0], 'ip'), 68);
  assert.equal(rawPlayerValue(players[1], 'number'), 2);
  assert.equal(rawPlayerValue(players[1], 'sample'), 0);
  assert.equal(rawPlayerValue(players[0], 'shortlist', { shortlistIds: ['ten'] }), 1);
  assert.equal(rawPlayerValue(players[1], 'shortlist', { shortlistIds: ['ten'] }), 0);
  assert.equal(rawPlayerValue({ stats: { gp: 20, minutes: 627, threePm: 0, threePa: 10 } }, 'minPerGame'), 31.35);
  assert.equal(rawPlayerValue({ stats: { threePm: 0, threePa: 10 } }, 'threePct'), 0);
  assert.equal(rawPlayerValue({ stats: { threePm: 0, threePa: 0 } }, 'threePct'), null);
});

test('all nine sports combine role and shortlist filters before sorting without mutating either board', () => {
  for (const sport of sportVariants) {
    const league = controllerRecord('USD', sport).league;
    const position = league.candidates[0].position;
    const included = league.candidates.filter(player => player.position === position).slice(0, 2);
    const shortlistIds = [...included.map(player => player.id), league.candidates.find(player => player.position !== position).id];
    const before = JSON.stringify(league);
    const filtered = filterAndSortPlayers(league.candidates, { position, shortlistOnly: true, shortlistIds, sortKey: 'salary', direction: 'desc' });
    assert.equal(filtered.length, 2, sport);
    assert.ok(filtered.every(player => player.position === position && shortlistIds.includes(player.id)));
    assertOrdered(filtered, 'salary', 'desc', league.candidates);
    const roster = filterAndSortPlayers(league.roster, { sortKey: 'name' });
    assert.equal(roster.length, league.roster.length, sport + ' recruit filters cannot affect the roster helper input');
    assert.equal(JSON.stringify(league), before);
    assert.notEqual(filterAndSortPlayers(league.roster), league.roster, 'Even an unsorted view returns an independent array');
  }
});

function boardRows(env) { return env.root.querySelector('tbody')?.querySelectorAll('tr') || []; }
function boardIds(env) { return boardRows(env).map(row => row.dataset.selectPlayer); }
function click(env, element) {
  assert.ok(element, 'Expected an actual rendered control');
  const previous = env.location.hash;
  element.trigger('click');
  if (env.location.hash !== previous) env.flushHash();
}
function filterPosition(env, board, position) {
  const select = env.root.querySelector('[data-position-board="' + board + '"]');
  assert.ok(select, board + ' exposes a position control');
  select.value = position;
  select.trigger('change');
}
function sortHeader(env, board, key) { return env.root.querySelector('[data-sort-board="' + board + '"][data-sort-key="' + key + '"]'); }

for (const sport of sportVariants) test(`${sport}: real board controls preserve independent filters, sorting and selection through profile/back`, () => {
  const record = controllerRecord('USD', sport);
  const rosterPosition = record.league.roster.find(player => record.league.roster.filter(other => other.position === player.position).length > 1).position;
  const recruitPosition = record.league.candidates[0].position;
  const shortlist = record.league.candidates.filter(player => player.position === recruitPosition).slice(0, 2);
  record.league.shortlistIds = shortlist.map(player => player.id);
  const env = controllerHarness(record, 375);
  try {
    env.navigate('#/roster');
    filterPosition(env, 'roster', rosterPosition);
    click(env, sortHeader(env, 'roster', 'salary'));
    assert.equal(sortHeader(env, 'roster', 'salary').parentElement.getAttribute('aria-sort'), 'ascending');
    click(env, sortHeader(env, 'roster', 'salary'));
    assert.equal(sortHeader(env, 'roster', 'salary').parentElement.getAttribute('aria-sort'), 'descending');
    const rosterBefore = boardIds(env);
    const expectedRoster = record.league.roster.filter(player => player.position === rosterPosition);
    assert.deepEqual([...rosterBefore].sort(), playerIds(expectedRoster).sort());
    assertOrdered(rosterBefore.map(id => record.league.roster.find(player => player.id === id)), 'salary', 'desc', record.league.roster);
    const selectedRoster = rosterBefore.at(-1);
    click(env, boardRows(env).find(row => row.dataset.selectPlayer === selectedRoster));
    click(env, env.root.querySelector('[data-profile="' + selectedRoster + '"]'));
    assert.ok(env.root.querySelector('[data-back-list]'));
    click(env, env.root.querySelector('[data-back-list]'));
    assert.deepEqual(boardIds(env), rosterBefore);
    assert.equal(env.root.querySelector('[data-position-board="roster"]').value, rosterPosition);
    assert.equal(env.root.querySelector('[data-select-player="' + selectedRoster + '"]').getAttribute('aria-selected'), 'true');

    env.navigate('#/recruiting');
    assert.equal(env.root.querySelector('[data-position-board="recruiting"]').value, '', 'Recruit board has independent filter defaults');
    assert.equal(sortHeader(env, 'recruiting', 'salary').parentElement.getAttribute('aria-sort'), 'none');
    filterPosition(env, 'recruiting', recruitPosition);
    click(env, env.root.querySelector('#shortlist-filter'));
    const mobileSort = env.root.querySelector('[data-sort-select="recruiting"]');
    mobileSort.value = 'name';
    mobileSort.trigger('change');
    assert.equal(sortHeader(env, 'recruiting', 'name').parentElement.getAttribute('aria-sort'), 'ascending', 'Mobile choice synchronizes the table header');
    const recruitsBefore = boardIds(env);
    assert.deepEqual([...recruitsBefore].sort(), playerIds(shortlist).sort());
    assertOrdered(recruitsBefore.map(id => record.league.candidates.find(player => player.id === id)), 'name', 'asc', record.league.candidates);
    const selectedRecruit = recruitsBefore.at(-1);
    click(env, boardRows(env).find(row => row.dataset.selectPlayer === selectedRecruit));
    click(env, env.root.querySelector('[data-profile="' + selectedRecruit + '"]'));
    click(env, env.root.querySelector('[data-back-list]'));
    assert.deepEqual(boardIds(env), recruitsBefore);
    assert.equal(env.root.querySelector('#shortlist-filter').getAttribute('aria-pressed'), 'true');
    assert.equal(env.root.querySelector('[data-position-board="recruiting"]').value, recruitPosition);
    assert.equal(env.root.querySelector('[data-sort-select="recruiting"]').value, 'name');
    assert.equal(env.root.querySelector('[data-select-player="' + selectedRecruit + '"]').getAttribute('aria-selected'), 'true');
    env.navigate('#/roster');
    assert.deepEqual(boardIds(env), rosterBefore, 'Recruit controls cannot overwrite roster state');
    assert.equal(sortHeader(env, 'roster', 'salary').parentElement.getAttribute('aria-sort'), 'descending');
    env.navigate('#/recruiting');
    assert.deepEqual(boardIds(env), recruitsBefore, 'Roster navigation cannot overwrite recruit state');
  } finally { env.controller.dispose(); }
});

test('all sport board headers remain structured, keyboard-operable controls in the mobile DOM', () => {
  for (const sport of sportVariants) {
    const env = controllerHarness(controllerRecord('USD', sport), 375);
    try {
      for (const board of ['roster', 'recruiting']) {
        env.navigate('#/' + board);
        const headers = env.root.querySelectorAll('th');
        assert.ok(headers.length >= 8, sport + ' ' + board);
        for (const header of headers) {
          assert.equal(header.getAttribute('scope'), 'col');
          assert.equal(header.getAttribute('aria-sort'), 'none');
          assert.notEqual(header.getAttribute('aria-hidden'), 'true');
          const button = header.querySelector('[data-sort-key]');
          assert.ok(button, 'Each visible column has a sort control');
          assert.equal(button.tagName, 'button');
          assert.equal(button.getAttribute('type'), 'button');
          assert.ok((button.getAttribute('aria-label') || button.textContent).trim(), 'Sorting has an accessible name');
          button.focus();
          assert.equal(env.document.activeElement, button, 'Native button remains a keyboard focus target');
        }
        const table = env.root.querySelector('table');
        assert.ok(table.getAttribute('aria-label'));
        const scroll = table.parentElement;
        assert.equal(scroll.getAttribute('tabindex'), '0', 'Mobile horizontal scroll can receive keyboard focus');
        assert.ok(scroll.getAttribute('aria-label'));
        const mobileSort = env.root.querySelector('[data-sort-select="' + board + '"]');
        assert.ok(mobileSort, 'Mobile layout offers all columns even when CSS hides a table column');
        assert.deepEqual(mobileSort.querySelectorAll('option').map(option => option.value), ['', ...headers.map(header => header.querySelector('[data-sort-key]').dataset.sortKey)]);
        assert.equal(env.root.querySelector('[data-sort-direction="' + board + '"]').disabled, true, 'Direction is unavailable until a column is selected');
      }
    } finally { env.controller.dispose(); }
  }
});

test('mobile sort selection, direction, table headers and original-order reset share the actual board state', () => {
  const record = controllerRecord();
  const env = controllerHarness(record, 375);
  try {
    for (const board of ['roster', 'recruiting']) {
      env.navigate('#/' + board);
      const original = board === 'roster' ? record.league.roster : record.league.candidates;
      const select = env.root.querySelector('[data-sort-select="' + board + '"]');
      select.value = 'age';
      select.trigger('change');
      assertOrdered(boardIds(env).map(id => original.find(player => player.id === id)), 'age', 'asc', original);
      assert.equal(sortHeader(env, board, 'age').parentElement.getAttribute('aria-sort'), 'ascending');
      assert.equal(env.root.querySelector('[data-sort-direction="' + board + '"]').disabled, false);
      click(env, env.root.querySelector('[data-sort-direction="' + board + '"]'));
      assertOrdered(boardIds(env).map(id => original.find(player => player.id === id)), 'age', 'desc', original);
      assert.equal(sortHeader(env, board, 'age').parentElement.getAttribute('aria-sort'), 'descending');
      assert.equal(env.root.querySelector('[data-sort-select="' + board + '"]').value, 'age');
      click(env, sortHeader(env, board, 'age'));
      assert.equal(sortHeader(env, board, 'age').parentElement.getAttribute('aria-sort'), 'ascending');
      assert.match(env.root.querySelector('[data-sort-direction="' + board + '"]').textContent, /Ascending/);
      const reset = env.root.querySelector('[data-sort-select="' + board + '"]');
      reset.value = '';
      reset.trigger('change');
      assert.deepEqual(boardIds(env), playerIds(original), 'Original order restores the saved array order');
      assert.equal(env.root.querySelector('[data-sort-direction="' + board + '"]').disabled, true);
      assert.ok(env.root.querySelectorAll('th').every(header => header.getAttribute('aria-sort') === 'none'));
    }
  } finally { env.controller.dispose(); }
});

function week2Record(sport = 'basketball', completed = true) {
  const record = controllerRecord('USD', sport);
  record.league = Week2Core.gateLeague(record.league, true);
  if (completed) { record.league.complete = true; record.league.totalSpots = record.league.roster.length; record.league.openings = []; }
  record.features = { ...record.features, recruiting: true, recruitingHistory: true, statisticalRates: true, playerComparisons: true, startingLineup: true };
  return record;
}
function chooseThree(league) {
  const decisions = [], used = new Set();
  for (const slot of league.lineupConfig.slots) {
    const eligible = league.roster.filter(player => slot.positions.includes(player.position));
    const starter = eligible.find(player => !used.has(player.id));
    const alternative = eligible.find(player => player.id !== starter?.id);
    const rate = league.rates.find(rate => Number.isFinite(starter?.rateValues[rate.id]?.value) && Number.isFinite(alternative?.rateValues[rate.id]?.value));
    if (!starter || !alternative || !rate) continue;
    decisions.push({ slotId: slot.id, starterId: starter.id, alternativeId: alternative.id, rateId: rate.id }); used.add(starter.id);
    if (decisions.length === 3) break;
  }
  return decisions;
}

test('weekly routes require explicit history and starting lineup permissions without restricting the basic roster', () => {
  for (const [page, feature] of [['recruiting-history', 'recruitingHistory'], ['lineup', 'startingLineup']]) {
    const route = parseManagementRoute('#/' + page);
    assert.equal(route.page, page);
    assert.equal(routeAllowed(route, {}), false);
    assert.equal(routeAllowed(route, { [feature]: true }), true);
    assert.equal(routeAllowed(route, { [feature]: false }), false);
  }
  assert.equal(routeAllowed(parseManagementRoute('#/roster'), { recruiting: false, startingLineup: false }), true);
  assert.equal(routeAllowed(parseManagementRoute('#/roster/player/synthetic?tab=scouting'), { recruiting: false }), false);
});

test('all nine sports use the server rate values for stable numeric sorting, formulas and total display', () => {
  for (const sport of sportVariants) {
    const league = week2Record(sport).league;
    for (const rate of league.rates) {
      const players = league.roster.filter(player => Object.hasOwn(player.rateValues, rate.id));
      const sorted = filterAndSortPlayers(players, { sortKey: 'rate:' + rate.id, direction: 'desc' });
      let previous = Infinity, missing = false;
      for (const player of sorted) {
        const observation = player.rateValues[rate.id];
        assert.equal(statValue(player, { rateId: rate.id, mode: 'rates' }), observation.display);
        assert.equal(statValue(player, { rateId: rate.id, mode: 'totals' }), observation.numerator == null ? '—' : String(observation.numerator));
        assert.equal(typeof observation.formula, 'string');
        if (observation.value == null) { missing = true; continue; }
        assert.equal(missing, false, sport + ' missing rate stays last');
        assert.ok(observation.value <= previous); previous = observation.value;
      }
    }
    const decisions = chooseThree(league);
    assert.equal(decisions.length, 3, sport + ' supports three choices before additional recruiting');
    const preview = previewLineup(league.roster, league.lineupConfig.slots, decisions);
    assert.deepEqual(preview, Week2Core.fill(league.roster, league.lineupConfig, decisions), sport + ' preview equals authoritative assignments');
    const ids = preview.map(item => item.playerId).filter(Boolean);
    assert.equal(new Set(ids).size, ids.length);
    for (const decision of decisions) assert.equal(preview.find(item => item.slotId === decision.slotId).playerId, decision.starterId);
  }
});

test('rate sorting handles zero, absent and unavailable observations without displaying a fabricated rate', () => {
  const players = [{ id: 'absent' }, { id: 'zero', rateValues: { 'made:attempt': { value: 0, numerator: 0, denominator: 2, display: '0.0%', formula: '0 / 2 = 0.0%' } } }, { id: 'undefined', rateValues: { 'made:attempt': { value: null, numerator: 0, denominator: 0, display: 'Unavailable' } } }];
  assert.deepEqual(filterAndSortPlayers(players, { sortKey: 'rate:made:attempt', direction: 'desc' }).map(player => player.id), ['zero', 'absent', 'undefined']);
  assert.equal(statValue(players[0], { rateId: 'made:attempt', mode: 'rates' }), '—');
  assert.equal(statValue(players[1], { rateId: 'made:attempt', mode: 'rates' }), '0.0%');
  assert.equal(statValue(players[2], { rateId: 'made:attempt', mode: 'rates' }), 'Unavailable');
});

for (const sport of sportVariants) test(`${sport}: Week 2 roster and lineup controls render accessible totals, appropriate rates and three decisions`, () => {
  const record = week2Record(sport), env = controllerHarness(record, 375);
  try {
    env.navigate('#/roster');
    assert.equal(env.root.querySelector('[data-rate-mode="roster"]'), null);
    assert.ok(env.root.querySelector('th.rate-total'));
    assert.ok(env.root.querySelector('th.calculated-rate'));
    const position = record.league.roster[0].position;
    filterPosition(env, 'roster', position);
    const statistic = env.root.querySelector('[data-rate-statistic="roster"]');
    assert.ok(statistic);
    const allowed = record.league.rates.filter(rate => rate.positions.includes(position));
    for (const option of statistic.querySelectorAll('option')) assert.ok(allowed.some(rate => rate.statistic === option.value), sport + ' position-specific statistic');
    // The fixture selector implements exact attributes, so inspect native control data.
    const buttons = env.root.querySelectorAll('[data-sort-key]');
    const rateButton = buttons.find(button => button.dataset.sortKey.startsWith('rate:'));
    assert.ok(rateButton); click(env, rateButton);
    assert.ok(env.root.querySelector('.rate-calculation'), 'Calculated cells keep formulas and opportunities visible');
    env.navigate('#/lineup');
    assert.equal(env.root.querySelectorAll('.decision-editor').length, 3);
    assert.match(env.root.textContent, /0 of 3 starting decisions completed/);
    assert.equal(env.root.querySelector('[data-save-lineup="confirm"]').disabled, true);
    assert.ok(env.root.textContent.includes(record.league.lineupConfig.label));
  } finally { env.controller.dispose(); }
});

test('real lineup editor progresses through three choices, compares totals and sends only explicit decisions for saving', async () => {
  const record = week2Record(), decisions = chooseThree(record.league), env = controllerHarness(record);
  let sent;
  env.session.saveLineup = async (choices, confirmed) => { sent = { choices: clone(choices), confirmed }; };
  try {
    env.navigate('#/lineup');
    for (const [index, decision] of decisions.entries()) {
      for (const field of ['slotId', 'starterId', 'alternativeId', 'rateId']) {
        const select = env.root.querySelector('[data-decision-index="' + index + '"][data-decision-field="' + field + '"]');
        select.value = decision[field]; select.trigger('change');
      }
      assert.match(env.root.textContent, new RegExp((index + 1) + ' of 3 starting decisions completed'));
      assert.ok(env.root.querySelector('[aria-label="Eligible player totals"]'));
    }
    assert.equal(env.root.querySelector('[data-save-lineup="confirm"]').disabled, false);
    assert.equal(env.root.querySelector('[data-week-complete="2"]'), null, 'three local choices still need confirmation');
    click(env, env.root.querySelector('[data-save-lineup="confirm"]'));
    assert.ok(env.root.querySelector('[data-save-lineup="confirm"].is-working'));
    await Promise.resolve(); await Promise.resolve();
    assert.deepEqual(JSON.parse(JSON.stringify(sent)), { choices: decisions, confirmed: true });
  } finally { env.controller.dispose(); }
});

test('recruiting history preserves signed and unsigned categories, comparison and honest missing interview records', () => {
  const record = week2Record('basketball', false);
  record.league.recruitingHistory[0].status = 'signed';
  record.league.recruitingHistory[1].status = 'shortlisted';
  record.league.recruitingHistory[0].interviewHistoryAvailable = false;
  record.league.recruitingHistory[0].interviews = [{ questionId: 'role', recordedAt: '2026-12-21T00:00:00Z' }];
  const env = controllerHarness(record);
  try {
    env.navigate('#/recruiting-history');
    assert.match(env.root.textContent, /Signed/);
    assert.match(env.root.textContent, /Shortlisted/);
    assert.match(env.root.textContent, /Other available/);
    assert.match(env.root.textContent, /this does not mean you considered them/);
    assert.match(env.root.textContent, /Earlier interview activity unavailable/);
    assert.equal(env.root.querySelectorAll('.history-player').length, 2);
    assert.equal(env.root.querySelector('th.rate-total'), null);
    assert.equal(env.root.querySelector('th.calculated-rate'), null);
    const status = env.root.querySelector('[data-history-status]'); status.value = 'signed'; status.trigger('change');
    assert.equal(env.root.querySelector('.history-table').querySelectorAll('tbody')[0].querySelectorAll('tr').length, 1);
  } finally { env.controller.dispose(); }
});

const homeAssignmentCases = [
  { label: 'only Week 1 open', recruiting: true, lineup: false, complete: false, confirmed: false, card: '1', behind: false },
  { label: 'both weeks open and recruiting unfinished', recruiting: true, lineup: true, complete: false, confirmed: false, card: '1', behind: true },
  { label: 'recruiting completed and lineup draft has three decisions', recruiting: true, lineup: true, complete: true, confirmed: false, card: '2', behind: false },
  { label: 'both assignments complete', recruiting: true, lineup: true, complete: true, confirmed: true, card: null, behind: false },
  { label: 'earlier unfinished week locked while later week is open', recruiting: false, lineup: true, complete: false, confirmed: false, card: null, behind: true },
  { label: 'next week locked with its lineup redacted', recruiting: true, lineup: false, complete: true, confirmed: null, card: null, behind: false },
  { label: 'lineup already confirmed but recruiting still unfinished', recruiting: true, lineup: true, complete: false, confirmed: true, card: '1', behind: true },
  { label: 'both weeks locked', recruiting: false, lineup: false, complete: false, confirmed: null, card: null, behind: false },
];
const homeAssignmentFixture = controllerRecord();
for (const scenario of homeAssignmentCases) test('team home assignment: ' + scenario.label, () => {
  const record = clone(homeAssignmentFixture);
  Object.assign(record.features, { recruiting: scenario.recruiting, startingLineup: scenario.lineup });
  record.league.complete = scenario.complete;
  record.league.lineup = scenario.confirmed === null ? null : { confirmed: scenario.confirmed, decisions: [{}, {}, {}] };
  const before = clone(record), env = controllerHarness(record, 375);
  try {
    env.navigate('#/home');
    const cards = env.root.querySelectorAll('[data-assignment-week]');
    assert.deepEqual(cards.map(card => card.dataset.assignmentWeek), scenario.card ? [scenario.card] : []);
    const notice = env.root.querySelector('.assignment-notice');
    assert.equal(!!notice, scenario.behind);
    if (notice) {
      assert.match(notice.textContent, /YOU’RE BEHIND ON ASSIGNMENTS/);
      assert.equal(notice.getAttribute('role'), 'status');
    }
    if (!scenario.recruiting && !scenario.complete) assert.match(env.root.textContent, /Week 1 recruiting is currently locked/);
    if (scenario.behind && !scenario.recruiting) assert.match(notice.textContent, /Ask your instructor to reopen Week 1/);
    if (!scenario.lineup && scenario.complete) {
      assert.match(env.root.textContent, /Your next assignment will appear here when it opens/);
      assert.doesNotMatch(env.root.textContent, /Week 2 is unfinished/);
    }
    if (scenario.card === '2') assert.match(cards[0].textContent, /3 of 3 starting decisions completed/);
    assert.ok(env.root.querySelector('[data-route="roster"]'), 'basic roster remains available');
    assert.deepEqual(env.session.record, before, 'home rendering preserves saved progress and permissions');
  } finally { env.controller.dispose(); }
});

test('stat details: GP help works on hover, keyboard focus and tap without sorting or changing progress', () => {
  const record = controllerRecord(), before = clone(record), env = controllerHarness(record, 375);
  try {
    env.navigate('#/roster');
    const header = sortHeader(env, 'roster', 'gp');
    const info = header.parentElement.querySelector('[data-stat-info]');
    const tooltip = env.root.querySelector('#stat-tooltip');
    const initialOrder = boardIds(env);
    assert.equal(header.getAttribute('aria-describedby'), 'stat-tooltip');
    assert.ok(info.getAttribute('aria-label').includes('Games played'));
    assert.equal(tooltip.getAttribute('role'), 'tooltip');
    header.trigger('mouseenter');
    assert.equal(tooltip.hidden, false);
    assert.match(tooltip.textContent, /Games played/);
    assert.ok(tooltip.querySelector('span').textContent.length > 15);
    assert.equal(tooltip.parentElement, env.root.querySelector('.management-shell'), 'tooltip lives outside the scrolling table');
    assert.ok(parseFloat(tooltip.style.left) >= 12);
    assert.ok(parseFloat(tooltip.style.top) >= 12);
    header.trigger('keydown', { key: 'Escape' });
    assert.equal(tooltip.hidden, true);
    header.trigger('focus');
    assert.equal(tooltip.hidden, false);
    info.trigger('click');
    info.trigger('mouseleave');
    assert.equal(tooltip.hidden, false, 'tap pins the description');
    info.trigger('click');
    assert.equal(tooltip.hidden, true, 'second tap closes it');
    assert.deepEqual(boardIds(env), initialOrder, 'help does not sort players');
    assert.equal(header.parentElement.getAttribute('aria-sort'), 'none');
    assert.equal(env.root.querySelector('th.calculated-rate'), null, 'Week 1 exposes no calculated column');
    assert.deepEqual(env.session.record, before);
  } finally { env.controller.dispose(); }
});

test('stat details: selected total and calculated rate stay adjacent and sort separately with visible opportunities', () => {
  const record = week2Record(), env = controllerHarness(record, 375);
  try {
    env.navigate('#/roster');
    const statistic = env.root.querySelector('[data-rate-statistic="roster"]');
    statistic.value = 'Points'; statistic.trigger('change');
    const denominator = env.root.querySelector('[data-rate-denominator="roster"]');
    denominator.value = 'points:minutes'; denominator.trigger('change');
    const headers = env.root.querySelectorAll('th');
    const total = sortHeader(env, 'roster', 'total:points:minutes');
    let rate = sortHeader(env, 'roster', 'rate:points:minutes');
    assert.equal(headers.indexOf(rate.parentElement), headers.indexOf(total.parentElement) + 1);
    assert.equal(env.root.querySelector('[data-rate-mode="roster"]'), null);
    assert.match(total.textContent, /Points total/); assert.match(rate.textContent, /Points.*minute/);
    const player = record.league.roster[0], observation = player.rateValues['points:minutes'];
    const row = env.root.querySelector('[data-select-player="' + player.id + '"]');
    assert.match(row.querySelector('.rate-total').textContent, new RegExp('Out of ' + observation.denominator));
    assert.ok(row.querySelector('.rate-total').textContent.startsWith(String(observation.numerator)));
    assert.ok(row.querySelector('.calculated-rate').textContent.includes(observation.display));
    assert.ok(row.querySelector('.calculated-rate').textContent.includes(observation.formula));
    total.trigger('click');
    assert.equal(sortHeader(env, 'roster', 'total:points:minutes').parentElement.getAttribute('aria-sort'), 'ascending');
    rate = sortHeader(env, 'roster', 'rate:points:minutes');
    rate.trigger('click');
    assert.equal(sortHeader(env, 'roster', 'rate:points:minutes').parentElement.getAttribute('aria-sort'), 'ascending');
    assertOrdered(boardIds(env).map(id => record.league.roster.find(item => item.id === id)), 'rate:points:minutes', 'asc', record.league.roster);
    assert.ok(env.root.querySelector('[data-sort-select="roster"]').querySelectorAll('option').some(option => option.value === 'total:points:minutes'));
    assert.ok(env.root.querySelector('[data-sort-select="roster"]').querySelectorAll('option').some(option => option.value === 'rate:points:minutes'));
  } finally { env.controller.dispose(); }
});


test('recruiting closure: both completion and Week 2 access are required, while owned roster reports remain accessible', () => {
  for (const complete of [false, true]) for (const unlocked of [false, true]) {
    const league = { complete }, features = { recruiting: true, recruitingHistory: true, startingLineup: unlocked };
    assert.equal(recruitingClosed(league, features), complete && unlocked);
    for (const path of ['#/recruiting', '#/recruiting-history', '#/recruiting/player/c-1']) assert.equal(routeAllowed(parseManagementRoute(path), features, league), !(complete && unlocked));
    assert.equal(routeAllowed(parseManagementRoute('#/roster/player/p-1?tab=scouting'), features, league), true);
  }
});

test('recruiting closure: completed leagues hide every recruiting option and send old links to team home without changing progress', () => {
  const record = week2Record(); record.league.complete = true;
  const before = clone(record), env = controllerHarness(record);
  try {
    for (const path of ['#/home', '#/roster', '#/recruiting', '#/recruiting-history', '#/recruiting/player/' + record.league.candidates[0].id]) {
      env.navigate(path);
      for (const target of ['recruiting', 'recruiting-history']) {
        assert.equal(env.root.querySelector('[data-route="' + target + '"]'), null);
        assert.equal(env.root.querySelector('[data-lock="' + target + '"]'), null, 'retired options have no lock placeholder');
      }
      assert.doesNotMatch(env.root.textContent, /View recruiting board|Recruiting history/);
      if (path.includes('recruiting')) {
        assert.equal(env.location.hash, '#/home');
        assert.equal(env.root.querySelector('.recruiting-main'), null);
        assert.doesNotMatch(env.root.textContent, new RegExp(record.league.candidates[0].name));
      }
    }
    assert.deepEqual(env.session.record, before);
  } finally { env.controller.dispose(); }
});

test('recruiting closure: unfinished Week 1 and completed Week 1 before Week 2 retain their recruiting links', () => {
  for (const [complete, startingLineup] of [[false, true], [true, false]]) {
    const record = week2Record('basketball', complete); record.features.startingLineup = startingLineup;
    const env = controllerHarness(record);
    try {
      env.navigate('#/roster');
      assert.ok(env.root.querySelector('[data-route="recruiting"]'));
      assert.ok(env.root.querySelector('[data-route="recruiting-history"]'));
      env.navigate('#/recruiting');
      assert.equal(env.location.hash, '#/recruiting');
      assert.ok(env.root.querySelector('.recruiting-main'));
      assert.equal(!!env.root.querySelector('[data-week-complete="1"]'), complete);
    } finally { env.controller.dispose(); }
  }
});

test('weekly status: final signing acknowledges Week 1 once when recruiting closes', async () => {
  const record = week2Record('basketball', false), env = controllerHarness(record);
  const player = record.league.candidates.find(item => item.recruitable);
  Object.defineProperty(env.session, 'record', { get: () => clone(record) });
  env.session.sign = async () => {
    record.league.roster.push(player);
    record.league.totalSpots = record.league.roster.length;
    record.league.openings = [];
    record.league.complete = true;
    record.version++;
  };
  try {
    env.controller.testing.openSigning(player.id);
    click(env, env.document.body.querySelector('[data-confirm-sign]'));
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(env.location.hash, '#/home');
    assert.ok(env.root.querySelector('[data-week-complete="1"]'));
    assert.deepEqual(env.root.querySelectorAll('[data-assignment-week]').map(card => card.dataset.assignmentWeek), ['2']);
    env.navigate('#/lineup');
    env.navigate('#/home');
    assert.equal(env.root.querySelector('[data-week-complete="1"]'), null);
  } finally { env.controller.dispose(); }
});

test('sequential work: unfinished recruiting hides every Week 2 tool and direct lineup links return to current work', () => {
  const record = week2Record('basketball', false);
  record.weeks = Object.fromEntries(Array.from({ length: 16 }, (_, i) => ['week' + (i + 1), i < 2]));
  record.progression = { unlockedWeeks: clone(record.weeks), availableWeeks: { ...record.weeks, week2: false }, completedWeeks: Object.fromEntries(Array.from({ length: 16 }, (_, i) => ['week' + (i + 1), false])), currentWeek: 'week1', behind: true };
  record.features = featuresForProgress(record.league, record.features);
  record.league = Week2Core.gateLeague(record.league, false);
  const before = clone(record), env = controllerHarness(record, 375);
  try {
    env.navigate('#/roster');
    for (const selector of ['[data-rate-statistic]', '[data-rate-denominator]', '.rate-total', '.calculated-rate', '.comparison-panel', '[data-route="lineup"]', '[data-lock="lineup"]']) assert.equal(env.root.querySelector(selector), null, selector);
    assert.ok(env.root.querySelector('[data-route="recruiting"]'));
    assert.ok(env.root.querySelector('[data-route="recruiting-history"]'));
    env.navigate('#/lineup');
    assert.equal(env.location.hash, '#/home');
    assert.ok(env.root.querySelector('[data-assignment-week="1"]'));
    assert.match(env.root.querySelector('.assignment-notice').textContent, /YOU’RE BEHIND ON ASSIGNMENTS/);
    assert.equal(env.root.querySelector('[data-assignment-week="2"]'), null);
    assert.deepEqual(env.session.record, before);
  } finally { env.controller.dispose(); }
});

test('sequential work: frontend defensively blocks old-server future flags until recruiting is complete', () => {
  const flags = { recruiting: true, recruitingHistory: true, statisticalRates: true, playerComparisons: true, startingLineup: true, teamStats: true, advancedAnalytics: true, gameLog: true };
  const gated = featuresForProgress({ complete: false }, flags);
  for (const key of ['statisticalRates', 'playerComparisons', 'startingLineup', 'teamStats', 'advancedAnalytics', 'gameLog']) assert.equal(gated[key], false, key);
  assert.equal(gated.recruiting, true); assert.equal(gated.recruitingHistory, true);
  assert.equal(routeAllowed(parseManagementRoute('#/lineup'), flags, { complete: false }), false);
  assert.equal(routeAllowed(parseManagementRoute('#/lineup'), flags, { complete: true }), true);
  assert.equal(flags.startingLineup, true, 'configured flags are not rewritten');
});

test('sequential work: refreshed completion releases Week 2 tools and retires Week 1 without another instructor change', async () => {
  const record = week2Record('basketball', false), env = controllerHarness(record);
  try {
    env.navigate('#/roster');
    assert.equal(env.root.querySelector('[data-rate-statistic="roster"]'), null);
    const completed = week2Record();
    Object.defineProperty(env.session, 'record', { get: () => clone(completed) });
    await env.controller.testing.reload();
    env.navigate('#/roster');
    assert.ok(env.root.querySelector('[data-rate-statistic="roster"]'));
    assert.ok(env.root.querySelector('.rate-total')); assert.ok(env.root.querySelector('.calculated-rate'));
    assert.ok(env.root.querySelector('[data-route="lineup"]'));
    assert.equal(env.root.querySelector('[data-route="recruiting"]'), null);
    assert.equal(env.root.querySelector('[data-route="recruiting-history"]'), null);
  } finally { env.controller.dispose(); }
});


function week3ControllerRecord({ redactedLineup = false, completed = false } = {}) {
  const record = week2Record();
  record.league.lineup = Week2Core.save(record.league, null, { decisions: chooseThree(record.league), confirm: true, recordedAt: '2026-12-23T18:00:00Z' });
  const season = SeasonCore.start(record.league, 'fictional-controller-season-0001');
  record.league.season = SeasonCore.project(season, record.league);
  if (completed) record.league.season.decision = { confirmed: true };
  record.features = { ...record.features, currentSeason: true, performanceAnalysis: true, playingTime: true, gameLog: true };
  const weeks = Object.fromEntries(Array.from({ length: 16 }, (_, i) => ['week' + (i + 1), i < 3]));
  record.weeks = weeks;
  record.progression = { unlockedWeeks: clone(weeks), availableWeeks: clone(weeks), completedWeeks: Object.fromEntries(Array.from({ length: 16 }, (_, i) => ['week' + (i + 1), i < (completed ? 3 : 2)])), currentWeek: completed ? null : 'week3', behind: false };
  if (redactedLineup) {
    record.features.statisticalRates = record.features.playerComparisons = record.features.startingLineup = false;
    record.weeks.week2 = record.progression.unlockedWeeks.week2 = false;
    record.league = Week2Core.gateLeague(record.league, false);
  }
  return record;
}

test('Week 3 controller keeps prior-week relocks independent, routes results and saves only one explicit coaching decision', async () => {
  const record = week3ControllerRecord({ redactedLineup: true });
  const before = clone(record), env = controllerHarness(record, 375);
  let sent;
  env.session.savePlayingTime = async (decision, confirmed) => { sent = { decision: clone(decision), confirmed }; };
  try {
    env.navigate('#/home');
    assert.deepEqual(env.root.querySelectorAll('[data-assignment-week]').map(card => card.dataset.assignmentWeek), ['3']);
    assert.match(env.root.textContent, /Sports Central/i);
    assert.ok(env.root.querySelector('[data-route="season-analysis"]'));
    env.navigate('#/season-analysis');
    assert.equal(env.location.hash, '#/season-analysis');
    assert.ok(env.root.querySelector('.season-distribution'));
    const gameButton = env.root.querySelector('[data-season-game]');
    click(env, gameButton);
    assert.equal(env.location.hash, '#/results');
    assert.match(env.root.textContent, /GAME RESULT/);
    env.navigate('#/playing-time');
    const pair = record.league.season.pairs[0];
    for (const [field, value] of Object.entries({ starterId: pair.starterId, reserveId: pair.reserveId, statisticId: pair.statisticIds[0] })) {
      const select = env.root.querySelector('[data-season-field="' + field + '"]');
      select.value = value; select.trigger('change');
    }
    const radio = env.root.querySelector('[data-season-adjustment][value="same"]');
    radio.trigger('change');
    const confirm = env.root.querySelector('[data-save-playing-time="confirm"]');
    assert.equal(confirm.disabled, false);
    click(env, confirm);
    assert.ok(env.root.querySelector('[data-save-playing-time="confirm"].is-working'));
    assert.equal(env.root.querySelector('[data-save-playing-time="draft"].is-working'), null);
    await Promise.resolve(); await Promise.resolve();
    assert.deepEqual(JSON.parse(JSON.stringify(sent)), { decision: { starterId: pair.starterId, reserveId: pair.reserveId, statisticId: pair.statisticIds[0], adjustment: 'same' }, confirmed: true });
    assert.deepEqual(env.session.record, before, 'Rendering and fictional transport do not mutate saved fixture progress');
  } finally { env.controller.dispose(); }
});

test('weekly status: a saved Week 3 decision survives navigation and unsaved edits until a draft reopens the week', async () => {
  const record = week3ControllerRecord(), season = record.league.season, pair = season.pairs[0];
  season.decision = { starterId: pair.starterId, reserveId: pair.reserveId, statisticId: pair.statisticIds[0], adjustment: 'same', confirmed: false };
  const env = controllerHarness(record, 375), find = selector => env.root.querySelector(selector);
  const pending = Promise.withResolvers();
  Object.defineProperty(env.session, 'record', { get: () => clone(record) });
  env.session.savePlayingTime = async (decision, confirmed) => {
    if (confirmed) await pending.promise;
    season.decision = { ...decision, confirmed };
    record.progression.completedWeeks.week3 = confirmed;
    record.progression.currentWeek = confirmed ? null : 'week3';
    record.version++;
  };
  try {
    env.navigate('#/lineup');
    assert.ok(find('[data-week-complete="2"]'));
    env.navigate('#/playing-time');
    assert.ok(find('[data-week-draft="3"]'));
    click(env, find('[data-save-playing-time="confirm"]'));
    assert.equal(find('[data-week-complete]'), null);
    pending.resolve();
    await new Promise(resolve => setImmediate(resolve));
    const notice = find('[data-week-complete="3"]');
    assert.match(notice.textContent, /Week 3 complete/i);
    assert.ok(notice.contains(env.document.activeElement), 'confirmation brings the notice into focus');
    env.navigate('#/season-analysis');
    assert.equal(find('.week-status'), null);
    env.navigate('#/playing-time');
    await env.controller.testing.reload();
    assert.ok(find('[data-week-complete="3"]'));
    find('[data-season-adjustment][value="more"]').trigger('change');
    assert.match(find('[data-week-complete="3"]').textContent, /unsaved|haven.t saved|not saved/i);
    assert.equal(season.decision.adjustment, 'same');
    click(env, find('[data-save-playing-time="draft"]'));
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(find('[data-week-complete]'), null);
    assert.ok(find('[data-week-draft="3"]'));
    env.navigate('#/home');
    assert.ok(find('[data-assignment-week="3"]'));
  } finally { env.controller.dispose(); }
});

test('Week 3 controller removes the home card after confirmation and never exposes season tools before prerequisites', () => {
  const complete = week3ControllerRecord({ completed: true }), ready = controllerHarness(complete);
  try {
    ready.navigate('#/home');
    assert.equal(ready.root.querySelector('[data-assignment-week]'), null);
    assert.match(ready.root.textContent, /Sports Central/i);
  } finally { ready.controller.dispose(); }
  const behind = week3ControllerRecord(); behind.league.complete = false; behind.progression.completedWeeks.week1 = false; behind.progression.completedWeeks.week2 = false;
  behind.progression.currentWeek = 'week1'; behind.progression.behind = true;
  const env = controllerHarness(behind);
  try {
    for (const path of ['#/home', '#/season-analysis', '#/playing-time', '#/results']) {
      env.navigate(path);
      assert.equal(env.location.hash, '#/home');
      assert.equal(env.root.querySelector('.season-news'), null);
      assert.equal(env.root.querySelector('[data-route="season-analysis"]'), null);
      assert.equal(env.root.querySelector('[data-route="playing-time"]'), null);
      assert.ok(env.root.querySelector('[data-assignment-week="1"]'));
    }
  } finally { env.controller.dispose(); }
});

test('catch-up notice: every course week detects a later configured unlock without bypassing prerequisites', () => {
  const keys = Array.from({ length: 16 }, (_, i) => 'week' + (i + 1));
  const futureRules = keys.map(key => ({ key, implemented: true, features: [] }));
  for (let current = 1; current < 16; current++) {
    const unlocked = Object.fromEntries(keys.map((key, index) => [key, index + 1 <= current || index === 15]));
    const completed = Object.fromEntries(keys.map((key, index) => [key, index + 1 < current]));
    const before = clone({ unlocked, completed });
    let progress = SportsStorage.resolveWeekAccess(unlocked, completed, futureRules);
    assert.equal(progress.currentWeek, 'week' + current);
    assert.equal(progress.behind, true, 'Week ' + current + ' remains unfinished when Week 16 opens');
    assert.equal(progress.availableWeeks.week16, false, 'a future unlock cannot bypass unfinished work');
    assert.deepEqual({ unlocked, completed }, before);
    unlocked.week16 = false;
    progress = SportsStorage.resolveWeekAccess(unlocked, completed, futureRules);
    assert.equal(progress.behind, false, 'the current unlock alone does not make a student behind');
    unlocked['week' + current] = false; unlocked.week16 = true;
    progress = SportsStorage.resolveWeekAccess(unlocked, completed, futureRules);
    assert.equal(progress.behind, true, 'locking unfinished work does not remove the catch-up need');
    assert.equal(progress.availableWeeks['week' + current], false);
  }
});

test('catch-up notice: unfinished Week 2 keeps its assignment card and warning when Week 3 is unlocked', () => {
  const record = week2Record();
  record.league.lineup = { confirmed: false, decisions: [] };
  const weeks = Object.fromEntries(Array.from({ length: 16 }, (_, i) => ['week' + (i + 1), i < 3]));
  record.weeks = weeks;
  record.progression = { unlockedWeeks: clone(weeks), availableWeeks: { ...weeks, week3: false }, completedWeeks: { week1: true, week2: false, week3: false }, currentWeek: 'week2', behind: true };
  const before = clone(record), env = controllerHarness(record, 375);
  try {
    env.navigate('#/home');
    const notice = env.root.querySelector('.assignment-notice');
    assert.ok(notice, 'Week 2 must retain the computed catch-up notice alongside its card');
    assert.match(notice.textContent, /YOU’RE BEHIND ON ASSIGNMENTS/);
    assert.match(notice.textContent, /Week 3 is open.*Week 2 is unfinished/);
    assert.match(notice.textContent, /Confirm and save your starting lineup/);
    assert.deepEqual(env.root.querySelectorAll('[data-assignment-week]').map(card => card.dataset.assignmentWeek), ['2']);
    assert.equal(env.root.querySelector('[data-route="playing-time"]'), null);
    assert.equal(env.root.querySelector('.season-news'), null);
    assert.deepEqual(env.session.record, before, 'home presentation never advances or edits saved progress');
  } finally { env.controller.dispose(); }
});

test('catch-up notice: a locked unfinished Week 2 asks for instructor access while Week 3 stays hidden', () => {
  const record = week2Record();
  record.league.lineup = null;
  record.features.statisticalRates = record.features.playerComparisons = record.features.startingLineup = false;
  const weeks = Object.fromEntries(Array.from({ length: 16 }, (_, i) => ['week' + (i + 1), i === 0 || i === 2]));
  record.weeks = weeks;
  record.progression = { unlockedWeeks: clone(weeks), completedWeeks: { week1: true, week2: false, week3: false }, currentWeek: 'week2' };
  const before = clone(record), env = controllerHarness(record, 375);
  try {
    env.navigate('#/home');
    const notice = env.root.querySelector('.assignment-notice');
    assert.ok(notice, 'configured unlocks also support an older projection without a behind field');
    assert.match(notice.textContent, /Week 3 is open.*Week 2 is unfinished/);
    assert.match(notice.textContent, /Ask your instructor to reopen Week 2/);
    assert.match(env.root.querySelector('.assignment-status').textContent, /ASSIGNMENT WAITING/);
    assert.doesNotMatch(env.root.querySelector('.assignment-status').textContent, /YOU’RE UP TO DATE/);
    assert.equal(env.root.querySelector('[data-assignment-week]'), null);
    assert.equal(env.root.querySelector('[data-route="lineup"]'), null);
    assert.equal(env.root.querySelector('[data-route="playing-time"]'), null);
    assert.deepEqual(env.session.record, before);
  } finally { env.controller.dispose(); }
});

test('catch-up notice: future week numbers and nonadjacent unlocks use the same generic home warning', () => {
  const record = week2Record();
  record.league.lineup = { confirmed: true, decisions: [] };
  const weeks = Object.fromEntries(Array.from({ length: 16 }, (_, i) => ['week' + (i + 1), i < 8 || i === 11]));
  record.weeks = weeks;
  record.progression = { unlockedWeeks: clone(weeks), completedWeeks: Object.fromEntries(Array.from({ length: 16 }, (_, i) => ['week' + (i + 1), i < 7])), currentWeek: 'week8' };
  const before = clone(record), env = controllerHarness(record, 375);
  try {
    env.navigate('#/home');
    const notice = env.root.querySelector('.assignment-notice');
    assert.ok(notice);
    assert.match(notice.textContent, /Week 12 is open.*Week 8 is unfinished/);
    assert.match(notice.textContent, /Finish your current assignment/);
    assert.equal(env.root.querySelector('[data-assignment-week]'), null, 'a hypothetical future unlock never invents a playable assignment');
    assert.deepEqual(env.session.record, before);
  } finally { env.controller.dispose(); }
});


test('Press Row inherits Week 3 gates, featured coverage navigation and media lifecycle cleanup', () => {
  const record = week3ControllerRecord(), before = clone(record), env = controllerHarness(record);
  try {
    env.navigate('#/home');
    assert.ok(env.root.querySelector('[data-route="press-row"]'));
    const storyId = record.league.season.media.featuredIds[0];
    const previousDisposals = env.mediaBindings.disposals;
    env.mediaBindings.last.onStory(storyId); env.flushHash();
    assert.equal(env.location.hash, '#/press-row');
    assert.ok(env.root.querySelector('[data-press-story="' + storyId + '"]'));
    assert.ok(env.mediaBindings.disposals > previousDisposals);
    assert.deepEqual(env.session.record, before);
  } finally { env.controller.dispose(); }
  assert.ok(env.mediaBindings.disposals > 0);
  for (const change of [r => { r.features.currentSeason = false; }, r => { r.progression.completedWeeks.week2 = false; }]) {
    const locked = clone(record); change(locked);
    const blocked = controllerHarness(locked);
    try { blocked.navigate('#/press-row'); assert.equal(blocked.location.hash, '#/home'); assert.equal(blocked.root.querySelector('[data-route="press-row"]'), null); assert.equal(blocked.root.querySelector('[data-press-story]'), null); }
    finally { blocked.controller.dispose(); }
  }
});

test('Week 4 uses one gated assignment and direct links stay closed through incomplete or locked Week 3', () => {
  for (const locked of [false, true]) {
    const record = week3ControllerRecord();
    record.weeks.week4 = record.progression.unlockedWeeks.week4 = true;
    record.progression.behind = true;
    if (locked) {
      record.weeks.week3 = record.progression.unlockedWeeks.week3 = record.progression.availableWeeks.week3 = false;
      record.features.currentSeason = record.features.performanceAnalysis = record.features.playingTime = false;
      delete record.league.season;
    }
    const env = controllerHarness(record);
    try {
      env.navigate('#/board-report');
      assert.equal(env.location.hash, '#/home');
      const notice = env.root.querySelector('.assignment-notice').textContent;
      assert.match(notice, /Week 4 is open.*Week 3 is unfinished/);
      if (locked) assert.match(notice, /Ask your instructor to reopen Week 3/);
      assert.deepEqual(env.root.querySelectorAll('[data-assignment-week]').map(card => card.dataset.assignmentWeek), locked ? [] : ['3']);
      assert.equal(env.root.querySelector('[data-route="board-report"]'), null);
    } finally { env.controller.dispose(); }
  }
});

test('Week 4 controller binds player selection, rate, target, page switching and explicit save controls only', async () => {
  const f = boardFixtures.fixture('womens-basketball'), s = boardFixtures.selection(f.evidence, 'comparison', 'target');
  const record = week3ControllerRecord({ completed: true });
  record.weeks.week4 = record.progression.unlockedWeeks.week4 = record.progression.availableWeeks.week4 = true;
  record.progression.currentWeek = 'week4';
  record.features.boardReports = true;
  const meeting = record.league.boardReports = { meeting1: { evidence: f.evidence, confirmed: null, draft: null } };
  const env = controllerHarness(record, 375), sent = [];
  env.session.saveBoardReport = async (meeting, edits, confirmed) => { sent.push({ meeting, edits: clone(edits), confirmed }); };
  const find = selector => env.root.querySelector(selector);
  const field = (name, value) => {
    const node = find('[data-report-field="' + name + '"]');
    node.value = value; node.trigger("change");
  };
  try {
    env.navigate('#/home');
    assert.deepEqual(env.root.querySelectorAll('[data-assignment-week]').map(card => card.dataset.assignmentWeek), ['4']);
    assert.match(find('[data-assignment-week="4"]').textContent, /Prepare Your Board Report/);
    click(env, find('[data-route="board-report"]'));
    assert.equal(env.location.hash, '#/board-report');
    assert.ok(find('.board-report'));
    click(env, find('[data-report-pick="recruitId"][value="' + s.recruitId + '"]'));
    find('[data-report-field="recruiting"][value="comparison"]').trigger('change');
    field('alternativeId', s.alternativeId);
    click(env, find('[data-report-next="1"]'));
    assert.equal(env.document.activeElement, find('[data-report-section="1"]'));
    click(env, find('[data-report-section="0"]'));
    assert.equal(find('[data-report-field="alternativeId"]').value, s.alternativeId);
    click(env, find('[data-report-section="1"]'));
    click(env, find('[data-report-pick="slotId"][value="' + s.slotId + '"]'));
    field('rateId', s.rateId);
    click(env, find('[data-report-next="2"]'));
    assert.equal(env.document.activeElement, find('[data-report-section="2"]'));
    assert.equal(find('[data-report-page="2"]').getAttribute('aria-pressed'), 'true');
    field('statisticId', s.statisticId);
    find('[data-report-field="playingTime"][value="target"]').trigger('change');
    assert.equal(find('[data-save-report="confirm"]').disabled, true);
    const target = find('[data-report-target]');
    const slides = find('[data-export-report="pptx"]');
    assert.equal(slides.disabled, true);
    target.value = "0"; target.trigger('input');
    assert.equal(slides.disabled, false, 'zero is a valid slide threshold');
    target.value = "0.1234"; target.trigger('input');
    assert.equal(slides.disabled, true, 'invalid thresholds disable a slide export immediately');
    target.value = String(s.target); target.trigger('input');
    assert.equal(slides.disabled, false);
    assert.match(find("#br-slides-help").textContent, /don’t save or confirm/);
    assert.equal(find('[data-report-target]'), target);
    assert.equal(find('[data-save-report="confirm"]').disabled, false);
    click(env, find('[data-report-page="1"]'));
    assert.match(env.root.textContent, /3 of 3 sections ready/);
    assert.equal(sent.length, 0);
    click(env, find('[data-save-report="draft"]'));
    assert.match(find('.working-notice').textContent, /Saving report draft/);
    assert.ok(find('[data-save-report="draft"].is-working'));
    await Promise.resolve(); await Promise.resolve();
    assert.deepEqual(sent, [{ meeting: 'meeting1', edits: s, confirmed: false }]);
    meeting.meeting1.draft = { selection: s };
    Object.defineProperty(env.session, "record", { get: () => clone(record) });
    await env.controller.testing.reload();
    click(env, find('[data-save-report="confirm"]'));
    assert.equal(sent.length, 1);
    assert.equal(find('.br-dialog').open, true);
    click(env, find('[data-confirm-report]'));
    assert.match(find('.working-notice').textContent, /Confirming your Board Report/);
    assert.equal(find('[data-save-report="confirm"]').getAttribute('aria-busy'), 'true');
    await Promise.resolve(); await Promise.resolve();
    assert.deepEqual(sent[1], { meeting: 'meeting1', edits: s, confirmed: true });
    meeting.meeting1.confirmed = { selection: s, evidence: f.evidence };
    meeting.meeting1.draft = null;
    record.progression.completedWeeks.week4 = true; record.progression.currentWeek = null;
    await env.controller.testing.reload();
    env.navigate('#/home');
    assert.equal(find('[data-assignment-week]'), null);
    click(env, find('[data-route="board-report"]'));
    assert.match(env.root.textContent, /WEEK 4 COMPLETE/);
    assert.ok(find('[data-week-complete="4"]'));
    assert.equal(find('[data-save-report]'), null);
    assert.ok(find('[data-export-report="pdf"]'));
    assert.ok(find('[data-export-report="print"]'));
    assert.equal(find('[data-export-report="pptx"]').disabled, false);
    click(env, find('[data-switch-report]'));
    assert.ok(find('[data-week-complete="4"]'), 'a revision keeps the confirmed report on file');
    assert.ok(find('[data-save-report="draft"]'));
    assert.ok(find('[data-save-report="confirm"]'));
    record.features.boardReports = false;
    delete record.league.boardReports;
    await env.controller.testing.reload();
    assert.equal(env.location.hash, '#/home');
    assert.equal(find('[data-route="board-report"]'), null);
  } finally { env.controller.dispose(); }
});

test("PowerPoint export captures the selected edition, recovers after failure and cancels on navigation", async () => {
  // Use the real event bindings with an inert preview and a delayed file writer.
  const source = (await readFile(new URL("../site/assets/board-report.js", import.meta.url), "utf8"))
    .replace(/^import .+;\n/gm, "").replace(/^export /gm, "").replace(/^const loadSlides = .+;\n/m, "");
  const calls = [];
  let job = Promise.withResolvers();
  const loadSlides = async () => ({ downloadSlides(...args) { calls.push(args); return job.promise; } });
  const bind = vm.runInNewContext(source + "\nbindBoardReport", { meeting1, reportSelection, selectedEvidence, loadSlides, workingButton });
  const { evidence } = boardFixtures.fixture("womens-basketball");
  const view = { selection: boardFixtures.selection(evidence, "scouting", "target") };
  const roster = [{ id: "p", name: "Fictional Player", portraitId: "test", number: 7, stats: { unrelated: true } }];
  const root = new ControllerElement({});
  root.innerHTML = renderBoardReport({ evidence }, view);
  const area = root.querySelector(".board-report");
  area.isConnected = true;
  const button = area.querySelector('[data-export-report="pptx"]');
  bind(root, { evidence }, view, assert.fail, assert.fail, roster);
  const exportJob = button.trigger("click");
  assert.equal(button.disabled, true);
  assert.equal(button.getAttribute("aria-busy"), "true");
  await button.trigger("click");
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls.length, 1);
  const [report, current, portraits] = calls[0];
  assert.equal(report.confirmed, false);
  assert.notEqual(report.selection, view.selection);
  assert.deepEqual(clone(report.selection), view.selection);
  assert.deepEqual(Object.keys(portraits[0]).sort(), ["id", "name", "number", "portraitId"]);
  assert.equal(current(), true);
  job.reject(new Error("Failed to prepare"));
  await exportJob;
  assert.equal(button.disabled, false);
  assert.equal(button.getAttribute("aria-busy"), "false");
  assert.equal(button.textContent, "Download PowerPoint");
  assert.match(area.querySelector(".br-error").textContent, /Could not prepare the PowerPoint/);
  job = Promise.withResolvers();
  const retry = button.trigger("click");
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(area.querySelector(".br-error").textContent, "");
  area.isConnected = false;
  assert.equal(calls[1][1](), false);
  job.resolve();
  await retry;
});

test("a delayed signing stays visibly busy inside the open dialog until the server responds", async () => {
  const env = controllerHarness();
  const player = env.session.record.league.candidates.find(item => item.recruitable);
  const task = Promise.withResolvers();
  let calls = 0;
  env.session.sign = () => { calls++; return task.promise; };
  try {
    env.controller.testing.openSigning(player.id);
    const dialog = env.document.body.querySelector("dialog");
    const button = dialog.querySelector("[data-confirm-sign]");
    click(env, button);
    assert.ok(dialog.open && env.controller.busy && button.disabled);
    assert.equal(button.getAttribute("aria-busy"), "true");
    assert.equal(dialog.querySelector(".is-working"), button);
    assert.match(button.textContent, /Signing…/);
    assert.ok(dialog.querySelector("[data-sign-status]").textContent.includes(player.name));
    assert.equal(dialog.querySelector("[data-cancel-sign]").disabled, true);
    assert.equal(env.root.querySelector(".working-notice"), null);
    click(env, button);
    assert.equal(calls, 1);
    task.reject(new Error("Test save failed"));
    await new Promise(resolve => setImmediate(resolve));
    assert.ok(!dialog.open && !env.controller.busy);
    assert.match(env.root.textContent, /Test save failed/);
    assert.equal(env.document.activeElement, env.root.querySelector(".management-feedback"));
    env.controller.testing.openSigning(player.id);
    assert.equal(dialog.querySelector(".is-working"), null);
    assert.equal(dialog.querySelector("[data-confirm-sign]").disabled, false);
  } finally { env.controller.dispose(); }
});

test("a pending save keeps a visible status across navigation and clears it after success or failure", async () => {
  const env = controllerHarness();
  const task = Promise.withResolvers();
  try {
    const pending = env.controller.testing.mutate(() => task.promise, { type: "shortlist" });
    assert.ok(env.root.querySelector(".working-notice").querySelector(".work-spinner"));
    env.navigate("#/home");
    assert.match(env.root.querySelector(".working-notice").textContent, /Updating shortlist/);
    task.resolve();
    await pending;
    assert.equal(env.root.querySelector(".working-notice"), null);
    const next = env.controller.testing.mutate(async () => { throw new Error("Test failure"); }, { type: "future" });
    assert.match(env.root.querySelector(".working-notice").textContent, /Saving progress/);
    await next;
    assert.equal(env.root.querySelector(".working-notice"), null);
    assert.match(env.root.textContent, /Test failure/);
  } finally { env.controller.dispose(); }
});

test('Week 5 only plays on entry, keeps the assignment until submit and requires an explicit optional night off', async () => {
  const record = week3ControllerRecord({completed: true});
  const f = boardFixtures.fixture('womens-basketball');
  const Poll = createRequire(import.meta.url)('../backend/apps_script/Poll.gs');
  const world = { ...f.league, season: f.state.season };
  record.league = { ...f.league, season: SeasonCore.project(f.state.season, f.league) };
  record.progression.completedWeeks.week4 = true;
  record.progression.currentWeek = 'week5';
  record.weeks.week5 = record.progression.unlockedWeeks.week5 = record.progression.availableWeeks.week5 = true;
  record.features.coachesPoll = true;
  const env = controllerHarness(record), calls = [];
  const find = key => env.root.querySelector(key);
  const settled = () => new Promise(resolve => setImmediate(resolve));
  let archive = null;
  Object.defineProperty(env.session, 'record', {get: () => clone(record)});
  env.session.advancePoll = async checkpoint => {
    calls.push(checkpoint);
    archive = Poll.advance(world, archive, checkpoint);
    record.league.poll = Poll.project(world, archive);
    record.version++;
  };
  env.session.saveBallot = async (order, evidenceId, confirmed) => {
    calls.push(confirmed ? 'submit' : 'draft');
    archive = Poll.save(world, archive, order, evidenceId, confirmed);
    record.league.poll = Poll.project(world, archive);
    record.version++;
    if (confirmed) {
      record.progression.currentWeek = null;
      record.progression.completedWeeks.week5 = true;
    }
  };
  try {
    env.navigate('#/home');
    assert.deepEqual(calls, []);
    assert.deepEqual(env.root.querySelectorAll('[data-assignment-week]').map(card => card.dataset.assignmentWeek), ['5']);
    click(env, find('[data-route="coaches-poll"]'));
    assert.match(find('.working-notice').textContent, /Playing games 6 and 7/);
    await settled();
    click(env, find('[data-poll-tab="ballot"]'));
    for (let i = 0; i < 5; i++) click(env, find('[data-poll-add]'));
    click(env, find('[data-poll-move="down"]'));
    assert.ok(find('[data-poll-review]').disabled);
    const proof = find('[data-poll-proof]');
    proof.value = proof.querySelectorAll('option')[1].value;
    proof.trigger('change');
    assert.equal(find('[data-poll-review]').disabled, false);
    click(env, find('[data-save-ballot="draft"]'));
    assert.match(find('.working-notice').textContent, /Saving your ballot draft/);
    await settled();
    env.navigate('#/home');
    assert.ok(find('[data-assignment-week="5"]'));
    env.navigate('#/coaches-poll');
    click(env, find('[data-poll-review]'));
    click(env, find('[data-save-ballot="confirm"]'));
    assert.match(find('.working-notice').textContent, /Submitting your ballot/);
    await settled();
    click(env, find('[data-skip-reveal]'));
    assert.ok(find('[data-week-complete="5"]'), 'the night off is optional');
    assert.ok(find('[data-poll-night]'));
    env.navigate('#/home');
    assert.equal(find('[data-assignment-week]'), null);
    assert.equal(env.root.querySelectorAll('.sports-central').length, 1);
    env.navigate('#/coaches-poll');
    assert.deepEqual(calls, ['opening', 'draft', 'submit']);
    click(env, find('[data-poll-night]'));
    assert.match(find('.working-notice').textContent, /counting votes/);
    await settled();
    assert.match(find('.cp-night').textContent, /Before · Poll 1/);
    assert.ok(find('[data-week-complete="5"]'));
    assert.equal(find('[data-poll-night]'), null);
    assert.deepEqual(calls, ['opening', 'draft', 'submit', 'nightOff']);
  } finally { env.controller.dispose(); }
});
