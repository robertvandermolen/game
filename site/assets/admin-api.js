import { createApi, ApiError, validatePoll, validateGameDay, validateCoach, validatePlayoffs, validateOffseason } from "./api.js?v=20261228-offseason";

export const ADMIN_URL = "https://robertvandermolen.github.io/game/admin/";
export const ADMIN_TIME_ZONE = "America/Indiana/Indianapolis";
const ACTIONS = new Set(["admin.auth.logout", "admin.dashboard.overview", "admin.accounts.list", "admin.accounts.detail", "admin.accounts.recording", "admin.accounts.create", "admin.accounts.rename", "admin.accounts.changeLeagueId", "admin.accounts.change", "admin.accounts.resetWeekPreview", "admin.accounts.resetWeek", "admin.activity.list", "admin.controls.get", "admin.controls.set", "admin.batches.list", "admin.batches.create", "admin.batches.change", "admin.backups.list", "admin.backups.create", "admin.backups.download", "admin.settings.get"]);
const WRITES = new Set(["admin.accounts.resetWeek", "admin.accounts.create", "admin.accounts.rename", "admin.accounts.changeLeagueId", "admin.accounts.change", "admin.controls.set", "admin.batches.create", "admin.batches.change", "admin.backups.create"]);

export function isAdminLocation(value) {
  try { const url = new URL(value); return url.origin === "https://robertvandermolen.github.io" && !url.username && !url.password && ["/game/admin/", "/game/admin", "/game/admin/index.html"].includes(url.pathname); }
  catch { return false; }
}
export function localDate(value) {
  const date = new Date(value);
  return value && Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat("en-US", { timeZone: ADMIN_TIME_ZONE, dateStyle: "medium", timeStyle: "short" }).format(date) : "Not recorded";
}
export function csvDocument(headers, rows) {
  const cell = value => { let text = String(value ?? ""); if (/^[\s\u0000-\u001f]*[-=+@]/.test(text) || /^[\t\r\n]/.test(text)) text = "'" + text; return '"' + text.replaceAll('"', '""') + '"'; };
  return "\uFEFF" + [headers, ...rows].map(row => row.map(cell).join(",")).join("\r\n") + "\r\n";
}
export function accountTargets(accounts) { return accounts.map(account => ({ gameId: account.gameId, expectedVersion: account.accountVersion, expectedRecordVersion: account.recordVersion })); }
export function chosenAccessCodes(text) {
  if (typeof text !== "string") throw new ApiError("VALIDATION", "Enter one access code per line.");
  const codes = text.split(/\r?\n/);
  // Permit a final line break after pasted lists, without changing any code.
  if (codes.at(-1) === "") codes.pop();
  if (!codes.length || codes.length > 30 || codes.some(code => code.length === 0)) throw new ApiError("VALIDATION", "Enter 1–30 nonempty codes, one per line.");
  if (new Set(codes).size !== codes.length) throw new ApiError("VALIDATION", "Use a different access code for each account.");
  return codes;
}
export function activityRequest(filters) {
  const result = Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== "" && value != null));
  const midnight = (day, next = false) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
    if (!match) throw new ApiError("VALIDATION", "Choose a valid activity date.");
    const target = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + (next ? 1 : 0));
    let guess = target;
    const formatter = new Intl.DateTimeFormat("en-US", { timeZone: ADMIN_TIME_ZONE, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric", hourCycle: "h23" });
    for (let i = 0; i < 3; i++) { const p = Object.fromEntries(formatter.formatToParts(new Date(guess)).map(part => [part.type, part.value])); guess += target - Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second); }
    return guess;
  };
  if (result.from) result.from = new Date(midnight(result.from)).toISOString();
  if (result.to) result.to = new Date(midnight(result.to, true) - 1).toISOString();
  return result;
}
export function filteredAccounts(accounts, { search = "", status = "", sport = "", batchId = "", boardReport = "", poll = "", sortKey = "gameId", direction = "asc" } = {}) {
  const needle = search.trim().toLocaleLowerCase("en-US");
  const collator = new Intl.Collator("en-US", { numeric: true, sensitivity: "base" });
  return accounts.filter(account => (!status || account.status === status) && (!sport || account.sport === sport) && (!batchId || account.batchId === batchId) &&
    (!poll || (poll === "confirmed" ? account.pollConfirmed : poll === "draft" ? account.pollDraft : !account.pollConfirmed)) &&
    (!boardReport || (boardReport === "confirmed" ? account.boardReportConfirmed : boardReport === "draft" ? account.boardReportDraft : !account.boardReportConfirmed)) &&
    (!needle || [account.leagueId || account.gameId, account.teamName, account.sport, account.batchId].some(value => String(value || "").toLocaleLowerCase("en-US").includes(needle))))
    .map((account, index) => ({ account, index })).sort((a, b) => {
      const first = sortKey === "gameId" ? a.account.leagueId || a.account.gameId : a.account[sortKey];
      const second = sortKey === "gameId" ? b.account.leagueId || b.account.gameId : b.account[sortKey];
      if (first == null || second == null) return first == null && second == null ? a.index - b.index : first == null ? 1 : -1;
      const order = typeof first === "number" && typeof second === "number" ? first - second : collator.compare(String(first), String(second));
      return order * (direction === "desc" ? -1 : 1) || a.index - b.index;
    }).map(item => item.account);
}

