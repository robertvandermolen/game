import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { webcrypto } from "node:crypto";
import vm from "node:vm";
import { createAdminSession, ADMIN_URL, isAdminLocation, localDate, csvDocument, filteredAccounts, accountTargets, chosenAccessCodes, activityRequest, beginGoogleSignIn, finishGoogleSignIn } from "../site/assets/admin-api.js";

test("chosen code lists preserve case and CSV values and reject invalid or repeated entries", () => {
  const codes = ["1", "Fixture-Alpha2027", "Fixture-alpha2027", " Space !?É ", "F".repeat(80), "Unicode\u2028separator"];
  assert.deepEqual(chosenAccessCodes(codes.join("\r\n") + "\r\n"), codes);
  for (const invalid of ["", "Fixture-Alpha2027\nFixture-Alpha2027", codes.join("\n") + "\n\n", Array.from({ length: 31 }, (_, index) => String(index)).join("\n")]) assert.throws(() => chosenAccessCodes(invalid), { code: "VALIDATION" });
  const csv = csvDocument(["gameId", "accessCode"], codes.map((code, index) => ["league-00" + index, code]));
  for (const code of codes) assert.ok(csv.includes('"' + code + '"'));
});

test("teacher dialogs send chosen creation and code replacement with exact revisions while keeping random issuance optional", async () => {
  const source = (await readFile(new URL("../site/assets/admin.js", import.meta.url), "utf8")).replace(/^import .+;\n/gm, "");
  const bootstrap = source.lastIndexOf("\nif (!isAdminLocation(location.href))");
  const calls = [], dialogs = [], fields = new Map();
  const fakeDialog = { querySelector(selector) { if (!fields.has(selector)) fields.set(selector, { addEventListener() {} }); return fields.get(selector); } };
  const fixtureAccount = { gameId: "league-001", accountVersion: 8, recordVersion: 42 };
  const context = vm.createContext({ featuresForProgress, SPORT_IDS, sportLabel, document: { getElementById: () => ({}) }, createAssetLoader: () => () => {}, esc: escapeText, ADMIN_URL, accountTargets, chosenAccessCodes, fakeDialog, dialogs, calls, fixtureAccount });
  vm.runInContext(source.slice(0, bootstrap) + '\ndialogForm=(...args)=>{dialogs.push(args);return fakeDialog;};session={call:async(action,fields)=>{calls.push({action,fields});return {};}};loadSection=async()=>{};accounts=[fixtureAccount];adminVersion=7;globalThis.createFixture=()=>createAccounts();globalThis.changeFixture=()=>changeAccessCode(fixtureAccount.gameId);', context);
  context.createFixture();
  const create = dialogs[0], chosen = new Map([["codeMode", "chosen"], ["accessCodes", "Fixture-Alpha2027\nFixture-Beta2027"], ["batchId", ""]]);
  assert.match(create[1], /value="chosen">Choose my own codes/); assert.match(create[1], /Generate random codes/); assert.doesNotMatch(create[1], /Semester|batchId/);
  create[4].validate(chosen); await create[3](chosen);
  assert.deepEqual(JSON.parse(JSON.stringify(calls[0])), { action: "admin.accounts.create", fields: { quantity: 2, accessCodes: ["Fixture-Alpha2027", "Fixture-Beta2027"], expectedAdminVersion: 7 } });
  await create[3](new Map([["codeMode", "random"], ["quantity", "3"], ["batchId", ""]]));
  assert.equal(calls[1].fields.quantity, 3); assert.equal(Object.hasOwn(calls[1].fields, "accessCodes"), false);
  context.changeFixture();
  const change = dialogs[1], form = new Map([["accessCode", "1"], ["repeatCode", "1"]]);
  assert.equal(change[4].expected, "CHANGE CODE"); assert.doesNotMatch(change[1], /\b(?:pattern|minlength|maxlength)=/);
  assert.throws(() => change[4].validate(new Map([["accessCode", "Fixture-Edited2027"], ["repeatCode", "Different-Code2027"]])), /do not match/);
  change[4].validate(form); await change[3](form);
  assert.deepEqual(JSON.parse(JSON.stringify(calls[2])), { action: "admin.accounts.change", fields: { operation: "set-code", targets: [{ gameId: "league-001", expectedVersion: 8, expectedRecordVersion: 42 }], accessCode: "1", confirmation: "CHANGE CODE" } });
});
import { SPORT_IDS, sportLabel } from "../site/assets/catalog.js";
import { escapeText } from "../site/assets/athletic-type.js";
import { createAssetLoader, renderLogo } from "../site/assets/branding.js";
import { statValue, money, heightLabel, filterAndSortPlayers, featuresForProgress } from "../site/assets/management.js";
import { meeting1 } from "../site/assets/board-data.js";
import { activeReport } from "../site/assets/board-report.js";
import { workingButton, workingNotice } from "../site/assets/working.js";

const failure = code => Object.assign(Error("Isolated fixture " + code), { code });
const token = "S".repeat(43);
function fixture() {
  let now = Date.parse("2027-01-01T12:00:00.000Z"), handler;
  const requests = [];
  const transport = { makeRequest: (action, fields = {}) => ({ apiVersion: 1, action, requestId: "fixture-" + (requests.length + 1), ...fields }),
    async send(request) { requests.push(structuredClone(request)); if (handler) return handler(request); if (request.action === "admin.auth.finish") return { sessionToken: token, expiresAt: new Date(now + 45 * 60000).toISOString() }; return { ok: true }; } };
  const session = createAdminSession("fixture-endpoint", { transport, now: () => now });
  return { session, requests, setHandler(fn) { handler = fn; }, advance(ms) { now += ms; } };
}

test("admin page is available only under the existing live admin path", () => {
  for (const url of [ADMIN_URL, ADMIN_URL + "index.html", ADMIN_URL + "?code=fixture&state=fixture", ADMIN_URL.slice(0, -1)]) assert.equal(isAdminLocation(url), true);
  for (const url of ["http://localhost:8000/game/admin/", "http://127.0.0.1/game/admin/", "file:///tmp/admin/index.html", "https://example.test/game/admin/", "https://robertvandermolen.github.io/game/", "https://user:pass@robertvandermolen.github.io/game/admin/"]) assert.equal(isAdminLocation(url), false);
});

test("admin session admits only administrative requests and rejects request metadata replacement", async () => {
  const f = fixture();
  await assert.rejects(f.session.call("admin.accounts.list"), { code: "SESSION_EXPIRED" });
  await f.session.googleFinish({});
  await f.session.call("admin.accounts.list");
  assert.equal(f.requests.at(-1).sessionToken, token);
  assert.equal(f.requests.at(-1).adminToken, undefined);
  for (const action of ["student.get", "student.login", "student.save", "student.league.sign", "admin.unrecognized", "admin.auth.login"]) await assert.rejects(f.session.call(action), { code: "VALIDATION" });
  for (const key of ["action", "requestId", "apiVersion", "sessionToken", "adminToken"]) await assert.rejects(f.session.call("admin.accounts.list", { [key]: "replacement" }), { code: "VALIDATION" });
});

test("uncertain administrative writes retain the exact request and block another write until retry", async () => {
  const f = fixture(); await f.session.googleFinish({});
  let attempts = 0;
  f.setHandler(request => { if (request.action === "admin.accounts.create" && attempts++ === 0) throw failure("TRANSPORT"); return { issued: [], codesUnavailable: true }; });
  await assert.rejects(f.session.call("admin.accounts.create", { quantity: 2, expectedAdminVersion: 3 }), { code: "TRANSPORT" });
  assert.equal(f.session.hasPending, true);
  const pending = structuredClone(f.requests.at(-1));
  await assert.rejects(f.session.call("admin.accounts.change", { operation: "delete" }), { code: "PENDING" });
  const result = await f.session.retry();
  assert.deepEqual(f.requests.at(-1), pending);
  assert.equal(result.codesUnavailable, true);
  assert.equal(f.session.hasPending, false);
});

test("account renaming retains its exact write request until the outcome is confirmed", async () => {
  const f = fixture(); await f.session.googleFinish({});
  let attempts = 0;
  f.setHandler(() => { if (attempts++ === 0) throw failure("TRANSPORT"); return { renamed: true }; });
  await assert.rejects(f.session.call("admin.accounts.rename", { target: { gameId: "league-001", expectedVersion: 2, expectedRecordVersion: 3 }, homeCity: "Fixture City", nickname: "Foxes" }), { code: "TRANSPORT" });
  const pending = structuredClone(f.requests.at(-1));
  assert.equal(f.session.hasPending, true);
  await f.session.retry();
  assert.deepEqual(f.requests.at(-1), pending);
  assert.equal(f.session.hasPending, false);
});

