import { meeting1, reportSelection, selectedEvidence } from "./board-data.js?v=20261223-board";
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
export const DEFAULT_FEATURES = Object.freeze({ traditionalScouting: true, teamStats: false, advancedAnalytics: false, gameLog: false, recruiting: true, recruitingHistory: true, statisticalRates: false, playerComparisons: false, startingLineup: false, currentSeason: false, performanceAnalysis: false, playingTime: false, boardReports: false });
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

const statKeys = new Set("gp minutes fga fgm threePa threePm fta ftm points offensiveRebounds defensiveRebounds rebounds assists steals blocks turnovers ppg rpg apg fgPct goals shotsOnTarget shots saves goalsAllowed cleanSheets savePct sets attacks kills attackErrors hitPct aces serviceErrors digs soloBlocks blockAssists passAttempts passCompletions passYards passTd interceptionsThrown rushAttempts rushYards rushTd receptions receivingYards receivingTd tackles sacks interceptions sacksAllowed fgMade fgAttempts punts puntYards ab hits hr triples doubles rbi walks hbp sacFlies avg obp slg outs ip earnedRuns strikeouts era snaps plateAppearances runs hitsAllowed walksAllowed pointsAllowed extraPoints extraPointAttempts shotsFaced".split(" "));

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

function seasonStatistics(raw) {
  object(raw); const result = {};
  if (Object.keys(raw).length > 100) projectionError();
  for (const key of statKeys) if (raw[key] !== undefined) result[key] = finiteOrNull(raw[key]);
  return result;
}
function seasonAnalysis(value) {
  object(value);
  return { n: number(value.n, true), total: finiteOrNull(value.total), average: finiteOrNull(value.average), highest: finiteOrNull(value.highest),
    lowest: finiteOrNull(value.lowest), range: finiteOrNull(value.range), sampleSD: finiteOrNull(value.sampleSD),
    values: list(value.values, 5, finiteOrNull), opportunities: list(value.opportunities, 5, finiteOrNull), ...(value.rate == null ? {} : { rate: rateObservation(value.rate) }), ...(value.opportunityKey == null ? {} : { opportunityKey: text(value.opportunityKey, 100) }), ...(value.opportunityLabel == null ? {} : { opportunityLabel: text(value.opportunityLabel, 100) }) };
}
function seasonStatistic(value) {
  object(value);
  if (!['total', 'rate'].includes(value.kind) || typeof value.lowerIsBetter !== 'boolean') projectionError();
  return { id: text(value.id, 100), label: text(value.label, 150), positions: list(value.positions, 20, item => text(item, 20)),
    lowerIsBetter: value.lowerIsBetter, kind: value.kind, opportunityKey: value.opportunityKey == null ? null : text(value.opportunityKey, 80),
    opportunityLabel: text(value.opportunityLabel, 100), ...(value.formula == null ? {} : { formula: text(value.formula, 500) }) };
}
function seasonUsage(value) {
  object(value);
  if (!['more', 'same', 'less'].includes(value.direction)) projectionError();
  return { starterId: text(value.starterId, 100), reserveId: text(value.reserveId, 100), position: text(value.position, 20), unit: text(value.unit, 100),
    direction: value.direction, starterMultiplier: number(value.starterMultiplier), reserveMultiplier: number(value.reserveMultiplier), effectiveAfterGame: number(value.effectiveAfterGame, true) };
}
function seasonSnapshotPlayer(value) {
  object(value);
  return { id: text(value.id, 100), name: text(value.name, 150), position: text(value.position, 20), role: text(value.role, 100), analysis: seasonAnalysis(value.analysis),
    logs: list(value.logs, 5, log => { object(log); if (typeof log.participated !== 'boolean') projectionError(); return { gameId: text(log.gameId, 100), participated: log.participated, statistics: seasonStatistics(log.statistics) }; }) };
}
function seasonDecision(value) {
  object(value); if (!['more', 'same', 'less'].includes(value.adjustment) || typeof value.confirmed !== 'boolean') projectionError();
  const result = { starterId: text(value.starterId, 100), reserveId: text(value.reserveId, 100), statisticId: text(value.statisticId, 100),
    adjustment: value.adjustment, confirmed: value.confirmed, updatedAt: text(value.updatedAt, 80) };
  if (value.usageAdjustment != null) result.usageAdjustment = seasonUsage(value.usageAdjustment);
  if (value.snapshot != null) {
    object(value.snapshot); object(value.snapshot.comparison);
    result.snapshot = { starter: seasonSnapshotPlayer(value.snapshot.starter), reserve: seasonSnapshotPlayer(value.snapshot.reserve),
      statistic: seasonStatistic(value.snapshot.statistic), comparison: { starter: seasonAnalysis(value.snapshot.comparison.starter), reserve: seasonAnalysis(value.snapshot.comparison.reserve) } };
  }
  return result;
}
function seasonMedia(value, season) {
  object(value);
  if (value.version !== 1) projectionError();
  const teamIds = raw => list(raw, 5, id => { const parsed = text(id, 100); if (!season.teams.some(team => team.id === parsed)) projectionError(); return parsed; });
  const nullableText = (raw, limit = 100) => raw == null ? null : text(raw, limit);
  const result = { version: 1, editionLabel: text(value.editionLabel, 150),
    stories: list(value.stories, 80, story => {
      object(story); object(story.author); object(story.graphic);
      if (typeof story.involvesStudent !== 'boolean' || !/^#[0-9a-f]{6}$/i.test(story.author.color) ||
          !['score', 'matchup', 'player', 'streak', 'standings'].includes(story.graphic.type)) projectionError();
      const round = number(story.round, true);
      if (round < 1 || round > season.throughRound) projectionError();
      return { id: text(story.id, 100), eventId: text(story.eventId, 150), round, date: text(story.date, 100),
        category: text(story.category, 100), priority: number(story.priority), involvesStudent: story.involvesStudent,
        teamIds: teamIds(story.teamIds), teamId: nullableText(story.teamId), gameId: nullableText(story.gameId), playerId: nullableText(story.playerId),
        headline: text(story.headline, 500), summary: text(story.summary, 1000), post: text(story.post, 2000),
        author: { id: text(story.author.id, 80), name: text(story.author.name, 100), handle: text(story.author.handle, 100), color: story.author.color,
          initials: text(story.author.initials, 8), role: text(story.author.role, 150), ...(story.author.tagline == null ? {} : { tagline: text(story.author.tagline, 250) }) },
        graphic: { type: story.graphic.type, teamIds: teamIds(story.graphic.teamIds), playerId: nullableText(story.graphic.playerId),
          value: nullableText(story.graphic.value, 100), label: nullableText(story.graphic.label, 150),
          records: list(story.graphic.records, 5, record => { object(record); if (!season.teams.some(team => team.id === record.teamId)) projectionError();
            return { teamId: text(record.teamId, 100), wins: number(record.wins, true), losses: number(record.losses, true), draws: number(record.draws, true) }; }) } };
    }),
    featuredIds: list(value.featuredIds, 6, id => text(id, 100)),
    ticker: list(value.ticker, 80, item => { object(item); if (!['final', 'upcoming', 'story'].includes(item.type)) projectionError();
      return { id: text(item.id, 100), type: item.type, label: text(item.label, 1000), teamIds: teamIds(item.teamIds), gameId: nullableText(item.gameId), storyId: nullableText(item.storyId) }; }) };
  const publicPlayers = new Set(season.games.flatMap(game => game.boxScores.flatMap(box => box.players.map(player => player.playerId))));
  if (new Set(result.stories.map(story => story.id)).size !== result.stories.length || new Set(result.featuredIds).size !== result.featuredIds.length ||
      result.featuredIds.some(id => !result.stories.some(story => story.id === id)) ||
      result.stories.some(story => story.teamId && !season.teams.some(team => team.id === story.teamId) ||
        story.gameId && !season.games.some(game => game.id === story.gameId) || story.playerId && !publicPlayers.has(story.playerId) ||
        story.graphic.playerId && !publicPlayers.has(story.graphic.playerId)) ||
      result.ticker.some(item => item.gameId && !season.schedule.some(game => game.id === item.gameId && (item.type !== 'final' || game.status === 'final')) ||
        item.storyId && !result.stories.some(story => story.id === item.storyId))) projectionError();
  return result;
}

