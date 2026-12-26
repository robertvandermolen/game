import "./performance-options.js?v=20261225-experts";
import { openingCard } from "./simulation.js?v=20261225-sideline";
import { renderWeekStatus } from "./week-status.js?v=20261224-completion";
import { escapeText as esc } from "./athletic-type.js?v=20261221-week2";
import { seasonStatHelp, statTerm, evidenceTerm, metricNumber } from "./stat-help.js?v=20261225-sideline";

import { logo, renderSportsCentral } from "./broadcast.js?v=20261225-sideline";

const number = value => Number.isFinite(value) ? new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(value) : 'Unavailable';
const measured = (stat, value, spread = false) => metricNumber(stat, value, "Unavailable", spread);
// Keep the displayed threshold identical to the value used for counting.
const threshold = (stat, value) => {
  const rounded = measured(stat, value);
  return Number.parseFloat(rounded.replace(/,/g, "")) === value ? rounded : String(value) + (stat.format === "percent1" ? "%" : "");
};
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
  // Let the tick interval determine the scale, so an axis of counts
  // has whole numbers and a tight range of rates retains its precision.
  const precision = statistic.kind === 'total' ? 1 : statistic.format === 'percent1' ? .1 :
    statistic.format === 'decimal2' ? .01 : .001;
  const pitch = Math.max(precision,(rawHigh-rawLow)/5);
  const magnitude = 10 ** Math.floor(Math.log10(pitch));
  const step = [1,2,5,10].find(k => k*magnitude >= pitch) * magnitude;
  const first = Math.floor(rawLow/step), last = Math.max(first+1,Math.ceil(rawHigh/step));
  const tickValues = Array.from({length:last-first+1}, (_,i) => Number(((first+i)*step).toPrecision(12)));
  const low = tickValues[0], high = tickValues.at(-1);
  const x = value => 190 + (value-low)/(high-low)*650;
  const axisY = 248;
  const rows = players.map((player, index) => {
    const counts = new Map(), observations = player.analyses?.[statistic.id]?.values || [];
    const y = 105 + index * 105;
    return '<text x="12" y="' + (y - 15) + '" class="plot-name">' + esc(player.name) + '</text><text x="12" y="' + (y + 9) + '" class="plot-role">' + esc(player.role || (player.starter ? 'Starter' : 'Reserve')) + '</text><line x1="190" x2="840" y1="' + y + '" y2="' + y + '" class="plot-row"/>' + observations.map((value, gameIndex) => {
      if (!Number.isFinite(value)) return '';
      const repeated = counts.get(value) || 0; counts.set(value, repeated + 1);
      return '<circle cx="' + x(value).toFixed(2) + '" cy="' + (y - 8 - repeated * 15) + '" r="6" class="plot-dot plot-player-' + index + '"><title>' + esc(player.name + ' · Game ' + (gameIndex + 1) + ' · ' + statistic.label + ': ' + measured(statistic, value)) + '</title></circle>';
    }).join('');
  }).join('');
  const ticks = tickValues.map(value => '<line x1="' + x(value) + '" x2="' + x(value) + '" y1="' + axisY + '" y2="' + (axisY + 6) + '" class="plot-axis"/><text x="' + x(value) + '" y="' + (axisY + 27) + '" text-anchor="middle">' + esc(measured(statistic, value)) + '</text>').join('');
  return '<div class="season-plot-scroll" tabindex="0" role="region" aria-label="Shared-scale performance dot plot"><svg class="season-dot-plot" viewBox="0 0 880 300" role="img" aria-label="' + esc(statistic.label + ' across the opening five games. One row per player, shared scale, repeated values stack vertically. Target ' + threshold(statistic, target) + '.') + '"><title>Individual game performances</title><line x1="' + x(target) + '" x2="' + x(target) + '" y1="32" y2="248" class="plot-target"/><text x="' + x(target) + '" y="20" text-anchor="' + (x(target) > 800 ? 'end' : 'middle') + '" class="plot-target-label">Target ' + esc(threshold(statistic, target)) + '</text>' + rows + '<line x1="190" x2="840" y1="248" y2="248" class="plot-axis"/>' + ticks + '</svg></div>';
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
    if (!line.participated) continue;
    for (const [key, value] of Object.entries(line.stats)) {
      if (Number.isFinite(value)) totals[key] = (totals[key] || 0) + value;
    }
  }
  return { totals, games };
}
// Aggregate raw terms supplied by the server. A game missing any input
// contributes to neither side. A walk with zero official at-bats still
// contributes to pooled OBP and to the on-base component of OPS.
export function pooledRate(rate, logs, position) {
  if (!rate.numeratorTerms?.length || !rate.denominatorTerms?.length || (position && !rate.positions.includes(position))) return null;
  const fractions = [[rate.numeratorTerms, rate.denominatorTerms]];
  if (rate.secondNumeratorTerms) fractions.push([rate.secondNumeratorTerms, rate.secondDenominatorTerms]);
  const keys = [...new Set(fractions.flat(2).map(t => t.key))];
  const totals = Object.fromEntries(keys.map(k => [k,0]));
  let games = 0;
  for (const {participated, stats} of logs) {
    if (!participated || !keys.every(k => k === "gp" || Number.isFinite(stats[k]))) continue;
    if (position === "GK" && rate.id === "cleanSheets:gp" && stats.minutes < 90) continue;
    if (position === "P" && ("plateAppearances" in stats || "outs" in stats)) {
      const pitching = /^(era|whip|pitching|strikeouts:|earnedRuns:)/.test(rate.id);
      if (pitching ? !(stats.battersFaced || stats.outs || stats.hitsAllowed || stats.walksAllowed || stats.earnedRuns) : !stats.plateAppearances) continue;
    }
    games++;
    for (const key of keys) totals[key] += key === "gp" ? 1 : stats[key];
  }
  const sum = terms => terms.reduce((n,t) => n + t.factor * totals[t.key], 0);
  const parts = fractions.map(([n,d]) => [sum(n),sum(d)]);
  if (!games || parts.some(([,d]) => !(d > 0))) return null;
  const value = parts.reduce((n,[top,base],i) => n + (i ? 1 : rate.multiplier) * top/base, 0);
  const formula = parts.map(([top,base],i) => number(top) + " / " + number(base) +
    (i || rate.multiplier === 1 ? "" : " × " + rate.multiplier)).join(" + ");
  return { value, formula, games };
}
function rateSummary(league, logs, position) {
  const rows = (league.rates || []).filter(rate => position || rate.format === "percent1" ||
    ["era","whip","battingAverage","onBase","slugging","ops","iso","fieldingPct","hitting:attacks","astTo","yardsTarget","puntYards:punts"].includes(rate.id))
    .map(rate => {
      const pooled = pooledRate(rate, logs, position);
      if (!pooled) return "";
      return '<tr><th scope="row">' + statTerm(rate.label, "rate:" + rate.id, league.sportKey, league.rates, true) + '</th><td>' +
        esc(measured(rate, pooled.value)) + '</td><td>' + esc(pooled.formula) + '</td><td>' + pooled.games + '</td></tr>';
    }).join("");
  return rows ? '<details class="role-more"><summary>' + (position ? "Player" : "Team") + ' rates · Current season</summary>' +
    '<p class="muted">Each rate pools the raw counts from games with all required inputs. Counts may differ when earlier games did not record a statistic.</p>' +
    '<div class="table-scroll" tabindex="0"><table class="season-table"><thead><tr><th>Statistic</th><th>Pooled rate</th><th>Calculation</th><th>Games with data</th></tr></thead><tbody>' + rows + '</tbody></table></div></details>' : "";
}
function applicable(league, position, key) {
  const roles = league.config?.statColumns?.find(column => column.key === key)?.positions;
  return !roles || roles.includes(position);
}
function totalColumns(keys, sportKey) {
  return keys.map(key => `<th scope="col" class="stat-heading">${seasonStatHeading(key, sportKey)}</th>`).join("");
}
function totalCells(keys, totals, played, league, position) {
  return keys.map(key => `<td>${!played || !applicable(league, position, key) || totals[key] == null ? "—" : number(totals[key])}</td>`).join("");
}
function currentPlayerTotals(league) {
  if (!league.season?.games?.length) return "";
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
          <td>${totals.gp ?? 0}</td>${totalCells(keys, totals, totals.gp, league, player.position)}</tr>`;
      }).join("")}</tbody></table>
    </div></details>
    ${rateSummary(league, season.games.flatMap(game => game.boxScores.filter(box => box.teamId === "student").map(box => ({ participated: true, stats:box.totals }))))}
    </section>`;
}
function currentPlayerLog(league, player) {
  const { season, sportKey } = currentLeague(league);
  const { totals, games } = seasonLine(season, player);
  const keys = Object.keys(totals).filter(key => key !== 'gp' && applicable(league, player.position, key));
  return `<h3>Through round ${season.throughRound} · ${totals.gp ?? 0} appearances</h3>
    ${rateSummary(league, games.map(g => g.line), player.position)}
    <div class="table-scroll" tabindex="0" role="region" aria-label="Season totals and individual game log">
      <table class="season-table game-log-table"><thead><tr><th scope="col">Game / Role</th>
      ${totalColumns(keys, sportKey)}</tr></thead>
      <tbody><tr class="box-totals"><th scope="row">Season total</th>${totalCells(keys, totals, totals.gp, league, player.position)}</tr>
      ${games.reverse().map(({ game, line }) => `<tr><th scope="row">
        <button type="button" class="text-button" data-season-game="${esc(game.id)}">${esc(game.date)}</button>
        <small>${esc(teamName(season, game.homeId === "student" ? game.awayId : game.homeId))} · ${!line.participated ? "Did not play" : line.starter ? "Starter" : "Reserve"}</small>
        </th>${totalCells(keys, line.stats, line.participated, league, player.position)}</tr>`).join("")}
      </tbody></table></div><h3>Opening five · Week 3 analysis</h3>`;
}

