import { renderWeekStatus } from "./week-status.js?v=20261224-completion";
import { escapeText as esc } from "./athletic-type.js?v=20261221-week2";
import { seasonStatHelp } from "./stat-help.js?v=20261225-coach7";

import { renderSportsCentral } from "./broadcast.js?v=20261223-aspn-final";

const number = value => Number.isFinite(value) ? new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(value) : 'Unavailable';
const teamName = (season, id) => season.teams.find(team => team.id === id)?.name || id;
const recordText = record => record ? `${record.wins}–${record.losses}${record.draws ? '–' + record.draws : ''}` : '—';
const option = (value, label, selected) => '<option value="' + esc(value) + '"' + (selected === value ? ' selected' : '') + '>' + esc(label) + '</option>';
const statLabel = (key, sportKey) => seasonStatHelp({ key }, sportKey)?.name || key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, char => char.toUpperCase());
export function seasonStatHeading(key, sportKey) {
  const help = seasonStatHelp({ key }, sportKey);
  if (!help) return esc(statLabel(key, sportKey));
  const attributes = ' data-stat-help data-stat-name="' + esc(help.name) + '" data-stat-description="' + esc(help.description) + '" aria-describedby="stat-tooltip" title="' + esc(help.description) + '"';
  return '<span tabindex="0"' + attributes + '>' + esc(help.name) + '</span><button type="button" class="stat-info" data-stat-info' + attributes + ' aria-label="About ' + esc(help.name) + '">?</button>';
}


export function targetFrequency(values, target, lowerIsBetter = false) {
  const observed = values.filter(Number.isFinite);
  return { successes: observed.filter(value => lowerIsBetter ? value <= target : value >= target).length, observations: observed.length };
}

function targetFrequencyCards(players, statistic, target) {
  return players.map(player => { const count = targetFrequency(player.analyses?.[statistic.id]?.values || [], target, statistic.lowerIsBetter); return '<div><span>' + esc(player.name) + '</span><strong>' + count.successes + ' of ' + count.observations + ' games</strong></div>'; }).join('');
}

export function dotPlot(players, statistic, target) {
  const values = players.flatMap(player => player.analyses?.[statistic.id]?.values || []).filter(Number.isFinite);
  if (!values.length) return '<p class="muted">No applicable game observations are available for this statistic.</p>';
  const rawLow = Math.min(...values, target), rawHigh = Math.max(...values, target);
  const span = Math.max(rawHigh - rawLow, Math.abs(rawHigh) * .15, 1);
  const low = rawLow < 0 ? rawLow - span * .12 : Math.max(0, rawLow - span * .12), high = rawHigh + span * .12;
  const x = value => 190 + (value - low) / (high - low) * 650;
  const axisY = 248;
  const rows = players.map((player, index) => {
    const counts = new Map(), observations = player.analyses?.[statistic.id]?.values || [];
    const y = 105 + index * 105;
    return '<text x="12" y="' + (y - 15) + '" class="plot-name">' + esc(player.name) + '</text><text x="12" y="' + (y + 9) + '" class="plot-role">' + esc(player.role || (player.starter ? 'Starter' : 'Reserve')) + '</text><line x1="190" x2="840" y1="' + y + '" y2="' + y + '" class="plot-row"/>' + observations.map((value, gameIndex) => {
      if (!Number.isFinite(value)) return '';
      const repeated = counts.get(value) || 0; counts.set(value, repeated + 1);
      return '<circle cx="' + x(value).toFixed(2) + '" cy="' + (y - 8 - repeated * 15) + '" r="6" class="plot-dot plot-player-' + index + '"><title>' + esc(player.name + ' · Game ' + (gameIndex + 1) + ' · ' + statistic.label + ': ' + number(value)) + '</title></circle>';
    }).join('');
  }).join('');
  const ticks = Array.from({ length: 6 }, (_, index) => low + (high - low) * index / 5).map(value => '<line x1="' + x(value) + '" x2="' + x(value) + '" y1="' + axisY + '" y2="' + (axisY + 6) + '" class="plot-axis"/><text x="' + x(value) + '" y="' + (axisY + 27) + '" text-anchor="middle">' + esc(number(value)) + '</text>').join('');
  return '<div class="season-plot-scroll" tabindex="0" role="region" aria-label="Shared-scale performance dot plot"><svg class="season-dot-plot" viewBox="0 0 880 300" role="img" aria-label="' + esc(statistic.label + ' across the opening five games. One row per player, shared scale, repeated values stack vertically. Target ' + number(target) + '.') + '"><title>Individual game performances</title><line x1="' + x(target) + '" x2="' + x(target) + '" y1="32" y2="248" class="plot-target"/><text x="' + x(target) + '" y="20" text-anchor="middle" class="plot-target-label">Target ' + esc(number(target)) + '</text>' + rows + '<line x1="190" x2="840" y1="248" y2="248" class="plot-axis"/>' + ticks + '</svg></div>';
}

