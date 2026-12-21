import { SPORT_IDS } from "./catalog.js?v=20261221-week2";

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
export const DEFAULT_FEATURES = Object.freeze({ traditionalScouting: true, teamStats: false, advancedAnalytics: false, gameLog: false, recruiting: true, recruitingHistory: true, statisticalRates: false, playerComparisons: false, startingLineup: false });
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

const statKeys = new Set("gp minutes fga fgm threePa threePm fta ftm points offensiveRebounds defensiveRebounds rebounds assists steals blocks turnovers ppg rpg apg fgPct goals shotsOnTarget shots saves goalsAllowed cleanSheets savePct sets attacks kills attackErrors hitPct aces serviceErrors digs soloBlocks blockAssists passAttempts passCompletions passYards passTd interceptionsThrown rushAttempts rushYards rushTd receptions receivingYards receivingTd tackles sacks interceptions sacksAllowed fgMade fgAttempts punts puntYards ab hits hr triples doubles rbi walks hbp sacFlies avg obp slg outs ip earnedRuns strikeouts era".split(" "));

function projectionError() { throw new ApiError("TRANSPORT", "The server returned an invalid recruiting league.", { uncertain: true }); }
function object(value) { if (!value || typeof value !== "object" || Array.isArray(value)) projectionError(); return value; }
function text(value, max = 2000) { if (typeof value !== "string" || value.length > max) projectionError(); return value; }
function number(value, integer = false) { if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || (integer && !Number.isSafeInteger(value))) projectionError(); return value; }
function list(value, max, map) { if (!Array.isArray(value) || value.length > max) projectionError(); return value.map(map); }
function weekProjection(value) {
  object(value);
  const result = {};
  for (let week = 1; week <= 16; week++) {
    const key = "week" + week;
    if (typeof value[key] !== "boolean") projectionError();
    result[key] = value[key];
  }
  return result;
}
function progressionProjection(value) {
  object(value);
  if (!(value.currentWeek === null || typeof value.currentWeek === "string" && /^week(?:[1-9]|1[0-6])$/.test(value.currentWeek)) || typeof value.behind !== "boolean") projectionError();
  return { unlockedWeeks: weekProjection(value.unlockedWeeks), availableWeeks: weekProjection(value.availableWeeks),
    completedWeeks: weekProjection(value.completedWeeks), currentWeek: value.currentWeek, behind: value.behind };
}
function seasonRecord(value, withLabel = false) {
  object(value);
  const result = { wins: number(value.wins, true), losses: number(value.losses, true) };
  if (value.draws !== undefined) result.draws = number(value.draws, true);
  if (withLabel) result.seasonLabel = text(value.seasonLabel, 100);
  return result;
}
function teamProjection(value) {
  object(value);
  if (!logoIds.includes(value.logoId) || !/^#[0-9a-f]{6}$/i.test(value.primaryColor) || !/^#[0-9a-f]{6}$/i.test(value.secondaryColor)) projectionError();
  return { name: text(value.name, 150), homeCity: text(value.homeCity, 48), nickname: text(value.nickname, 32),
    logoId: value.logoId, primaryColor: value.primaryColor, secondaryColor: value.secondaryColor };
}
function finiteOrNull(value) {
  if (value === null) return null;
  if (typeof value !== "number" || !Number.isFinite(value)) projectionError();
  return value;
}
function rateObservation(value) {
  object(value);
  const statistics = {};
  if (value.statistics !== undefined) {
    object(value.statistics);
    for (const [key, observation] of Object.entries(value.statistics)) {
      if (statKeys.has(key)) statistics[key] = finiteOrNull(observation);
    }
  }
  return { statistics, value: finiteOrNull(value.value), numerator: finiteOrNull(value.numerator), denominator: finiteOrNull(value.denominator),
    multiplier: number(value.multiplier), display: text(value.display, 80), formula: text(value.formula, 400) };
}
function decisionObservation(value) {
  object(value);
  return { id: text(value.id, 100), name: text(value.name, 150), position: text(value.position, 20), ...rateObservation(value) };
}
function lineupProjection(value) {
  object(value);
  if (typeof value.confirmed !== "boolean") projectionError();
  return { confirmed: value.confirmed, unfilledSlotIds: value.unfilledSlotIds === undefined ? [] : list(value.unfilledSlotIds, 40, item => text(item, 80)), updatedAt: value.updatedAt == null ? null : text(value.updatedAt, 80),
    decisions: list(value.decisions, 3, item => {
      object(item);
      return { slotId: text(item.slotId, 80), starterId: text(item.starterId, 100), alternativeId: text(item.alternativeId, 100), rateId: text(item.rateId, 100), rateLabel: text(item.rateLabel, 150),
        starter: decisionObservation(item.starter), alternative: decisionObservation(item.alternative), recordedAt: item.recordedAt == null ? null : text(item.recordedAt, 80) };
    }),
    assignments: list(value.assignments, 40, item => {
      object(item); if (!["student", "automatic"].includes(item.source)) projectionError();
      return { slotId: text(item.slotId, 80), playerId: item.playerId == null ? null : text(item.playerId, 100), source: item.source };
    }) };
}
function playerProjection(value, candidate = false) {
  object(value); object(value.stats); object(value.report); object(value.report.availability);
  const stats = {};
  for (const key of statKeys) {
    if (value.stats[key] === undefined) continue;
    if (key === "ip") { if (!/^\d+\.[012]$/.test(value.stats[key])) projectionError(); stats[key] = value.stats[key]; }
    else stats[key] = value.stats[key] === null ? null : key === "hitPct" ? finiteOrNull(value.stats[key]) : number(value.stats[key]);
  }
  if (!Number.isSafeInteger(stats.gp)) projectionError();
  if (!(value.portraitId === null || (typeof value.portraitId === "string" && /^(?:mb|wb|ms|ws|mv|wv|fb)\d{2,3}$/.test(value.portraitId)))) projectionError();
  const report = value.report;
  const result = { id: text(value.id, 100), name: text(value.name, 150), position: text(value.position, 20), positionLabel: text(value.positionLabel, 100),
    number: text(value.number, 3), age: number(value.age, true), heightIn: number(value.heightIn), weightLb: number(value.weightLb),
    experience: number(value.experience, true), salary: number(value.salary, true), contractYears: number(value.contractYears, true),
    team: teamProjection(value.team), stats, portraitId: value.portraitId,
    report: { strengths: list(report.strengths, 20, item => text(item)), concerns: list(report.concerns, 20, item => text(item)),
      coach: text(report.coach), availability: { played: number(report.availability.played, true), total: number(report.availability.total, true), note: text(report.availability.note) },
      observedGames: number(report.observedGames, true), interviews: list(report.interviews, 10, item => {
        object(item); return { id: text(item.id, 100), question: text(item.question), answer: text(item.answer) };
      }) } };
  if (value.rateValues !== undefined) {
    object(value.rateValues);
    result.rateValues = {};
    const entries = Object.entries(value.rateValues);
    if (entries.length > 250) projectionError();
    for (const [id, observation] of entries) {
      if (!/^[a-zA-Z0-9_:-]{1,100}$/.test(id)) projectionError();
      result.rateValues[id] = rateObservation(observation);
    }
  }
  if (candidate) {
    if (typeof value.recruitable !== "boolean" || !(value.signingBlockReason === null || typeof value.signingBlockReason === "string")) projectionError();
    result.recruitable = value.recruitable;
    result.signingBlockReason = value.signingBlockReason === null ? null : text(value.signingBlockReason);
  }
  return result;
}

export function validateLeague(value) {
  object(value); object(value.config);
  const sports = ["mens-basketball", "womens-basketball", "mens-soccer", "womens-soccer", "mens-volleyball", "womens-volleyball", "football", "baseball", "softball"];
  if (!sports.includes(value.sportKey) || typeof value.complete !== "boolean" ||
      typeof value.config.currency !== "string" || !/^[A-Z]{3}$/.test(value.config.currency)) projectionError();
  const rawCurrencyLabel = text(value.config.currencyLabel, 32);
  const currencyLabel = rawCurrencyLabel.trim();
  if (!currencyLabel || /[\u0000-\u001F\u007F]/.test(rawCurrencyLabel)) projectionError();
  const columns = raw => list(raw, 40, item => {
    object(item); if (!statKeys.has(item.key)) projectionError();
    const result = { key: item.key, label: text(item.label, 60) };
    if (item.format !== undefined) {
      if (!["decimal1", "decimal2", "decimal3", "percent1"].includes(item.format)) projectionError();
      result.format = item.format;
    }
    return result;
  });
  const result = { sportKey: value.sportKey, sportLabel: text(value.sportLabel, 100), leagueId: text(value.leagueId, 100), seasonLabel: text(value.seasonLabel, 100),
    lastSeasonRecord: seasonRecord(value.lastSeasonRecord), roster: list(value.roster, 80, item => playerProjection(item)),
    candidates: list(value.candidates, 15, item => playerProjection(item, true)),
    openings: list(value.openings, 20, item => { object(item); return { position: text(item.position, 20), label: text(item.label, 100), count: number(item.count, true) }; }),
    totalSpots: number(value.totalSpots, true), budget: number(value.budget, true), startingBudget: number(value.startingBudget, true), payroll: number(value.payroll, true),
    shortlistIds: list(value.shortlistIds, 15, item => text(item, 100)), complete: value.complete,
    opponents: list(value.opponents, 8, item => { object(item); return { id: text(item.id, 100), team: teamProjection(item.team),
      lastSeasonRecord: seasonRecord(item.lastSeasonRecord), rosterCount: number(item.rosterCount, true) }; }),
    history: list(value.history, 10, item => seasonRecord(item, true)),
    config: { currency: value.config.currency, currencyLabel, rosterColumns: columns(value.config.rosterColumns), statColumns: columns(value.config.statColumns),
      positions: list(value.config.positions, 20, item => { object(item); return { position: text(item.position, 20), label: text(item.label, 100), total: number(item.total, true) }; }) } };
  if (value.rates !== undefined) result.rates = list(value.rates, 250, item => {
    object(item);
    if (!["decimal1", "decimal2", "decimal3", "percent1"].includes(item.format)) projectionError();
    return { id: text(item.id, 100), label: text(item.label, 100), statistic: text(item.statistic, 100), denominatorLabel: text(item.denominatorLabel, 100),
      multiplier: number(item.multiplier), format: item.format, positions: list(item.positions, 20, item => text(item, 20)) };
  });
  if (value.lineupConfig !== undefined && value.lineupConfig !== null) {
    object(value.lineupConfig);
    result.lineupConfig = { label: text(value.lineupConfig.label, 150), slots: list(value.lineupConfig.slots, 40, item => {
      object(item); return { id: text(item.id, 80), label: text(item.label, 100), positions: list(item.positions, 20, item => text(item, 20)) };
    }) };
  }
  if (value.lineup !== undefined && value.lineup !== null) result.lineup = lineupProjection(value.lineup);
  if (value.recruitingHistory !== undefined) result.recruitingHistory = list(value.recruitingHistory, 30, item => {
    object(item); if (!["signed", "shortlisted", "available"].includes(item.status) || typeof item.interviewHistoryAvailable !== "boolean") projectionError();
    const entry = { player: playerProjection(item.player), status: item.status, cost: item.cost == null ? null : number(item.cost),
      signedAt: item.signedAt == null ? null : text(item.signedAt, 80), interviewHistoryAvailable: item.interviewHistoryAvailable,
      considered: item.considered === true, historyCoverage: item.historyCoverage === undefined ? "Historical activity unavailable" : text(item.historyCoverage, 200),
      interviews: item.interviews === undefined ? [] : list(item.interviews, 50, interview => { object(interview); return { questionId: text(interview.questionId, 100), recordedAt: text(interview.recordedAt, 80) }; }) };
    if (item.interviewIds !== undefined) entry.interviewIds = list(item.interviewIds, 10, item => text(item, 100));
    return entry;
  });
  if (result.roster.length > result.totalSpots || result.budget > result.startingBudget || result.complete !== (result.roster.length === result.totalSpots) ||
      result.shortlistIds.some(id => !result.candidates.some(p => p.id === id))) projectionError();
  return result;
}

export function validateRecord(record) {
  if (!record || typeof record !== "object" || Array.isArray(record) ||
      !/^league-[0-9]{3}$/.test(record.gameId) ||
      !(record.sport === null || SPORT_IDS.includes(record.sport)) ||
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
    if (typeof org.organizationId !== "string" || !org.organizationId || !SPORT_IDS.includes(org.sport) ||
        org.sport !== record.sport || org.creationStatus !== "created" || !Number.isFinite(Date.parse(org.createdAt))) {
      throw new ApiError("TRANSPORT", "The server returned an invalid organization.", { uncertain: true });
    }
    organization = { ...branding, organizationId: org.organizationId, sport: org.sport, creationStatus: "created", createdAt: org.createdAt };
  }
  const stage = record.stage || (organization ? "team-home" : record.sport ? "team-creation" : "sport-selection");
  if (!["sport-selection", "team-creation", "team-home"].includes(stage) || (stage === "team-home") !== !!organization) {
    throw new ApiError("TRANSPORT", "The server returned an invalid onboarding stage.", { uncertain: true });
  }
  if (record.saveSchemaVersion !== undefined && ![1, 2, 3, 4].includes(record.saveSchemaVersion)) {
    throw new ApiError("TRANSPORT", "The server returned an unsupported save schema.", { uncertain: true });
  }
  const features = { ...DEFAULT_FEATURES };
  if (record.features != null) {
    for (const key of Object.keys(features)) {
      if (["recruiting", "recruitingHistory", "statisticalRates", "playerComparisons", "startingLineup"].includes(key) && record.features[key] === undefined) continue;
      if (typeof record.features[key] !== "boolean" || (key === "traditionalScouting" && record.features[key] !== true)) {
        throw new ApiError("TRANSPORT", "The server returned invalid feature settings.", { uncertain: true });
      }
      features[key] = record.features[key];
    }
  }
  if (record.league != null && !organization) throw new ApiError("TRANSPORT", "A league requires a created team.", { uncertain: true });
  const league = record.league == null ? null : validateLeague(record.league);
  const expectedSportKeys = { basketball: ["womens-basketball", "mens-basketball"], soccer: ["womens-soccer", "mens-soccer"], volleyball: ["womens-volleyball", "mens-volleyball"] }[record.sport] || [record.sport];
  if (league && !expectedSportKeys.includes(league.sportKey)) projectionError();
  const weeks = record.weeks === undefined ? null : weekProjection(record.weeks);
  return {
    ...(record.weeks === undefined ? {} : { weeks }),
    ...(record.progression === undefined ? {} : { progression: progressionProjection(record.progression) }),
    gameId: record.gameId,
    sport: record.sport,
    version: record.version,
    updatedAt: record.updatedAt,
    saveSchemaVersion: record.saveSchemaVersion || 2,
    stage,
    teamDraft,
    organization,
    league,
    features,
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
      if (["CONFLICT", "VALIDATION", "AUTH", "FINALIZED", "ALREADY_CREATED", "TEAM_REQUIRED", "LEAGUE_REQUIRED", "ALREADY_SIGNED", "ROSTER_FULL", "NO_OPENING", "INSUFFICIENT_FUNDS", "NO_VALID_COMPLETION", "FEATURE_LOCKED"].includes(error.code)) {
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
        if (typeof code !== "string" || code.length === 0) {
          throw new ApiError("AUTH", "Enter the complete access code supplied by your instructor.");
        }
        const data = await api.send(api.makeRequest("student.login", { accessCode: code }));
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
        if (!SPORT_IDS.includes(sport)) throw new ApiError("VALIDATION", "Select a supported sport.");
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
    ensureLeague() {
      return exclusive(async () => {
        if (!accessCode || !record) throw new ApiError("AUTH", "Log in first.");
        if (pending) throw new ApiError("PENDING", "Resolve the pending save first.");
        if (!record.organization) throw new ApiError("TEAM_REQUIRED", "Create your team first.");
        if (record.league) return record;
        pending = api.makeRequest("student.league.initialize", { accessCode, expectedVersion: record.version });
        return confirmSave();
      });
    },
    shortlist(playerId, selected) {
      return exclusive(async () => {
        if (!accessCode || !record) throw new ApiError("AUTH", "Log in first.");
        if (pending) throw new ApiError("PENDING", "Resolve the pending save first.");
        if (typeof playerId !== "string" || typeof selected !== "boolean") throw new ApiError("VALIDATION", "Choose a player and shortlist selection.");
        pending = api.makeRequest("student.league.shortlist", { accessCode, playerId, selected, expectedVersion: record.version });
        return confirmSave();
      });
    },
    sign(playerId) {
      return exclusive(async () => {
        if (!accessCode || !record) throw new ApiError("AUTH", "Log in first.");
        if (pending) throw new ApiError("PENDING", "Resolve the pending save first.");
        if (typeof playerId !== "string") throw new ApiError("VALIDATION", "Choose a player.");
        pending = api.makeRequest("student.league.sign", { accessCode, playerId, expectedVersion: record.version });
        return confirmSave();
      });
    },
    saveLineup(decisions, confirmed = false) {
      return exclusive(async () => {
        if (!accessCode || !record) throw new ApiError("AUTH", "Log in first.");
        if (pending) throw new ApiError("PENDING", "Resolve the pending save first.");
        if (!Array.isArray(decisions) || decisions.length > 3 || typeof confirmed !== "boolean") throw new ApiError("VALIDATION", "Choose up to three starting decisions.");
        pending = api.makeRequest("student.league.lineup", { accessCode,
          decisions: decisions.map(({ slotId, starterId, alternativeId, rateId }) => ({ slotId, starterId, alternativeId, rateId })),
          confirmed, expectedVersion: record.version });
        return confirmSave();
      });
    },
    recordInterview(playerId, questionId) {
      return exclusive(async () => {
        if (!accessCode || !record) throw new ApiError("AUTH", "Log in first.");
        if (pending) throw new ApiError("PENDING", "Resolve the pending save first.");
        pending = api.makeRequest("student.league.interview", { accessCode, playerId, questionId, expectedVersion: record.version });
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
      // The access code exists only in memory. Clearing it must not depend on
      // the optional logout activity request succeeding or the page staying open.
      if (accessCode) {
        const request = api.makeRequest("student.logout", { accessCode });
        Promise.resolve().then(() => api.send(request)).catch(() => {});
      }
      accessCode = null;
      record = null;
      pending = null;
    },
  });
}