test("lightweight verification keeps the session credential in memory and never extends its deadline", async () => {
  const f = fixture(); await f.session.googleFinish({});
  const deadline = f.session.expiresAt;
  f.advance(60000);
  f.setHandler(request => { assert.equal(request.action, "admin.auth.session"); assert.equal(request.sessionToken, token); return { method: "google", expiresAt: new Date(deadline).toISOString() }; });
  await f.session.verify();
  assert.equal(f.session.expiresAt, deadline);
  assert.equal(f.session.authenticated, true);
  f.setHandler(() => ({ expiresAt: new Date(deadline + 60000).toISOString() }));
  await assert.rejects(f.session.verify(), { code: "TRANSPORT" });
  assert.equal(f.session.expiresAt, deadline);
  f.setHandler(() => { throw failure("AUTH_EXPIRED"); });
  await assert.rejects(f.session.verify(), { code: "AUTH_EXPIRED" });
  assert.equal(f.session.authenticated, false);
});

test("conflicts end a pending operation, authentication expiry clears private session, and logout clears before its response", async () => {
  const f = fixture(); await f.session.googleFinish({});
  f.setHandler(() => { throw failure("CONFLICT"); });
  await assert.rejects(f.session.call("admin.accounts.change", {}), { code: "CONFLICT" });
  assert.equal(f.session.hasPending, false);
  assert.equal(f.session.authenticated, true);
  f.setHandler(() => { throw failure("AUTH_EXPIRED"); });
  await assert.rejects(f.session.call("admin.accounts.list"), { code: "AUTH_EXPIRED" });
  assert.equal(f.session.authenticated, false);
  f.setHandler(null); await f.session.googleFinish({});
  let resolve; f.setHandler(() => new Promise(done => { resolve = done; }));
  const logout = f.session.logout();
  assert.equal(f.session.authenticated, false);
  resolve({ loggedOut: true }); await logout;
  assert.equal(f.requests.at(-1).action, "admin.auth.logout");
});

test("absolute expiration prevents requests and overlapping operations are refused", async () => {
  const f = fixture(); await f.session.googleFinish({});
  let resolve; f.setHandler(() => new Promise(done => { resolve = done; }));
  const request = f.session.call("admin.accounts.list");
  await assert.rejects(f.session.call("admin.accounts.list"), { code: "BUSY" });
  resolve({ accounts: [] }); await request;
  f.advance(46 * 60000);
  const before = f.requests.length;
  await assert.rejects(f.session.call("admin.accounts.list"), { code: "SESSION_EXPIRED" });
  assert.equal(f.requests.length, before);
});

test("account filters combine, sort numbers correctly and retain both concurrency versions", () => {
  const accounts = [{ gameId: "league-002", status: "active", sport: "soccer", teamName: "River Foxes", batchId: "spring", loginCount: 10, accountVersion: 4, recordVersion: 8 }, { gameId: "league-001", status: "active", sport: "soccer", teamName: "Cedar Foxes", batchId: "spring", loginCount: 2, accountVersion: 7, recordVersion: 6 }, { gameId: "league-003", status: "archived", sport: "basketball", teamName: "Mustangs", batchId: "fall", loginCount: 30 }];
  const before = structuredClone(accounts);
  assert.deepEqual(filteredAccounts(accounts, { search: "FOXES", status: "active", sport: "soccer", batchId: "spring", sortKey: "loginCount", direction: "asc" }).map(account => account.gameId), ["league-001", "league-002"]);
  assert.deepEqual(filteredAccounts(accounts, { sortKey: "loginCount", direction: "desc" }).map(account => account.loginCount), [30, 10, 2]);
  assert.deepEqual(accountTargets(accounts.slice(0, 2)), [{ gameId: "league-002", expectedVersion: 4, expectedRecordVersion: 8 }, { gameId: "league-001", expectedVersion: 7, expectedRecordVersion: 6 }]);
  assert.deepEqual(accounts, before);
});

test("activity dates use complete Indianapolis days including daylight-saving transitions", () => {
  assert.deepEqual(activityRequest({ gameId: "", eventType: "", from: "", to: "", sport: "soccer" }), { sport: "soccer" });
  assert.deepEqual(activityRequest({ from: "2027-03-14", to: "2027-03-14" }), { from: "2027-03-14T05:00:00.000Z", to: "2027-03-15T03:59:59.999Z" });
  assert.deepEqual(activityRequest({ from: "2027-11-07", to: "2027-11-07" }), { from: "2027-11-07T04:00:00.000Z", to: "2027-11-08T04:59:59.999Z" });
  assert.equal(localDate(null), "Not recorded");
  assert.match(localDate("2027-01-01T12:00:00.000Z"), /7:00 AM/);
});

test("CSV quotes account data, escapes formulas and contains only supplied issuance fields", () => {
  const csv = csvDocument(["gameId", "accessCode"], [["league-001", "A".repeat(43)], ["league-002", '=HYPERLINK("example")']]);
  assert.match(csv, /^\uFEFF"gameId","accessCode"/);
  assert.match(csv, /"'\=HYPERLINK\(""example""\)"/);
  assert.equal(csv.includes("codeHash"), false);
  assert.match(csvDocument(["Team"], [["Foxes, \"North\"\nClub"]]), /"Foxes, ""North""\nClub"/);
  for (const text of ["-formula", "\n=1+1", "  @sum", "+cmd"]) assert.ok(csvDocument(["fixture"], [[text]]).includes('"\'' + text + '"'));
});

