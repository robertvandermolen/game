import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import vm from "node:vm";
import { workingButton } from "../site/assets/working.js";
const League = createRequire(import.meta.url)("../backend/apps_script/League.gs");

const source = (await readFile(new URL("../site/assets/api.js", import.meta.url), "utf8")).replace(/from "(\.\/[^"]+)"/g, (_match, path) => `from "${new URL("../site/assets/" + path.slice(2), import.meta.url).href}"`);
const { ApiError, createApi, createSession, validateRecord } = await import(
  `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`
);
const endpoint = "https://script.google.com/macros/s/test-deployment/exec";
const code = "A".repeat(43); // Non-production fixture only.
const customCode12 = "AbCd_1234-xY";
const customCode64 = "Z" + "aB0_-".repeat(12) + "9xY";
const acceptedCodes = ["1", " ", " Space !?É ", "A".repeat(80), customCode12, customCode64, code, "7".repeat(43), "-" + "a".repeat(42), "_" + "a".repeat(42), "Line\nbreak"];
const malformedCodes = [
  "", null, 123456789012, [customCode12], new String(customCode12),
];
const fixture = (version = 0, sport = null) => ({
  gameId: "league-001", sport, version, updatedAt: "2026-12-19T18:00:00.000Z",
});
const success = (request, data) => ({
  ok: true, type: "cors",
  json: async () => ({ ok: true, apiVersion: 1, requestId: request.requestId, data }),
});

test("transport uses a readable simple POST and keeps credentials out of the URL and headers", async () => {
  let seen;
  const api = createApi(endpoint, { fetchFn: async (url, options) => {
    seen = { url, options };
    return success(JSON.parse(options.body), { record: fixture() });
  } });
  const request = api.makeRequest("student.get", { accessCode: code });
  await api.send(request);
  assert.equal(seen.url, endpoint);
  assert.equal(seen.options.method, "POST");
  assert.equal(seen.options.mode, "cors");
  assert.equal(seen.options.credentials, "omit");
  assert.equal(seen.options.redirect, "follow");
  assert.deepEqual(seen.options.headers, { "Content-Type": "text/plain;charset=UTF-8" });
  assert.equal(JSON.parse(seen.options.body).accessCode, code);
});

test("unconfigured or non-deployment endpoints fail closed", () => {
  for (const value of ["", "https://example.com/exec", endpoint + "?code=secret", endpoint.replace("/exec", "/dev")]) {
    assert.throws(() => createApi(value), { code: "NOT_CONFIGURED" });
  }
});

test("opaque, HTML, and mismatched responses cannot confirm a request", async () => {
  for (const response of [
    { ok: true, type: "opaque" },
    { ok: true, json: async () => { throw new SyntaxError("HTML login page"); } },
    { ok: true, json: async () => ({ ok: true, apiVersion: 1, requestId: "wrong", data: {} }) },
  ]) {
    const api = createApi(endpoint, { fetchFn: async () => response });
    await assert.rejects(api.send(api.makeRequest("health")), { code: "TRANSPORT", uncertain: true });
  }
});

test("server rejections remain visible rather than becoming successful saves", async () => {
  const api = createApi(endpoint, { fetchFn: async (_url, options) => {
    const request = JSON.parse(options.body);
    return { ok: true, json: async () => ({
      ok: false, apiVersion: 1, requestId: request.requestId,
      error: { code: "AUTH", message: "Invalid access code.", retryable: false },
    }) };
  } });
  await assert.rejects(api.send(api.makeRequest("student.get", { accessCode: code })), { code: "AUTH" });
});

test("student login accepts every nonempty string and all existing generated-code prefixes literally", async () => {
  for (const accessCode of acceptedCodes) {
    const seen = [];
    const session = createSession({
      makeRequest: (action, fields) => ({ action, ...fields }),
      send: async request => { seen.push(request); return { record: fixture() }; },
    });
    await session.login(accessCode);
    await session.refresh();
    assert.deepEqual(seen, [
      { action: "student.login", accessCode }, { action: "student.get", accessCode },
    ]);
  }
});

test("malformed student codes fail before transport and valid codes remain case-sensitive", async () => {
  const seen = [];
  const session = createSession({
    makeRequest: (action, fields) => ({ action, ...fields }),
    send: async request => {
      seen.push(request);
      if (request.accessCode !== customCode12) throw new ApiError("AUTH", "Invalid access code.");
      return { record: fixture() };
    },
  });
  for (const malformed of malformedCodes) await assert.rejects(session.login(malformed), { code: "AUTH" });
  assert.deepEqual(seen, []);
  await assert.rejects(session.login(customCode12.toLowerCase()), { code: "AUTH" });
  assert.equal(seen[0].accessCode, customCode12.toLowerCase());
  assert.equal(session.record, null);
  await session.login(customCode12);
  assert.equal(seen[1].accessCode, customCode12);
});

