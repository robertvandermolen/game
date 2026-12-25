import { simulationCard, byeCard } from "./simulation.js?v=20261225-depth";
import { statTerm } from "./stat-help.js?v=20261225-analytics";
import "./rankings.js?v=20261224-game6";
import { renderWeekStatus } from "./week-status.js?v=20261224-completion";
import { escapeText as esc } from "./athletic-type.js?v=20261221-week2";
import { aspnMark } from "./broadcast.js?v=20261225-depth";

// Only edits and navigation live here. Submitted predictions come back from
// the server. The live exercise uses the same pure rules on a pregame snapshot.
const ranking = globalThis.RankingCore;
const teamsIn = g => [g.awayId, g.homeId];
const own = g => teamsIn(g).includes("student");
const team = (view, id) => view.poll.teams.find(t => t.id === id);
const name = (view, id) => esc(team(view, id).name);
const row = (rows, id) => rows.find(r => r.teamId === id);
const percent = value => Number.isFinite(value) ? (100 * value).toFixed(1) + "%" : "—";
const rank = n => n == null ? "NR" : "#" + n;
const record = (r, soccer) => `${r.wins}–${r.losses}${soccer ? "–" + r.draws : ""}`;
const disabled = value => value ? " disabled" : "";
const systems = custom => custom ? ["poll", "elo", "custom"] : ["poll", "elo"];
const systemName = (key, formula) => ({ poll: "Coaches Poll", elo: "Elo", custom: formula?.name || "My rankings" })[key];
const systemTerm = (key, formula, sport) => statTerm(systemName(key, formula), key, sport);
const metrics = { winPct: "Winning percentage", margin: "Margin of victory", sos: "Strength of schedule", elo: "Elo rating" };
const factors = Object.keys(metrics);
const rise = n => n > 0 ? "cp-up" : n < 0 ? "cp-down" : "";
const move = n => n == null ? "—" : n === 0 ? "Even" :
  `<b class="${rise(n)}"><span aria-hidden="true">${n > 0 ? "▲" : "▼"}</span><span class="sr-only">${n > 0 ? "Up" : "Down"} </span>${Math.abs(n)}</b>`;
const change = n => `<b class="${rise(n)}">${n > 0 ? "+" : ""}${n.toFixed(1)}</b>`;
const scoreLine = (view, g) => `${name(view, g.awayId)} <span class="gd-score-pair">${g.awayScore}–${g.homeScore}</span> ${name(view, g.homeId)}`;
const units = (sport, n) => {
  const plural = ranking.limits(sport).unit;
  return `${n} ${n === 1 ? plural.replace(/s$/, "") : plural}`;
};

function logo(view, id) {
  const t = team(view, id);
  return `<span class="cp-logo" aria-hidden="true" data-logo-id="${esc(t.logoId)}" data-logo-primary="${esc(t.primaryColor)}" data-logo-secondary="${esc(t.secondaryColor || "#FFFFFF")}"></span>`;
}
function saveButton(view, step, label, inactive = false) {
  if (view.readOnly) return "";
  return `<button type="button" data-day-save="${step}" data-focus-key="gd-${step}"${step === "draft" ? "" : ' class="cp-primary"'}${disabled(view.blocked || inactive)}>${label}</button>`;
}
function ballotButton(view) {
  const text = view.stage === "complete" ? "See published poll" : view.readOnly ? "View ballot" : "Update my Coaches Poll ballot";
  return `<button type="button" class="cp-primary" data-day-ballot${disabled(view.blocked)}>${text} →</button>`;
}
function progress(view) {
  const steps = ["Review your matchup", "Predict one upset", "Simulate the first round", "Build your ranking system",
    "Lock in your rankings", "Simulate the second round", "Review the results", "Submit a new Coaches Poll ballot"];
  const { stage, day } = view;
  const done = { prepare: 0, first: day.upsetId ? 2 : 0, lab: day.formula ? 4 : 3, second: 5, results: 6, ballot: 7, complete: 8 }[stage];
  const next = {
    prepare: "Your team has a bye before the next matchup.",
    first: view.upsetId ? "Check your starters, then play the round." : "Review both matchups and pick an underdog to win.",
    lab: "Test a formula and lock it in before the next round.",
    second: "Review the three predictions and play the round.",
    results: "Compare the forecasts and confirm your review.",
    ballot: "Submit an updated Coaches Poll ballot.",
    complete: "All eight steps are complete."
  }[stage];
  return `<details class="gd-steps"><summary>Week 6 checklist · ${done}/8 saved <span>${next}</span></summary>
    <ol>${steps.map((text, i) => `<li${i < done ? ' class="cp-up"' : ""}><b>${i < done ? "✓" : i + 1}</b> ${text}</li>`).join("")}</ol>
    <p>Complete the steps regardless of wins or prediction accuracy. Save a draft before leaving to keep unfinished choices.</p></details>`;
}
export function renderMatchupStart(view) {
  return byeCard(view.poll, view, saveButton(view, "prepare", "Simulate League Games &amp; View Matchups →"), false);
}

