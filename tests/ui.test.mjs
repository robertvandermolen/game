import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { ApiError, createSession, DEFAULT_BRANDING } from "../site/assets/api.js";
import { SPORTS, LOGOS, sportFamily, sportLabel } from "../site/assets/catalog.js";
import { colorsHaveLowContrast } from "../site/assets/branding.js";
import { renderJersey } from "../site/assets/jerseys.js";
import { athleticText, escapeText } from "../site/assets/athletic-type.js";
import { stageForRecord, normalizeTeamName, validTeamName } from "../site/assets/progression.js";
import { workingButton } from "../site/assets/working.js";

// Exercise the real UI functions and event handlers without a browser dependency.
// Only module imports and the network bootstrap are replaced. Layout, Google
// transport, and real-browser accessibility remain separate acceptance checks.
const source = await readFile(new URL("../site/assets/app.js", import.meta.url), "utf8");
const bootstrap = source.lastIndexOf("\nif (isCanonicalGameLocation(location.href)) showWelcome();\ntry {");
assert.ok(bootstrap > 0, "Locate the application bootstrap without replacing UI behavior");
const uiSource = source.slice(0, bootstrap).replace(/^import .+;\n/gm, "");
const clone = (value) => structuredClone(value);
const tick = () => new Promise((resolve) => setImmediate(resolve));

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