function fixtureNotice(season) {
  return season.schedule.at(-1)?.round === 11 ? '<p class="muted">Round 12 opponents are announced after round 11.</p>' : '';
}

export function renderSeasonHome(league, assignmentMarkup = '', { openingLink = false } = {}) {
  const season = league.season;
  if (!season) return '<main class="management-main"><section class="management-panel season-loading"><p class="round-eyebrow">Current season</p><h2>START YOUR SEASON</h2><p>Review your lineup and choose Simulate First 5 Games to begin.</p></section></main>';
  const showStandings = !!league.poll && season.completedGames > 5;
  const record = season.standings.find(team => team.teamId === 'student');
  const recent = season.schedule.filter(game => game.status === 'final' && [game.homeId, game.awayId].includes('student')).slice(-5).reverse();
  const upcoming = season.schedule.filter(game => game.status === 'scheduled' && [game.homeId, game.awayId].includes('student')).slice(0, 3);
  const totals = Object.entries(season.teamTotals || {}).filter(([key]) => !['gp', 'minutes', 'snaps', 'sets', 'outs', 'ab'].includes(key)).slice(0, 6);
  return '<main class="management-main season-home">' + assignmentMarkup +
    '<section class="management-panel season-scoreboard"><div><p class="round-eyebrow">' + esc(season.seasonLabel) + (season.completedGames === 5 ? ' · Opening five' : ' · Round ' + season.throughRound) + '</p><h2>CURRENT SEASON</h2><p class="season-record">' + esc(recordText(record)) + '</p><p class="muted">' + (showStandings && record?.rank ? 'League position ' + record.rank + ' · ' : '') + season.completedGames + ' games completed</p>' +
      (openingLink ? '<button type="button" class="text-button opening-link" data-route="opening-five">Opening Five results →</button>' : '') +
      (showStandings ? '<button type="button" class="text-button" data-route="coaches-poll">ASPN Coaches Poll →</button>' : '') + '</div><div class="season-team-stats"><h3>TEAM PRODUCTION</h3><dl>' + totals.map(([key, value]) => '<div><dt class="stat-heading">' + seasonStatHeading(key, league.sportKey) + '</dt><dd>' + esc(number(value)) + '</dd></div>').join('') + '</dl><button type="button" class="management-secondary" data-route="season-analysis">Explore opening five performances →</button></div></section>' +
    renderSportsCentral(league) +
    currentPlayerTotals(league) +
    (showStandings ? '<section class="management-panel season-standings"><p class="round-eyebrow">Through round ' + season.throughRound + '</p><h2>LEAGUE STANDINGS</h2><div class="table-scroll" tabindex="0" role="region" aria-label="Current league standings"><table class="season-table"><thead><tr><th scope="col">Rank / Team</th><th scope="col">Played</th><th scope="col">' + statTerm("W", "wins", league.sportKey) + '</th><th scope="col">' + statTerm("L", "losses", league.sportKey) + '</th>' + (league.sportKey.includes('soccer') ? '<th scope="col">' + statTerm("D", "draws", league.sportKey) + '</th><th scope="col">' + statTerm("Pts", "standingPoints", league.sportKey) + '</th>' : '') + '<th scope="col">' + statTerm("For", "for", league.sportKey) + '</th><th scope="col">' + statTerm("Against", "against", league.sportKey) + '</th></tr></thead><tbody>' + season.standings.map(team => '<tr' + (team.teamId === 'student' ? ' class="is-your-team"' : '') + '><th scope="row"><span class="standings-rank">' + team.rank + '</span>' + esc(team.name) + (team.teamId === 'student' ? '<small>Your team</small>' : '') + '</th><td>' + team.played + '</td><td>' + team.wins + '</td><td>' + team.losses + '</td>' + (league.sportKey.includes('soccer') ? '<td>' + team.draws + '</td><td>' + team.points + '</td>' : '') + '<td>' + team.for + '</td><td>' + team.against + '</td></tr>').join('') + '</tbody></table></div></section>' : '') +
    '<section class="management-panel season-results"><h2>RECENT RESULTS</h2><div class="season-result-list">' + recent.map(game => '<button type="button" data-season-game="' + esc(game.id) + '"><span>' + esc(game.date) + '</span><strong>' + esc(resultLabel(season, game)) + '</strong><small>Final · Box score →</small></button>').join('') + '</div>' + (upcoming.length ? '<h3 class="upcoming-heading">UPCOMING SCHEDULE</h3><p class="muted">' + (league.gameDay && ['prepare','first','lab','second'].includes(league.gameDay.stage) ? '<button type="button" class="text-button" data-route="game-day">Continue Game Day →</button>' : 'Additional games begin in a later course week.') + '</p><ul class="season-upcoming">' + upcoming.map(game => '<li><span>' + esc(game.date) + '</span><strong>' + esc(teamName(season, game.awayId) + ' at ' + teamName(season, game.homeId)) + '</strong></li>').join('') + '</ul>' : '') + fixtureNotice(season) + '</section>' +
    '<section class="management-panel season-history"><details><summary>Previous seasons and recruiting statistics</summary><p class="muted">Current-season performances are separate from the information used to recruit your roster.</p><dl>' + (league.history || []).map(record => '<div><dt>' + esc(record.seasonLabel) + '</dt><dd>' + esc(recordText(record)) + '</dd></div>').join('') + '</dl><button type="button" class="management-secondary" data-route="roster">Review original roster statistics →</button></details></section></main>';
}