// Read the two published editions even when the bye was played in Week 5.
// Never compare a historical poll against the current standings.
function awayRecap(view) {
  const { poll } = view;
  const after = poll.editions.find(e => e.checkpoint === "nightOff");
  const before = after && poll.editions.find(e => e.number === after.number - 1);
  if (!before) return "";
  const a = row(before.rankings, "student"), b = row(after.rankings, "student");
  const games = poll.schedule.filter(g => g.status === "final" && !own(g) && g.round > before.round && g.round <= after.round);
  const count = new Set(games.flatMap(teamsIn)).size;
  const shift = b.rank === a.rank ? "Unchanged" : b.rank < a.rank ? "Up" : "Down";
  const fields = [
    ["Record", "record", r => record(r, /soccer$/.test(poll.sportKey))],
    ["Coaches Poll", "poll", r => rank(r.rank)],
    ["Strength of schedule", "sos", r => percent(r.sos)]
  ];
  return `<details class="cp-panel gd-away">
    <summary>While you were away <span>${name(view, "student")} had a bye · ${count} teams played · ${shift} in the poll (${rank(a.rank)} → ${rank(b.rank)})</span></summary>
    <div class="cp-pair"><div>${games.map(g => `<div class="gd-other">${logo(view,g.awayId)}<span>${scoreLine(view,g)}${/volleyball$/.test(poll.sportKey) ? " · Sets" : ""}</span>${logo(view,g.homeId)}</div>`).join("")}</div>
    <table><thead><tr><th>My team</th><th>Before</th><th>After</th></tr></thead><tbody>
    ${fields.map(([text,key,value]) => `<tr><th scope="row">${statTerm(text,key,poll.sportKey)}</th><td>${value(a)}</td><td>${value(b)}</td></tr>`).join("")}
    </tbody></table></div>
    <button type="button" data-route="coaches-poll" data-bye-poll="${after.number}">View updated Coaches Poll →</button>
  </details>`;
}
function headToHead(view, game) {
  const previous = view.poll.schedule.filter(g => g.status === "final" && g.round < game.round &&
    teamsIn(g).every(id => teamsIn(game).includes(id))).at(-1);
  return previous ? `<p class="gd-last">Last meeting · ${scoreLine(view, previous)}</p>` : "";
}
function probabilityBar(g) {
  return `<svg class="gd-odds" aria-hidden="true" viewBox="0 0 100 2" preserveAspectRatio="none">
    <rect width="${100 * g.awayWin}" height="2" fill="#8ed5ff"/>
    <rect x="${100 * g.awayWin}" width="${100 * g.draw}" height="2" fill="#7f91ad"/>
    <rect x="${100 * (1 - g.homeWin)}" width="${100 * g.homeWin}" height="2" fill="#f7c56e"/></svg>`;
}
function underdogs(view, game) {
  return teamsIn(game).map(id => {
    const against = systems(false).filter(k => game.picks[k] && game.picks[k] !== id);
    if (!against.length) return "";
    const state = view.upsetId === id;
    return `<button type="button" data-day-pick="${esc(id)}" data-focus-key="pick-${esc(id)}" aria-pressed="${state}"${disabled(view.blocked || view.readOnly)}>
      ${state ? "✓ " : ""}${name(view, id)}<small>Underdog by ${against.map(k => systemName(k)).join(" and ")}</small></button>`;
  }).join("");
}
function matchup(view, g, custom) {
  const { snapshot } = view.day;
  const [a, b] = teamsIn(g).map(id => row(snapshot.teams, id));
  const value = (r, display, pick) => pick === r.teamId ?
    `<b class="cp-up"><span aria-hidden="true">✓ </span><span class="sr-only">Pick </span>${display(r)}</b>` : `<b>${display(r)}</b>`;
  const line = (label, display, pick) => `<div class="gd-stat">${value(a, display, pick)}
    <span>${label}</span>${value(b, display, pick)}</div>`;
  const club = (r, side) => `<div>${logo(view, r.teamId)}<small>${side}${r.teamId === "student" ? " · You" : ""}</small>
    <strong>${name(view, r.teamId)}</strong></div>`;
  const split = new Set(Object.values(g.picks).filter(Boolean)).size > 1;
  const soccer = /soccer$/.test(snapshot.sportKey);
  return `<section class="gd-match cp-panel">
    <p class="cp-tag">${own(g) ? "Your matchup" : "Around the league"}${split ? ' <span class="cp-diff">Split picks</span>' : ""}</p>
    <div class="gd-clubs">${club(a, "Away")}<i>AT</i>${club(b, "Home")}</div>
    ${line(statTerm("Record", "record", snapshot.sportKey), r => record(r, soccer))}
    ${line(systemTerm("poll", null, snapshot.sportKey), r => rank(r.pollRank), g.picks.poll)}
    ${line(systemTerm("elo", null, snapshot.sportKey), r => `${rank(r.eloRank)} · ${r.elo.toFixed(1)}`, g.picks.elo)}
    ${custom ? line(systemTerm("custom", view.formula, snapshot.sportKey), r => rank(row(custom, r.teamId).rank), g.picks.custom) : ""}
    <div class="gd-chance"><strong>${percent(g.awayWin)}${soccer ? `<small> ${statTerm("win", "eloWin", snapshot.sportKey)}</small>` : ""}</strong>
      <span>${soccer ? statTerm(percent(g.draw) + " draw", "drawChance", snapshot.sportKey) : statTerm("Win chance", "eloWin", snapshot.sportKey)}</span><strong>${percent(g.homeWin)}${soccer ? `<small> ${statTerm("win", "eloWin", snapshot.sportKey)}</small>` : ""}</strong></div>
    ${probabilityBar(g)}
    ${soccer ? line(statTerm("Elo expectation", "expectation", snapshot.sportKey), r => percent(r === a ? 1 - g.expected : g.expected)) : ""}
    ${headToHead(view, g)}
    ${!custom ? `<div class="gd-picks">${underdogs(view, g)}</div>` : ""}
  </section>`;
}
function lineup(view) {
  const starters = view.starterIds.map(id => view.roster.find(p => p.id === id));
  const counts = {};
  return `<details class="gd-lineup cp-panel"${view.lineupOpen ? " open" : ""}>
    <summary>Starting lineup · ${starters.length} starters <span>${view.readOnly ? "View" : "View or change"}</span></summary>
    <p>Keep your starters or choose reserves at the same position. The confirmed playing-time plan applies when both players keep their roles.</p>
    <div>${starters.map((p, i) => {
      counts[p.position] = 1 + (counts[p.position] || 0);
      const slot = view.slots?.[i];
      const role = slot?.positions.includes(p.position) ? slot.label :
        starters.filter(q => q.position === p.position).length > 1 ? `${p.position} ${counts[p.position]}` : p.positionLabel;
      const options = view.roster.filter(q => q.position === p.position && (q.id === p.id || !view.starterIds.includes(q.id)));
      return `<div class="gd-starter"><canvas class="player-portrait portrait-thumb" data-player-id="${esc(p.id)}" width="120" height="150" aria-hidden="true"></canvas>
        <label>${esc(role)}<select data-day-starter="${i}" data-focus-key="gd-player-${i}"${disabled(view.blocked || view.readOnly || options.length === 1)}>
          ${options.map(q => `<option value="${esc(q.id)}"${q.id === p.id ? " selected" : ""}>#${esc(q.number)} ${esc(q.name)}</option>`).join("")}
        </select></label></div>`;
    }).join("")}</div></details>`;
}
function gameDay(view) {
  const first = view.stage === "first";
  const { predictions, snapshot } = view.day;
  const custom = first ? null : ranking.rank(snapshot, view.formula);
  const games = [...predictions].sort((a, b) => Number(own(b)) - Number(own(a)));
  const soccer = /soccer$/.test(snapshot.sportKey);
  return `${first ? awayRecap(view) : ""}<section class="gd-intro"><div><h3>Round ${games[0].round} · ${first ? "Pick an upset" : "Predictions locked"}</h3>
    <p>${first ? "Choose one underdog across both games. When the systems disagree, either team can be your upset pick." :
      "Each system picks its higher-ranked team. The predictions are saved, even if you change starters."}</p></div>
    <span>Poll ${snapshot.pollNumber} · Pregame</span></section>
    <div class="gd-pair">${games.map(g => matchup(view, g, custom)).join("")}</div>
    <p class="gd-hint"><b class="cp-up">✓</b> marks each system’s pick. ${soccer ?
      "Win chances split out draws using the league draw rate. Elo expectation counts half the draw chance." :
      "Win chances come from pregame Elo ratings."} Lineup changes affect the simulation. Elo uses past results.</p>
    ${custom ? formulaSummary(view.formula, snapshot.sportKey) : ""}
    ${lineup(view)}
    ${simulationCard(view.stage, {
      kicker: "Week 6 · Round " + games[0].round, roster: view.roster, starterIds: view.starterIds,
      preview: view.preview || { teams: view.poll.teams, fixtures: games },
      review: view.review, blocked: view.blocked, readOnly: view.readOnly,
      note: `<p><strong>${first ? view.upsetId ? "Your pick · " + name(view, view.upsetId) : "Select one underdog above" :
        "Your forecasts are on file."}</strong> ${view.dirty ? "You have unsaved changes." : "Using your saved lineup."}</p>`,
      action: saveButton(view, "draft", "Save draft", !view.dirty) +
        saveButton(view, "simulate", "Simulate Next Round", first && !view.upsetId)
    })}`;
}

