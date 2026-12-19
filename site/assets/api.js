export const SPORTS = Object.freeze([
  "basketball", "soccer", "volleyball", "baseball", "softball", "football",
]);

export class ApiError extends Error {
  constructor(code, message, { retryable = false, uncertain = false } = {}) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.retryable = retryable;
    this.uncertain = uncertain;
  }
}

export function validateApiUrl(value) {
  if (typeof value !== "string" || !value) {
    throw new ApiError("NOT_CONFIGURED", "The Google backend has not been configured yet.");
  }
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new ApiError("NOT_CONFIGURED", "The backend URL is invalid.");
  }
  if (url.origin !== "https://script.google.com" ||
      !/^\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url.pathname) ||
      url.search || url.hash || url.username || url.password) {
    throw new ApiError("NOT_CONFIGURED", "Use the anonymous Google Apps Script deployment's /exec URL.");
  }
  return url.href;
}

export const DEFAULT_BRANDING = Object.freeze({ homeCity: "", nickname: "", primaryColor: "#0D2C6C", secondaryColor: "#61AEE1", logoId: "mustangs" });
const logoIds = ["foxes", "comets", "summit", "tempest", "wings", "breakers", "royals", "pilots", "mustangs", "anchors", "guardians", "inferno"];

export function validateBranding(value, final = false) {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      typeof value.homeCity !== "string" || Array.from(value.homeCity).length > 48 ||
      typeof value.nickname !== "string" || Array.from(value.nickname).length > 32 ||
      (final && (!value.homeCity.trim() || !value.nickname.trim())) ||
      !/^#[0-9a-f]{6}$/i.test(value.primaryColor) || !/^#[0-9a-f]{6}$/i.test(value.secondaryColor) ||
      !logoIds.includes(value.logoId)) {
    throw new ApiError("TRANSPORT", "The server returned invalid team branding.", { uncertain: true });
  }
  return { homeCity: value.homeCity, nickname: value.nickname, primaryColor: value.primaryColor.toUpperCase(), secondaryColor: value.secondaryColor.toUpperCase(), logoId: value.logoId };
}

export function validateRecord(record) {
  if (!record || typeof record !== "object" || Array.isArray(record) ||
      !/^league-[0-9]{3}$/.test(record.gameId) ||
      !(record.sport === null || SPORTS.includes(record.sport)) ||
      !Number.isSafeInteger(record.version) || record.version < 0 ||
      typeof record.updatedAt !== "string" || !Number.isFinite(Date.parse(record.updatedAt))) {
    throw new ApiError("TRANSPORT", "The backend returned an invalid record.", { uncertain: true });
  }
  // Explicitly copy the student-visible fields; never render arbitrary server data.
  const teamDraft = validateBranding(record.teamDraft || DEFAULT_BRANDING);
  let organization = null;
  if (record.organization != null) {
    const org = record.organization;
    const branding = validateBranding(org, true);
    if (typeof org.organizationId !== "string" || !org.organizationId || !SPORTS.includes(org.sport) ||
        org.sport !== record.sport || org.creationStatus !== "created" || !Number.isFinite(Date.parse(org.createdAt))) {
      throw new ApiError("TRANSPORT", "The server returned an invalid organization.", { uncertain: true });
    }
    organization = { ...branding, organizationId: org.organizationId, sport: org.sport, creationStatus: "created", createdAt: org.createdAt };
  }
  const stage = record.stage || (organization ? "team-home" : record.sport ? "team-creation" : "sport-selection");
  if (!["sport-selection", "team-creation", "team-home"].includes(stage) || (stage === "team-home") !== !!organization) {
    throw new ApiError("TRANSPORT", "The server returned an invalid onboarding stage.", { uncertain: true });
  }
  return {
    gameId: record.gameId,
    sport: record.sport,
    version: record.version,
    updatedAt: record.updatedAt,
    saveSchemaVersion: record.saveSchemaVersion || 2,
    stage,
    teamDraft,
    organization,
  };
}