// The server projects the opening segment independently of the poll and
// coached rounds. Only read this segment, even when later games are available.
export function openingResults({ season, sportKey }) {
  const soccer = sportKey.includes("soccer");
  let wins = 0, losses = 0, draws = 0;
  return season.games.filter(game => [game.homeId, game.awayId].includes("student"))
    .sort((a, b) => a.round - b.round).slice(0, 5).map(game => {
      const home = game.homeId === "student";
      const score = home ? game.homeScore : game.awayScore;
      const against = home ? game.awayScore : game.homeScore;
      const opponent = season.teams.find(t => t.id === (home ? game.awayId : game.homeId));
      const outcome = score === against ? "Draw" : score > against ? "Win" : "Loss";
      if (outcome === "Win") wins++;
      else if (outcome === "Loss") losses++;
      else draws++;
      const record = wins + "–" + losses + (soccer ? "–" + draws : "");
      const detail = game.details || {};
      const extra = detail.overtimes ? (detail.overtimes > 1 ? detail.overtimes : "") + "OT" :
        detail.innings > detail.regulationInnings ? detail.innings + " innings" : "";
      return { id: game.id, date: game.date, home, opponent, outcome, wins, losses, draws, record,
        score: score + "–" + against + (sportKey.includes("volleyball") ? " sets" : ""), extra };
    });
}

function openingRow(result, index, reveal) {
  const { id, date, home, opponent, outcome, score, record, extra } = result;
  return `<li class="opening-row"${reveal ? ' hidden data-opening-step data-record="' + esc(record) + '"' : ''}>
    ${logo(opponent)}
    <div><small>Game ${index + 1} · ${home ? "Home" : "Away"}${reveal ? "" : " · " + esc(date)}</small>
      <strong>${esc(opponent.name)}</strong></div>
    <div class="opening-final">
      <span class="opening-${outcome.toLowerCase()}">${outcome}</span>
      <strong>${esc(score)}</strong>${extra ? "<small>" + esc(extra) + "</small>" : ""}
    </div>
    ${reveal ? "" : `<button type="button" class="text-button" data-season-game="${esc(id)}"
      aria-label="Box score for Game ${index + 1} against ${esc(opponent.name)}">Box Score →</button>`}
  </li>`;
}

function openingColumn(key, { sportKey, config }, sortKey, descending) {
  const active = key === sortKey, down = active && descending;
  const help = key === "name" ? null : seasonStatHelp({ key }, sportKey);
  const label = key === "name" ? "Player" : config.statColumns.find(col => col.key === key)?.label || statLabel(key, sportKey);
  const attrs = help ? ` data-stat-help data-stat-name="${esc(help.name)}" data-stat-description="${esc(help.description)}" aria-describedby="stat-tooltip"` : "";
  return `<th scope="col" class="stat-heading" aria-sort="${!active ? "none" : down ? "descending" : "ascending"}">
    <button type="button" class="column-sort${active ? " is-sorted" : ""}" data-opening-sort="${esc(key)}"
      data-focus-key="opening-${esc(key)}" data-focus="opening-${esc(key)}" aria-label="Sort by ${esc(help?.name || label)}, ${down || (!active && key === "name") ? "ascending" : "descending"}"${attrs}>
      ${esc(label)}<span class="sort-indicator" aria-hidden="true">${down ? "↓" : "↑"}</span>
    </button>${help ? `<button type="button" class="stat-info" data-stat-info${attrs} aria-label="About ${esc(help.name)}">?</button>` : ""}
  </th>`;
}

