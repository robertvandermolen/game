#!/usr/bin/env node
// Explicitly isolated review server. Never reads the real .local/config.json,
// never contacts Google, and serves only site/ plus named local review pages.
import http from "node:http";
import { readFile, writeFile, mkdir, lstat, chmod } from "node:fs/promises";
import { readFileSync, writeFileSync, renameSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { randomUUID, randomBytes, createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const directory = path.join(root, ".local", "recruiting-review");
const stateFile = path.join(directory, "store.json");
const port = Number(process.env.SM400_REVIEW_PORT || 8765);
const origin = "http://127.0.0.1:" + port;
const clone = (value) => JSON.parse(JSON.stringify(value));
const hash = (value) => createHash("sha256").update(value, "utf8").digest("hex");
const context = vm.createContext({});
for (const name of ["League.gs", "Core.gs"]) vm.runInContext(readFileSync(path.join(root, "backend/apps_script", name), "utf8"), context, { filename: name });

async function safeDirectory() {
  for (const folder of [path.join(root, ".local"), directory]) {
    try { await mkdir(folder, { mode: 0o700 }); } catch (error) { if (error.code !== "EEXIST") throw error; }
    const info = await lstat(folder);
    if (info.isSymbolicLink() || !info.isDirectory()) throw new Error("Local review directories must be real private folders.");
    await chmod(folder, 0o700);
  }
  for (const filename of [stateFile, path.join(directory, "access-codes.csv")]) {
    try {
      const info = await lstat(filename);
      if (info.isSymbolicLink() || !info.isFile() || info.nlink !== 1) throw new Error("Local review files must be ordinary unlinked private files.");
      await chmod(filename, 0o600);
    } catch (error) { if (error.code !== "ENOENT") throw error; }
  }
}

async function localRequest(action, fields = {}) {
  await safeDirectory();
  const local = JSON.parse(await readFile(stateFile, "utf8"));
  const response = await fetch(origin + "/__local/api", { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify({ apiVersion: 1, action, requestId: randomUUID(), ...fields, adminToken: local.adminToken }) });
  const envelope = await response.json();
  if (!envelope.ok) throw new Error(envelope.error.code + ": " + envelope.error.message);
  return envelope.data;
}

const [command = "serve", ...args] = process.argv.slice(2);
if (command === "features") {
  const [operation = "list", feature] = args;
  const current = await localRequest("admin.features.get");
  if (operation === "list") console.log(JSON.stringify(current, null, 2));
  else if (["enable", "disable"].includes(operation) && ["teamStats", "advancedAnalytics", "gameLog"].includes(feature)) {
    console.log(JSON.stringify(await localRequest("admin.features.set", { feature, enabled: operation === "enable", expectedFeatureVersion: current.featureVersion }), null, 2));
  } else throw new Error("Use features list, features enable <feature>, or features disable <feature>.");
  process.exit(0);
}
if (command === "failure") {
  if (!["drop-after-write", "unavailable-before-write", "off"].includes(args[0])) throw new Error("Choose drop-after-write, unavailable-before-write, or off.");
  const response = await fetch(origin + "/__local/failure", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode: args[0] }) });
  console.log(await response.text());
  process.exit(0);
}
if (command !== "serve") throw new Error("Use serve, features, or failure.");