test("custom student credentials stay in memory and a new session cannot recover them from browser storage", async () => {
  const descriptors = new Map(["localStorage", "sessionStorage", "window"].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const unavailableStorage = () => { throw Error("Browser storage must not be touched"); };
  const browser = Object.defineProperties({}, {
    localStorage: { get: unavailableStorage }, sessionStorage: { get: unavailableStorage },
  });
  try {
    for (const key of ["localStorage", "sessionStorage"]) Object.defineProperty(globalThis, key, { configurable: true, get: unavailableStorage });
    Object.defineProperty(globalThis, "window", { configurable: true, value: browser });
    const requests = [];
    const api = {
      makeRequest: (action, fields) => ({ action, ...fields }),
      send: async request => { requests.push(request); return { record: fixture() }; },
    };
    const session = createSession(api);
    await session.login(customCode64);
    await session.refresh();
    session.logout();
    await Promise.resolve();
    assert.equal(session.record, null);
    await assert.rejects(session.refresh(), { code: "AUTH" });
    await assert.rejects(createSession(api).refresh(), { code: "AUTH" });
    assert.deepEqual(requests.map(request => request.action), ["student.login", "student.get", "student.logout"]);
    assert.ok(requests.every(request => request.accessCode === customCode64));
  } finally {
    for (const [key, descriptor] of descriptors) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
});

test("the actual welcome form has no code format limits and submits the exact entered value", async () => {
  const appSource = await readFile(new URL("../site/assets/app.js", import.meta.url), "utf8");
  const welcomeSource = appSource.slice(appSource.indexOf("function showWelcome("), appSource.indexOf("function showCanonicalGameLink("));
  const elements = new Map();
  const element = () => ({ value: "", disabled: false, textContent: "", listeners: {},
    addEventListener(event, handler) { this.listeners[event] = handler; },
    classList: { toggle() {} }, setAttribute() {} });
  const root = {};
  Object.defineProperty(root, "innerHTML", { set(markup) {
    this.markup = markup;
    for (const [, id] of markup.matchAll(/\bid="([^"]+)"/g)) elements.set(id, element());
  } });
  const submitted = [];
  vm.runInNewContext(welcomeSource + "\nshowWelcome();", {
    root, view: "", document: { body: { dataset: {} } }, window: { scrollTo() {} },
    $: id => elements.get(id), athleticText: text => text, esc: text => text, arrow: "", api: {}, workingButton,
    session: { busy: false, login: async code => submitted.push(code) }, adoptRecord() {}, showSavedStage() {},
  });
  const input = root.markup.match(/<input\b[^>]*id="access-code"[^>]*>/)[0];
  assert.match(input, /\brequired\b/);
  assert.doesNotMatch(input, /\b(?:minlength|maxlength|pattern)=/);
  const values = ["1", " Space !?É ", "A".repeat(80), customCode12, customCode64];
  for (const value of values) {
    elements.get("access-code").value = value;
    await elements.get("login-form").listeners.submit({ preventDefault() {} });
    assert.equal(elements.get("access-code").value, "");
  }
  assert.deepEqual(submitted, values, "The handler must preserve the entered credential literally");
});

test("a lost save response preserves its exact payload and version for an idempotent retry", async () => {
  const writes = [];
  let attempts = 0;
  const api = {
    makeRequest: (action, fields) => ({ apiVersion: 1, action, requestId: `request-${++attempts}`, ...fields }),
    send: async (request) => {
      if (["student.get", "student.login"].includes(request.action)) return { record: fixture() };
      writes.push(structuredClone(request));
      if (writes.length === 1) throw new ApiError("TRANSPORT", "Response lost", { uncertain: true });
      return { record: fixture(1, "soccer"), replayed: true };
    },
  };
  const session = createSession(api);
  await session.login(code);
  await assert.rejects(session.save("soccer"), { code: "TRANSPORT" });
  assert.equal(session.hasPendingSave, true);
  assert.equal(session.record.version, 0);
  await assert.rejects(session.save("baseball"), { code: "PENDING" });
  await session.retry();
  assert.deepEqual(writes[0], writes[1]);
  assert.equal(session.record.sport, "soccer");
  assert.equal(session.record.version, 1);
  assert.equal(session.hasPendingSave, false);
});

test("stale writes cannot alter the displayed confirmed version; refresh reads server state", async () => {
  let reads = 0;
  const session = createSession({
    makeRequest: (action, fields) => ({ action, ...fields }),
    send: async (request) => {
      if (["student.get", "student.login"].includes(request.action)) return { record: fixture(reads++, reads === 1 ? null : "volleyball") };
      throw new ApiError("CONFLICT", "Stale version");
    },
  });
  await session.login(code);
  await assert.rejects(session.save("soccer"), { code: "CONFLICT" });
  assert.equal(session.record.version, 0);
  assert.equal(session.hasPendingSave, false);
  await session.refresh();
  assert.equal(session.record.version, 1);
  assert.equal(session.record.sport, "volleyball");
  session.logout();
  assert.equal(session.record, null);
  await assert.rejects(session.refresh(), { code: "AUTH" });
});

test("the client renders only the explicit student projection", () => {
  const record = validateRecord({ ...fixture(), receipt: "fixture-internal-metadata" });
  assert.deepEqual(Object.keys(record), ["gameId", "sport", "version", "updatedAt", "saveSchemaVersion", "stage", "teamDraft", "organization", "league", "features"]);
  assert.equal(record.stage, "sport-selection");
  assert.equal(record.teamDraft.homeCity, "");
  assert.equal(record.organization, null);
  assert.throws(() => validateRecord({ ...fixture(), sport: "unsupported" }), { code: "TRANSPORT" });
});

test("team drafts and confirmed creation preserve the correct pending payload and stage", async () => {
  const branding = { homeCity: "Terre Haute", nickname: "Mustangs", primaryColor: "#0D2C6C", secondaryColor: "#61AEE1", logoId: "mustangs" };
  const writes = [];
  let loseCreation = true;
  const organization = { ...branding, organizationId: "fixture-org", sport: "football", creationStatus: "created", createdAt: "2026-12-19T18:00:00.000Z" };
  const session = createSession({
    makeRequest: (action, fields) => ({ apiVersion: 1, action, requestId: String(writes.length + 1), ...fields }),
    send: async (request) => {
      if (["student.get", "student.login"].includes(request.action)) return { record: fixture(0, "football") };
      writes.push(structuredClone(request));
      if (request.action === "student.draft") return { record: { ...fixture(1, "football"), teamDraft: branding, saveSchemaVersion: 2, stage: "team-creation", organization: null } };
      if (loseCreation) { loseCreation = false; throw new ApiError("TRANSPORT", "Response lost", { uncertain: true }); }
      return { record: { ...fixture(2, "football"), teamDraft: branding, saveSchemaVersion: 2, stage: "team-home", organization }, replayed: true };
    },
  });
  await session.login(code);
  await session.saveDraft("football", branding);
  assert.equal(session.record.teamDraft.nickname, "Mustangs");
  await assert.rejects(session.createTeam("football", branding), { code: "TRANSPORT" });
  assert.equal(session.record.organization, null);
  await session.retry();
  assert.deepEqual(writes[1], writes[2]);
  assert.equal(session.record.stage, "team-home");
  assert.equal(session.record.organization.sport, "football");
  assert.equal(session.record.version, 2);
});

test("organization projection drops private fields and rejects inconsistent sport or stage", () => {
  const branding = { homeCity: "Terre Haute", nickname: "Mustangs", primaryColor: "#0D2C6C", secondaryColor: "#61AEE1", logoId: "mustangs", serverOnly: "synthetic" };
  const organization = { ...branding, organizationId: "fixture", sport: "soccer", creationStatus: "created", createdAt: "2026-12-19T00:00:00Z", internal: "synthetic" };
  const projected = validateRecord({ ...fixture(2, "soccer"), stage: "team-home", teamDraft: branding, organization });
  assert.equal(projected.teamDraft.serverOnly, undefined);
  assert.equal(projected.organization.internal, undefined);
  assert.throws(() => validateRecord({ ...fixture(2, "baseball"), stage: "team-home", organization }), { code: "TRANSPORT" });
  assert.throws(() => validateRecord({ ...fixture(2, "soccer"), stage: "team-home" }), { code: "TRANSPORT" });
});

test("progression and names support long fictional teams without accepting markup", async () => {
  const moduleSource = await readFile(new URL("../site/assets/progression.js", import.meta.url), "utf8");
  const { stageForRecord, normalizeTeamName, validTeamName } = await import(`data:text/javascript;base64,${Buffer.from(moduleSource).toString("base64")}`);
  assert.equal(stageForRecord({ sport: null, organization: null }), "sport-selection");
  assert.equal(stageForRecord({ sport: "football", organization: null }), "team-creation");
  assert.equal(stageForRecord({ sport: "football", organization: { creationStatus: "created" } }), "team-home");
  assert.equal(normalizeTeamName("  São   Paulo  "), "São Paulo");
  assert.equal(validTeamName("Northwestern Metropolitan", 48, true), true);
  assert.equal(validTeamName("<script>", 32), false);
  assert.equal(validTeamName("X".repeat(33), 32), false);
  assert.equal(validTeamName("", 32, true), false);
});

test("two requests cannot race within one browser session", async () => {
  let release;
  const session = createSession({
    makeRequest: (action, fields) => ({ action, ...fields }),
    send: () => new Promise((resolve) => { release = () => resolve({ record: fixture() }); }),
  });
  const login = session.login(code);
  await assert.rejects(session.login(code), { code: "BUSY" });
  release();
  await login;
});

const recruitingTeam = { homeCity: 'Fictional City', nickname: 'Comets', primaryColor: '#0D2C6C', secondaryColor: '#61AEE1', logoId: 'mustangs' };
function recruitingRecord(sport = 'basketball', version = 2) {
  const organization = { ...recruitingTeam, organizationId: 'a0000000-0000-4000-8000-000000000001', sport, creationStatus: 'created', createdAt: '2026-12-19T18:00:00.000Z' };
  const state = League.create({ sport, organization, seed: 'synthetic-private-seed-independent', leagueId: 'synthetic-league-id' });
  const league = League.project(state, organization);
  league.opponents = league.opponents.map(({ id, roster, lastSeasonRecord, name, homeCity, nickname, logoId, primaryColor, secondaryColor }) => ({ id, team: { name, homeCity, nickname, logoId, primaryColor, secondaryColor }, lastSeasonRecord, rosterCount: roster.length }));
  return { ...fixture(version, sport), saveSchemaVersion: 3, stage: 'team-home', teamDraft: recruitingTeam, organization, league };
}

test('all sport recruiting projections validate and discard nested private data', () => {
  for (const sport of ['basketball', 'soccer', 'volleyball', 'baseball', 'softball', 'football']) {
    const incoming = recruitingRecord(sport);
    incoming.league.seed = 'private';
    incoming.league.roster[0].futureRating = 100;
    incoming.league.roster[0].stats.hidden = 100;
    incoming.league.roster[0].report.seed = 'private';
    incoming.league.opponents[0].secret = 'private';
    incoming.features = { traditionalScouting: true, teamStats: false, advancedAnalytics: false, gameLog: false, adminToken: 'private' };
    const record = validateRecord(incoming);
    assert.equal(record.league.roster.length, incoming.league.roster.length);
    assert.equal(JSON.stringify(record).includes('private'), false);
    assert.equal(record.league.roster[0].futureRating, undefined);
    assert.equal(record.league.roster[0].stats.hidden, undefined);
  }
});

test('recruiting validates approved portrait IDs, sport and position, and permits the same player in history', () => {
  for (const sport of ['soccer', 'softball', 'baseball']) {
    const incoming = recruitingRecord(sport);
    const { roster, candidates, recruitingHistory } = validateRecord(incoming).league;
    const players = roster.concat(candidates);
    assert.equal(new Set(players.map(p => p.portraitId)).size, players.length);
    assert.ok(players.every(p => p.portraitId));
    assert.deepEqual(recruitingHistory.map(entry => entry.player.portraitId), candidates.map(p => p.portraitId));
    const legacy = structuredClone(incoming);
    legacy.league.roster[0].portraitId = null;
    assert.equal(validateRecord(legacy).league.roster[0].portraitId, null);
  }
  for (const [sport, id] of [['baseball', 'ms02'], ['softball', 'sb22'], ['baseball', 'ba12'], ['soccer', 'ws99'], ['baseball', '__proto__']]) {
    const incoming = recruitingRecord(sport);
    incoming.league.roster[0].portraitId = id;
    assert.throws(() => validateRecord(incoming), { code: 'TRANSPORT', uncertain: true });
  }
  const soccer = recruitingRecord('soccer');
  const keeper = soccer.league.roster.find(p => p.position === 'GK');
  const field = soccer.league.roster.find(p => p.position !== 'GK');
  [keeper.portraitId, field.portraitId] = [field.portraitId, keeper.portraitId];
  assert.throws(() => validateRecord(soccer), { code: 'TRANSPORT', uncertain: true });
  const duplicate = recruitingRecord('softball');
  duplicate.league.roster[0].portraitId = duplicate.league.candidates[0].portraitId;
  assert.throws(() => validateRecord(duplicate), { code: 'TRANSPORT', uncertain: true });
});

test('legacy records default to traditional scouting and invalid recruiting payloads remain unconfirmed', () => {
  assert.deepEqual(validateRecord(fixture()).features, { traditionalScouting: true, teamStats: false, advancedAnalytics: false, gameLog: false, recruiting: true, recruitingHistory: true, statisticalRates: false, playerComparisons: false, startingLineup: false, currentSeason: false, performanceAnalysis: false, playingTime: false, boardReports: false, coachesPoll: false, gameDay: false, coach: false, boardFollowUp: false, practiceFacility: false, gamePlan: false, ticketOffice: false, boardThird: false, trainingRoom: false, playoffs: false });
  const record = recruitingRecord();
  for (const change of [
    input => { input.league.budget = -1; },
    input => { input.league.candidates[0].salary = 'free'; },
    input => { input.league.roster[0].portraitId = '../../private'; },
    input => { input.features = { traditionalScouting: false }; },
  ]) {
    const invalid = structuredClone(record); change(invalid);
    assert.throws(() => validateRecord(invalid), { code: 'TRANSPORT', uncertain: true });
  }
});

test('football projects the full shortlist and only validated public signing facts', () => {
  const incoming = recruitingRecord('football');
  const { league } = incoming;
  league.shortlistIds = league.candidates.map(player => player.id);
  assert.ok(league.shortlistIds.length > 15);
  league.discretionary.seed = 'private';
  league.candidates[0].signingPreview.notes = 'private';
  league.candidates[0].signingPreview.openingsAfter[0].ranking = 'private';
  const saved = validateRecord(incoming).league;
  assert.deepEqual(saved.shortlistIds, league.shortlistIds);
  assert.deepEqual(saved.discretionary, { available: true, playerId: null });
  assert.equal(JSON.stringify(saved).includes('private'), false);
  for (const corrupt of [
    value => { value.discretionary.available = 'yes'; },
    value => { value.discretionary.playerId = value.candidates[0].id; },
    value => { value.candidates[0].signingPreview = null; },
    value => { value.candidates[0].signingPreview.budgetAfter++; },
    value => { value.candidates[0].signingPreview.openingsAfter = []; },
    value => { value.candidates[0].signingPreview.usesDiscretionary = !value.candidates[0].signingPreview.usesDiscretionary; },
    value => { value.recruitingHistory[0].discretionary = true; },
    value => { value.candidates.push(value.candidates[0]); },
    value => { value.shortlistIds.push(value.shortlistIds[0]); },
  ]) {
    const malformed = structuredClone(incoming);
    corrupt(malformed.league);
    assert.throws(() => validateRecord(malformed), { code: 'TRANSPORT', uncertain: true });
  }
});

test('league initialization and signing preserve exact retries and clear definite signing rejections', async () => {
  const saved = recruitingRecord();
  const unloaded = { ...saved, version: 1, league: null };
  const seen = [];
  let initialization = true;
  let lost = true;
  let rejected = false;
  const session = createSession({
    makeRequest: (action, fields) => ({ action, requestId: String(seen.length), ...fields }),
    send: async request => {
      if (['student.get', 'student.login'].includes(request.action)) return { record: unloaded };
      seen.push(structuredClone(request));
      if (initialization) { initialization = false; return { record: saved }; }
      if (lost) { lost = false; throw new ApiError('TRANSPORT', 'Lost reply', { uncertain: true }); }
      if (rejected) throw new ApiError('NO_VALID_COMPLETION', 'Keep money for remaining positions');
      return { record: { ...saved, version: 3 }, replayed: true };
    },
  });
  await session.login(code);
  await session.ensureLeague();
  await session.ensureLeague();
  assert.equal(seen.length, 1);
  assert.equal(seen[0].action, 'student.league.initialize');
  assert.equal(seen[0].expectedVersion, 1);
  await assert.rejects(session.sign('c-1'), { code: 'TRANSPORT' });
  assert.equal(session.hasPendingSave, true);
  await session.retry();
  assert.deepEqual(seen[1], seen[2]);
  assert.deepEqual(Object.keys(seen[1]).sort(), ['accessCode', 'action', 'expectedVersion', 'playerId', 'requestId'].sort());
  assert.equal(session.hasPendingSave, false);
  rejected = true;
  await assert.rejects(session.sign('c-2'), { code: 'NO_VALID_COMPLETION' });
  assert.equal(session.hasPendingSave, false);
  await assert.rejects(session.shortlist('c-2', true), { code: 'NO_VALID_COMPLETION' });
  assert.equal(seen.at(-1).selected, true);
  assert.equal(session.hasPendingSave, false);
});

test('a private alternate sport currency reaches the validated projection and signing without changing generated players', async () => {
  const leagueSource = await readFile(new URL('../backend/apps_script/League.gs', import.meta.url), 'utf8');
  const defaultMoney = "{ currency: 'USD', currencyLabel: 'USD' }";
  assert.ok(leagueSource.includes(defaultMoney));
  const alternateContext = vm.createContext({});
  // Alter only the basketball configure call in an isolated module fixture.
  // No runtime/student configuration override is added to the application.
  vm.runInContext(leagueSource.replace(defaultMoney, "{ currency: 'CAD', currencyLabel: 'Canadian dollars' }"), alternateContext);
  const alternate = alternateContext.LeagueCore;
  const baseline = recruitingRecord();
  const options = { sport: 'basketball', organization: baseline.organization, seed: 'synthetic-private-seed-independent', leagueId: 'synthetic-league-id' };
  const state = alternate.create(options);
  assert.deepEqual(JSON.parse(JSON.stringify(state)), League.create(options), 'Currency metadata must not change compact decisions or portrait allocation');
  const transport = value => {
    const result = JSON.parse(JSON.stringify(value));
    result.opponents = result.opponents.map(({ id, roster, lastSeasonRecord, name, homeCity, nickname, logoId, primaryColor, secondaryColor }) => ({ id, team: { name, homeCity, nickname, logoId, primaryColor, secondaryColor }, lastSeasonRecord, rosterCount: roster.length }));
    return result;
  };
  const projected = transport(alternate.project(state, baseline.organization));
  assert.deepEqual({ ...projected, config: baseline.league.config }, baseline.league, 'Currency-only configuration must preserve generated players, histories and prices');
  const validated = validateRecord({ ...baseline, league: projected });
  assert.equal(validated.league.config.currency, 'CAD');
  assert.equal(validated.league.config.currencyLabel, 'Canadian dollars');
  const candidate = validated.league.candidates.find(player => player.recruitable);
  const signedState = alternate.apply(state, baseline.organization, { type: 'sign', playerId: candidate.id });
  const signed = validateRecord({ ...baseline, version: 3, league: transport(alternate.project(signedState, baseline.organization)) });
  assert.equal(signed.league.config.currency, 'CAD');
  assert.equal(signed.league.budget, validated.league.budget - candidate.salary);
  assert.equal(signed.league.payroll, validated.league.payroll + candidate.salary);
  const soccerOrganization = { ...baseline.organization, sport: 'soccer' };
  const soccer = alternate.create({ ...options, sport: 'soccer', organization: soccerOrganization });
  assert.equal(alternate.project(soccer, soccerOrganization).config.currency, 'USD', 'A per-sport change must not change other sports');
});

test('private currency configuration and public currency metadata reject malformed units and labels', async () => {
  const leagueSource = await readFile(new URL('../backend/apps_script/League.gs', import.meta.url), 'utf8');
  const baseline = recruitingRecord();
  for (const money of [
    { currency: 'cad', currencyLabel: 'Canadian dollars' },
    { currency: 'CA', currencyLabel: 'Canadian dollars' },
    { currency: 'CADD', currencyLabel: 'Canadian dollars' },
    { currency: null, currencyLabel: 'Canadian dollars' },
    { currency: 'CAD', currencyLabel: '' },
    { currency: 'CAD', currencyLabel: '   ' },
    { currency: 'CAD', currencyLabel: 'x'.repeat(33) },
    { currency: 'CAD', currencyLabel: 'Canadian\ndollars' },
    { currency: 'CAD', currencyLabel: '\nCanadian dollars' },
  ]) {
    const alternateContext = vm.createContext({});
    assert.throws(() => vm.runInContext(leagueSource.replace("{ currency: 'USD', currencyLabel: 'USD' }", JSON.stringify(money)), alternateContext), error => error.leagueCode === 'VALIDATION');
    const invalid = structuredClone(baseline);
    Object.assign(invalid.league.config, money);
    assert.throws(() => validateRecord(invalid), { code: 'TRANSPORT', uncertain: true });
  }
});

const Week2 = createRequire(import.meta.url)('../backend/apps_script/Week2.gs');
function weeklyRecord(sport = 'basketball', unlocked = true) {
  const value = recruitingRecord(sport);
  value.league = Week2.gateLeague(value.league, unlocked);
  value.features = { traditionalScouting: true, recruiting: true, recruitingHistory: true, statisticalRates: unlocked, playerComparisons: unlocked, startingLineup: unlocked, teamStats: false, advancedAnalytics: false, gameLog: false };
  value.weeks = Object.fromEntries(Array.from({ length: 16 }, (_, index) => ['week' + (index + 1), index === 0 || index === 1 && unlocked]));
  return value;
}
function weeklyChoices(league) {
  const result = [], used = new Set();
  for (const slot of league.lineupConfig.slots) {
    const players = league.roster.filter(player => slot.positions.includes(player.position));
    const starter = players.find(player => !used.has(player.id)), alternative = players.find(player => player.id !== starter?.id);
    const rate = league.rates.find(rate => Number.isFinite(starter?.rateValues[rate.id]?.value) && Number.isFinite(alternative?.rateValues[rate.id]?.value));
    if (!starter || !alternative || !rate) continue;
    result.push({ slotId: slot.id, starterId: starter.id, alternativeId: alternative.id, rateId: rate.id }); used.add(starter.id);
    if (result.length === 3) return result;
  }
  throw new Error('Fictional fixture needs three valid decisions');
}

test('all sport weekly projections retain exact calculations and supporting snapshots while dropping unapproved fields', () => {
  for (const sport of ['mens-basketball', 'womens-basketball', 'mens-soccer', 'womens-soccer', 'mens-volleyball', 'womens-volleyball', 'football', 'baseball', 'softball']) {
    const incoming = weeklyRecord(sport);
    const choices = weeklyChoices(incoming.league);
    incoming.league.lineup = Week2.save(incoming.league, null, { decisions: choices, confirm: true, recordedAt: '2026-12-21T15:00:00Z' });
    incoming.league.lineup.decisions[0].starter.privateFlag = 'private';
    incoming.league.roster[0].rateValues[Object.keys(incoming.league.roster[0].rateValues)[0]].privateFlag = 'private';
    const projected = validateRecord(incoming);
    assert.equal(projected.weeks.week1, true); assert.equal(projected.weeks.week2, true); assert.equal(projected.weeks.week16, false);
    assert.equal(projected.league.lineup.confirmed, true);
    assert.equal(projected.league.lineup.decisions.length, 3);
    assert.deepEqual(projected.league.lineup.decisions[0].starter.statistics, incoming.league.lineup.decisions[0].starter.statistics);
    assert.equal(projected.league.lineup.decisions[0].starter.position, incoming.league.lineup.decisions[0].starter.position);
    assert.equal(JSON.stringify(projected).includes('private'), false);
    assert.equal(validateRecord(weeklyRecord(sport, false)).league.lineup, undefined);
  }
});

test('weekly projection rejects malformed rate data and future-week flags rather than confirming the save', () => {
  const baseline = weeklyRecord();
  for (const change of [
    value => { value.weeks.week2 = 'true'; },
    value => { value.features.startingLineup = 'true'; },
    value => { value.league.roster[0].rateValues[Object.keys(value.league.roster[0].rateValues)[0]].denominator = NaN; },
    value => { value.league.rates[0].format = 'html'; },
  ]) {
    const input = structuredClone(baseline); change(input);
    assert.throws(() => validateRecord(input), { code: 'TRANSPORT' });
  }
});

test('lineup saves retry the same request, survive logout/login and expose the saved three-decision summary', async () => {
  let saved = weeklyRecord(), loseResponse = true, counter = 0;
  const choices = weeklyChoices(saved.league), requests = [];
  const transport = {
    makeRequest: (action, fields) => ({ action, requestId: 'weekly-fixture-' + ++counter, ...fields }),
    send: async request => {
      requests.push(structuredClone(request));
      if (['student.login', 'student.get'].includes(request.action)) return { record: saved };
      if (request.action === 'student.logout') return { loggedOut: true };
      if (request.action === 'student.league.lineup') {
        saved = { ...saved, version: 3, league: { ...saved.league, lineup: Week2.save(saved.league, null, { decisions: request.decisions, confirm: request.confirmed, recordedAt: '2026-12-21T15:00:00Z' }) } };
        if (loseResponse) { loseResponse = false; throw new ApiError('TRANSPORT', 'Fixture reply lost', { uncertain: true }); }
        return { record: saved };
      }
      throw new Error('Unexpected fixture action');
    },
  };
  const first = createSession(transport); await first.login(code);
  await assert.rejects(first.saveLineup(choices.map(choice => ({ ...choice, fabricatedRate: 999 })), true), { code: 'TRANSPORT' });
  assert.equal(first.hasPendingSave, true); assert.equal(first.record.league.lineup.confirmed, false);
  await first.retry();
  const writes = requests.filter(request => request.action === 'student.league.lineup');
  assert.deepEqual(writes[0], writes[1]);
  assert.deepEqual(writes[0].decisions, choices);
  assert.equal(first.record.league.lineup.decisions.length, 3);
  const summary = first.record.league.lineup;
  first.logout(); await Promise.resolve();
  assert.equal(first.record, null);
  const next = createSession(transport); await next.login(code);
  assert.deepEqual(next.record.league.lineup, summary);
  assert.equal(next.record.league.lineup.confirmed, true);
});

test('interview selections send a versioned mutation and a locked week clears the rejected pending request', async () => {
  const saved = weeklyRecord(), requests = [];
  const session = createSession({
    makeRequest: (action, fields) => ({ action, requestId: 'fixture-interview', ...fields }),
    send: async request => {
      requests.push(request);
      if (request.action === 'student.login') return { record: saved };
      throw new ApiError('FEATURE_LOCKED', 'Week 1 is locked');
    },
  });
  await session.login(code);
  await assert.rejects(session.recordInterview(saved.league.candidates[0].id, 'role'), { code: 'FEATURE_LOCKED' });
  assert.equal(session.hasPendingSave, false);
  assert.equal(requests.at(-1).action, 'student.league.interview');
  assert.equal(requests.at(-1).expectedVersion, saved.version);
});


const progressWeeks = enabled => Object.fromEntries(Array.from({ length: 16 }, (_, index) => ['week' + (index + 1), enabled.includes(index + 1)]));
function progressionFixture({ unlocked = [1, 2], available = [1], completed = [], currentWeek = 'week1', behind = true } = {}) {
  return { unlockedWeeks: progressWeeks(unlocked), availableWeeks: progressWeeks(available), completedWeeks: progressWeeks(completed), currentWeek, behind };
}

test('sequential progression projection retains only bounded weekly readiness metadata and supports legacy records', () => {
  const incoming = weeklyRecord('basketball', false);
  incoming.weeks.week2 = true;
  incoming.progression = progressionFixture();
  incoming.progression.serverSecret = 'private-progression';
  incoming.progression.unlockedWeeks.serverSecret = 'private-unlock';
  incoming.progression.availableWeeks.week17 = true;
  incoming.progression.completedWeeks.teacherOnly = true;
  const before = structuredClone(incoming), projected = validateRecord(incoming);
  assert.deepEqual(projected.progression, progressionFixture());
  assert.equal(projected.weeks.week2, true, 'instructor unlock remains distinct from available student work');
  assert.equal(projected.progression.availableWeeks.week2, false);
  assert.equal(projected.features.startingLineup, false);
  assert.deepEqual(Object.keys(projected.progression.unlockedWeeks), Array.from({ length: 16 }, (_, index) => 'week' + (index + 1)));
  assert.equal(JSON.stringify(projected).includes('private-'), false);
  assert.deepEqual(incoming, before, 'validation must not change the server response');
  const later = { ...incoming, progression: progressionFixture({ unlocked: [1, 2, 16], available: [16], completed: Array.from({ length: 15 }, (_, index) => index + 1), currentWeek: 'week16', behind: false }) };
  assert.equal(validateRecord(later).progression.currentWeek, 'week16', 'future implemented weeks use the same bounded contract');
  later.progression.currentWeek = null;
  assert.equal(validateRecord(later).progression.currentWeek, null);
  assert.equal(Object.hasOwn(validateRecord(fixture()), 'progression'), false);
});

test('sequential progression rejects malformed metadata rather than confirming a save', () => {
  const baseline = weeklyRecord('basketball', false); baseline.progression = progressionFixture();
  for (const change of [
    value => { value.progression = null; },
    value => { value.progression = []; },
    value => { delete value.progression.unlockedWeeks; },
    value => { value.progression.availableWeeks = []; },
    value => { value.progression.completedWeeks = null; },
    value => { delete value.progression.unlockedWeeks.week16; },
    value => { value.progression.availableWeeks.week2 = 'false'; },
    value => { value.progression.completedWeeks.week1 = 1; },
    value => { value.progression.currentWeek = 'week0'; },
    value => { value.progression.currentWeek = 'week17'; },
    value => { value.progression.currentWeek = 'week1<script>'; },
    value => { value.progression.currentWeek = new String('week1'); },
    value => { delete value.progression.currentWeek; },
    value => { value.progression.behind = 'true'; },
    value => { delete value.progression.behind; },
  ]) {
    const input = structuredClone(baseline); change(input);
    assert.throws(() => validateRecord(input), { code: 'TRANSPORT', uncertain: true });
  }
});

function sequentialSigningRecords() {
  const before = recruitingRecord('basketball', 6), org = before.organization;
  let state = League.create({ sport: 'basketball', organization: org, seed: 'synthetic-private-seed-independent', leagueId: 'synthetic-league-id' });
  let league = League.project(state, org);
  while (league.totalSpots - league.roster.length > 1) {
    const player = league.candidates.find(item => item.recruitable);
    state = League.apply(state, org, { type: 'sign', playerId: player.id });
    league = League.project(state, org);
  }
  const finalPlayer = league.candidates.find(item => item.recruitable);
  const finished = League.apply(state, org, { type: 'sign', playerId: finalPlayer.id });
  const publicLeague = (saved, open) => {
    const result = Week2.gateLeague(League.project(saved, org), open);
    result.opponents = result.opponents.map(({ id, roster, lastSeasonRecord, name, homeCity, nickname, logoId, primaryColor, secondaryColor }) => ({ id, team: { name, homeCity, nickname, logoId, primaryColor, secondaryColor }, lastSeasonRecord, rosterCount: roster.length }));
    if (open && result.complete) { result.candidates = []; result.shortlistIds = []; delete result.recruitingHistory; }
    return result;
  };
  const features = open => ({ traditionalScouting: true, recruiting: true, recruitingHistory: true, statisticalRates: open, playerComparisons: open, startingLineup: open, teamStats: false, advancedAnalytics: false, gameLog: false });
  Object.assign(before, { league: publicLeague(state, false), weeks: progressWeeks([1, 2]), features: features(false), progression: progressionFixture() });
  const after = { ...before, version: 7, league: publicLeague(finished, true), features: features(true), progression: progressionFixture({ available: [1, 2], completed: [1], currentWeek: 'week2', behind: false }) };
  const relocked = { ...after, league: publicLeague(finished, false), weeks: progressWeeks([1]), features: features(false), progression: progressionFixture({ unlocked: [1], available: [1], completed: [1], currentWeek: 'week2', behind: false }) };
  return { before, after, relocked, finalPlayer };
}

test('sequential progression adopts readiness after the final recruiting save and refreshed instructor locks', async () => {
  const { before, after, relocked, finalPlayer } = sequentialSigningRecords();
  let current = before, writes = 0; const requests = [];
  const session = createSession({
    makeRequest: (action, fields) => ({ action, requestId: 'sequential-fixture-' + requests.length, ...fields }),
    send: async request => {
      requests.push(structuredClone(request));
      if (request.action === 'student.league.sign') { writes++; current = after; }
      return { record: current };
    },
  });
  await session.login(code);
  assert.equal(session.record.progression.currentWeek, 'week1');
  assert.equal(session.record.progression.behind, true);
  assert.equal(session.record.weeks.week2, true);
  assert.equal(session.record.features.startingLineup, false);
  assert.deepEqual(session.record.league.rates, []);
  await session.sign(finalPlayer.id);
  assert.equal(session.record.version, 7);
  assert.equal(session.record.league.complete, true);
  assert.equal(session.record.progression.completedWeeks.week1, true);
  assert.equal(session.record.progression.currentWeek, 'week2');
  assert.equal(session.record.progression.behind, false);
  assert.equal(session.record.features.startingLineup, true);
  assert.ok(session.record.league.rates.length > 0);
  current = relocked;
  await session.refresh();
  assert.equal(session.record.features.startingLineup, false);
  assert.equal(session.record.progression.availableWeeks.week2, false);
  assert.equal(session.record.progression.completedWeeks.week1, true, 'relocking never removes completion');
  assert.deepEqual(session.record.league.rates, []);
  current = after;
  await session.refresh();
  assert.equal(session.record.features.startingLineup, true);
  assert.equal(session.record.progression.availableWeeks.week2, true);
  assert.equal(writes, 1);
  assert.deepEqual(requests.map(request => request.action), ['student.login', 'student.league.sign', 'student.get', 'student.get']);
  assert.equal(requests[1].expectedVersion, 6);
});