function openingPerformances(league, view) {
  const { season, config, sportKey } = league;
  const role = view.position;
  const raw = season.statistics.filter(stat => stat.kind === "total");
  const keys = new Set(summaryKeys(sportKey));
  if (role) for (const stat of raw) if (stat.positions.includes(role)) keys.add(stat.id);
  const rows = season.players.filter(p => !role || p.position === role).map(player => {
    const logs = player.logs.filter(log => log.participated);
    const values = { name: player.name, gp: logs.length };
    for (const key of keys) {
      // Use the role-aware analysis so a missed appearance or unobserved
      // opportunity never becomes a recorded zero. Sum only raw workload.
      // Snaps are a graph choice for line/defensive roles but still the
      // workload column for every offensive skill player and specialist.
      if (key !== "snaps" && raw.some(stat => stat.id === key)) values[key] = player.analyses[key]?.total;
      else if (logs.length && logs.every(log => Number.isFinite(log.stats[key])) && applicable(league, player.position, key))
        values[key] = logs.reduce((sum, log) => sum + log.stats[key], 0);
    }
    return { player, values };
  });
  const columns = ["name", "gp", ...[...keys].filter(key => rows.some(row => row.values[key] != null))];
  const sortKey = columns.includes(view.sortKey) ? view.sortKey : null;
  if (sortKey) rows.sort((a, b) => {
    const x = a.values[sortKey], y = b.values[sortKey];
    if (x == null || y == null) return Number(x == null) - Number(y == null);
    return (view.descending ? -1 : 1) * (sortKey === "name" ? x.localeCompare(y) : x - y);
  });
  return `<section class="management-panel opening-performances">
    <div class="section-heading"><div><h2>Player performances</h2>
      <p>Opening five totals · A dash means no appearance or no applicable data.</p></div>
      <label>Position <select data-opening-position data-focus-key="opening-position" data-focus="opening-position">
        <option value="">All positions</option>
        ${config.positions.map(p => option(p.position, p.position + " · " + p.label, role)).join("")}
      </select></label>
    </div>
    <button type="button" class="text-button" data-route="season-analysis">Performances · Compare players and view graphs →</button>
    <div class="table-scroll" tabindex="0" role="region" aria-label="Opening five player totals">
      <table class="season-table game-log-table">
        <thead><tr>${columns.map(key => openingColumn(key, league, sortKey, view.descending)).join("")}</tr></thead>
        <tbody>${rows.map(({ player, values }) => `<tr>
          <th scope="row">
            <button type="button" class="text-button" data-season-player="${esc(player.id)}" data-player-tab="overview"
              aria-label="Profile for ${esc(player.name)}">${esc(player.name)}</button>
            <small>${esc(player.position)} · ${player.starter ? "Starter" : "Reserve"}</small>
            <button type="button" class="text-button player-log-link" data-season-player="${esc(player.id)}"
              aria-label="Game log for ${esc(player.name)}">Game log →</button>
          </th>
          ${columns.slice(1).map(key => `<td>${values[key] == null ? "—" : number(values[key])}</td>`).join("")}
        </tr>`).join("")}</tbody>
      </table>
    </div>
  </section>`;
}

function openingCoverage(league) {
  const { season } = league, { media } = season;
  if (!media) return renderSportsCentral(league);
  // The archive should still read as a recap after the schedule moves on.
  const stories = media.stories.filter(s => !["race", "standings", "upcoming", "coaching"].includes(s.category));
  const ids = new Set(stories.map(s => s.id));
  const featuredIds = media.featuredIds.filter(id => ids.has(id));
  const ticker = media.ticker.filter(t => t.type !== "upcoming" && (!t.storyId || ids.has(t.storyId)));
  return renderSportsCentral({ ...league, season: { ...season, media: { ...media, stories, featuredIds, ticker } } });
}

export function renderOpeningFive(league, view = {}, { reveal = false, completedWeeks } = {}) {
  const { season, sportKey } = league;
  if (!season) return "";
  const results = openingResults(league);
  if (results.length !== 5) return '<main class="management-main"><p>Opening results are unavailable. Reload your saved progress.</p></main>';
  const team = season.teams.find(t => t.id === "student");
  const { wins, losses, draws, record } = results.at(-1);
  const breakdown = [wins + (wins === 1 ? " win" : " wins"), losses + (losses === 1 ? " loss" : " losses")];
  if (sportKey.includes("soccer")) breakdown.push(draws + (draws === 1 ? " draw" : " draws"));
  const header = `<header class="opening-header">
    ${logo(team)}
    <div><p>${esc(team.name)}</p><h1 class="opening-title" tabindex="-1">Opening Five</h1></div>
    <div class="opening-record">
      ${reveal ? '<strong data-opening-record aria-live="polite" aria-atomic="true"></strong>' :
        statTerm(record, "record", sportKey) + '<small>' + breakdown.join(" · ") + '</small>'}
    </div>
  </header>`;
  const games = `<ol class="opening-list">${results.map((g, i) => openingRow(g, i, reveal)).join("")}</ol>`;
  if (reveal) return `<main class="management-main opening-five opening-reveal">${header}
    <section class="management-panel opening-games">
      <div class="section-heading"><h2>Final scores</h2>
        <button type="button" class="text-button" data-skip-opening>Skip reveal →</button>
      </div>${games}
    </section>
  </main>`;
  const confirmed = !!season.activeDecision || season.decision?.confirmed === true;
  const status = renderWeekStatus(3, {
    completedWeeks, confirmed, draft: season.decision?.confirmed === false,
    detail: "You can still change playing time for future games while Week 3 is open.",
    nextStep: "Your draft is saved. Confirm the decision to finish Week 3."
  });
  return `<main class="management-main opening-five">
    ${header}
    <section class="management-panel opening-task">
      <div><p class="round-eyebrow">Week 3 assignment</p><h2>Boom or Bust?</h2>
        ${status || "<p>Review your first five games, then compare a starter and a reserve to set playing time.</p>"}
      </div>
      <button type="button" class="management-primary" data-route="playing-time">Adjust Playing Time →</button>
    </section>
    <section class="management-panel opening-games">
      <div class="section-heading"><h2>Game results</h2><small>Our score first</small></div>
      ${games}
    </section>
    ${openingCoverage(league)}
    ${openingPerformances(league, view)}
  </main>`;
}

// This timer only reveals saved finals. Navigation, disposal, or skipping
// cancels it. No presentation state is persisted or sent to the server.
export function bindOpeningReveal(root, finish) {
  const skip = root.querySelector("[data-skip-opening]");
  if (!skip) return;
  const view = root.ownerDocument?.defaultView || globalThis;
  const motion = view.matchMedia?.("(prefers-reduced-motion: reduce)");
  const rows = [...root.querySelectorAll("[data-opening-step]")];
  const record = root.querySelector("[data-opening-record]");
  let timer, index = 0, disposed = false;
  function dispose() {
    disposed = true;
    view.clearTimeout(timer);
    skip.removeEventListener?.("click", done);
    motion?.removeEventListener?.("change", reduce);
  }
  function done() {
    if (disposed) return;
    dispose();
    finish();
  }
  function reduce() { if (motion.matches) done(); }
  function next() {
    if (disposed) return;
    if (motion?.matches || index === rows.length) return done();
    const row = rows[index++];
    row.hidden = false;
    record.textContent = row.dataset.record;
    timer = view.setTimeout(next, 700);
  }
  skip.addEventListener("click", done);
  motion?.addEventListener?.("change", reduce);
  next();
  return dispose;
}

const pairCache = new WeakMap();
function performancePairs(season, sport) {
  const cached = pairCache.get(season);
  if (cached && cached.sport === sport) return cached.pairs;
  const pairs = [];
  for (const first of season.players) {
    for (const second of season.players) {
      if (first.id === second.id || first.position !== second.position) continue;
      const choices = globalThis.PerformanceOptions.select(sport, [first, second], season.statistics, 2);
      if (choices.statisticIds.length) pairs.push({ starterId:first.id, reserveId:second.id, ...choices });
    }
  }
  pairCache.set(season, {sport, pairs});
  return pairs;
}