const decode = (value) => value.replace(/&(?:amp|lt|gt|quot|#39);/g,
  (entity) => ({ "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'" })[entity]);
const voidTags = new Set(["input", "br", "hr", "img", "meta", "link"]);

class Element {
  constructor(document, tagName, attributes = {}) {
    this.document = document;
    this.tagName = tagName;
    this.attributes = { ...attributes };
    this.dataset = {};
    for (const [name, value] of Object.entries(attributes)) {
      if (name.startsWith("data-")) this.dataset[name.slice(5).replace(/-([a-z])/g, (_, letter) => letter.toUpperCase())] = value;
    }
    this.value = attributes.value || "";
    this.disabled = false;
    this.hidden = false;
    this.inert = false;
    this.open = false;
    this.style = {};
    this.children = [];
    this.listeners = new Map();
    this.classList = {
      toggle: (name, force) => {
        const classes = new Set((this.attributes.class || "").split(/\s+/).filter(Boolean));
        const enabled = force ?? !classes.has(name);
        if (enabled) classes.add(name); else classes.delete(name);
        this.attributes.class = [...classes].join(" ");
        return enabled;
      },
    };
  }

  set innerHTML(markup) {
    this.markup = String(markup);
    this.children = [];
    const stack = [this];
    const tags = /<(\/)?([A-Za-z][\w:-]*)([^>]*)>/g;
    let end = 0;
    for (const match of this.markup.matchAll(tags)) {
      if (match.index > end) stack.at(-1).children.push(decode(this.markup.slice(end, match.index)));
      end = match.index + match[0].length;
      if (match[1]) { if (stack.length > 1) stack.pop(); continue; }
      const attributes = Object.fromEntries([...match[3].matchAll(/([\w:-]+)\s*=\s*"([^"]*)"/g)]
        .map((attribute) => [attribute[1], decode(attribute[2])]));
      const child = new Element(this.document, match[2], attributes);
      child.parentElement = stack.at(-1);
      child.parentElement.children.push(child);
      if (!voidTags.has(match[2]) && !/\/\s*$/.test(match[3])) stack.push(child);
    }
    if (end < this.markup.length) stack.at(-1).children.push(decode(this.markup.slice(end)));
  }

  get innerHTML() { return this.markup ?? this.textContent; }
  set textContent(value) { this.children = [String(value)]; }
  get textContent() { return this.children.map((child) => typeof child === "string" ? child : child.textContent).join(""); }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return this.attributes[name] ?? null; }
  addEventListener(name, listener) {
    if (!this.listeners.has(name)) this.listeners.set(name, []);
    this.listeners.get(name).push(listener);
  }
  async trigger(name, fields = {}) {
    const event = { preventDefault() { this.defaultPrevented = true; }, ...fields };
    await Promise.all((this.listeners.get(name) || []).map((listener) => listener(event)));
  }
  focus() { this.document.activeElement = this; }
  showModal() { this.open = true; }
  close() { this.open = false; }
  matches(selector) {
    const tag = selector.match(/^[a-z][\w-]*/i)?.[0];
    if (tag && tag !== this.tagName) return false;
    const id = selector.match(/#([\w-]+)/)?.[1];
    if (id && this.attributes.id !== id) return false;
    for (const [, className] of selector.matchAll(/\.([\w-]+)/g)) {
      if (!(this.attributes.class || "").split(/\s+/).includes(className)) return false;
    }
    for (const [, name, value] of selector.matchAll(/\[([^\]=]+)(?:="([^"]*)")?\]/g)) {
      if (!(name in this.attributes) || (value !== undefined && this.attributes[name] !== value)) return false;
    }
    return true;
  }
  querySelectorAll(selector) {
    const selectors = selector.split(/\s+/);
    const result = [];
    const visit = (node) => {
      for (const child of node.children) {
        if (typeof child === "string") continue;
        let ancestor = child;
        let index = selectors.length - 1;
        if (child.matches(selectors[index--])) {
          while (index >= 0 && ancestor.parentElement) {
            ancestor = ancestor.parentElement;
            if (ancestor.matches(selectors[index])) index -= 1;
          }
          if (index < 0) result.push(child);
        }
        visit(child);
      }
    };
    visit(this);
    return result;
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
}

function makeDocument() {
  const document = { activeElement: null };
  document.body = new Element(document, "body");
  document.body.innerHTML = '<div id="app"></div><dialog id="team-confirmation"></dialog>';
  document.querySelectorAll = (selector) => document.body.querySelectorAll(selector);
  document.querySelector = (selector) => document.body.querySelector(selector);
  document.getElementById = (id) => document.querySelector(`#${id}`);
  return document;
}

function record(overrides = {}) {
  return {
    gameId: "league-001", sport: "basketball", version: 3,
    updatedAt: "2026-12-19T18:00:00.000Z", saveSchemaVersion: 2,
    stage: "team-creation", teamDraft: { ...DEFAULT_BRANDING, homeCity: "Terre Haute", nickname: "Mustangs" },
    organization: null, ...overrides,
  };
}

function finalRecord(gameId, nickname, logoId) {
  const branding = { ...DEFAULT_BRANDING, homeCity: `${nickname} City`, nickname, logoId };
  return record({ gameId, stage: "team-home", teamDraft: branding,
    organization: { ...branding, organizationId: `fixture-${gameId}`, sport: "basketball", creationStatus: "created", createdAt: "2026-12-19T18:00:00.000Z" } });
}

async function sessionFixture(initial = record(), onMutation) {
  const requests = [];
  let current = clone(initial);
  const session = createSession({
    makeRequest: (action, fields) => ({ apiVersion: 1, action, requestId: crypto.randomUUID(), ...fields }),
    async send(request) {
      requests.push(clone(request));
      if (["student.get", "student.login"].includes(request.action)) return { record: clone(current) };
      if (request.action === "student.logout") return { loggedOut: true };
      if (onMutation) return onMutation(request);
      current = { ...current, sport: request.sport, version: request.expectedVersion + 1,
        teamDraft: { ...request.branding } };
      return { record: clone(current), replayed: false };
    },
  });
  await session.login("A".repeat(43)); // Non-production fixture only.
  return { session, requests, draftRequests: () => requests.filter(({ action }) => action === "student.draft") };
}

const logoSvg = (id, colors = DEFAULT_BRANDING) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" aria-label="${id}"><path fill="${colors.primaryColor}" d="M0 0H100V100H0Z"/></svg>`;

function harness(session) {
  const document = makeDocument();
  const timers = new Map();
  const managementMounts = [];
  let timerId = 0;
  let logoRenderer = async (id, colors) => logoSvg(id, colors);
  const context = vm.createContext({
    document, window: { addEventListener() {} }, structuredClone, console,
    createManagement({ root, session: mountedSession }) {
      const mounted = { gameId: mountedSession.record.gameId, disposed: false, busy: false,
        dispose() { this.disposed = true; } };
      managementMounts.push(mounted);
      root.innerHTML = '<main id="management-game">' + mountedSession.record.organization.nickname + '</main>';
      return mounted;
    },
    setTimeout(callback) { timers.set(++timerId, callback); return timerId; },
    clearTimeout(id) { timers.delete(id); },
    ApiError, DEFAULT_BRANDING, SPORTS, LOGOS, sportFamily, sportLabel, colorsHaveLowContrast, renderJersey,
    athleticText, esc: escapeText, stageForRecord, normalizeTeamName, validTeamName, workingButton,
    renderLogo: (...args) => logoRenderer(...args),
    renderSportIcon: async (id) => logoSvg(id),
  });
  vm.runInContext(uiSource, context, { filename: "site/assets/app.js" });
  const ui = vm.runInContext("({showTeam, showHome, showWelcome, showSports, logout, openConfirmation, retrySave, reloadRecord, paintBranding, setColor})", context);
  const adopt = (next) => {
    context.fixtureSession = next;
    vm.runInContext("session = fixtureSession; api = {}; adoptRecord();", context);
  };
  adopt(session);
  return {
    document, ui, adopt, managementMounts,
    element: (id) => document.getElementById(id),
    renderLogosWith(renderer) { logoRenderer = renderer; },
    state: () => vm.runInContext("({view, preparingConfirmation, loggingOut, statusMessage})", context),
    async edit(id, value) {
      const input = document.getElementById(id);
      input.value = value;
      await input.trigger("input");
    },
  };
}

function assertWorking(button, label) {
  assert.equal(button.disabled, true);
  assert.ok(button.matches(".is-working"));
  assert.equal(button.getAttribute("aria-busy"), "true");
  assert.equal(button.textContent, label);
}

test("login shows progress immediately, blocks duplicate submission and resets after a rejection", async () => {
  const reply = deferred();
  let requests = 0;
  const h = harness({ record: record(), login() { requests++; return reply.promise; } });
  h.ui.showWelcome();
  const form = h.element("login-form"), button = h.element("enter-game"), input = h.element("access-code");
  input.value = "mock";
  const first = form.trigger("submit");
  assertWorking(button, "Signing in…");
  assert.equal(input.disabled, true);
  assert.match(h.element("login-feedback").textContent, /Loading your game/);
  await form.trigger("submit");
  assert.equal(requests, 1);
  reply.reject(new ApiError("AUTH", "Rejected"));
  await first;
  assert.equal(button.disabled, false);
  assert.equal(button.getAttribute("aria-busy"), "false");
  assert.equal(button.matches(".is-working"), false);
  assert.equal(button.textContent, "Enter Game");
  assert.equal(input.disabled, false);
  assert.equal(h.document.activeElement, input);
  assert.match(h.element("login-feedback").textContent, /not recognized/);
});

test("sport selection and reloading saved progress show feedback on the initiating control", async () => {
  const reply = deferred();
  const fixture = await sessionFixture(record(), () => reply.promise);
  const h = harness(fixture.session);
  h.ui.showSports();
  await h.document.querySelector('[data-sport="baseball"]').trigger("click");
  await h.element("continue").trigger("click");
  assertWorking(h.element("continue"), "Saving…");
  assert.match(h.element("save-status").textContent, /Saving your sport/);
  assert.equal(h.element("recovery-actions").hidden, true);
  reply.reject(new ApiError("CONFLICT", "Out of date"));
  await tick();
  assert.equal(h.element("continue").matches(".is-working"), false);
  assert.equal(h.element("recovery-actions").hidden, false);
  const reload = h.ui.reloadRecord();
  assertWorking(h.element("reload-record"), "Reloading…");
  assert.equal(h.element("logout").disabled, true);
  await reload;
  assert.equal(h.state().view, "team");
  assert.equal(h.element("create-team").disabled, false);
});

test("team confirmation keeps progress inside the dialog and retries a lost save only once", async () => {
  const first = deferred(), second = deferred();
  let attempts = 0;
  const fixture = await sessionFixture(record(), () => (++attempts === 1 ? first : second).promise);
  const h = harness(fixture.session);
  h.ui.showTeam();
  const preview = h.ui.openConfirmation();
  assertWorking(h.element("create-team"), "Preparing…");
  await preview;
  const confirm = h.element("confirm-create"), submission = confirm.trigger("click");
  assertWorking(confirm, "Creating…");
  assert.match(h.element("confirmation-status").textContent, /Creating your team/);
  assert.equal(h.element("cancel-create").disabled, true);
  await confirm.trigger("click");
  assert.equal(attempts, 1);
  first.reject(new ApiError("TRANSPORT", "Lost response", { uncertain: true }));
  await submission;
  assert.equal(h.element("team-confirmation").open, false);
  assert.match(h.element("save-status").textContent, /Save not confirmed/);
  const retry = h.ui.retrySave();
  assertWorking(h.element("retry-save"), "Retrying…");
  assert.equal(h.element("reload-record").disabled, true);
  await h.ui.retrySave();
  assert.equal(attempts, 2);
  assert.deepEqual(fixture.requests.at(-1), fixture.requests.at(-2));
  second.resolve({ record: finalRecord("league-001", "Mustangs", "mustangs") });
  await retry;
  assert.equal(h.managementMounts.length, 1);
});

test("logout discards preview edits without saving and an old form cannot open confirmation", async () => {
  const fixture = await sessionFixture();
  const h = harness(fixture.session);
  h.ui.showTeam();
  await tick();
  await h.edit("nickname", "Comets");
  const form = h.element("team-form");
  await h.ui.logout();
  await form.trigger("submit");
  await tick();
  assert.equal(fixture.draftRequests().length, 0);
  assert.equal(fixture.session.record, null);
  assert.equal(h.document.body.dataset.screen, "welcome");
  assert.equal(h.element("team-confirmation").open, false);
  assert.match(h.element("login-feedback").textContent, /Create Team was not confirmed/);
});

test("preview edits remain in memory until the confirmation sends one final creation payload", async () => {
  let mutation;
  const fixture = await sessionFixture(record(), async request => {
    mutation = clone(request);
    return { record: finalRecord("league-001", request.branding.nickname, request.branding.logoId) };
  });
  const h = harness(fixture.session);
  h.ui.showTeam();
  await tick();
  await h.edit("nickname", "First Draft");
  await h.edit("nickname", "Latest Draft");
  assert.equal(fixture.draftRequests().length, 0);
  assert.equal(fixture.session.record.teamDraft.nickname, "Mustangs");
  await h.ui.openConfirmation();
  assert.equal(h.element("team-confirmation").open, true);
  await h.element("confirm-create").trigger("click");
  assert.equal(mutation.action, "student.createTeam");
  assert.equal(mutation.branding.nickname, "Latest Draft");
  assert.equal(mutation.expectedVersion, 3);
  assert.equal(fixture.draftRequests().length, 0);
  assert.equal(fixture.session.record.organization.nickname, "Latest Draft");
  assert.equal(h.managementMounts.length, 1);
});

test("an invalid local draft does not prevent secure logout", async () => {
  const fixture = await sessionFixture();
  const h = harness(fixture.session);
  h.ui.showTeam();
  await tick();
  await h.edit("home-city", "<invalid>");
  await h.ui.logout();
  assert.equal(fixture.session.record, null);
  assert.equal(fixture.draftRequests().length, 0);
  assert.equal(h.document.body.dataset.screen, "welcome");
  assert.match(h.element("login-feedback").textContent, /Create Team was not confirmed/);
});

test("an unreadable creation response retains its exact pending save until logout clears the memory session", async () => {
  const fixture = await sessionFixture(record(), async () => {
    throw new ApiError("TRANSPORT", "Fixture response lost", { uncertain: true });
  });
  const h = harness(fixture.session);
  h.ui.showTeam();
  await tick();
  await h.edit("nickname", "Unsure Comets");
  await h.ui.openConfirmation();
  await h.element("confirm-create").trigger("click");
  assert.equal(fixture.session.hasPendingSave, true);
  await h.ui.logout();
  assert.equal(fixture.session.record, null);
  assert.equal(fixture.session.hasPendingSave, false);
  assert.equal(fixture.draftRequests().length, 0);
  assert.equal(fixture.requests.filter(request => request.action === "student.createTeam").length, 1);
  assert.match(h.element("login-feedback").textContent, /save was not confirmed/);
});

test("a failed confirmation artwork request can be retried without submitting creation", async () => {
  const fixture = await sessionFixture();
  const h = harness(fixture.session);
  h.ui.showTeam();
  await tick();
  h.renderLogosWith(async () => { throw new Error("Fixture artwork unavailable"); });
  await h.ui.openConfirmation();
  assert.equal(h.state().preparingConfirmation, false);
  assert.equal(h.element("create-team").disabled, false);
  assert.equal(h.element("team-confirmation").open, false);
  assert.match(h.element("save-status").textContent, /artwork could not load/);
  h.renderLogosWith(async (id, colors) => logoSvg(id, colors));
  await h.ui.openConfirmation();
  assert.equal(h.element("team-confirmation").open, true);
  assert.equal(fixture.requests.filter(({ action }) => action === "student.createTeam").length, 0);
});

test("logging out disposes the previous management view before mounting another student", async () => {
  const first = await sessionFixture(finalRecord("league-001", "Alpha Foxes", "foxes"));
  const second = await sessionFixture(finalRecord("league-002", "Beta Comets", "comets"));
  const h = harness(first.session);
  await h.ui.showHome();
  assert.equal(h.managementMounts[0].disposed, false);
  await h.ui.logout();
  assert.equal(h.managementMounts[0].disposed, true);
  h.adopt(second.session);
  await h.ui.showHome();
  assert.equal(h.managementMounts[1].gameId, "league-002");
  assert.match(h.element("management-game").textContent, /Beta Comets/);
  assert.doesNotMatch(h.element("management-game").textContent, /Alpha Foxes/);
});

test("delayed confirmation artwork cannot open an old student's dialog after logout", async () => {
  const first = await sessionFixture();
  const second = await sessionFixture(record({ gameId: "league-002", teamDraft: { ...DEFAULT_BRANDING, homeCity: "Beta City", nickname: "Beta Comets", logoId: "comets" } }));
  const h = harness(first.session);
  h.ui.showTeam();
  await tick();
  const oldArtwork = deferred();
  h.renderLogosWith((id, colors) => id === "mustangs" ? oldArtwork.promise : Promise.resolve(logoSvg(id, colors)));
  const oldConfirmation = h.ui.openConfirmation();
  await tick();
  assert.equal(h.state().preparingConfirmation, true);
  await h.ui.logout();
  h.adopt(second.session);
  h.ui.showTeam();
  await tick();
  oldArtwork.resolve(logoSvg("mustangs"));
  await oldConfirmation;
  assert.equal(h.element("team-confirmation").open, false);
  assert.equal(h.element("nickname").value, "Beta Comets");
  assert.equal(second.session.record.organization, null);
});

test("typing while artwork loads still fills all twelve logos in the latest team colors", async () => {
  const fixture = await sessionFixture();
  const h = harness(fixture.session);
  const artwork = deferred();
  h.renderLogosWith(async (id, colors) => { await artwork.promise; return logoSvg(id, colors); });
  h.ui.showTeam();
  h.ui.setColor("primaryColor", "#123456");
  await h.edit("nickname", "Newest Name");
  artwork.resolve();
  await tick();
  const logos = h.document.querySelectorAll("[data-logo] span");
  assert.equal(logos.length, 12);
  for (const logo of logos) {
    assert.match(logo.innerHTML, /fill="#123456"/);
    assert.doesNotMatch(logo.innerHTML, /#0D2C6C/);
  }
  assert.equal(h.element("preview-city").textContent, "Terre Haute");
  assert.match(h.element("preview-nickname").innerHTML, /NEWEST NAME|Newest Name/);
});

test("team setup retains a live jersey fallback when mascot rendering is unavailable", async () => {
  const fixture = await sessionFixture(record({ sport: "football" }));
  const h = harness(fixture.session);
  h.ui.showTeam();
  await tick();
  assert.equal(h.element("mascot-preview").hidden, true);
  assert.equal(h.element("jersey-preview").hidden, false);
  assert.match(h.element("jersey-preview").innerHTML, /jersey-football/);
  await h.edit("nickname", "Storm");
  await h.document.querySelector('[data-logo="tempest"]').trigger("click");
  await tick();
  assert.match(h.element("jersey-preview").innerHTML, /STORM Football jersey/);
  assert.equal(h.element("nickname").value, "Storm");
  assert.equal(h.element("preview-loading").hidden, true);
});
