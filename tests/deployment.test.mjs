import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { LIVE_GAME_URL, isCanonicalGameLocation, bootstrapGame } from "../site/assets/deployment.js";
import { DEFAULT_BRANDING } from "../site/assets/api.js";
import { athleticText, escapeText } from "../site/assets/athletic-type.js";

const outsideGame = [
  "http://127.0.0.1:8000/game/", "http://localhost:8000/game/", "https://localhost/game/",
  "http://[::1]:8000/game/", "http://192.168.1.10/game/", "file:///tmp/game/site/index.html",
  "https://example.test/game/", "http://robertvandermolen.github.io/game/",
  "https://robertvandermolen.github.io/", "https://robertvandermolen.github.io/another-game/",
  "https://robertvandermolen.github.io/game/preview.html", "https://robertvandermolen.github.io/game-copy/",
  "https://robertvandermolen.github.io.example.test/game/", "https://robertvandermolen.github.io./game/",
  "https://robertvandermolen.github.io/game%2F", "https://user:pass@robertvandermolen.github.io/game/",
  "not a URL", "", undefined,
];

test("only the existing HTTPS game document and its normal query/hash routes are playable", () => {
  assert.equal(LIVE_GAME_URL, "https://robertvandermolen.github.io/game/");
  for (const page of [LIVE_GAME_URL, LIVE_GAME_URL + "index.html", LIVE_GAME_URL + "#/roster", LIVE_GAME_URL + "?view=home#/recruiting/player/p-02?tab=scouting"]) assert.equal(isCanonicalGameLocation(page), true, page);
  for (const page of outsideGame) assert.equal(isCanonicalGameLocation(page), false, String(page));
});

test("noncanonical bootstrap returns the live-game link before config, API or session work", async () => {
  for (const pageUrl of outsideGame) {
    const calls = [];
    const result = await bootstrapGame({ pageUrl,
      loadConfig: async () => { calls.push("config"); throw Error("Must not fetch configuration"); },
      makeApi: () => { calls.push("API"); throw Error("Must not create API"); },
      makeSession: () => { calls.push("session"); throw Error("Must not create session"); },
    });
    assert.deepEqual(result, { kind: "canonical-link", href: LIVE_GAME_URL });
    assert.deepEqual(calls, [], String(pageUrl));
  }
});

test("canonical bootstrap creates the existing client directly, with no alternate transport options", async () => {
  const calls = [], api = {}, session = {};
  const endpoint = "https://script.google.com/macros/s/fictional-test-deployment/exec";
  const result = await bootstrapGame({ pageUrl: LIVE_GAME_URL,
    loadConfig: async () => { calls.push("config"); return { apiUrl: endpoint, localReview: true }; },
    makeApi: (...args) => { calls.push(["API", ...args]); return api; },
    makeSession: value => { calls.push(["session", value]); return session; },
  });
  assert.deepEqual(calls, ["config", ["API", endpoint], ["session", api]]);
  assert.deepEqual(result, { kind: "ready", api, session });
});

test("canonical configuration and client failures stop initialization without a session fallback", async () => {
  for (const failureAt of ["config", "API"]) {
    let sessions = 0;
    const failure = Error("Fixture " + failureAt + " unavailable");
    await assert.rejects(bootstrapGame({ pageUrl: LIVE_GAME_URL,
      loadConfig: async () => { if (failureAt === "config") throw failure; return { apiUrl: "fixture" }; },
      makeApi: () => { throw failure; },
      makeSession: () => { sessions++; },
    }), failure);
    assert.equal(sessions, 0);
  }
});

const appSource = (await readFile(new URL("../site/assets/app.js", import.meta.url), "utf8"))
  .replace(/^import .+;\n/gm, "").replaceAll("import.meta.url", "fixtureModuleUrl");

async function appBootstrap(pageUrl, { unavailable = false } = {}) {
  const elements = new Map();
  const calls = [];
  function element() { return { disabled: false, value: "", textContent: "", addEventListener() {}, querySelector: () => ({ textContent: "" }) }; }
  const root = element();
  Object.defineProperty(root, "innerHTML", {
    get() { return this.markup || ""; },
    set(markup) {
      this.markup = markup;
      for (const key of [...elements.keys()]) if (!["app", "team-confirmation"].includes(key)) elements.delete(key);
      for (const [, id] of markup.matchAll(/\bid="([^"]+)"/g)) elements.set(id, element());
    },
  });
  elements.set("app", root); elements.set("team-confirmation", element());
  const context = vm.createContext({
    document: { body: { dataset: {} }, getElementById: id => elements.get(id) || null },
    window: { addEventListener() {}, scrollTo() {} }, location: { href: pageUrl }, URL,
    LIVE_GAME_URL, isCanonicalGameLocation, bootstrapGame, DEFAULT_BRANDING,
    athleticText, esc: escapeText, fixtureModuleUrl: LIVE_GAME_URL + "assets/app.js",
    stageForRecord() {}, normalizeTeamName: value => value, validTeamName: () => true,
    fetch: async (...args) => { calls.push(["fetch", ...args]); return { ok: !unavailable, json: async () => ({ apiUrl: "fixture-live-API", localReview: true }) }; },
    createApi: (...args) => { calls.push(["API", ...args]); return {}; },
    createSession: api => { calls.push(["session", api]); return {}; },
  });
  await vm.runInContext("(async () => {\n" + appSource + "\n})()", context);
  return { root, calls, elements };
}

test("actual app bootstrap on local/copied pages renders only the live link and issues no requests", async () => {
  for (const page of ["http://127.0.0.1:8000/game/", "http://localhost:8000/game/", "file:///tmp/game/index.html", "https://example.test/game/"]) {
    const app = await appBootstrap(page);
    assert.deepEqual(app.calls, []);
    assert.ok(app.root.innerHTML.includes('href="' + LIVE_GAME_URL + '"'));
    assert.equal(app.elements.has("access-code"), false);
    assert.equal(app.elements.has("login-form"), false);
  }
});

test("actual canonical app bootstrap loads normal config and enables its existing login form", async () => {
  const app = await appBootstrap(LIVE_GAME_URL + "#/roster");
  assert.equal(app.calls.length, 3);
  assert.equal(String(app.calls[0][1]), LIVE_GAME_URL + "assets/config.json");
  assert.equal(app.calls[0][2].cache, "no-store");
  assert.deepEqual(app.calls[1], ["API", "fixture-live-API"]);
  assert.equal(app.calls[2][0], "session");
  assert.ok(app.elements.has("login-form"));
  assert.equal(app.elements.get("access-code").disabled, false);
  assert.equal(app.elements.get("enter-game").disabled, false);
});

test("actual canonical app bootstrap keeps login disabled when config is unavailable", async () => {
  const app = await appBootstrap(LIVE_GAME_URL, { unavailable: true });
  assert.equal(app.calls.length, 1);
  assert.equal(app.elements.get("access-code").disabled, true);
  assert.equal(app.elements.get("enter-game").disabled, true);
  assert.match(app.root.innerHTML, /temporarily unavailable/);
});