function resultLabel(season, game) {
  return teamName(season, game.awayId) + ' ' + game.awayScore + ' · ' + teamName(season, game.homeId) + ' ' + game.homeScore;
}

// Week 3 analyses and Board Meeting 1 still read the original opening sample.
// Current-season player totals come from the dated box scores below.
export function currentLeague(league) {
  const { season, poll } = league;
  if (!season || !poll?.games || !poll.media || season.throughRound >= poll.throughRound) return league;
  const teamTotals = { ...season.teamTotals };
  for (const game of poll.games) {
    const box = game.boxScores.find(b => b.teamId === "student");
    if (box) for (const [key, value] of Object.entries(box.totals)) teamTotals[key] = (teamTotals[key] || 0) + value;
  }
  const media = { ...poll.media };
  const ids = new Set(media.stories.map(item => item.id));
  const archive = (season.media?.stories || []).filter(item => !ids.has(item.id));
  media.stories = [...media.stories, ...archive];
  return { ...league, season: { ...season, teamTotals, media, standings: poll.standings,
    throughRound: poll.throughRound, completedGames: poll.completedGames,
    schedule: poll.schedule, games: [...season.games, ...poll.games] } };
}

const summaryKeys = sport => ({
  basketball: ["minutes", "points", "rebounds", "assists", "steals", "blocks", "turnovers"],
  soccer: ["minutes", "goals", "assists", "shots", "shotsOnTarget", "saves", "goalsAllowed"],
  volleyball: ["sets", "kills", "assists", "digs", "blocks", "aces"],
  football: ["snaps", "passYards", "rushYards", "receivingYards", "tackles", "sacks", "sacksAllowed", "fgMade", "puntYards"],
  baseball: ["plateAppearances", "hits", "hr", "rbi", "outs", "earnedRuns", "strikeouts"],
  softball: ["plateAppearances", "hits", "hr", "rbi", "outs", "earnedRuns", "strikeouts"]
})[sport.replace(/^(mens|womens)-/, "")];

function seasonLine(season, player) {
  const totals = {}, games = [];
  for (const game of season.games) {
    const box = game.boxScores.find(b => b.teamId === "student");
    const line = box?.players.find(row => row.playerId === player.id);
    if (!line) continue;
    games.push({ game, line });
    for (const [key, value] of Object.entries(line.stats)) {
      if (Number.isFinite(value)) totals[key] = (totals[key] || 0) + value;
    }
  }
  return { totals, games };
}
function totalColumns(keys, sportKey) {
  return keys.map(key => `<th scope="col" class="stat-heading">${seasonStatHeading(key, sportKey)}</th>`).join("");
}
function totalCells(keys, totals, played) {
  return keys.map(key => `<td>${!played || totals[key] == null ? "—" : number(totals[key])}</td>`).join("");
}
function currentPlayerTotals(league) {
  if (!league.gameDay) return "";
  const { sportKey, season } = league, keys = summaryKeys(sportKey);
  return `<section class="management-panel season-history"><details>
    <summary>Player totals · Through round ${season.throughRound}</summary>
    <p class="muted">Choose a player for the full game log. A dash marks an unavailable statistic or no appearances.</p>
    <div class="table-scroll" tabindex="0" role="region" aria-label="Current-season player totals">
      <table class="season-table game-log-table"><thead><tr><th scope="col">Player</th>
      <th scope="col">Played</th>${totalColumns(keys, sportKey)}</tr></thead>
      <tbody>${season.players.map(player => {
        const { totals } = seasonLine(season, player);
        return `<tr><th scope="row"><button type="button" class="text-button" data-season-player="${esc(player.id)}">${esc(player.name)}</button><small>${esc(player.position)}</small></th>
          <td>${totals.gp ?? 0}</td>${totalCells(keys, totals, totals.gp)}</tr>`;
      }).join("")}</tbody></table>
    </div></details></section>`;
}
function currentPlayerLog(league, player) {
  const { season, sportKey } = currentLeague(league);
  const { totals, games } = seasonLine(season, player);
  const keys = Object.keys(totals).filter(key => key !== 'gp');
  return `<h3>Through round ${season.throughRound} · ${totals.gp ?? 0} appearances</h3>
    <div class="table-scroll" tabindex="0" role="region" aria-label="Season totals and individual game log">
      <table class="season-table game-log-table"><thead><tr><th scope="col">Game / Role</th>
      ${totalColumns(keys, sportKey)}</tr></thead>
      <tbody><tr class="box-totals"><th scope="row">Season total</th>${totalCells(keys, totals, totals.gp)}</tr>
      ${games.reverse().map(({ game, line }) => `<tr><th scope="row">
        <button type="button" class="text-button" data-season-game="${esc(game.id)}">${esc(game.date)}</button>
        <small>${esc(teamName(season, game.homeId === "student" ? game.awayId : game.homeId))} · ${!line.participated ? "Did not play" : line.starter ? "Starter" : "Reserve"}</small>
        </th>${totalCells(keys, line.stats, line.participated)}</tr>`).join("")}
      </tbody></table></div><h3>Opening five · Week 3 analysis</h3>`;
}

