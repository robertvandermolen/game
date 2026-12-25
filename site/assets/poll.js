import { openingCard, byeCard } from "./simulation.js?v=20261225-depth";
import { evidenceTerm, metricNumber, statTerm } from "./stat-help.js?v=20261225-analytics";
import { renderWeekStatus } from "./week-status.js?v=20261224-completion";
import { escapeText as esc } from "./athletic-type.js?v=20261221-week2";
import { aspnMark } from "./broadcast.js?v=20261225-depth";

// Archive, evidence and statistics are all server-derived. Only navigation
// and edits to an unpublished ballot live in this view.
const tabs = { standings: "League standings", compare: "Compare teams", ballot: "My ballot", official: "Coaches Poll" };
const labels = { winPct: "Winning percentage", sos: "Strength of schedule", qow: "Quality of wins" };
const term = (p, text, key) => statTerm(text, key, p.sportKey);
const team = (p, id) => p.teams.find(t => t.id === id);
const standing = (p, id) => p.standings.find(s => s.teamId === id);
const name = (p, id) => esc(team(p, id).name);
const soccer = p => p.sportKey.endsWith("soccer");
const volleyball = p => p.sportKey.endsWith("volleyball");
const contests = p => soccer(p) || volleyball(p) ? "matches" : "games";
const scoreUnit = p => soccer(p) ? "goals" : volleyball(p) ? "sets" :
  ["baseball", "softball"].includes(p.sportKey) ? "runs" : "points";
const record = (p, s) => `${s.wins}–${s.losses}${soccer(p) ? "–" + s.draws : ""}`;
const percent = n => Number.isFinite(n) ? (100 * n).toFixed(1) + "%" : "—";
const num = n => Number.isFinite(n) ? new Intl.NumberFormat("en-US", { maximumFractionDigits: 3 }).format(n) : "—";
const opponent = (g, id) => g.homeId === id ? g.awayId : g.homeId;
const schedule = (p, id) => p.schedule.filter(g => g.homeId === id || g.awayId === id);
const finals = (p, id) => schedule(p, id).filter(g => g.status === "final");
const result = (g, id) => g.homeScore === g.awayScore ? "D" : (g.homeScore > g.awayScore) === (g.homeId === id) ? "W" : "L";
const score = (g, id) => result(g, id) + " " + (g.homeId === id ? `${g.homeScore}–${g.awayScore}` : `${g.awayScore}–${g.homeScore}`);
const disabled = condition => condition ? " disabled" : "";
const alphabetical = p => [...p.teams].sort((a, b) => a.name.localeCompare(b.name));
const label = (p, id) => name(p, id) + (id === "student" ? ' <small class="cp-own">You</small>' : "");
const change = n => n == null ? "—" : n === 0 ? "Even" :
  `<span class="cp-${n > 0 ? "up" : "down"}"><span aria-hidden="true">${n > 0 ? "▲" : "▼"}</span><span class="sr-only">${n > 0 ? "Up" : "Down"} </span>${Math.abs(n)}</span>`;