export function normalizeSeasonView(season, view, assignment = false, sport = season.sportKey) {
  const pairs = assignment ? season.pairs || [] : performancePairs(season, sport);
  // The exploration page opens on an example. The assignment always opens
  // blank or on the student's saved selection, never an example or suggestion.
  if (!assignment && view.starterId == null && pairs.length) {
    view.starterId = pairs[0].starterId;
    view.reserveId = pairs[0].reserveId;
    view.statisticId = pairs[0].statisticIds[0];
  }
  const pair = pairs.find(p => p.starterId === view.starterId && p.reserveId === view.reserveId);
  const statistic = season.statistics.find(s => s.id === view.statisticId && pair?.statisticIds.includes(s.id));
  const players = pair ? [pair.starterId,pair.reserveId].map(id => season.players.find(p => p.id === id)) : [];
  return { pairs, pair, statistic, players };
}

function performanceSelector(season, pair, view, assignment, blocked) {
  const ids = pair?.statisticIds || [];
  const primary = pair?.primaryStatisticIds || ids.slice(0,6);
  const saved = pair?.savedStatisticIds || [];
  const extra = ids.filter(id => !primary.includes(id) && !saved.includes(id));
  const label = id => {
    const name = season.statistics.find(s => s.id === id)?.label || id;
    // Keep the full original name, calculation and abbreviations in the
    // analysis heading. The picker uses words a student can scan quickly.
    return name.replace(/^.*? · /, "").replace(" / ", " per ").replace(/ %$/, " percentage");
  };
  const options = list => list.map(id => option(id, label(id), view.statisticId)).join("");
  const current = !view.moreStatistics && extra.includes(view.statisticId) ? [view.statisticId] : [];
  return '<div class="season-stat-picker"><label>' + (assignment ? 'Supporting statistic' : 'Performance statistic') +
    '<select id="season-statistic" data-season-field="statisticId" data-focus-key="season-statistic"' +
    (blocked || !pair ? ' disabled' : '') + '><option value="">Choose a statistic</option>' +
    options(primary) + options(current) +
    (view.moreStatistics && extra.length ? '<optgroup label="More statistics">' + options(extra) + '</optgroup>' : '') +
    (saved.length ? '<optgroup label="Previously saved">' + options(saved) + '</optgroup>' : '') +
    '</select></label>' + (extra.length ? '<button type="button" class="text-button" data-more-statistics data-focus-key="season-more" aria-controls="season-statistic" aria-expanded="' +
      !!view.moreStatistics + '"' + (blocked ? ' disabled' : '') + '>' + (view.moreStatistics ? 'Fewer statistics' : 'More statistics (' + extra.length + ')') +
      '</button>' : '') + '</div>';
}

function savedEvidence(league, decision) {
  const { season } = league;
  const snap = decision?.snapshot;
  if (!snap?.statistic || !snap.starter || !snap.reserve) return "";
  const stat = snap.statistic;
  const people = [snap.starter,snap.reserve].map(p => ({
    ...p, analyses:{[stat.id]:p.analysis},
    logs:p.logs.map(log => ({...log,date:season.games.find(g=>g.id===log.gameId)?.date || "Game"}))
  }));
  // This copy is available even when the selector's old identifier has
  // been retired. Read its historical formulas and samples verbatim.
  return '<details class="role-more"><summary>' + (decision.confirmed ? 'Original Week 3 evidence' : 'Saved draft evidence') +
    ' · ' + esc(stat.label) + '</summary>' + (stat.formula ? '<p>' + esc(stat.formula) + '</p>' : '') +
    '<div class="season-comparison-grid">' + people.map(p=>analysisCard(p,stat,league)).join('') + '</div></details>';
}

function analysisCard(player, statistic, league) {
  const analysis = player.analyses?.[statistic.id];
  if (!analysis) return '';
  const keys = { Observations: "observations", Total: "total", Average: "average", Highest: "highest", Lowest: "lowest", Range: "range", "Sample SD": "sampleSD" };
  const count = (label, value) => label === "Observations" ? number(value) : measured(statistic, value, ["Range","Sample SD"].includes(label));
  const sample = analysis.rate?.components ? analysis.rate.components.map(c => number(c.numerator) + " / " + number(c.denominator)).join(" + ") :
    analysis.rate ? number(analysis.rate.numerator) + " / " + number(analysis.rate.denominator) : "";
  const unit = analysis.atBats ? "OBP chances · AB" : analysis.opportunityLabel || statistic.opportunityLabel || "Opportunities";
  const separateUnit = analysis.opportunityKey !== statistic.id &&
    !(statistic.id === "punts" && analysis.opportunityKey === "snaps");
  const opportunityLabel = analysis.atBats ? statTerm("OBP chances", "obp", league.sportKey) + " · " + statTerm("AB", "ab", league.sportKey) :
    (analysis.opportunityKey || statistic.opportunityKey ? statTerm(unit,analysis.opportunityKey || statistic.opportunityKey,league.sportKey,[],true) :
    evidenceTerm(statistic,league.sportKey,league.rates,unit));
  const logRows = player.logs.map((log,i) => {
    const measuredValue = log.participated ? esc(measured(statistic,analysis.values[i])) : '<span class="muted">Did not participate</span>';
    const opportunities = log.participated ? esc(number(analysis.opportunities[i])) +
      (analysis.atBats ? " · " + esc(number(analysis.atBats[i])) : "") : '—';
    return '<tr><th scope="row"><button type="button" class="text-button" data-season-game="' + esc(log.gameId) + '">' + esc(log.date) +
      '</button></th><td>' + measuredValue + '</td>' + (separateUnit ? '<td>' + opportunities + '</td>' : '') + '</tr>';
  });
  return '<article class="season-player-analysis"><p class="round-eyebrow">' + esc(player.position + ' · ' + (player.role || (player.starter ? 'Starter' : 'Reserve'))) + '</p><h3>' + esc(player.name) + '</h3><dl class="analysis-metrics">' + [['Observations', analysis.n], ...(statistic.kind === 'rate' ? [] : [['Total', analysis.total]]), ['Average', analysis.average], ['Highest', analysis.highest], ['Lowest', analysis.lowest], ['Range', analysis.range], ['Sample SD', analysis.sampleSD]].map(([label, value]) => '<div><dt>' + statTerm(label, keys[label]) + '</dt><dd>' + esc(count(label, value)) + '</dd></div>').join('') + '</dl>' + (analysis.rate ? '<p class="season-formula"><strong>Total production: ' + esc(sample) + ' · ' + esc(unit) + '</strong><br>Pooled rate · ' + esc(analysis.rate.formula) + '</p>' : '') + '<div class="table-scroll" tabindex="0" role="region" aria-label="' + esc(player.name + ' individual game performances') + '"><table class="season-table game-log-table"><thead><tr><th scope="col">Game</th><th scope="col">' + evidenceTerm(statistic, league.sportKey, league.rates) + '</th>' +
    (separateUnit ? '<th scope="col">' + opportunityLabel + '</th>' : '') + '</tr></thead><tbody>' + logRows.join('') + '</tbody></table></div></article>';
}