export function renderSeasonHome(league, assignmentMarkup = '') {
  const season = league.season;
  if (!season) return '<main class="management-main"><section class="management-panel season-loading"><p class="round-eyebrow">Current season</p><h2>YOUR SEASON IS GETTING UNDERWAY</h2><p>The opening five games will appear after they are saved.</p></section></main>';
  const record = season.standings.find(team => team.teamId === 'student');
  const recent = season.schedule.filter(game => game.status === 'final' && [game.homeId, game.awayId].includes('student')).slice(-5).reverse();
  const upcoming = season.schedule.filter(game => game.status === 'scheduled' && [game.homeId, game.awayId].includes('student')).slice(0, 3);
  const totals = Object.entries(season.teamTotals || {}).filter(([key]) => !['gp', 'minutes', 'snaps', 'sets', 'outs', 'ab'].includes(key)).slice(0, 6);
  return '<main class="management-main season-home">' + assignmentMarkup +
    '<section class="management-panel season-scoreboard"><div><p class="round-eyebrow">' + esc(season.seasonLabel) + (season.completedGames === 5 ? ' · Opening five' : ' · Round ' + season.throughRound) + '</p><h2>CURRENT SEASON</h2><p class="season-record">' + esc(recordText(record)) + '</p><p class="muted">' + (record?.rank ? 'League position ' + record.rank + ' · ' : '') + season.completedGames + ' games completed</p>' + (league.poll ? '<button type="button" class="text-button" data-route="coaches-poll">ASPN Coaches Poll →</button>' : '') + '</div><div class="season-team-stats"><h3>TEAM PRODUCTION</h3><dl>' + totals.map(([key, value]) => '<div><dt class="stat-heading">' + seasonStatHeading(key, league.sportKey) + '</dt><dd>' + esc(number(value)) + '</dd></div>').join('') + '</dl><button type="button" class="management-secondary" data-route="season-analysis">Explore opening five performances →</button></div></section>' +
    renderSportsCentral(league) +
    currentPlayerTotals(league) +
    '<section class="management-panel season-standings"><p class="round-eyebrow">Through round ' + season.throughRound + '</p><h2>LEAGUE STANDINGS</h2><div class="table-scroll" tabindex="0" role="region" aria-label="Current league standings"><table class="season-table"><thead><tr><th scope="col">Rank / Team</th><th scope="col">Played</th><th scope="col">W</th><th scope="col">L</th>' + (league.sportKey.includes('soccer') ? '<th scope="col">D</th><th scope="col">Pts</th>' : '') + '<th scope="col">For</th><th scope="col">Against</th></tr></thead><tbody>' + season.standings.map(team => '<tr' + (team.teamId === 'student' ? ' class="is-your-team"' : '') + '><th scope="row"><span class="standings-rank">' + team.rank + '</span>' + esc(team.name) + (team.teamId === 'student' ? '<small>Your team</small>' : '') + '</th><td>' + team.played + '</td><td>' + team.wins + '</td><td>' + team.losses + '</td>' + (league.sportKey.includes('soccer') ? '<td>' + team.draws + '</td><td>' + team.points + '</td>' : '') + '<td>' + team.for + '</td><td>' + team.against + '</td></tr>').join('') + '</tbody></table></div></section>' +
    '<section class="management-panel season-results"><h2>RECENT RESULTS</h2><div class="season-result-list">' + recent.map(game => '<button type="button" data-season-game="' + esc(game.id) + '"><span>' + esc(game.date) + '</span><strong>' + esc(resultLabel(season, game)) + '</strong><small>Final · Box score →</small></button>').join('') + '</div>' + (upcoming.length ? '<h3 class="upcoming-heading">UPCOMING SCHEDULE</h3><p class="muted">' + (league.gameDay && ['prepare','first','lab','second'].includes(league.gameDay.stage) ? '<button type="button" class="text-button" data-route="game-day">Continue Game Day →</button>' : 'Additional games begin in a later course week.') + '</p><ul class="season-upcoming">' + upcoming.map(game => '<li><span>' + esc(game.date) + '</span><strong>' + esc(teamName(season, game.awayId) + ' at ' + teamName(season, game.homeId)) + '</strong></li>').join('') + '</ul>' : '') + '</section>' +
    '<section class="management-panel season-history"><details><summary>Previous seasons and recruiting statistics</summary><p class="muted">Current-season performances are separate from the information used to recruit your roster.</p><dl>' + (league.history || []).map(record => '<div><dt>' + esc(record.seasonLabel) + '</dt><dd>' + esc(recordText(record)) + '</dd></div>').join('') + '</dl><button type="button" class="management-secondary" data-route="roster">Review original roster statistics →</button></details></section></main>';
}