export function createAdminSession(endpoint, { transport = createApi(endpoint), now = Date.now } = {}) {
  let sessionToken = null, expiresAt = 0, busy = false, pending = null;
  const live = () => sessionToken && now() < expiresAt;
  function clear() { sessionToken = null; expiresAt = 0; pending = null; }
  function adopt(data) {
    if (typeof data.sessionToken !== "string" || data.sessionToken.length < 20 || !Number.isFinite(Date.parse(data.expiresAt)) || Date.parse(data.expiresAt) <= now()) throw new ApiError("TRANSPORT", "The instructor session could not be verified.");
    sessionToken = data.sessionToken; expiresAt = Date.parse(data.expiresAt); return data;
  }
  async function exclusive(operation) { if (busy) throw new ApiError("BUSY", "Wait for the current operation."); busy = true; try { return await operation(); } finally { busy = false; } }
  async function sendPending() {
    try { const result = await transport.send(pending); pending = null; return result; }
    catch (error) { if (["AUTH", "AUTH_EXPIRED", "SESSION_EXPIRED", "FORBIDDEN", "VALIDATION", "CONFLICT", "NOT_FOUND", "CONFIRMATION_REQUIRED", "CAPACITY"].includes(error.code)) pending = null; if (["AUTH", "AUTH_EXPIRED", "SESSION_EXPIRED", "FORBIDDEN"].includes(error.code)) clear(); throw error; }
  }
  return Object.freeze({
    get authenticated() { return !!live(); }, get busy() { return busy; }, get hasPending() { return !!pending; }, get expiresAt() { return expiresAt; },
    authInfo() { return exclusive(() => transport.send(transport.makeRequest("admin.auth.info"))); },
    googleStart(fields) { return exclusive(() => transport.send(transport.makeRequest("admin.auth.start", fields))); },
    googleFinish(fields) { return exclusive(async () => { clear(); return adopt(await transport.send(transport.makeRequest("admin.auth.finish", fields))); }); },
    verify() { return exclusive(async () => {
      if (!live()) { clear(); throw new ApiError("SESSION_EXPIRED", "Your instructor session expired. Sign in again."); }
      try {
        const data = await transport.send(transport.makeRequest("admin.auth.session", { sessionToken }));
        const deadline = Date.parse(data.expiresAt);
        if (!Number.isFinite(deadline) || deadline <= now() || deadline > expiresAt) throw new ApiError("TRANSPORT", "The instructor session could not be verified.");
        expiresAt = deadline;
        return data;
      } catch (error) { if (["AUTH", "AUTH_EXPIRED", "SESSION_EXPIRED", "FORBIDDEN"].includes(error.code)) clear(); throw error; }
    }); },
    call(action, fields = {}) { return exclusive(async () => {
      if (!ACTIONS.has(action) || action.startsWith("admin.auth.")) throw new ApiError("VALIDATION", "Unsupported instructor operation.");
      if (["action", "apiVersion", "requestId", "sessionToken", "adminToken"].some(key => Object.hasOwn(fields, key))) throw new ApiError("VALIDATION", "Instructor request metadata cannot be replaced.");
      if (!live()) { clear(); throw new ApiError("SESSION_EXPIRED", "Your instructor session expired. Sign in again."); }
      if (WRITES.has(action) && pending) throw new ApiError("PENDING", "Retry the unconfirmed operation before making another change.");
      const request = transport.makeRequest(action, { ...structuredClone(fields), sessionToken });
      if (WRITES.has(action)) { pending = request; return sendPending(); }
      try {
        const result = await transport.send(request);
        if (action === "admin.accounts.detail") {
          const league = result.record?.league;
          const progress = result.progress;
          // Validate these independently. A relocked student's record must
          // never inherit the instructor's poll, games or news.
          if (league?.poll) league.poll = validatePoll(league.poll, league.sportKey, league.season);
          if (progress?.poll) progress.poll = validatePoll(progress.poll, league?.sportKey, progress.season);
          if (league?.coach) league.coach = validateCoach(league.coach, league.sportKey, league.roster);
          if (progress?.coach) progress.coach = validateCoach(progress.coach, league.sportKey, league.roster);
          if (league?.gameDay) league.gameDay = validateGameDay(league.gameDay, league.poll, league.roster);
          if (progress?.gameDay) progress.gameDay = validateGameDay(progress.gameDay, progress.poll, league.roster);
          if (league?.offseason) league.offseason = validateOffseason(league.offseason, league);
          if (progress?.offseason) progress.offseason = validateOffseason(progress.offseason, league);
          if (league?.playoffs) league.playoffs = validatePlayoffs(league.playoffs, league.sportKey);
          if (progress?.playoffs) progress.playoffs = validatePlayoffs(progress.playoffs, league.sportKey);
        }
        return result;
      }
      catch (error) { if (["AUTH", "AUTH_EXPIRED", "SESSION_EXPIRED", "FORBIDDEN"].includes(error.code)) clear(); throw error; }
    }); },
    retry() { return exclusive(async () => { if (!live()) { clear(); throw new ApiError("SESSION_EXPIRED", "Sign in again to inspect the saved outcome."); } if (!pending) throw new ApiError("PENDING", "There is no unconfirmed operation."); return sendPending(); }); },
    logout() { return exclusive(async () => { const token = sessionToken; clear(); if (token) await transport.send(transport.makeRequest("admin.auth.logout", { sessionToken: token })); }); },
    clear,
  });
}

