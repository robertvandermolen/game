import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import vm from "node:vm";
const League = createRequire(import.meta.url)("../backend/apps_script/League.gs");

const source = await readFile(new URL("../site/assets/api.js", import.meta.url), "utf8");
const { ApiError, createApi, createSession, validateRecord } = await import(
  `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`
);
const endpoint = "https://script.google.com/macros/s/test-deployment/exec";
const code = "A".repeat(43); // Non-production fixture only.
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

test('legacy records default to traditional scouting and invalid recruiting payloads remain unconfirmed', () => {
  assert.deepEqual(validateRecord(fixture()).features, { traditionalScouting: true, teamStats: false, advancedAnalytics: false, gameLog: false, recruiting: true });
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