function logo(p, id) {
  const t = team(p, id);
  return `<span class="cp-logo" aria-hidden="true" data-logo-id="${esc(t.logoId)}" data-logo-primary="${esc(t.primaryColor)}" data-logo-secondary="${esc(t.secondaryColor || "#FFFFFF")}"></span>`;
}
function tabButton(key, text, primary = false) {
  return `<button type="button" data-poll-tab="${key}"${primary ? ' class="cp-primary"' : ""}>${text}</button>`;
}
function teamButton(p, id, compareWith = "") {
  return `<button type="button" class="cp-team" data-poll-team="${esc(id)}" data-versus="${esc(compareWith)}" aria-label="Compare ${name(p, id)}">${logo(p, id)}<span>${label(p, id)}</span></button>`;
}
function gameLink(p, g, text) {
  return p.games && g.status === "final" ? `<button type="button" class="cp-link" data-season-game="${esc(g.id)}" aria-label="${text} · View box score for ${esc(g.date)} · ${name(p, g.awayId)} at ${name(p, g.homeId)}">${text} ↗</button>` : text;
}
function count(n, plural) {
  return `${n} ${n !== 1 ? plural : plural === "matches" ? "match" : plural.slice(0, -1)}`;
}
function winTerms(row) {
  const wins = count(row.wins, "wins");
  return row.draws ? `(${wins} + ½ × ${count(row.draws, "draws")})` : wins;
}
// Share the definitions without recalculating saved evidence from today's standings.
function formula(p, key, id) {
  const pooled = key === "sos" || key === "qow";
  const metric = pooled ? key.toUpperCase() : "Win %";
  const prefix = pooled ? "pooled " : "";
  const wins = soccer(p) ? `(${prefix}wins + ½ × ${prefix}draws)` : prefix + (volleyball(p) ? "match wins" : "wins");
  const played = pooled ? "pooled " + contests(p) : contests(p) + " played";
  let rule = "";
  if (pooled) {
    const weight = key === "sos" ? "meeting" : "win over that opponent";
    rule = `Exclude all ${contests(p)} against ${name(p, id)} from each opponent’s record. Add the remaining totals once per ${weight}, then divide.`;
  } else if (soccer(p)) {
    rule = "A draw counts as half a win here. Standings points = 3 × wins + draws.";
  } else if (volleyball(p)) {
    rule = "Each match counts once, whether it ends in three, four or five sets.";
  }
  return `<p class="cp-equation">${metric} = ${wins} ÷ ${played}</p>${rule ? `<p>${rule}</p>` : ""}`;
}
function metric(p, view, id, key) {
  const s = standing(p, id), value = percent(key === "winPct" ? s.winPct : s[key].value);
  return `<button type="button" class="cp-metric" data-poll-stat="${key}" data-id="${esc(id)}" data-focus-key="metric-${key}-${esc(id)}" aria-expanded="${view.stat === key && view.focusId === id}" aria-label="Show ${labels[key]} for ${name(p, id)}, ${value === "—" ? "unavailable" : value}">${value}</button>`;
}
function opponentRows(p, key, stat) {
  return stat.opponents.map(o => {
    const excluded = o.excluded.map(gameId => p.schedule.find(g => g.id === gameId)).map(g => `${esc(g.date)} · ${score(g, o.teamId)}`).join(" / ");
    const adjusted = record(p, { ...o, losses: o.played - o.wins - o.draws });
    return `<li><div><b>${name(p, o.teamId)} · ${record(p, standing(p, o.teamId))}</b><small>Excluded from their record — ${excluded}</small></div>
      <div>${adjusted} after exclusions · ${key === "sos" ? count(o.count, "meetings") : count(o.count, "wins") + " over this team"}
        <small>${o.count} × ${winTerms(o)} = ${o.count * (o.wins + o.draws / 2)}</small>
        <small>${o.count} × ${count(o.played, contests(p))} = ${o.count * o.played}</small></div></li>`;
  }).join("");
}
function calculation(p, view) {
  const id = view.focusId, key = view.stat;
  if (!id || !key) return "";
  const row = standing(p, id), pooled = key !== "winPct", stat = pooled ? row[key] : row;
  const table = pooled ? opponentRows(p, key, stat) : finals(p, id).map(g =>
    `<li>${esc(g.date)} · ${name(p, opponent(g, id))}<b>${gameLink(p, g, score(g, id))}</b></li>`).join("");
  return `<section class="cp-formula" tabindex="-1" aria-label="${labels[key]} calculation">
    <div class="cp-line"><div><p class="cp-tag">${name(p, id)}</p><h4>${term(p, labels[key], key)}</h4></div><button type="button" data-poll-close>Close</button></div>
    ${formula(p, key, id)}${table ? `<ul>${table}</ul>` : ""}
    <strong>${stat.played ? `${winTerms(stat)} ÷ ${count(stat.played, contests(p))} = ${percent(pooled ? stat.value : stat.winPct)}` : `No qualifying ${contests(p)}. This percentage is unavailable.`}</strong>
  </section>`;
}
function form(p, id) {
  const games = finals(p, id).slice(-3);
  return `<span class="cp-form" aria-label="Last ${games.length} results, oldest first">${games.map(g => `<span data-result="${result(g, id)}" title="${esc(g.date)} · ${name(p, opponent(g, id))} · ${score(g, id)}">${result(g, id)}</span>`).join("")}</span>`;
}
// Games 6 and 7 belong to the first ballot. The impact rows already
// contain the observed statistic and participation for each of these games.
function openingResults(p) {
  const own = standing(p, "student"), info = p.impact;
  const recent = finals(p, "student").slice(5, 7);
  if (recent.length !== 2) return "";
  const stat = info && { id: info.statisticId, format: info.statisticFormat };
  return `<section class="cp-panel cp-new-results" tabindex="-1">
    <div class="cp-line"><div><p class="cp-tag">Games 6 &amp; 7 · Final · ${scoreUnit(p)}</p>
      <h3>${name(p, "student")} · ${record(p, own)}</h3>
      <p>${term(p, "League position", "standingRank")} #${own.rank} of ${p.teams.length} · ${term(p, "Strength of schedule", "sos")} ${percent(own.sos.value)}</p>
    </div></div>
    <div class="cp-pair">${recent.map((g, i) => {
      const other = opponent(g, "student");
      return `<article><div class="cp-line"><div class="cp-club">${logo(p, other)}
        <span>Game ${6+i} · ${g.homeId === "student" ? "vs." : "at"} ${name(p, other)}</span></div>
        <strong>${score(g, "student")}</strong></div>
        ${info ? `<p>${evidenceTerm(info, p.sportKey, [], info.statisticLabel)}</p>${info.players.map(player => {
          const log = player.logs.find(item => item.gameId === g.id);
          return `<div class="cp-line"><span>${esc(player.name)}</span><b>${!log ? "Unavailable" : log.participated ? metricNumber(stat, log.value) : "Did not play"}</b></div>`;
        }).join("")}` : ""}
        ${p.games ? gameLink(p,g,"Box score") : ""}</article>`;
    }).join("")}</div>
    ${info?.applies === false ? "<p>A lineup change paused your playing-time plan for these games.</p>" : ""}
  </section>`;
}
function standings(p, view) {
  const showPoints = soccer(p);
  const recordLabel = term(p, showPoints ? "W–L–D" : "W–L", "record");
  const points = term(p, "Pts", "standingPoints"), recent = term(p, "Last 3", "recent");
  const stats = Object.keys(labels).map(key => [key, term(p, key === "winPct" ? "Win %" : key.toUpperCase(), key)]);
  return `<section class="cp-panel">
    <div class="cp-line"><div><p class="cp-tag">Actual results · Round ${p.throughRound}</p><h3>League standings</h3></div>
    <div class="cp-actions">${p.impact ? '<button type="button" data-poll-impact>My playing-time decision ↓</button>' : ""}
      ${tabButton("compare", "Compare teams →")}</div></div>
    <p>${esc(p.standingsRule)} Select a team to see its schedule or a percentage to check the math.</p>
    <div class="cp-grid cp-standings${showPoints ? " cp-soccer" : ""}">
      <div class="cp-row cp-hd"><span>${term(p, "Rank / Team", "standingRank")}</span><span>${recordLabel}</span>${showPoints ? `<span>${points}</span>` : ""}${stats.map(([, label]) => `<span>${label}</span>`).join("")}<span>${recent}</span></div>
      ${p.standings.map(s => `<div class="cp-row">
        <div class="cp-club"><b>${s.rank}</b>${teamButton(p, s.teamId)}</div>
        <span><small>${recordLabel}</small>${record(p, s)}</span>${showPoints ? `<span><small>${points}</small>${s.points}</span>` : ""}
        ${stats.map(([key, label]) => `<span><small>${label}</small>${metric(p, view, s.teamId, key)}</span>`).join("")}
        <span class="cp-streak"><small>${recent}</small>${form(p, s.teamId)}</span>
      </div>`).join("")}
    </div>
    <p class="cp-hint">SOS = strength of schedule · QOW = quality of wins · Last 3 shows the newest result on the right. A dash means there are no qualifying ${contests(p)}.</p>
    ${calculation(p, view)}
  </section>${impact(p)}`;
}

