import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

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
      if (request.action === "student.get") return { record: fixture() };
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
      if (request.action === "student.get") return { record: fixture(reads++, reads === 1 ? null : "volleyball") };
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
  assert.deepEqual(Object.keys(record), ["gameId", "sport", "version", "updatedAt", "saveSchemaVersion", "stage", "teamDraft", "organization"]);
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
      if (request.action === "student.get") return { record: fixture(0, "football") };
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