export function createApi(apiUrl, {
  fetchFn = globalThis.fetch.bind(globalThis),
  newId = () => globalThis.crypto.randomUUID(),
  timeoutMs = 30000,
} = {}) {
  const endpoint = validateApiUrl(apiUrl);

  function makeRequest(action, fields = {}) {
    return Object.freeze({ apiVersion: 1, action, requestId: newId(), ...fields });
  }

  async function send(request) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchFn(endpoint, {
        method: "POST",
        mode: "cors",
        credentials: "omit",
        redirect: "follow",
        cache: "no-store",
        headers: { "Content-Type": "text/plain;charset=UTF-8" },
        body: JSON.stringify(request),
        signal: controller.signal,
      });
      if (!response.ok || response.type === "opaque") {
        throw new Error("Unreadable HTTP response");
      }
      const envelope = await response.json();
      if (!envelope || envelope.apiVersion !== 1 ||
          envelope.requestId !== request.requestId || typeof envelope.ok !== "boolean") {
        throw new Error("Invalid response envelope");
      }
      if (!envelope.ok) {
        if (!envelope.error || typeof envelope.error.code !== "string") {
          throw new Error("Invalid error envelope");
        }
        throw new ApiError(envelope.error.code,
          typeof envelope.error.message === "string" ? envelope.error.message : "The request was rejected.",
          { retryable: envelope.error.retryable === true });
      }
      if (!envelope.data || typeof envelope.data !== "object") {
        throw new Error("Invalid success envelope");
      }
      return envelope.data;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError("TRANSPORT",
        "Could not read a response from Google. Check the connection and deployment permissions.",
        { retryable: true, uncertain: true });
    } finally {
      clearTimeout(timeout);
    }
  }

  return Object.freeze({ makeRequest, send });
}

// Credentials and pending requests live in this object only, never browser storage.
export function createSession(api) {
  let accessCode = null;
  let record = null;
  let pending = null;
  let busy = false;

  async function exclusive(operation) {
    if (busy) throw new ApiError("BUSY", "A request is already in progress.");
    busy = true;
    try { return await operation(); } finally { busy = false; }
  }

  async function confirmSave() {
    try {
      const data = await api.send(pending);
      const confirmed = validateRecord(data.record);
      if (confirmed.gameId !== record.gameId) {
        throw new ApiError("TRANSPORT", "The returned record does not match this session.", { uncertain: true });
      }
      record = confirmed;
      pending = null;
      return record;
    } catch (error) {
      // An unreadable response or server failure can follow a committed write.
      // Preserve exactly the same request until it is confirmed or explicitly reloaded.
      if (["CONFLICT", "VALIDATION", "AUTH", "FINALIZED", "ALREADY_CREATED"].includes(error.code)) {
        pending = null;
      }
      throw error;
    }
  }

  return Object.freeze({
    get record() { return record && structuredClone(record); },
    get hasPendingSave() { return pending !== null; },
    get busy() { return busy; },
    login(code) {
      return exclusive(async () => {
        if (!/^[A-Za-z0-9_-]{43}$/.test(code)) {
          throw new ApiError("AUTH", "Enter the complete access code supplied by your instructor.");
        }
        const data = await api.send(api.makeRequest("student.get", { accessCode: code }));
        const loaded = validateRecord(data.record);
        accessCode = code;
        record = loaded;
        pending = null;
        return record;
      });
    },
    save(sport) {
      return exclusive(async () => {
        if (!accessCode || !record) throw new ApiError("AUTH", "Log in first.");
        if (pending) throw new ApiError("PENDING", "Retry or reload the unresolved save first.");
        if (!SPORTS.includes(sport)) throw new ApiError("VALIDATION", "Select a supported sport.");
        pending = api.makeRequest("student.save", {
          accessCode, sport, expectedVersion: record.version,
        });
        return confirmSave();
      });
    },
    saveDraft(sport, branding) {
      return exclusive(async () => {
        if (!accessCode || !record) throw new ApiError("AUTH", "Log in first.");
        if (pending) throw new ApiError("PENDING", "Resolve the pending save first.");
        pending = api.makeRequest("student.draft", { accessCode, sport, branding: { ...branding }, expectedVersion: record.version });
        return confirmSave();
      });
    },
    createTeam(sport, branding) {
      return exclusive(async () => {
        if (!accessCode || !record) throw new ApiError("AUTH", "Log in first.");
        if (pending) throw new ApiError("PENDING", "Resolve the pending save first.");
        pending = api.makeRequest("student.createTeam", { accessCode, sport, branding: { ...branding }, expectedVersion: record.version });
        return confirmSave();
      });
    },
    retry() {
      return exclusive(async () => {
        if (!pending) throw new ApiError("PENDING", "There is no unresolved save.");
        return confirmSave();
      });
    },
    refresh() {
      return exclusive(async () => {
        if (!accessCode || !record) throw new ApiError("AUTH", "Log in first.");
        const data = await api.send(api.makeRequest("student.get", { accessCode }));
        const loaded = validateRecord(data.record);
        if (loaded.gameId !== record.gameId) {
          throw new ApiError("TRANSPORT", "The returned record does not match this session.", { uncertain: true });
        }
        record = loaded;
        pending = null;
        return record;
      });
    },
    logout() {
      if (busy) throw new ApiError("BUSY", "Wait for the current request to finish.");
      accessCode = null;
      record = null;
      pending = null;
    },
  });
}
