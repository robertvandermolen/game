import {} from "./bracket.js?v=20261228-playoffs";
import {} from "./training-math.js?v=20261228-training";
import {} from "./ticket-math.js?v=20261227-seats";
import {} from "./meeting-data.js?v=20261228-offseason";
import {} from "./rankings.js?v=20261225-experts";
import { meeting1, reportSelection, selectedEvidence } from "./board-data.js?v=20261223-board";
import { SPORT_IDS } from "./catalog.js?v=20261221-week2";
import portraits from "./portraits/catalog.mjs?v=20261225-analytics";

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
export const DEFAULT_FEATURES = Object.freeze({ traditionalScouting: true, teamStats: false, advancedAnalytics: false, gameLog: false, recruiting: true, recruitingHistory: true, statisticalRates: false, playerComparisons: false, startingLineup: false, currentSeason: false, performanceAnalysis: false, playingTime: false, boardReports: false, coachesPoll: false, gameDay: false, coach: false, boardFollowUp: false, practiceFacility: false, gamePlan: false, ticketOffice: false, boardThird: false, trainingRoom: false, playoffs: false, offseason: false, boardFinal: false });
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

const statKeys = new Set("gp minutes fga fgm threePa threePm fta ftm points offensiveRebounds defensiveRebounds rebounds assists steals blocks turnovers ppg rpg apg fgPct goals shotsOnTarget shots saves goalsAllowed cleanSheets savePct sets attacks kills attackErrors hitPct aces serviceErrors digs soloBlocks blockAssists passAttempts passCompletions passYards passTd interceptionsThrown rushAttempts rushYards rushTd receptions receivingYards receivingTd tackles sacks interceptions sacksAllowed fgMade fgAttempts punts puntYards ab hits hr triples doubles rbi walks hbp sacFlies avg obp slg outs ip earnedRuns strikeouts era snaps plateAppearances runs hitsAllowed walksAllowed pointsAllowed extraPoints extraPointAttempts sacHits shotsFaced tacklesWon keyPasses clearances receptionErrors targets passBlockSnaps inside20 battingStrikeouts caughtStealing errors putouts fieldingAssists stealsAllowed runnersCaught battersFaced unearnedRuns fouls travels doubleDribbles charges shotClockViolations outOfBounds heldBalls ballHandlingErrors netViolations rotationFaults footFaults serves ownGoals yellowCards redCards offsides corners blockedShots fumbles puntReturns puntReturnYards kickReturns kickReturnYards returnYards defensiveTd recoveries blockedKicks safeties defensiveTries kickoffs penalties penaltyYards pitches wildPitches passedBalls".split(" "));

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
// OPS adds two independently pooled fractions. Retain both samples.
function fractions(value) {
  if (value.components == null) return {};
  const components = list(value.components, 2, part => {
    object(part);
    return { numerator: finiteOrNull(part.numerator), denominator: finiteOrNull(part.denominator) };
  });
  if (components.length !== 2) projectionError();
  return { components };
}
function opsSamples(value) {
  return value.atBats == null ? {} : { atBats: list(value.atBats, 5, finiteOrNull) };
}
function rateMetadata(rate) {
  const result = {};
  if (rate.formula != null) result.formula = text(rate.formula, 500);
  if (typeof rate.lowerIsBetter === "boolean") result.lowerIsBetter = rate.lowerIsBetter;
  for (const field of ["numeratorTerms", "denominatorTerms", "secondNumeratorTerms", "secondDenominatorTerms"]) {
    if (!rate[field]) continue;
    result[field] = list(rate[field], 12, term => {
      if (!statKeys.has(object(term).key) || !Number.isFinite(term.factor)) projectionError();
      return { key: term.key, factor: term.factor };
    });
  }
  return result;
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
  return { ...fractions(value), statistics, value: finiteOrNull(value.value), numerator: finiteOrNull(value.numerator), denominator: finiteOrNull(value.denominator),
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
// A shortlist, the original pool and any report alternatives all draw on
// the same bounded class (up to 25 prospects in current football leagues).
const MAX_RECRUITS = 30;
function openingProjection(value) {
  return list(value, 20, item => {
    object(item);
    return { position: text(item.position, 20), label: text(item.label, 100), count: number(item.count, true) };
  });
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
    if (value.signingPreview != null) {
      const preview = object(value.signingPreview);
      if (!value.recruitable) projectionError();
      result.signingPreview = {
        usesDiscretionary: boolean(preview.usesDiscretionary),
        budgetAfter: number(preview.budgetAfter, true), spotsAfter: number(preview.spotsAfter, true),
        openingsAfter: openingProjection(preview.openingsAfter),
        discretionaryAvailableAfter: boolean(preview.discretionaryAvailableAfter)
      };
    }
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
    ...opsSamples(value), values: list(value.values, 5, finiteOrNull), opportunities: list(value.opportunities, 5, finiteOrNull), ...(value.rate == null ? {} : { rate: rateObservation(value.rate) }), ...(value.opportunityKey == null ? {} : { opportunityKey: text(value.opportunityKey, 100) }), ...(value.opportunityLabel == null ? {} : { opportunityLabel: text(value.opportunityLabel, 100) }) };
}
function seasonStatistic(value) {
  object(value);
  if (!['total', 'rate'].includes(value.kind) || typeof value.lowerIsBetter !== 'boolean') projectionError();
  return { id: text(value.id, 100), label: text(value.label, 150), positions: list(value.positions, 20, item => text(item, 20)),
    ...(value.format ? {format: text(value.format, 20)} : {}), lowerIsBetter: value.lowerIsBetter, kind: value.kind, opportunityKey: value.opportunityKey == null ? null : text(value.opportunityKey, 80),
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

const boolean = value => { if (typeof value !== 'boolean') projectionError(); return value; };
const gameBase = raw => { object(raw); return { id: text(raw.id, 100), round: number(raw.round, true), date: text(raw.date, 100), homeId: text(raw.homeId, 100), awayId: text(raw.awayId, 100) }; };
const seasonTeamProjection = team => { object(team); if (!logoIds.includes(team.logoId) || !/^#[0-9a-f]{6}$/i.test(team.primaryColor) || team.secondaryColor != null && !/^#[0-9a-f]{6}$/i.test(team.secondaryColor)) projectionError(); return { id: text(team.id, 100), name: text(team.name, 150), logoId: team.logoId, primaryColor: team.primaryColor, ...(team.secondaryColor == null ? {} : { secondaryColor: team.secondaryColor }) }; };
const standingProjection = team => { object(team); return { teamId: text(team.teamId, 100), name: text(team.name, 150), played: number(team.played, true), wins: number(team.wins, true), losses: number(team.losses, true), draws: number(team.draws, true), points: number(team.points), for: number(team.for), against: number(team.against), rank: number(team.rank, true) }; };
const scheduleProjection = game => { if (!['final', 'scheduled'].includes(game.status)) projectionError(); return { ...gameBase(game), status: game.status, ...(game.status === 'final' ? { homeScore: number(game.homeScore, true), awayScore: number(game.awayScore, true) } : {}) }; };
const gameProjection = game => { object(game); const details = {}; if (game.details?.sets !== undefined) details.sets = list(game.details.sets, 5, set => Array.isArray(set) ? list(set, 2, item => number(item, true)) : { home: number(set.home, true), away: number(set.away, true) });
      if (game.details?.twoPoints) details.twoPoints = list(game.details.twoPoints, 2, n => number(n, true));
      if (game.details?.lineScore) { object(game.details.lineScore); details.lineScore = { home: list(game.details.lineScore.home, 4000, finiteOrNull), away: list(game.details.lineScore.away, 4000, finiteOrNull) }; }
      if (Array.isArray(game.details?.substitutions)) details.substitutions = list(game.details.substitutions,2,n=>number(n,true));
      for (const key of ['regulationMinutes', 'overtimes', 'substitutions', 'quarters', 'regulationInnings', 'innings']) if (game.details?.[key] !== undefined && !Array.isArray(game.details[key])) details[key] = number(game.details[key], true);
      for (const key of ['format', 'scoring']) if (game.details?.[key] !== undefined) details[key] = text(game.details[key], 300);
      if (game.details?.designatedHitter !== undefined) details.designatedHitter = boolean(game.details.designatedHitter);
      return { ...gameBase(game), homeScore: number(game.homeScore, true), awayScore: number(game.awayScore, true), details,
        boxScores: list(game.boxScores, 2, box => { object(box); return { teamId: text(box.teamId, 100), totals: seasonStatistics(box.totals), players: list(box.players, 80, player => { object(player); return { playerId: text(player.playerId, 100), name: text(player.name, 150), position: text(player.position, 20), starter: boolean(player.starter), participated: boolean(player.participated), stats: seasonStatistics(player.stats) }; }) }; }) }; };

export function validateSeason(value) {
  object(value);
  if (value.schemaVersion !== 1 || value.engineVersion !== 1 || value.completedGames !== 5) projectionError();
  const result = { schemaVersion: 1, engineVersion: 1, seasonLabel: text(value.seasonLabel, 100), completedGames: 5, throughRound: number(value.throughRound, true),
    teams: list(value.teams, 12, seasonTeamProjection),
    standings: list(value.standings, 12, standingProjection),
    schedule: list(value.schedule, 300, scheduleProjection),
    games: list(value.games, 50, gameProjection),
    players: list(value.players, 80, player => { object(player); object(player.analyses); const analyses = {}; if (Object.keys(player.analyses).length > 200) projectionError(); for (const [id, analysis] of Object.entries(player.analyses)) { if (!/^[a-zA-Z0-9_:-]{1,100}$/.test(id)) projectionError(); analyses[id] = seasonAnalysis(analysis); }
      return { id: text(player.id, 100), name: text(player.name, 150), position: text(player.position, 20), starter: boolean(player.starter), role: text(player.role, 100), analyses, totals: seasonStatistics(player.totals), logs: list(player.logs, 5, log => { object(log); return { gameId: text(log.gameId, 100), round: number(log.round, true), date: text(log.date, 100), opponentId: text(log.opponentId, 100), participated: boolean(log.participated), stats: seasonStatistics(log.stats) }; }) }; }),
    statistics: list(value.statistics, 200, seasonStatistic),
    pairs: list(value.pairs, 1000, pair => {
      object(pair);
      const ids = list(pair.statisticIds, 200, id => text(id, 100));
      const subset = (values, limit) => list(values, limit, id => {
        if (!ids.includes(id)) projectionError();
        return id;
      });
      return { starterId: text(pair.starterId, 100), reserveId: text(pair.reserveId, 100), position: text(pair.position, 20),
        statisticIds: ids, opportunityLabel: text(pair.opportunityLabel, 100),
        ...(pair.primaryStatisticIds == null ? {} : { primaryStatisticIds: subset(pair.primaryStatisticIds, 6) }),
        ...(pair.savedStatisticIds == null ? {} : { savedStatisticIds: subset(pair.savedStatisticIds, 3) }) };
    }),
    news: list(value.news, 100, story => { object(story); object(story.outlet); if (!/^#[a-f0-9]{6}$/i.test(story.outlet.color)) projectionError(); return { id: text(story.id, 100), outlet: { id: text(story.outlet.id, 80), name: text(story.outlet.name, 100), color: story.outlet.color, tagline: text(story.outlet.tagline, 250) }, date: text(story.date, 100), round: number(story.round, true), category: text(story.category, 100), headline: text(story.headline, 500), preview: text(story.preview, 1000), paragraphs: list(story.paragraphs, 20, paragraph => text(paragraph, 3000)), ...(story.gameId == null ? {} : { gameId: text(story.gameId, 100) }), ...(story.playerId == null ? {} : { playerId: text(story.playerId, 100) }), ...(story.teamId == null ? {} : { teamId: text(story.teamId, 100) }) }; }),
    decision: value.decision == null ? null : seasonDecision(value.decision), teamTotals: seasonStatistics(value.teamTotals) };
  if (!result.teams.some(team => team.id === 'student') || result.players.some(player => player.logs.length !== 5) || result.games.some(game => !result.teams.some(team => team.id === game.homeId) || !result.teams.some(team => team.id === game.awayId))) projectionError();
  for (const key of ['activeDecision', 'originalDecision']) {
    if (value[key] === undefined) continue;
    result[key] = value[key] === null ? null : seasonDecision(value[key]);
    if (result[key] && !result[key].confirmed) projectionError();
  }
  if (value.media !== undefined) result.media = seasonMedia(value.media, result);
  return result;
}

// A preview contains public fixtures, never a predicted result, game seed or private inputs.
function simulationPreview(value, roster) {
  const { stage, plan } = object(value);
  if (!["season", "opening", "nightOff", "first", "second", "coach", "fixture"].includes(stage)) projectionError();
  const teams = list(value.teams, 5, team => ({ id: text(object(team).id, 100), name: text(team.name, 150) }));
  const fixtures = list(value.fixtures, 30, gameBase);
  const playerId = id => {
    if (!roster.some(p => p.id === id)) projectionError();
    return id;
  };
  if (fixtures.some(g => g.homeId === g.awayId || !teams.some(t => t.id === g.homeId) ||
      !teams.some(t => t.id === g.awayId))) projectionError();
  const result = { stage, teams, fixtures, starterIds: list(value.starterIds ?? [], 40, playerId),
    playingTimeDraft: boolean(value.playingTimeDraft ?? false), plan: null };
  if (plan) {
    if (!["more", "less", "same"].includes(plan.direction)) projectionError();
    result.plan = { starterId: playerId(plan.starterId), reserveId: playerId(plan.reserveId),
      direction: plan.direction, applies: boolean(plan.applies) };
  }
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
    return { ...fractions(item), numerator: finiteOrNull(item.numerator), denominator: finiteOrNull(item.denominator),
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
    return { ...opsSamples(item), values, opportunities, participated, n: item.n, total: finiteOrNull(item.total), average: finiteOrNull(item.average),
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
      alternatives: list(item.alternatives, MAX_RECRUITS, recruit),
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
  const meeting = object(value).meeting1;
  function readBrief(raw, week) {
    const { version, bank, draft, confirmed } = object(raw);
    if (version !== 2 || raw.week !== week || ([12,15].includes(week) ? !bank : !!bank !== !!(draft || confirmed))) projectionError();
    if (bank) {
      try {
        globalThis.MeetingData.validate(bank, week, sportKey);
        validateBranding({ ...bank.team, homeCity: "Team" }, true);
        for (const item of [draft, confirmed]) {
          if (!item) continue;
          if (!Number.isFinite(Date.parse(item.updatedAt))) projectionError();
          globalThis.MeetingData.resolve(bank, item.choices, item === confirmed);
        }
      } catch { projectionError(); }
    }
    return { version, week, bank, draft, confirmed };
  }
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
  const reports = {};
  if (meeting) reports.meeting1 = { evidence: boardEvidence(meeting.evidence, sportKey),
    draft: revision(meeting.draft, false), confirmed: revision(meeting.confirmed, true),
    ...(meeting.brief ? { brief: readBrief(meeting.brief, 4) } : {}) };
  if (value.meeting2) reports.meeting2 = { brief: readBrief(value.meeting2.brief, 8) };
  if (value.meeting3) reports.meeting3 = { brief: readBrief(value.meeting3.brief, 12) };
  if (value.meeting4) reports.meeting4 = { brief: readBrief(value.meeting4.brief, 15) };
  if (!reports.meeting1 && !reports.meeting2 && !reports.meeting3 && !reports.meeting4) projectionError();
  return reports;
}

// Project an allowlist of public facts. The opening analysis retains its
// five observations. Only the poll has extended finals and voting history.
export function validatePoll(value, sportKey = value?.sportKey, opening = null) {
  object(value);
  if (value.schemaVersion !== 1 || value.sportKey !== sportKey || !["opening", "nightOff", "upset", "forecast", "coach"].includes(value.checkpoint) && !/^fixture(1[4-9]|2[0-9]|30)$/.test(value.checkpoint)) projectionError();
  const teams = list(value.teams, 5, seasonTeamProjection);
  const ids = new Set(teams.map(item => item.id));
  if (ids.size !== 5 || !ids.has("student")) projectionError();
  const teamId = id => { if (!ids.has(id)) projectionError(); return id; };
  const count = raw => number(raw, true);
  const pct = raw => { if (raw !== null && number(raw) > 1) projectionError(); return raw; };
  const throughRound = count(value.throughRound);
  const schedule = list(value.schedule, 300, scheduleProjection);
  const finals = schedule.filter(game => game.status === "final");
  const finalIds = new Set(finals.map(game => game.id));
  const finalId = id => { if (!finalIds.has(id)) projectionError(); return id; };
  if (new Set(schedule.map(game => game.id)).size !== schedule.length || schedule.some(game =>
      teamId(game.homeId) === teamId(game.awayId) || (game.round <= throughRound) !== (game.status === "final"))) projectionError();
  const evidence = raw => {
    object(raw);
    return { id: text(raw.id, 200), teamId: teamId(raw.teamId), label: text(raw.label, 500), detail: text(raw.detail, 1000) };
  };
  const ballot = raw => {
    if (raw === null) return null;
    object(raw);
    const order = list(raw.order, teams.length, teamId);
    const choice = raw.evidence === null ? null : evidence(raw.evidence);
    const confirmed = boolean(raw.confirmed);
    if (new Set(order).size !== order.length || choice && choice.teamId !== order[0] || confirmed && (!choice || order.length !== teams.length)) projectionError();
    return { order, evidence: choice, confirmed };
  };
  const pooled = raw => {
    object(raw);
    return { value: pct(raw.value), wins: count(raw.wins), draws: count(raw.draws), played: count(raw.played),
      opponents: list(raw.opponents, 100, row => {
        object(row);
        return { teamId: teamId(row.teamId), count: count(row.count), wins: count(row.wins), draws: count(row.draws),
          played: count(row.played), excluded: list(row.excluded, 100, finalId) };
      }) };
  };
  const table = (rows, project) => {
    const result = list(rows, teams.length, project);
    if (new Set(result.map(row => teamId(row.teamId))).size !== teams.length || result.some((row, i) => row.rank !== i + 1)) projectionError();
    return result;
  };
  const standings = table(value.standings, row => ({
    ...standingProjection(row), winPct: pct(row.winPct), sos: pooled(row.sos), qow: pooled(row.qow)
  }));
  const editions = list(value.editions, 100, (edition, i) => {
    object(edition);
    const submitted = ballot(edition.ballot);
    if (edition.number !== i + 1 || count(edition.round) > throughRound || !submitted?.confirmed) projectionError();
    const rankings = table(edition.rankings, row => {
      object(row);
      if (row.movement !== null && (!Number.isInteger(row.movement) || Math.abs(row.movement) >= teams.length)) projectionError();
      return { teamId: teamId(row.teamId), rank: count(row.rank), points: count(row.points), firstPlaceVotes: count(row.firstPlaceVotes),
        movement: row.movement, ...seasonRecord(row), winPct: pct(row.winPct), sos: pct(row.sos), qow: pct(row.qow) };
    });
    if (rankings.reduce((n, row) => n + row.firstPlaceVotes, 0) !== teams.length ||
        rankings.reduce((n, row) => n + row.points, 0) !== teams.length ** 2 * (teams.length + 1) / 2) projectionError();
    const result = { number: edition.number, checkpoint: text(edition.checkpoint, 80), round: edition.round, ballot: submitted, rankings };
    if (edition.carriedFrom != null) {
      result.carriedFrom = count(edition.carriedFrom);
      if (!result.carriedFrom || result.carriedFrom >= edition.number) projectionError();
    }
    return result;
  });
  for (const edition of editions) {
    if (edition.carriedFrom && JSON.stringify(edition.ballot) !== JSON.stringify(editions[edition.carriedFrom - 1].ballot)) projectionError();
  }
  const info = object(value.impact);
  if (!["more", "less", "same"].includes(info.adjustment)) projectionError();
  const impact = { ...(info.applies === undefined ? {} : { applies: boolean(info.applies) }), ...(info.statisticId ? {statisticId: text(info.statisticId, 100)} : {}), ...(info.formula ? {formula: text(info.formula, 500)} : {}), ...(typeof info.lowerIsBetter === "boolean" ? { lowerIsBetter: info.lowerIsBetter } : {}), adjustment: info.adjustment, statisticLabel: text(info.statisticLabel, 150),
    statisticFormat: text(info.statisticFormat, 100), unitLabel: text(info.unitLabel, 150),
    players: list(info.players, 2, player => {
      object(player);
      return { id: text(player.id, 100), name: text(player.name, 150), position: text(player.position, 20), role: text(player.role, 100),
        logs: list(player.logs, 100, log => { object(log); return { gameId: finalId(log.gameId), participated: boolean(log.participated),
          usage: finiteOrNull(log.usage), value: finiteOrNull(log.value) }; }) };
    }) };
  const result = { schemaVersion: 1, sportKey, checkpoint: value.checkpoint, throughRound, completedGames: count(value.completedGames),
    teams, schedule, standings, standingsRule: text(value.standingsRule, 1000), evidence: list(value.evidence, 500, evidence),
    ballot: ballot(value.ballot), editions, impact };
  if (result.completedGames !== finals.filter(game => [game.homeId, game.awayId].includes("student")).length ||
      Boolean(editions.at(-1)?.checkpoint === result.checkpoint) !== Boolean(result.ballot?.confirmed)) projectionError();
  if (value.games !== undefined) result.games = list(value.games, 100, game => {
    const item = gameProjection(game), match = finals.find(final => final.id === item.id);
    if (!match || ["round", "homeId", "awayId", "homeScore", "awayScore"].some(key => match[key] !== item[key])) projectionError();
    return item;
  });
  if (value.media !== undefined) {
    const games = [...(opening?.games || []), ...(result.games || [])];
    result.media = seasonMedia(value.media, { teams, throughRound, schedule, games });
  }
  return result;
}

// Allowlist the public model inputs. Check archived predictions against each
// frozen edition, then count those same picks against the recorded finals.
export function validateGameDay(value, poll, roster) {
  const { stage } = object(value), math = globalThis.RankingCore;
  const round = object(poll).throughRound;
  if (round !== ({ prepare:9, first:10, lab:11, second:11, results:12, ballot:12, complete:poll.checkpoint.startsWith("fixture") ? Number(poll.checkpoint.slice(7)) : poll.checkpoint === "coach" ? 13 : 12 })[stage] ||
      round >= 12 && (stage === "complete") !== !!poll.ballot?.confirmed) projectionError();
  const team = id => { if (!poll.teams.some(t => t.id === id)) projectionError(); return id; };
  const pick = id => id === null ? null : team(id);
  const count = n => number(n, true);
  const starters = raw => {
    const ids = list(raw, 45, id => text(id, 100));
    if (!ids.length || new Set(ids).size !== ids.length || ids.some(id => !roster.some(p => p.id === id))) projectionError();
    return ids;
  };
  function settings(f) {
    if (f === null) return null;
    if (!math.valid(object(f), poll.sportKey)) projectionError();
    return { name: text(f.name, 40), winPct: f.winPct, margin: f.margin, sos: f.sos, elo: f.elo, cap: f.cap };
  }
  function snapshot(s, at) {
    if (object(s).version !== 1 || s.sportKey !== poll.sportKey || s.throughRound !== at || at > round) projectionError();
    const teams = list(s.teams, 5, r => {
      const margins = list(object(r).margins, 30, n => { if (!Number.isSafeInteger(n)) projectionError(); return n; });
      if (margins.length !== r.played) projectionError();
      return { teamId: team(r.teamId), wins: count(r.wins), draws: count(r.draws), losses: count(r.losses),
        played: count(r.played), winPct: finiteOrNull(r.winPct), sos: finiteOrNull(r.sos), margins,
        pollRank: r.pollRank === null ? null : count(r.pollRank), elo: number(r.elo), eloRank: count(r.eloRank),
        previousElo: number(r.previousElo), previousEloRank: count(r.previousEloRank) };
    });
    if (new Set(teams.map(t => t.teamId)).size !== 5) projectionError();
    return { version: 1, sportKey: s.sportKey, throughRound: at, pollNumber: count(s.pollNumber), teams };
  }
  function forecast(rows, before, formula) {
    const expected = math.predict(before, poll.schedule, formula);
    const frozen = list(rows, 2, (p, i) => {
      const reference = expected[i];
      if (!reference || ["id","round","homeId","awayId"].some(k => object(p)[k] !== reference[k]) ||
          ["poll","elo","custom"].some(k => object(p.picks)[k] !== reference.picks[k])) projectionError();
      for (const k of ["expected","homeWin","awayWin","draw"]) {
        if (Math.abs(reference[k] - number(p[k])) > 1e-9) projectionError();
        reference[k] = p[k];
      }
      return reference;
    });
    if (frozen.length !== 2) projectionError();
    return frozen;
  }
  const history = list(value.history, 20, (entry, i) => {
    const round = count(object(entry).round);
    if (round !== 11 + i) projectionError();
    const before = snapshot(entry.before, round - 1), formula = settings(entry.formula);
    const predictions = forecast(entry.predictions, before, formula);
    return { round, before, after: snapshot(entry.after, round), predictions, upsetId: pick(entry.upsetId),
      starterIds: starters(entry.starterIds), formula, score: math.score(predictions, poll.schedule) };
  });
  if (history.length !== Math.max(0, round - 10)) projectionError();
  const today = snapshot(value.snapshot, round), formula = settings(value.formula);
  if (history.length && (!value.upsetId || history[0].upsetId !== value.upsetId || history[0].formula ||
      !history[0].predictions.some(g => [g.homeId, g.awayId].includes(value.upsetId) &&
        [g.picks.elo, g.picks.poll].some(id => id && id !== value.upsetId)))) projectionError();
  if ((stage === "second" || history.length >= 2) && (!formula?.name.trim() ||
      history.slice(1).some(e => e.upsetId !== null || JSON.stringify(e.formula) !== JSON.stringify(formula)))) projectionError();
  return { stage, history, starterIds: starters(value.starterIds), upsetId: pick(value.upsetId), formula, snapshot: today,
    predictions: ["first","lab","second"].includes(stage) ? forecast(value.predictions, today, stage === "second" ? formula : null) : [] };
}

function validPracticeMinutes(minutes) {
  return Array.isArray(minutes) && minutes.length === 4 &&
    Array.from(minutes).every(n => Number.isInteger(n) && n >= 0 && n <= 60 && n % 5 === 0) &&
    minutes.reduce((total,n) => total + n, 0) === 60;
}
function practiceMinutes(minutes) {
  if (!validPracticeMinutes(minutes)) projectionError();
  return minutes.slice();
}
// The server projects new and historical records into the same public shape.
// Retain the evidence, never private archives, groups or model parameters.
function practiceProjection(raw, roster) {
  if (object(raw).version !== 2) projectionError();
  const plan = raw.plan === null ? null : practiceMinutes(raw.plan);
  const originalPlan = raw.originalPlan === null ? null : practiceMinutes(raw.originalPlan);
  const proposals = list(raw.proposals, 3, (item,index) => {
    if (object(item).id !== "p"+index || !["period","attendance"].includes(item.claimGroups)) projectionError();
    const players = list(item.players, 24, p => {
      if (!roster.some(player => player.id === object(p).id && player.position === p.position)) projectionError();
      return { id:p.id, name:text(p.name,150), position:p.position, attended:boolean(p.attended) };
    });
    const eligible = new Set(players.map(p => p.id));
    const history = list(item.history, players.length*10+7, row => {
      if (!eligible.has(object(row).playerId) || ![0,1].includes(row.condition) || number(row.period,true)>4 ||
          !number(row.n,true) || number(row.a,true)>row.n || number(row.b,true)>row.a) projectionError();
      const {playerId,period,condition,n,a,b} = row;
      return {playerId,period,condition,n,a,b};
    });
    const metrics = list(item.metrics,2,v=>text(v,100)), conditions = list(item.conditions,2,v=>text(v,100));
    if (!history.length || metrics.length !== 2 || conditions.length !== 2 || eligible.size !== players.length) projectionError();
    const film = item.film === null ? null : {
      minutes:number(object(item.film).minutes,true), phase:text(item.film.phase), action:text(item.film.action),
      outcome:text(item.film.outcome), playerIds:list(item.film.playerIds,roster.length,id=>text(id,100))
    };
    return { id:item.id, role:text(item.role), mode:text(item.mode), drill:text(item.drill),
      emphasis:text(item.emphasis), detail:text(item.detail), minutes:number(item.minutes,true),
      metrics, conditions, unit:text(item.unit), film, claimGroups:item.claimGroups,
      claim:text(item.claim), request:text(item.request), players, history };
  });
  if (proposals.length !== 3 || !!plan !== !!originalPlan) projectionError();
  return {version:2,proposals,plan,originalPlan};
}

// Accept only visible tournament evidence. The private season segments and
// roster inputs never belong in a comparison, in the queue or in the recap.
export function validatePlayoffs(raw, sportKey) {
  const {stage} = object(raw);
  const preview = stage === -1;
  const f = object(preview ? raw.preview : raw.field);
  const ids = Object.keys(object(f.teams));
  if (f.sportKey !== sportKey || ids.length !== (preview ? 5 : 20) || !ids.includes("student") ||
      ids.some(id => !/^(student|(?:opponent|east|south|west)-[1-5])$/.test(id))) projectionError();
  const teamId = id => ids.includes(id) ? id : projectionError();
  const standings = list(f.standings,5,teamId);
  if (new Set(standings).size !== 5 || !standings.includes("student")) projectionError();
  const teams = {};
  const fixtures = list(f.fixtures,60,scheduleProjection);
  if (fixtures.some(g=>!standings.includes(g.homeId) || !standings.includes(g.awayId) ||
      g.homeId === g.awayId || g.status !== (preview ? "scheduled" : "final"))) projectionError();
  const field = {sportKey,teams,standings,fixtures,remaining:number(f.remaining,true),tiebreak:text(f.tiebreak)};
  for (const id of ids) {
    const t = object(f.teams[id]);
    if (id !== t.id || ![1,2,3,4,5].includes(t.seed) || standings.includes(id) && standings[t.seed-1]!==id) projectionError();
    teams[id] = {id,...teamProjection(t),seed:t.seed,...seasonRecord(t),rec:text(t.rec,40),short:text(t.short,100)};
  }
  if (preview) {
    if (field.remaining !== fixtures.filter(g=>[g.homeId,g.awayId].includes("student")).length) projectionError();
    if (f.starterIds) field.starterIds = list(f.starterIds,50,id=>text(id,100));
    if (f.plan) field.plan = {starterId:text(f.plan.starterId),reserveId:text(f.plan.reserveId),
      direction:text(f.plan.direction,10),applies:boolean(f.plan.applies)};
    return {stage,preview:field};
  }
  field.regions = list(f.regions,4,r=>list(r,3,teamId));
  if (field.remaining || new Set(field.regions.flat()).size!==12 ||
      !standings.slice(0,3).every((id,i)=>id===field.regions[0][i])) projectionError();
  field.metrics = list(f.metrics,50,m=>{
    const {dir,decimals} = object(m);
    if (![-1,1].includes(dir) || number(decimals,true)>5) projectionError();
    return {id:text(m.id),label:text(m.label),help:text(m.help),dir,decimals,suffix:text(m.suffix,10)};
  });
  if (field.metrics.length<6) projectionError();
  for (const id of ids) {
    const t = f.teams[id];
    if (t.wins+t.losses+t.draws!==24) projectionError();
    if (!t.stats && !field.regions.flat().includes(id)) continue;
    const stats = list(t.stats,50,v=>v===null || Number.isFinite(v) ? v : projectionError());
    const samples = list(t.samples,50,v=>v===null ? null : text(v));
    const meetings = Object.fromEntries(Object.entries(object(t.meetings)).map(([other,s])=>[teamId(other),text(s)]));
    if (stats.length!==field.metrics.length || samples.length!==stats.length || !/^[WLD]{5}$/.test(t.recent)) projectionError();
    Object.assign(teams[id],{stats,samples,meetings,recent:t.recent});
  }
  const results = list(raw.results,11,r=>({winner:teamId(object(r).winner),pick:teamId(r.pick),
    scores:list(r.scores,2,v=>number(v,true)),extra:text(r.extra,100)}));
  const versions = list(raw.versions,4,v=>list(v,11,teamId));
  const picks = list(raw.picks,11,id=>id===null ? null : teamId(id));
  const bracket = {stage,field,picks,versions,results};
  if (!globalThis.BracketCore.valid(bracket)) projectionError();
  bracket.recap = globalThis.BracketCore.recap(bracket);
  if (JSON.stringify(raw.recap)!==JSON.stringify(bracket.recap)) projectionError();
  return bracket;
}

function trainingProjection(raw, league) {
  const room = object(raw);
  const level = n => [0,1,2,3].includes(n) ? n : projectionError();
  const close = (a,b) => a === b || Number.isFinite(a) && Number.isFinite(b) && Math.abs(a-b) < 1e-8;
  const results = list(room.results,2,row=>{
    const {game,gameId,mode,minutes} = object(row);
    if (!validPracticeMinutes(minutes) || gameId !== object(game).id || ![game.homeId,game.awayId].includes("student") ||
        !["play","simulate"].includes(mode) || row.ticket || row.strategy || row.orders) projectionError();
    return structuredClone(row);
  });
  const next = room.next ? validateCoach(room.next,league.sportKey,league.roster,true) : null;
  const plan = room.plan === null ? null : list(room.plan,3,level);
  if (!!room.summary !== (results.length === 2) || !!next !== (results.length < 2) ||
      (plan && (plan.length !== 3 || !next)) || next?.strategy || (next?.game && !plan)) projectionError();
  if (next) next.mode = next.game ? "play" : null;
  const players = list(room.players,3,p=>{
    const {id,name,position,metric,points,fit,games,options,availability,observation} = object(p);
    if (!league.roster.some(r=>r.id === id && r.name === name && r.position === position) ||
        !Number.isFinite(object(metric).min) || !Number.isFinite(metric.max) || metric.max <= metric.min ||
        number(metric.precision,true)>5 || typeof metric.lower !== "boolean") projectionError();
    for (const k of ["xLabel","xUnit","yLabel","yUnit","definition"]) text(metric[k]);
    list(points,24,t=>{
      if (!number(t.x) || !Number.isFinite(t.y) || t.y < metric.min || t.y > metric.max ||
          !["game","assessment"].includes(t.source) || typeof t.recent !== "boolean") projectionError();
      text(t.label); text(t.detail);
    });
    const expected = globalThis.TrainingMath.fit(points);
    if (points.length < 3 || !Object.keys(expected).every(k=>close(expected[k],object(fit)[k]))) projectionError();
    list(options,4,o=>["range","recovery","availability","impact"].forEach(k=>text(o[k])));
    list(games,2,(g,i)=>{
      level(g.level); level(g.effective);
      if (g.x !== null) number(g.x);
      const estimate = g.y === null ? null : globalThis.TrainingMath.predict(expected,g.x,metric);
      if (g.label !== "Game "+(i+1) || (!g.effective && (g.x !== 0 || g.y !== null)) ||
          g.y !== null && (!Number.isFinite(g.y) || g.y < metric.min || g.y > metric.max || !g.x) ||
          !close(g.predicted,estimate) || !close(g.residual,estimate === null ? null : g.y-estimate)) projectionError();
      text(g.detail); text(g.recovery); text(g.availability);
    });
    if (options.length !== 4 || games.length !== results.length) projectionError();
    return structuredClone({id,name,position,metric,points,fit,games,options,availability:text(availability),observation:text(observation)});
  });
  if (new Set(players.map(p=>p.id)).size !== 3) projectionError();
  return {results,next,players,plan,summary:room.summary};
}

function ticketProjection(raw, league) {
  const office = object(raw), math = globalThis.TicketMath;
  const integer = n => number(n, true);
  function terms(c, gameId, index, opponent) {
    if (object(c).gameId !== gameId || c.number !== index + 1 || c.opponentId !== opponent ||
        !integer(c.capacity) || !integer(c.min) || integer(c.max) <= c.min ||
        !math.valid(c,c.initial,"none") || !integer(c.giveawayCost) || !integer(c.familyPercent) ||
        c.familyPercent > 100) projectionError();
    for (const key of ["gameId","opponentId","opponentName","day","headline","venue"]) text(c[key],160);
    for (const key of ["none","giveaway","family"]) {
      const pair = list(object(c.curves)[key],2,n => number(n));
      if (pair.length !== 2 || !pair.every(Boolean)) projectionError();
    }
  }
  function sale(c, item, posted) {
    const {price,promotion,projected,actual} = item;
    if (!math.valid(c,price,promotion)) projectionError();
    const check = (amounts,expected) => {
      for (const key of Object.keys(expected)) if (object(amounts)[key] !== expected[key]) projectionError();
    };
    check(projected,math.project(c,price,promotion));
    if (posted) {
      if (integer(object(actual).attendance) > c.capacity) projectionError();
      check(actual,math.totals(c,price,promotion,actual.attendance));
    } else if (actual !== undefined) projectionError();
  }
  const results = list(office.results,2,(final,i) => {
    const {ticket,game,mode,gameId,minutes} = object(final);
    if (!validPracticeMinutes(minutes) || gameId !== object(game).id || game.homeId !== "student" ||
        !["play","simulate"].includes(mode) || object(ticket).version !== 1 ||
        object(ticket.result).homeScore !== game.homeScore || ticket.result.awayScore !== game.awayScore)
      projectionError();
    terms(ticket.context,gameId,i,game.awayId);
    sale(ticket.context,ticket,true);
    return structuredClone(final);
  });
  const next = office.next ? validateCoach(office.next,league.sportKey,league.roster,true) : null;
  const context = office.context;
  if (office.summary !== (results.length === 2 ? true : null) || !!next !== (results.length < 2) ||
      !next && context !== null || new Set(results.map(r=>r.gameId).concat(next ? [next.gameId] : [])).size !==
        results.length + Number(!!next)) projectionError();
  if (next) {
    if (next.home !== 0 || next.strategy || office.next.mode !== (next.game ? "play" : null) ||
        object(context).round !== next.round || context.actual !== undefined) projectionError();
    terms(context,next.gameId,results.length,next.teams[1].id);
    next.mode = office.next.mode;
    if (next.game) sale(context,context,false);
    else if (context.price !== undefined || context.projected !== undefined || context.promotion !== undefined) projectionError();
  }
  const history = list(office.history,5,row=>{
    if (integer(object(row).attendance) > integer(row.capacity) || row.gross !== integer(row.price)*row.attendance ||
        row.net !== row.gross-integer(row.cost) || !["none","giveaway","family"].includes(row.promotion)) projectionError();
    text(row.opponentName,160);
    return structuredClone(row);
  });
  return {results,next,history,context:structuredClone(context),summary:office.summary};
}

// Preserve only the public one-season offers and their common observations.
// Reconcile the proposed roster independently of the original payroll.
export function validateOffseason(raw,league) {
  const {sportKey,roster:original,payroll} = league;
  const {version,budget,underContract,previousPayroll,games,confirmed} = object(raw);
  if (version!==1 || number(budget,true)===0 || number(games,true)!==24 ||
      typeof confirmed!=="boolean" || payroll!==previousPayroll) projectionError();
  const member = p => {
    if (!Object.hasOwn(portraits[sportKey],object(p).portraitId) || !/^\d{1,2}$/.test(p.number)) projectionError();
    return {id:text(p.id,100),name:text(p.name,150),position:text(p.position,20),
      positionLabel:text(p.positionLabel,100),number:text(p.number,3),portraitId:p.portraitId,salary:number(p.salary,true)};
  };
  const roster = list(raw.roster,80,member);
  const slots = list(raw.slots,3,(s,i)=>{
    const position=text(object(s).position,20), label=text(s.label,100);
    const metrics=list(s.metrics,20,m=>{
      const id=text(object(m).id,100);
      if (!/^[a-zA-Z0-9_:-]+$/.test(id) || id==="__proto__") projectionError();
      const spec={id,label:text(m.label,60),description:text(m.description,200),format:text(m.format,20),
        lowerIsBetter:m.lowerIsBetter===true};
      if (m.rate) {
        const r=m.rate;
        if (r.id!==id || !r.positions?.includes(position)) projectionError();
        spec.rate={id,...rateMetadata(r),label:text(r.label,150),statistic:text(r.statistic,150),
          denominatorLabel:text(r.denominatorLabel,150),multiplier:number(r.multiplier),format:spec.format,
          positions:list(r.positions,20,v=>text(v,20))};
      }
      return spec;
    });
    const players=list(s.players,3,(p,j)=>{
      const person=member(p), team={...teamProjection(p.team),id:text(p.team.id,80)};
      if (person.position!==position || p.own!==(j===0) || p.own!==(team.id==="student") ||
          !Number.isInteger(p.stats?.gp) || p.stats.gp<0 || p.stats.gp>games) projectionError();
      const measures={};
      for (const m of metrics) {
        const a=object(p.measures?.[m.id]);
        if (number(a.games,true)>p.stats.gp || a.value!==null && (!a.games || m.rate && !(a.denominator>0))) projectionError();
        measures[m.id]={value:finiteOrNull(a.value),display:text(a.display,80),formula:text(a.formula,500),
          numerator:finiteOrNull(a.numerator),denominator:finiteOrNull(a.denominator),games:a.games,...fractions(a)};
      }
      return {...person,team,own:p.own,previousSalary:number(p.previousSalary,true),
        contractYears:number(p.contractYears,true),age:number(p.age,true),experience:number(p.experience,true),
        stats:seasonStatistics(p.stats),measures,spread:{n:number(p.spread.n,true),sampleSD:finiteOrNull(p.spread.sampleSD)}};
    });
    if (metrics.length<3 || players.length!==(i===2?2:3)) projectionError();
    return {position,label,players,metrics};
  });
  const picks=list(raw.picks,3,(id,i)=>id===null && !confirmed ? null :
    slots[i]?.players.some(p=>p.id===id) ? id : projectionError());
  const current=roster.concat(slots.map(s=>s.players[0])), all=roster.concat(slots.flatMap(s=>s.players));
  const sum=rows=>rows.reduce((total,p)=>total+p.salary,0);
  if (slots.length!==3 || picks.length!==3 || new Set(slots.map(s=>s.position)).size!==3 ||
      new Set(all.map(p=>p.id)).size!==all.length || new Set(all.map(p=>p.portraitId)).size!==all.length ||
      current.length!==original.length || current.some(p=>!original.some(o=>o.id===p.id && o.name===p.name &&
        o.position===p.position && o.number===p.number && o.portraitId===p.portraitId && o.salary===(p.previousSalary??p.salary))) ||
      sum(roster)!==underContract) projectionError();
  const chosen=picks.map((id,i)=>slots[i].players.find(p=>p.id===id));
  const required=chosen.reduce((n,p,i)=>n+(p?.salary??Math.min(...slots[i].players.map(o=>o.salary))),0);
  if (required>budget || !confirmed && raw.snapshot!==null) projectionError();
  let snapshot=null;
  if (confirmed) {
    const next=object(raw.snapshot), signed=roster.concat(chosen.map(member));
    if (JSON.stringify(list(next.roster,80,member))!==JSON.stringify(signed) ||
        next.committed!==required || next.remaining!==budget-required || next.payroll!==underContract+required) projectionError();
    snapshot={roster:signed,committed:required,remaining:budget-required,payroll:underContract+required};
  }
  return {version,budget,underContract,previousPayroll,games,confirmed,picks,slots,roster,snapshot};
}

export function validateLeague(value) {
  object(value); object(value.config);
  if (typeof value.sportKey !== "string" || !Object.hasOwn(portraits, value.sportKey) || typeof value.complete !== "boolean" ||
      typeof value.config.currency !== "string" || !/^[A-Z]{3}$/.test(value.config.currency)) projectionError();
  const rawCurrencyLabel = text(value.config.currencyLabel, 32);
  const currencyLabel = rawCurrencyLabel.trim();
  if (!currencyLabel || /[\u0000-\u001F\u007F]/.test(rawCurrencyLabel)) projectionError();
  const columns = raw => list(raw, 40, item => {
    object(item); if (!statKeys.has(item.key)) projectionError();
    const result = { key: item.key, label: text(item.label, 60) };
    if (item.positions) result.positions = list(item.positions, 20, position => text(position, 20));
    if (item.format !== undefined) {
      if (!["decimal1", "decimal2", "decimal3", "percent1"].includes(item.format)) projectionError();
      result.format = item.format;
    }
    return result;
  });
  const result = { sportKey: value.sportKey, sportLabel: text(value.sportLabel, 100), leagueId: text(value.leagueId, 100), seasonLabel: text(value.seasonLabel, 100),
    lastSeasonRecord: seasonRecord(value.lastSeasonRecord), roster: list(value.roster, 80, item => playerProjection(item)),
    candidates: list(value.candidates, MAX_RECRUITS, item => playerProjection(item, true)),
    openings: openingProjection(value.openings),
    totalSpots: number(value.totalSpots, true), budget: number(value.budget, true), startingBudget: number(value.startingBudget, true), payroll: number(value.payroll, true),
    shortlistIds: list(value.shortlistIds, MAX_RECRUITS, item => text(item, 100)), complete: value.complete,
    opponents: list(value.opponents, 8, item => { object(item); return { id: text(item.id, 100), team: teamProjection(item.team),
      lastSeasonRecord: seasonRecord(item.lastSeasonRecord), rosterCount: number(item.rosterCount, true) }; }),
    history: list(value.history, 10, item => seasonRecord(item, true)),
    config: { currency: value.config.currency, currencyLabel, rosterColumns: columns(value.config.rosterColumns), statColumns: columns(value.config.statColumns),
      positions: list(value.config.positions, 20, item => { object(item); return { position: text(item.position, 20), label: text(item.label, 100), total: number(item.total, true) }; }) } };
  if (value.rates !== undefined) result.rates = list(value.rates, 250, item => {
    object(item);
    if (!["decimal1", "decimal2", "decimal3", "percent1"].includes(item.format)) projectionError();
    return { id: text(item.id, 100), label: text(item.label, 100), statistic: text(item.statistic, 100), denominatorLabel: text(item.denominatorLabel, 100),
      ...rateMetadata(item), multiplier: number(item.multiplier), format: item.format, positions: list(item.positions, 20, item => text(item, 20)) };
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
  if (value.simulation != null) result.simulation = simulationPreview(value.simulation, result.roster);
  if (value.poll !== undefined) result.poll = validatePoll(value.poll, value.sportKey, result.season);
  if (value.coach !== undefined) result.coach = validateCoach(value.coach, result.sportKey, result.roster);
  if (value.practice !== undefined || value.fixtures !== undefined) {
    const practice = practiceProjection(value.practice, result.roster), fixtures = object(value.fixtures);
    const results = list(fixtures.results,2,final => {
      if (!validPracticeMinutes(object(final).minutes) || final.gameId !== final.game?.id ||
          !["play","simulate"].includes(final.mode)) projectionError();
      return structuredClone(final);
    });
    if (!!fixtures.summary !== (results.length === 2) || !!fixtures.next !== (!!practice.plan && results.length < 2) ||
        !practice.plan && results.length ||
        practice.originalPlan?.some((n,i) => n !== (results[0]?.minutes || practice.plan)[i])) projectionError();
    result.practice = practice;
    result.fixtures = { results, summary:structuredClone(fixtures.summary),
      next:fixtures.next ? validateCoach(fixtures.next,result.sportKey,result.roster,true) : null };
  }
  if (value.offseason !== undefined) result.offseason = validateOffseason(value.offseason,result);
  if (value.playoffs !== undefined) result.playoffs = validatePlayoffs(value.playoffs,result.sportKey);
  if (value.trainingRoom !== undefined) result.trainingRoom = trainingProjection(value.trainingRoom,result);
  if (value.ticketOffice !== undefined) result.ticketOffice = ticketProjection(value.ticketOffice,result);
  if (value.gamePlan !== undefined) {
    const plan = object(value.gamePlan);
    const results = list(plan.results,2,(final,i) => {
      if (!validPracticeMinutes(object(final).minutes) || final.gameId !== final.game?.id ||
          !["play","simulate"].includes(final.mode)) projectionError();
      const strategy = checkStrategy(final.strategy, final.mode, true);
      if (strategy.number !== i + 1) projectionError();
      return {...structuredClone(final),strategy};
    });
    const next = plan.next ? validateCoach(plan.next,result.sportKey,result.roster,true) : null;
    if (plan.summary !== (results.length === 2 ? true : null) ||
        !!next !== (results.length < 2) || next && next.strategy?.number !== results.length + 1 ||
        new Set(results.map(r => r.gameId).concat(next ? [next.gameId] : [])).size !== results.length + Number(!!next))
      projectionError();
    result.gamePlan = {results,next,summary:plan.summary};
  }
  if (value.gameDay !== undefined) result.gameDay = validateGameDay(value.gameDay, result.poll, result.roster);
  if (value.discretionary != null) {
    const slot = object(value.discretionary);
    result.discretionary = { available: boolean(slot.available), playerId: slot.playerId == null ? null : text(slot.playerId, 100) };
    if (slot.available ? slot.playerId != null : !result.roster.some(player => player.id === slot.playerId)) projectionError();
    const required = result.openings.reduce((total, item) => total + item.count, 0);
    if (result.totalSpots - result.roster.length !== required + Number(slot.available)) projectionError();
  }
  for (const player of result.candidates) {
    const preview = player.signingPreview;
    if (!preview) {
      // During rollout, the earlier server supplied no post-signing preview.
      if (result.discretionary && player.recruitable) projectionError();
      continue;
    }
    const available = !!result.discretionary?.available;
    const required = result.openings.some(item => item.position === player.position && item.count > 0);
    if (preview.budgetAfter !== result.budget - player.salary || preview.spotsAfter !== result.totalSpots - result.roster.length - 1 ||
        preview.usesDiscretionary !== !required || (!required && !available) ||
        preview.discretionaryAvailableAfter !== (available && required) ||
        preview.openingsAfter.reduce((n, item) => n + item.count, 0) + Number(preview.discretionaryAvailableAfter) !== preview.spotsAfter) projectionError();
  }
  if (value.recruitingHistory !== undefined) result.recruitingHistory = list(value.recruitingHistory, MAX_RECRUITS, item => {
    object(item); if (!["signed", "shortlisted", "available"].includes(item.status) || typeof item.interviewHistoryAvailable !== "boolean") projectionError();
    const entry = { player: playerProjection(item.player), status: item.status, cost: item.cost == null ? null : number(item.cost),
      signedAt: item.signedAt == null ? null : text(item.signedAt, 80), interviewHistoryAvailable: item.interviewHistoryAvailable,
      considered: item.considered === true, historyCoverage: item.historyCoverage === undefined ? "Historical activity unavailable" : text(item.historyCoverage, 200),
      interviews: item.interviews === undefined ? [] : list(item.interviews, 50, interview => { object(interview); return { questionId: text(interview.questionId, 100), recordedAt: text(interview.recordedAt, 80) }; }) };
    if (item.interviewIds !== undefined) entry.interviewIds = list(item.interviewIds, 10, item => text(item, 100));
    if (item.discretionary !== undefined) {
      entry.discretionary = boolean(item.discretionary);
      if (entry.discretionary && (entry.status !== "signed" || entry.player.id !== result.discretionary?.playerId)) projectionError();
    }
    return entry;
  });
  // A signed recruit can also appear in history wearing the previous uniform.
  // The player/face pairing must agree across every projection. Older servers
  // may still return null while the compatible frontend is rolling out.
  const activePlayers = [...result.roster, ...result.candidates];
  if (new Set(activePlayers.map(p => p.id)).size !== activePlayers.length ||
      new Set(result.shortlistIds).size !== result.shortlistIds.length) projectionError();
  const catalog = portraits[result.sportKey], faces = new Map(), players = new Map();
  for (const { id, portraitId, position } of [...activePlayers, ...(result.recruitingHistory || []).map(entry => entry.player)]) {
    if (players.has(id) && players.get(id) !== portraitId) projectionError();
    players.set(id, portraitId);
    if (portraitId === null) continue;
    if (typeof portraitId !== "string" || !Object.hasOwn(catalog, portraitId) ||
        result.sportKey === "womens-soccer" && catalog[portraitId].keeper !== (position === "GK") ||
        faces.has(portraitId) && faces.get(portraitId) !== id) projectionError();
    faces.set(portraitId, id);
  }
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
      if (["recruiting", "recruitingHistory", "statisticalRates", "playerComparisons", "startingLineup", "currentSeason", "performanceAnalysis", "playingTime", "boardReports", "coachesPoll", "gameDay", "coach", "boardFollowUp", "practiceFacility", "gamePlan", "ticketOffice", "boardThird", "trainingRoom", "playoffs", "offseason", "boardFinal"].includes(key) && record.features[key] === undefined) continue;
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
  const pollAccess = features.coachesPoll && league?.complete && progression?.availableWeeks.week5 &&
    progression.unlockedWeeks.week5 && ["week1", "week2", "week3", "week4"].every(key => progression.completedWeeks[key]);
  const dayAccess = features.gameDay && league?.complete && progression?.availableWeeks.week6 &&
    progression.unlockedWeeks.week6 && ["week1", "week2", "week3", "week4", "week5"].every(key => progression.completedWeeks[key]);
  const coachAccess = features.coach && league?.complete && progression?.availableWeeks.week7 &&
    progression.unlockedWeeks.week7 && ["week1","week2","week3","week4","week5","week6"].every(k => progression.completedWeeks[k]);
  const facilityAccess = features.practiceFacility && league?.complete && progression?.availableWeeks.week9 &&
    progression.unlockedWeeks.week9 && Array.from({length:8}, (_,i) => progression.completedWeeks["week"+(i+1)]).every(Boolean);
  const gamePlanAccess = features.gamePlan && league?.complete && progression?.availableWeeks.week10 &&
    progression.unlockedWeeks.week10 && Array.from({length:9}, (_,i) => progression.completedWeeks["week"+(i+1)]).every(Boolean);
  const ticketAccess = features.ticketOffice && league?.complete && progression?.availableWeeks.week11 &&
    progression.unlockedWeeks.week11 && Array.from({length:10}, (_,i) => progression.completedWeeks["week"+(i+1)]).every(Boolean);
  const offseasonAccess = features.offseason && league?.complete && progression?.availableWeeks.week15 &&
    progression.unlockedWeeks.week15 && Array.from({length:14},(_,i)=>progression.completedWeeks["week"+(i+1)]).every(Boolean);
  const finalAccess = !!offseasonAccess && progression.completedWeeks.week15;
  if (!!league?.offseason!==!!offseasonAccess || !!league?.offseason?.confirmed!==finalAccess ||
      features.boardFinal!==finalAccess || !!league?.boardReports?.meeting4!==finalAccess) projectionError();
  const playoffAccess = features.playoffs && league?.complete && progression?.availableWeeks.week14 &&
    progression.unlockedWeeks.week14 && Array.from({length:13}, (_,i) => progression.completedWeeks["week"+(i+1)]).every(Boolean);
  if (!!league?.playoffs !== !!playoffAccess || league?.playoffs &&
      (league.playoffs.stage===4) !== progression.completedWeeks.week14) projectionError();
  const trainingAccess = features.trainingRoom && league?.complete && progression?.availableWeeks.week13 &&
    progression.unlockedWeeks.week13 && Array.from({length:12}, (_,i) => progression.completedWeeks["week"+(i+1)]).every(Boolean);
  if (!!league?.trainingRoom !== !!trainingAccess || league?.trainingRoom &&
      !!league.trainingRoom.summary !== progression.completedWeeks.week13) projectionError();
  const thirdAccess = features.boardThird && league?.complete && progression?.availableWeeks.week12 &&
    progression.unlockedWeeks.week12 && Array.from({length:11}, (_,i) => progression.completedWeeks["week"+(i+1)]).every(Boolean);
  if (!!league?.boardReports?.meeting3 !== !!thirdAccess || thirdAccess &&
      !!league.boardReports.meeting3.brief.confirmed !== progression.completedWeeks.week12) projectionError();
  if (!!league?.ticketOffice !== !!ticketAccess || league?.ticketOffice &&
      !!league.ticketOffice.summary !== progression.completedWeeks.week11 ||
      league?.gamePlan?.results.some(r=>r.ticket) || league?.fixtures?.results.some(r=>r.ticket)) projectionError();
  if (!!league?.gamePlan !== !!gamePlanAccess || league?.gamePlan &&
      !!league.gamePlan.summary !== progression.completedWeeks.week10 ||
      league?.fixtures?.next?.strategy || league?.fixtures?.results.some(r => r.strategy)) projectionError();
  if (!!league?.practice !== !!facilityAccess || league?.practice &&
      (league.fixtures.results.length === 2) !== progression.completedWeeks.week9 ||
      league?.poll?.checkpoint.startsWith("fixture") && !facilityAccess) projectionError();
  if (league?.simulation) {
    const access = { season: features.currentSeason, opening: pollAccess, nightOff: pollAccess || dayAccess,
      first: dayAccess, second: dayAccess, coach: coachAccess };
    if (!access[league.simulation.stage]) projectionError();
  }
  if (league?.coach && (!coachAccess || (league.coach.stage === "complete") !== progression.completedWeeks.week7) ||
      league?.poll?.checkpoint === "coach" && !["review","complete"].includes(league?.coach?.stage)) projectionError();
  if (league?.gameDay && (!dayAccess || (league.gameDay.stage === "complete") !== progression.completedWeeks.week6)) projectionError();
  if (league?.poll && (!pollAccess && !dayAccess || league.poll.throughRound > 10 && !league.gameDay ||
      !features.currentSeason && (league.poll.media || league.poll.games))) projectionError();
  if (league?.boardReports?.meeting2 && (!features.boardFollowUp || !league.complete || !progression?.availableWeeks.week8 ||
      !progression.unlockedWeeks.week8 || !["week1","week2","week3","week4","week5","week6","week7"].every(k => progression.completedWeeks[k]) ||
      !!league.boardReports.meeting2.brief.confirmed !== progression.completedWeeks.week8)) projectionError();
  if (league?.boardReports?.meeting1 && (!features.boardReports || !league.complete || !progression?.availableWeeks.week4 ||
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
    const timeout = setTimeout(() => controller.abort(), ["student.league.playoffs","student.league.offseason","student.league.boardReport"].includes(request.action) ? Math.max(timeoutMs,90000) : timeoutMs);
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

const coachToken = value => typeof value === "string" && /^[0-9a-f]{32}$/.test(value);

// A batch starts at the last confirmed checkpoint. The server resolves each
// action and checks legality. Check the queue offsets before opening a request.
function checkCoachBatch(change, game) {
  const invalid = () => { throw new ApiError("VALIDATION", "The queued coaching decisions are invalid."); };
  const conflict = () => { throw new ApiError("CONFLICT", "Reload the game to check the saved plays."); };
  if (change.stage !== "call" || !coachToken(change.syncId) || !Array.isArray(change.entries) ||
      !change.entries.length || change.entries.length > 16) invalid();
  if (game?.version !== 3 || game.syncId !== change.syncId) conflict();
  const seen = new Set(game.events.map(e => e.syncNonce));
  let calls = game.calls.length, last = game.events.length - 1;
  for (let i = 0; i < change.entries.length; i++) {
    const entry = change.entries[i];
    const action = entry?.action;
    if (!coachToken(entry?.nonce) || seen.has(entry.nonce) || action?.stage !== "call" ||
        !["choose","delegate"].includes(action.step) || action.frequency === 100 || !Number.isSafeInteger(action.eventIndex) ||
        !Number.isSafeInteger(action.index)) invalid();
    if (action.index !== calls || action.eventIndex <= last ||
        (!i && action.eventIndex !== game.events.length)) conflict();
    last = action.eventIndex;
    seen.add(entry.nonce);
    if (action.step === "choose") calls++;
  }
}

// A personal choice may be followed by assistant plays in the same action.
// Only its last event has the nonce. Never acknowledge a partial group, a
// different game, or a batch that happened to add the same number of rows.
function fixtureKey(league) {
  return league?.trainingRoom ? "trainingRoom" : league?.ticketOffice ? "ticketOffice" : league?.gamePlan ? "gamePlan" : "fixtures";
}
function confirmCoachBatch(previous, confirmed, change, replayed, fixture) {
  const newer = replayed && confirmed.version > previous.version + 1;
  if (!newer && confirmed.version !== previous.version + 1) projectionError();
  const key = fixtureKey(previous.league);
  const prior = fixture ? previous.league[key].next : previous.league.coach;
  const coach = fixture ? confirmed.league?.[key]?.next : confirmed.league?.coach;
  // A receipt read after relocking legitimately withholds the entire game.
  if (!coach && !confirmed.features[fixture ? key === "fixtures" ? "practiceFacility" : key : "coach"] && replayed) return;
  const game = coach?.game;
  if (coach?.gameId !== prior.gameId || game?.syncId !== change.syncId) projectionError();
  let next = prior.game.events.length, calls = prior.game.calls.length;
  for (const {action, nonce} of change.entries) {
    if (next !== action.eventIndex || calls !== action.index) projectionError();
    if (action.step === "choose") {
      const e = game.events[next];
      if (e?.callIndex !== calls || e.play !== action.optionId ||
          (e.aim?.[0] ?? null) !== (action.aim?.[0] ?? null) ||
          (e.aim?.[1] ?? null) !== (action.aim?.[1] ?? null)) projectionError();
      calls++;
    }
    let row, automatic = action.step === "delegate";
    do {
      row = game.events[next++];
      if (!row || row.automatic !== automatic) projectionError();
      automatic = true;
    } while (!row.syncNonce);
    if (row.syncNonce !== nonce) projectionError();
  }
  // A replayed receipt can include later work already saved by another tab.
  if (!newer && (next !== game.events.length || calls !== game.calls.length)) projectionError();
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

  // A call changes only the coached game. A replayed receipt or changed
  // permissions always sends the full record to replace the client snapshot.
  function appendCoach(update) {
    const fixture = pending.action === "student.league.fixture";
    const key = fixtureKey(record.league);
    const previous = fixture ? record.league[key].next : record.league.coach, old = previous.game, delta = object(update.delta);
    const count = pending.change.step === "batch" ?
      pending.change.entries.filter(e => e.action.step === "choose").length : Number(pending.change.step === "choose");
    if (!pending.coachBase || update.gameId !== record.gameId || update.version !== record.version+1 ||
        typeof update.updatedAt !== "string" || !Number.isFinite(Date.parse(update.updatedAt)) ||
        delta.gameId !== previous.gameId || !["call","break","finish"].includes(delta.stage) ||
        delta.events !== old.events.length || delta.calls !== old.calls.length ||
        delta.game?.version !== old.version || ![2,3].includes(old.version) || !Array.isArray(delta.game.events) || !Array.isArray(delta.game.calls) ||
        delta.game.calls.length !== count || (old.syncId && old.syncId !== delta.game.syncId)) projectionError();
    const game = { ...delta.game, events: old.events.concat(delta.game.events), calls: old.calls.concat(delta.game.calls) };
    const coach = validateCoach({ ...previous, stage:delta.stage, game }, previous.sportKey, record.league.roster, fixture);
    if (fixture && ["ticketOffice","trainingRoom"].includes(key)) coach.mode = "play";
    return { ...record, updatedAt:update.updatedAt, version:update.version, league:{ ...record.league, ...(fixture ? {[key]:{...record.league[key],next:coach}} : {coach}) } };
  }

  function offseasonUpdate(update) {
    const market=record.league?.offseason;
    if (pending.action!=="student.league.offseason" || pending.change.step!=="save" || !pending.coachBase ||
        !market || market.confirmed || update.gameId!==record.gameId || update.version!==record.version+1 ||
        !Number.isFinite(Date.parse(update.updatedAt)) ||
        JSON.stringify(update.picks)!==JSON.stringify(pending.change.picks)) projectionError();
    const offseason=validateOffseason({...market,picks:update.picks},record.league);
    return {...record,version:update.version,updatedAt:update.updatedAt,league:{...record.league,offseason}};
  }

  function playoffUpdate(update) {
    const old = record.league?.playoffs, change = pending.change;
    if (pending.action!=="student.league.playoffs" || !pending.coachBase || !old?.field ||
        update.gameId!==record.gameId || update.version!==record.version+1 || !Number.isFinite(Date.parse(update.updatedAt)) ||
        update.stage!==old.stage+Number(change.step==="simulate") || update.stage>=4) projectionError();
    const {stage,picks,results,versions} = update;
    const expected = change.step==="simulate" ? [...old.versions,change.picks] : old.versions;
    const playoffs = validatePlayoffs({stage,picks,results,versions,field:old.field,recap:null},record.league.sportKey);
    if (JSON.stringify(versions)!==JSON.stringify(expected) ||
        JSON.stringify(playoffs.results.slice(0,old.results.length))!==JSON.stringify(old.results) ||
        JSON.stringify(picks)!==JSON.stringify(globalThis.BracketCore.advance(old.field,change.picks,results))) projectionError();
    return {...record,version:update.version,updatedAt:update.updatedAt,league:{...record.league,playoffs}};
  }

  function trainingUpdate(update) {
    const room = record.league?.trainingRoom;
    if (pending.action !== "student.league.fixture" || !pending.coachBase || !room?.next ||
        pending.change.stage !== "pregame" || !["plan","start"].includes(pending.change.step) ||
        update.gameId !== record.gameId || update.version !== record.version+1 ||
        !Number.isFinite(Date.parse(update.updatedAt)) || update.next?.gameId !== room.next.gameId ||
        !!update.next.game !== (pending.change.step === "start") ||
        JSON.stringify(update.plan) !== JSON.stringify(pending.change.levels || room.plan)) projectionError();
    const trainingRoom = trainingProjection({...room,players:update.players,plan:update.plan,next:update.next},record.league);
    return {...record,version:update.version,updatedAt:update.updatedAt,league:{...record.league,trainingRoom}};
  }

  async function confirmSave() {
    try {
      let data;
      for (let attempt = 0; ; attempt++) {
        try { data = await api.send(pending); break; }
        catch (error) {
          // With one script lock, synchronized class bursts can outlast two
          // lock waits. Only a definite BUSY permits automatic resubmission.
          const limit = pending.change?.stage === "call" && record.league?.coach?.game?.version === 3 ? 6 : 2;
          if (!["student.league.coach","student.league.fixture","student.league.practice","student.league.playoffs","student.league.offseason"].includes(pending.action) || error.code !== "BUSY" || attempt >= limit) throw error;
          await new Promise(resolve => setTimeout(resolve, (attempt+1)*400 + Math.random()*500));
        }
      }
      const confirmed = data.offseasonUpdate ? offseasonUpdate(data.offseasonUpdate) : data.playoffUpdate ? playoffUpdate(data.playoffUpdate) : data.trainingUpdate ? trainingUpdate(data.trainingUpdate) : data.coachUpdate ? appendCoach(data.coachUpdate) : validateRecord(data.record);
      if (confirmed.gameId !== record.gameId) {
        throw new ApiError("TRANSPORT", "The returned record does not match this session.", { uncertain: true });
      }
      if (["student.league.coach","student.league.fixture"].includes(pending.action) && pending.change.step === "batch") {
        confirmCoachBatch(record, confirmed, pending.change, !data.coachUpdate && data.replayed === true, pending.action === "student.league.fixture");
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
        pending = api.makeRequest("student.league.seasonAdvance", { accessCode, confirmed: true, expectedVersion: record.version });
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
        const feature = meeting === "meeting4" ? "boardFinal" : meeting === "meeting3" ? "boardThird" : meeting === "meeting2" ? "boardFollowUp" :
          meeting === meeting1.id ? "boardReports" : null;
        const invalid = () => new ApiError("VALIDATION", "Check your evidence selections before saving the report.");
        if (!feature || meeting !== meeting1.id && edits?.version !== 2 || typeof confirmed !== "boolean" ||
            ["meeting3","meeting4"].includes(meeting) && edits.start !== undefined) throw invalid();
        const report = record.league?.boardReports?.[meeting];
        if (!record.features[feature] || !report) throw new ApiError("FEATURE_LOCKED", "This activity is currently locked.");
        let selection;
        if (edits?.version === 2) {
          if (edits.start === true && !confirmed && report.brief && !report.brief.bank) selection = { version: 2, start: true };
          else {
            try { globalThis.MeetingData.resolve(report.brief.bank, edits.choices, confirmed); } catch { throw invalid(); }
            selection = { version: 2, choices: { ...edits.choices } };
          }
        } else {
          selection = reportSelection(edits);
          if (!selection || report.brief?.bank || confirmed && !selectedEvidence(report.evidence, selection).complete) throw invalid();
        }
        pending = api.makeRequest("student.league.boardReport", { accessCode, meeting, selection, confirmed, expectedVersion: record.version });
        return confirmSave();
      });
    },
    replayFixture(fixtureId) {
      return exclusive(async () => {
        const owner = record?.league?.trainingRoom?.results.some(r=>r.gameId === fixtureId) ? "trainingRoom" :
          record?.league?.ticketOffice?.results.some(r=>r.gameId === fixtureId) ? "ticketOffice" :
          record?.league?.gamePlan?.results.some(r => r.gameId === fixtureId) ? "gamePlan" : "practiceFacility";
        if (!accessCode || !record?.features[owner]) throw new ApiError("FEATURE_LOCKED","This recording is locked.");
        const data = await api.send(api.makeRequest("student.replay", {accessCode,fixtureId}));
        const replay = validateCoach(data.replay,record.league.sportKey,record.league.roster,true);
        if (replay.gameId !== fixtureId || replay.stage !== "complete") projectionError();
        return replay;
      });
    },
    savePractice(change) {
      return exclusive(async () => {
        if (!accessCode || !record?.features.practiceFacility || !record.progression?.availableWeeks.week9)
          throw new ApiError("FEATURE_LOCKED","Practice Facility is locked.");
        if (pending) throw new ApiError("PENDING","Resolve the pending save first.");
        if (change?.type !== "plan" || !validPracticeMinutes(change.minutes))
          throw new ApiError("VALIDATION","Assign exactly 60 minutes in five-minute steps.");
        pending = api.makeRequest("student.league.practice",{accessCode,expectedVersion:record.version,
          change:{type:"plan",minutes:change.minutes.slice()}});
        return confirmSave();
      });
    },
    saveOffseason(change) {
      return exclusive(async () => {
        if (!accessCode || !record) throw new ApiError("AUTH", "Log in first.");
        if (pending) throw new ApiError("PENDING", "Resolve the pending save first.");
        if (!record.features.offseason || !record.progression?.availableWeeks.week15 ||
            record.league?.offseason?.confirmed!==false) throw new ApiError("FEATURE_LOCKED", "Reload your contracts before continuing.");
        const bits = flags => Object.keys(flags).sort().map(key => +flags[key]).join("");
        pending = api.makeRequest("student.league.offseason", {accessCode,expectedVersion:record.version,
          coachBase:bits(record.weeks)+"/"+bits(record.features),change:{step:change.step,picks:change.picks.slice()}});
        return confirmSave();
      });
    },
    savePlayoffs(change) {
      return exclusive(async () => {
        if (!accessCode || !record) throw new ApiError("AUTH", "Log in first.");
        if (pending) throw new ApiError("PENDING", "Resolve the pending save first.");
        if (!record.features.playoffs || !record.progression?.availableWeeks.week14 ||
            change.stage !== record.league?.playoffs?.stage) throw new ApiError("FEATURE_LOCKED", "Reload the tournament before continuing.");
        const bits = flags => Object.keys(flags).sort().map(key => +flags[key]).join("");
        pending = api.makeRequest("student.league.playoffs", {accessCode,expectedVersion:record.version,
          coachBase:bits(record.weeks)+"/"+bits(record.features),change:structuredClone(change)});
        return confirmSave();
      });
    },
    saveFixture(change) { return this.saveCoach(change,true); },
    saveCoach(change, fixture = false) {
      return exclusive(async () => {
        if (!accessCode || !record) throw new ApiError("AUTH", "Log in first.");
        if (pending) throw new ApiError("PENDING", "Resolve the pending save first.");
        const key = fixture ? fixtureKey(record.league) : "coach";
        const week = {trainingRoom:"week13",ticketOffice:"week11",gamePlan:"week10",fixtures:"week9",coach:"week7"}[key];
        const coach = fixture ? record.league?.[key]?.next : record.league?.coach;
        if (!record.features[key === "fixtures" ? "practiceFacility" : key] ||
            !record.progression?.availableWeeks[week] || !coach || change?.stage !== coach.stage) throw new ApiError("FEATURE_LOCKED", "This coaching step is closed.");
        if (change.step === "batch") checkCoachBatch(change, coach.game);
        const compact = change.stage === "call" && coach.game.version >= 2 ||
          key === "trainingRoom" && change.stage === "pregame" && ["plan","start"].includes(change.step);
        const bits = flags => Object.keys(flags).sort().map(key => +flags[key]).join("");
        const base = compact ? {coachBase: bits(record.weeks) + "/" + bits(record.features)} : {};
        pending = api.makeRequest(fixture ? "student.league.fixture" : "student.league.coach", { accessCode, ...base, change: structuredClone(change), expectedVersion: record.version });
        return confirmSave();
      });
    },
    saveGameDay(change) {
      return exclusive(async () => {
        if (!accessCode || !record) throw new ApiError("AUTH", "Log in first.");
        if (pending) throw new ApiError("PENDING", "Resolve the pending save first.");
        if (!record.features.gameDay || !record.progression?.availableWeeks.week6 ||
            change?.stage !== record.league?.gameDay?.stage) throw new ApiError("FEATURE_LOCKED", "This Game Day step is closed.");
        pending = api.makeRequest("student.league.gameDay", { accessCode, change: structuredClone(change), expectedVersion: record.version });
        return confirmSave();
      });
    },
    advancePoll(checkpoint) {
      return exclusive(async () => {
        if (!accessCode || !record) throw new ApiError("AUTH", "Log in first.");
        if (pending) throw new ApiError("PENDING", "Resolve the pending save first.");
        if (!record.features.coachesPoll || !record.progression?.availableWeeks.week5) throw new ApiError("FEATURE_LOCKED", "The Coaches Poll is currently locked.");
        const poll = record.league?.poll;
        if (!["opening", "nightOff"].includes(checkpoint) || (checkpoint === "nightOff" && !poll?.ballot?.confirmed))
          throw new ApiError("VALIDATION", "Submit your ballot before advancing to the night off.");
        if (poll && (checkpoint === "opening" || poll.checkpoint === checkpoint)) return record;
        pending = api.makeRequest("student.league.pollAdvance", { accessCode, checkpoint, expectedVersion: record.version });
        return confirmSave();
      });
    },
    saveBallot(order, evidenceId = null, confirmed = false) {
      return exclusive(async () => {
        if (!accessCode || !record) throw new ApiError("AUTH", "Log in first.");
        if (pending) throw new ApiError("PENDING", "Resolve the pending save first.");
        const poll = record.league?.poll;
        if (!record.features.coachesPoll || !poll) throw new ApiError("FEATURE_LOCKED", "The Coaches Poll is currently locked.");
        if (!Array.isArray(order) || new Set(order).size !== order.length || order.some(id => !poll.teams.some(team => team.id === id)) ||
            typeof confirmed !== "boolean" || confirmed && (order.length !== poll.teams.length || !evidenceId) ||
            evidenceId !== null && !poll.evidence.some(item => item.id === evidenceId && item.teamId === order[0]))
          throw new ApiError("VALIDATION", "Rank each team once and choose evidence for your number one team.");
        pending = api.makeRequest("student.league.ballot", { accessCode, order: [...order], evidenceId, confirmed, expectedVersion: record.version });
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

// Coach broadcasts are public records, never serialized engine cursors.
// Discard anything outside the display contract, including simulation inputs.
function observedPlay(row) {
  if (!Array.isArray(row) || row.length !== 3 || ![0,1].includes(row[0]) || ![0,1].includes(row[1]) ||
      !Number.isFinite(row[2]) || Math.abs(row[2]) > 100) projectionError();
  return row.slice();
}
function checkStrategy(raw, mode, posted = false) {
  const {number:gameNumber,original,current,matrix,estimate,breakIndex} = object(raw);
  if (![1,2].includes(gameNumber) || ![original,current].every(x=>Number.isInteger(x) && x%5===0 && x>=0 && x<=100) ||
      !Array.isArray(matrix) || matrix.length !== 2 ||
      !matrix.every(r=>Array.isArray(r) && r.length===2 && r.every(Number.isFinite)) ||
      number(estimate)>1 || (breakIndex === null ? posted || current!==original :
        !number(breakIndex,true) || breakIndex>16000)) projectionError();
  const result = {number:gameNumber,original,current,matrix:matrix.map(r=>r.slice()),estimate,breakIndex};
  if (posted) {
    result.score = list(raw.score,2,x=>number(x,true));
    if (result.score.length !== 2) projectionError();
    let previous = -1;
    for (const phase of ["before","after"]) result[phase] = list(raw[phase],16000,row=>{
      if (!Array.isArray(row) || row.length !== 5 || number(row[0],true) <= previous ||
          row[0] >= 16000 || (row[0]<breakIndex) !== (phase==="before") ||
          (mode==="simulate" && !row[4])) projectionError();
      previous = row[0];
      return [previous,...observedPlay(row.slice(1,4)),boolean(row[4])];
    });
  }
  return result;
}

export function validateCoach(raw, sportKey, roster, fixture = false) {
  const minimum = fixture ? 0 : 8;
  if (fixture && (raw?.minimumCalls !== 0 || raw.review || raw.film || raw.stage === "review" ||
      raw.game && raw.game.version !== 3)) projectionError();
  const v = object(raw), count = x => number(x, true);
  const side = n => n === 0 || n === 1 ? n : projectionError();
  const chance = x => number(x) <= 1 ? x : projectionError();
  const pair = (rows, read) => {
    const out = list(rows, 2, read);
    if (out.length !== 2) projectionError();
    return out;
  };
  const id = x => text(x, 100);
  const ids = xs => list(xs, 50, id);
  const optional = x => x == null ? null : id(x);
  const forecast = x => ({win: chance(x.win), draw: chance(x.draw)});
  if (v.version !== 1 || v.sportKey !== sportKey || !["pregame","call","break","finish","review","complete"].includes(v.stage)) projectionError();
  const strategy = v.strategy ? checkStrategy(v.strategy,v.mode) : null;
  if (strategy ? !fixture || (v.stage === "pregame" ? v.mode !== null :
      !["play","simulate"].includes(v.mode) || v.mode === "simulate" && v.stage !== "break") :
      v.stage==="break" || v.game?.atBreak !== undefined) projectionError();
  const teams = pair(v.teams, t => ({
    ...seasonTeamProjection(t), nickname: text(t.nickname, 80), wins: count(t.wins), losses: count(t.losses),
    draws: count(t.draws), played: count(t.played), form: text(t.form, 50), pollRank: count(t.pollRank),
    elo: number(t.elo), eloRank: count(t.eloRank), customRank: count(t.customRank),
    strength: text(t.strength, 500), weakness: text(t.weakness, 500)
  }));
  const live = v.game?.version === 3;
  const synced = live && v.game.syncId !== undefined;
  if (synced && !coachToken(v.game.syncId)) projectionError();
  const markers = new Set();
  const samples = xs => list(xs, 8192, n => count(n) <= 4294967295 ? n : projectionError());
  const players = pair(v.players, xs => list(xs, 50, p => ({
    id: id(object(p).id), name: text(p.name, 150), number: text(p.number, 5),
    position: text(p.position, 15), positionLabel: text(p.positionLabel, 80), ...(live ? {stats:seasonStatistics(p.stats)} : {}),
    ...(fixture && p.workload !== undefined ? {workload:[0,1,2,3].includes(p.workload) ? p.workload : projectionError()} : {}),
    ...(fixture && p.form ? {form:list(p.form, 16, n => Number.isFinite(n) && Math.abs(n) <= 1 ? n : projectionError())} : {})
  })));
  const starters = pair(v.starters, ids);
  const starterIds = ids(v.starterIds);
  const slots = list(v.slots, 40, s => ({
    position: id(object(s).position), positionLabel: id(s.positionLabel), eligibleIds: ids(s.eligibleIds)
  }));
  if (teams[0].id !== "student" || teams[1].id === "student" || players[0].length !== roster.length ||
      players[0].some(p => !roster.some(q => q.id === p.id && q.position === p.position)) ||
      players.some((xs,i) => new Set(xs.map(p => p.id)).size !== xs.length ||
        new Set(xs.map(p => p.number)).size !== xs.length || starters[i].some(k => !xs.some(p => p.id === k))) ||
      starterIds.length !== slots.length || new Set(starterIds).size !== slots.length ||
      slots.some((slot,i) => !slot.eligibleIds.includes(starterIds[i]))) projectionError();
  function actors(x) {
    return {side: side(x.side), playerId: optional(x.playerId), passerId: optional(x.passerId), defenderId: optional(x.defenderId)};
  }
  const modern = live || v.game?.version === 2;
  function event(x, complete) {
    const row = {
      ...actors(object(x)), active: pair(x.active, ids), period: text(x.period, 40), clock: text(x.clock, live ? 500 : 40),
      clockEnd: text(x.clockEnd, live ? 500 : 40), seconds: number(x.seconds), scoreBefore: pair(x.scoreBefore, count),
      callIndex: x.callIndex == null ? null : count(x.callIndex),
      targets: Object.fromEntries(list(Object.entries(object(x.targets)), 40, ([key, value]) => [id(key), optional(value)]))
    };
    for (const key of ["yard","gain","down","toGo","outs","hit"]) {
      if (x[key] != null) row[key] = typeof x[key] === "boolean" ? x[key] : typeof x[key] === "string" ? id(x[key]) : finiteOrNull(x[key]);
    }
    if (modern) {
      for (const key of ["automatic","tryPoint"]) if (x[key] != null) row[key] = boolean(x[key]);
      if (x.route != null) row.route = id(x.route);
      if (x.server != null) row.server = side(x.server);
      if (x.receiver != null) row.receiver = id(x.receiver);
    }
    if (x.isCorner != null) row.isCorner = boolean(x.isCorner);
    if (x.bases) row.bases = list(x.bases, 3, optional);
    if (x.batterId) row.batterId = id(x.batterId);
    if (!complete) return row;
    if (live) {
      if (x.tactic !== undefined) {
        if (!strategy) projectionError();
        row.tactic = observedPlay(x.tactic);
        if (x.tacticAutomatic !== undefined) row.tacticAutomatic = boolean(x.tacticAutomatic);
      }
      if (x.syncNonce !== undefined) {
        if (!synced || !coachToken(x.syncNonce) || markers.has(x.syncNonce)) projectionError();
        markers.add(x.syncNonce);
        row.syncNonce = x.syncNonce;
      }
      if (x.aim != null && (!Array.isArray(x.aim) || x.aim.length!==2 || ![377,441,505].includes(x.aim[0]) || ![313,393,473].includes(x.aim[1]))) projectionError();
      Object.assign(row,{choice:count(x.choice),film:samples(x.film),aim:x.aim?.slice()||null,plan:x.plan==null?null:text(x.plan,200),
        kinds:list(x.kinds,500,([k,s])=>[id(k),s==null?null:side(s)])});
    }
    return { ...row, ...forecast(x), play: id(x.play), ...(live ? {} : {success: boolean(x.success), result: id(x.result)}),
      title: text(x.title, 150), description: live ? "" : text(x.description, 500), headline: text(x.headline, 150),
      outcome: text(x.outcome, live ? 4096 : 500), score: pair(x.score, count),
      beats: live ? [] : list(x.beats, 20, b => [chance(b[0]), text(b[1], 500)]),
      deltas: list(x.deltas, 100, ([s,k,values]) => [side(s), id(k), Object.fromEntries(
        Object.entries(object(values)).map(([key,n]) => {
          if (!/^[a-z][a-zA-Z0-9]{0,40}$/.test(key) || key === "constructor") projectionError();
          return [key, live && Number.isSafeInteger(n) && statKeys.has(key) ? n : number(n)];
        })
      )])
    };
  }
  function call(c, resolved) {
    const options = list(object(c).options, modern ? 4 : 3, o => {
      const branches = list(object(o).branches, 20, b => ({
        label: text(object(b).label, 250), chance: chance(b.chance), ...forecast(b)
      }));
      if (Math.abs(branches.reduce((a,b) => a + b.chance, 0) - 1) > 1e-5) projectionError();
      return {...actors(o), ...forecast(o), id: id(o.id), play: id(o.play), label: text(o.label, 120),
        ...(o.gain == null ? {} : {gain: number(o.gain)}), chance: chance(o.chance), description: text(o.description, live ? 2048 : 500), ...(live ? {display:o.display==null?null:text(o.display,150)} : {}), branches};
    });
    if (options.length < 2 || resolved && !options.some(o => o.id === c.selection)) projectionError();
    return { ...forecast(c), ...(modern ? {closeReturn:boolean(c.closeReturn)} : {}), options, event: event(c.event, false), eventIndex: count(c.eventIndex), title: text(c.title, 150),
      metric: text(c.metric, 120), situation: text(c.situation, 500), contextLabel: text(c.contextLabel, 150),
      contextValue: text(c.contextValue, 150), ...(resolved ? { selection: id(c.selection), outcome: text(c.outcome, live ? 4096 : 500),
        afterWin: chance(c.afterWin), afterDraw: chance(c.afterDraw) } : {}) };
  }
  const g = v.game, game = !g ? null : {
    ...(live ? {opening:samples(g.opening),resume:boolean(g.resume),reason:text(g.reason,500),
      activePlan:g.activePlan==null?null:side(g.activePlan)} : {}),
    ...forecast(g), ...(modern ? { version:live?3:2, frequency:count(g.frequency), returnClose:boolean(g.returnClose),
      awaitingControls:live?false:boolean(g.awaitingControls), automaticCount:count(g.automaticCount) } : {}),
    statsVersion: live ? 4 : modern ? 3 : g.statsVersion === 2 ? 2 : 1, finished: boolean(g.finished), score: pair(g.score, count), segmentStart: count(g.segmentStart),
    events: list(g.events, live ? 16000 : modern ? 2400 : 1200, x => event(x, true)), calls: list(g.calls, live ? 16000 : modern ? 2400 : 3, c => call(c, true)),
    pending: g.pending ? call(g.pending, false) : null
  };
  if (strategy && game) {
    game.atBreak = boolean(g.atBreak);
    if (g.breakScore) game.breakScore = pair(g.breakScore,count);
    if (game.atBreak !== (v.stage === "break") ||
        !!game.breakScore !== (game.atBreak || strategy.breakIndex !== null) ||
        (strategy.breakIndex === null ? game.finished : game.atBreak || strategy.breakIndex > game.events.length) ||
        (v.mode === "simulate" && game.calls.length)) projectionError();
  }
  if (synced) game.syncId = g.syncId;
  if (live && g.resumeNonce !== undefined) {
    if (g.resumeNonce !== null && (!game.resume || game.frequency !== 0 || !markers.has(g.resumeNonce))) projectionError();
    game.resumeNonce = g.resumeNonce;
  }
  if (synced && game.activePlan !== null && g.policy == null) projectionError();
  if (live && g.policy !== undefined) {
    if (!synced) projectionError();
    if (g.policy === null) {
      game.policy = null;
    } else {
      const p = object(g.policy);
      if (game.finished || game.calls.length < minimum || p.scope !== "game" || p.one !== false ||
          ![25,50,75].includes(p.frequency) || p.frequency !== game.frequency ||
          p.plan !== game.activePlan || p.returnClose !== game.returnClose) projectionError();
      game.policy = {scope:"game", plan:side(p.plan), frequency:p.frequency, returnClose:game.returnClose,
        watch:boolean(p.watch), key:text(p.key,200), half:p.half === null ? null : text(p.half,200), one:false};
    }
  }
  if (modern) {
    const n = game.calls.length;
    if (g.statsVersion !== (live ? 4 : 3) || ![0,25,50,75,100].includes(game.frequency) ||
        game.finished && n < minimum || game.awaitingControls && (n !== 8 || game.finished) ||
        (n < minimum || game.awaitingControls) && (game.frequency !== 50 || !game.returnClose) ||
        game.pending && (game.pending.event.callIndex !== n ||
          !live && game.pending.closeReturn && (n < 8 || !game.returnClose || game.awaitingControls || game.frequency === 100)) ||
        game.automaticCount !== game.events.filter(e => e.automatic).length ||
        game.events.some((e,i) => e.callIndex != null && (e.automatic || game.calls[e.callIndex]?.eventIndex !== i)) ||
        game.calls.some((c,i) => c.event.callIndex !== i || !live && c.closeReturn && i < 8 ||
          c.selection !== game.events[c.eventIndex]?.play || c.outcome !== game.events[c.eventIndex]?.outcome ||
          i && game.calls[i-1].eventIndex >= c.eventIndex)) projectionError();
  }
  if (live && (game.events.some((e,i) => e.choice>3 || e.play!=="play-"+e.choice ||
      e.automatic!==!!e.plan || e.automatic!==(e.callIndex===null) ||
      e.scoreBefore.some((s,j)=>s!==(i?game.events[i-1].score[j]:0)) ||
      e.deltas.some(([side,id])=>!players[side].some(p=>p.id===id))) ||
      game.score.some((n,i)=>n!==(game.events.at(-1)?.score[i]??0)))) projectionError();
  // Film IDs refer to chronological rows, including plays with no personal
  // call. Admit only the display fields for this recording and its menu.
  function filmProjection(raw, complete) {
    const f = object(raw);
    if (!live || !game.finished || v.stage !== (complete ? "complete" : "review") ||
        f.version !== "film-v1" || f.gameId !== v.gameId || f.catalog !== 1 || f.selector !== 1) projectionError();
    const revision = game.syncId && game.syncId !== "0".repeat(32)
      ? game.syncId : "original-" + game.opening.slice(0, 3).join("-");
    if (f.recording !== revision + "-" + game.events.length) projectionError();
    let last = -1;
    const clips = list(f.clips, 3, item => {
      const x = object(item), totals = x.origin === "totals";
      const emphases = list(x.emphases, 3, e => ({
        id: id(object(e).id), label: text(e.label, 150), detail: text(e.detail, 500)
      }));
      if (emphases.length < 2 || new Set(emphases.map(e => e.id)).size !== emphases.length) projectionError();
      const options = list(x.options, 4, o => ({
        label: text(object(o).label, 150), chance: o.chance === null ? null : chance(o.chance),
        display: text(o.display, 160), target: text(o.target, 200), description: text(o.description, 2048)
      }));
      const clip = { id:id(x.id), skill:id(x.skill), title:text(x.title, 150), drill:text(x.drill, 150),
        help:text(x.help, 600), phase:text(x.phase, 150), context:text(x.context, 600),
        score:pair(x.score, count), action:text(x.action, 150), outcome:text(x.outcome, 4096),
        metric:text(x.metric, 200), comparable:boolean(x.comparable), options, emphases, origin:id(x.origin) };
      const numeric = ["start","anchor","end","choice","n","total","win","draw"];
      if (totals) {
        if (f.clips.length !== 1 || x.id !== "totals" || options.length || x.owner !== null ||
            numeric.some(k => x[k] !== null) || clip.score.some((s, i) => s !== game.score[i])) projectionError();
        for (const k of numeric) clip[k] = null;
        clip.owner = null;
      } else {
        for (const k of numeric) clip[k] = k === "win" || k === "draw" ? chance(x[k]) : count(x[k]);
        const e = game.events[clip.anchor], prior = game.events[clip.anchor - 1];
        const call = e && !e.automatic ? game.calls[e.callIndex] : null;
        if (!e || clip.id !== "event-" + clip.anchor || clip.start <= last || clip.start > clip.anchor ||
            clip.anchor > clip.end || clip.end >= game.events.length ||
            x.owner !== (e.automatic ? "staff" : "student") ||
            clip.origin !== (e.automatic ? "reconstructed" : "recorded") ||
            clip.choice !== e.choice || options.length < 2 || options[clip.choice]?.label !== e.title ||
            clip.action !== e.title || clip.outcome !== e.outcome || clip.phase !== e.period.replace(/\s+•\s+/, " · ") ||
            clip.score.some((s, i) => s !== e.scoreBefore[i]) ||
            prior && (clip.win !== prior.win || clip.draw !== prior.draw) ||
            !e.automatic && (!call || call.eventIndex !== clip.anchor || call.options.length !== options.length) ||
            options.some((o,i) => o.chance === null || o.display !== "" || clip.comparable && o.target !== clip.metric ||
              call && (call.options[i].label !== o.label || call.options[i].chance !== o.chance ||
                call.options[i].description !== o.description)) ||
            !clip.n || clip.n > clip.total || clip.total > game.events.length) projectionError();
        clip.owner = x.owner;
        last = clip.end;
      }
      return clip;
    });
    const film = { version:f.version, gameId:f.gameId, recording:f.recording, selector:1, catalog:1, clips };
    if (complete) {
      const clip = clips.find(x => x.id === f.clipId);
      if (!clip || clip.skill !== f.skill || f.minutes !== 30 ||
          !clip.emphases.some(e => e.id === f.emphasisId)) projectionError();
      Object.assign(film, {clipId:f.clipId, skill:f.skill, emphasisId:f.emphasisId, minutes:30});
    }
    return film;
  }
  const scheduled = v.review?.version === "film-v1";
  const review = scheduled ? filmProjection(v.review, true) :
    v.review ? { defend: count(v.review.defend), reconsider: count(v.review.reconsider) } : null;
  const film = scheduled ? review : v.film ? filmProjection(v.film, false) : null;
  if (!!review !== (!fixture && v.stage === "complete") || !game !== (v.stage === "pregame") ||
      game && (game.finished !== !["call","break"].includes(v.stage) || game.finished === !!game.pending ||
        game.segmentStart > game.events.length || game.pending && game.pending.eventIndex !== game.events.length ||
        game.calls.some((c,i) => game.events[c.eventIndex]?.callIndex !== i)) ||
      review && !scheduled && (v.review.version !== undefined || review.defend === review.reconsider ||
        !game.calls[review.defend] || !game.calls[review.reconsider])) projectionError();
  return {version: 1, sportKey, stage: v.stage, ...(strategy ? {strategy,mode:v.mode} : {}),
    ...(fixture ? {minimumCalls:0,practiceMinutes:practiceMinutes(v.practiceMinutes),
      ...(v.preview ? {preview:simulationPreview(v.preview,roster)} : {})} : {}), home: side(v.home), gameId: id(v.gameId), round: count(v.round),
    date: id(v.date), teams, players, starters, starterIds, slots, ...forecast(v), pollNumber: count(v.pollNumber),
    rankingName: id(v.rankingName), game, review, ...(film ? { film } : {}), plan: v.plan ? {starterId: id(v.plan.starterId),
      reserveId: id(v.plan.reserveId), direction: id(v.plan.direction), applies: boolean(v.plan.applies)} : null};
}