export function normalizeSeasonView(season, view, assignment = false) {
  const pairs = assignment ? season.pairs || [] : season.players.flatMap(first => season.players.filter(second => second.id !== first.id && second.position === first.position).map(second => ({
    starterId: first.id, reserveId: second.id, position: first.position,
    statisticIds: season.statistics.filter(statistic => statistic.positions.includes(first.position) && first.analyses[statistic.id]?.n > 0 && second.analyses[statistic.id]?.n > 0).map(statistic => statistic.id),
    opportunityLabel: first.analyses[Object.keys(first.analyses)[0]]?.opportunityLabel || 'playing opportunities'
  })).filter(pair => pair.statisticIds.length));
  if (!assignment && !view.starterId && pairs.length) { view.starterId = pairs[0].starterId; view.reserveId = pairs[0].reserveId; }
  const currentPair = pairs.find(pair => pair.starterId === view.starterId && pair.reserveId === view.reserveId);
  if (!assignment && !view.statisticId && currentPair) view.statisticId = currentPair.statisticIds[0];
  const pair = pairs.find(pair => pair.starterId === view.starterId && pair.reserveId === view.reserveId);
  const statistic = season.statistics.find(statistic => statistic.id === view.statisticId && pair?.statisticIds.includes(statistic.id));
  return { pairs, pair, statistic, players: pair ? [season.players.find(player => player.id === pair.starterId), season.players.find(player => player.id === pair.reserveId)] : [] };
}

function analysisCard(player, statistic) {
  const analysis = player.analyses?.[statistic.id];
  if (!analysis) return '';
  return '<article class="season-player-analysis"><p class="round-eyebrow">' + esc(player.position + ' · ' + (player.role || (player.starter ? 'Starter' : 'Reserve'))) + '</p><h3>' + esc(player.name) + '</h3><dl class="analysis-metrics">' + [['Observations', analysis.n], ...(statistic.kind === 'rate' ? [] : [['Total', analysis.total]]), ['Average', analysis.average], ['Highest', analysis.highest], ['Lowest', analysis.lowest], ['Range', analysis.range], ['Sample SD', analysis.sampleSD]].map(([label, value]) => '<div><dt>' + label + '</dt><dd>' + esc(number(value)) + '</dd></div>').join('') + '</dl>' + (analysis.rate ? '<p class="season-formula"><strong>Total production: ' + esc(number(analysis.rate.numerator)) + ' / ' + esc(number(analysis.rate.denominator)) + ' opportunities</strong><br>' + esc(analysis.rate.formula) + '</p>' : '') + '<div class="table-scroll" tabindex="0" role="region" aria-label="' + esc(player.name + ' individual game performances') + '"><table class="season-table game-log-table"><thead><tr><th scope="col">Game</th><th scope="col">' + esc(statistic.label) + '</th><th scope="col">' + esc(analysis.opportunityLabel || statistic.opportunityLabel || 'Opportunities') + '</th></tr></thead><tbody>' + player.logs.map((log, index) => '<tr><th scope="row"><button type="button" class="text-button" data-season-game="' + esc(log.gameId) + '">' + esc(log.date) + '</button></th><td>' + (!log.participated ? '<span class="muted">Did not participate</span>' : esc(number(analysis.values[index]))) + '</td><td>' + (!log.participated ? '—' : esc(number(analysis.opportunities[index]))) + '</td></tr>').join('') + '</tbody></table></div></article>';
}