function impact(p) {
  const info = p.impact;
  if (!info) return "";
  const usageKey = { Minutes: "minutes", "Sets played": "sets", Snaps: "snaps", "Pitching outs": "outs", "Plate appearances": "plateAppearances" }[info.unitLabel];
  const statistic = { id: info.statisticId, format: info.statisticFormat };
  const adjustment = { more: "more playing time for the reserve", less: "less playing time for the reserve", same: "the same distribution" }[info.adjustment];
  const rows = info.players.map(player => `<section><h4>${esc(player.name)}</h4>
    <p>${esc(player.position)} · ${esc(player.role)}</p>
    <table><thead><tr><th scope="col">Game</th><th scope="col">${statTerm(info.unitLabel, usageKey, p.sportKey, [], true)}</th><th scope="col">${evidenceTerm(info, p.sportKey, [], info.statisticLabel)}</th></tr></thead>
    <tbody>${player.logs.map((log, i) => {
      const g = p.schedule.find(g => g.id === log.gameId);
      return `<tr${i >= 5 && i < 7 ? ' class="cp-new"' : ""}><th scope="row">${gameLink(p, g, String(i + 1))}</th>${log.participated ? `<td>${num(log.usage)}</td><td>${metricNumber(statistic, log.value)}</td>` : '<td colspan="2">Did not play</td>'}</tr>`;
    }).join("")}</tbody></table></section>`).join("");
  return `<details class="cp-panel cp-impact"><summary>Your playing-time decision · Games 6 &amp; 7</summary>
    <p>Your confirmed plan for games 6 and 7 called for ${adjustment}.${info.applies === false ? " A lineup change paused that plan for both games." : ""} Roles refer to your opening lineup. Compare the first five games with the two in blue. A dash marks an unavailable statistic.</p>
    <div class="cp-pair">${rows}</div></details>`;
}
function scheduleRow(p, id, g) {
  const other = opponent(g, id);
  return `<li><span>${esc(g.date)}<b>${g.homeId === id ? "vs." : "at"} ${name(p, other)} (${record(p, standing(p, other))})</b></span>
    <strong>${g.status === "final" ? gameLink(p, g, score(g, id)) : "Scheduled"}</strong></li>`;
}
function scheduleCard(p, id) {
  const games = finals(p, id);
  return `<section><h4>${name(p, id)}</h4><p>${term(p, "Recent results", "recent")}</p>
    <ul>${games.slice(-3).reverse().map(g => scheduleRow(p, id, g)).join("")}</ul>
    <details><summary>Full schedule · ${schedule(p, id).length} ${contests(p)}</summary>
    <p>Opponent records are current through round ${p.throughRound}.</p>
    <ul>${schedule(p, id).map(g => scheduleRow(p, id, g)).join("")}</ul></details>
  </section>`;
}
function compare(p, view) {
  const ids = view.pair;
  const row = (title, render) => `<div><span>${render(ids[0])}</span><b>${title}</b><span>${render(ids[1])}</span></div>`;
  const h2h = finals(p, ids[0]).filter(g => opponent(g, ids[0]) === ids[1]);
  return `<section class="cp-panel">
    <div class="cp-line"><div><p class="cp-tag">Through round ${p.throughRound}</p><h3>Compare teams</h3></div>
      ${tabButton("ballot", "My ballot →")}</div>
    <div class="cp-pair cp-pickers">${ids.map((id, i) => `<label>${logo(p, id)}<span class="sr-only">Team ${i + 1}</span><span class="cp-mobile-name" aria-hidden="true">${name(p,id)} ▾</span>
      <select data-poll-pick="${i}" data-focus-key="pick-${i}">${alphabetical(p).map(t => `<option value="${esc(t.id)}"${t.id === id ? " selected" : ""}>${labelForOption(t)}</option>`).join("")}</select></label>`).join("")}</div>
    <div class="cp-match">
      ${row(term(p, "League standing", "standingRank"), id => "#" + standing(p, id).rank)}
      ${row(term(p, soccer(p) ? "Record (W–L–D)" : "Record (W–L)", "record"), id => record(p, standing(p, id)))}
      ${soccer(p) ? row(term(p, "Standings points", "standingPoints"), id => standing(p, id).points) : ""}
      ${Object.entries(labels).map(([key, text]) => row(term(p, text, key), id => metric(p, view, id, key))).join("")}
      ${row(term(p, "Last 3", "recent"), id => form(p, id))}
    </div>
    <p class="cp-hint">Choose a percentage to see the calculation and exclusions. The newest result is on the right.</p>
    ${calculation(p, view)}
    <h4>${term(p, "Head-to-head results", "headToHead")} · ${scoreUnit(p)}</h4><div class="cp-match">${h2h.map(g => row(esc(g.date), id => gameLink(p, g, score(g, id)))).join("") || "<p>These teams haven’t played yet.</p>"}</div>
    <div class="cp-pair cp-schedules">${ids.map(id => scheduleCard(p, id)).join("")}</div>
  </section>`;
}
function labelForOption(t) { return esc(t.name) + (t.id === "student" ? " (You)" : ""); }