const GOOGLE_FLOW_KEY = "sm400-instructor-google-flow";
const GOOGLE_FLOW_MS = 5 * 60 * 1000;
const GOOGLE_INTERACTION_ERRORS = new Set(["login_required", "interaction_required", "consent_required", "account_selection_required"]);
export async function beginGoogleSignIn(session, { silent = false, switchAccount = false, cryptoApi = globalThis.crypto, storage = globalThis.sessionStorage, now = Date.now } = {}) {
  if (typeof silent !== "boolean" || typeof switchAccount !== "boolean" || silent && switchAccount) throw new ApiError("VALIDATION", "Choose a supported Google sign-in option.");
  const secret = () => btoa(String.fromCharCode(...cryptoApi.getRandomValues(new Uint8Array(32)))).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
  const verifier = secret(), state = secret();
  const bytes = new Uint8Array(await cryptoApi.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  const verifierHash = [...bytes].map(byte => byte.toString(16).padStart(2, "0")).join("");
  const result = await session.googleStart({ state, verifierHash, ...(silent ? { silent: true } : {}), ...(switchAccount ? { switchAccount: true } : {}) });
  const authorization = new URL(result.authorizationUrl);
  if (authorization.origin !== "https://accounts.google.com" || authorization.pathname !== "/o/oauth2/v2/auth" || authorization.username || authorization.password || authorization.hash ||
      authorization.searchParams.get("state") !== state || (silent && authorization.searchParams.get("prompt") !== "none") || (switchAccount && authorization.searchParams.get("prompt") !== "select_account") ||
      typeof result.challengeId !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(result.challengeId)) throw new ApiError("TRANSPORT", "Google sign-in could not be started safely.");
  storage.setItem(GOOGLE_FLOW_KEY, JSON.stringify({ verifier, state, challengeId: result.challengeId, silent, createdAt: now() }));
  return authorization.href;
}
export async function finishGoogleSignIn(session, pageUrl, { storage = globalThis.sessionStorage, clearUrl = () => {}, now = Date.now } = {}) {
  const page = new URL(pageUrl);
  if (!page.searchParams.has("code") && !page.searchParams.has("error")) {
    // Also discard an abandoned redirect when the browser returns with Back.
    try { storage.removeItem(GOOGLE_FLOW_KEY); } catch {}
    return false;
  }
  clearUrl();
  const raw = storage.getItem(GOOGLE_FLOW_KEY);
  storage.removeItem(GOOGLE_FLOW_KEY);
  let saved;
  try { saved = JSON.parse(raw); } catch { throw new ApiError("AUTH", "Google sign-in expired. Start again."); }
  if (!isAdminLocation(page.href) || !saved || page.searchParams.getAll("state").length !== 1 || page.searchParams.get("state") !== saved.state ||
      !/^[A-Za-z0-9_-]{43}$/.test(saved.verifier) || !/^[A-Za-z0-9_-]{43}$/.test(saved.challengeId) ||
      !Number.isFinite(saved.createdAt) || saved.createdAt > now() || now() - saved.createdAt >= GOOGLE_FLOW_MS) throw new ApiError("AUTH", "Google sign-in expired or did not match this browser. Start again.");
  if (page.searchParams.has("error")) {
    if (saved.silent === true && !page.searchParams.has("code") && page.searchParams.getAll("error").length === 1 && GOOGLE_INTERACTION_ERRORS.has(page.searchParams.get("error"))) return false;
    throw new ApiError("AUTH", "Google sign-in was not completed. Start again.");
  }
  if (page.searchParams.getAll("code").length !== 1 || !page.searchParams.get("code")) throw new ApiError("AUTH", "Google sign-in was not completed. Start again.");
  await session.googleFinish({ challengeId: saved.challengeId, verifier: saved.verifier, state: saved.state, code: page.searchParams.get("code") });
  return true;
}