export function renderSeasonAnalysis(league, view, { completedWeeks, week5Open = false, assignment = false, blocked = false, readOnly = false } = {}) {
  const season = league.season;
  if (!season) return '<main class="management-main"><section class="management-panel"><h2>CURRENT SEASON</h2><p>Your saved opening games are not available yet.</p></section></main>';
  const saved = season.decision;
  const frozen = assignment && saved?.confirmed && (saved.frozen || week5Open || !!league.poll);
  // A different save can bring in a new lock while local edits are still open.
  // Show the server's decision and keep the analysis target interactive.
  if (frozen) Object.assign(view, saved);
  const { pairs, pair, statistic, players } = normalizeSeasonView(season, view, assignment);
  const starters = [...new Set(pairs.map(pair => pair.starterId))].map(id => season.players.find(player => player.id === id));
  const reserves = pairs.filter(pair => pair.starterId === view.starterId).map(pair => season.players.find(player => player.id === pair.reserveId));
  const statistics = season.statistics.filter(statistic => pair?.statisticIds.includes(statistic.id));
  const observed = players.flatMap(player => player.analyses?.[statistic?.id]?.values || []).filter(Number.isFinite);
  if (!Number.isFinite(view.target) && observed.length) view.target = Math.round((Math.min(...observed) + Math.max(...observed)) / 2);
  const target = Number.isFinite(view.target) ? view.target : 0;
  const high = Math.max(1, ...observed, target);
  const low = Math.min(0, ...observed, target);
  const adjustments = { more: 'Give the reserve more ' + (pair?.opportunityLabel?.toLowerCase() || 'playing time'), same: 'Maintain the current distribution', less: 'Give the reserve less ' + (pair?.opportunityLabel?.toLowerCase() || 'playing time') };
  const changed = saved && ["starterId", "reserveId", "statisticId", "adjustment"].some(key => view[key] !== saved[key]);
  const status = assignment ? renderWeekStatus(3, {
    completedWeeks, confirmed: saved?.confirmed, draft: saved?.confirmed === false,
    detail: frozen ? "Your playing-time decision is final for Week 5. You can review it below." :
      readOnly ? "The playing-time decision is confirmed." :
      changed ? "Your confirmed decision is on file. You have unsaved changes. Confirm again to replace it." :
      "Your playing-time decision is confirmed. You can make changes until Week 5 opens.",
    nextStep: readOnly ? "The playing-time decision is a draft." :
      (changed ? "You have unsaved changes. " : "Draft saved. ") + "Confirm your playing-time decision to finish Week 3."
  }) : "";
  const instructions = frozen ? "Review the starter, reserve and statistic from your confirmed decision." :
    assignment ? "Compare one starter and an eligible reserve using their actual opening five games. Then make one coaching decision for future games." :
    "Explore production and playing opportunities across the opening five games. Compare players in the same position.";
  const warning = week5Open ? "Week 5 is open. Once you confirm, your decision is final." :
    saved?.confirmed ? "Saving a draft reopens Week 3 and pauses access to later weeks until you confirm again." : "";
  const actions = frozen ? "" : readOnly ? '<p class="muted">Read-only student preview.</p>' :
    (warning ? '<p class="draft-warning">' + warning + '</p>' : '') +
    '<div class="lineup-actions"><button type="button" class="management-secondary" data-save-playing-time="draft"' +
    (blocked || !pair || !statistic || !view.adjustment ? ' disabled' : '') + '>Save draft</button>' +
    '<button type="button" class="management-primary" data-save-playing-time="confirm"' +
    (blocked || !pair || !statistic || !view.adjustment ? ' disabled' : '') + '>Confirm and save decision →</button></div>';
  return '<main class="management-main season-analysis"><div class="section-heading"><div><p class="round-eyebrow">Week 3 · Boom or Bust?</p><h2>' + (assignment ? 'WHO DESERVES MORE PLAYING TIME?' : 'PLAYER PERFORMANCE') + '</h2></div><button type="button" class="text-button" data-route="home">Team home →</button></div>' +
    status + '<section class="management-panel"><p>' + instructions + '</p>' +
    '<div class="season-comparison-controls"><label>' + (assignment ? 'Current starter' : 'Player one') + '<select data-season-field="starterId" data-focus-key="season-starter"' + (frozen ? ' disabled' : '') + '><option value="">' + (assignment ? 'Choose a starter' : 'Choose a player') + '</option>' + starters.map(player => option(player.id, player.name + ' · ' + player.position, view.starterId)).join('') + '</select></label><label>' + (assignment ? 'Comparable reserve' : 'Player two') + '<select data-season-field="reserveId" data-focus-key="season-reserve"' + (frozen || !view.starterId ? ' disabled' : '') + '><option value="">' + (assignment ? 'Choose a reserve' : 'Choose a comparable player') + '</option>' + reserves.map(player => option(player.id, player.name + ' · ' + player.position, view.reserveId)).join('') + '</select></label><label>' + (assignment ? 'Supporting statistic' : 'Performance statistic') + '<select data-season-field="statisticId" data-focus-key="season-statistic"' + (frozen || !pair ? ' disabled' : '') + '><option value="">Choose a statistic</option>' + statistics.map(statistic => option(statistic.id, statistic.label, view.statisticId)).join('') + '</select></label></div>' + (!pairs.length ? '<p class="muted">No comparable pair is available in the saved season. Contact your instructor.</p>' : '') + '</section>' +
    (statistic && players.length === 2 ? '<section class="management-panel season-distribution"><div class="section-heading"><div><h2>' + esc(statistic.label.toUpperCase()) + '</h2><p>' + (statistic.lowerIsBetter ? 'At or below the target' : 'At or above the target') + ' counts as achieving it.</p></div></div>' + (statistic.formula ? '<p class="season-formula">' + esc(statistic.formula.replace(/[A-Za-z][A-Za-z0-9]*/g, key => seasonStatHelp({ key }, league.sportKey)?.name || key)) + '</p>' : '') + '<div class="target-controls"><label for="season-target">Performance target <output id="season-target-value">' + esc(number(target)) + '</output></label><div><input id="season-target" type="range" min="' + Math.floor(low * 1.3) + '" max="' + Math.ceil(high * 1.3) + '" step="' + (statistic.kind === 'rate' ? '.01' : '1') + '" value="' + target + '" data-season-target data-focus-key="season-target"><input type="number" step="' + (statistic.kind === 'rate' ? '.01' : '1') + '" value="' + target + '" data-season-target-number data-focus-key="season-target-number" aria-label="Exact performance target"></div></div>' + '<div data-season-plot>' + dotPlot(players, statistic, target) + '</div><div class="target-frequencies" aria-live="polite">' + targetFrequencyCards(players, statistic, target) + '</div><p class="muted season-note">These are historical frequencies from applicable games, not guaranteed future probabilities. A recorded zero counts; a nonappearance or undefined rate does not.</p></section><section class="management-panel"><div class="season-analysis-help"><h2>GAME-BY-GAME COMPARISON</h2>' + (readOnly ? '<details class="season-stat-explanation"><summary>About these statistics</summary><p>Average is the total of applicable game values divided by the number of observations. Range is the highest minus the lowest. Sample standard deviation measures spread around the average using n − 1; fewer than two observations is unavailable.</p></details>' : '<button type="button" class="stat-info" data-stat-info data-stat-help data-stat-name="Average, range and sample standard deviation" data-stat-description="Average is the total of the applicable game values divided by the number of observations. Range is the highest minus the lowest. Sample standard deviation measures spread around the average using n − 1; fewer than two observations is unavailable." aria-describedby="stat-tooltip" aria-label="About Average, range and sample standard deviation">?</button>') + '</div><div class="season-comparison-grid">' + players.map(player => analysisCard(player, statistic)).join('') + '</div></section>' : '') +
    (assignment ? '<section class="management-panel season-coaching"><p class="round-eyebrow">One coaching decision</p><h2>' +
      (frozen ? 'CONFIRMED DISTRIBUTION' : 'SET THE DISTRIBUTION') + '</h2>' +
      (frozen ? '' : '<p>Your adjustment will apply to future games. The first five results remain permanent.</p>') +
      '<fieldset' + (!statistic || frozen || readOnly || blocked ? ' disabled' : '') + '><legend>Reserve participation</legend>' +
      Object.entries(adjustments).map(([value, label]) => '<label class="usage-choice"><input type="radio" name="season-adjustment" value="' + value + '" data-season-adjustment' + (view.adjustment === value ? ' checked' : '') + '><span>' + esc(label) + '</span></label>').join('') +
      '</fieldset>' + actions + '<p class="muted">The saved snapshot retains both players, their roles, game histories and statistical comparison.</p></section>' : '<section class="management-panel"><button type="button" class="management-primary" data-route="playing-time">Open your playing-time decision →</button></section>') + '</main>';
}