// Insertion is shared by keyboard, touch controls and drag/drop. Dropping
// onto a later empty slot always adds the next team, without leaving holes.
export function moveTeam(view, id, index) {
  if (!view.canEdit || !view.ids.includes(id) || !Number.isInteger(index) || index < -1 || index >= view.ids.length) return;
  const order = view.order.filter(value => value !== id);
  if (index >= 0) order.splice(index, 0, id);
  if (order[0] !== view.order[0]) view.evidenceId = null;
  view.order = order;
  view.dirty = true;
  view.review = false;
}

function rankingList(p, order, editing, blocked = false) {
  return `<ol class="cp-order">${p.teams.map((_, index) => {
    const id = order[index], place = index + 1;
    const rank = `<span class="cp-rank">${place}</span>`;
    if (!id) return `<li class="cp-empty" data-drop="${index}">${rank}${editing ? `Add your No. ${place}` : "Unranked"}</li>`;
    const content = `${rank}${logo(p, id)}<div class="cp-picked"><strong>${label(p, id)}</strong>${editing ? `<small>${record(p, standing(p, id))}</small>` : ""}</div>`;
    if (!editing) return `<li>${content}</li>`;
    const control = (move, title, icon, inactive) =>
      `<button type="button" data-poll-move="${move}" data-id="${esc(id)}" data-focus-key="${move}-${esc(id)}" aria-label="${title} ${name(p, id)}, currently No. ${place}"${disabled(blocked || inactive)}>${icon}</button>`;
    return `<li data-drag="${esc(id)}" draggable="${!blocked}" data-drop="${index}">
      <span aria-hidden="true" class="cp-grip">⠿</span>${content}
      <div class="cp-controls">${control("up", "Move up", "↑", index === 0)}${control("down", "Move down", "↓", index === order.length - 1)}${control("remove", "Remove", "×", false)}</div>
    </li>`;
  }).join("")}</ol>`;
}
function evidenceKey(e) {
  return e.id.slice(e.teamId.length + 1);
}
function evidenceLabel(p, e) {
  const key = evidenceKey(e);
  return e.label + (key === "recent" ? " " + contests(p) : "");
}
function evidenceOption(p, e) {
  // Keep the select short. The full recorded calculation wraps below it.
  const summary = e.detail.replace(/^(.*? · )?[^·]+ = (\d+\.\d+%)$/, "$1$2");
  return `${esc(evidenceLabel(p, e))} · ${esc(summary)}`;
}
export function renderPollEvidence(p, choice, edition) {
  const e = choice?.evidence;
  if (!e) return "";
  const key = evidenceKey(e);
  const isRecord = key === "record" || key === "recent";
  const pooled = key === "sos" || key === "qow";
  // A carried ballot retains the original server snapshot, even if an
  // opponent's record changed on the night off or in a later round.
  const vote = choice.confirmed && p.editions.findLast(item => item.round <= (edition?.round ?? p.throughRound) &&
    ["opening", "forecast"].includes(item.checkpoint));
  const asOf = vote && vote.round < p.throughRound ? ` · Through round ${esc(vote.round)}` : "";
  const order = !soccer(p) ? "W–L" : /^\d+–\d+ · /.test(e.detail) ? "W–L (0 draws)" : "W–L–D";
  const context = isRecord ? " · " + term(p, order, "record") : pooled ? "" : " · " + term(p, "Final score in " + scoreUnit(p), "headToHead");
  const math = isRecord || pooled ? formula(p, key, e.teamId) : `<p>The first score belongs to ${name(p, e.teamId)}.</p>`;
  // The projection contains opponent rows only for the current round.
  const breakdown = pooled && (!choice.confirmed || vote?.round === p.throughRound) ?
    `<details class="cp-breakdown"><summary>See how each opponent counts</summary>
      <ul>${opponentRows(p, key, standing(p, e.teamId)[key])}</ul></details>` : "";
  const title = isRecord || pooled ? term(p, evidenceLabel(p, e), key) : esc(evidenceLabel(p, e));
  return `<section class="cp-evidence"><b>${title}${context}${asOf}</b>
    <p><strong>${esc(e.detail)}</strong></p>${math}${breakdown}</section>`;
}
function firstPick(p, id) {
  const s = standing(p, id);
  return `<div class="cp-first"><div>${logo(p, id)}<b>${name(p, id)}</b></div>
    <dl>${[["record", soccer(p) ? "W–L–D" : "W–L", record(p, s)], ["winPct", "Win %", percent(s.winPct)], ["sos", "SOS", percent(s.sos.value)], ["qow", "QOW", percent(s.qow.value)]].map(([key, text, value]) =>
      `<div><dt>${term(p, text, key)}</dt><dd>${value}</dd></div>`).join("")}</dl></div>`;
}
function ballotCard(p, choice, edition) {
  return `<div class="cp-ballot-card">${rankingList(p, choice.order, false)}
    <h4>Evidence for No. 1</h4>${renderPollEvidence(p, choice, edition) || "<p>No evidence selected.</p>"}</div>`;
}
function ballot(p, view) {
  const { order, review, readOnly, blocked } = view;
  if (view.waitForReview) return `<section class="cp-panel"><h3>Review the forecasts first</h3>
    <p>Your next ballot opens after the Game Day results review.</p>
    <button type="button" class="cp-primary" data-route="game-day">Review results →</button></section>`;
  const leader = order[0];
  const options = p.evidence.filter(item => item.teamId === leader);
  const evidence = options.find(item => item.id === view.evidenceId);
  const all = order.length === p.teams.length;
  const valid = all && evidence;
  if (p.ballot?.confirmed || readOnly) {
    return `<section class="cp-panel"><p class="cp-tag">${p.ballot?.confirmed ? "Submitted" : "Draft"}</p><h3>My ballot</h3>
      ${p.ballot ? ballotCard(p, p.ballot) : "<p>No ballot saved yet.</p>"}
      ${p.editions.length ? tabButton("official", "See Coaches Poll →", true) : ""}</section>`;
  }
  if (review && valid) return `<section class="cp-panel" tabindex="-1" data-ballot-review>
    <p class="cp-tag">Final check</p><h3>Review my ballot</h3>
    <p>Submitting locks this ballot, finishes Week ${view.week} and reveals the ASPN Coaches Poll.</p>
    ${ballotCard(p, { order, evidence })}
    <div class="cp-actions"><button type="button" data-poll-edit${disabled(blocked)}>Edit ballot</button>
      <button type="button" class="cp-primary" data-save-ballot="confirm"${disabled(blocked)}>Confirm and submit ballot →</button></div>
  </section>`;
  const available = alphabetical(p).filter(t => !order.includes(t.id));
  return `<section class="cp-panel">
    <div class="cp-line"><div><p class="cp-tag">Step 1 of 3</p><h3>Rank all ${p.teams.length} teams</h3></div>
      <span class="cp-progress" role="status">${order.length} of ${p.teams.length} ranked · ${view.dirty ? "Unsaved" : p.ballot ? "Draft saved" : "New ballot"}</span></div>
    <p>Choose teams in order, starting with No. 1. Drag a team into position or use the arrows. Changing No. 1 clears your evidence. ${term(p, "Records", "record")} show ${soccer(p) ? "W–L–D" : "W–L"}.</p>
    <div class="cp-pair cp-workspace">
      <section><h4>${all ? "Your No. 1" : "Available teams"}</h4>
        <div class="cp-pool">${available.map(t => `<button type="button" draggable="${!blocked}" data-drag="${esc(t.id)}" data-poll-add="${esc(t.id)}" data-focus-key="add-${esc(t.id)}" aria-label="Add ${name(p, t.id)} at No. ${order.length + 1}"${disabled(blocked)}>
          ${logo(p, t.id)}<span>${label(p, t.id)}</span><small>${record(p, standing(p, t.id))}</small><b>+</b>
        </button>`).join("") || firstPick(p, leader) + `<p>All teams ranked. ${evidence ? "Check your order and evidence before submitting." : "Choose one piece of evidence below."}</p>`}</div>
        ${tabButton("compare", "Compare teams ↗")}</section>
      <section><h4>My ballot</h4>${rankingList(p, order, true, blocked)}</section>
    </div>
    <div class="cp-select-proof"><p class="cp-tag">Step 2 of 3</p><h3>Evidence for ${leader ? name(p, leader) : "No. 1"}</h3>
    ${leader ? `<label>Choose one statistic or result
      <select data-poll-proof data-focus-key="proof"${disabled(blocked)}><option value="">Select evidence…</option>
        ${options.map(e => `<option value="${esc(e.id)}"${e === evidence ? " selected" : ""}>${evidenceOption(p, e)}</option>`).join("")}
      </select></label>${renderPollEvidence(p, { evidence })}` : "<p>Rank one team first to see its evidence.</p>"}</div>
    <div class="cp-actions">
      <button type="button" data-save-ballot="draft" data-focus-key="save-ballot"${disabled(blocked || !order.length && !p.ballot)}>Save draft</button>
      <button type="button" class="cp-primary" data-poll-review${disabled(blocked || !valid)}>Step 3 · Review ballot →</button>
    </div>
  </section>`;
}

