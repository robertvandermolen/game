/* Instructor-only account administration. Called after authentication and the script lock. */
var AdminCore = (function () {
  'use strict';
  var MAX_ACCOUNTS = 999, MAX_BATCH = 30, MAX_TARGETS = 100, MAX_AUDIT = 20000, MAX_RECEIPTS = 64;
  var GAME = /^league-[0-9]{3}$/, HASH = /^[0-9a-f]{64}$/, TOKEN = /^[A-Za-z0-9_-]{43}$/;
  var LEAGUE_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,23}$/;
  var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  var FEATURES = [
    { key: 'recruiting', label: 'Recruiting', defaultEnabled: true, available: true },
    { key: 'teamStats', label: 'Team statistics', defaultEnabled: false, available: true },
    { key: 'advancedAnalytics', label: 'Advanced analytics', defaultEnabled: false, available: true },
    { key: 'gameLog', label: 'Game log', defaultEnabled: false, available: true }
  ];
  var WEEK_INFO = {
    week1: ['Recruiting', 'Recruiting, scouting, interviews, shortlists, signings and recruiting history.'],
    week2: ['Overrated?', 'Statistical rates, player comparisons and three starting lineup decisions.'],
    week3: ['Boom or Bust?', 'Opening five games, sports news, performance variability and one playing-time decision.'],
    week4: ['The Board Meeting', 'Select evidence from Weeks 1–3 and confirm a two-page report for Board Meeting 1.'],
    week5: ["Who's Number One?", 'Compare the teams, rank the full league and confirm a Coaches Poll ballot with evidence for the top choice. The night off is optional.'],
    week6: ['Can You Beat the Experts?', 'Pick an upset, build and lock a ranking system, then finish the second round to compare predictions.'],
    week7: ['Do You Play It Safe?', 'Coach a scheduled game and schedule practice in the Film Room. Earlier reviews remain complete.'],
    week8: ['Board Meeting 2', 'Review team development, a ranking forecast and the saved coaching evidence. Prepare and confirm the second report.'],
    week9: ['Did It Actually Work?', 'Confirm a 60-minute practice schedule and play or simulate two official games.'],
    week10: ['Pick Your Poison', 'Scout two opponents, set a game plan and keep or adjust it at each coaching break.'],
    week11: ['Fill the Seats', 'Set prices and promotions for two home games and compare their ticket sales.'],
    week12: ['The Third Board Meeting', 'Choose evidence, graphs and recommendations from practice, game plans and ticket sales. Confirm the third board report.'],
    week13: ['Running on Empty', 'Set workloads for three players in the Training Room and finish two official games.'],
    week14: ['Can We Make the Playoffs?', 'Finish the regular season, predict all 11 winners and simulate four tournament rounds. Everyone takes part, even if their team is eliminated.'],
    week15: ['Is It Worth It?', 'Fill three expiring contracts within budget. Confirming the roster immediately opens the final board report.']
  };
  function weekCatalog() {
    return SportsStorage.weekRules().map(function (rule, index) {
      var info = WEEK_INFO[rule.key];
      return { key: rule.key, label: 'Week ' + (index + 1) + (info ? ' · ' + info[0] : ''),
        description: info ? info[1] : 'Reserved for a future course release.',
        implemented: rule.implemented, features: rule.features.slice() };
    });
  }
  var STUDENT_EVENTS = ['login', 'logout', 'sport-selected', 'draft-saved', 'team-created', 'league-initialized', 'shortlist-changed', 'player-signed', 'recruiting-completed', 'interview-viewed', 'lineup-saved', 'lineup-confirmed', 'season-started', 'playing-time-saved', 'playing-time-confirmed', 'board-report-saved', 'board-report-confirmed', 'board-followup-saved', 'board-followup-confirmed', 'board-third-saved', 'board-third-confirmed', 'poll-started', 'ballot-saved', 'ballot-confirmed', 'poll-night-off', 'game-day-draft', 'round-played', 'rankings-locked', 'results-reviewed', 'updated-ballot', 'coach-lineup', 'coach-start', 'coach-control', 'coach-call', 'coach-final', 'coach-review', 'practice-session', 'practice-schedule', 'fixture-simulated', 'strategy-confirmed', 'workloads-confirmed',
    'regular-season-finished', 'bracket-saved', 'playoff-round-completed',
    'offseason-saved', 'offseason-confirmed', 'board-final-saved', 'board-final-confirmed'];
  var OPERATIONS = ['disable', 'reactivate', 'archive', 'restore', 'reset', 'regenerate', 'set-code', 'delete'];
  var FIELDS = {
    'admin.dashboard.overview': [],
    'admin.accounts.list': ['query', 'status', 'sport', 'batchId', 'sort', 'direction', 'limit', 'cursor'],
    'admin.accounts.detail': ['gameId'],
    'admin.accounts.recording': ['gameId','fixtureId','preview'],
    'admin.accounts.create': ['quantity', 'batchId', 'expectedAdminVersion', 'accessCodes'],
    'admin.accounts.change': ['operation', 'targets', 'confirmation', 'accessCode'],
    'admin.accounts.rename': ['target', 'homeCity', 'nickname'],
    'admin.accounts.changeLeagueId': ['target', 'leagueId'],
    'admin.accounts.resetWeekPreview': ['target', 'week'],
    'admin.accounts.resetWeek': ['target', 'week', 'confirmation'],
    'admin.activity.list': ['gameId', 'eventType', 'sport', 'from', 'to', 'limit', 'cursor'],
    'admin.controls.get': [],
    'admin.controls.set': ['feature', 'week', 'weeks', 'enabled', 'targets', 'expectedFeatureVersion'],
    'admin.batches.list': [],
    'admin.batches.create': ['name', 'expectedAdminVersion'],
    'admin.batches.change': ['batchId', 'operation', 'expectedBatchVersion', 'targets', 'confirmation'],
    'admin.backups.list': ['limit', 'cursor'],
    'admin.backups.create': ['reason', 'expectedAdminVersion'],
    'admin.backups.download': ['backupId']
  };
  function object(value) { return value !== null && Object.prototype.toString.call(value) === '[object Object]'; }
  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function version(value) { return Number.isSafeInteger(value) && value >= 0; }
  function timestamp(value) { return typeof value === 'string' && Number.isFinite(Date.parse(value)); }
  function error(code, message) { var result = new Error(message); result.adminCode = code; result.code = code; throw result; }
  function label(value, maximum) {
    if (typeof value !== 'string' || !value.trim() || value.trim().length > maximum || /[\u0000-\u001F\u007F<>]/.test(value)) error('VALIDATION', 'Use a nonempty label within the length limit.');
    return value.trim();
  }
  function featureDefaults() { return SportsStorage.normalizeFeatures(null).features; }
  function featureFlags(raw) { return SportsStorage.normalizeFeatures(raw).features; }
  function weekFlags(raw) { return SportsStorage.normalizeFeatures(raw).weeks; }
  function accountDefaults() {
    return { accountVersion: 0, createdAt: null, firstLoginAt: null, lastLoginAt: null, loginCount: 0, lastActivityAt: null,
      batchId: 'legacy', archivedAt: null, enabledBeforeArchive: null, featureOverrides: {}, weekOverrides: {}, legacyHistory: true, activityReceipts: [] };
  }
  // Only the dashboard ID is editable. Games, film checksums, receipts and
  // activity continue to use the permanent gameId, even after an ID is reused.
  function leagueId(meta, gameId) {
    return meta.accounts[gameId].leagueId || gameId;
  }
  function leagueIds(meta, except) {
    var used = Object.create(null);
    Object.keys(meta.accounts).forEach(function (key) {
      if (key === except) return;
      var value = meta.accounts[key].leagueId;
      if (value === undefined) value = key;
      if (typeof value !== 'string' || !LEAGUE_ID.test(value) || used[value.toLowerCase()])
        error('UNAVAILABLE', 'Stored league IDs are invalid or duplicated.');
      used[value.toLowerCase()] = true;
    });
    return used;
  }
  function normalizeMeta(raw, rows, now) {
    var meta = raw == null ? { schemaVersion: 1, version: 0, trackingSince: now, accounts: {}, batches: [{ batchId: 'legacy', name: 'Existing accounts', version: 0, createdAt: null }], receipts: [], usedGameIds: [], audit: [], activityDroppedBefore: null } : clone(raw);
    if (!object(meta) || meta.schemaVersion !== 1 || !version(meta.version) || !timestamp(meta.trackingSince) || !object(meta.accounts) ||
        !Array.isArray(meta.batches) || meta.batches.length > 1000 || !Array.isArray(meta.receipts) || meta.receipts.length > MAX_RECEIPTS ||
        !Array.isArray(meta.usedGameIds) || !Array.isArray(meta.audit) || meta.audit.length > MAX_AUDIT) error('UNAVAILABLE', 'Instructor metadata is invalid.');
    var known = {};
    meta.batches.forEach(function (batch) {
      if (!object(batch) || typeof batch.batchId !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(batch.batchId) || known[batch.batchId] || typeof batch.name !== 'string' || !version(batch.version)) error('UNAVAILABLE', 'Stored semester batches are invalid.');
      known[batch.batchId] = true;
    });
    rows.forEach(function (row) {
      var account = Object.assign(accountDefaults(), meta.accounts[row.gameId] || {});
      if (!version(account.accountVersion) || !version(account.loginCount) || !known[account.batchId] || !object(account.featureOverrides) || !object(account.weekOverrides) ||
          typeof account.legacyHistory !== 'boolean' || !(account.enabledBeforeArchive === null || typeof account.enabledBeforeArchive === 'boolean') ||
          !Array.isArray(account.activityReceipts) || account.activityReceipts.length > MAX_RECEIPTS || account.activityReceipts.some(function (id) { return !UUID.test(id); }) ||
          ['createdAt', 'firstLoginAt', 'lastLoginAt', 'lastActivityAt', 'archivedAt'].some(function (key) { return account[key] !== null && !timestamp(account[key]); }) ||
          Object.keys(account.weekOverrides).some(function (key) { return !weekCatalog().some(function (week) { return week.key === key && week.implemented; }) || typeof account.weekOverrides[key] !== 'boolean'; }) ||
          Object.keys(account.featureOverrides).some(function (key) { return !FEATURES.some(function (feature) { return feature.key === key; }) || typeof account.featureOverrides[key] !== 'boolean'; })) error('UNAVAILABLE', 'Stored account metadata is invalid.');
      meta.accounts[row.gameId] = account;
      if (meta.usedGameIds.indexOf(row.gameId) === -1) meta.usedGameIds.push(row.gameId);
    });
    if (meta.usedGameIds.some(function (id, index) { return !GAME.test(id) || meta.usedGameIds.indexOf(id) !== index; })) error('UNAVAILABLE', 'Stored account identifiers are invalid.');
    leagueIds(meta);
    return meta;
  }
  function effectiveFeatures(meta, gameId, globalFeatures) {
    var result = featureFlags(globalFeatures);
    var account = meta && meta.accounts && meta.accounts[gameId];
    if (account) {
      Object.keys(account.featureOverrides || {}).forEach(function (key) {
        if (FEATURES.some(function (feature) { return feature.key === key; }) && typeof account.featureOverrides[key] === 'boolean') result[key] = account.featureOverrides[key];
      });
      var overrides = account.weekOverrides || {};
      // A legacy recruiting override remains authoritative until the instructor
      // explicitly changes this league's Week 1 setting.
      SportsStorage.weekRules().forEach(function (rule) {
        if (rule.implemented && typeof overrides[rule.key] === 'boolean') {
          rule.features.forEach(function (key) { result[key] = overrides[rule.key]; });
        }
      });
    }
    result.recruitingHistory = result.recruiting;
    return result;
  }
  function appendAudit(meta, event) {
    meta.audit.push(event);
    if (meta.audit.length > MAX_AUDIT) {
      var removed = meta.audit.splice(0, meta.audit.length - MAX_AUDIT);
      meta.activityDroppedBefore = removed[removed.length - 1].at;
    }
  }
  function recordStudentEvent(meta, row, request, at, nextState, updatedRows) {
    var next = normalizeMeta(meta, updatedRows || [row], at);
    if (!object(request) || !UUID.test(request.requestId || '') || !timestamp(at)) error('VALIDATION', 'Use a supported activity request.');
    var types = [], action = request.action, state = nextState || row.state;
    if (action === 'student.login') types = ['login'];
    else if (action === 'student.logout') types = ['logout'];
    else if (action === 'student.save') types = ['sport-selected'];
    else if (action === 'student.draft') types = ['draft-saved'];
    else if (action === 'student.createTeam') types = ['team-created'];
    else if (action === 'student.league.initialize') types = ['league-initialized'];
    else if (action === 'student.league.interview') types = ['interview-viewed'];
    else if (action === 'student.league.lineup') types = [request.confirmed ? 'lineup-confirmed' : 'lineup-saved'];
    else if (action === 'student.league.seasonAdvance') types = ['season-started'];
    else if (action === 'student.league.playingTime') types = [request.confirmed ? 'playing-time-confirmed' : 'playing-time-saved'];
    else if (action === 'student.league.boardReport') types = [
      request.meeting === 'meeting4' ? (request.confirmed ? 'board-final-confirmed' : 'board-final-saved') :
      request.meeting === 'meeting3' ? (request.confirmed ? 'board-third-confirmed' : 'board-third-saved') :
      request.meeting === 'meeting2' ? (request.confirmed ? 'board-followup-confirmed' : 'board-followup-saved') :
      request.confirmed ? 'board-report-confirmed' : 'board-report-saved'];
    else if (action === 'student.league.pollAdvance') types = [request.checkpoint === 'nightOff' ? 'poll-night-off' : 'poll-started'];
    else if (action === 'student.league.practice') types = ['practice-schedule'];
    else if (action === 'student.league.offseason') types = [request.change.step === 'confirm' ? 'offseason-confirmed' : 'offseason-saved'];
    else if (action === 'student.league.playoffs') {
      if (!request.change || ['finish','save','simulate'].indexOf(request.change.step) < 0)
        error('VALIDATION', 'Choose a bracket action.');
      types = [request.change.step === 'finish' ? 'regular-season-finished' :
        request.change.step === 'save' ? 'bracket-saved' : 'playoff-round-completed'];
    }
    else if (action === 'student.league.fixture' && request.change.step === 'simulate')
      types = request.change.percent === undefined ? ['fixture-simulated'] : ['coach-start'];
    else if (action === 'student.league.fixture' && request.change.step === 'resume')
      types = state.league.fixtures.active ? ['strategy-confirmed'] : ['strategy-confirmed','fixture-simulated'];
    else if (action === 'student.league.coach' || action === 'student.league.fixture') {
      // Batches have one save receipt. Keep individual student actions in
      // order, using the confirmation time and no client-supplied timestamps.
      var steps = request.change.step === 'batch' ? request.change.entries.map(function (e) { return e.action.step; }) : [request.change.step];
      types = steps.map(function (step) {
        return { plan: 'workloads-confirmed', draft: 'coach-lineup', start: 'coach-start', choose: 'coach-call', continue: 'coach-control', delegate: 'coach-control', simulate: 'coach-control',
          finish: 'coach-final', review: 'coach-review' }[step];
      });
    }
    else if (action === 'student.league.gameDay') {
      var step = request.change.step;
      types = [step === 'simulate' ? 'round-played' : step === 'lock' ? 'rankings-locked' :
        step === 'prepare' ? 'poll-night-off' : 'game-day-draft'];
    }
    else if (action === 'student.league.ballot') types = [request.confirmed ? 'ballot-confirmed' : 'ballot-saved'];
    else if (action === 'student.league.shortlist') types = ['shortlist-changed'];
    else if (action === 'student.league.sign') {
      types = ['player-signed'];
      if (state.league && state.organization && typeof LeagueCore !== 'undefined' && LeagueCore.project(state.league, state.organization).complete) types.push('recruiting-completed');
    } else if (action === 'admin.save') types = ['admin-save'];
    else if (action === 'admin.resetTeam') types = ['account-reset'];
    else error('VALIDATION', 'Use a supported activity request.');
    if (nextState && row.state.sport !== state.sport && types.indexOf('sport-selected') === -1) types.push('sport-selected');
    var account = next.accounts[row.gameId];
    account.activityReceipts = account.activityReceipts || [];
    if (account.activityReceipts.indexOf(request.requestId) !== -1) return next;
    if (account.accountVersion === Number.MAX_SAFE_INTEGER || account.loginCount === Number.MAX_SAFE_INTEGER) error('CAPACITY', 'Account activity counters cannot advance.');
    account.accountVersion++;
    account.lastActivityAt = at;
    if (types.indexOf('login') !== -1) { account.loginCount++; account.firstLoginAt = account.firstLoginAt || at; account.lastLoginAt = at; }
    var details = {};
    if (typeof request.playerId === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(request.playerId)) details.playerId = request.playerId;
    if (typeof request.selected === 'boolean') details.selected = request.selected;
    if (typeof state.stage === 'string') details.stage = state.stage;
    if (action === 'student.league.playoffs') details.playoffRounds = state.league.playoffs.stage;
    types.forEach(function (type, index) {
      var eventId = request.requestId + ':' + type + (steps && steps.length > 1 ? ':' + index : '');
      appendAudit(next, { eventId: eventId, requestId: request.requestId, at: at, type: type, gameId: row.gameId, sport: state.sport, actor: action.indexOf('admin.') === 0 ? 'instructor' : 'student', details: clone(details) });
    });
    account.activityReceipts = account.activityReceipts.concat([request.requestId]).slice(-MAX_RECEIPTS);
    return next;
  }
  function createService(deps) {
    var projectionCache = Object.create(null);
    // A dashboard read validates every row. Reuse those checks within the
    // same locked request instead of validating each poll archive twice.
    // Mutations replace row.state and therefore get a fresh validation.
    var checked;
    function checkedState(row) {
      if (!checked.has(row.state)) checked.set(row.state, deps.normalizeState(row.state));
      return checked.get(row.state);
    }
    function fail(code, message) { if (deps.fail) return deps.fail(code, message, false); error(code, message); }
    function now() { return new Date(deps.now()).toISOString(); }
    function validateRows(rows) {
      if (!Array.isArray(rows) || rows.length > MAX_ACCOUNTS) fail('UNAVAILABLE', 'Stored account capacity is invalid.');
      var ids = {}, hashes = {};
      var result = clone(rows);
      result.forEach(function (row) {
        if (!GAME.test(row.gameId) || !HASH.test(row.codeHash) || typeof row.enabled !== 'boolean' || ids[row.gameId] || hashes[row.codeHash]) fail('UNAVAILABLE', 'Stored accounts are invalid or duplicated.');
        checkedState(row);
        ids[row.gameId] = true; hashes[row.codeHash] = true;
      });
      return result;
    }
    function globalState() {
      var raw = deps.readFeatureState ? deps.readFeatureState() : null;
      if (raw && !version(raw.featureVersion)) fail('UNAVAILABLE', 'Stored feature revision is invalid.');
      return Object.assign({}, raw || {}, { featureVersion: raw ? raw.featureVersion : 0, features: featureFlags(raw), weeks: weekFlags(raw), receipts: raw && raw.receipts ? clone(raw.receipts) : [] });
    }
    function gamesPlayed(league) {
      if (!league || !league.season) return 0;
      if (league.playoffs) {
        var team = league.playoffs.field.teams.student;
        return team.wins + team.losses + (team.draws || 0);
      }
      var segments = league.poll ? league.poll.segments : [];
      if (league.fixtures) segments = segments.concat(league.fixtures.rounds.map(function (r) { return r.segment; }));
      return [league.season].concat(segments).reduce(function (total, part) {
        return total + part.games.filter(function (game) { return game[1] === 0 || game[2] === 0; }).length;
      }, 0);
    }
    function accountProjection(row, meta, features) {
      var state = checkedState(row), account = meta.accounts[row.gameId];
      var org = state.organization;
      var savedLineup = state.league && state.league.week2;
      var report = state.league && state.league.boardReports && state.league.boardReports.meeting1;
      var first = state.league && state.league.boardReports && state.league.boardReports.briefing1;
      var second = state.league && state.league.boardReports && state.league.boardReports.meeting2;
      var market = state.league && state.league.offseason;
      var final = state.league && state.league.boardReports && state.league.boardReports.meeting4;
      var third = state.league && state.league.boardReports && state.league.boardReports.meeting3;
      var poll = state.league && state.league.poll;
      var playoffs = state.league && state.league.playoffs;
      var configuredFlags = effectiveFeatures(meta, row.gameId, features);
      var progression = SportsStorage.progressionForState(state, configuredFlags);
      return { gameId: row.gameId, leagueId: leagueId(meta, row.gameId), accountVersion: account.accountVersion, recordVersion: state.version,
        status: account.archivedAt ? 'archived' : row.enabled ? 'active' : 'disabled', enabled: row.enabled,
        createdAt: account.createdAt, firstLoginAt: account.firstLoginAt, lastLoginAt: account.lastLoginAt, loginCount: account.loginCount,
        lastActivityAt: account.lastActivityAt, historyAvailableFrom: meta.trackingSince, historicalLoginStatus: account.legacyHistory ? 'unknown' : 'recorded',
        batchId: account.batchId, sport: state.sport, stage: state.stage, teamName: org ? org.homeCity + ' ' + org.nickname : null,
        organization: org ? { homeCity: org.homeCity, nickname: org.nickname, primaryColor: org.primaryColor, secondaryColor: org.secondaryColor, logoId: org.logoId } : null,
        recruitingComplete: !!(state.league && LeagueCore.completion(state.league).week1),
        teamCreated: !!org,
        lineupProgress: savedLineup ? (savedLineup.decisions || []).length : 0, lineupConfirmed: !!(savedLineup && savedLineup.confirmed),
        seasonGamesPlayed: gamesPlayed(state.league),
        playingTimeConfirmed: progression.completedWeeks.week3 === true,
        boardReportConfirmed: progression.completedWeeks.week4 === true, boardReportDraft: !!(first ? first.draft : report && report.draft),
        practiceComplete: progression.completedWeeks.week9 === true,
        practiceScheduled: !!(state.league && state.league.practice && state.league.practice.plan),
        practiceGames: state.league && state.league.fixtures ? Math.min(2, state.league.fixtures.finals.length) : 0,
        gamePlanComplete: progression.completedWeeks.week10,
        gamePlanStarted: !!(state.league && state.league.fixtures && LeagueCore.fixtureRules().has10(state.league)),
        gamePlanGames: state.league && state.league.fixtures ? Math.min(2, Math.max(0, state.league.fixtures.finals.length - 2)) : 0,
        ticketOfficeComplete: progression.completedWeeks.week11,
        ticketOfficeStarted: !!(state.league && state.league.fixtures && LeagueCore.fixtureRules().has11(state.league)),
        ticketOfficeGames: state.league && state.league.fixtures ? Math.min(2, Math.max(0, state.league.fixtures.finals.length - 4)) : 0,
        trainingRoomComplete: progression.completedWeeks.week13,
        trainingRoomStarted: !!(state.league && state.league.fixtures && state.league.fixtures.training),
        trainingRoomGames: state.league && state.league.fixtures ? Math.max(0, state.league.fixtures.finals.length - 6) : 0,
        offseasonComplete: progression.completedWeeks.week15 === true,
        offseasonOffers: market ? market.picks.filter(Boolean).length : null,
        finalReportDraft: !!(final && final.draft), finalReportConfirmed: !!(final && final.confirmed),
        playoffsComplete: progression.completedWeeks.week14 === true,
        playoffStage: playoffs ? playoffs.stage : null,
        playoffPicksRemaining: playoffs ? playoffs.picks.filter(function (pick) { return pick === null; }).length : null,
        thirdReportConfirmed: progression.completedWeeks.week12, thirdReportDraft: !!(third && third.draft),
        followUpConfirmed: progression.completedWeeks.week8 === true, followUpDraft: !!(second && second.draft),
        pollConfirmed: progression.completedWeeks.week5 === true, pollStarted: !!poll,
        pollDraft: !!(poll && !poll.editions.length && poll.ballot && !poll.ballot.confirmed),
        coachStarted: !!(state.league && state.league.coach), coachComplete: progression.completedWeeks.week7 === true,
        gameDayStarted: !!(state.league && state.league.gameDay), gameDayComplete: progression.completedWeeks.week6 === true,
        weekOverrides: clone(account.weekOverrides), effectiveWeeks: progression.unlockedWeeks,
        availableWeeks: progression.availableWeeks, progression: progression,
        featureOverrides: clone(account.featureOverrides), effectiveFeatures: effectiveFeatures(meta, row.gameId, features) };
    }
    function progressProjection(row, record) {
      var state = checkedState(row), league = state.league;
      if (!league) return { teamCreated: !!state.organization, recruitingComplete: false, signedRecruits: [], lineup: null };
      var full = LeagueCore.project(league, state.organization);
      var season = league.season ? LeagueCore.seasonRules().project(league.season, full) : null;
      // Saved reports and poll history remain available to instructors after a relock.
      // View as Student uses only the gated record.
      var reports = null;
      if (league.boardReports) {
        reports = LeagueCore.boardRules().project(league, full, season);
      }
      var poll = record.league && record.league.poll || null;
      // Relocking Week 3 alone also withholds detailed games and media from
      // the student. Restore them only in the instructor's copy.
      if (league.poll && (league.fixtures || !poll || !poll.games || poll.checkpoint !== league.poll.checkpoint)) poll = LeagueCore.projectPoll(league, full);
      var gameDay = league.gameDay ? LeagueCore.projectGameDay(league, full) : null;
      // Reuse the gated projection when available. After a relock, only
      // instructor inspection can see the archived schedule and results.
      var facility = record.league && record.league.practice ? record.league :
        league.practice ? LeagueCore.projectFacility(league, full) : {};
      var gamePlan = record.league && record.league.gamePlan;
      if (!gamePlan && league.fixtures && LeagueCore.fixtureRules().has10(league))
        gamePlan = LeagueCore.projectGamePlan(league, full);
      var tickets = record.league && record.league.ticketOffice;
      if (!tickets && league.fixtures && LeagueCore.fixtureRules().has11(league))
        tickets = LeagueCore.projectTicketOffice(league, full);
      var training = record.league && record.league.trainingRoom;
      if (!training && league.fixtures && league.fixtures.training)
        training = LeagueCore.projectTrainingRoom(league, full);
      // Send the bracket once. A relocked bracket is visible only in the
      // instructor projection, never in the access-checked student preview.
      var playoffs = league.playoffs && !(record.league && record.league.playoffs)
        ? LeagueCore.projectPlayoffs(league, full) : undefined;
      var market = league.offseason && !(record.league && record.league.offseason)
        ? LeagueCore.projectOffseason(league, full) : undefined;
      return { offseason:market, playoffs:playoffs, trainingRoom:training, ticketOffice:tickets, gamePlan:gamePlan, practice:facility.practice, fixtures:facility.fixtures, teamCreated: !!state.organization, recruitingComplete: full.complete, boardReports: reports, poll: poll, gameDay: gameDay,
        coach: league.coach ? LeagueCore.projectCoach(league, full) : null,
        signedRecruits: full.roster.filter(function (player) { return league.signedIds.indexOf(player.id) !== -1; }),
        recruitingHistory: full.recruitingHistory || null,
        lineup: full.lineup || null, season: season,
        playingTime: season ? season.originalDecision || season.decision : null,
        historicalInformation: 'Historical events that were never recorded are unavailable.' };
    }
    function projectedRecord(row, meta, features) {
      var key = row.gameId + ':' + row.state.version;
      if (!projectionCache[key]) projectionCache[key] = deps.projectRecord(row, effectiveFeatures(meta, row.gameId, features));
      return projectionCache[key];
    }
    function accountList(rows, meta, features) { return rows.map(function (row) { return accountProjection(row, meta, features); }); }
    function filteredAccounts(rows, meta, features, request) {
      var accounts = accountList(rows, meta, features);
      if (request.query !== undefined && (typeof request.query !== 'string' || request.query.length > 100)) fail('VALIDATION', 'Use a search term of at most 100 characters.');
      var query = (request.query || '').toLowerCase();
      accounts = accounts.filter(function (account) {
        return (!query || [account.leagueId, account.teamName || '', account.sport || ''].join(' ').toLowerCase().indexOf(query) !== -1) &&
          (!request.status || account.status === request.status) && (!request.sport || account.sport === request.sport) && (!request.batchId || account.batchId === request.batchId);
      });
      var sort = !request.sort || request.sort === 'gameId' ? 'leagueId' : request.sort;
      if (['leagueId', 'teamName', 'sport', 'status', 'createdAt', 'firstLoginAt', 'lastLoginAt', 'loginCount', 'stage'].indexOf(sort) === -1 ||
          (request.direction !== undefined && ['asc', 'desc'].indexOf(request.direction) === -1)) fail('VALIDATION', 'Choose a supported account sort.');
      var sign = request.direction === 'desc' ? -1 : 1;
      accounts.sort(function (a, b) {
        if (a[sort] == null || b[sort] == null) return a[sort] == null && b[sort] == null ? a.gameId.localeCompare(b.gameId) : a[sort] == null ? 1 : -1;
        var comparison = typeof a[sort] === 'number' ? a[sort] - b[sort] : String(a[sort]).localeCompare(String(b[sort]));
        return comparison * sign || a.gameId.localeCompare(b.gameId);
      });
      return accounts;
    }
    function page(items, request, maximum) {
      var limit = request.limit === undefined ? Math.min(50, maximum) : request.limit;
      var offset = request.cursor == null || request.cursor === '' ? 0 : Number(request.cursor);
      if (!Number.isSafeInteger(limit) || limit < 1 || limit > maximum || !Number.isSafeInteger(offset) || offset < 0 || (request.cursor != null && !/^\d+$/.test(String(request.cursor)))) fail('VALIDATION', 'Use a valid page size and cursor.');
      return { items: items.slice(offset, offset + limit), nextCursor: offset + limit < items.length ? String(offset + limit) : null, total: items.length };
    }
    function visibleEvent(meta, event) {
      return event.actor !== 'student' || !!meta.accounts[event.gameId];
    }
    function activityProjection(meta, events) {
      return events.map(function (event) {
        var details = event.details || {};
        function display(id, index) {
          if (meta.accounts[id]) return leagueId(meta, id);
          return (details.deletedLeagueIds && details.deletedLeagueIds[index] || id) + ' (deleted)';
        }
        return Object.assign({}, event, {
          leagueId: event.gameId ? display(event.gameId, 0) : null,
          leagueIds: (details.gameIds || []).map(display)
        });
      });
    }
    function eventList(meta, request) {
      ['from', 'to'].forEach(function (key) { if (request[key] !== undefined && !timestamp(request[key])) fail('VALIDATION', 'Use a valid activity date range.'); });
      if (request.from && request.to && Date.parse(request.from) > Date.parse(request.to)) fail('VALIDATION', 'The activity start must precede its end.');
      return meta.audit.filter(function (event) {
        var details = event.details || {};
        return visibleEvent(meta, event) && (!request.gameId || event.gameId === request.gameId || (Array.isArray(details.gameIds) && details.gameIds.indexOf(request.gameId) !== -1)) &&
          (!request.eventType || event.type === request.eventType) && (!request.sport || event.sport === request.sport || (Array.isArray(details.sports) && details.sports.indexOf(request.sport) !== -1)) &&
          (!request.from || Date.parse(event.at) >= Date.parse(request.from)) && (!request.to || Date.parse(event.at) <= Date.parse(request.to));
      }).slice().reverse();
    }
    function validateRequest(request, actor) {
      if (!actor || actor.authorized !== true || !HASH.test(actor.subjectHash || '')) fail('AUTH', 'Instructor access could not be verified.');
      if (!object(request) || request.apiVersion !== 1 || !Object.prototype.hasOwnProperty.call(FIELDS, request.action) || !UUID.test(request.requestId || '')) fail('VALIDATION', 'Use a supported instructor action and request ID.');
      var allowed = ['apiVersion', 'action', 'requestId', 'sessionToken', 'adminToken'].concat(FIELDS[request.action]);
      if (Object.keys(request).some(function (key) { return allowed.indexOf(key) === -1; })) fail('VALIDATION', 'The instructor request contains unsupported fields.');
    }
    function targets(request, rows, meta) {
      if (!Array.isArray(request.targets) || !request.targets.length || request.targets.length > MAX_TARGETS) fail('VALIDATION', 'Select between 1 and 100 accounts.');
      var seen = {};
      return request.targets.map(function (target) {
        if (!object(target) || Object.keys(target).some(function (key) { return ['gameId', 'expectedVersion', 'expectedRecordVersion'].indexOf(key) === -1; }) || !GAME.test(target.gameId) || seen[target.gameId] || !version(target.expectedVersion) || !version(target.expectedRecordVersion)) fail('VALIDATION', 'Supply each selected account and both current versions.');
        seen[target.gameId] = true;
        var row = rows.filter(function (item) { return item.gameId === target.gameId; })[0];
        if (!row) fail('NOT_FOUND', 'A selected account no longer exists.');
        if (meta.accounts[row.gameId].accountVersion !== target.expectedVersion || row.state.version !== target.expectedRecordVersion) fail('CONFLICT', 'An account changed after it was displayed. Refresh before trying again.');
        return row;
      });
    }
    function snapshotBackup(reason, rows, meta, features) {
      if (!deps.backup) fail('NOT_CONFIGURED', 'Private backups are not configured.');
      return backupProjection(deps.backup(reason, { gameIds: rows.map(function (row) { return row.gameId; }), rows: clone(rows), meta: clone(meta), featureState: clone(features) }));
    }
    function weekResetRules() {
      if (typeof WeekResetCore !== 'undefined') return WeekResetCore;
      if (typeof require === 'function') return require('./WeekReset.gs');
      return null;
    }
    function resetCatalog(row) {
      var rules = weekResetRules();
      var catalog = rules ? rules.catalog(SportsStorage.weekRules()).filter(function (week) { return week.implemented; }) : weekCatalog().filter(function (week) { return week.implemented; }).map(function (week) {
        return { key: week.key, label: week.label, resettable: false, unavailableReason: 'Week reset is not available in this backend version.' };
      });
      return catalog.map(function (week) {
        return { key: week.key, label: week.label, available: week.resettable === true && !!row.state.league,
          reason: !row.state.league ? 'This account has no saved league to reset.' : week.unavailableReason || null };
      });
    }
    function resetPlan(row, week) {
      var rules = weekResetRules(), catalog = resetCatalog(row);
      var selected = catalog.filter(function (item) { return item.key === week; })[0];
      if (!selected) fail('VALIDATION', 'Choose an implemented week with registered reset rules.');
      var number = Number(week.slice(4));
      var preserved = ['The account, access code, enabled or archived status, and login history.', 'The team identity, sport, original players, statistics, portraits and private league seed.',
        'All work before Week ' + number + '.', 'Class unlocks and individual week overrides. A locked week still needs instructor access.', 'Existing private backups and audit history. A verified private backup is created before this reset.'];
      if (!selected.available || !rules) return { week: week, label: selected.label, confirmation: 'RESET WEEK ' + number, hasChanges: false, canReset: false, reason: selected.reason, affectedWeeks: [], preserved: preserved };
      var state = checkedState(row), planned;
      try { planned = rules.plan(state.league, state.organization, week, SportsStorage.weekRules()); }
      catch (failure) { if (failure && failure.leagueCode) fail(failure.leagueCode, failure.message); throw failure; }
      function summary(key) {
        var league = state.league;
        if (key === 'week1') return 'Clear ' + league.signedIds.length + ' recruited players, ' + league.shortlistIds.length + ' shortlisted players and ' + (league.recruitingEvents || []).length + ' recorded recruiting events. Restore the original recruiting roster and budget.';
        if (key === 'week2') return league.week2 ? 'Clear ' + (league.week2.decisions || []).length + ' starting-lineup decisions, their supporting-statistic snapshots, automatic assignments and draft or confirmation.' : 'No starting-lineup decisions are currently saved.';
        if (key === 'week3') {
          if (!league.season) return 'No current-season games, news or playing-time decisions are currently saved.';
          var games = league.season.games.filter(function (game) { return game[1] === 0 || game[2] === 0; }).length;
          return 'Clear the ' + games + ' opening games, corresponding league results and standings, published news, and playing-time draft, confirmation and future usage adjustment. The opening games are recreated from the retained league seed and lineup when the student next becomes eligible.';
        }
        if (key === 'week4') {
          var report = league.boardReports && league.boardReports.meeting1;
          var saved = [];
          var first = league.boardReports && league.boardReports.briefing1;
          if (first) saved.push('opening evidence and story order' + (first.draft ? ', working draft' : '') + (first.confirmed ? ', confirmed edition' : ''));
          if (report && report.confirmed) saved.push('confirmed report and its saved evidence');
          if (report && report.draft) saved.push('draft');
          return saved.length ? 'Clear the Board Meeting 1 ' + saved.join(' and ') + '.' : 'No Board Meeting 1 report is saved.';
        }
        if (key === 'week5') {
          if (!league.poll) return 'No Week 5 games or Coaches Poll activity are saved.';
          var count = league.poll.editions.length;
          return 'Clear all games after the opening five, their statistics and news' +
            (league.poll.ballot ? ', the ' + (league.poll.ballot.confirmed ? 'submitted ballot' : 'ballot draft') + ' and its evidence' : '') +
            (count ? ', and ' + count + ' Coaches Poll edition' + (count === 1 ? '' : 's') + ' with voting history' : '') + '.';
        }
        if (key === 'week14') {
          var bracket = league.playoffs;
          if (!bracket) return 'No Week 14 results or picks are saved.';
          return 'Clear the regular-season finish, final standings, bracket, all picks and ' +
            bracket.results.length + ' of 11 tournament results' + (bracket.stage === 4 ? ', including the recap' : '') +
            '. Restore the season through the second Training Room game.';
        }
        var item = planned.summary.filter(function (entry) { return entry.week === key; })[0];
        return item ? item.description : 'Clear all saved progress and decisions for ' + key.replace('week', 'Week ') + '.';
      }
      return { week: week, label: selected.label, confirmation: 'RESET WEEK ' + number, hasChanges: planned.changed === true, canReset: planned.changed === true,
        reason: planned.changed === true ? null : 'There is no saved progress in this week or a later week to clear.',
        affectedWeeks: planned.affectedWeeks.map(function (key) {
          var item = catalog.filter(function (entry) { return entry.key === key; })[0];
          return { key: key, label: item ? item.label : key.replace('week', 'Week '), summary: summary(key) };
        }), preserved: preserved };
    }
    function backupProjection(value) {
      var id = value && (value.backupId || value.id), count = value && (value.count === undefined ? value.accountCount : value.count);
      if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(id) || !timestamp(value.createdAt) || !version(count)) fail('UNAVAILABLE', 'Private backup confirmation is invalid.');
      return { backupId: id, createdAt: value.createdAt, reason: String(value.reason || '').slice(0, 120), count: count };
    }
    function issue(rows, count) {
      var result = [], hashes = rows.map(function (row) { return row.codeHash; });
      if (deps.adminTokenHash) hashes.push(deps.adminTokenHash);
      for (var i = 0; i < count; i++) {
        var code = null, hashed;
        for (var attempt = 0; attempt < 8; attempt++) {
          var value = deps.newToken();
          if (!TOKEN.test(value || '')) fail('UNAVAILABLE', 'The secure account-code source is unavailable.');
          // Keep newly exported CSV cells textual without altering any issued
          // legacy code or accepting fewer random bytes from the generator.
          if (!/^[A-Za-z]/.test(value)) continue;
          hashed = deps.hash(value);
          if (HASH.test(hashed) && hashes.indexOf(hashed) === -1) { code = value; hashes.push(hashed); break; }
        }
        if (!code) fail('UNAVAILABLE', 'Could not allocate a unique account code.');
        result.push({ accessCode: code, codeHash: hashed });
      }
      return result;
    }
    function chosenCodes(rows, values, count) {
      if (!Array.isArray(values) || values.length !== count) fail('VALIDATION', 'Supply one chosen access code for each new account.');
      var hashes = rows.map(function (row) { return row.codeHash; });
      if (deps.adminTokenHash) hashes.push(deps.adminTokenHash);
      return values.map(function (code) {
        if (typeof code !== 'string' || code.length === 0) fail('VALIDATION', 'Enter an access code.');
        var hashed = deps.hash(code);
        if (!HASH.test(hashed)) fail('UNAVAILABLE', 'The access-code hash could not be verified.');
        if (hashes.indexOf(hashed) !== -1) fail('VALIDATION', 'An access code is already in use or reserved. Choose a different code for each account.');
        hashes.push(hashed);
        return { accessCode: code, codeHash: hashed };
      });
    }
    function newGameId(meta) {
      for (var number = 1; number <= MAX_ACCOUNTS; number++) {
        var id = 'league-' + String(number).padStart(3, '0');
        if (meta.usedGameIds.indexOf(id) === -1) { meta.usedGameIds.push(id); return id; }
      }
      fail('CAPACITY', 'All 999 permanent account identifiers have been issued. Export archives before planning a capacity migration.');
    }
    function nextLeagueId(used) {
      for (var number = 1; number <= MAX_ACCOUNTS; number++) {
        var id = 'league-' + String(number).padStart(3, '0');
        if (!used[id]) { used[id] = true; return id; }
      }
      fail('CAPACITY', 'All numbered league IDs are in use.');
    }
    function confirm(request, count) {
      var required = request.operation === 'reset' ? 'RESET' : request.operation === 'regenerate' ? 'REGENERATE' : request.operation === 'set-code' ? 'CHANGE CODE' : request.operation === 'delete' ? count > 1 ? 'DELETE ' + count : 'DELETE' : null;
      if (required && request.confirmation !== required) fail('CONFIRMATION_REQUIRED', 'Confirm ' + request.operation + ' for exactly ' + count + ' account(s).');
    }
    function bump(value) { if (!version(value) || value === Number.MAX_SAFE_INTEGER) fail('CAPACITY', 'This revision cannot be advanced.'); return value + 1; }
    function applyAccounts(request, rows, meta, features, at) {
      if (OPERATIONS.indexOf(request.operation) === -1) fail('VALIDATION', 'Choose a supported account operation.');
      var selected = targets(request, rows, meta);
      if (request.operation === 'set-code' && (request.action !== 'admin.accounts.change' || selected.length !== 1)) fail('VALIDATION', 'Change a chosen code for one account at a time.');
      if (request.operation !== 'set-code' && request.accessCode !== undefined) fail('VALIDATION', 'A chosen access code is only accepted when changing that code.');
      confirm(request, selected.length);
      selected.forEach(function (row) {
        var account = meta.accounts[row.gameId];
        bump(account.accountVersion);
        if (request.operation === 'reset') bump(row.state.version);
        if (request.operation === 'reactivate' && account.archivedAt) fail('VALIDATION', 'Restore archived accounts before reactivating them.');
        if (request.operation === 'restore' && !account.archivedAt) fail('VALIDATION', 'Only archived accounts can be restored.');
      });
      var codes = request.operation === 'set-code' ? chosenCodes(rows, [request.accessCode], 1) : request.operation === 'regenerate' ? issue(rows, selected.length) : [];
      var backup = null;
      if (['reset', 'regenerate', 'set-code', 'delete'].indexOf(request.operation) !== -1 || (request.operation === 'archive' && selected.length > 1)) backup = snapshotBackup(request.operation, selected, meta, features);
      var issued = [];
      selected.forEach(function (row, index) {
        var account = meta.accounts[row.gameId];
        account.accountVersion = bump(account.accountVersion);
        account.lastActivityAt = at;
        if (request.operation === 'disable') row.enabled = false;
        if (request.operation === 'reactivate') { if (account.archivedAt) fail('VALIDATION', 'Restore archived accounts before reactivating them.'); row.enabled = true; }
        if (request.operation === 'archive') { if (!account.archivedAt) { account.archivedAt = at; account.enabledBeforeArchive = row.enabled; } row.enabled = false; }
        if (request.operation === 'restore') { if (!account.archivedAt) fail('VALIDATION', 'Only archived accounts can be restored.'); row.enabled = account.enabledBeforeArchive === true; account.archivedAt = null; account.enabledBeforeArchive = null; }
        if (request.operation === 'regenerate' || request.operation === 'set-code') { row.codeHash = codes[index].codeHash; issued.push({ gameId: row.gameId, accessCode: codes[index].accessCode }); }
        if (request.operation === 'reset') {
          var state = checkedState(row);
          row.state = Object.assign({}, state, { sport: null, stage: 'sport-selection', organization: null, league: null,
            teamDraft: { homeCity: '', nickname: '', primaryColor: '#0D2C6C', secondaryColor: '#61AEE1', logoId: 'mustangs' },
            version: bump(state.version), updatedAt: at, receipts: [] });
        }
      });
      var ids = selected.map(function (row) { return row.gameId; });
      if (request.operation === 'delete') {
        var deletedLeagueIds = ids.map(function (id) { return leagueId(meta, id); });
        rows = rows.filter(function (row) { return ids.indexOf(row.gameId) === -1; });
        ids.forEach(function (id) { delete meta.accounts[id]; });
      }
      return { rows: rows, ids: ids, issued: issued, backup: backup, deletedLeagueIds: deletedLeagueIds, deletedIds: request.operation === 'delete' ? ids : [] };
    }
    function handle(request, incomingRows, actor) {
      validateRequest(request, actor);
      projectionCache = Object.create(null);
      checked = new WeakMap();
      var rows = validateRows(incomingRows), at = now(), meta = normalizeMeta(deps.readAdminMeta ? deps.readAdminMeta() : null, rows, at), features = globalState();
      var action = request.action;
      if (action === 'admin.dashboard.overview') {
        var all = accountList(rows, meta, features), summary = { total: all.length, active: 0, disabled: 0, archived: 0, neverLoggedIn: 0, unknownLoginHistory: 0, teamsCreated: 0, recruitingComplete: 0,
          lineupsConfirmed: all.filter(function (account) { return account.lineupConfirmed; }).length,
          playingTimeConfirmed: all.filter(function (account) { return account.playingTimeConfirmed; }).length,
          thirdReportsConfirmed: all.filter(function (account) { return account.thirdReportConfirmed; }).length,
          trainingRoomCompleted: all.filter(function (account) { return account.trainingRoomComplete; }).length,
          rostersConfirmed: all.filter(function (account) { return account.offseasonComplete; }).length,
          finalReportsConfirmed: all.filter(function (account) { return account.finalReportConfirmed; }).length,
          playoffsCompleted: all.filter(function (account) { return account.playoffsComplete; }).length,
          ticketOfficeCompleted: all.filter(function (account) { return account.ticketOfficeComplete; }).length,
          gamePlanCompleted: all.filter(function (account) { return account.gamePlanComplete; }).length,
          practiceCompleted: all.filter(function (account) { return account.practiceComplete; }).length,
          followUpsConfirmed: all.filter(function (account) { return account.followUpConfirmed; }).length,
          boardReportsConfirmed: all.filter(function (account) { return account.boardReportConfirmed; }).length,
          coachReviewsCompleted: all.filter(function (account) { return account.coachComplete; }).length,
          gameDaysCompleted: all.filter(function (account) { return account.gameDayComplete; }).length,
          pollsConfirmed: all.filter(function (account) { return account.pollConfirmed; }).length };
        all.forEach(function (account) { summary[account.status]++; if (account.historicalLoginStatus === 'unknown' && account.loginCount === 0) summary.unknownLoginHistory++; else if (account.loginCount === 0) summary.neverLoggedIn++; if (account.stage === 'team-home') summary.teamsCreated++; if (account.recruitingComplete) summary.recruitingComplete++; });
        var recent = meta.audit.filter(function (event) { return visibleEvent(meta, event); }).slice(-20).reverse();
        return { summary: summary, weeks: weekFlags(features), weekCatalog: weekCatalog(), accounts: all.slice(0, 50), recentActivity: activityProjection(meta, recent), features: features.features, featureVersion: features.featureVersion, batches: clone(meta.batches), adminVersion: meta.version, historyAvailableFrom: meta.trackingSince, activityRetentionLimit: MAX_AUDIT };
      }
      if (action === 'admin.accounts.list') { var list = page(filteredAccounts(rows, meta, features, request), request, 50); return { accounts: list.items, nextCursor: list.nextCursor, total: list.total, adminVersion: meta.version }; }
      if (action === 'admin.accounts.recording') {
        var selected = rows.find(function (item) { return item.gameId === request.gameId; });
        if (!selected || typeof request.preview !== 'boolean' || typeof request.fixtureId !== 'string')
          fail('VALIDATION','Select a recorded fixture.');
        var league = clone(selected.state.league), key = request.fixtureId;
        if (!league || !league.fixtures || !Object.prototype.hasOwnProperty.call(league.fixtures.recordings,key) ||
            request.preview && !projectedRecord(selected,meta,features).features[LeagueCore.recordingFeature(league,key)])
          fail('VALIDATION','This recording is unavailable.');
        if (deps.readRecording) league.fixtures.recordings[key] = deps.readRecording(selected.gameId,key,league.fixtures.recordings[key]);
        var world = Object.assign({},LeagueCore.project(league,selected.state.organization),{season:league.season});
        return {replay:LeagueCore.fixtureRules().replay(world,league,key),readOnly:true};
      }
      if (action === 'admin.accounts.detail') {
        if (!GAME.test(request.gameId || '')) fail('VALIDATION', 'Select a valid account.');
        var own = rows.filter(function (row) { return row.gameId === request.gameId; })[0];
        if (!own) fail('NOT_FOUND', 'The account no longer exists.');
        var record = projectedRecord(own, meta, features), decisions = own.state.league;
        return { account: accountProjection(own, meta, features), record: record, activity: activityProjection(meta, eventList(meta, { gameId: own.gameId }).slice(0, 200)),
          progress: progressProjection(own, record), weekReset: { catalog: resetCatalog(own) },
          decisionHistory: { signedPlayerIds: decisions ? decisions.signedIds.slice() : [], shortlistedPlayerIds: decisions ? decisions.shortlistIds.slice() : [], historicalEventsBeforeTracking: 'Unavailable; events before activity tracking were not recorded.' },
          instructorOnly: { available: false, note: 'Private simulation attributes and future outcomes are not included in inspection.' }, readOnly: true, adminVersion: meta.version };
      }
      if (action === 'admin.accounts.resetWeekPreview') {
        var previewRow = targets({ targets: [request.target] }, rows, meta)[0];
        return { plan: resetPlan(previewRow, request.week) };
      }
      if (action === 'admin.activity.list') { var events = page(eventList(meta, request), request, 200); return { activity: activityProjection(meta, events.items), nextCursor: events.nextCursor, total: events.total, historyAvailableFrom: meta.trackingSince, activityDroppedBefore: meta.activityDroppedBefore || null, activityRetentionLimit: MAX_AUDIT }; }
      if (action === 'admin.controls.get') return { features: features.features, weeks: weekFlags(features), weekCatalog: weekCatalog(), featureVersion: features.featureVersion, accounts: accountList(rows, meta, features).slice(0, 50), nextCursor: rows.length > 50 ? '50' : null, total: rows.length, catalog: clone(FEATURES), adminVersion: meta.version };
      if (action === 'admin.batches.list') return { batches: clone(meta.batches), adminVersion: meta.version };
      if (action === 'admin.backups.list') { var backups = page(deps.listBackups ? deps.listBackups().map(backupProjection) : [], request, 50); return { backups: backups.items, nextCursor: backups.nextCursor, total: backups.total, adminVersion: meta.version }; }
      if (action === 'admin.backups.download') { if (typeof request.backupId !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(request.backupId)) fail('VALIDATION', 'Select a valid private backup.'); return { snapshot: deps.downloadBackup(request.backupId) }; }
      var canonical = clone(request); delete canonical.sessionToken; delete canonical.adminToken; delete canonical.requestId; delete canonical.apiVersion;
      var fingerprint = deps.hash(JSON.stringify(canonical));
      var receipt = meta.receipts.filter(function (item) { return item.requestId === request.requestId; })[0];
      if (receipt) {
        if (receipt.fingerprint !== fingerprint) fail('VALIDATION', 'An instructor request ID cannot be reused for another change.');
        return Object.assign({}, clone(receipt.result), { accounts: accountList(rows.filter(function (row) { return receipt.result.affectedIds.indexOf(row.gameId) !== -1; }), meta, features), issued: [], codesUnavailable: receipt.issuedCodes === true, replayed: true, adminVersion: meta.version });
      }
      var result = { affectedIds: [], issued: [], deletedIds: [], replayed: false }, nextFeatureState = null;
      if (['admin.accounts.create', 'admin.batches.create', 'admin.backups.create'].indexOf(action) !== -1 && request.expectedAdminVersion !== meta.version) fail('CONFLICT', 'Instructor settings changed. Refresh before creating anything.');
      if (action === 'admin.accounts.create') {
        if (!Number.isSafeInteger(request.quantity) || request.quantity < 1 || request.quantity > MAX_BATCH || rows.length + request.quantity > MAX_ACCOUNTS) fail('VALIDATION', 'Create between 1 and 30 accounts within the 999-account limit.');
        var batchId = request.batchId || 'legacy', batch = meta.batches.filter(function (item) { return item.batchId === batchId; })[0];
        if (!batch) fail('VALIDATION', 'Select an existing semester batch.');
        var generated = request.accessCodes === undefined ? issue(rows, request.quantity) : chosenCodes(rows, request.accessCodes, request.quantity);
        var used = leagueIds(meta);
        generated.forEach(function (issued) {
          var id = newGameId(meta);
          rows.push({ gameId: id, codeHash: issued.codeHash, enabled: true, state: deps.normalizeState({ sport: null, version: 0, updatedAt: at, receipts: [] }) });
          meta.accounts[id] = Object.assign(accountDefaults(), { createdAt: at, batchId: batchId, legacyHistory: false, leagueId: nextLeagueId(used) });
          result.affectedIds.push(id); result.issued.push({ gameId: id, accessCode: issued.accessCode });
        });
        batch.version = bump(batch.version);
      } else if (action === 'admin.accounts.change' || action === 'admin.batches.change') {
        if (action === 'admin.batches.change') {
          var existing = meta.batches.filter(function (item) { return item.batchId === request.batchId; })[0];
          if (!existing || existing.version !== request.expectedBatchVersion) fail('CONFLICT', 'The semester batch changed. Refresh before continuing.');
          var expectedIds = rows.filter(function (row) { return meta.accounts[row.gameId].batchId === request.batchId; }).map(function (row) { return row.gameId; }).sort();
          if (!Array.isArray(request.targets) || JSON.stringify(request.targets.map(function (target) { return target.gameId; }).sort()) !== JSON.stringify(expectedIds)) fail('CONFLICT', 'The selected count no longer matches this batch. Refresh before continuing.');
          existing.version = bump(existing.version);
        }
        var changed = applyAccounts(request, rows, meta, features, at);
        rows = changed.rows; result.affectedIds = changed.ids; result.issued = changed.issued; result.deletedIds = changed.deletedIds; if (changed.backup) result.backup = changed.backup;
        if (action === 'admin.batches.change' && request.operation === 'delete' && request.batchId !== 'legacy') {
          meta.batches = meta.batches.filter(function (batch) { return batch.batchId !== request.batchId; });
          result.deletedBatchId = request.batchId;
        }
      } else if (action === 'admin.accounts.resetWeek') {
        var resetRow = targets({ targets: [request.target] }, rows, meta)[0];
        var plan = resetPlan(resetRow, request.week);
        if (!plan.canReset || !plan.hasChanges) fail('VALIDATION', plan.reason || 'This week cannot be reset.');
        if (request.confirmation !== plan.confirmation) fail('CONFIRMATION_REQUIRED', 'Enter ' + plan.confirmation + ' to clear this week and all later progress.');
        var resetState = checkedState(resetRow), resetAccount = meta.accounts[resetRow.gameId];
        // Validate revisions and the new state before the verified backup.
        bump(meta.version); bump(resetAccount.accountVersion);
        var resetLeague;
        try { resetLeague = weekResetRules().resetFrom(resetState.league, resetState.organization, request.week, SportsStorage.weekRules()).league; }
        catch (failure) { if (failure && failure.leagueCode) fail(failure.leagueCode, failure.message); throw failure; }
        var resetNext = deps.normalizeState(Object.assign({}, resetState, { league: resetLeague, version: bump(resetState.version), updatedAt: at, receipts: [] }));
        result.backup = snapshotBackup('reset-' + request.week, [resetRow], meta, features);
        resetRow.state = resetNext;
        resetAccount.accountVersion = bump(resetAccount.accountVersion);
        resetAccount.lastActivityAt = at;
        result.affectedIds = [resetRow.gameId]; result.plan = plan;
      } else if (action === 'admin.accounts.changeLeagueId') {
        var key = targets({ targets: [request.target] }, rows, meta)[0].gameId;
        var previousId = leagueId(meta, key), proposed = request.leagueId;
        if (typeof proposed !== 'string' || !LEAGUE_ID.test(proposed))
          fail('VALIDATION', 'Use 1–24 letters, digits, hyphens or underscores. Start with a letter or digit.');
        if (proposed === previousId) fail('VALIDATION', 'Enter a different league ID.');
        if (leagueIds(meta, key)[proposed.toLowerCase()]) fail('VALIDATION', 'This league ID is already in use.');
        var proposedHash = deps.hash(proposed);
        if (proposedHash === deps.adminTokenHash || rows.some(function (row) { return row.codeHash === proposedHash; }))
          fail('VALIDATION', 'This league ID is unavailable. Choose another anonymous ID.');
        var account = meta.accounts[key];
        account.accountVersion = bump(account.accountVersion);
        account.leagueId = proposed;
        result.affectedIds = [key];
      } else if (action === 'admin.accounts.rename') {
        var renamed = targets({ targets: [request.target] }, rows, meta)[0];
        var existingState = checkedState(renamed);
        if (!existingState.organization) fail('VALIDATION', 'Only a created team can be renamed.');
        var changedNames = { homeCity: request.homeCity, nickname: request.nickname };
        var nextState;
        try {
          nextState = deps.normalizeState(Object.assign({}, existingState, {
            organization: Object.assign({}, existingState.organization, changedNames),
            teamDraft: Object.assign({}, existingState.teamDraft, changedNames),
            version: bump(existingState.version), updatedAt: at
          }));
        } catch (invalidName) {
          fail('VALIDATION', 'Use a fictional home city (up to 48 characters) and team nickname (up to 32 characters), with letters, numbers, spaces, apostrophes, periods, hyphens or &.');
        }
        bump(meta.accounts[renamed.gameId].accountVersion);
        result.backup = snapshotBackup('rename-team', [renamed], meta, features);
        renamed.state = nextState;
        meta.accounts[renamed.gameId].accountVersion = bump(meta.accounts[renamed.gameId].accountVersion);
        meta.accounts[renamed.gameId].lastActivityAt = at;
        result.affectedIds = [renamed.gameId];
      } else if (action === 'admin.controls.set') {
        // Validate the complete selection before applying any overrides. One
        // selection gets one receipt and one revision per affected record.
        var weekly = request.week !== undefined || request.weeks !== undefined;
        var keys = request.weeks !== undefined ? request.weeks : [weekly ? request.week : request.feature];
        var available = weekly ? weekCatalog().filter(function (week) { return week.implemented; }) : FEATURES;
        if ((weekly && request.feature !== undefined) || (request.week !== undefined && request.weeks !== undefined) ||
            !Array.isArray(keys) || !keys.length || keys.length > available.length ||
            keys.some(function (key, index) {
              return keys.indexOf(key) !== index || !available.some(function (item) { return item.key === key; });
            })) fail('VALIDATION', 'Choose distinct implemented weeks or one supported feature.');
        if (!(typeof request.enabled === 'boolean' || request.enabled === null)) fail('VALIDATION', 'Choose a supported access setting.');
        if (request.targets !== undefined) {
          if (request.weeks !== undefined && request.expectedFeatureVersion !== undefined) fail('VALIDATION', 'Choose class defaults or league overrides.');
          targets(request, rows, meta).forEach(function (row) {
            var account = meta.accounts[row.gameId]; account.accountVersion = bump(account.accountVersion);
            var settings = weekly ? account.weekOverrides : account.featureOverrides;
            keys.forEach(function (key) {
              if (request.enabled === null) delete settings[key]; else settings[key] = request.enabled;
            });
            // Switching to weekly control explicitly supersedes a legacy
            // recruiting override. Until this action it is preserved exactly.
            if (weekly && keys.indexOf('week1') !== -1) delete account.featureOverrides.recruiting;
            if (!weekly && request.feature === 'recruiting') delete account.weekOverrides.week1;
            result.affectedIds.push(row.gameId);
          });
        } else {
          if (request.enabled === null || request.expectedFeatureVersion !== features.featureVersion) fail('CONFLICT', 'Global access settings changed. Refresh before continuing.');
          nextFeatureState = clone(features);
          if (weekly) keys.forEach(function (key) { nextFeatureState.weeks[key] = request.enabled; });
          else { nextFeatureState.features[request.feature] = request.enabled; if (request.feature === 'recruiting') nextFeatureState.weeks.week1 = request.enabled; }
          nextFeatureState.features = featureFlags(nextFeatureState);
          nextFeatureState.featureVersion = bump(features.featureVersion); features = nextFeatureState;
        }
        result.features = features.features; result.weeks = weekFlags(features); result.featureVersion = features.featureVersion;
        if (request.weeks !== undefined) result.selectedWeeks = keys.slice();
      } else if (action === 'admin.batches.create') {
        var name = label(request.name, 80);
        if (meta.batches.some(function (item) { return item.name.toLowerCase() === name.toLowerCase(); })) fail('VALIDATION', 'A semester batch already uses that name.');
        var batch = { batchId: deps.newId(), name: name, version: 0, createdAt: at };
        if (!UUID.test(batch.batchId)) fail('UNAVAILABLE', 'The batch identifier source is unavailable.');
        meta.batches.push(batch); result.batch = batch;
      } else if (action === 'admin.backups.create') {
        result.backup = snapshotBackup(request.reason === undefined ? 'Instructor backup' : label(request.reason, 120), rows, meta, features);
      } else fail('VALIDATION', 'The requested instructor operation is unsupported.');
      // Validate the immutable complete result before persisting any transaction.
      validateRows(rows);
      meta.version = bump(meta.version);
      var affectedSports = [];
      incomingRows.forEach(function (row) { if (result.affectedIds.indexOf(row.gameId) !== -1 && row.state.sport && affectedSports.indexOf(row.state.sport) === -1) affectedSports.push(row.state.sport); });
      var audit = { eventId: deps.newId(), requestId: request.requestId, at: at, type: action === 'admin.accounts.change' || action === 'admin.batches.change' ? 'account-' + request.operation : action.replace(/^admin\./, ''), gameId: result.affectedIds.length === 1 ? result.affectedIds[0] : null, sport: affectedSports.length === 1 ? affectedSports[0] : null, actor: 'instructor', subjectHash: actor.subjectHash, details: { count: result.affectedIds.length, gameIds: result.affectedIds.slice(), sports: affectedSports } };
      if (action === 'admin.accounts.resetWeek') {
        audit.details.week = request.week;
        audit.details.affectedWeeks = result.plan.affectedWeeks.map(function (week) { return week.key; });
        audit.details.backupId = result.backup.backupId;
      }
      if (changed && changed.deletedLeagueIds) audit.details.deletedLeagueIds = changed.deletedLeagueIds;
      if (action === 'admin.controls.set' && weekly) {
        audit.details.weeks = keys.slice();
        audit.details.enabled = request.enabled;
      }
      if (action === 'admin.accounts.changeLeagueId') {
        audit.details.previousLeagueId = previousId;
        audit.details.newLeagueId = proposed;
      }
      appendAudit(meta, audit);
      var safeResult = clone(result); delete safeResult.issued;
      meta.receipts.push({ requestId: request.requestId, fingerprint: fingerprint, at: at, issuedCodes: result.issued.length > 0, result: safeResult });
      meta.receipts = meta.receipts.slice(-MAX_RECEIPTS);
      // League IDs and weekly settings change only metadata and feature state.
      // The existing journal can commit those without rewriting every league.
      deps.commitAdminTransaction({ requestId: request.requestId, fingerprint: fingerprint, rows: rows, nextMeta: meta,
        metadataOnly: action === 'admin.controls.set' || action === 'admin.accounts.changeLeagueId', nextFeatureState: nextFeatureState, auditEvents: [audit] });
      result.accounts = accountList(rows.filter(function (row) { return result.affectedIds.indexOf(row.gameId) !== -1; }), meta, features);
      result.adminVersion = meta.version;
      return result;
    }
    return { handle: function (request, rows, actor) {
      try { return handle(request, rows, actor); }
      catch (failure) { if (failure && failure.adminCode) return fail(failure.adminCode, failure.message); throw failure; }
    } };
  }
  return { createService: createService, normalizeMeta: normalizeMeta, effectiveFeatures: effectiveFeatures, recordStudentEvent: recordStudentEvent,
    fields: clone(FIELDS), features: clone(FEATURES), get weeks() { return weekCatalog(); }, maxAccounts: MAX_ACCOUNTS, maxBatch: MAX_BATCH, maxTargets: MAX_TARGETS, auditRetention: MAX_AUDIT };
}());
if (typeof module !== 'undefined' && module.exports) module.exports = AdminCore;
