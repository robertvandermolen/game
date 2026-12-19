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
  assert.deepEqual(Object.keys(record), ["gameId", "sport", "version", "updatedAt"]);
  assert.throws(() => validateRecord({ ...fixture(), sport: "unsupported" }), { code: "TRANSPORT" });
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