export function renderSeasonAnalysis(league, view, { completedWeeks, review, assignment = false, blocked = false, readOnly = false } = {}) {
  const season = league.season;
  if (!season) return openingCard(league, "season", { review, blocked, readOnly });
  const saved = season.decision;
  const active = season.activeDecision || (saved?.confirmed ? saved : null);
  const original = season.originalDecision;
  const { pairs, pair, statistic, players } = normalizeSeasonView(season, view, assignment, league.sportKey);
  const starters = [...new Set(pairs.map(pair => pair.starterId))].map(id => season.players.find(player => player.id === id));
  const reserves = pairs.filter(pair => pair.starterId === view.starterId).map(pair => season.players.find(player => player.id === pair.reserveId));
  const sample = statistic ? players.map(p => p.analyses[statistic.id].n) : [];
  const sampleNotice = sample.length && Math.min(...sample) < 3 ?
    '<p class="season-small-sample"><strong>Small sample</strong> · ' + players.map((p,i) => esc(p.name) + ' · ' + sample[i] + ' games').join(' &nbsp; / &nbsp; ') +
    '. With only two observations, one game can shift the average and spread substantially.</p>' : '';
  const observed = players.flatMap(player => player.analyses?.[statistic?.id]?.values || []).filter(Number.isFinite);
  if (!Number.isFinite(view.target) && observed.length) view.target = Number(((Math.min(...observed) + Math.max(...observed)) / 2).toFixed(statistic.kind === "rate" ? 3 : 0));
  const target = Number.isFinite(view.target) ? view.target : 0;
  const high = Math.max(1, ...observed, target);
  const low = Math.min(0, ...observed, target);
  const adjustments = { more: 'Give the reserve more ' + (pair?.opportunityLabel?.toLowerCase() || 'playing time'), same: 'Maintain the current distribution', less: 'Give the reserve less ' + (pair?.opportunityLabel?.toLowerCase() || 'playing time') };
  const changed = saved && ["starterId", "reserveId", "statisticId", "adjustment"].some(key => view[key] !== saved[key]);
  const status = assignment ? renderWeekStatus(3, {
    completedWeeks, confirmed: !!active, draft: saved?.confirmed === false,
    detail: readOnly ? "The original decision is on file." :
      changed ? "You have unsaved changes. Confirm them to update the plan for future games." :
      saved?.confirmed === false ? "Draft saved. Your last confirmed plan still applies. Confirm this draft to replace it." :
      "Playing Time stays editable while Week 3 is open. Updates affect only games that haven’t started.",
    nextStep: readOnly ? "The playing-time decision is a draft." :
      (changed ? "You have unsaved changes. " : "Draft saved. ") + "Confirm your playing-time decision to finish Week 3."
  }) : "";
  const instructions = assignment
    ? "Compare a starter and reserve from your opening five games. Set one plan for future games. If the lineup changes their roles, the plan pauses for that game."
    : "Explore production and playing opportunities across the opening five games. Compare players in the same position.";
  const summary = (label, decision) => {
    const playerName = id => season.players.find(p => p.id === id)?.name;
    const starter = playerName(decision?.starterId), reserve = playerName(decision?.reserveId);
    if (!starter || !reserve) return "";
    const distribution = { more: "more", less: "less", same: "the same" }[decision.adjustment];
    const stat = decision.snapshot?.statistic?.label || season.statistics.find(s => s.id === decision.statisticId)?.label;
    return `<p><strong>${label}</strong> · ${esc(starter)} starts. The plan calls for ${distribution} playing time for ${esc(reserve)}.${stat ? " Based on " + esc(stat) + "." : ""}</p>`;
  };
  const plans = assignment && active ? summary("Confirmed plan", active) + (original &&
    ["starterId", "reserveId", "statisticId", "adjustment"].some(k => original[k] !== active[k]) ?
    summary("Original Week 3 decision", original) : "") : "";
  const archive = original || saved;
  const historical = assignment && archive && (archive.statisticId !== view.statisticId || !statistic ||
    archive.starterId !== view.starterId || archive.reserveId !== view.reserveId ||
    archive.snapshot?.statistic?.label !== statistic.label) ? savedEvidence(league,archive) : "";
  const actions = readOnly ? '<p class="muted">Read-only student preview.</p>' :
    '<div class="lineup-actions"><button type="button" class="management-secondary" data-save-playing-time="draft"' +
    (blocked || !pair || !statistic || !view.adjustment ? ' disabled' : '') + '>Save draft</button>' +
    '<button type="button" class="management-primary" data-save-playing-time="confirm"' +
    (blocked || !pair || !statistic || !view.adjustment ? ' disabled' : '') + '>Confirm and save decision →</button></div>';
  return '<main class="management-main season-analysis"><div class="section-heading"><div><p class="round-eyebrow">Week 3 · Boom or Bust?</p><h2>' + (assignment ? 'WHO DESERVES MORE PLAYING TIME?' : 'PLAYER PERFORMANCE') + '</h2></div><button type="button" class="text-button" data-route="home">Team home →</button></div>' +
    status + '<section class="management-panel"><p>' + instructions + '</p>' + plans + historical +
    '<div class="season-comparison-controls"><label>' + (assignment ? 'Opening starter' : 'Player one') + '<select data-season-field="starterId" data-focus-key="season-starter"' + (blocked ? ' disabled' : '') + '><option value="">' + (assignment ? 'Choose a starter' : 'Choose a player') + '</option>' + starters.map(player => option(player.id, player.name + ' · ' + player.position, view.starterId)).join('') + '</select></label><label>' + (assignment ? 'Comparable reserve' : 'Player two') + '<select data-season-field="reserveId" data-focus-key="season-reserve"' + (blocked || !view.starterId ? ' disabled' : '') + '><option value="">' + (assignment ? 'Choose a reserve' : 'Choose a comparable player') + '</option>' + reserves.map(player => option(player.id, player.name + ' · ' + player.position, view.reserveId)).join('') + '</select></label>' +
    performanceSelector(season, pair, view, assignment, blocked) + '</div>' + sampleNotice + (!pairs.length ? '<p class="muted">No comparable pair is available in the saved season. Contact your instructor.</p>' : '') + '</section>' +
    (statistic && players.length === 2 ? '<section class="management-panel season-distribution"><div class="section-heading"><div><h2>' + evidenceTerm(statistic, league.sportKey, league.rates, statistic.label.toUpperCase()) + '</h2><p>' + (statistic.lowerIsBetter ? 'At or below the target' : 'At or above the target') + ' counts as achieving it.</p></div></div>' + (statistic.formula ? '<p class="season-formula">' + esc(statistic.formula) + '</p>' : '') + '<div class="target-controls"><label for="season-target">Performance target <output id="season-target-value">' + esc(threshold(statistic, target)) + '</output></label><div><input id="season-target" type="range" min="' + Math.floor(low * 1.3) + '" max="' + Math.ceil(high * 1.3) + '" step="' + (statistic.kind === 'rate' ? '.001' : '1') + '" value="' + target + '" data-season-target data-focus-key="season-target"><input type="number" step="' + (statistic.kind === 'rate' ? '.001' : '1') + '" value="' + target + '" data-season-target-number data-focus-key="season-target-number" aria-label="Exact performance target"></div></div>' + '<div data-season-plot>' + dotPlot(players, statistic, target) + '</div><div class="target-frequencies" aria-live="polite">' + targetFrequencyCards(players, statistic, target) + '</div><p class="muted season-note">These are historical frequencies from applicable games, not guaranteed future probabilities. A recorded zero counts; a nonappearance or undefined rate does not.</p></section><section class="management-panel"><div class="season-analysis-help"><h2>GAME-BY-GAME COMPARISON</h2>' + (readOnly ? '<details class="season-stat-explanation"><summary>About these statistics</summary><p>Average is the total of applicable game values divided by the number of observations. Range is the highest minus the lowest. Sample standard deviation measures spread around the average using n − 1; fewer than two observations is unavailable.</p></details>' : '<button type="button" class="stat-info" data-stat-info data-stat-help data-stat-name="Average, range and sample standard deviation" data-stat-description="Average is the total of the applicable game values divided by the number of observations. Range is the highest minus the lowest. Sample standard deviation measures spread around the average using n − 1; fewer than two observations is unavailable." aria-describedby="stat-tooltip" aria-label="About Average, range and sample standard deviation">?</button>') + '</div><div class="season-comparison-grid">' + players.map(player => analysisCard(player, statistic, league)).join('') + '</div></section>' : '') +
    (assignment ? '<section class="management-panel season-coaching"><p class="round-eyebrow">Playing Time</p><h2>SET THE DISTRIBUTION</h2>' +
      '<p>Confirm to use this plan in future games. A draft keeps any previous confirmation in effect. Games already underway or completed stay unchanged.</p>' +
      '<fieldset' + (!statistic || readOnly || blocked ? ' disabled' : '') + '><legend>Reserve participation</legend>' +
      Object.entries(adjustments).map(([value, label]) => '<label class="usage-choice"><input type="radio" name="season-adjustment" value="' + value + '" data-season-adjustment' + (view.adjustment === value ? ' checked' : '') + '><span>' + esc(label) + '</span></label>').join('') +
      '</fieldset>' + actions + '<p class="muted">The saved snapshot retains both players, their roles, game histories and statistical comparison.</p></section>' : '<section class="management-panel"><button type="button" class="management-primary" data-route="playing-time">Open your playing-time decision →</button></section>') + '</main>';
}