function renderCompetitionDetails(season, game) {
  const details = game.details || {};
  if (details.sets) return '<section class="management-panel"><h2>SET SCORES</h2><p>' + esc(teamName(season, game.homeId) + ' / ' + teamName(season, game.awayId)) + '</p><p>' + details.sets.map((set, index) => 'Set ' + (index + 1) + ': ' + set.join('–')).join(' · ') + '</p><p class="muted">' + esc(details.format || '') + '</p></section>';
  if (details.lineScore) return '<section class="management-panel"><h2>LINE SCORE</h2><div class="table-scroll" tabindex="0" role="region" aria-label="Runs by inning"><table class="season-table"><thead><tr><th scope="col">Team / Inning</th>' + details.lineScore.away.map((_, index) => '<th scope="col">' + (index + 1) + '</th>').join('') + '<th scope="col">R</th></tr></thead><tbody>' + [['away', game.awayId, game.awayScore], ['home', game.homeId, game.homeScore]].map(([side, id, score]) => '<tr><th scope="row">' + esc(teamName(season, id)) + '</th>' + details.lineScore[side].map(runs => '<td>' + (runs === null ? '—' : number(runs)) + '</td>').join('') + '<td>' + score + '</td></tr>').join('') + '</tbody></table></div><p class="muted">A dash marks an inning that was not played.</p></section>';
  const conversions = details.twoPoints?.some(Boolean) ? '<section class="management-panel"><h2>TWO-POINT CONVERSIONS</h2><p>' +
    esc(teamName(season, game.homeId)) + ' ' + details.twoPoints[0] + ' · ' + esc(teamName(season, game.awayId)) + ' ' + details.twoPoints[1] + '</p></section>' : '';
  return conversions + (details.overtimes ? '<section class="management-panel"><p>' + details.overtimes + ' overtime period' + (details.overtimes === 1 ? '' : 's') + '</p></section>' : '');
}