export function validateSeason(value) {
  object(value);
  if (value.schemaVersion !== 1 || value.engineVersion !== 1 || value.completedGames !== 5) projectionError();
  const boolean = value => { if (typeof value !== 'boolean') projectionError(); return value; };
  const gameBase = raw => { object(raw); return { id: text(raw.id, 100), round: number(raw.round, true), date: text(raw.date, 100), homeId: text(raw.homeId, 100), awayId: text(raw.awayId, 100) }; };
  const result = { schemaVersion: 1, engineVersion: 1, seasonLabel: text(value.seasonLabel, 100), completedGames: 5, throughRound: number(value.throughRound, true),
    teams: list(value.teams, 12, team => { object(team); if (!logoIds.includes(team.logoId) || !/^#[0-9a-f]{6}$/i.test(team.primaryColor) || team.secondaryColor != null && !/^#[0-9a-f]{6}$/i.test(team.secondaryColor)) projectionError(); return { id: text(team.id, 100), name: text(team.name, 150), logoId: team.logoId, primaryColor: team.primaryColor, ...(team.secondaryColor == null ? {} : { secondaryColor: team.secondaryColor }) }; }),
    standings: list(value.standings, 12, team => { object(team); return { teamId: text(team.teamId, 100), name: text(team.name, 150), played: number(team.played, true), wins: number(team.wins, true), losses: number(team.losses, true), draws: number(team.draws, true), points: number(team.points), for: number(team.for), against: number(team.against), rank: number(team.rank, true) }; }),
    schedule: list(value.schedule, 300, game => { if (!['final', 'scheduled'].includes(game.status)) projectionError(); return { ...gameBase(game), status: game.status, ...(game.status === 'final' ? { homeScore: number(game.homeScore, true), awayScore: number(game.awayScore, true) } : {}) }; }),
    games: list(value.games, 50, game => { object(game); const details = {}; if (game.details?.sets !== undefined) details.sets = list(game.details.sets, 5, set => Array.isArray(set) ? list(set, 2, item => number(item, true)) : { home: number(set.home, true), away: number(set.away, true) });
      if (game.details?.lineScore) { object(game.details.lineScore); details.lineScore = { home: list(game.details.lineScore.home, 30, finiteOrNull), away: list(game.details.lineScore.away, 30, finiteOrNull) }; }
      for (const key of ['regulationMinutes', 'overtimes', 'substitutions', 'quarters', 'regulationInnings', 'innings']) if (game.details?.[key] !== undefined) details[key] = number(game.details[key], true);
      for (const key of ['format', 'scoring']) if (game.details?.[key] !== undefined) details[key] = text(game.details[key], 300);
      if (game.details?.designatedHitter !== undefined) details.designatedHitter = boolean(game.details.designatedHitter);
      return { ...gameBase(game), homeScore: number(game.homeScore, true), awayScore: number(game.awayScore, true), details,
        boxScores: list(game.boxScores, 2, box => { object(box); return { teamId: text(box.teamId, 100), totals: seasonStatistics(box.totals), players: list(box.players, 80, player => { object(player); return { playerId: text(player.playerId, 100), name: text(player.name, 150), position: text(player.position, 20), starter: boolean(player.starter), participated: boolean(player.participated), stats: seasonStatistics(player.stats) }; }) }; }) }; }),
    players: list(value.players, 80, player => { object(player); object(player.analyses); const analyses = {}; if (Object.keys(player.analyses).length > 200) projectionError(); for (const [id, analysis] of Object.entries(player.analyses)) { if (!/^[a-zA-Z0-9_:-]{1,100}$/.test(id)) projectionError(); analyses[id] = seasonAnalysis(analysis); }
      return { id: text(player.id, 100), name: text(player.name, 150), position: text(player.position, 20), starter: boolean(player.starter), role: text(player.role, 100), analyses, totals: seasonStatistics(player.totals), logs: list(player.logs, 5, log => { object(log); return { gameId: text(log.gameId, 100), round: number(log.round, true), date: text(log.date, 100), opponentId: text(log.opponentId, 100), participated: boolean(log.participated), stats: seasonStatistics(log.stats) }; }) }; }),
    statistics: list(value.statistics, 200, seasonStatistic),
    pairs: list(value.pairs, 1000, pair => { object(pair); return { starterId: text(pair.starterId, 100), reserveId: text(pair.reserveId, 100), position: text(pair.position, 20), statisticIds: list(pair.statisticIds, 200, id => text(id, 100)), opportunityLabel: text(pair.opportunityLabel, 100) }; }),
    news: list(value.news, 100, story => { object(story); object(story.outlet); if (!/^#[a-f0-9]{6}$/i.test(story.outlet.color)) projectionError(); return { id: text(story.id, 100), outlet: { id: text(story.outlet.id, 80), name: text(story.outlet.name, 100), color: story.outlet.color, tagline: text(story.outlet.tagline, 250) }, date: text(story.date, 100), round: number(story.round, true), category: text(story.category, 100), headline: text(story.headline, 500), preview: text(story.preview, 1000), paragraphs: list(story.paragraphs, 20, paragraph => text(paragraph, 3000)), ...(story.gameId == null ? {} : { gameId: text(story.gameId, 100) }), ...(story.playerId == null ? {} : { playerId: text(story.playerId, 100) }), ...(story.teamId == null ? {} : { teamId: text(story.teamId, 100) }) }; }),
    decision: value.decision == null ? null : seasonDecision(value.decision), teamTotals: seasonStatistics(value.teamTotals) };
  if (!result.teams.some(team => team.id === 'student') || result.players.some(player => player.logs.length !== 5) || result.games.some(game => !result.teams.some(team => team.id === game.homeId) || !result.teams.some(team => team.id === game.awayId))) projectionError();
  if (value.media !== undefined) result.media = seasonMedia(value.media, result);
  return result;
}

// Board reports have their own narrow historical projection. Do not pass
// arbitrary league fields or server-only metadata through to the editor.
function boardEvidence(raw, sportKey) {
  object(raw); object(raw.team); object(raw.decision);
  const { team, decision } = raw;
  if (raw.sportKey !== sportKey || !logoIds.includes(team.logoId) || typeof team.primaryColor !== "string" ||
      typeof team.secondaryColor !== "string" || typeof raw.currency !== "string" || !/^#[0-9a-f]{6}$/i.test(team.primaryColor) ||
      !/^#[0-9a-f]{6}$/i.test(team.secondaryColor) || !/^[A-Z]{3}$/.test(raw.currency) ||
      !["more", "less", "same"].includes(decision.adjustment)) projectionError();
  function player(item) {
    object(item);
    return { id: text(item.id, 100), name: text(item.name, 150), position: text(item.position, 20) };
  }
  function recruit(item) {
    return { ...player(item), cost: finiteOrNull(item.cost), played: finiteOrNull(item.played),
      scheduled: finiteOrNull(item.scheduled), history: text(item.history, 500) };
  }
  function calculation(item) {
    object(item);
    return { numerator: finiteOrNull(item.numerator), denominator: finiteOrNull(item.denominator),
      value: finiteOrNull(item.value), display: text(item.display, 80), formula: text(item.formula, 500) };
  }
  function statistic(item) {
    object(item);
    if (typeof item.lowerIsBetter !== "boolean" || !["integer", "decimal1", "decimal2", "decimal3", "percent1"].includes(item.format)) projectionError();
    return { id: text(item.id, 100), label: text(item.label, 150), lowerIsBetter: item.lowerIsBetter,
      numeratorLabel: text(item.numeratorLabel, 150), opportunityLabel: text(item.opportunityLabel, 150),
      multiplier: number(item.multiplier), format: item.format };
  }
  function analysis(item) {
    object(item);
    const values = list(item.values, 5, finiteOrNull), opportunities = list(item.opportunities, 5, finiteOrNull);
    const participated = list(item.participated, 5, did => { if (typeof did !== "boolean") projectionError(); return did; });
    if (values.length !== 5 || opportunities.length !== 5 || participated.length !== 5 || item.n !== values.filter(Number.isFinite).length) projectionError();
    return { values, opportunities, participated, n: item.n, total: finiteOrNull(item.total), average: finiteOrNull(item.average),
      lowest: finiteOrNull(item.lowest), highest: finiteOrNull(item.highest), range: finiteOrNull(item.range),
      sampleSD: finiteOrNull(item.sampleSD), rate: item.rate == null ? null : calculation(item.rate) };
  }
  return {
    sportKey, sportLabel: text(raw.sportLabel, 100), seasonLabel: text(raw.seasonLabel, 100),
    team: { name: text(team.name, 180), logoId: team.logoId, primaryColor: team.primaryColor, secondaryColor: team.secondaryColor },
    currency: raw.currency, startingBudget: number(raw.startingBudget), record: seasonRecord(raw.record),
    recruits: list(raw.recruits, 15, item => ({
      ...recruit(item), positionLabel: text(item.positionLabel, 100), openings: number(item.openings, true),
      observedGames: finiteOrNull(item.observedGames), strength: text(item.strength, 500), concern: text(item.concern, 500),
      alternatives: list(item.alternatives, 15, recruit),
    })),
    lineups: list(raw.lineups, 3, item => {
      object(item);
      return { slotId: text(item.slotId, 100), label: text(item.label, 150), starter: player(item.starter),
        alternative: player(item.alternative), originalRateId: text(item.originalRateId, 100),
        rates: list(item.rates, 150, rate => ({ ...statistic(rate), statistic: text(rate.statistic, 150),
          denominatorLabel: text(rate.denominatorLabel, 150), starter: calculation(rate.starter), alternative: calculation(rate.alternative) })) };
    }),
    decision: { starter: player(decision.starter), reserve: player(decision.reserve), adjustment: decision.adjustment,
      originalStatisticId: text(decision.originalStatisticId, 100), statistics: list(decision.statistics, 200, item => {
        object(item);
        if (!["total", "rate"].includes(item.kind)) projectionError();
        return { ...statistic(item), kind: item.kind, starter: analysis(item.starter), reserve: analysis(item.reserve) };
      }) },
  };
}

function boardReportsProjection(value, sportKey) {
  const meeting = object(object(value).meeting1);
  function revision(raw, confirmed) {
    if (raw == null) return null;
    object(raw);
    const selection = reportSelection(raw.selection);
    if (!selection || !Number.isFinite(Date.parse(raw.updatedAt))) projectionError();
    const result = { selection, updatedAt: text(raw.updatedAt, 80), staleSections: list(raw.staleSections || [], 3, section => {
      if (!meeting1.sections.some(item => item.id === section)) projectionError();
      return section;
    }) };
    if (confirmed) {
      result.evidence = boardEvidence(raw.evidence, sportKey);
      if (!selectedEvidence(result.evidence, selection).complete) projectionError();
    }
    return result;
  }
  return { meeting1: { evidence: boardEvidence(meeting.evidence, sportKey),
    draft: revision(meeting.draft, false), confirmed: revision(meeting.confirmed, true) } };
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
  if (value.boardReports !== undefined) result.boardReports = boardReportsProjection(value.boardReports, value.sportKey);
  if (value.season !== undefined) result.season = value.season === null ? null : validateSeason(value.season);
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
      if (["recruiting", "recruitingHistory", "statisticalRates", "playerComparisons", "startingLineup", "currentSeason", "performanceAnalysis", "playingTime", "boardReports"].includes(key) && record.features[key] === undefined) continue;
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
  const progression = record.progression === undefined ? null : progressionProjection(record.progression);
  if (league?.boardReports && (!features.boardReports || !league.complete || !progression?.availableWeeks.week4 ||
      !progression.unlockedWeeks.week4 || !["week1", "week2", "week3"].every(key => progression.completedWeeks[key]))) projectionError();
  return {
    ...(record.weeks === undefined ? {} : { weeks }),
    ...(progression ? { progression } : {}),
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
    ensureSeason() {
      return exclusive(async () => {
        if (!accessCode || !record) throw new ApiError("AUTH", "Log in first.");
        if (pending) throw new ApiError("PENDING", "Resolve the pending save first.");
        if (record.features.currentSeason !== true || record.league?.complete !== true || !(record.progression?.completedWeeks?.week2 ?? (record.league?.lineup?.confirmed === true))) throw new ApiError("FEATURE_LOCKED", "This activity is currently locked.");
        if (record.league.season) return record;
        pending = api.makeRequest("student.league.seasonAdvance", { accessCode, expectedVersion: record.version });
        return confirmSave();
      });
    },
    savePlayingTime(decision, confirmed = false) {
      return exclusive(async () => {
        if (!accessCode || !record) throw new ApiError("AUTH", "Log in first.");
        if (pending) throw new ApiError("PENDING", "Resolve the pending save first.");
        if (!decision || typeof confirmed !== 'boolean' || !['more', 'same', 'less'].includes(decision.adjustment)) throw new ApiError("VALIDATION", "Choose a starter, reserve, supporting statistic and playing-time adjustment.");
        pending = api.makeRequest("student.league.playingTime", { accessCode,
          decision: { starterId: decision.starterId, reserveId: decision.reserveId, statisticId: decision.statisticId, adjustment: decision.adjustment },
          confirmed, expectedVersion: record.version });
        return confirmSave();
      });
    },
    saveBoardReport(meeting, edits, confirmed = false) {
      return exclusive(async () => {
        if (!accessCode || !record) throw new ApiError("AUTH", "Log in first.");
        if (pending) throw new ApiError("PENDING", "Resolve the pending save first.");
        const report = record.league?.boardReports?.meeting1;
        if (!record.features.boardReports || !report) throw new ApiError("FEATURE_LOCKED", "This activity is currently locked.");
        const selection = reportSelection(edits);
        if (meeting !== meeting1.id || !selection || typeof confirmed !== "boolean" || (confirmed && !selectedEvidence(report.evidence, selection).complete)) {
          throw new ApiError("VALIDATION", "Check your evidence selections before saving the report.");
        }
        pending = api.makeRequest("student.league.boardReport", { accessCode, meeting, selection, confirmed, expectedVersion: record.version });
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
