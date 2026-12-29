/* Pure request validation and storage rules. No Google services are used here. */
var SportsStorage = (function () {
  'use strict';

  var API_VERSION = 1;
  var MAX_BODY_BYTES = 16 * 1024;
  var MAX_GAMES = 999;
  var MAX_RECEIPTS = 16;
  var SAVE_SCHEMA_VERSION = 3;
  var FEATURE_NAMES = ['teamStats', 'advancedAnalytics', 'gameLog', 'recruiting'];
  var WEEK_KEYS = Array.from({ length: 16 }, function (_, index) { return 'week' + (index + 1); });
  // New weekly mechanics must register their features and a recorded completion
  // fact. Prerequisites always include every earlier week, not just open weeks.
  var WEEK_FEATURES = {
    week1: ['recruiting', 'recruitingHistory'],
    week2: ['statisticalRates', 'playerComparisons', 'startingLineup'],
    week3: ['currentSeason', 'performanceAnalysis', 'playingTime'],
    week4: ['boardReports'],
    week5: ['coachesPoll'],
    week6: ['gameDay'],
    week7: ['coach'],
    week8: ['boardFollowUp'],
    week9: ['practiceFacility'],
    week10: ['gamePlan'],
    week11: ['ticketOffice'],
    week12: ['boardThird'],
    week13: ['trainingRoom'],
    week14: ['playoffs'],
    week15: ['offseason', 'boardFinal']
  };
  var WEEK_RULES = WEEK_KEYS.map(function (key) {
    return { key: key, implemented: !!WEEK_FEATURES[key], features: WEEK_FEATURES[key] || [] };
  });
  // Legacy IDs remain valid so existing records retain their original sport.
  var SPORTS = ['basketball', 'soccer', 'baseball', 'softball', 'volleyball', 'football',
    'mens-basketball', 'womens-basketball', 'mens-soccer', 'womens-soccer', 'mens-volleyball', 'womens-volleyball'];
  var LOGOS = ['foxes', 'comets', 'summit', 'tempest', 'wings', 'breakers', 'royals', 'pilots', 'mustangs', 'anchors', 'guardians', 'inferno'];
  var BRANDING_FIELDS = ['homeCity', 'nickname', 'primaryColor', 'secondaryColor', 'logoId'];
  var TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
  var HASH_PATTERN = /^[0-9a-f]{64}$/;
  var GAME_PATTERN = /^league-[0-9]{3}$/;
  var UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  var SAFE_ERROR_TAG = {};

  function fail(code, message, retryable) {
    var error = new Error(message);
    error.storageErrorTag = SAFE_ERROR_TAG;
    error.storageCode = code;
    error.storageRetryable = retryable === true;
    throw error;
  }

  function plainObject(value) {
    return value !== null && Object.prototype.toString.call(value) === '[object Object]';
  }

  function requireFields(value, allowed) {
    if (!plainObject(value) || Object.keys(value).some(function (key) {
      return allowed.indexOf(key) === -1;
    })) {
      fail('VALIDATION', 'The request contains unsupported fields.', false);
    }
    allowed.forEach(function (field) {
      if (!Object.prototype.hasOwnProperty.call(value, field)) {
        fail('VALIDATION', 'The request is missing a required field.', false);
      }
    });
  }

  function validSport(value, allowNull) {
    return (allowNull && value === null) || SPORTS.indexOf(value) !== -1;
  }

  function validVersion(value) {
    return Number.isSafeInteger(value) && value >= 0;
  }

  function defaultDraft() {
    return { homeCity: '', nickname: '', primaryColor: '#0D2C6C', secondaryColor: '#61AEE1', logoId: 'mustangs' };
  }

  function normalizeName(value, maximum, required) {
    if (typeof value !== 'string') fail('VALIDATION', 'Team names must be text.', false);
    var normalized = value.normalize('NFKC').trim().replace(/\s+/g, ' ');
    if (Array.from(normalized).length > maximum ||
        !/^[\p{L}\p{M}\p{N} .'’&-]*$/u.test(normalized) || (required && normalized.length === 0)) {
      fail('VALIDATION', 'Use a valid home city and team nickname within the name length limits.', false);
    }
    return normalized;
  }

  function normalizeBranding(value, required) {
    requireFields(value, BRANDING_FIELDS);
    if (typeof value.primaryColor !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(value.primaryColor) ||
        typeof value.secondaryColor !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(value.secondaryColor) ||
        typeof value.logoId !== 'string' || LOGOS.indexOf(value.logoId) === -1) {
      fail('VALIDATION', 'Choose supported team colors and a team logo.', false);
    }
    return {
      homeCity: normalizeName(value.homeCity, 48, required),
      nickname: normalizeName(value.nickname, 32, required),
      primaryColor: value.primaryColor.toUpperCase(),
      secondaryColor: value.secondaryColor.toUpperCase(),
      logoId: value.logoId
    };
  }

  function brandingFrom(value) {
    var branding = {};
    BRANDING_FIELDS.forEach(function (key) { branding[key] = value[key]; });
    return branding;
  }

  function storedBranding(value, required) {
    if (!plainObject(value)) throw new Error('Stored branding is invalid.');
    try {
      return Object.assign({}, value, normalizeBranding(brandingFrom(value), required));
    } catch (error) {
      throw new Error('Stored branding is invalid.');
    }
  }

  function normalizeState(state, coaching) {
    if (!plainObject(state) || !validVersion(state.version) || !validSport(state.sport, true) ||
        typeof state.updatedAt !== 'string' || !Array.isArray(state.receipts) || state.receipts.length > MAX_RECEIPTS ||
        (state.saveSchemaVersion !== undefined && [1, 2, SAVE_SCHEMA_VERSION].indexOf(state.saveSchemaVersion) === -1)) {
      throw new Error('Stored record does not match the storage schema.');
    }
    // Normalization adds schema fields without changing the original object, record
    // version, timestamp, receipts, or unrelated server-only attributes.
    var organization = null;
    if (state.organization !== undefined && state.organization !== null) {
      var raw = state.organization;
      if (!plainObject(raw) || typeof raw.organizationId !== 'string' || !UUID_PATTERN.test(raw.organizationId) ||
          !validSport(raw.sport, false) || raw.sport !== state.sport || raw.creationStatus !== 'created' ||
          typeof raw.createdAt !== 'string') throw new Error('Stored organization is invalid.');
      organization = storedBranding(raw, true);
    }
    var draft = state.teamDraft === undefined ?
      (organization ? brandingFrom(organization) : defaultDraft()) : storedBranding(state.teamDraft, false);
    var stage = state.stage === undefined ?
      (organization ? 'team-home' : (state.sport === null ? 'sport-selection' : 'team-creation')) : state.stage;
    if ((organization && stage !== 'team-home') ||
        (!organization && stage !== 'sport-selection' && stage !== 'team-creation') ||
        (!organization && stage === 'team-creation' && state.sport === null) ||
        (!organization && stage === 'sport-selection' && state.sport !== null) ||
        (organization && JSON.stringify(brandingFrom(draft)) !== JSON.stringify(brandingFrom(organization)))) {
      throw new Error('Stored onboarding stage is inconsistent.');
    }
    var league = state.league == null ? null : state.league;
    if (league && (!organization || typeof LeagueCore === 'undefined')) throw new Error('Stored league is invalid.');
    if (league) league = LeagueCore.validate(league, organization, coaching);
    return Object.assign({}, state, {
      saveSchemaVersion: SAVE_SCHEMA_VERSION,
      stage: stage,
      teamDraft: draft,
      organization: organization,
      league: league,
      receipts: state.receipts.slice()
    });
  }

  function constantEqual(left, right) {
    if (typeof left !== 'string' || typeof right !== 'string') return false;
    var difference = left.length ^ right.length;
    var length = Math.max(left.length, right.length);
    for (var i = 0; i < length; i += 1) {
      difference |= (left.charCodeAt(i) || 0) ^ (right.charCodeAt(i) || 0);
    }
    return difference === 0;
  }

  function utf8Length(text) {
    var bytes = 0;
    for (var i = 0; i < text.length; i += 1) {
      var value = text.charCodeAt(i);
      if (value < 0x80) bytes += 1;
      else if (value < 0x800) bytes += 2;
      else if (value >= 0xd800 && value <= 0xdbff) {
        var next = text.charCodeAt(i + 1);
        if (!(next >= 0xdc00 && next <= 0xdfff)) {
          fail('VALIDATION', 'The request contains invalid text.', false);
        }
        i += 1;
        bytes += 4;
      } else if (value >= 0xdc00 && value <= 0xdfff) {
        fail('VALIDATION', 'The request contains invalid text.', false);
      } else bytes += 3;
    }
    return bytes;
  }

  function safeRequestId(request) {
    return plainObject(request) && typeof request.requestId === 'string' &&
      UUID_PATTERN.test(request.requestId) ? request.requestId : null;
  }

  function errorResponse(error, requestId) {
    var known = error && error.storageErrorTag === SAFE_ERROR_TAG;
    return {
      ok: false,
      apiVersion: API_VERSION,
      requestId: requestId,
      error: {
        code: known ? error.storageCode : 'UNAVAILABLE',
        message: known ? error.message : 'Storage is temporarily unavailable. Please try again.',
        retryable: known ? error.storageRetryable : true
      }
    };
  }

  // Both the read scope and the transaction journal must agree on this
  // boundary. Meetings 1 and 2 still read anonymous class usage at start.
  function singleRowWrite(request) {
    return ['student.league.coach','student.league.fixture','student.league.practice','student.league.playoffs','student.league.offseason'].indexOf(request.action) >= 0 ||
      (request.action === 'student.league.boardReport' && ['meeting3','meeting4'].indexOf(request.meeting) >= 0);
  }

  function defaultFeatures() {
    return { traditionalScouting: true, teamStats: false, advancedAnalytics: false, gameLog: false, recruiting: true,
      recruitingHistory: true, statisticalRates: false, playerComparisons: false, startingLineup: false,
      currentSeason: false, performanceAnalysis: false, playingTime: false, boardReports: false, coachesPoll: false, gameDay: false, coach: false, boardFollowUp: false, practiceFacility: false, gamePlan: false, ticketOffice: false, boardThird: false, trainingRoom: false, playoffs: false, offseason: false, boardFinal: false };
  }

  // Old permissions are interpreted without rewriting any league or code. Week 1
  // inherits recruiting; a legacy analytics flag does not expose the new lesson.
  function normalizeFeatures(raw) {
    var source = raw && raw.features ? raw.features : (raw || {});
    if (!plainObject(source)) throw new Error('Stored feature configuration is invalid.');
    var flags = defaultFeatures();
    Object.keys(flags).forEach(function (key) {
      if (source[key] !== undefined) {
        if (typeof source[key] !== 'boolean') throw new Error('Stored feature configuration is invalid.');
        flags[key] = source[key];
      }
    });
    if (flags.traditionalScouting !== true) throw new Error('Traditional scouting configuration is invalid.');
    var weeks = {};
    WEEK_KEYS.forEach(function (key, index) {
      var value = raw && raw.weeks ? raw.weeks[key] : undefined;
      if (value !== undefined && typeof value !== 'boolean') throw new Error('Stored week configuration is invalid.');
      var rule = WEEK_RULES[index];
      if (!rule.implemented && value === true) throw new Error('Unimplemented weeks cannot be unlocked.');
      weeks[key] = value === undefined ? !!(rule.implemented && rule.features.length && flags[rule.features[0]] === true) : value;
    });
    WEEK_RULES.forEach(function (rule) { rule.features.forEach(function (feature) { flags[feature] = weeks[rule.key]; }); });
    return { features: flags, weeks: weeks };
  }

  function weeksForFeatures(features) {
    var result = {};
    WEEK_RULES.forEach(function (rule) { result[rule.key] = !!(rule.implemented && rule.features.length && features[rule.features[0]] === true); });
    return result;
  }

  function resolveWeekAccess(unlockedWeeks, completionFacts, rules) {
    var unlocked = {}, available = {}, completed = {}, previousComplete = true, currentWeek = null;
    rules = rules || WEEK_RULES;
    WEEK_KEYS.forEach(function (key) {
      var rule = rules.filter(function (item) { return item.key === key; })[0];
      var implemented = !!(rule && rule.implemented === true);
      unlocked[key] = unlockedWeeks[key] === true;
      completed[key] = implemented && completionFacts[key] === true;
      available[key] = implemented && unlocked[key] && previousComplete;
      if (implemented && !completed[key] && currentWeek === null) currentWeek = key;
      previousComplete = previousComplete && completed[key];
    });
    var currentIndex = WEEK_KEYS.indexOf(currentWeek);
    var behind = currentIndex !== -1 && WEEK_KEYS.some(function (key, index) { return index > currentIndex && unlocked[key]; });
    return { unlockedWeeks: unlocked, availableWeeks: available, completedWeeks: completed, currentWeek: currentWeek, behind: behind };
  }

  function progressionForState(state, configuredFlags) {
    var completion = state.league ? LeagueCore.completion(state.league) : {};
    return resolveWeekAccess(weeksForFeatures(configuredFlags), completion);
  }

  function studentFeatures(configuredFlags, progression) {
    var flags = { traditionalScouting: true };
    // A feature has no student access until an implemented week explicitly
    // registers it. Legacy future-preview toggles remain configured privately.
    Object.keys(configuredFlags).forEach(function (feature) { if (feature !== 'traditionalScouting') flags[feature] = false; });
    WEEK_RULES.forEach(function (rule) {
      rule.features.forEach(function (feature) { flags[feature] = configuredFlags[feature] === true && progression.availableWeeks[rule.key] === true; });
    });
    // The final meeting belongs to Week 15. It opens on the roster save.
    flags.boardFinal = !!flags.boardFinal && progression.completedWeeks.week15 === true;
    return flags;
  }

  function publicRecord(row, features, includeLeague, normalized) {
    if (!GAME_PATTERN.test(row.gameId)) {
      throw new Error('Stored record does not match the storage schema.');
    }
    var state = normalized || normalizeState(row.state);
    var organization = null;
    if (state.organization) {
      organization = Object.assign({
        organizationId: state.organization.organizationId,
        sport: state.organization.sport
      }, brandingFrom(state.organization), {
        creationStatus: 'created',
        createdAt: state.organization.createdAt
      });
    }
    var configuredFlags = Object.assign(defaultFeatures(), features || {});
    var progression = progressionForState(state, configuredFlags);
    var flags = studentFeatures(configuredFlags, progression);
    var league = null;
    if (state.league && includeLeague !== false) {
      league = LeagueCore.project(state.league, state.organization);
      // Current-season information never enters a student's projection before
      // both prerequisites and their own Week 3 unlock are satisfied. Projection
      // is pure: only the explicit student advancement mutation starts games.
      if (flags.currentSeason === true) {
        league.season = state.league.season ? LeagueCore.seasonRules().project(state.league.season, league) : null;
      }
      // Project only bounded historical evidence, independently of earlier
      // weeks' interactive screens. Never attach stored reports directly.
      if (flags.boardReports || flags.boardFollowUp || flags.boardThird || flags.boardFinal)
        league.boardReports = LeagueCore.boardRules().project(state.league, league, league.season, flags);
      if ((flags.coachesPoll || flags.gameDay) && state.league.poll) {
        // Each relock restores the last visible checkpoint on a copy.
        var visible = state.league.coach && !flags.coach ? LeagueCore.coachRules().throughWeek6(state.league) : state.league;
        if (!flags.practiceFacility || !flags.coach) visible = Object.assign({},visible,{fixtures:undefined});
        else if (!flags.gamePlan && visible.fixtures) visible = LeagueCore.fixtureRules().through9(visible);
        else if (!flags.ticketOffice && visible.fixtures) visible = LeagueCore.fixtureRules().through10(visible);
        else if (!flags.trainingRoom && visible.fixtures) visible = LeagueCore.fixtureRules().through11(visible);
        if (!flags.playoffs || !flags.trainingRoom || !flags.ticketOffice || !flags.gamePlan || !flags.practiceFacility || !flags.coach)
          visible = Object.assign({}, visible, {playoffs:undefined});
        league.poll = LeagueCore.projectPoll(visible, league, !flags.gameDay);
        if (flags.gameDay) league.gameDay = LeagueCore.projectGameDay(visible, league);
        // No Week 3 media feed or detailed game logs through a relocked tool.
        if (!flags.currentSeason) { delete league.poll.media; delete league.poll.games; }
      }
      if (flags.practiceFacility) Object.assign(league, LeagueCore.projectFacility(state.league, league));
      if (flags.gamePlan) league.gamePlan = LeagueCore.projectGamePlan(state.league, league);
      if (flags.offseason) league.offseason = LeagueCore.projectOffseason(state.league, league);
      if (flags.playoffs) {
        league.playoffs = LeagueCore.projectPlayoffs(state.league, league);
        if (league.playoffs.preview) {
          if (!flags.playingTime) delete league.playoffs.preview.plan;
          if (!flags.startingLineup) delete league.playoffs.preview.starterIds;
        }
      }
      if (flags.trainingRoom) league.trainingRoom = LeagueCore.projectTrainingRoom(state.league, league);
      if (flags.ticketOffice) league.ticketOffice = LeagueCore.projectTicketOffice(state.league, league);
      if (flags.coach) league.coach = LeagueCore.projectCoach(state.league, league);
      // Only the next available action gets a preview. Deriving its fixture
      // list reads the schedule, never the simulator or future results.
      if (flags.currentSeason || flags.coachesPoll || flags.gameDay || flags.coach) {
        var preview = LeagueCore.seasonRules().preview(league, state.league, flags);
        if (preview) league.simulation = preview;
      }
      if (typeof Week2Core === 'undefined') throw new Error('Week 2 projection rules are unavailable.');
      league = Week2Core.gateLeague(league, flags.statisticalRates === true);
      if (flags.recruiting !== true || (league.complete === true && flags.startingLineup === true)) {
        // Recruiting closes after Week 1 completion once Week 2 is available.
        // Keep the saved records and independent week settings unchanged.
        league.candidates = [];
        league.shortlistIds = [];
        delete league.recruitingHistory;
      }
      if (flags.recruiting !== true) {
        // Explicit Week 1 locks also withhold roster scouting/interview content.
        // Lifecycle closure alone does not remove owned-player information.
        (league.roster || []).forEach(function (player) {
          player.report = { observedGames: player.report.observedGames, strengths: [], concerns: [], coach: 'Scouting is locked by your instructor.',
            interviews: [], availability: Object.assign({}, player.report.availability, { note: 'Scouting is locked by your instructor.' }) };
        });
      }
      // The full deterministic world stays on the server. This milestone uses
      // only opponent identity and last season's record, never hidden reports.
      league.opponents = league.opponents.map(function (opponent) {
        return { id: opponent.id, team: { name: opponent.name, homeCity: opponent.homeCity,
          nickname: opponent.nickname, logoId: opponent.logoId, primaryColor: opponent.primaryColor,
          secondaryColor: opponent.secondaryColor }, lastSeasonRecord: opponent.lastSeasonRecord,
          rosterCount: opponent.roster.length };
      });
    }
    var result = {
      gameId: row.gameId,
      sport: state.sport,
      version: state.version,
      updatedAt: state.updatedAt,
      saveSchemaVersion: SAVE_SCHEMA_VERSION,
      stage: state.stage,
      teamDraft: brandingFrom(state.teamDraft),
      organization: organization,
      league: league,
      features: flags,
      weeks: progression.unlockedWeeks,
      progression: progression
    };
    if (includeLeague === false) delete result.league;
    return result;
  }

  function createService(dependencies) {
    var repository = dependencies.repository;

    function featureState() {
      var raw = dependencies.readFeatureState ? dependencies.readFeatureState() : null;
      if (raw == null) return Object.assign({ featureVersion: 0, receipts: [] }, normalizeFeatures(null));
      if (!plainObject(raw) || !validVersion(raw.featureVersion) || !Array.isArray(raw.receipts) || raw.receipts.length > MAX_RECEIPTS) {
        throw new Error('Stored feature configuration is invalid.');
      }
      return Object.assign({ featureVersion: raw.featureVersion, receipts: raw.receipts.slice() }, normalizeFeatures(raw));
    }

    function recordFor(row, includeLeague, normalized) {
      var flags = featureState().features;
      if (dependencies.effectiveFeatures) flags = dependencies.effectiveFeatures(row, flags);
      return publicRecord(row, flags, includeLeague, normalized);
    }

    function features(request) {
      var state = featureState();
      if (request.action === 'admin.features.get') return { features: state.features, featureVersion: state.featureVersion };
      var fingerprint = dependencies.hash(JSON.stringify({ action: request.action, feature: request.feature,
        enabled: request.enabled, expectedFeatureVersion: request.expectedFeatureVersion }));
      var receipt = state.receipts.filter(function (item) { return item.requestId === request.requestId; })[0];
      if (receipt) {
        if (!constantEqual(receipt.fingerprint, fingerprint)) fail('VALIDATION', 'A request ID cannot be reused for a different change.', false);
        return { features: state.features, featureVersion: state.featureVersion, replayed: true };
      }
      if (request.expectedFeatureVersion !== state.featureVersion) fail('CONFLICT', 'Feature settings changed elsewhere. List features before changing them again.', false);
      if (state.featureVersion === Number.MAX_SAFE_INTEGER || !dependencies.writeFeatureState) throw new Error('Feature configuration cannot be updated.');
      var next = { features: Object.assign({}, state.features), featureVersion: state.featureVersion + 1,
        weeks: Object.assign({}, state.weeks), receipts: state.receipts.concat([{ requestId: request.requestId, fingerprint: fingerprint }]).slice(-MAX_RECEIPTS) };
      next.features[request.feature] = request.enabled;
      if (request.feature === 'recruiting') { next.weeks.week1 = request.enabled; next.features.recruitingHistory = request.enabled; }
      dependencies.writeFeatureState(next);
      return { features: next.features, featureVersion: next.featureVersion, replayed: false };
    }

    function requireConfigured() {
      if (!dependencies.isConfigured()) {
        fail('NOT_CONFIGURED', 'Storage is not configured. Contact your instructor.', false);
      }
    }

    function locked(operation, propertiesOnly, timing) {
      var started = Date.now();
      if (!dependencies.lock.tryLock(timing ? 14000 : 3000)) {
        fail('BUSY', 'Storage is busy. Please wait briefly and retry.', true);
      }
      try {
        if (timing) timing.lock = Date.now() - started;
        var result = operation();
        // Commit state and its mutation receipt before releasing exclusive access.
        if (!propertiesOnly) dependencies.flush();
        if (timing && result.coachUpdate) {
          timing.server = Date.now() - started;
          result.coachUpdate.timing = timing;
        }
        return result;
      } finally {
        dependencies.lock.releaseLock();
      }
    }

    function throttle(key) {
      if (dependencies.throttle && dependencies.throttle(key) === false) {
        fail('BUSY', 'Too many requests. Please wait briefly and retry.', true);
      }
    }

    function adminAuthentication(token) {
      if (typeof token !== 'string' || !TOKEN_PATTERN.test(token)) {
        fail('AUTH', 'Access could not be verified.', false);
      }
      if (typeof dependencies.adminTokenHash !== 'string' ||
          !HASH_PATTERN.test(dependencies.adminTokenHash)) {
        fail('NOT_CONFIGURED', 'Storage is not configured. Contact your instructor.', false);
      }
      if (!constantEqual(dependencies.hash(token), dependencies.adminTokenHash)) {
        fail('AUTH', 'Access could not be verified.', false);
      }
    }

    function studentRow(rows, token) {
      if (typeof token !== 'string' || token.length === 0) {
        fail('AUTH', 'Access could not be verified.', false);
      }
      var hash = dependencies.hash(token);
      var matches = rows.filter(function (row) {
        return constantEqual(row.codeHash, hash);
      });
      if (matches.length > 1) throw new Error('Access-code hash is not unique.');
      if (matches.length !== 1 || matches[0].enabled !== true) {
        fail('AUTH', 'Access could not be verified.', false);
      }
      throttle('student:' + hash);
      return matches[0];
    }

    function timestamp() {
      return new Date(dependencies.now()).toISOString();
    }

    function organizationId(rows) {
      if (typeof dependencies.newId !== 'function') throw new Error('Organization ID source is unavailable.');
      for (var attempt = 0; attempt < 5; attempt += 1) {
        var id = dependencies.newId();
        if (typeof id !== 'string' || !UUID_PATTERN.test(id)) throw new Error('Organization ID is invalid.');
        if (!rows.some(function (row) {
          return (row.state.organization && row.state.organization.organizationId === id) ||
            (row.state.league && (row.state.league.seed === id || row.state.league.leagueId === id));
        })) return id;
      }
      throw new Error('Could not allocate a unique organization ID.');
    }

    function save(row, request, rows, branding) {
      var current = recordFor(row);
      var state = normalizeState(row.state);
      var canonical = {
        action: request.action,
        gameId: row.gameId,
        sport: request.sport,
        expectedVersion: request.expectedVersion
      };
      // Keep the v1 sport-only fingerprint byte-for-byte compatible with existing
      // receipts; new branding operations include their entire normalized draft.
      if (branding) canonical.branding = branding;
      var fingerprint = dependencies.hash(JSON.stringify(canonical));
      var receipt = state.receipts.filter(function (item) {
        return item.requestId === request.requestId;
      })[0];
      if (receipt) {
        if (!constantEqual(receipt.fingerprint, fingerprint)) {
          fail('VALIDATION', 'A save request ID cannot be reused for a different change.', false);
        }
        return { record: current, replayed: true };
      }
      if (state.organization && request.action !== 'admin.resetTeam') {
        fail(request.action === 'student.createTeam' ? 'ALREADY_CREATED' : 'FINALIZED',
          'This team has already been created. Only an instructor can reset it.', false);
      }
      if (request.expectedVersion !== current.version) {
        fail('CONFLICT', 'This game changed elsewhere. Reload it before saving again.', false);
      }
      if (current.version === Number.MAX_SAFE_INTEGER) {
        fail('UNAVAILABLE', 'This game cannot be updated. Contact your instructor.', false);
      }
      // Preserve server-side fields, but expose only publicRecord() to clients.
      var now = timestamp();
      var next = Object.assign({}, state, {
        version: current.version + 1,
        updatedAt: now
      });
      if (request.action === 'admin.resetTeam') {
        next.sport = null;
        next.stage = 'sport-selection';
        next.teamDraft = Object.assign({}, state.teamDraft, defaultDraft());
        next.organization = null;
        next.league = null;
        // Drop all previous save receipts, retaining this reset's receipt below.
        next.receipts = [];
      } else {
        next.sport = request.sport;
        next.stage = 'team-creation';
        if (branding) next.teamDraft = Object.assign({}, state.teamDraft, branding);
        if (request.action === 'student.createTeam') {
          next.organization = Object.assign({ organizationId: organizationId(rows), sport: request.sport }, branding, {
            creationStatus: 'created', createdAt: now
          });
          next.stage = 'team-home';
        }
      }
      next.receipts = next.receipts.concat([{
          requestId: request.requestId,
          fingerprint: fingerprint,
          version: current.version + 1
        }]).slice(-MAX_RECEIPTS);
      var response = { record: recordFor({ gameId: row.gameId, state: next }), replayed: false };
      if (dependencies.recordStudentActivity) dependencies.recordStudentActivity(row, request, rows, next);
      else repository.writeState(row, next);
      return response;
    }

    function leagueIdentity(rows) {
      if (typeof dependencies.newId !== 'function') throw new Error('League ID source is unavailable.');
      var used = [];
      rows.forEach(function (row) {
        if (row.state.organization) used.push(row.state.organization.organizationId);
        if (row.state.league) used.push(row.state.league.seed, row.state.league.leagueId);
      });
      function allocate() {
        for (var attempt = 0; attempt < 8; attempt += 1) {
          var id = dependencies.newId();
          if (typeof id !== 'string' || !UUID_PATTERN.test(id)) throw new Error('League identity is invalid.');
          if (used.indexOf(id) === -1) { used.push(id); return id; }
        }
        throw new Error('Could not allocate a unique league identity.');
      }
      // Independently generated values, unrelated to access codes and public IDs.
      return { seed: allocate(), leagueId: allocate() };
    }

    function leagueSave(row, request, rows, timing) {
      var isOffseason = request.action === 'student.league.offseason';
      var isPlayoffs = request.action === 'student.league.playoffs';
      var isFixture = request.action === 'student.league.fixture', isPractice = request.action === 'student.league.practice';
      var tick = Date.now(), coaching = timing ? {fixture:isFixture} : null;
      var state = normalizeState(row.state, coaching);
      var input = coaching && (isFixture ? coaching.fixtureInput : coaching.input);
      // An existing tournament needs only a validated archive and its
      // private season seed. Do not re-project rosters and historical games
      // for each group of draft edits or a neutral-site round.
      var bracketOnly = isPlayoffs && !!(state.league && state.league.playoffs);
      var append = input && request.change.stage === 'call';
      var isReport = request.action === 'student.league.boardReport';
      var isAdvance = request.action === 'student.league.pollAdvance';
      var isBallot = request.action === 'student.league.ballot';
      var isDay = request.action === 'student.league.gameDay';
      var isCoach = request.action === 'student.league.coach';
      var compact = isOffseason || isPlayoffs || isReport || isAdvance || isBallot || isDay || isCoach || isPractice || isFixture;
      var current = recordFor(row, !compact, state);
      if (timing) { timing.validate = Date.now() - tick; tick = Date.now(); }
      var canonical = { action: request.action, gameId: row.gameId, expectedVersion: request.expectedVersion };
      if (request.playerId !== undefined) canonical.playerId = request.playerId;
      if (request.selected !== undefined) canonical.selected = request.selected;
      if (request.questionId !== undefined) canonical.questionId = request.questionId;
      if (request.decisions !== undefined) { canonical.decisions = request.decisions; canonical.confirmed = request.confirmed; }
      if (request.decision !== undefined) { canonical.decision = request.decision; canonical.confirmed = request.confirmed; }
      if (isReport) { canonical.meeting = request.meeting; canonical.selection = request.selection; canonical.confirmed = request.confirmed; }
      if (isOffseason || isPlayoffs || isDay || isCoach || isPractice || isFixture) canonical.change = request.change;
      if (isAdvance) canonical.checkpoint = request.checkpoint;
      if (isBallot) { canonical.order = request.order; canonical.evidenceId = request.evidenceId; canonical.confirmed = request.confirmed; }
      var fingerprint = dependencies.hash(JSON.stringify(canonical));
      var receipt = state.receipts.filter(function (item) { return item.requestId === request.requestId; })[0];
      if (receipt) {
        if (!constantEqual(receipt.fingerprint, fingerprint)) fail('VALIDATION', 'A save request ID cannot be reused for a different change.', false);
        return { record: compact ? recordFor(row) : current, replayed: true };
      }
      if (!state.organization) fail('TEAM_REQUIRED', 'Create your team before opening recruiting.', false);
      var isLineup = request.action === 'student.league.lineup';
      var isSeason = request.action === 'student.league.seasonAdvance';
      var isPlayingTime = request.action === 'student.league.playingTime';
      var recruitingClosed = current.league && current.league.complete === true && current.features.startingLineup === true;
      // The record, never the submitted fixture number, selects the access gate.
      var tactical = isFixture && current.progression.completedWeeks.week9;
      var training = isFixture && current.progression.completedWeeks.week11 && current.progression.completedWeeks.week12;
      var ticketed = isFixture && current.progression.completedWeeks.week10;
      var reportFeature = request.meeting === 'meeting4' ? 'boardFinal' : request.meeting === 'meeting3' ? 'boardThird' : request.meeting === 'meeting2' ? 'boardFollowUp' : 'boardReports';
      var required = isOffseason ? 'offseason' : isPlayoffs ? 'playoffs' : training ? 'trainingRoom' : ticketed ? 'ticketOffice' : tactical ? 'gamePlan' : isFixture || isPractice ? 'practiceFacility' : isCoach ? 'coach' : isDay ? 'gameDay' : isAdvance || isBallot ? 'coachesPoll' : isReport ? reportFeature : isLineup ? 'startingLineup' : isSeason ? 'currentSeason' : isPlayingTime ? 'playingTime' : 'recruiting';
      if (request.action !== 'student.league.initialize' && (!current.features[required] || (required === 'recruiting' && recruitingClosed))) {
        fail('FEATURE_LOCKED', 'This activity is currently locked by your instructor.', false);
      }
      // Already initialized is a read-only idempotent success, including a second device.
      if (request.action === 'student.league.initialize' && state.league) return { record: current, replayed: true };
      // The committed season is the durable advancement marker, even after an
      // old request receipt expires or a second browser uses another request ID.
      if (isSeason && state.league && state.league.season) return { record: current, replayed: true };
      if (isAdvance && state.league && state.league.poll &&
          (request.checkpoint === 'opening' || state.league.poll.checkpoint === request.checkpoint)) return { record: recordFor(row), replayed: true };
      if (request.expectedVersion !== state.version) fail('CONFLICT', 'This game changed elsewhere. Reload it before saving again.', false);
      if (state.version === Number.MAX_SAFE_INTEGER || typeof LeagueCore === 'undefined') throw new Error('League service is unavailable.');
      var league;
      if (request.action === 'student.league.initialize') {
        var identity = leagueIdentity(rows);
        league = LeagueCore.create({ sport: state.sport, organization: state.organization, seed: identity.seed, leagueId: identity.leagueId });
      } else {
        if (!state.league) fail('LEAGUE_REQUIRED', 'Open your team home to initialize recruiting first.', false);
        try {
          var action = {
            type: isSeason ? 'seasonAdvance' : isPlayingTime ? 'playingTime' : isLineup ? 'lineup' : request.action === 'student.league.interview' ? 'interview' : request.action === 'student.league.shortlist' ? 'shortlist' : 'sign',
            playerId: request.playerId
          };
          if (action.type === 'shortlist') action.selected = request.selected;
          action.recordedAt = timestamp();
          if (action.type === 'interview') action.questionId = request.questionId;
          if (action.type === 'lineup') { delete action.playerId; action.decisions = request.decisions; action.confirm = request.confirmed; }
          if (isSeason) delete action.playerId;
          if (isPlayingTime) { delete action.playerId; action.decision = request.decision; action.confirm = request.confirmed; }
          if (isReport) action = { type: 'boardReport', meetingId: request.meeting, selection: request.selection, confirm: request.confirmed, recordedAt: action.recordedAt };
          if (isPractice || isFixture) action = {type:training ? 'trainingRoom' : ticketed ? 'ticketOffice' : tactical ? 'gamePlan' : isFixture ? 'fixture' : 'practice', change:request.change};
          if (isOffseason) action = {type:'offseason', change:request.change};
          if (isPlayoffs) action = { type:'playoffs', change:request.change };
          if (isDay || isCoach) action = { type: isCoach ? 'coach' : 'gameDay', change: request.change };
          if (isAdvance) action = { type: 'pollAdvance', checkpoint: request.checkpoint };
          if (isBallot) action = { type: 'ballot', order: request.order, evidenceId: request.evidenceId, confirm: request.confirmed };
          // Count only already assigned angles, under the same lock as this
          // first save. No class or other account data enters a report.
          var usage = isReport && request.selection.start === true ?
            LeagueCore.boardRules().usage(rows, state.league.sportKey, request.meeting) : null;
          // For a continuous call the feature gate and normalized state above
          // already validate the full league. Only the game can change.
          league = bracketOnly ? LeagueCore.playoffRules().apply(null,state.league,request.change) : append ? (isFixture ? LeagueCore.fixtureRules() : LeagueCore.coachRules()).append(input, state.league, action.change) :
            LeagueCore.apply(state.league, state.organization, action, usage);
        } catch (error) {
          if (error && ['VALIDATION', 'ALREADY_SIGNED', 'ROSTER_FULL', 'NO_OPENING', 'INSUFFICIENT_FUNDS', 'NO_VALID_COMPLETION', 'INVALID_LINEUP', 'INSUFFICIENT_COVERAGE'].indexOf(error.leagueCode) !== -1) {
            fail(error.leagueCode, error.message, false);
          }
          throw error;
        }
      }
      // A fresh request ID must not duplicate a confirmation or its activity.
      if (isBallot && state.league.poll && JSON.stringify(league.poll) === JSON.stringify(state.league.poll))
        return { record: recordFor(row), replayed: true };
      if (timing) { timing.resolve = Date.now() - tick; tick = Date.now(); }
      var next = Object.assign({}, state, { league: append || isOffseason || isPlayoffs ? league : LeagueCore.validate(league, state.organization),
        updatedAt: timestamp(), version: state.version + 1,
        receipts: state.receipts.concat([{ requestId: request.requestId, fingerprint: fingerprint, version: state.version + 1 }]).slice(-MAX_RECEIPTS) });
      // The Sheets adapter validates segmented images before journaling.
      var modern = !!league.practice || league.coach && league.coach.game && league.coach.game.version >= 2;
      var capacity = modern ? 16000000 : repository.maxStateLength ||
        (league.poll || league.boardReports && league.boardReports.briefing1 ? 480000 : 49000);
      if (JSON.stringify(next).length > capacity)
        fail('CAPACITY', 'This season needs a storage update. Your saved progress is unchanged. Contact your instructor.', false);
      function bits(flags) { return Object.keys(flags).sort().map(function(k){return +flags[k];}).join(''); }
      var response = { replayed: false };
      if (isOffseason && !league.offseason.confirmed && request.coachBase === bits(current.weeks)+'/'+bits(current.features)) {
        response.offseasonUpdate = {gameId:row.gameId, version:next.version, updatedAt:next.updatedAt, picks:league.offseason.picks};
      } else if (isPlayoffs && request.change.step !== 'finish' && league.playoffs.stage < 4 &&
          request.coachBase === bits(current.weeks)+'/'+bits(current.features)) {
        // A draft or intermediate round touches only the 11-slot bracket.
        // The regular-season finish and championship also change other views.
        var bracket = league.playoffs;
        response.playoffUpdate = {gameId:row.gameId, version:next.version, updatedAt:next.updatedAt,
          stage:bracket.stage, picks:bracket.picks, results:bracket.results, versions:bracket.versions};
      } else if ((isCoach || isFixture) && modern && request.change.stage === 'call' && request.coachBase === bits(current.weeks)+'/'+bits(current.features)) {
        var old = isFixture ? state.league.fixtures.active.game : state.league.coach.game;
        var world = append ? null : Object.assign({}, LeagueCore.project(league,state.organization), {season:league.season});
        response.coachUpdate = {gameId:row.gameId, version:next.version, updatedAt:next.updatedAt,
          delta:(isFixture ? LeagueCore.fixtureRules() : LeagueCore.coachRules()).delta(world,league,old.tape.length,old.calls.length)};
      } else if (training && request.change.stage === 'pregame' && ['plan','start'].indexOf(request.change.step) >= 0 &&
          request.coachBase === bits(current.weeks)+'/'+bits(current.features)) {
        // A plan changes only the Training Room. Kickoff can also post a
        // league bye, in which case refresh standings and media as usual.
        if (league.fixtures.rounds.length === state.league.fixtures.rounds.length) {
          var team = LeagueCore.project(league,state.organization);
          var room = LeagueCore.projectTrainingRoom(league,team);
          response.trainingUpdate = {gameId:row.gameId,version:next.version,updatedAt:next.updatedAt,
            next:room.next,plan:room.plan,players:room.players};
        } else response.record = recordFor({gameId:row.gameId,state:next});
      } else response.record = recordFor({ gameId: row.gameId, state: next }, true, isPlayoffs || isOffseason ? next : undefined);
      if (timing) { timing.project = Date.now() - tick; tick = Date.now(); }
      if (dependencies.recordStudentActivity) dependencies.recordStudentActivity(row, request, rows, next, timing);
      else repository.writeState(row, next);
      if (timing) timing.persist = Date.now() - tick;
      return response;
    }

    function initialize(rows, incoming) {
      if (!Array.isArray(incoming) || incoming.length < 1 || incoming.length > 50) {
        fail('VALIDATION', 'Initialize between 1 and 50 fictional games at a time.', false);
      }
      var ids = Object.create(null);
      var hashes = Object.create(null);
      incoming.forEach(function (record) {
        requireFields(record, ['gameId', 'codeHash', 'sport']);
        if (typeof record.gameId !== 'string' || !GAME_PATTERN.test(record.gameId) ||
            typeof record.codeHash !== 'string' || !HASH_PATTERN.test(record.codeHash) ||
            constantEqual(record.codeHash, dependencies.adminTokenHash) ||
            !validSport(record.sport, true) || ids[record.gameId] || hashes[record.codeHash]) {
          fail('VALIDATION', 'Initial game records are invalid or duplicated.', false);
        }
        ids[record.gameId] = true;
        hashes[record.codeHash] = true;
      });
      var additions = [];
      var existing = 0;
      var now = timestamp();
      incoming.forEach(function (record) {
        var byId = rows.filter(function (row) { return row.gameId === record.gameId; });
        var byHash = rows.filter(function (row) { return row.codeHash === record.codeHash; });
        if (byId.length > 1 || byHash.length > 1) throw new Error('Stored games are not unique.');
        if (byId.length === 1) {
          if (byId[0].codeHash !== record.codeHash) {
            fail('VALIDATION', 'Initialization conflicts with an existing game.', false);
          }
          existing += 1;
        } else if (byHash.length > 0) {
          fail('VALIDATION', 'Initialization conflicts with an existing game.', false);
        } else {
          additions.push({
            gameId: record.gameId,
            codeHash: record.codeHash,
            enabled: true,
            state: normalizeState({ sport: record.sport, version: 0, updatedAt: now, receipts: [] })
          });
        }
      });
      if (rows.length + additions.length > MAX_GAMES) {
        fail('VALIDATION', 'This storage supports at most 999 anonymous accounts.', false);
      }
      // All input is validated before this one batch write; retries do not reset games.
      if (additions.length) {
        if (dependencies.checkNewIds) dependencies.checkNewIds(additions);
        repository.append(additions);
      }
      return { created: additions.length, existing: existing };
    }

    function dispatch(request) {
      if (!plainObject(request) || request.apiVersion !== API_VERSION ||
          typeof request.action !== 'string' || safeRequestId(request) === null) {
        fail('VALIDATION', 'Use API version 1, a supported action, and a UUID request ID.', false);
      }
      if (/^admin\.(auth|dashboard|accounts|activity|controls|batches|backups)\./.test(request.action)) {
        if (!dependencies.handleDashboard) fail('NOT_CONFIGURED', 'Instructor services are not configured.', false);
        var identityOnly = ['admin.auth.info', 'admin.auth.start', 'admin.auth.session'].indexOf(request.action) !== -1 &&
          typeof dependencies.isAuthConfigured === 'function';
        return locked(function () {
          // These identity-only operations use private Script Properties, not
          // game data. They do not need to open or scan the spreadsheet.
          if (identityOnly) {
            if (!dependencies.isAuthConfigured()) fail('NOT_CONFIGURED', 'Instructor sign-in is not configured.', false);
            return dependencies.handleDashboard(request, null);
          }
          requireConfigured();
          if (dependencies.recover) dependencies.recover();
          return dependencies.handleDashboard(request, repository.readAll());
        }, identityOnly);
      }
      var fields = {
        health: [],
        'student.get': ['accessCode'],
        'student.login': ['accessCode'],
        'student.logout': ['accessCode'],
        'student.save': ['accessCode', 'sport', 'expectedVersion'],
        'student.draft': ['accessCode', 'sport', 'expectedVersion', 'branding'],
        'student.createTeam': ['accessCode', 'sport', 'expectedVersion', 'branding'],
        'student.league.initialize': ['accessCode', 'expectedVersion'],
        'student.league.shortlist': ['accessCode', 'expectedVersion', 'playerId', 'selected'],
        'student.league.sign': ['accessCode', 'expectedVersion', 'playerId'],
        'student.league.interview': ['accessCode', 'expectedVersion', 'playerId', 'questionId'],
        'student.league.lineup': ['accessCode', 'expectedVersion', 'decisions', 'confirmed'],
        'student.league.seasonAdvance': ['accessCode', 'expectedVersion', 'confirmed'],
        'student.league.playingTime': ['accessCode', 'expectedVersion', 'decision', 'confirmed'],
        'student.league.boardReport': ['accessCode', 'expectedVersion', 'meeting', 'selection', 'confirmed'],
        'student.league.pollAdvance': ['accessCode', 'expectedVersion', 'checkpoint'],
        'student.replay': ['accessCode', 'fixtureId'],
        'student.league.offseason': ['accessCode', 'expectedVersion', 'change'],
        'student.league.playoffs': ['accessCode', 'expectedVersion', 'change'],
        'student.league.fixture': ['accessCode', 'expectedVersion', 'change'],
        'student.league.practice': ['accessCode', 'expectedVersion', 'change'],
        'student.league.coach': ['accessCode', 'expectedVersion', 'change'],
        'student.league.gameDay': ['accessCode', 'expectedVersion', 'change'],
        'student.league.ballot': ['accessCode', 'expectedVersion', 'order', 'evidenceId', 'confirmed'],
        'admin.initialize': ['adminToken', 'records'],
        'admin.list': ['adminToken'],
        'admin.save': ['adminToken', 'gameId', 'sport', 'expectedVersion'],
        'admin.resetTeam': ['adminToken', 'gameId', 'expectedVersion'],
        'admin.backup': ['adminToken'],
        'admin.features.get': ['adminToken'],
        'admin.features.set': ['adminToken', 'feature', 'enabled', 'expectedFeatureVersion']
      };
      if (!Object.prototype.hasOwnProperty.call(fields, request.action)) {
        fail('VALIDATION', 'The requested action is not supported.', false);
      }
      // Reject the previous client's automatic page-load request, including
      // during rollout or in an older tab that hasn't yet reloaded.
      if (request.action === 'student.league.seasonAdvance' && request.confirmed !== true)
        fail('VALIDATION', 'Reload the game, review your starting lineup and choose Simulate First 5 Games.', false);
      if (['student.league.coach','student.league.fixture','student.league.playoffs','student.league.offseason'].indexOf(request.action) >= 0 && request.coachBase !== undefined) {
        if (typeof request.coachBase !== 'string' || !/^[01]{16}\/[01]{1,100}$/.test(request.coachBase))
          fail('VALIDATION', 'Invalid coaching snapshot.', false);
        fields[request.action].push('coachBase');
      }
      requireFields(request, ['apiVersion', 'action', 'requestId'].concat(fields[request.action]));
      if (request.action === 'health') {
        return locked(function () {
          return { service: 'sports-storage', storageReady: !!dependencies.isConfigured() };
        });
      }
      var branding = null;
      if (request.action === 'student.save' || request.action === 'admin.save' ||
          request.action === 'student.draft' || request.action === 'student.createTeam') {
        if (!validSport(request.sport, false) || !validVersion(request.expectedVersion)) {
          fail('VALIDATION', 'Choose a supported sport and supply the current record version.', false);
        }
      }
      if (request.action === 'student.draft' || request.action === 'student.createTeam') {
        branding = normalizeBranding(request.branding, request.action === 'student.createTeam');
      }
      if (request.action === 'admin.resetTeam' && !validVersion(request.expectedVersion)) {
        fail('VALIDATION', 'Supply the current record version before resetting a team.', false);
      }
      if (request.action.indexOf('student.league.') === 0 &&
          (!validVersion(request.expectedVersion) ||
            (['student.league.sign', 'student.league.shortlist', 'student.league.interview'].indexOf(request.action) !== -1 && (typeof request.playerId !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(request.playerId))) ||
            (request.action === 'student.league.shortlist' && typeof request.selected !== 'boolean'))) {
        fail('VALIDATION', 'Supply a valid player, selection, and current record version.', false);
      }
      if (request.action === 'student.league.lineup' && (!Array.isArray(request.decisions) || request.decisions.length > 3 || typeof request.confirmed !== 'boolean')) fail('VALIDATION', 'Supply up to three lineup decisions and a confirmation flag.', false);
      if (request.action === 'student.league.playingTime' && (!plainObject(request.decision) || typeof request.confirmed !== 'boolean')) fail('VALIDATION', 'Supply a playing-time decision and a confirmation flag.', false);
      if (request.action === 'student.league.playingTime') requireFields(request.decision, ['starterId', 'reserveId', 'statisticId', 'adjustment']);
      if (request.action === 'student.league.boardReport' && (!plainObject(request.selection) || typeof request.confirmed !== 'boolean' ||
          !(request.meeting === 'meeting1' || request.meeting === 'meeting2' && request.selection.version === 2 ||
            ['meeting3','meeting4'].indexOf(request.meeting) >= 0 && request.selection.version === 2 && plainObject(request.selection.choices) &&
            request.selection.start === undefined))) fail('VALIDATION', 'Supply a supported board meeting, report selections and confirmation flag.', false);
      if (['student.league.gameDay', 'student.league.coach', 'student.league.fixture', 'student.league.practice', 'student.league.playoffs','student.league.offseason'].indexOf(request.action) >= 0 && !plainObject(request.change))
        fail('VALIDATION', 'Supply a Game Day action.', false);
      if (request.action === 'student.league.offseason' && JSON.stringify(request.change).length > 512)
        fail('VALIDATION', 'Send the three contract choices only.', false);
      if (request.action === 'student.league.playoffs' && JSON.stringify(request.change).length>2048)
        fail('VALIDATION', 'Supply one bracket for the current round.', false);
      // Reject oversized queues before waiting on the class lock. The coach
      // engine checks every entry against the current play under that lock.
      if (['student.league.coach','student.league.fixture'].indexOf(request.action) >= 0 && request.change.step === 'batch' &&
          (request.change.stage !== 'call' || !Array.isArray(request.change.entries) ||
           !request.change.entries.length || request.change.entries.length > 16 ||
           JSON.stringify(request.change).length > 8192))
        fail('VALIDATION', 'Save between 1 and 16 coaching decisions at a time.', false);
      if (request.action === 'student.league.pollAdvance' && ['opening', 'nightOff'].indexOf(request.checkpoint) < 0)
        fail('VALIDATION', 'Choose a scheduled poll checkpoint.', false);
      if (request.action === 'student.league.ballot' && (!Array.isArray(request.order) || request.order.length > 5 ||
          request.order.some(function (id) { return typeof id !== 'string' || id.length > 100; }) ||
          (request.evidenceId !== null && (typeof request.evidenceId !== 'string' || request.evidenceId.length > 200)) || typeof request.confirmed !== 'boolean'))
        fail('VALIDATION', 'Supply a ballot, evidence selection and confirmation flag.', false);
      if (request.action === 'student.league.interview' && (typeof request.questionId !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(request.questionId))) fail('VALIDATION', 'Choose a supported interview question.', false);
      if (request.action === 'admin.features.set' && (FEATURE_NAMES.indexOf(request.feature) === -1 ||
          typeof request.enabled !== 'boolean' || !validVersion(request.expectedFeatureVersion))) {
        fail('VALIDATION', 'Choose a supported feature, enabled flag, and current feature version.', false);
      }
      if (request.action.indexOf('admin.') === 0) adminAuthentication(request.adminToken);
      var timing = ['student.league.coach','student.league.fixture'].indexOf(request.action) >= 0 ? {} : null;
      return locked(function () {
        var readAt = Date.now();
        // Readiness can touch Sheets and prime an execution's read cache. It
        // must share the same lock as the subsequent version read and write.
        requireConfigured();
        if (dependencies.recover) dependencies.recover();
        var scoped = !!dependencies.recordStudentActivity && typeof request.accessCode === 'string' &&
          (singleRowWrite(request) || ['student.replay','student.get','student.login','student.logout'].indexOf(request.action) >= 0);
        var rows = repository.readAll(scoped ? dependencies.hash(request.accessCode) : undefined);
        if (rows.length > MAX_GAMES) throw new Error('Stored games exceed the schema limit.');
        if (rows.some(function (row) { return constantEqual(row.codeHash, dependencies.adminTokenHash); })) {
          fail('NOT_CONFIGURED', 'Instructor and student credentials must be different. Contact your instructor.', false);
        }
        if (request.action.indexOf('student.') === 0) {
          var ownRow = studentRow(rows, request.accessCode);
          if (request.action === 'student.replay') {
            var saved = normalizeState(ownRow.state), id = request.fixtureId;
            var access = recordFor(ownRow, false, saved).features;
            var feature = LeagueCore.recordingFeature(saved.league,id);
            if (feature && !access[feature] || !access.trainingRoom && !access.ticketOffice && !access.gamePlan && !access.practiceFacility)
              fail('FEATURE_LOCKED', 'This recording is locked.', false);
            var fixtures = saved.league && saved.league.fixtures;
            if (typeof id !== 'string' || id.length > 100 || !fixtures || !Object.prototype.hasOwnProperty.call(fixtures.recordings,id))
              fail('VALIDATION', 'This recording is unavailable.', false);
            if (dependencies.readRecording) fixtures.recordings[id] = dependencies.readRecording(ownRow.gameId, id, fixtures.recordings[id]);
            var world = Object.assign({}, LeagueCore.project(saved.league, saved.organization), {season:saved.league.season});
            return {replay:LeagueCore.fixtureRules().replay(world, saved.league, id)};
          }
          if (request.action === 'student.get') return { record: recordFor(ownRow) };
          if (request.action === 'student.login' || request.action === 'student.logout') {
            if (dependencies.recordStudentActivity) dependencies.recordStudentActivity(ownRow, request, rows);
            return request.action === 'student.logout' ? { loggedOut: true } : { record: recordFor(ownRow) };
          }
          if (timing) timing.read = Date.now() - readAt;
          if (request.action.indexOf('student.league.') === 0) return leagueSave(ownRow, request, rows, timing);
          return save(ownRow, request, rows, branding);
        }
        throttle('admin:' + dependencies.adminTokenHash);
        if (request.action === 'admin.list') {
          var flags = featureState().features;
          return { records: rows.map(function (row) {
            return publicRecord(row, dependencies.effectiveFeatures ? dependencies.effectiveFeatures(row, flags) : flags, false);
          }) };
        }
        if (request.action.indexOf('admin.features.') === 0) return features(request);
        if (request.action === 'admin.backup') {
          if (dependencies.withRecordings) rows = dependencies.withRecordings(rows);
          return { snapshot: {
            saveSchemaVersion: SAVE_SCHEMA_VERSION,
            exportedAt: timestamp(),
            rows: rows.map(function (row) {
              return { gameId: row.gameId, codeHash: row.codeHash, enabled: row.enabled, state: JSON.parse(JSON.stringify(row.state)) };
            })
          } };
        }
        if (request.action === 'admin.initialize') return initialize(rows, request.records);
        if (typeof request.gameId !== 'string' || !GAME_PATTERN.test(request.gameId)) {
          fail('VALIDATION', 'Choose a valid fictional game ID.', false);
        }
        var selected = rows.filter(function (row) { return row.gameId === request.gameId; });
        if (selected.length !== 1) {
          fail('VALIDATION', 'The fictional game was not found.', false);
        }
        return save(selected[0], request, rows, branding);
      }, false, timing);
    }

    function handle(request) {
      var requestId = safeRequestId(request);
      try {
        return { ok: true, apiVersion: API_VERSION, requestId: requestId, data: dispatch(request) };
      } catch (error) {
        return errorResponse(error, requestId);
      }
    }

    function handleText(text) {
      try {
        if (typeof text !== 'string' || text.length > MAX_BODY_BYTES || utf8Length(text) > MAX_BODY_BYTES) {
          fail('VALIDATION', 'The request body must be at most 16 KiB.', false);
        }
        var parsed;
        try { parsed = JSON.parse(text); }
        catch (error) { fail('VALIDATION', 'The request body must be valid JSON.', false); }
        return handle(parsed);
      } catch (error) {
        return errorResponse(error, null);
      }
    }

    return { handle: handle, handleText: handleText };
  }

  return {
    createService: createService,
    normalizeFeatures: normalizeFeatures,
    singleRowWrite: singleRowWrite,
    weeksForFeatures: weeksForFeatures,
    resolveWeekAccess: resolveWeekAccess,
    weekRules: function () { return WEEK_RULES.map(function (rule) { return { key: rule.key, implemented: rule.implemented, features: rule.features.slice() }; }); },
    progressionForState: progressionForState,
    sports: SPORTS.slice(),
    logos: LOGOS.slice(),
    normalizeState: normalizeState,
    publicRecord: publicRecord,
    fail: fail,
    maxBodyBytes: MAX_BODY_BYTES,
    methodGuidance: function () {
      return {
        ok: false,
        apiVersion: API_VERSION,
        requestId: null,
        error: {
          code: 'VALIDATION',
          message: 'Use POST with a JSON request body. Never place access codes or tokens in URLs.',
          retryable: false
        }
      };
    }
  };
}());

if (typeof module !== 'undefined' && module.exports) module.exports = SportsStorage;