// The same projected calendar drives Team Home, the schedule and box scores.
// Only a recorded final can link to a game. Future fixtures are text only.
export function renderSchedule({ season }) {
  if (!season) return "";
  const own = game => [game.homeId, game.awayId].includes("student");
  const upcoming = season.schedule.filter(game => own(game) && game.status === "scheduled");
  const finals = [...season.games].reverse();
  const list = games => `<div class="season-result-list">${games.map(game =>
    `<button type="button" data-season-game="${esc(game.id)}"><span>${esc(game.date)}</span>
      <strong>${esc(resultLabel(season, game))}</strong><small>Final · Box score →</small></button>`).join("")}</div>`;
  return `<main class="management-main game-schedule">
    <section class="management-panel"><p class="round-eyebrow">${esc(season.seasonLabel)}</p><h2>Upcoming opponents</h2>
      ${upcoming.length ? `<ul class="season-upcoming">${upcoming.map(game =>
        `<li><span>${esc(game.date)}</span><strong>${game.homeId === "student" ? "vs. " : "at "}
          ${esc(teamName(season, game.homeId === "student" ? game.awayId : game.homeId))}</strong></li>`).join("")}</ul>` :
        '<p class="muted">No upcoming games on the current schedule.</p>'}
    </section>
    <section class="management-panel"><h2>Previous games</h2>${list(finals.filter(own))}
      <details><summary>Other league results</summary>${list(finals.filter(game => !own(game)))}</details>
    </section></main>`;
}

export function renderSeasonResults(league, gameId) {
  const season = league.season;
  const game = season?.games.find(game => game.id === gameId) || season?.games.filter(game => [game.homeId, game.awayId].includes('student')).slice(-1)[0];
  if (!game) return '<main class="management-main"><section class="management-panel"><h2>RESULTS</h2><p>No completed game is available.</p></section></main>';
  const family = league.sportKey.replace(/^(mens|womens)-/, '');
  const keys = { basketball: ['minutes', 'points', 'rebounds', 'assists', 'fgm', 'fga', 'steals', 'blocks', 'turnovers'], soccer: ['minutes', 'goals', 'assists', 'shots', 'shotsOnTarget', 'saves', 'goalsAllowed'], volleyball: ['sets', 'kills', 'attacks', 'attackErrors', 'assists', 'aces', 'digs', 'blocks'], football: ['snaps', 'passYards', 'rushYards', 'receivingYards', 'passTd', 'rushTd', 'receivingTd', 'tackles', 'sacks'], baseball: ['ab', 'hits', 'hr', 'rbi', 'walks', 'outs', 'earnedRuns', 'strikeouts'], softball: ['ab', 'hits', 'hr', 'rbi', 'walks', 'outs', 'earnedRuns', 'strikeouts'] }[family] || [];
  if (['baseball','softball'].includes(family) && game.boxScores.some(box => 'sacHits' in box.totals)) keys.splice(5,0,'steals','sacHits');
  return '<main class="management-main season-box-score"><div class="section-heading"><div><p class="round-eyebrow">' + esc(game.date) + ' · Final</p><h2>GAME RESULT</h2></div><button type="button" class="text-button" data-route="home">Team home →</button></div><section class="management-panel final-score"><div><span>' + esc(teamName(season, game.awayId)) + '</span><strong>' + game.awayScore + '</strong></div><span>at</span><div><span>' + esc(teamName(season, game.homeId)) + '</span><strong>' + game.homeScore + '</strong></div></section>' + renderCompetitionDetails(season, game) + game.boxScores.map(box => '<section class="management-panel"><h2>' + esc(teamName(season, box.teamId).toUpperCase()) + '</h2><div class="table-scroll" tabindex="0" role="region" aria-label="' + esc(teamName(season, box.teamId) + ' box score') + '"><table class="season-table"><thead><tr><th scope="col">Player / Role</th>' + keys.map(key => '<th scope="col" class="stat-heading">' + seasonStatHeading(key, league.sportKey) + '</th>').join('') + '</tr></thead><tbody>' + box.players.map(player => '<tr><th scope="row">' + esc(player.name) + '<small>' + esc(player.position + ' · ' + (player.starter ? 'Starter' : 'Reserve')) + '</small></th>' + keys.map(key => '<td>' + (!player.participated ? 'DNP' : player.stats[key] == null ? '—' : esc(number(player.stats[key]))) + '</td>').join('') + '</tr>').join('') + '<tr class="box-totals"><th scope="row">Team total</th>' + keys.map(key => '<td>' + (box.totals[key] == null ? '—' : esc(number(box.totals[key]))) + '</td>').join('') + '</tr></tbody></table></div><p class="muted">DNP = did not participate. A dash marks a statistic that does not apply to that role.</p></section>').join('') + '<section class="management-panel"><h2>LEAGUE RESULTS</h2><div class="season-result-list">' + season.games.filter(other => other.round === game.round).map(other => '<button type="button" data-season-game="' + esc(other.id) + '"><span>' + esc(other.date) + '</span><strong>' + esc(resultLabel(season, other)) + '</strong><small>View box score →</small></button>').join('') + '</div></section></main>';
}