await safeDirectory();
let local;
try { local = JSON.parse(await readFile(stateFile, "utf8")); }
catch (error) {
  if (error.code !== "ENOENT") throw error;
  const variants = ["womens-basketball", "womens-basketball", "mens-basketball", "womens-soccer", "mens-soccer", "womens-volleyball", "mens-volleyball", "football", "baseball", "softball"];
  const family = (variant) => variant.replace(/^(mens|womens)-/, "");
  const createdAt = new Date().toISOString();
  local = { localReviewOnly: true, adminToken: randomBytes(32).toString("base64url"), featureState: null, rows: [], codes: [] };
  for (const [index, variant] of variants.entries()) {
    const accessCode = randomBytes(32).toString("base64url");
    const gameId = "league-" + String(801 + index);
    const org = { organizationId: randomUUID(), sport: family(variant), homeCity: index === 1 ? "Cedar Point" : "Terre Haute", nickname: index === 1 ? "Foxes" : "Mustangs", primaryColor: index === 1 ? "#6A304B" : "#0D2C6C", secondaryColor: index === 1 ? "#FBBF24" : "#61AEE1", logoId: index === 1 ? "foxes" : "mustangs", creationStatus: "created", createdAt };
    const state = { sport: org.sport, version: 0, updatedAt: createdAt, receipts: [], saveSchemaVersion: 3, stage: "team-home", teamDraft: { homeCity: org.homeCity, nickname: org.nickname, primaryColor: org.primaryColor, secondaryColor: org.secondaryColor, logoId: org.logoId }, organization: org, league: null };
    if (variant.startsWith("mens-")) state.league = context.LeagueCore.create({ sport: variant, organization: org, seed: randomUUID(), leagueId: randomUUID() });
    local.rows.push({ gameId, codeHash: hash(accessCode), enabled: true, rowIndex: index + 2, state: clone(state) });
    local.codes.push({ gameId, variant, accessCode });
  }
  const accessCode = randomBytes(32).toString("base64url");
  local.rows.push({ gameId: "league-811", codeHash: hash(accessCode), enabled: true, rowIndex: 12, state: { sport: null, version: 0, updatedAt: createdAt, receipts: [] } });
  local.codes.push({ gameId: "league-811", variant: "fresh-onboarding", accessCode });
  await writeFile(stateFile, JSON.stringify(local), { mode: 0o600, flag: "wx" });
}
if (local.localReviewOnly !== true) throw new Error("This is not an isolated review store.");

let held = false;
let failure = "off";
const dependencies = {
  adminTokenHash: hash(local.adminToken), hash, now: () => new Date().toISOString(), newId: randomUUID,
  isConfigured: () => true,
  lock: { tryLock() { if (held) return false; held = true; return true; }, releaseLock() { held = false; } },
  repository: {
    readAll: () => clone(local.rows),
    append(rows) { for (const row of rows) local.rows.push({ ...clone(row), rowIndex: local.rows.length + 2 }); },
    writeState(row, state) { local.rows.find((item) => item.gameId === row.gameId).state = clone(state); }
  },
  readFeatureState: () => clone(local.featureState),
  writeFeatureState(value) { local.featureState = clone(value); },
  flush() {
    // Synchronous atomic replacement keeps state and receipts together before
    // the API releases its lock. This path is always the isolated review store.
    const temporary = stateFile + "." + randomUUID() + ".tmp";
    writeFileSync(temporary, JSON.stringify(local), { mode: 0o600, flag: "wx" });
    renameSync(temporary, stateFile);
  }
};
if (!/^[A-Za-z0-9_-]{43}$/.test(local.adminToken) || !Array.isArray(local.rows) || !local.rows.length || local.rows.length > 50 ||
    !Array.isArray(local.codes) || local.codes.length !== local.rows.length) throw new Error("The isolated review store is corrupt; existing files were preserved.");
const knownIds = new Set();
const knownCodes = new Set();
for (const code of local.codes) {
  if (!code || !/^league-[0-9]{3}$/.test(code.gameId) || !/^[A-Za-z0-9_-]{43}$/.test(code.accessCode) ||
      typeof code.variant !== "string" || knownIds.has(code.gameId) || knownCodes.has(code.accessCode)) throw new Error("The isolated review code mapping is corrupt; existing files were preserved.");
  knownIds.add(code.gameId); knownCodes.add(code.accessCode);
  const rows = local.rows.filter((row) => row.gameId === code.gameId);
  if (rows.length !== 1 || rows[0].codeHash !== hash(code.accessCode) || rows[0].enabled !== true) throw new Error("The isolated review code mapping does not match its records.");
}
const validation = context.SportsStorage.createService({ ...dependencies, flush() {} }).handle({
  apiVersion: 1, action: "admin.list", requestId: randomUUID(), adminToken: local.adminToken,
});
if (!validation.ok) throw new Error("The isolated review records are invalid; existing files were preserved.");
const codesTemporary = path.join(directory, ".codes-" + randomUUID() + ".tmp");
writeFileSync(codesTemporary, "game_id,variant,access_code\n" + local.codes.map((row) => [row.gameId, row.variant, row.accessCode].join(",")).join("\n") + "\n", { mode: 0o600, flag: "wx" });
renameSync(codesTemporary, path.join(directory, "access-codes.csv"));
const service = context.SportsStorage.createService(dependencies);
const mime = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".ttf": "font/ttf", ".txt": "text/plain" };