function predictionRules(sport) {
  return `<p class="gd-hint">A win by the lower-ranked team is an ${statTerm("upset", "upset", sport)} for that system. Skip ${/soccer$/.test(sport) ? "draws, " : ""}tied ranks and games involving an unranked team (${statTerm("NR", "unranked", sport)}). ${statTerm("Accuracy", "accuracy", sport)} counts only scored picks.</p>`;
}
function totalsPanel(totals, formula, sport) {
  return `<div class="gd-totals">${systems(formula).map(key => {
    const t = totals[key];
    return `<section>
      <h4>${systemTerm(key, formula, sport)}</h4><strong>${statTerm(percent(t.accuracy), "accuracy", sport)}</strong>
      <b>${t.attempts ? `${t.correct} / ${t.attempts} correct` : "No scored picks"}</b>
      <small>${t.upsets} upset${t.upsets === 1 ? "" : "s"} · ${t.skipped} skipped</small></section>`;
  }).join("")}</div>`;
}
function resultsByGame(view, score, formula) {
  const keys = systems(formula);
  return `<div class="gd-finals">${score.games.map(g => {
    const correct = keys.filter(key => g.winnerId && g.picks[key] === g.winnerId);
    const caught = g.disagree && g.winnerId && correct.length;
    return `<section>
      <p class="cp-tag">${g.disagree ? '<span class="cp-diff">Split picks</span>' : "Final"}${g.winnerId ? "" : " · Draw"}</p>
      <h4>${scoreLine(view, g)}${/volleyball$/.test(view.poll.sportKey) ? " · Sets" : ""}</h4>
      ${view.poll.games?.some(game => game.id === g.id) ? `<button class="cp-link" type="button" data-season-game="${esc(g.id)}">Box score →</button>` : ""}
      ${keys.map(key => {
        const id = g.picks[key], skip = !id || !g.winnerId, hit = id === g.winnerId;
        return `<div class="gd-call"><span>${systemTerm(key, formula, view.poll.sportKey)}</span><b>${id ? name(view, id) : "No pick"}</b>
          <small class="${skip ? "" : hit ? "cp-up" : "cp-down"}">${skip ? "Skipped" : hit ? "Correct" : "Upset"}</small></div>`;
      }).join("")}
      ${caught ? `<p class="cp-diff">${correct.map(k => systemTerm(k, formula, view.poll.sportKey)).join(" and ")} called the upset.</p>` : ""}
    </section>`;
  }).join("")}</div>`;
}
function upsetResult(view, entry) {
  const id = entry.upsetId;
  if (!id) return "";
  const g = entry.score.games.find(g => teamsIn(g).includes(id));
  const outcome = !g.winnerId ? "Draw" : id === g.winnerId ? "Upset called!" : "Pick missed";
  const against = systems(false).filter(k => g.picks[k] && g.picks[k] !== id);
  return `<section class="gd-outcome">${logo(view, id)}<div><b>${outcome} · ${scoreLine(view, g)}</b>
    <p>You backed ${name(view, id)} against ${against.map(k => systemTerm(k, null, view.poll.sportKey)).join(" and ")}. The team’s ${statTerm("Elo", "eloChange", view.poll.sportKey)} changed by ${change(row(entry.after.teams, id).elo - row(entry.before.teams, id).elo)}.</p></div></section>`;
}
function surprised(view, entry) {
  const odds = g => g.winnerId === g.homeId ? g.homeWin : g.awayWin;
  const surprise = entry.score.games.filter(g => g.winnerId && g.picks.elo && g.winnerId !== g.picks.elo)
    .sort((a, b) => odds(a) - odds(b))[0];
  if (!surprise) {
    const gap = g => Math.abs(row(entry.before.teams, g.homeId).pollRank - row(entry.before.teams, g.awayId).pollRank);
    const pollUpset = entry.score.games.filter(g => g.winnerId && g.picks.poll && g.winnerId !== g.picks.poll)
      .sort((a, b) => gap(b) - gap(a))[0];
    if (!pollUpset) return "<p>No underdog by Elo or the Coaches Poll won this round.</p>";
    const label = id => `${rank(row(entry.before.teams, id).pollRank)} ${name(view, id)}`;
    return `<p><b>Coaches Poll upset</b> · ${label(pollUpset.winnerId)} beat ${label(pollUpset.picks.poll)}.</p>`;
  }
  const id = surprise.winnerId;
  return `<p><b>Biggest Elo upset · ${name(view, id)}</b> won with a ${percent(odds(surprise))} ${statTerm("pregame win chance", "eloWin", view.poll.sportKey)}.
    ${statTerm("Elo change", "eloChange", view.poll.sportKey)} ${change(row(entry.after.teams, id).elo - row(entry.before.teams, id).elo)}.</p>`;
}
function headline(entries, formula, sport) {
  const { totals, winners } = ranking.compare(entries);
  const games = totals.poll.attempts;
  const names = winners.map(key => esc(systemName(key, formula)));
  const who = !games ? "No shared decisions" : winners.length === 3 ? "Three-way tie" :
    (names.length === 2 ? "Tied for first · " : "Best record · ") + names.join(" and ");
  return `<div class="gd-award"><p class="cp-tag">Head to head · ${games} shared game${games === 1 ? "" : "s"}</p>
    <h3>${who}</h3><p>${games ? systems(true).map(k => `${systemTerm(k, formula, sport)} ${totals[k].correct}/${games}`).join(" · ") :
      "No game had both a winner and three picks."}</p>
    <p>Only decisive games with all three picks count here. One round is a small sample.</p></div>`;
}
function roundChange(view, entry) {
  const before = row(entry.before.teams, "student"), after = row(entry.after.teams, "student");
  const sport = view.poll.sportKey;
  const updated = entry.after.pollNumber !== entry.before.pollNumber;
  return `<p class="gd-change">${name(view, "student")} · ${statTerm("Record", "record", sport)} ${record(after, /soccer$/.test(sport))}
    · ${statTerm("Elo", "elo", sport)} ${Math.round(after.elo)} (${change(after.elo - before.elo)})
    · ${statTerm("Coaches Poll", "poll", sport)} ${rank(before.pollRank)}${updated ? " → " + rank(after.pollRank) : " · Before the next vote"}</p>`;
}
function results(view) {
  // The coached game has its own review. Keep the two managed rounds distinct.
  const entry = view.day.history[1];
  const { score, formula } = entry;
  return `<section class="cp-panel gd-results"><div class="cp-line">
    <div><p class="cp-tag">Round ${entry.round} · Predictions saved before play</p><h3>Which system won?</h3></div>
    ${view.stage === "results" ? "" : ballotButton(view)}</div>
    ${roundChange(view, entry)}
    ${resultsByGame(view, score, formula)}
    ${surprised(view, entry)}
    ${headline([score], formula, view.poll.sportKey)}
    <h4>All picks this round</h4>
    ${totalsPanel(score.totals, formula, view.poll.sportKey)}
    ${predictionRules(view.poll.sportKey)}
    <div class="cp-actions">
      ${historyLink(view)}
      ${view.stage === "results" ? saveButton(view, "review", "I’ve reviewed the results →") : ballotButton(view)}
    </div>
  </section>`;
}