function storageFixture() { const data = new Map(); return { data, setItem: (key, value) => data.set(key, value), getItem: key => data.get(key) || null, removeItem: key => data.delete(key) }; }
test("Google redirect stores only transient verifier/state, checks state and strips callback values before exchange", async () => {
  const storage = storageFixture(), calls = [];
  const session = { googleStart: async fields => { calls.push(fields); return { challengeId: "C".repeat(43), authorizationUrl: "https://accounts.google.com/o/oauth2/v2/auth?state=" + fields.state }; }, googleFinish: async fields => calls.push(fields) };
  const url = await beginGoogleSignIn(session, { cryptoApi: webcrypto, storage });
  assert.match(url, /^https:\/\/accounts.google.com\//);
  assert.match(calls[0].state, /^[A-Za-z0-9_-]{43}$/);
  assert.match(calls[0].verifierHash, /^[0-9a-f]{64}$/);
  const saved = JSON.parse([...storage.data.values()][0]);
  assert.deepEqual(Object.keys(saved).sort(), ["challengeId", "createdAt", "silent", "state", "verifier"]);
  assert.equal(saved.silent, false);
  let cleared = false;
  session.googleFinish = async fields => { assert.equal(cleared, true); assert.equal(storage.data.size, 0); calls.push(fields); };
  assert.equal(await finishGoogleSignIn(session, ADMIN_URL + "?code=fixture-code&state=" + saved.state, { storage, clearUrl: () => { cleared = true; } }), true);
  assert.equal(calls.at(-1).verifier, saved.verifier);
  assert.equal(calls.at(-1).code, "fixture-code");
});
test("silent Google errors fall back once only after browser state and challenge expiration checks", async () => {
  const storage = storageFixture(), calls = [], now = () => 1800000000000;
  const session = { googleStart: async fields => { calls.push(fields); return { challengeId: "C".repeat(43), authorizationUrl: "https://accounts.google.com/o/oauth2/v2/auth?prompt=none&state=" + fields.state }; }, googleFinish: async () => { throw Error("No code should be exchanged for an interaction-required callback."); } };
  await beginGoogleSignIn(session, { silent: true, cryptoApi: webcrypto, storage, now });
  assert.equal(calls[0].silent, true);
  let saved = JSON.parse([...storage.data.values()][0]);
  assert.equal(saved.silent, true);
  const callback = ADMIN_URL + "?error=login_required&state=" + saved.state;
  assert.equal(await finishGoogleSignIn(session, callback, { storage, now }), false);
  assert.equal(storage.data.size, 0);
  await assert.rejects(finishGoogleSignIn(session, callback, { storage, now }), { code: "AUTH" });
  await beginGoogleSignIn(session, { silent: true, cryptoApi: webcrypto, storage, now });
  saved = JSON.parse([...storage.data.values()][0]);
  await assert.rejects(finishGoogleSignIn(session, ADMIN_URL + "?error=login_required&state=another-browser", { storage, now }), { code: "AUTH" });
  await beginGoogleSignIn(session, { silent: true, cryptoApi: webcrypto, storage, now });
  saved = JSON.parse([...storage.data.values()][0]);
  await assert.rejects(finishGoogleSignIn(session, ADMIN_URL + "?error=login_required&state=" + saved.state, { storage, now: () => now() + 5 * 60000 }), { code: "AUTH" });
  assert.equal(storage.data.size, 0);
  await beginGoogleSignIn(session, { silent: true, cryptoApi: webcrypto, storage, now });
  assert.equal(await finishGoogleSignIn(session, ADMIN_URL, { storage, now }), false);
  assert.equal(storage.data.size, 0, "returning without a code removes the abandoned redirect verifier");
});
test("explicit account switching asks Google to choose an account without changing normal sign-in", async () => {
  const storage = storageFixture(); let request;
  const session = { googleStart: async fields => { request = fields; return { challengeId: "C".repeat(43), authorizationUrl: "https://accounts.google.com/o/oauth2/v2/auth?prompt=select_account&state=" + fields.state }; } };
  const url = await beginGoogleSignIn(session, { switchAccount: true, cryptoApi: webcrypto, storage });
  assert.equal(request.switchAccount, true);
  assert.equal(Object.hasOwn(request, "silent"), false);
  assert.equal(new URL(url).searchParams.get("prompt"), "select_account");
  await assert.rejects(beginGoogleSignIn(session, { switchAccount: true, silent: true, cryptoApi: webcrypto, storage }), { code: "VALIDATION" });
});
test("Google state mismatch, rejected redirects and canceled login never produce an instructor session", async () => {
  const storage = storageFixture(); let finished = 0;
  const session = { googleStart: async () => ({ challengeId: "C".repeat(43), authorizationUrl: "https://example.test/steal" }), googleFinish: async () => { finished++; } };
  await assert.rejects(beginGoogleSignIn(session, { cryptoApi: webcrypto, storage }), { code: "TRANSPORT" });
  assert.equal(storage.data.size, 0);
  storage.setItem("sm400-instructor-google-flow", JSON.stringify({ state: "expected", verifier: "fixture", challengeId: "fixture" }));
  await assert.rejects(finishGoogleSignIn(session, ADMIN_URL + "?code=fixture&state=other", { storage }), { code: "AUTH" });
  assert.equal(storage.data.size, 0);
  assert.equal(finished, 0);
  let stripped = false;
  await assert.rejects(finishGoogleSignIn(session, ADMIN_URL + "?code=fixture&state=other", { storage: { getItem() { throw Error("Storage blocked"); } }, clearUrl: () => { stripped = true; } }));
  assert.equal(stripped, true, "callback credentials leave the address bar even when browser storage is blocked");
});

test("student preview honors stage and locks, excludes instructor metadata and never mutates the actual league", async () => {
  const leagueContext = vm.createContext({ featuresForProgress,});
  vm.runInContext(await readFile(new URL("../backend/apps_script/League.gs", import.meta.url), "utf8"), leagueContext);
  const org = { sport: "basketball", homeCity: "Fixture City", nickname: "Foxes", primaryColor: "#183D82", secondaryColor: "#78C5FC", logoId: "foxes" };
  const state = leagueContext.LeagueCore.create({ sport: "basketball", organization: org, seed: "isolated-readonly-fixture", leagueId: "isolated-readonly-league" });
  const record = { stage: "team-home", sport: "basketball", organization: org, league: structuredClone(leagueContext.LeagueCore.project(state, org)), features: { recruiting: true, teamStats: false, advancedAnalytics: false, gameLog: false } };
  const before = structuredClone(record);
  const account = { gameId: "league-001", teamName: "Fixture City Foxes", sport: "basketball", status: "PRIVATE-STATUS-FIXTURE", stage: "team-home", loginCount: 3, firstLoginAt: "2027-01-01T12:00:00Z", lastLoginAt: "2027-01-02T12:00:00Z", createdAt: "2026-12-01T12:00:00Z" };
  const calls = [], root = { innerHTML: "", contains: () => false, querySelector: () => null, querySelectorAll: () => [] };
  const source = (await readFile(new URL("../site/assets/admin.js", import.meta.url), "utf8")).replace(/^import .+;\n/gm, "");
  const bootstrap = source.lastIndexOf("\nif (!isAdminLocation(location.href))");
  assert.ok(bootstrap > 0);
  const context = vm.createContext({ featuresForProgress, SPORT_IDS, sportLabel, document: { getElementById: () => root, activeElement: null, querySelectorAll: () => [] }, esc: escapeText, statValue, money, heightLabel, filterAndSortPlayers, localDate, accountTargets, filteredAccounts, ADMIN_URL, ADMIN_TIME_ZONE: "America/Indiana/Indianapolis", Date, Intl, URL, setTimeout: () => 1, clearTimeout() {}, createPortraitObserver: () => () => {}, createAssetLoader, renderLogo: async () => "", fixtureRecord: record, fixtureAccount: account, calls });
  vm.runInContext(source.slice(0, bootstrap) + '\nsession={authenticated:true,expiresAt:Date.now()+45000,hasPending:false,call:(...args)=>calls.push(args)};detail={account:fixtureAccount,record:fixtureRecord,activity:[{message:"PRIVATE-AUDIT-FIXTURE"}],decisionHistory:{signedPlayerIds:[],shortlistedPlayerIds:[]},instructorOnly:{available:false,note:"PRIVATE-TEACHING-FIXTURE"}};accounts=[fixtureAccount];section="account";preview=true;globalThis.showFixture=(tab,id=null,playerTab="overview")=>{detailTab=tab;playerId=id;previewPlayerTab=playerTab;render();};globalThis.replaceFixtureRecord=next=>{detail.record=next;};globalThis.inspectFixture=tab=>{preview=false;detailTab=tab;playerId=null;render();};', context);
  for (const tab of ["overview", "roster", "recruiting", "decisions", "instructor"]) {
    context.showFixture(tab);
    assert.match(root.innerHTML, /Instructor preview · Read only/);
    if (tab === "overview" || tab === "recruiting") assert.match(root.innerHTML, /Any position × 1/);
    assert.equal(/data-account-operation|data-confirm-sign|data-sign=|data-create-team|data-create-accounts|data-override/.test(root.innerHTML), false);
    assert.equal(/First login|Latest login|Recorded logins|Account activity|Recorded decisions|Decisions &amp; activity|Instructor-only information/.test(root.innerHTML), false);
    for (const privateValue of ["PRIVATE-STATUS-FIXTURE", "PRIVATE-AUDIT-FIXTURE", "PRIVATE-TEACHING-FIXTURE", "league-001", "isolated-readonly-league"]) assert.equal(root.innerHTML.includes(privateValue), false, privateValue + " stays outside student preview");
  }
  const extra = record.league.candidates.find(player => player.signingPreview?.usesDiscretionary);
  context.showFixture("recruiting", extra.id, "scouting");
  assert.match(root.innerHTML, /Uses the additional spot/);
  assert.doesNotMatch(root.innerHTML, /data-confirm-sign|data-sign=|data-shortlist=/);
  context.showFixture("roster", record.league.roster[0].id, "scouting");
  assert.ok(root.innerHTML.includes(record.league.roster[0].name));
  assert.match(root.innerHTML, /Strengths/);
  for (const [tab, profile] of [["team-stats", "overview"], ["roster", "advanced"], ["roster", "game-log"]]) {
    context.showFixture(tab, tab === "roster" ? record.league.roster[0].id : null, profile);
    assert.match(root.innerHTML, /This section is currently locked/);
    assert.equal(root.innerHTML.includes("data-account-operation"), false);
  }
  const locked = structuredClone(record); locked.features.recruiting = false;
  context.replaceFixtureRecord(locked); context.showFixture("recruiting", record.league.candidates[0].id);
  assert.match(root.innerHTML, /This section is currently locked/);
  assert.equal(root.innerHTML.includes(record.league.candidates[0].name), false, "locked recruiting cannot leak a recruit profile through a stale selection");
  context.replaceFixtureRecord({ stage: "sport-selection", sport: null, organization: null, league: null }); context.showFixture("overview");
  assert.match(root.innerHTML, /Choose your sport/);
  assert.doesNotMatch(root.innerHTML, /data-player=|data-account-operation|Recorded decisions/);
  context.replaceFixtureRecord({ stage: "team-creation", sport: "soccer", teamDraft: { homeCity: "Saved Draft City", nickname: "Draft Club" }, organization: null, league: null }); context.showFixture("overview");
  assert.match(root.innerHTML, /Create your team/); assert.match(root.innerHTML, /Saved Draft City/);
  assert.doesNotMatch(root.innerHTML, /data-create-team|data-account-operation/);
  assert.deepEqual(calls, []);
  assert.deepEqual(record, before);
  context.replaceFixtureRecord(record); context.inspectFixture("overview");
  assert.match(root.innerHTML, /First login/); assert.match(root.innerHTML, /PRIVATE-STATUS-FIXTURE/);
  context.inspectFixture("decisions"); assert.match(root.innerHTML, /PRIVATE-AUDIT-FIXTURE/);
  context.inspectFixture("instructor"); assert.match(root.innerHTML, /PRIVATE-TEACHING-FIXTURE/);
});

test("dashboard distinguishes unknown legacy login history and account table renders approved recolored logos from the game asset base", async () => {
  const source = (await readFile(new URL("../site/assets/admin.js", import.meta.url), "utf8")).replace(/^import .+;\n/gm, "");
  const bootstrap = source.lastIndexOf("\nif (!isAdminLocation(location.href))");
  const approvedLogo = await readFile(new URL("../site/assets/logos/svg/mustangs.svg", import.meta.url), "utf8");
  const requests = [];
  let markup = "", slots = [];
  const root = {
    get innerHTML() { return markup; },
    set innerHTML(value) { markup = value; slots = [...value.matchAll(/class="account-avatar" data-logo="([^"]+)"/g)].map(([, gameId]) => ({ dataset: { logo: gameId }, innerHTML: "" })); },
    contains: element => slots.includes(element), querySelector: () => null,
    querySelectorAll: selector => selector === "[data-logo], [data-preview-logo]" ? slots : [],
  };
  const trackedSince = "2027-01-02T15:00:00.000Z";
  const account = { gameId: "league-001", accountVersion: 0, recordVersion: 2, teamName: "Fixture City Mustangs", sport: "basketball", status: "active", stage: "team-home", createdAt: null, firstLoginAt: null, lastLoginAt: null, loginCount: 0, organization: { homeCity: "Fixture City", nickname: "Mustangs", logoId: "mustangs", primaryColor: "#123456", secondaryColor: "#ABCDEF" } };
  const context = vm.createContext({ featuresForProgress, SPORT_IDS, sportLabel, document: { getElementById: () => root, activeElement: null, querySelectorAll: () => [] }, esc: escapeText, localDate, filteredAccounts, accountTargets, statValue, money, heightLabel, filterAndSortPlayers, ADMIN_URL, ADMIN_TIME_ZONE: "America/Indiana/Indianapolis", URL, Intl, Date, createAssetLoader, renderLogo, setTimeout: () => 1, clearTimeout() {}, createPortraitObserver: () => () => {},
    fetch: async (url, options) => { requests.push({ url: String(url), options }); return { ok: true, text: async () => approvedLogo }; }, fixtureAccount: account, trackedSince });
  vm.runInContext(source.slice(0, bootstrap) + '\nsession={authenticated:true,expiresAt:Date.now()+45000,hasPending:false};accounts=[fixtureAccount];overview={summary:{total:3,active:3,disabled:0,neverLoggedIn:0,unknownLoginHistory:3,teamsCreated:1,recruitingComplete:0},historyAvailableFrom:trackedSince};section="dashboard";render();globalThis.showAccountsFixture=()=>{section="accounts";render();};globalThis.showAccountFixture=()=>{section="account";detail={account:fixtureAccount,record:{organization:fixtureAccount.organization},activity:[]};detailTab="overview";render();};', context);
  assert.match(markup, /<dt>Never logged in<\/dt><dd>0<\/dd>/);
  assert.match(markup, /excludes 3 existing accounts with unknown earlier login history/);
  assert.ok(markup.includes(localDate(trackedSince)), "recording start appears in the dashboard caption");
  assert.match(markup, /their earlier use cannot be determined/);
  context.showAccountsFixture();
  await new Promise(resolve => setImmediate(resolve));
  assert.match(markup, /Recorded logins/);
  assert.match(markup, /Not recorded/);
  assert.ok(markup.includes("Fixture City Mustangs"));
  assert.equal(slots.length, 1);
  assert.match(slots[0].innerHTML, /<svg/);
  assert.match(slots[0].innerHTML, /Mustangs team logo/);
  assert.ok(slots[0].innerHTML.includes("#123456"));
  assert.ok(slots[0].innerHTML.includes("#ABCDEF"));
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, "https://robertvandermolen.github.io/game/assets/logos/svg/mustangs.svg");
  assert.equal(requests[0].options.credentials, "same-origin");
  context.showAccountFixture();
  assert.match(markup, /<dt>Recorded logins<\/dt><dd>0<\/dd>/);
  assert.doesNotMatch(markup, /Successful logins/);
});

async function cachedDashboardFixture() {
  const source = (await readFile(new URL("../site/assets/admin.js", import.meta.url), "utf8")).replace(/^import .+;\n/gm, "");
  const bootstrap = source.lastIndexOf("\nif (!isAdminLocation(location.href))");
  let clock = Date.parse("2027-01-01T12:00:00Z"), handler = async () => ({ accounts: [{ gameId: "league-001", accountVersion: 2, recordVersion: 3 }], adminVersion: 1 });
  class FixtureDate extends Date { static now() { return clock; } }
  const calls = [], renders = [];
  const context = vm.createContext({ featuresForProgress, SPORT_IDS, sportLabel, document: { getElementById: () => ({}) }, createAssetLoader: () => () => {}, esc: escapeText, ADMIN_URL, accountTargets, Date: FixtureDate, calls, renders, workingNotice, localDate,
    respond: async (action, fields) => { calls.push({ action, fields }); return handler(action, fields); } });
  vm.runInContext(source.slice(0, bootstrap) + '\nsession={authenticated:true,hasPending:false,call:respond};render=()=>renders.push({section,busy,ids:accounts.map(account=>account.gameId),loading:pendingReads.has(readKey())});globalThis.loadFixture=(next,force=false)=>loadSection(next,{force});globalThis.writeFixture=()=>adminCall("admin.accounts.rename",{target:{gameId:"league-001",expectedVersion:2,expectedRecordVersion:3},homeCity:"Fixture City",nickname:"Foxes"});globalThis.cacheSize=()=>readCache.size;', context);
  return { context, calls, renders, advance(ms) { clock += ms; }, respondWith(fn) { handler = fn; } };
}

test("dashboard clears pending status on navigation, completed saves and failed requests", async () => {
  const f = await cachedDashboardFixture();
  const status = () => vm.runInContext("feedback() + readStatus()", f.context);
  let finish;
  f.respondWith(() => new Promise(resolve => { finish = resolve; }));
  const reading = f.context.loadFixture("accounts");
  assert.match(status(), /role="status".*work-spinner.*Loading accounts/);
  await f.context.loadFixture("settings");
  assert.doesNotMatch(status(), /work-spinner/);
  await new Promise(resolve => setImmediate(resolve));
  finish({ accounts: [] });
  await reading;
  const saving = f.context.perform(() => f.context.loadFixture("accounts", true), "Saved.", "Saving team name…");
  assert.match(status(), /Saving team name/);
  assert.equal(status().match(/work-spinner/g).length, 1, "the follow-up read shares the save notification");
  let duplicate = false;
  await f.context.perform(() => { duplicate = true; });
  assert.equal(duplicate, false);
  await new Promise(resolve => setImmediate(resolve));
  finish({ accounts: [] });
  await saving;
  assert.match(status(), /Saved\./);
  assert.doesNotMatch(status(), /work-spinner/);
  await f.context.perform(async () => { throw failure("TRANSPORT"); });
  assert.match(status(), /TRANSPORT/);
  assert.doesNotMatch(status(), /work-spinner/);
});

test("dashboard tabs reuse fresh reads, show stale content immediately, and force Refresh through the server", async () => {
  const f = await cachedDashboardFixture();
  await f.context.loadFixture("accounts");
  assert.equal(f.calls.length, 1);
  await f.context.loadFixture("settings");
  const cachedNavigation = f.context.loadFixture("accounts");
  assert.equal(f.renders.at(-1).section, "accounts");
  assert.deepEqual(Array.from(f.renders.at(-1).ids), ["league-001"]);
  await cachedNavigation;
  assert.equal(f.calls.length, 1, "fresh cached tabs do not make another backend request");
  await f.context.loadFixture("accounts", true);
  assert.equal(f.calls.length, 2, "Refresh bypasses the 60-second cache");
  f.advance(60001);
  let resolveRead;
  f.respondWith(() => new Promise(resolve => { resolveRead = resolve; }));
  const updating = f.context.loadFixture("accounts");
  assert.equal(f.renders.at(-1).loading, true);
  assert.equal(f.renders.at(-1).busy, false, "a pending read keeps navigation available");
  assert.deepEqual(Array.from(f.renders.at(-1).ids), ["league-001"], "previously fetched records render before the server answers");
  await new Promise(resolve => setImmediate(resolve));
  await f.context.loadFixture("settings");
  resolveRead({ accounts: [{ gameId: "league-002" }], adminVersion: 2 });
  await updating;
  assert.equal(f.renders.at(-1).section, "settings", "an old response cannot navigate away from the current tab");
  await f.context.loadFixture("accounts");
  assert.deepEqual(Array.from(f.renders.at(-1).ids), ["league-002"]);
  assert.equal(f.calls.length, 3);
});

test("dashboard writes invalidate section reads, including uncertain outcomes and reads already in flight", async () => {
  const f = await cachedDashboardFixture();
  await f.context.loadFixture("accounts");
  assert.equal(f.context.cacheSize(), 1);
  f.respondWith(async action => { if (action === "admin.accounts.rename") throw failure("TRANSPORT"); return { accounts: [], adminVersion: 2 }; });
  await assert.rejects(f.context.writeFixture(), { code: "TRANSPORT" });
  assert.equal(f.context.cacheSize(), 0, "an unconfirmed write cannot leave stale data marked fresh");
  let resolveRead;
  f.respondWith(action => action === "admin.accounts.list" ? new Promise(resolve => { resolveRead = resolve; }) : { accounts: [] });
  const reading = f.context.loadFixture("accounts");
  await new Promise(resolve => setImmediate(resolve));
  const writing = f.context.writeFixture();
  resolveRead({ accounts: [{ gameId: "stale-before-write" }], adminVersion: 2 });
  await Promise.all([reading, writing]);
  assert.equal(f.context.cacheSize(), 0, "a read started before a mutation cannot repopulate the cache");
});

test("complete dashboard account projections seed the first Accounts visit without another read", async () => {
  const f = await cachedDashboardFixture();
  f.respondWith(async () => ({ accounts: [{ gameId: "league-001" }], summary: { total: 1 }, adminVersion: 2 }));
  await f.context.loadFixture("dashboard");
  await f.context.loadFixture("accounts");
  assert.equal(f.calls.length, 1);
  assert.deepEqual(Array.from(f.renders.at(-1).ids), ["league-001"]);
  const incomplete = await cachedDashboardFixture();
  incomplete.respondWith(async () => ({ accounts: [{ gameId: "league-001" }], summary: { total: 51 }, adminVersion: 2 }));
  await incomplete.context.loadFixture("dashboard");
  await incomplete.context.loadFixture("accounts");
  assert.equal(incomplete.calls.length, 2, "a partial overview never passes for the full account list");
});

test("team-name dialog sends both revisions and never offers renaming before team creation", async () => {
  const source = (await readFile(new URL("../site/assets/admin.js", import.meta.url), "utf8")).replace(/^import .+;\n/gm, "");
  const bootstrap = source.lastIndexOf("\nif (!isAdminLocation(location.href))");
  const dialogs = [], calls = [], fixtureAccount = { gameId: "league-001", accountVersion: 8, recordVersion: 42, organization: { homeCity: "Fixture City", nickname: "Foxes" } };
  const context = vm.createContext({ featuresForProgress, SPORT_IDS, sportLabel, document: { getElementById: () => ({}) }, createAssetLoader: () => () => {}, esc: escapeText, accountTargets, ADMIN_URL, calls, dialogs, fixtureAccount });
  vm.runInContext(source.slice(0, bootstrap) + '\nsession={hasPending:false,call:async(action,fields)=>{calls.push({action,fields});return {};}};accounts=[fixtureAccount];section="accounts";dialogForm=(...args)=>dialogs.push(args);loadSection=async()=>{};globalThis.renameFixture=()=>editTeamName("league-001");globalThis.uncreatedFixture=()=>{accounts=[{gameId:"league-001"}];editTeamName("league-001");};', context);
  context.renameFixture();
  assert.equal(dialogs.length, 1); assert.match(dialogs[0][1], /Home city/); assert.match(dialogs[0][1], /Team nickname/);
  const form = new Map([["homeCity", " New City "], ["nickname", " New Foxes "]]);
  dialogs[0][4].validate(form); await dialogs[0][3](form);
  assert.deepEqual(JSON.parse(JSON.stringify(calls[0])), { action: "admin.accounts.rename", fields: { target: { gameId: "league-001", expectedVersion: 8, expectedRecordVersion: 42 }, homeCity: "New City", nickname: "New Foxes" } });
  context.uncreatedFixture(); assert.equal(dialogs.length, 1);
});

test("weekly controls show independent class defaults, descriptions and preserved league overrides", async () => {
  const source = (await readFile(new URL("../site/assets/admin.js", import.meta.url), "utf8")).replace(/^import .+;\n/gm, "");
  const bootstrap = source.lastIndexOf("\nif (!isAdminLocation(location.href))");
  const context = vm.createContext({ featuresForProgress, SPORT_IDS, document: { getElementById: () => ({}) }, createAssetLoader: () => () => {}, esc: escapeText });
  vm.runInContext(source.slice(0, bootstrap) + '\nsession={hasPending:false};controls={weeks:{week1:false,week2:true}};accounts=[{gameId:"league-001",effectiveWeeks:{week1:true,week2:false},weekOverrides:{week1:true}}];globalThis.controlsFixture=()=>controlsPage();', context);
  const markup = context.controlsFixture();
  assert.match(markup, /Weekly progression/);
  assert.match(markup, /Week 1 · Recruiting/); assert.match(markup, /Week 2 · Overrated/);
  assert.match(markup, /recruiting history/); assert.match(markup, /three starting lineup decisions/);
  assert.match(markup, /Always available:.*team creation/);
  assert.match(markup, /data-global-week="week1"/); assert.match(markup, /data-global-week="week2"/);
  assert.match(markup, /Individual override/); assert.match(markup, /Week 16 remains locked/);
  assert.match(markup, /data-global-week="week14" data-enabled="true"/);
  assert.match(markup, /data-global-week="week14" data-enabled="false"/);
  assert.match(markup, /<option value="week14">Week 14 · Can We Make the Playoffs/);
  assert.match(markup, /data-global-week="week15" data-enabled="true"/);
  assert.match(markup, /data-global-week="week15" data-enabled="false"/);
  assert.doesNotMatch(markup, /data-global-week="week16"/);
  assert.doesNotMatch(markup, /data-global-feature/);
});

test("instructor lineup progress shows both decision snapshots and automatic assignments without writes", async () => {
  const source = (await readFile(new URL("../site/assets/admin.js", import.meta.url), "utf8")).replace(/^import .+;\n/gm, "");
  const bootstrap = source.lastIndexOf("\nif (!isAdminLocation(location.href))");
  const context = vm.createContext({ featuresForProgress, SPORT_IDS, document: { getElementById: () => ({}) }, createAssetLoader: () => () => {}, esc: escapeText, localDate, Date, Intl });
  vm.runInContext(source.slice(0, bootstrap) + '\nglobalThis.lineupFixture=()=>lineupProgress({roster:[{id:"a",name:"Starter Alpha"},{id:"b",name:"Automatic Beta"}],lineupConfig:{slots:[{id:"PG",label:"Point guard"}]}},{confirmed:true,updatedAt:"2027-01-01T15:00:00Z",decisions:[{slotId:"PG",rateLabel:"Points / game",starter:{name:"Starter Alpha",formula:"60 / 10 = 6",statistics:{points:60,gp:10}},alternative:{name:"Alternative Gamma",formula:"50 / 5 = 10",statistics:{points:50,gp:5}},recordedAt:"2027-01-01T15:00:00Z"}],assignments:[{slotId:"PG",playerId:"a",source:"student"},{slotId:"SG",playerId:"b",source:"automatic"}]});', context);
  const markup = context.lineupFixture();
  for (const expected of ['Starter Alpha', 'Alternative Gamma', 'Points / game', '60 / 10 = 6', '50 / 5 = 10', 'Automatic Beta', 'Automatically assigned', 'Lineup confirmed']) assert.ok(markup.includes(expected), expected);
  assert.doesNotMatch(markup, /data-sign|data-lineup-save|data-create-team|data-shortlist/);
});

test("team home preview shows only the unfinished weekly assignment and preserves read-only progress", async () => {
  const source = (await readFile(new URL("../site/assets/admin.js", import.meta.url), "utf8")).replace(/^import .+;\n/gm, "");
  const bootstrap = source.lastIndexOf("\nif (!isAdminLocation(location.href))");
  const context = vm.createContext({ featuresForProgress, SPORT_IDS, document: { getElementById: () => ({}) }, createAssetLoader: () => () => {}, esc: escapeText, money });
  vm.runInContext(source.slice(0, bootstrap) + '\nsession={hasPending:false};detailTab="overview";globalThis.previewHomeFixture=record=>studentPreview(record);', context);
  const base = { gameId: "PRIVATE-LEAGUE-FIXTURE", stage: "team-home", sport: "basketball", organization: { homeCity: "Fixture City", nickname: "Foxes" },
    league: { sportLabel: "Basketball", complete: false, roster: [{ id: "a" }, { id: "b" }], totalSpots: 3, budget: 100000, payroll: 200000, config: { currency: "USD" }, lastSeasonRecord: { wins: 12, losses: 18 }, openings: [{ label: "Center", count: 1 }] },
    features: { recruiting: true, startingLineup: false }, instructorOnly: "PRIVATE-TEACHING-FIXTURE" };
  const cases = [
    { recruiting: true, lineupOpen: false, complete: false, confirmed: false, card: "week1", behind: false },
    { recruiting: true, lineupOpen: true, complete: false, confirmed: false, card: "week1", behind: true },
    { recruiting: true, lineupOpen: true, complete: true, confirmed: false, card: "week2", behind: false },
    { recruiting: true, lineupOpen: true, complete: true, confirmed: true, card: null, behind: false },
    { recruiting: false, lineupOpen: true, complete: false, confirmed: false, card: null, behind: true, reopen: true },
    { recruiting: true, lineupOpen: false, complete: true, confirmed: null, card: null, behind: false },
    { recruiting: true, lineupOpen: true, complete: false, confirmed: true, card: "week1", behind: true },
    { recruiting: false, lineupOpen: false, complete: false, confirmed: null, card: null, behind: false },
    { recruiting: false, lineupOpen: true, complete: true, confirmed: false, card: "week2", behind: false },
  ];
  for (const scenario of cases) {
    const record = structuredClone(base);
    record.features.recruiting = scenario.recruiting; record.features.startingLineup = scenario.lineupOpen;
    record.league.complete = scenario.complete;
    record.league.lineup = scenario.confirmed == null ? null : { confirmed: scenario.confirmed, decisions: [{}, {}, {}] };
    const before = structuredClone(record), markup = context.previewHomeFixture(record);
    const weeklyCards = [...markup.matchAll(/data-week-assignment="([^"]+)"/g)].map(match => match[1]);
    assert.deepEqual(weeklyCards, scenario.card ? [scenario.card] : [], JSON.stringify(scenario));
    assert.equal(markup.includes("YOU’RE BEHIND ON ASSIGNMENTS"), scenario.behind, JSON.stringify(scenario));
    assert.match(markup, /Instructor preview · Read only/);
    assert.doesNotMatch(markup, /data-account-operation|data-confirm-sign|data-save-lineup|data-sign=|data-shortlist=|PRIVATE-LEAGUE-FIXTURE|PRIVATE-TEACHING-FIXTURE/);
    if (scenario.reopen) assert.match(markup, /Ask your instructor to reopen Week 1/);
    if (scenario.card === 'week2') assert.match(markup, /3 of 3 starting decisions completed.*Confirm and save/);
    if (scenario.confirmed == null) assert.doesNotMatch(markup, /unfinished/);
    assert.deepEqual(record, before, "preview rendering must never change progress");
  }
});

test('recruiting closure preview hides retired routes while instructor inspection retains the saved recruits', async () => {
  const source = (await readFile(new URL('../site/assets/admin.js', import.meta.url), 'utf8')).replace(/^import .+;\n/gm, '');
  const bootstrap = source.lastIndexOf('\nif (!isAdminLocation(location.href))');
  const root = { innerHTML: '', contains: () => false, querySelector: () => null, querySelectorAll: () => [] }, calls = [];
  const rosterPlayer = { id: 'r-1', name: 'Fixture Starter', position: 'PG', age: 22, number: '1', salary: 50000, stats: { gp: 10 } };
  const candidate = { ...rosterPlayer, id: 'c-1', name: 'RETAINED-PRIVATE-RECRUIT' };
  const record = { stage: 'team-home', sport: 'basketball', organization: { homeCity: 'Fixture City', nickname: 'Foxes' }, weeks: { week2: true },
    features: { recruiting: true, recruitingHistory: true, startingLineup: true }, league: { complete: true, roster: [rosterPlayer], candidates: [], shortlistIds: [], totalSpots: 1, startingBudget: 420000, budget: 100000, payroll: 50000, openings: [], config: { currency: 'USD', rosterColumns: [], statColumns: [] }, lastSeasonRecord: { wins: 10, losses: 20 } } };
  const before = structuredClone(record);
  const context = vm.createContext({ featuresForProgress, SPORT_IDS, document: { getElementById: () => root, activeElement: null }, createAssetLoader: () => () => {}, createPortraitObserver: () => () => {}, esc: escapeText, statValue, money, heightLabel, filterAndSortPlayers, localDate, ADMIN_URL, ADMIN_TIME_ZONE: 'America/Indiana/Indianapolis', Date, Intl, URL, setTimeout: () => 1, clearTimeout() {}, record, candidate, calls });
  vm.runInContext(source.slice(0, bootstrap) + '\nsession={authenticated:true,expiresAt:Date.now()+45000,hasPending:false,call:(...args)=>calls.push(args)};detail={account:{gameId:"league-001",teamName:"Fixture City Foxes"},record,progress:{recruitingHistory:[{status:"available",player:candidate}]}};section="account";globalThis.previewFixture=tab=>{preview=true;detailTab=tab;playerId="c-1";render();};globalThis.inspectFixture=()=>{preview=false;detailTab="recruiting";playerId=null;render();};', context);
  for (const tab of ['overview', 'roster', 'recruiting', 'recruiting-history']) {
    context.previewFixture(tab);
    assert.doesNotMatch(root.innerHTML, /Recruiting funds|Unspent recruiting funds/);
    assert.doesNotMatch(root.innerHTML, /data-detail-tab="recruiting"|data-detail-tab="recruiting-history"|RETAINED-PRIVATE-RECRUIT/);
    assert.match(root.innerHTML, /Instructor preview · Read only/);
  }
  context.inspectFixture();
  assert.match(root.innerHTML, /Original recruiting budget<\/dt><dd>\$420,000/);
  assert.match(root.innerHTML, /Total recruiting expenditures<\/dt><dd>\$320,000/);
  assert.match(root.innerHTML, /Unspent recruiting funds<\/dt><dd>\$100,000/);
  assert.match(root.innerHTML, /RETAINED-PRIVATE-RECRUIT/);
  assert.deepEqual(record, before);
  assert.deepEqual(calls, []);
});


test('sequential work preview respects student readiness while retaining class catch-up information', async () => {
  const source = (await readFile(new URL('../site/assets/admin.js', import.meta.url), 'utf8')).replace(/^import .+;\n/gm, '');
  const bootstrap = source.lastIndexOf('\nif (!isAdminLocation(location.href))');
  const context = vm.createContext({ featuresForProgress, SPORT_IDS, document: { getElementById: () => ({}) }, createAssetLoader: () => () => {}, esc: escapeText, money });
  vm.runInContext(source.slice(0, bootstrap) + '\nsession={hasPending:false};globalThis.previewReadyFixture=(record,tab)=>{detailTab=tab;return studentPreview(record);};', context);
  const weeks = Object.fromEntries(Array.from({ length: 16 }, (_, i) => ['week' + (i + 1), i < 2]));
  const record = { stage: 'team-home', sport: 'basketball', organization: { homeCity: 'Fixture City', nickname: 'Foxes' }, weeks,
    progression: { unlockedWeeks: weeks, availableWeeks: { ...weeks, week2: false }, completedWeeks: { ...weeks, week1: false, week2: true }, currentWeek: 'week1', behind: true },
    features: { recruiting: true, startingLineup: false, statisticalRates: false, playerComparisons: false },
    league: { complete: false, roster: [], candidates: [], shortlistIds: [], totalSpots: 3, budget: 100000, payroll: 0, config: { currency: 'USD' }, lastSeasonRecord: { wins: 10, losses: 20 }, openings: [], lineup: { confirmed: true, decisions: [{ starter: { name: 'PRIVATE-LEGACY-CHOICE' } }] } } };
  const before = structuredClone(record), home = context.previewReadyFixture(record, 'overview');
  assert.match(home, /YOU’RE BEHIND ON ASSIGNMENTS/);
  assert.match(home, /data-week-assignment="week1"/);
  assert.doesNotMatch(home, /data-detail-tab="lineup"|data-week-assignment="week2"|PRIVATE-LEGACY-CHOICE/);
  const locked = context.previewReadyFixture(record, 'lineup');
  assert.match(locked, /This section is currently locked/);
  assert.doesNotMatch(locked, /PRIVATE-LEGACY-CHOICE/);
  assert.deepEqual(record, before);
});

test("report filters retain a confirmed account while its student revises a draft", () => {
  const accounts = [
    { gameId: 'league-001', boardReportDraft: true, boardReportConfirmed: true },
    { gameId: 'league-002', boardReportDraft: true, boardReportConfirmed: false },
    { gameId: 'league-003', boardReportConfirmed: true },
    { gameId: 'league-004' }
  ];
  const matching = boardReport => filteredAccounts(accounts, { boardReport }).map(item => item.gameId);
  assert.deepEqual(matching('confirmed'), ['league-001', 'league-003']);
  assert.deepEqual(matching('pending'), ['league-002', 'league-004']);
  assert.deepEqual(matching('draft'), ['league-001', 'league-002']);
});

test('Week 4 report inspection renders both saved pages and switches between draft and frozen confirmation without student writes', async () => {
  const source = (await readFile(new URL('../site/assets/admin.js', import.meta.url), 'utf8')).replace(/^import .+;\n/gm, '');
  const bootstrap = source.lastIndexOf('\nif (!isAdminLocation(location.href))');
  const calls = [], renders = [], exports = [], pages = [];
  const control = key => ({
    dataset: { reportVersion: key }, addEventListener(name, fn) { this[name] = fn; },
    classList: { toggle(name, enabled) { this[name] = enabled; } },
    setAttribute(name, value) { this[name] = value; }
  });
  const versions = [control('confirmed'), control('draft')];
  const download = control(), print = control();
  const elements = {
    '[data-report-download]': download, '[data-report-print]': print, '[data-report-status]': {},
    '[data-report-sheets]': { replaceChildren() { pages.length = 0; }, append(page) { pages.push(page); } }
  };
  const panel = { querySelectorAll: () => versions, querySelector: key => elements[key] };
  const root = { contains: element => element === panel };
  const updatedAt = '2026-12-23T14:00:00Z';
  const meeting = { confirmed: { evidence: { team: 'Frozen' }, selection: { recruitId: 'A' }, updatedAt },
    draft: { selection: { recruitId: 'B' }, updatedAt }, evidence: { team: 'Current' } };
  const detail = { account: { gameId: 'league-001', boardReportConfirmed: true, boardReportDraft: true },
    record: { organization: {}, league: { candidates: [] } }, progress: { boardReports: { meeting1: meeting } },
    weekReset: { catalog: [{ key: 'week4', label: 'Week 4', available: true }] } };
  const before = structuredClone(detail);
  const ctx = vm.createContext({ SPORT_IDS, document: { getElementById: () => root, createElement: () => control() },
    createAssetLoader: () => () => {}, esc: escapeText, localDate, calls, fixtureDetail: detail, panel, meeting1, activeReport, workingButton,
    previewReport: async (node, report, index) => renders.push({ node, report, index }),
    printReport: async report => exports.push(report), downloadReport: async report => exports.push(report) });
  vm.runInContext(source.slice(0, bootstrap) + `
    session={authenticated:true,hasPending:false,call:(...args)=>calls.push(args)};
    detail=fixtureDetail; detailTab='board-report';
    globalThis.markup=accountDetail();
    globalThis.savedStatus=progress(detail.account);
    bindReportInspection(panel, detail.progress.boardReports.meeting1);
  `, ctx);
  assert.match(ctx.markup, /Board Meeting 1/);
  assert.match(ctx.markup, /Confirmed · Dec 23, 2026, 9:00 AM/);
  assert.match(ctx.markup, /Draft · Dec 23, 2026, 9:00 AM/);
  assert.match(ctx.markup, /Read only/);
  assert.match(ctx.savedStatus, /confirmed.*draft/);
  assert.doesNotMatch(ctx.markup, /data-reset-week|data-rename-team|data-account-operation|student\.league|data-save|data-confirm/);
  assert.equal(pages.length, 2);
  assert.deepEqual(renders.map(r => [r.index, r.report.evidence.team, r.report.selection.recruitId]), [[1, 'Frozen', 'A'], [2, 'Frozen', 'A']]);
  assert.match(pages[0].innerHTML, /work-spinner.*Preparing page 1/);
  const exporting = download.click();
  assert.equal(download.classList['is-working'], true);
  assert.equal(print.disabled, true);
  assert.match(elements['[data-report-status]'].textContent, /Preparing PDF/);
  await exporting;
  assert.equal(download.classList['is-working'], false);
  assert.equal(print.disabled, false);
  versions[1].click();
  assert.equal(versions[1]['aria-pressed'], 'true');
  assert.equal(pages.length, 2);
  assert.notEqual(pages[0], renders[0].node);
  assert.deepEqual(renders.slice(2).map(r => [r.index, r.report.evidence.team, r.report.selection.recruitId]), [[1, 'Current', 'B'], [2, 'Current', 'B']]);
  await print.click();
  assert.deepEqual(exports.map(item => item.confirmed), [true, false]);
  assert.deepEqual(calls, []);
  assert.deepEqual(before, detail);
});

test("Playing Time inspection distinguishes assignment evidence, the active plan and a newer draft", async () => {
  const source = (await readFile(new URL("../site/assets/admin.js", import.meta.url), "utf8")).replace(/^import .+;\n/gm, "");
  const bootstrap = source.lastIndexOf("\nif (!isAdminLocation(location.href))");
  const context = vm.createContext({ SPORT_IDS, document: { getElementById: () => ({}) },
    createAssetLoader: () => () => {}, esc: escapeText, localDate, renderSeasonAnalysis: () => "" });
  vm.runInContext(source.slice(0, bootstrap) + '\nglobalThis.inspect=season=>seasonInspection({},season,true);', context);
  const mock = (adjustment, confirmed = true) => ({
    starterId: "a", reserveId: "b", statisticId: "rate:avg", adjustment, confirmed, updatedAt: "2026-12-23T18:00:00Z",
    snapshot: { statistic: { label: "AVG", kind: "rate" }, comparison: { starter: { n: 5, total: 123456,
      rate: { display: ".333", formula: "6 / 18" } } } }
  });
  const season = { originalDecision: mock("more"), activeDecision: mock("less"), decision: mock("same", false) };
  const before = structuredClone(season);
  const result = context.inspect(season);
  assert.match(result, /Original confirmation.*more playing time.*Current confirmed plan.*less playing time.*Latest draft.*Maintain the current distribution/s);
  assert.match(result, /Pooled rate.*\.333.*6 \/ 18/s);
  assert.doesNotMatch(result, /123456|data-save-playing-time|data-season-start/);
  assert.deepEqual(season, before);
});

test('Week 14 inspector and student preview use only their own authorized read-only bracket', async () => {
  const source = (await readFile(new URL('../site/assets/admin.js', import.meta.url), 'utf8')).replace(/^import .+;\n/gm, '');
  const bootstrap = source.lastIndexOf('\nif (!isAdminLocation(location.href))');
  const mounted = [], disposed = [], panel = {};
  const root = { innerHTML: '', contains: () => false, querySelectorAll: () => [],
    querySelector: key => key === '[data-bracket-inspection]' && root.innerHTML.includes('data-bracket-inspection') ? panel : null };
  const props = { featuresForProgress, SPORT_IDS, document: { getElementById: () => root, activeElement: null },
    createAssetLoader, createPortraitObserver: () => () => {}, esc: escapeText, localDate, money,
    ADMIN_URL, ADMIN_TIME_ZONE: 'America/Indiana/Indianapolis', Date, Intl, URL, setTimeout: () => 1, clearTimeout() {},
    renderPlayoffs(node, record, options) {
      assert.equal(node,panel);
      assert.equal(options.readOnly,true);
      assert.equal(typeof options.loadSvg,'function');
      for (const action of ['save','simulate','finish']) assert.equal(options[action],undefined);
      mounted.push(record.league.playoffs);
      return () => disposed.push(record.league.playoffs);
    } };
  const ctx = vm.createContext(props);
  vm.runInContext(source.slice(0, bootstrap) + `
    session={authenticated:true,expiresAt:Date.now()+45000,hasPending:false};
    section='account';
    globalThis.show=(value,student,tab='playoffs')=>{detail=value;preview=student;detailTab=tab;render();return root.innerHTML;};
  `,ctx);
  const earlier = Object.fromEntries(Array.from({length:13},(_,i)=>['week'+(i+1),true]));
  const league = { complete:true, roster:[], candidates:[], totalSpots:0, config:{currency:'USD'},
    lastSeasonRecord:{wins:12,losses:14}, playoffs:{stage:1,versions:[['a']],picks:['a',null]} };
  const record = { stage:'team-home', sport:'softball', league, features:{playoffs:true},
    progression:{currentWeek:'week14',completedWeeks:earlier,unlockedWeeks:{week14:true},availableWeeks:{week14:true}} };
  const item = { record, account:{gameId:'league-001',playoffStage:1,playoffPicksRemaining:2} };
  const before = structuredClone(item);
  assert.match(ctx.show(item,true,'overview'),/data-week-assignment="week14"/);
  for (const student of [false,true]) {
    const html = ctx.show(item,student);
    assert.match(html,/data-bracket-inspection/);
    assert.doesNotMatch(html,/data-reset-week|data-account-operation|data-rename-team/);
    if (!student) assert.match(html,/League finals · 2 replacements left/);
    assert.equal(mounted.at(-1),league.playoffs);
  }
  assert.deepEqual(item,before);
  const locked = structuredClone(item);
  locked.progress={playoffs:locked.record.league.playoffs};
  delete locked.record.league.playoffs;
  locked.record.features.playoffs=false;
  locked.record.progression.availableWeeks.week14=false;
  locked.record.progression.unlockedWeeks.week14=false;
  assert.match(ctx.show(locked,false),/data-bracket-inspection/);
  assert.equal(mounted.at(-1),locked.progress.playoffs);
  const student = ctx.show(locked,true);
  assert.match(student,/currently locked/);
  assert.doesNotMatch(student,/data-bracket-inspection|data-detail-tab="playoffs"/);
  assert.equal(mounted.length,3);
  assert.deepEqual(mounted,disposed);
  item.account.playoffsComplete=true;
  record.progression.completedWeeks.week14=true;
  record.progression.currentWeek=null;
  assert.doesNotMatch(ctx.show(item,true,'overview'),/data-week-assignment/);
  assert.match(ctx.show(item,false),/Week 14 complete/);
});

test("league ID editing uses a stable target, updates listings and exports, and separates deleted accounts", async () => {
  const source = (await readFile(new URL("../site/assets/admin.js", import.meta.url), "utf8")).replace(/^import .+;\n/gm, "");
  const bootstrap = source.lastIndexOf("\nif (!isAdminLocation(location.href))");
  const dialogs = [], calls = [], files = [];
  const initial = [{ gameId: "league-002", accountVersion: 3, recordVersion: 4, status: "active" },
    { gameId: "league-001", leagueId: "west-11", status: "archived" }];
  const ctx = vm.createContext({ featuresForProgress, SPORT_IDS, sportLabel, filteredAccounts, localDate, csvDocument,
    document: { getElementById: () => ({}) }, createAssetLoader: () => () => {}, esc: escapeText,
    accountTargets, ADMIN_URL, calls, dialogs, files, initial });
  vm.runInContext(source.slice(0, bootstrap) + `
    session={hasPending:false,call:async(action,fields)=>{
      calls.push({action,fields});return {accounts:[{...accounts[0],leagueId:fields.leagueId,accountVersion:4}]};
    }};
    accounts=initial.slice(); section="accounts"; selected.add("league-002");
    issued=[{ gameId:"league-002", accessCode:"fictional" }];
    accountFilter.search="league-002"; activityFilter.gameId="league-002";
    dialogForm=(...args)=>{dialogs.push(args);return {querySelector:()=>({select(){}})}};
    loadSection=async()=>{}; download=(name,csv)=>files.push(csv);
    globalThis.ui={editLeagueId,accountPage,accountsCsv,controlsPage,activityPage,activityTable,rememberResult,
      preview:()=>{preview=true;},selected,activityFilter,issuedId:()=>issuedLeagueId(issued[0])};
  `, ctx);
  const { ui } = ctx;
  assert.match(ui.accountPage(), /data-change-league-id="league-002"/);
  ui.editLeagueId("league-002");
  const [heading, body, , save, options] = dialogs[0];
  assert.match(heading, /Edit league ID/);
  assert.match(body, /west-07/);
  assert.match(options.pending, /Saving league ID/);
  const form = value => new Map([["leagueId", value]]);
  for (const value of ["league-002", "WEST-11", "two words", ""]) assert.throws(() => options.validate(form(value)));
  const fields = form(" west-07 ");
  options.validate(fields); await save(fields);
  assert.deepEqual(structuredClone(calls[0]), { action: "admin.accounts.changeLeagueId", fields: {
    target: { gameId: "league-002", expectedVersion: 3, expectedRecordVersion: 4 }, leagueId: "west-07" } });
  const html = ui.accountPage();
  assert.match(html, /data-account="league-002">west-07</);
  assert.ok(html.indexOf('data-account="league-002"') < html.indexOf('data-account="league-001"'));
  assert.equal(ui.issuedId(), "west-07");
  const history = ui.activityTable([
    { type: "accounts.create", leagueIds: ["league-044 (deleted)", "west-07"], details: { count: 2 } },
    { type: "account-delete", leagueId: "west-07 (deleted)", details: { deletedLeagueIds: ["west-07"] } }
  ]);
  assert.match(history, /Deleted account, west-07/);
  assert.match(history, /west-07 \(deleted\)/);
  assert.doesNotMatch(history, /league-044/);
  assert.match(ui.controlsPage(), /value="league-002">west-07/);
  assert.match(ui.activityPage(), /value="league-002" selected>west-07/);
  ui.accountsCsv();
  assert.match(files[0], /"west-07"/);
  assert.doesNotMatch(files[0], /fictional|league-002/);
  ui.preview(); ui.editLeagueId("league-002"); assert.equal(dialogs.length, 1);
  ui.rememberResult({ deletedIds: ["league-002"] });
  assert.equal(ui.selected.size, 0);
  assert.equal(ui.activityFilter.gameId, "");
  assert.doesNotMatch(ui.accountPage(), /west-07|Newly issued access codes/);
});

test("an interrupted league ID save can retry only its original request", async () => {
  const f = fixture(); await f.session.googleFinish({});
  let attempts = 0;
  f.setHandler(() => { if (attempts++ === 0) throw failure("TRANSPORT"); return { replayed: true }; });
  await assert.rejects(f.session.call("admin.accounts.changeLeagueId", { target: { gameId: "league-001",
    expectedVersion: 2, expectedRecordVersion: 3 }, leagueId: "west-07" }), { code: "TRANSPORT" });
  const first = structuredClone(f.requests.at(-1));
  await assert.rejects(f.session.call("admin.accounts.change", { operation:"delete" }), { code:"PENDING" });
  assert.equal((await f.session.retry()).replayed, true);
  assert.deepEqual(f.requests.at(-1), first);
});

test("week checkboxes, select all and clear are local; class actions submit once and individual buttons stay independent", async () => {
  const f = await cachedDashboardFixture(), ctx = f.context;
  function control(dataset = {}) {
    return { dataset, checked:false, disabled:false, options:[{}], focus() {}, addEventListener(type, listener) { this[type] = listener; } };
  }
  const all = control(), clear = control(), count = control(), option = control(), group = control(), apply = control();
  const week = control(), availability = control();
  const boxes = Array.from({length:15}, (_, n) => control({checkWeek:'week' + (n + 1)}));
  const actions = [control({selectedWeeks:"true"}), control({selectedWeeks:"false"})];
  const single = control({globalWeek:'week3',enabled:'false'});
  const leagues = [control({overrideAccount:'league-001'}),control({overrideAccount:'league-002'})];
  const dom = { '[data-all-weeks]':all, '[data-clear-weeks]':clear, '[data-week-count]':count, '[data-override-weeks]':option,
    '[data-check-week]':boxes, '[data-selected-weeks]':actions, '[data-global-week]':[single], '[data-override-account]':leagues,
    '#override-target':group, '#override-week':week, '#override-value':availability, '[data-override]':apply };
  ctx.dom = dom;
  vm.runInContext(`
    root.querySelector = key => dom[key];
    root.querySelectorAll = key => dom[key] || [];
    controls = {featureVersion:7, weeks:{}};
    accounts = [{gameId:"league-001",accountVersion:1,recordVersion:3},{gameId:"league-002",accountVersion:2,recordVersion:4}];
    section="controls"; bindWeekControls();
    globalThis.readSelection=()=>checkedWeeks();
  `, ctx);
  assert.ok(actions.every(item => item.disabled));
  all.checked = true; all.change();
  assert.equal(count.textContent, '15 of 15 selected');
  assert.equal(ctx.readSelection().length, 15);
  clear.click();
  assert.ok(boxes.every(box => !box.checked));
  assert.equal(option.disabled, true);
  for (const box of [boxes[14],boxes[1]]) { box.checked = true; box.change(); }
  assert.equal(count.textContent, '2 of 15 selected');
  assert.equal(all.indeterminate, true);
  assert.ok(actions.every(item => !item.disabled));
  assert.equal(f.calls.length, 0);
  let release;
  const loaded = {featureVersion:8,weeks:{week2:true,week15:true},accounts:vm.runInContext("accounts",ctx)};
  f.respondWith((action, fields) => action === 'admin.controls.set'
    ? new Promise(resolve => {release = () => resolve({...loaded, selectedWeeks:fields.weeks});}) : loaded);
  const tick = () => new Promise(resolve => setImmediate(resolve));
  actions[0].click(); actions[1].click(); await tick();
  assert.equal(f.calls.length, 1);
  assert.deepEqual(structuredClone(f.calls[0]), {action:'admin.controls.set',fields:{weeks:['week2','week15'],enabled:true,expectedFeatureVersion:7}});
  assert.match(vm.runInContext('feedback()',ctx),/Unlocking 2 weeks/);
  release(); await tick();
  assert.equal(ctx.readSelection().length, 0);
  assert.match(vm.runInContext('feedback()',ctx),/Weeks 2, 15/);
  f.respondWith((action, fields) => ({...loaded,selectedWeeks:fields.weeks}));
  boxes[4].checked = true; boxes[4].change();
  single.click(); await tick();
  assert.deepEqual(structuredClone(f.calls.at(-2).fields),{week:'week3',enabled:false,expectedFeatureVersion:8});
  assert.deepEqual(Array.from(ctx.readSelection()),['week5']);
  boxes[5].checked = true; boxes[5].change();
  for (const box of leagues) { box.checked = true; box.change(); }
  assert.equal(group.options[0].textContent,'Selected accounts (2)');
  assert.equal(vm.runInContext('selected.size',ctx),0);
  week.value = 'selected'; availability.value = 'default'; apply.click(); await tick();
  assert.deepEqual(structuredClone(f.calls.at(-2).fields),{weeks:['week5','week6'],enabled:null,targets:[
    {gameId:'league-001',expectedVersion:1,expectedRecordVersion:3},{gameId:'league-002',expectedVersion:2,expectedRecordVersion:4}
  ]});
});