function json(response, value, status = 200) {
  response.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  response.end(JSON.stringify(value));
}
async function body(request) {
  let data = "";
  for await (const part of request) { data += part.toString("utf8"); if (Buffer.byteLength(data) > 16384) throw new Error("Request too large"); }
  return JSON.parse(data);
}
const server = http.createServer(async (request, response) => {
  try {
    if (request.headers.host !== "127.0.0.1:" + port) return json(response, { error: "Use the exact loopback review address." }, 403);
    if (request.headers.origin && request.headers.origin !== origin) return json(response, { error: "This server accepts only same-origin local review requests." }, 403);
    const url = new URL(request.url, origin);
    if (url.pathname === "/__local/api" && request.method === "POST" && !url.search) {
      const incoming = await body(request);
      const mutation = incoming.action?.startsWith("student.league.") && incoming.action !== "student.league.initialize";
      if (mutation && failure === "unavailable-before-write") {
        failure = "off";
        return json(response, { apiVersion: 1, ok: false, requestId: incoming.requestId, error: { code: "UNAVAILABLE", message: "Local test: save unavailable.", retryable: true } });
      }
      const result = service.handle(incoming);
      if (mutation && failure === "drop-after-write" && result.ok) { failure = "off"; request.socket.destroy(); return; }
      return json(response, result);
    }
    if (url.pathname === "/__local/failure" && request.method === "POST") {
      const value = await body(request);
      if (!["drop-after-write", "unavailable-before-write", "off"].includes(value.mode)) return json(response, { error: "Invalid local failure mode" }, 400);
      failure = value.mode; return json(response, { localReviewOnly: true, nextMutation: failure });
    }
    if (request.method !== "GET") return json(response, { error: "Method not allowed" }, 405);
    if (url.pathname === "/") { response.writeHead(302, { Location: "/game/" }); return response.end(); }
    if (url.pathname === "/game/assets/config.json") return json(response, { apiUrl: "https://script.google.com/macros/s/LOCAL_REVIEW_ONLY/exec", localReview: true });
    if (url.pathname === "/__local/review") {
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
      return response.end('<!doctype html><html lang="en"><meta charset="utf-8"><title>SM 400 local review</title><style>body{font:17px system-ui;background:#061b36;color:#fff;max-width:1100px;margin:40px auto;padding:20px}a{color:#88cafa}table{border-collapse:collapse;width:100%}td,th{text-align:left;padding:12px;border-bottom:1px solid #45647f}code{font-size:14px;user-select:all}p{line-height:1.6}</style><h1>SM 400 local review</h1><p>Fictional review records on this computer. These codes do not access Google or your class records. Copy one, then open <a href="/game/">the game</a>.</p><table><tr><th>Record</th><th>Sport variant</th><th>Local code</th></tr>' + local.codes.map((row) => '<tr><td>' + row.gameId + '</td><td>' + row.variant + '</td><td><code>' + row.accessCode + '</code></td></tr>').join("") + '</table><p><a href="/__local/portraits">Approved portrait runtime check</a></p></html>');
    }
    if (url.pathname === "/__local/portraits") {
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
      return response.end(await readFile(path.join(root, ".local", "portrait-runtime-check.html")));
    }
    if (!url.pathname.startsWith("/game/")) return json(response, { error: "Not found" }, 404);
    const relative = decodeURIComponent(url.pathname.slice("/game/".length)) || "index.html";
    const target = path.resolve(root, "site", relative);
    if (!target.startsWith(path.join(root, "site") + path.sep)) return json(response, { error: "Not found" }, 404);
    const content = await readFile(target);
    response.writeHead(200, { "Content-Type": mime[path.extname(target)] || "application/octet-stream", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
    response.end(content);
  } catch (error) {
    if (error.code === "ENOENT") return json(response, { error: "Not found" }, 404);
    console.error("Local review request failed:", error.message);
    if (!response.headersSent) json(response, { error: "Local review request failed." }, 500);
    else response.end();
  }
});
server.listen(port, "127.0.0.1", () => console.log("Isolated local review: " + origin + "/__local/review\nGame: " + origin + "/game/\nData: .local/recruiting-review/ (no Google calls)"));