function formulaSummary(formula, sport) {
  return `<section class="gd-locked"><b>${esc(formula.name)} · Locked</b>
    <p>${statTerm("Weights", "factorWeight", sport)} · ${factors.map(k => `${statTerm(metrics[k], k, sport)} ${formula[k]}`).join(" · ")} · ${statTerm("Cap", "cap", sport)} ${units(sport, formula.cap)}</p></section>`;
}
function formulaBar(r) {
  let offset = 0;
  return `<svg aria-hidden="true" viewBox="0 0 100 4" class="gd-bar" preserveAspectRatio="none">${factors.map(key => {
    const x = offset, value = r.contributions[key];
    offset += value;
    return `<rect class="gd-${key}" x="${x}" width="${value}" height="4"/>`;
  }).join("")}</svg>`;
}
function breakdown(r, sport) {
  return factors.map(key => {
    const raw = key === "winPct" || key === "sos" ? percent(r[key]) : r[key]?.toFixed(2) ?? "—";
    return `<div><span class="gd-chip gd-${key}"></span>${statTerm(metrics[key], key, sport)}<span>${raw}</span><span>${r.normalized[key].toFixed(1)}</span><b>${r.contributions[key].toFixed(1)}</b></div>`;
  }).join("");
}
function labModel(view) {
  const { snapshot } = view.day;
  if (!ranking.valid(view.formula, snapshot.sportKey)) return null;
  const { before, score } = view.day.history[0];
  // The trial forecasts use only the archived pregame inputs. The scores
  // enter the calculation after all hypothetical picks have been made.
  const predictions = ranking.predict(before, score.games, view.formula);
  const trial = ranking.score(predictions, score.games);
  const rows = ranking.rank(snapshot, view.formula);
  const baseline = ranking.rank(snapshot, ranking.defaults(snapshot.sportKey));
  return { rows, baseline, trial };
}
function liveSummary(view, model) {
  if (!model) return "Raise at least one weight above zero to compare rankings.";
  const { trial, rows } = model;
  const count = key => trial.totals[key].attempts ? `${trial.totals[key].correct}/${trial.totals[key].attempts}` : "—";
  return `<b>Your team ${rank(row(rows, "student").rank)}</b><span>Round ${view.day.history[0].round} trial · ${statTerm("Correct picks", "accuracy", view.poll.sportKey)}</span>
    <span>Poll ${count("poll")}</span><span>Elo ${count("elo")}</span><strong>Yours ${count("custom")}</strong>`;
}
function explanation(current, baseline) {
  const changeFor = key => current.contributions[key] - baseline.contributions[key];
  const key = [...factors].sort((a, b) => Math.abs(changeFor(b)) - Math.abs(changeFor(a)))[0];
  const delta = changeFor(key);
  const largest = Math.abs(delta) >= .05 ? ` Largest change · ${metrics[key]} ${change(delta)} points.` : "";
  return `<p>Default rank ${rank(baseline.rank)} · Default score ${baseline.score.toFixed(1)}.${largest}</p>`;
}
function rankBoard(view, model) {
  if (!model) return '<p class="cp-diff">No teams ranked</p>';
  const { rows, baseline } = model;
  const { snapshot } = view.day;
  return `<div class="cp-line"><h4>My rankings · Round ${snapshot.throughRound}</h4>
    <b>${statTerm("Score / 100", "weightedScore", snapshot.sportKey)}</b></div>
    <p class="gd-hint">Arrows show who gains or loses places against the default settings. Open a team for its scoring breakdown.</p>
    ${rows.map(r => `<details class="gd-rank" data-day-rank="${esc(r.teamId)}"${view.details?.includes(r.teamId) ? " open" : ""}>
      <summary><span>${rank(r.rank)}</span><span><b>${name(view, r.teamId)}${r.teamId === "student" ? ' <span class="cp-own">You</span>' : ""}</b>
        <small>Poll ${rank(r.pollRank)} · Elo ${rank(r.eloRank)}</small>${formulaBar(r)}</span>
        <span>${move(row(baseline, r.teamId).rank - r.rank)}</span><strong>${r.score.toFixed(1)}</strong></summary>
      <div class="gd-breakdown"><div><span></span>Factor<span>${statTerm("Raw", "rawFactor", snapshot.sportKey)}</span><span>${statTerm("Scaled", "scaledFactor", snapshot.sportKey)}</span><span>${statTerm("Points", "factorPoints", snapshot.sportKey)}</span></div>${breakdown(r, snapshot.sportKey)}</div>
      ${explanation(r, row(baseline, r.teamId))}
    </details>`).join("")}
    <p class="gd-hint">Each bar adds up to the weighted score out of 100. Full precision decides ties.</p>`;
}
function replay(view, model) {
  if (!model) return "";
  const { before, round } = view.day.history[0];
  return `<p class="cp-tag">Retrospective test · Round ${round}</p><h3>Would you have called it?</h3>
    <p>Move the sliders to test the same games again. Every pick uses only information through round ${before.throughRound}. Your trial picks stay out of season accuracy.</p>
    ${totalsPanel(model.trial.totals, view.formula, view.poll.sportKey)}
    ${resultsByGame(view, model.trial, view.formula)}
    ${predictionRules(view.poll.sportKey)}`;
}
function slider(view, key) {
  const limit = ranking.limits(view.day.snapshot.sportKey);
  const value = view.formula[key];
  const descriptions = {
    winPct: "Reward a better record." + (/soccer$/.test(view.poll.sportKey) ? " A draw counts as half a win." : ""),
    margin: `Average scoring difference in ${limit.unit} per game, after the cap.`,
    sos: "Reward tougher opponents, excluding games against the team.",
    elo: "Reward results that beat pregame expectations.",
    cap: "Limit the size of each win and loss before averaging."
  };
  return `<div class="gd-slider"><span><i class="gd-chip gd-${key}"></i>${statTerm(metrics[key] || "Margin cap", key, view.poll.sportKey)}
    <b data-day-value="${key}">${key === "cap" ? units(view.day.snapshot.sportKey, value) : value}</b></span>
    <input type="range" min="${key === "cap" ? 1 : 0}" max="${key === "cap" ? limit.max : 100}" step="1" value="${value}" data-day-weight="${key}" aria-label="${metrics[key] || "Margin cap"}" aria-describedby="gd-${key}-description"${disabled(view.blocked || view.readOnly)}>
    <small id="gd-${key}-description">${descriptions[key]}</small></div>`;
}
function canSave(view) {
  const label = view.formula.name.trim();
  const validName = /^[a-zA-Z .’'&-]{2,40}$/.test(label) && /[a-zA-Z]/.test(label);
  const weights = ranking.valid(view.formula, view.day.snapshot.sportKey);
  return { lock: weights && validName, draft: weights && (validName || !label),
    notice: !weights ? "Raise at least one weight above zero." :
      !validName && label ? "Use 2–40 letters, spaces or simple punctuation." :
      view.dirty ? "Unsaved changes" : view.day.formula ? "Draft saved" : "" };
}
function lab(view) {
  const check = canSave(view);
  const model = labModel(view);
  const first = view.day.history[0];
  return `<section class="cp-panel gd-results">
      <p class="cp-tag">Round ${first.round} · Final</p>
      ${roundChange(view, first)}
      ${resultsByGame(view, first.score, null)}
      ${upsetResult(view, first)}
      ${surprised(view, first)}
    </section>
    <section class="cp-panel gd-lab">
      <div class="cp-line"><div><p class="cp-tag">Ranking lab</p><h3>Build your own rankings</h3></div>
      ${view.readOnly ? "" : `<button type="button" data-day-reset${disabled(view.blocked)}>Reset to defaults</button>`}</div>
      <p>Give each factor a ${statTerm("weight", "factorWeight", view.poll.sportKey)} from 0 to 100. Higher weights count more. They don’t have to add up to 100.</p>
      <div class="gd-live" role="status" data-day-live>${liveSummary(view, model)}</div>
      <div class="gd-tools"><div>${[...factors, "cap"].map(k => slider(view, k)).join("")}</div>
        <div class="gd-board" data-day-board>${rankBoard(view, model)}</div></div>
      <details><summary>How the scores work</summary>
        <p>Cap each game’s margin before averaging it. A loss lowers the average and a draw adds zero. Each factor runs from 0 for the lowest team to 100 for the highest. A tie across the league or a missing value gets 50.</p>
        <p>Multiply each scaled value by its share of the total weight, then add the points. For example, a scaled value of 80 with one quarter of the weight adds 20 points. Teams with equal scores share a rank.</p></details>
    </section>
    <section class="cp-panel gd-replay" data-day-replay>${replay(view, model)}</section>
    <section class="cp-panel gd-lock">
      <div><p class="cp-tag">Next · A real forecast</p><h3>Name your system</h3>
      <p>Locking saves your formula and its predictions for the upcoming round. You can still change starters. You cannot edit the formula afterward.</p></div>
      <label>Ranking system name
        <input type="text" maxlength="40" data-day-name placeholder="The Woods Index" autocomplete="off" value="${esc(view.formula.name)}"${disabled(view.blocked || view.readOnly)}>
        <small>Choose a fictional name, 2–40 letters with spaces or simple punctuation. Leave out personal information.</small></label>
      <div class="cp-actions"><span class="cp-diff" data-day-notice role="status">${check.notice}</span>
        ${saveButton(view, "draft", "Save draft", !check.draft)}${saveButton(view, "lock", "Lock In My Rankings", !check.lock)}</div>
    </section>`;
}

function rankingTable(view, snapshot, formula, before = null) {
  const order = [...snapshot.teams].sort((a, b) => a.eloRank - b.eloRank);
  const custom = formula && ranking.rank(snapshot, formula);
  const earlier = formula && before && ranking.rank(before, formula);
  const labels = { previousElo: "Previous", elo: "Elo", eloChange: "Points ±", rankChange: "Rank ±", poll: "Poll" };
  if (custom) labels.custom = "My rank";
  const term = key => statTerm(labels[key], key, snapshot.sportKey);
  const field = (key, value) => `<span><small>${term(key)}</small>${value}</span>`;
  return `<section class="cp-panel gd-ratings">
    <p class="cp-tag">Through round ${snapshot.throughRound} · Poll ${snapshot.pollNumber}</p>
    <h3>Elo rankings</h3>
    ${custom ? formulaSummary(formula, snapshot.sportKey) : ""}
    <div class="cp-grid cp-rankings">
      <div class="cp-row cp-hd"><span>${statTerm("Elo rank / Team", "elo", snapshot.sportKey)}</span>${Object.keys(labels).map(key => `<span>${term(key)}</span>`).join("")}</div>
      ${order.map(t => {
        const id = t.teamId, myRank = custom && row(custom, id).rank;
        return `<div class="cp-row">
          <div class="cp-club"><b>${t.eloRank}</b>${logo(view, id)}<strong>${name(view, id)}${id === "student" ? ' <span class="cp-own">You</span>' : ""}</strong></div>
          ${field("previousElo", t.previousElo.toFixed(1))}${field("elo", `<b>${t.elo.toFixed(1)}</b>`)}
          ${field("eloChange", change(t.elo - t.previousElo))}${field("rankChange", move(t.previousEloRank - t.eloRank))}
          ${field("poll", rank(t.pollRank))}
          ${custom ? field("custom", rank(myRank) + (earlier ? " " + move(row(earlier, id).rank - myRank) : "")) : ""}
        </div>`;
      }).join("")}
    </div>
    <p class="gd-hint">Changes compare consecutive rounds. Arrows show places gained or lost. Ties share a rank.</p>
    <details><summary>How much is an upset worth?</summary>
      <p>Every team starts at 1,500 before the first recorded game. Elo uses the gap between the two ratings to set expectations. Beating a stronger team earns a larger gain. A bye leaves your rating unchanged.</p>
      <p>For each game, multiply the difference between result and expectation by 20. A win counts as 1, a draw as 0.5 and a loss as 0. A team expected to score 0.40 that wins gains 12 points. Its opponent loses 12.</p>
      ${/soccer$/.test(snapshot.sportKey) ? "<p>For soccer, the expected result equals the win chance plus half the draw chance. We estimate draws from the league’s earlier games, starting with one draw in five games and limiting the estimate so win chances stay positive or zero.</p>" : ""}
    </details>
  </section>`;
}
function expectation(view, entry) {
  return `<details><summary>Pregame expectations and Elo changes</summary>${entry.score.games.map(g =>
    `<h4>${scoreLine(view, g)}</h4>${teamsIn(g).map(id => {
      const home = id === g.homeId, before = row(entry.before.teams, id), after = row(entry.after.teams, id);
      return `<p>${name(view, id)} · ${percent(home ? g.homeWin : g.awayWin)} ${statTerm("win chance", "eloWin", view.poll.sportKey)}${/soccer$/.test(view.poll.sportKey) ? " · " + percent(home ? g.expected : 1 - g.expected) + " " + statTerm("expected result", "expectation", view.poll.sportKey) : ""}
        · ${statTerm("Elo", "eloChange", view.poll.sportKey)} ${before.elo.toFixed(1)} → ${after.elo.toFixed(1)} (${change(after.elo - before.elo)})</p>`;
    }).join("")}`).join("")}</details>`;
}
function historyLink(view) {
  const back = ["history", "elo", "custom"].includes(view.tab);
  const label = view.day.history.length ? "Ranking comparison →" : "Elo rankings →";
  return `<button type="button" data-day-tab="${back ? "work" : "history"}"${disabled(view.blocked)}>${back ? "← Back to Game Day" : label}</button>`;
}
function history(view) {
  const { history: archive, snapshot } = view.day;
  const locked = ["second", "results", "ballot", "complete"].includes(view.stage) ? view.formula : null;
  if (!archive.length) return `${rankingTable(view, snapshot, null)}
    <section class="cp-panel"><h3>Season accuracy</h3><p>Results appear after your first Game Day round.</p></section>`;
  const entries = archive.map(e => e.score);
  const formula = archive.at(-1).formula;
  const selected = archive.find(e => e.round === view.round);
  const edition = selected ? selected.after : snapshot;
  const active = selected ? selected.formula : locked;
  const before = selected ? selected.before : formula ? archive.at(-1).before : null;
  return `<section class="cp-panel"><p class="cp-tag">Season accuracy · Advance predictions only</p><h3>Ranking comparison</h3>
    ${totalsPanel(ranking.aggregate(entries), formula, view.poll.sportKey)}
    <p>The poll and Elo start in round ${archive[0].round}. ${formula ? `Your system joins in round ${archive.find(e => e.formula).round}.` :
      "Your system joins once it has predicted a future round."} The retrospective trial stays separate.</p>
    ${predictionRules(view.poll.sportKey)}
    ${formula ? headline(entries, formula, view.poll.sportKey) : ""}
  </section>
  <div class="gd-intro"><label>Ranking history
    <select data-day-round data-focus-key="gd-round">
      <option value="0">Current rankings</option>
      ${[...archive].reverse().map(e => `<option value="${e.round}"${e === selected ? " selected" : ""}>Round ${e.round} · At the final whistle</option>`).join("")}
    </select></label>${historyLink(view)}</div>
  ${rankingTable(view, edition, active, before)}
  ${selected ? `<section class="cp-panel"><p class="cp-tag">Round ${selected.round} · Pregame poll ${selected.before.pollNumber}</p>
    <h3>Forecasts and finals</h3>${upsetResult(view, selected)}
    ${totalsPanel(selected.score.totals, selected.formula, view.poll.sportKey)}
    ${resultsByGame(view, selected.score, selected.formula)}
    ${expectation(view, selected)}
    <details><summary>Rankings before play</summary>${rankingTable(view, selected.before, selected.formula)}</details>
    </section>` : ""}
  <div class="cp-actions">${historyLink(view)}</div>`;
}

export function renderGameDay(league, view = {}, { section, completedWeeks, review, readOnly = false, blocked = false, busy = false } = {}) {
  const day = league.gameDay;
  if (!day || !league.poll) return "";
  const { stage, snapshot } = day;
  if (view.stage !== stage) {
    view.starterIds = day.starterIds.slice();
    view.upsetId = day.upsetId;
    view.formula = { ...(day.formula || ranking.defaults(snapshot.sportKey)) };
    view.lineupOpen = day.starterIds.length <= 9;
    view.dirty = false;
  }
  Object.assign(view, { day, stage, preview: league.simulation, review, poll: league.poll, roster: league.roster, slots: league.lineupConfig?.slots, readOnly, blocked: blocked || busy });
  if (section) {
    view.tab = section === "comparison" ? "history" : section === "elo" ? "elo" :
      section === "custom" && stage !== "lab" ? "custom" : "work";
  }
  const status = renderWeekStatus(6, { completedWeeks, confirmed: stage === "complete",
    draft: !["prepare", "first"].includes(stage) || !!day.upsetId,
    detail: "Your ranking system and ballot are final. Revisit Game Day to compare the saved predictions and results.",
    nextStep: { first: "Your upset pick is saved. Check your starters before simulating.",
      lab: "The first round is final. Test your system before locking it in.",
      second: "Your formula is locked. Review the next round before you simulate.",
      results: "Both rounds are final. Review the forecast results.",
      ballot: "Results reviewed. Submit your new Coaches Poll ballot to finish Week 6." }[stage] });
  const page = { prepare: renderMatchupStart, first: gameDay, lab, second: gameDay, results, ballot: results, complete: results }[stage];
  function content() {
    if (view.tab === "history") return history(view);
    if (view.tab === "elo") return rankingTable(view, snapshot, null);
    if (view.tab === "custom" && day.formula && ["second", "results", "ballot", "complete"].includes(stage)) {
      const rows = ranking.rank(snapshot, day.formula);
      const baseline = ranking.rank(snapshot, ranking.defaults(snapshot.sportKey));
      return `<section class="cp-panel gd-board">${formulaSummary(day.formula, snapshot.sportKey)}
        ${rankBoard(view, { rows, baseline })}</section>`;
    }
    return page(view);
  }
  return `<main class="management-main coaches-poll game-day">
    ${status}
    <header class="cp-header"><div class="cp-mast">${aspnMark()}<h2>Game Day</h2>
      <span>${readOnly ? "Read-only preview · " : ""}Week 6 · How Much Is an Upset Worth?</span></div>
      <div class="gd-menu">${progress(view)}${historyLink(view)}</div>
    </header>
    ${content()}
  </main>`;
}
function action(view, step) {
  const data = { stage: view.stage, step };
  if (view.stage === "lab") data.formula = { ...view.formula, name: view.formula.name.trim() };
  if (view.stage === "first") data.upsetId = view.upsetId;
  if (view.stage === "first" || view.stage === "second") data.starterIds = view.starterIds.slice();
  return data;
}

// Keep the focused slider mounted as its downstream rankings update. Animate
// only rows whose order changed. No polling, timeouts or document listeners.
function redrawLab(area, view) {
  const board = area.querySelector("[data-day-board]");
  const positions = new Map();
  if (globalThis.matchMedia?.("(prefers-reduced-motion: no-preference)").matches) {
    for (const el of board.querySelectorAll("[data-day-rank]")) positions.set(el.dataset.dayRank, el.offsetTop);
  }
  const model = labModel(view);
  view.details = [...board.querySelectorAll("[data-day-rank][open]")].map(el => el.dataset.dayRank);
  area.querySelector("[data-day-live]").innerHTML = liveSummary(view, model);
  board.innerHTML = rankBoard(view, model);
  if (positions.size) for (const el of board.querySelectorAll("[data-day-rank]")) {
    const dy = positions.get(el.dataset.dayRank) - el.offsetTop;
    if (dy) el.animate?.([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: 200, easing: "ease-out" });
  }
  area.querySelector("[data-day-replay]").innerHTML = replay(view, model);
  const status = canSave(view);
  area.querySelector("[data-day-notice]").textContent = status.notice;
  for (const key of ["draft", "lock"]) area.querySelector(`[data-day-save="${key}"]`).disabled = !status[key];
}

export function bindGameDay(root, view, render, { save, ballot, selectTab } = {}) {
  const area = root.querySelector(".game-day");
  if (!area) return;
  const on = (selector, event, fn) => area.querySelectorAll(selector).forEach(el => el.addEventListener(event, () => fn(el)));
  on("[data-day-tab]", "click", el => {
    if (selectTab) return selectTab(el.dataset.dayTab);
    view.tab = el.dataset.dayTab;
    render();
    const title = root.querySelector(".game-day [data-day-tab]");
    title?.focus({ preventScroll: true });
    title?.scrollIntoView?.({ block: "start" });
  });
  on("[data-review-starters]", "click", () => {
    const lineup = area.querySelector(".gd-lineup");
    view.lineupOpen = lineup.open = true;
    lineup.querySelector("summary")?.focus();
    lineup.scrollIntoView?.({ block: "start" });
  });
  on("[data-day-round]", "change", el => { view.round = Number(el.value); render(); });
  on("[data-day-ballot]", "click", () => ballot());
  if (view.readOnly || view.blocked) return;
  on("[data-day-pick]", "click", el => {
    view.upsetId = el.dataset.dayPick;
    view.dirty = true;
    render();
  });
  on(".gd-lineup", "toggle", el => { view.lineupOpen = el.open; });
  on("[data-day-starter]", "change", el => {
    view.starterIds[Number(el.dataset.dayStarter)] = el.value;
    view.dirty = true;
    view.lineupOpen = true;
    render();
  });
  on("[data-day-weight]", "input", el => {
    const key = el.dataset.dayWeight;
    view.formula[key] = Number(el.value);
    view.dirty = true;
    area.querySelector(`[data-day-value="${key}"]`).textContent = key === "cap" ? units(view.day.snapshot.sportKey, Number(el.value)) : el.value;
    redrawLab(area, view);
  });
  on("[data-day-name]", "input", el => {
    view.formula.name = el.value;
    view.dirty = true;
    redrawLab(area, view);
  });
  on("[data-day-reset]", "click", () => {
    view.formula = { ...ranking.defaults(view.day.snapshot.sportKey), name: view.formula.name };
    view.dirty = true;
    render();
    root.querySelector("[data-day-weight]")?.focus({ preventScroll: true });
  });
  on("[data-day-save]", "click", el => {
    if (el.disabled) return;
    save(action(view, el.dataset.daySave));
  });
}