const editionTitle = e => `Poll ${e.number} · Round ${e.round}${e.checkpoint === "nightOff" ? " · Night off" : ""}`;
function official(p, view) {
  const edition = p.editions.find(e => e.number === view.edition) || p.editions.at(-1);
  if (!edition) return `<section class="cp-panel"><p class="cp-tag">Awaiting ballots</p><h3>ASPN Coaches Poll</h3>
    <p>Every team has one vote. After you submit your ballot, see how your ranking compares with the other coaches’ votes.</p>
    ${tabButton("ballot", "My ballot →", true)}</section>`;
  const { ballot: choice, rankings } = edition;
  const total = p.teams.length;
  const columns = [["record", "Record"], ["pollPoints", "Points"], ["firstPlaceVotes", "1st place votes"], ["rankChange", "Change"], ["ballotRank", "My ballot"]];
  const field = (i, value, different = false) => `<span${different ? ' class="cp-diff"' : ""}><small>${term(p, i === 2 ? "1st votes" : columns[i][1], columns[i][0])}</small>${value}</span>`;
  const points = Array.from({length: total}, (_, i) => total - i).join(", ");
  return `<section class="cp-panel cp-official" tabindex="-1">
    <div class="cp-line">
      <div><p class="cp-tag">Official rankings · ${total} ballots</p><h3>ASPN Coaches Poll</h3></div>
      <label>Poll history
        <select data-poll-edition data-focus-key="poll-edition">${[...p.editions].reverse().map(e => `<option value="${e.number}"${e === edition ? " selected" : ""}>${editionTitle(e)}</option>`).join("")}</select>
      </label>
    </div>
    <p>Every coach awards ${points} points from first to last. Each ballot counts equally.</p>
    <div class="cp-grid cp-rankings">
      <div class="cp-row cp-hd"><span>${term(p, "Poll / Team", "poll")}</span>${columns.map(([key, text]) => `<span>${term(p, text, key)}</span>`).join("")}</div>
      ${rankings.map(r => {
        const myRank = choice.order.indexOf(r.teamId) + 1;
        const other = myRank !== r.rank ? choice.order[r.rank - 1] : "";
        return `<div class="cp-row">
          <div class="cp-club"><b>${r.rank}</b>${teamButton(p, r.teamId, other)}</div>
          ${field(0, record(p, r))}${field(1, `<b>${r.points}</b>`)}${field(2, r.firstPlaceVotes)}
          ${field(3, change(r.movement))}${field(4, "#" + myRank, !!other)}
        </div>`;
      }).join("")}
    </div>
    <p class="cp-hint">Gold marks a difference from your ballot. Select a team to compare it with your pick at that rank using current results. Change shows movement since the previous poll.</p>
    <details><summary>How ties work</summary><p>Tied points go to the team with more first-place votes, then more second-place votes, and so on. A fixed team ID breaks an exact tie.</p></details>
    <details><summary>My ballot and evidence for Poll ${edition.number}</summary>${ballotCard(p, choice, edition)}</details>
  </section>${nightOff(p, view, edition)}`;
}
function nightOff(p, view, edition) {
  if (p.checkpoint === "opening") {
    return byeCard(p, view, `<button type="button" class="cp-primary" data-poll-night${disabled(view.blocked)}>Simulate league games →</button>`, true);
  }
  if (edition.checkpoint !== "nightOff" || p.throughRound > 10) return "";
  const previous = p.editions.find(e => e.number === edition.number - 1);
  const rows = [previous, edition].map(e => e.rankings.find(s => s.teamId === "student"));
  const games = p.schedule.filter(g => g.round > previous.round && g.round <= edition.round && g.status === "final");
  const self = standing(p, "student");
  const weight = (key, id) => self[key].opponents.find(o => o.teamId === id)?.count ?? 0;
  const describe = id => `<div>${name(p, id)}<small>SOS × ${weight("sos", id)} · QOW × ${weight("qow", id)}</small></div>`;
  return `<section class="cp-panel cp-night" tabindex="-1">
    <p class="cp-tag">Day 2 · Final</p><h3>What changed on your night off?</h3>
    <p>${name(p, "student")} sat out. Your ballot stayed the same. Compare the two polls, then follow the results below.</p>
    <table>
      <thead><tr><th>My team</th><th>Before · Poll ${previous.number}</th><th>After · Poll ${edition.number}</th></tr></thead>
      <tbody>${[["record", "Record", r => record(p, r)], ["sos", "Strength of schedule", r => percent(r.sos)], ["qow", "Quality of wins", r => percent(r.qow)], ["poll", "Poll rank", r => "#" + r.rank], ["pollPoints", "Poll points", r => r.points]].map(([key, title, value]) =>
        `<tr><th scope="row">${term(p, title, key)}</th>${rows.map(r => `<td>${value(r)}</td>`).join("")}</tr>`).join("")}
      </tbody>
    </table>
    <h4>Other teams’ results</h4><p>The multipliers show how often each opponent’s adjusted record counts toward your SOS and QOW.</p>
    <div class="cp-match">${games.map(g => `<div>${describe(g.awayId)}<b>${gameLink(p, g, `${g.awayScore}–${g.homeScore}`)}</b>${describe(g.homeId)}</div>`).join("")}</div>
    <div class="cp-actions">${["sos","qow"].map(key => `<button type="button" data-poll-stat="${key}" data-id="student" data-focus-key="metric-${key}-student">My ${key.toUpperCase()} math</button>`).join("")}</div>
    ${calculation(p, view)}
  </section>`;
}

