import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { createRequire } from "node:module";
import { renderCoach, bindCoach } from "../../site/assets/coach.js";
import { renderFacility, bindFacility, facilitySaved } from "../../site/assets/facility.js";
import { renderGamePlan, bindGamePlan } from "../../site/assets/game-plan.js";
import { renderPlayoffs } from "../../site/assets/playoffs.js";
import { renderOffseason } from "../../site/assets/offseason.js";
import { createPlayoffQueue, createOffseasonQueue } from "../../site/assets/playoff-sync.js";
import { renderTrainingRoom, bindTrainingRoom } from "../../site/assets/training-room.js";
import { renderTicketOffice, bindTicketOffice } from "../../site/assets/ticket-office.js";
import { createCoachSync } from "../../site/assets/coach-sync.js";
import { renderGameDay, bindGameDay, renderMatchupStart } from "../../site/assets/game-day.js";
import { nextStep } from "../../site/assets/next-step.js";
import { renderNavigation, renderFrontOffice, sectionAllowed } from "../../site/assets/navigation.js";
import { sportLabel, sportFamily } from "../../site/assets/catalog.js";
import { renderPoll, bindPoll } from "../../site/assets/poll.js";
import { currentLeague, renderSeasonHome, renderOpeningFive, bindOpeningReveal, renderSeasonAnalysis, renderSeasonResults, renderPlayerSeason, bindSeasonEvents, renderSchedule } from "../../site/assets/season.js";
import { workingButton, workingNotice } from "../../site/assets/working.js";
import { renderWeekStatus } from "../../site/assets/week-status.js";
import { bindMeeting, renderMeeting } from "../../site/assets/meeting.js";
import { bindBoardReport, renderBoardReport } from "../../site/assets/board-report.js";
import { renderPressRow } from "../../site/assets/press-row.js";
import { bindStatHelp, statHelp, statTerm } from "../../site/assets/stat-help.js";
import { athleticText, escapeText } from "../../site/assets/athletic-type.js";
const Week2Core = createRequire(import.meta.url)("../../backend/apps_script/Week2.gs");

// Run the real controller with a small DOM adapter. Exposing its closures is the
// only controller change: rendering, guards, mutation handling and event binding
// remain the production implementation. This establishes behavior, not layout.
const controllerSource = (await readFile(new URL("../../site/assets/management.js", import.meta.url), "utf8"))
  .replace(/^import .+;\n/gm, "")
  .replace(/^export /gm, "")
  .replace("return Object.freeze({ dispose, get busy() { return busy; } });", "return Object.freeze({ dispose, get busy() { return busy; }, testing: { mutate, reload, retry, blocked, openSigning } });");
const leagueSource = await readFile(new URL("../../backend/apps_script/League.gs", import.meta.url), "utf8");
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

function controllerHarness(initialRecord = controllerRecord(), width = 1280, { hash = "#/recruiting", methods = {} } = {}) {
  let record = clone(initialRecord);
  const document = { activeElement: null, createElement(tag) { return new ControllerElement(document, tag); } };
  document.body = document.createElement("body");
  document.body.dataset = {};
  const root = document.createElement("div"); document.body.append(root);
  const listeners = new Map();
  const mediaBindings = { last: null, disposals: 0 };
  const location = { hash, pathname: "/game/", search: "" };
  const session = {
    get record() { return clone(record); },
    busy: false, hasPendingSave: false,
    refresh: async () => { record.version++; },
    retry: async () => { session.hasPendingSave = false; record.version++; },
    ...methods,
  };
  const context = vm.createContext({ renderCoach, bindCoach, renderFacility, bindFacility, facilitySaved, renderPlayoffs, createPlayoffQueue, renderOffseason, createOffseasonQueue, renderTrainingRoom, bindTrainingRoom, renderTicketOffice, bindTicketOffice, renderGamePlan, bindGamePlan, createCoachSync, renderGameDay, bindGameDay, renderMatchupStart, sportLabel, sportFamily, nextStep,
    renderNavigation, renderFrontOffice, sectionAllowed, renderSchedule,
    document, location, URLSearchParams, Intl, console, bindStatHelp, statTerm, statHelp, renderWeekStatus, renderPoll, bindPoll, currentLeague, workingButton, workingNotice, renderMeeting, bindMeeting, renderBoardReport, bindBoardReport, renderPressRow, bindSportsCentral: (_root, options) => { mediaBindings.last = options; return () => mediaBindings.disposals++; }, bindPressRow: () => () => {}, renderSeasonHome, renderOpeningFive, bindOpeningReveal, renderSeasonAnalysis, renderSeasonResults, renderPlayerSeason, bindSeasonEvents, setTimeout, clearTimeout, esc: escapeText, athleticText,
    window: { innerWidth: width, innerHeight: 844, scrollTo() {}, addEventListener: (name, fn) => listeners.set(name, fn), removeEventListener: name => listeners.delete(name) },
    history: { replaceState(_state, _title, url) { location.hash = url.startsWith("#") ? url : ""; } },
    createPortraitObserver: () => () => {}, renderLogo: async () => "",
  });
  vm.runInContext(controllerSource + "\nglobalThis.controllerFactory = createManagement;", context);
  const controller = context.controllerFactory({ root, session, onLogout() {} });
  return { root, document, session, controller, location, mediaBindings, flushHash() { listeners.get("hashchange")(); }, navigate(hash) { location.hash = hash; listeners.get("hashchange")(); } };
}

function click(env, element) {
  assert.ok(element, 'Expected an actual rendered control');
  const previous = env.location.hash;
  element.trigger('click');
  if (env.location.hash !== previous) env.flushHash();
}

export { ControllerElement, controllerHarness, controllerRecord, click };