export function renderPlayerSeason(league, playerId) {
  const season = league.season, player = season?.players.find(player => player.id === playerId);
  if (!player) return '<section class="management-panel"><h2>CURRENT-SEASON GAME LOG</h2><p>No saved performances are available.</p></section>';
  const relevant = season.statistics.filter(statistic => statistic.positions.includes(player.position) && player.analyses[statistic.id]);
  const subsequent = (league.poll?.games || []).filter(g => [g.homeId, g.awayId].includes("student"));
  const followUp = league.gameDay ? currentPlayerLog(league, player) : subsequent.length ? '<div class="season-result-list"><h3>After the opening five</h3>' + subsequent.map(g => {
    const row = g.boxScores.find(b => b.teamId === "student").players.find(r => r.playerId === playerId);
    return '<button type="button" data-season-game="' + esc(g.id) + '"><strong>' + esc(g.date + " · " + resultLabel(season, g)) + '</strong><small>' +
      (row?.participated ? "Played" : "Did not play") + ' · View box score →</small></button>';
  }).join("") + '</div><h3>Opening five</h3>' : "";
  return '<section class="management-panel"><p class="round-eyebrow">' + esc(season.seasonLabel) + '</p><h2>CURRENT-SEASON PERFORMANCES</h2><p class="muted">Original recruiting statistics remain in the Statistics tab.</p>' + followUp + '<div class="season-single-analyses">' + relevant.map(statistic => '<details><summary>' + esc(statistic.label) + '</summary>' + (statistic.formula ? '<p>' + esc(statistic.formula.replace(/[A-Za-z][A-Za-z0-9]*/g, key => seasonStatHelp({ key }, league.sportKey)?.name || key)) + '</p>' : '') + analysisCard(player, statistic) + '</details>').join('') + '</div><button type="button" class="management-secondary" data-route="season-analysis">Compare opening five performances →</button></section>';
}

export function bindSeasonEvents(root, view, onchange, onsave, season = null, assignment = false) {
  root.querySelectorAll('[data-season-field]').forEach(select => select.addEventListener('change', () => {
    const field = select.dataset.seasonField; view[field] = select.value;
    if (field === 'starterId') { view.reserveId = ''; view.statisticId = ''; }
    if (field === 'reserveId') view.statisticId = '';
    view.target = null;
    onchange();
  }));
  root.querySelectorAll('[data-season-adjustment]').forEach(input => input.addEventListener('change', () => { view.adjustment = input.value; onchange(); }));
  root.querySelectorAll('[data-season-target], [data-season-target-number]').forEach(input => input.addEventListener('input', () => {
    if (input.value === '') return;
    const target = Number(input.value); if (!Number.isFinite(target)) return;
    view.target = target;
    const active = season && normalizeSeasonView(season, view, assignment);
    if (!active?.statistic) { onchange(); return; }
    const plot = root.querySelector('[data-season-plot]'), frequencies = root.querySelector('.target-frequencies'), output = root.querySelector('#season-target-value');
    if (plot) plot.innerHTML = dotPlot(active.players, active.statistic, target);
    if (frequencies) frequencies.innerHTML = targetFrequencyCards(active.players, active.statistic, target);
    if (output) output.textContent = number(target);
    const slider = root.querySelector('[data-season-target]'), exact = root.querySelector('[data-season-target-number]');
    if (slider) { slider.min = String(Math.min(Number(slider.min), target)); slider.max = String(Math.max(Number(slider.max), target)); slider.value = target; }
    if (exact && exact !== input) exact.value = target;
  }));
  root.querySelectorAll('[data-save-playing-time]').forEach(button => button.addEventListener('click', () => onsave?.({ starterId: view.starterId, reserveId: view.reserveId, statisticId: view.statisticId, adjustment: view.adjustment }, button.dataset.savePlayingTime === 'confirm')));
}