function reveal(p) {
  const edition = p.editions.at(-1);
  return `<section class="cp-reveal" tabindex="-1" aria-label="ASPN Coaches Poll reveal">
    <div class="cp-line">${aspnMark()}<button type="button" data-skip-reveal>Skip reveal →</button></div>
    <h3>Coaches Poll · Edition ${edition.number}</h3>
    <div aria-live="polite">${[...edition.rankings].reverse().map((r, i) =>
      `<div class="cp-spotlight" data-reveal-team${i ? " hidden" : ""}><span>#${r.rank}</span>${logo(p, r.teamId)}
        <div><h4>${name(p, r.teamId)}</h4><p>${record(p, r)} · ${r.points} poll points</p></div></div>`).join("")}</div>
  </section>`;
}
export function renderPoll(league, view = {}, { completedWeeks, review, readOnly = false, blocked = false, busy = false } = {}) {
  const p = league.poll;
  view.readOnly = readOnly;
  view.blocked = blocked || busy;
  if (!p) return openingCard(league, "opening", { review, readOnly, blocked: view.blocked });
  view.ids = alphabetical(p).map(t => t.id);
  view.week = ["forecast", "coach"].includes(p.checkpoint) ? 6 : 5;
  view.waitForReview = league.gameDay?.stage === "results";
  view.canEdit = !view.waitForReview && !readOnly && !blocked && !p.ballot?.confirmed;
  if (!view.order || p.ballot?.confirmed) {
    view.order = [...(p.ballot?.order || [])];
    view.evidenceId = p.ballot?.evidence?.id ?? null;
  }
  view.pair ??= ["student", view.ids.find(id => id !== "student")];
  view.tab ??= p.ballot?.confirmed ? "official" : p.ballot ? "ballot" : "standings";
  const published = p.editions.length > 0;
  const voting = !view.waitForReview && !p.ballot?.confirmed;
  const recap = p.checkpoint === "opening" && view.tab === "standings" && !published;
  const status = view.week === 6 ? renderWeekStatus(6, {
    completedWeeks, confirmed: league.gameDay?.stage === "complete", draft: true,
    detail: "Your new ballot and ranking system are final. You can revisit your forecasts on Game Day.",
    nextStep: view.waitForReview ? "Review the prediction results on Game Day before voting." :
      "Submit a new ballot with evidence for No. 1. Your computer rankings stay separate."
  }) : renderWeekStatus(5, {
    completedWeeks, confirmed: published && p.ballot?.confirmed, draft: p.ballot?.confirmed === false,
    detail: p.checkpoint === "opening" ? "Your ballot is final. Day 2, the night off, is optional." :
      "Your ballot is final. No further action is required.",
    nextStep: readOnly ? "The ballot is a draft." : "Review and submit your ballot to finish Week 5."
  });
  if (view.reveal && published && !readOnly && !globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
    return `<main class="management-main coaches-poll">${status}${reveal(p)}</main>`;
  }
  view.reveal = false;
  const section = { standings, compare, ballot, official }[view.tab];
  return `<main class="management-main coaches-poll">
    ${status}
    <header class="cp-header">
      <div class="cp-mast">${aspnMark()}<h2>Coaches Poll</h2>
        <span>${readOnly ? "Read-only preview · " : ""}${view.week === 6 ? "Week 6 · How Much Is an Upset Worth?" : "Week 5 · Who’s Number One?"}</span>
      </div>
      ${recap ? openingResults(p) : ""}
      <div class="cp-line"><div><b>If everybody played tomorrow, who would you pick to win?</b>
        <p>${voting ? `Rank all ${p.teams.length} teams including yours, choose one fact for No. 1 and submit. There’s no single right ballot.` :
          "League standings reflect results. The poll reflects how all five coaches voted."}</p></div>
        ${voting && view.tab !== "ballot" ? tabButton("ballot", view.order.length ? "Continue ballot →" : "Build my ballot →", true) : ""}
        ${league.gameDay ? '<button type="button" data-route="game-day">' + (view.waitForReview ? 'Review Game Day results' : 'Game Day') + ' →</button>' : ""}
        ${!voting && ["opening", "nightOff"].includes(p.checkpoint) && view.tab === "official" && (!view.edition || view.edition === p.editions.at(-1)?.number) ? '<button type="button" data-jump-night>Day 2 · The night off ↓</button>' : ""}
      </div>
    </header>
    <nav aria-label="Coaches Poll sections" tabindex="-1" class="cp-tabs">
      ${Object.entries(tabs).map(([key, text]) => `<button type="button" aria-pressed="${view.tab === key}" data-focus-key="poll-tab-${key}" data-poll-tab="${key}">${text}</button>`).join("")}
    </nav>
    ${section(p, view)}
  </main>`;
}