function renderCompetitionDetails(season, game) {
  const details = game.details || {};
  if (details.sets) return '<section class="management-panel"><h2>SET SCORES</h2><p>' + esc(teamName(season, game.homeId) + ' / ' + teamName(season, game.awayId)) + '</p><p>' + details.sets.map((set, index) => 'Set ' + (index + 1) + ': ' + set.join('–')).join(' · ') + '</p><p class="muted">' + esc(details.format || '') + '</p></section>';
  if (details.lineScore) return '<section class="management-panel"><h2>LINE SCORE</h2><div class="table-scroll" tabindex="0" role="region" aria-label="Runs by inning"><table class="season-table"><thead><tr><th scope="col">Team / Inning</th>' + details.lineScore.away.map((_, index) => '<th scope="col">' + (index + 1) + '</th>').join('') + '<th scope="col">' + statTerm("R","runs",season.sportKey) + '</th></tr></thead><tbody>' + [['away', game.awayId, game.awayScore], ['home', game.homeId, game.homeScore]].map(([side, id, score]) => '<tr><th scope="row">' + esc(teamName(season, id)) + '</th>' + details.lineScore[side].map(runs => '<td>' + (runs === null ? '—' : number(runs)) + '</td>').join('') + '<td>' + score + '</td></tr>').join('') + '</tbody></table></div><p class="muted">A dash marks an inning that was not played.</p></section>';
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
      ${fixtureNotice(season)}
    </section>
    <section class="management-panel"><h2>Previous games</h2>${list(finals.filter(own))}
      <details><summary>Other league results</summary>${list(finals.filter(game => !own(game)))}</details>
    </section></main>`;
}

export function renderSeasonResults(league, gameId, { fromOpening = false } = {}) {
  const season = league.season;
  const game = season?.games.find(game => game.id === gameId) || season?.games.filter(game => [game.homeId, game.awayId].includes('student')).slice(-1)[0];
  if (!game) return '<main class="management-main"><section class="management-panel"><h2>RESULTS</h2><p>No completed game is available.</p></section></main>';
  const family = league.sportKey.replace(/^(mens|womens)-/, '');
  const keys = { basketball: ['minutes', 'points', 'rebounds', 'assists', 'fgm', 'fga', 'steals', 'blocks', 'turnovers'], soccer: ['minutes', 'goals', 'assists', 'shots', 'shotsOnTarget', 'saves', 'goalsAllowed'], volleyball: ['sets', 'kills', 'attacks', 'attackErrors', 'assists', 'aces', 'digs', 'blocks'], football: ['snaps', 'passYards', 'rushYards', 'receivingYards', 'passTd', 'rushTd', 'receivingTd', 'tackles', 'sacks'], baseball: ['ab', 'hits', 'hr', 'rbi', 'walks', 'outs', 'earnedRuns', 'strikeouts'], softball: ['ab', 'hits', 'hr', 'rbi', 'walks', 'outs', 'earnedRuns', 'strikeouts'] }[family] || [];
  for (const box of game.boxScores) {
    for (const key of Object.keys(box.totals)) if (key !== "gp" && !keys.includes(key)) keys.push(key);
  }
  return '<main class="management-main season-box-score"><div class="section-heading"><div><p class="round-eyebrow">' + esc(game.date) + ' · Final</p><h2>GAME RESULT</h2></div>' +
    (fromOpening ? '<button type="button" class="text-button" data-route="opening-five">← Back to Opening Five</button>' :
      '<button type="button" class="text-button" data-route="home">Team home →</button>') + '</div><section class="management-panel final-score"><div><span>' + esc(teamName(season, game.awayId)) + '</span><strong>' + game.awayScore + '</strong></div><span>at</span><div><span>' + esc(teamName(season, game.homeId)) + '</span><strong>' + game.homeScore + '</strong></div></section>' + renderCompetitionDetails(season, game) + game.boxScores.map(box => '<section class="management-panel"><h2>' + esc(teamName(season, box.teamId).toUpperCase()) + '</h2><div class="table-scroll" tabindex="0" role="region" aria-label="' + esc(teamName(season, box.teamId) + ' box score') + '"><table class="season-table"><thead><tr><th scope="col">Player / Role</th>' + keys.map(key => '<th scope="col" class="stat-heading">' + seasonStatHeading(key, league.sportKey) + '</th>').join('') + '</tr></thead><tbody>' + box.players.map(player => '<tr><th scope="row">' + esc(player.name) + '<small>' + esc(player.position + ' · ' + (player.starter ? 'Starter' : 'Reserve')) + '</small></th>' + keys.map(key => '<td>' + (!player.participated ? 'DNP' : !applicable(league, player.position, key) || player.stats[key] == null ? '—' : esc(number(player.stats[key]))) + '</td>').join('') + '</tr>').join('') + '<tr class="box-totals"><th scope="row">Team total</th>' + keys.map(key => '<td>' + (box.totals[key] == null ? '—' : esc(number(box.totals[key]))) + '</td>').join('') + '</tr></tbody></table></div><p class="muted">DNP = did not participate. A dash marks a statistic that does not apply to that role.</p></section>').join('') + '<section class="management-panel"><h2>LEAGUE RESULTS</h2><div class="season-result-list">' + season.games.filter(other => other.round === game.round).map(other => '<button type="button" data-season-game="' + esc(other.id) + '"><span>' + esc(other.date) + '</span><strong>' + esc(resultLabel(season, other)) + '</strong><small>View box score →</small></button>').join('') + '</div></section></main>';
}

export function renderPlayerSeason(league, playerId) {
  const season = league.season, player = season?.players.find(player => player.id === playerId);
  if (!player) return '<section class="management-panel"><h2>CURRENT-SEASON GAME LOG</h2><p>No saved performances are available.</p></section>';
  const relevant = season.statistics.filter(statistic => statistic.positions.includes(player.position) && player.analyses[statistic.id]?.n > 0);
  const initial = globalThis.PerformanceOptions.select(league.sportKey,[player],relevant,2).primaryStatisticIds;
  const detail = items => items.map(statistic => '<details><summary>' +
    esc(statistic.label) + '</summary>' +
    (statistic.formula ? '<p>' + esc(statistic.formula) + '</p>' : '') + analysisCard(player, statistic, league) + '</details>').join('');
  const extra = relevant.filter(s => !initial.includes(s.id));
  const subsequent = (league.poll?.games || []).filter(g => [g.homeId, g.awayId].includes("student"));
  const followUp = league.season?.games?.length ? currentPlayerLog(league, player) : subsequent.length ? '<div class="season-result-list"><h3>After the opening five</h3>' + subsequent.map(g => {
    const row = g.boxScores.find(b => b.teamId === "student").players.find(r => r.playerId === playerId);
    return '<button type="button" data-season-game="' + esc(g.id) + '"><strong>' + esc(g.date + " · " + resultLabel(season, g)) + '</strong><small>' +
      (row?.participated ? "Played" : "Did not play") + ' · View box score →</small></button>';
  }).join("") + '</div><h3>Opening five</h3>' : "";
  return '<section class="management-panel"><p class="round-eyebrow">' + esc(season.seasonLabel) + '</p><h2>CURRENT-SEASON PERFORMANCES</h2><p class="muted">Original recruiting statistics remain in the Statistics tab.</p>' + followUp + '<div class="season-single-analyses">' +
    detail(initial.map(id => relevant.find(s => s.id === id))) +
    (extra.length ? '<details class="role-more"><summary>More statistics (' + extra.length + ')</summary><div class="season-single-analyses">' +
      detail(extra) + '</div></details>' : '') + '</div><button type="button" class="management-secondary" data-route="season-analysis">Compare opening five performances →</button></section>';
}

export function bindSeasonEvents(root, view, onchange, onsave, season = null, assignment = false, sport = season?.sportKey) {
  root.querySelector?.("[data-opening-position]")?.addEventListener("change", event => {
    view.position = event.target.value;
    view.sortKey = null;
    onchange();
  });
  root.querySelectorAll("[data-opening-sort]").forEach(button => button.addEventListener("click", () => {
    const key = button.dataset.openingSort;
    view.descending = key === view.sortKey ? !view.descending : key !== "name";
    view.sortKey = key;
    const scroll = button.closest(".table-scroll")?.scrollLeft;
    onchange();
    const table = root.querySelector(".opening-performances")?.querySelector(".table-scroll");
    if (table && scroll != null) table.scrollLeft = scroll;
  }));
  root.querySelector?.('[data-more-statistics]')?.addEventListener('click', () => {
    view.moreStatistics = !view.moreStatistics;
    onchange();
    root.querySelector?.('[data-season-field="statisticId"]')?.focus?.({preventScroll:true});
  });
  root.querySelectorAll('[data-season-field]').forEach(select => select.addEventListener('change', () => {
    const field = select.dataset.seasonField; view[field] = select.value;
    if (field === 'starterId') { view.reserveId = ''; view.statisticId = ''; }
    if (field === 'reserveId') view.statisticId = '';
    if (field === 'starterId' || field === 'reserveId') view.moreStatistics = false;
    view.target = null;
    onchange();
  }));
  root.querySelectorAll('[data-season-adjustment]').forEach(input => input.addEventListener('change', () => { view.adjustment = input.value; onchange(); }));
  root.querySelectorAll('[data-season-target], [data-season-target-number]').forEach(input => input.addEventListener('input', () => {
    if (input.value === '') return;
    const target = Number(input.value); if (!Number.isFinite(target) || Math.abs(target)>Number.MAX_SAFE_INTEGER) return;
    view.target = target;
    const active = season && normalizeSeasonView(season, view, assignment, sport);
    if (!active?.statistic) { onchange(); return; }
    const plot = root.querySelector('[data-season-plot]'), frequencies = root.querySelector('.target-frequencies'), output = root.querySelector('#season-target-value');
    if (plot) plot.innerHTML = dotPlot(active.players, active.statistic, target);
    if (frequencies) frequencies.innerHTML = targetFrequencyCards(active.players, active.statistic, target);
    if (output) output.textContent = threshold(active.statistic, target);
    const slider = root.querySelector('[data-season-target]'), exact = root.querySelector('[data-season-target-number]');
    if (slider) { slider.min = String(Math.min(Number(slider.min), target)); slider.max = String(Math.max(Number(slider.max), target)); slider.value = target; }
    if (exact && exact !== input) exact.value = target;
  }));
  root.querySelectorAll('[data-save-playing-time]').forEach(button => button.addEventListener('click', () => onsave?.({ starterId: view.starterId, reserveId: view.reserveId, statisticId: view.statisticId, adjustment: view.adjustment }, button.dataset.savePlayingTime === 'confirm')));
}