export function bindPoll(root, view, render, { save, advance } = {}) {
  const area = root.querySelector(".coaches-poll");
  if (!area) return;
  const on = (selector, event, fn) => area.querySelectorAll(selector).forEach(el =>
    el.addEventListener(event, e => fn(el, e)));
  const click = (selector, fn) => on(selector, "click", fn);
  const refresh = selector => {
    render();
    const el = selector && root.querySelector(selector);
    if (el) { el.focus({ preventScroll: true }); el.scrollIntoView?.({block: "nearest"}); }
  };
  const switchTo = key => {
    view.tab = key;
    view.stat = null;
    refresh(`.cp-tabs [data-poll-tab="${key}"]`);
    root.querySelector(".cp-tabs")?.scrollIntoView?.({block: "start"});
  };
  const slides = [...area.querySelectorAll("[data-reveal-team]")];
  if (slides.length) {
    let index = 0;
    const finish = () => {
      if (!view.reveal) return;
      view.reveal = false;
      refresh(".week-status");
    };
    click("[data-skip-reveal]", finish);
    const timer = setInterval(() => {
      if (index === slides.length - 1) { clearInterval(timer); finish(); return; }
      slides[index].hidden = true;
      slides[++index].hidden = false;
    }, 950);
    return () => clearInterval(timer);
  }
  click("[data-poll-tab]", el => switchTo(el.dataset.pollTab));
  click("[data-jump-night]", () => {
    const night = area.querySelector(".cp-night");
    night.focus({ preventScroll: true });
    night.scrollIntoView?.({ block: "start" });
  });
  click("[data-poll-impact]", () => {
    const section = area.querySelector(".cp-impact");
    section.open = true;
    section.querySelector("summary").focus({ preventScroll: true });
    section.scrollIntoView?.({ block: "start" });
  });
  click("[data-poll-team]", el => {
    const id = el.dataset.pollTeam;
    view.pair = [id, el.dataset.versus || (id === "student" ? view.ids.find(t => t !== id) : "student")];
    switchTo("compare");
  });
  on("[data-poll-pick]", "change", el => {
    const i = Number(el.dataset.pollPick);
    if (view.pair[1 - i] === el.value) view.pair.reverse();
    else view.pair[i] = el.value;
    view.stat = null;
    refresh();
  });
  on("[data-poll-edition]", "change", el => {
    view.edition = Number(el.value);
    view.stat = null;
    refresh();
  });
  click("[data-poll-stat]", el => {
    const { pollStat, id } = el.dataset;
    view.stat = view.stat === pollStat && id === view.focusId ? null : pollStat;
    view.focusId = id;
    refresh(".cp-formula");
  });
  click("[data-poll-close]", () => {
    const key = `metric-${view.stat}-${view.focusId}`;
    view.stat = null;
    refresh(`[data-focus-key="${key}"]`);
  });

  if (view.readOnly || view.blocked) return;
  click("[data-poll-night]", () => advance("nightOff"));
  click("[data-poll-open]", () => advance("opening"));
  if (!view.canEdit) return;
  click("[data-poll-add]", el => {
    moveTeam(view, el.dataset.pollAdd, view.order.length);
    refresh(view.order.length === view.ids.length ? "[data-poll-proof]" : "[data-poll-add]");
  });
  click("[data-poll-move]", el => {
    const { id, pollMove } = el.dataset;
    const i = view.order.indexOf(id);
    moveTeam(view, id, pollMove === "remove" ? -1 : i + (pollMove === "up" ? -1 : 1));
    const index = view.order.indexOf(id);
    const key = index < 0 ? "add" : !index ? "down" : index === view.order.length - 1 ? "up" : pollMove;
    refresh(`[data-focus-key="${key}-${id}"]`);
  });
  on("[data-poll-proof]", "change", el => {
    view.evidenceId = el.value || null;
    view.dirty = true;
    refresh("[data-poll-proof]");
  });
  click("[data-poll-review]", () => { view.review = true; refresh("[data-ballot-review]"); });
  click("[data-poll-edit]", () => { view.review = false; refresh(".cp-tabs"); });
  click("[data-save-ballot]", el => save([...view.order], view.evidenceId, el.dataset.saveBallot === "confirm" && !!view.review));

  let dragged = null;
  on("[data-drag]", "dragstart", (el, e) => {
    dragged = el.dataset.drag;
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", dragged);
  });
  on("[data-drag]", "dragend", () => {
    dragged = null;
    area.querySelectorAll("[data-drop]").forEach(el => el.classList.remove("cp-target"));
  });
  on("[data-drop]", "dragover", (el, e) => {
    if (!dragged) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    el.classList.add("cp-target");
  });
  on("[data-drop]", "dragleave", (el, e) => {
    if (!el.contains(e.relatedTarget)) el.classList.remove("cp-target");
  });
  on("[data-drop]", "drop", (el, e) => {
    if (!dragged) return;
    e.preventDefault();
    moveTeam(view, dragged, Number(el.dataset.drop));
    dragged = null;
    refresh();
  });
}
