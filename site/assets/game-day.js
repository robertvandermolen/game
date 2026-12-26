import { renderLogo } from "./branding.js?v=20261221-week2";
import { simulationCard, byeCard } from "./simulation.js?v=20261225-sideline";
import { statTerm } from "./stat-help.js?v=20261225-sideline";
import "./rankings.js?v=20261225-experts";
import { renderWeekStatus } from "./week-status.js?v=20261224-completion";
import { escapeText as esc } from "./athletic-type.js?v=20261221-week2";
import { aspnMark } from "./broadcast.js?v=20261225-sideline";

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
const stages = ["Pick an Upset", "Build Your Rankings", "Put Your System to the Test"];
function progress(view) {
  const index = view.stage === "lab" ? (view.labOpen ? 1 : 0) :
    ["first", "prepare"].includes(view.stage) ? 0 : 2;
  return `<div class="gd-steps">
    <strong>Stage ${index + 1} of 3</strong>
    <ol>${stages.map((label, i) => `<li${index === i ? ' aria-current="step"' : ""}>
      <b>${i < index || view.stage === "complete" ? "✓" : i + 1}</b><span>${label}</span></li>`).join("")}</ol>
  </div>`;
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
  const term = (label, key) => statTerm(label, key, snapshot.sportKey);
  const value = (r, display, pick) => pick === r.teamId ?
    `<b class="cp-up"><span aria-hidden="true">✓ </span><span class="sr-only">Pick </span>${display(r)}</b>` : `<b>${display(r)}</b>`;
  const line = (label, display, pick) => `<div class="gd-stat">${value(a, display, pick)}
    <span>${label}</span>${value(b, display, pick)}</div>`;
  const club = (r, side) => `<div>${logo(view, r.teamId)}<small>${side}${r.teamId === "student" ? " · You" : ""}</small>
    <strong>${name(view, r.teamId)}</strong></div>`;
  const split = new Set(Object.values(g.picks).filter(Boolean)).size > 1;
  const soccer = /soccer$/.test(snapshot.sportKey);
  const prior = view.poll.schedule.filter(game => game.status === "final" && game.round < g.round &&
    teamsIn(game).every(id => teamsIn(g).includes(id)));
  return `<section class="gd-match cp-panel">
    <p class="cp-tag">${own(g) ? "Your matchup" : "Around the league"}${split ?
      `<span class="cp-diff">${custom ? "Split picks" : "Poll and Elo disagree"}</span>` : ""}</p>
    <div class="gd-clubs">${club(a, "Away")}<i>AT</i>${club(b, "Home")}</div>
    ${line(term("Record", "record"), r => record(r, soccer))}
    ${line(term("Coaches Poll", "poll"), r => rank(r.pollRank), g.picks.poll)}
    ${line(term("Elo rank", "eloRank"), r => rank(r.eloRank), g.picks.elo)}
    ${custom ? line(systemTerm("custom", view.formula, snapshot.sportKey), r => rank(row(custom, r.teamId).rank), g.picks.custom) : ""}
    <div class="gd-chance"><strong>${percent(g.awayWin)}</strong>
      <span>${term("Elo win estimate", "eloWin")}${soccer ? `<br>${term(percent(g.draw) + " draw", "drawChance")}` : ""}</span>
      <strong>${percent(g.homeWin)}</strong></div>
    ${probabilityBar(g)}
    ${!custom ? `<div class="gd-picks">${underdogs(view, g)}</div>` : ""}
    <details><summary>Matchup details &amp; head-to-head</summary>
      ${line(term("Elo rating", "elo"), r => r.elo.toFixed(1))}
      ${line(term("Strength of schedule", "sos"), r => percent(r.sos))}
      ${soccer ? line(term("Elo expectation", "expectation"), r => percent(r === a ? 1 - g.expected : g.expected)) : ""}
      <p>Home expectation = 1 ÷ (1 + 10<sup>((away Elo − home Elo) ÷ 400)</sup>).
      ${soccer ? "Each team’s win estimate subtracts half the estimated draw chance from its expectation." : ""}</p>
      ${prior.map(game => `<p>Round ${game.round} · ${scoreLine(view, game)}</p>`).join("") || "<p>No earlier meetings this season.</p>"}
    </details>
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
  return `${first ? awayRecap(view) : ""}<section class="gd-intro">
    <div><h3>${first ? "Pick one underdog you believe will win this round." : esc(view.formula.name) + " · Predictions locked"}</h3>
    <p>${first ? "When the experts disagree, you can pick either team." : "Each system picks its higher-ranked team. Equal ranks mean no pick."}</p></div>
    <span>Round ${games[0].round} · <b class="cp-up">✓</b> Predicted winner</span></section>
    <div class="gd-pair">${games.map(g => matchup(view, g, custom)).join("")}</div>
    ${custom ? `<details class="cp-panel gd-fold"><summary>Locked formula &amp; calculations</summary>
      ${lockedRankings(view, snapshot, view.formula)}</details>` : ""}
    ${lineup(view)}
    ${simulationCard(view.stage, {
      kicker: "Week 6 · Round " + games[0].round, roster: view.roster, starterIds: view.starterIds,
      preview: view.preview || { teams: view.poll.teams, fixtures: games },
      review: view.review, blocked: view.blocked, readOnly: view.readOnly,
      title: first ? view.upsetId ? "Your pick · " + team(view, view.upsetId).name : "Select one underdog above" : "Ready to play?",
      note: view.dirty ? "<p class=\"sim-alert\">Unsaved changes</p>" : "",
      action: saveButton(view, "draft", "Save draft", !view.dirty) +
        saveButton(view, "simulate", "Simulate Round", first && !view.upsetId)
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
function resultsByGame(view, score, formula, showBox = true) {
  const keys = systems(formula);
  return `<div class="gd-finals">${score.games.map(g => {
    const correct = keys.filter(key => g.winnerId && g.picks[key] === g.winnerId);
    const caught = g.disagree && g.winnerId && correct.length;
    return `<section>
      <p class="cp-tag">${g.disagree ? '<span class="cp-diff">Split picks</span>' : "Final"}${g.winnerId ? "" : " · Draw"}</p>
      <h4>${scoreLine(view, g)}${/volleyball$/.test(view.poll.sportKey) ? " · Sets" : ""}</h4>
      ${showBox && view.poll.games?.some(game => game.id === g.id) ? `<button class="cp-link" type="button" data-season-game="${esc(g.id)}">Box score →</button>` : ""}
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
function finalCards(view, entry) {
  const { before, after, score, formula } = entry;
  const sport = before.sportKey, soccer = /soccer$/.test(sport);
  const sorted = [...score.games].sort((a, b) => Number(own(b)) - Number(own(a)));
  return `<div class="gd-finals">${sorted.map(g => {
    const pick = teamsIn(g).includes(entry.upsetId) && entry.upsetId;
    const upset = systems(false).filter(k => g.winnerId && g.picks[k] && g.picks[k] !== g.winnerId);
    const final = id => `<div class="gd-team-final${id === g.winnerId ? " gd-winner" : ""}">
      ${logo(view, id)}<strong>${name(view, id)}${id === pick ? ' <small class="cp-diff">Your pick</small>' : ""}</strong>
      <span>${record(row(after.teams, id), soccer)}</span><b>${id === g.homeId ? g.homeScore : g.awayScore}</b></div>`;
    return `<section${own(g) ? ' class="gd-own-game"' : ""}>
      <p class="cp-tag">${own(g) ? "Your matchup" : "Around the league"} · Final${!g.winnerId ? " · Draw" : /volleyball$/.test(sport) ? " · Sets" : ""}
        ${view.poll.games?.some(game => game.id === g.id) ? `<button class="cp-link" type="button" data-season-game="${esc(g.id)}">Box score →</button>` : ""}</p>
      ${teamsIn(g).map(final).join("")}
      ${upset.length ? `<p class="cp-diff">${upset.map(k => systemName(k)).join(" and ")} upset</p>` : ""}
      ${formula ? systems(true).map(k => {
        const id = g.picks[k], scored = g.winnerId && id, hit = id === g.winnerId;
        return `<div class="gd-call"><span>${systemTerm(k, formula, sport)}</span>
          <b>${id ? name(view, id) : "No pick"}</b><small class="${!scored ? "" : hit ? "cp-up" : "cp-down"}">${!scored ? "Skipped" : hit ? "✓ Correct" : "Missed"}</small></div>`;
      }).join("") : changes(view, entry, g, pick || (own(g) ? "student" : g.winnerId || g.awayId))}
    </section>`;
  }).join("")}</div>`;
}

function changes(view, entry, g, focus) {
  const { before, after } = entry;
  const [rematch] = ranking.predict(after, [{ ...g, round: after.throughRound + 1 }], null);
  const sport = before.sportKey;
  function table(id) {
    const a = row(before.teams, id), b = row(after.teams, id);
    const odds = id === g.homeId ? "homeWin" : "awayWin";
    const fields = [
      ["Coaches Poll", "poll", rank(a.pollRank), rank(b.pollRank)],
      ["Elo rank", "eloRank", rank(a.eloRank), rank(b.eloRank)],
      ["Elo rating", "elo", a.elo.toFixed(1), b.elo.toFixed(1)],
      ["Win estimate", "eloWin", percent(g[odds]), percent(rematch[odds])]
    ];
    return `<table class="gd-delta"><thead><tr><th>${name(view, id)}</th><th>Before</th><th>After</th></tr></thead>
      <tbody>${fields.map(([label, key, from, to]) =>
        `<tr><th scope="row">${statTerm(label, key, sport)}</th><td>${from}</td><td${to !== from ? ' class="gd-moved"' : ""}>${to}</td></tr>`).join("")}</tbody></table>`;
  }
  const other = teamsIn(g).find(id => id !== focus);
  return `${table(focus)}<details><summary>${name(view, other)} · Before &amp; after</summary>${table(other)}</details>`;
}

function firstResults(view) {
  const first = view.day.history[0], pick = first.upsetId;
  const g = first.score.games.find(game => teamsIn(game).includes(pick));
  const outcome = !g.winnerId ? "Draw · no win" : g.winnerId === pick ? "You called the upset!" : "Pick missed";
  return `<section class="cp-panel gd-results" tabindex="-1">
    <p class="cp-tag">Round ${first.round} · Final scores</p>
    <div class="cp-line"><h3>${outcome}</h3><strong class="cp-diff">Your upset pick · ${name(view, pick)}</strong></div>
    ${finalCards(view, first)}
    <p class="gd-hint">Win estimates compare the pregame odds with a hypothetical rematch using the new Elo ratings.</p>
    <div class="cp-actions"><button type="button" data-day-build class="cp-primary"${disabled(view.blocked)}>${view.readOnly ? "View Ranking Lab" : "Build My Ranking System"} →</button></div>
  </section>`;
}

function results(view) {
  // The coached game has its own review. Keep the two managed rounds distinct.
  const entry = view.day.history[1], { score, formula } = entry;
  const { totals, winners } = ranking.compare([score]);
  const same = score.games.every(g => g.picks.custom && g.picks.custom === g.picks.poll && g.picks.poll === g.picks.elo);
  const title = !winners.length ? "No shared decisions" : winners.length > 1 ?
    `Tie · ${winners.map(k => esc(systemName(k, formula))).join(" / ")}` : `${esc(systemName(winners[0], formula))} wins this round`;
  return `<section class="cp-panel gd-results">
    <p class="cp-tag">Final results · Round ${entry.round} · Predictions saved before play</p>
    <h3>${title}</h3>
    <div class="gd-tally">${["custom", "poll", "elo"].map(k =>
      `<div>${systemTerm(k, formula, view.poll.sportKey)}<strong>${totals[k].attempts ? totals[k].correct + "/" + totals[k].attempts : "—"}</strong></div>`).join("")}</div>
    <p>${same ? "All three systems made the same picks. " : ""}Only decisive games with three picks count. Draws and tied rankings are excluded. One round is a small sample.</p>
    ${finalCards(view, entry)}
    <details><summary>My personal upset pick · Round ${view.day.history[0].round}</summary>${upsetResult(view, view.day.history[0])}</details>
    <div class="cp-actions"><button type="button" data-day-poll${disabled(view.blocked)}>See published poll →</button>
      ${historyLink(view)}${view.coachAvailable && !view.readOnly ? `<button type="button" data-route="coach" class="cp-primary">Week 7 · Coaching →</button>` : ""}</div>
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
  const baseline = ranking.rank(snapshot, { ...ranking.defaults(snapshot.sportKey), cap: view.formula.cap });
  return { rows, baseline, trial, upcoming: ranking.predict(snapshot, view.day.predictions, view.formula) };
}
function liveSummary(view, model) {
  if (!model) return "Raise at least one weight above zero to compare rankings.";
  return `Your team ${rank(row(model.rows, "student").rank)} · Preview picks · ${model.upcoming.map(g => g.picks.custom ? name(view, g.picks.custom) : "No pick").join(" / ")}`;
}

// Find a close contest with competing signals. This choice is local to the
// preview and never becomes part of a forecast or a save request.
export function matchupPair(snapshot, initial) {
  const formula = ranking.valid(initial, snapshot.sportKey) ? initial : ranking.defaults(snapshot.sportKey);
  const rows = ranking.rank(snapshot, formula);
  const variants = factors.flatMap(key => [-25, -10, 10, 25].map(delta =>
    ({ ...formula, [key]: Math.min(100, Math.max(0, formula[key] + delta)) })))
    .filter(f => ranking.valid(f, snapshot.sportKey)).map(f => ranking.rank(snapshot, f));
  let best = null;
  for (const [i, a] of rows.entries()) for (const b of rows.slice(i + 1)) {
    const flip = a.rank !== b.rank && variants.some(v => row(v, b.teamId).rank < row(v, a.teamId).rank);
    const split = factors.some(k => b.normalized[k] > a.normalized[k]) && factors.some(k => a.normalized[k] > b.normalized[k]);
    const priority = (flip ? 2 : split ? 1 : 0) * 101 - (a.score - b.score);
    if (!best || priority > best.priority) best = { priority, pair: [a.teamId, b.teamId] };
  }
  return best.pair;
}
function previewCalls(view, games, hypothetical = false) {
  const sport = view.day.snapshot.sportKey;
  const label = key => systemTerm(key, key === "custom" ? { name: "Your system" } : null, sport);
  return `<div class="gd-predictions${hypothetical ? " gd-hypothetical" : ""}">
    <div class="gd-pred-head">${hypothetical ? "" : "<span>Matchup</span>"}${systems(true).map(k => `<span>${label(k)}</span>`).join("")}</div>
    ${games.map(g => `<div class="gd-pred-row">${hypothetical ? "" :
      `<div class="gd-opponents">${teamsIn(g).map(id => `<span>${logo(view, id)}${name(view, id)}</span>`).join("<i>at</i>")}</div>`}
      ${systems(true).map(k => {
        const id = g.picks[k];
        return `<div class="gd-choice"${k === "custom" ? ` data-day-call="${esc(g.id)}" data-winner="${esc(id || "")}"` : ""}>
          <small>${label(k)}</small><strong>${id ? logo(view, id) + name(view, id) : "No pick"}</strong></div>`;
      }).join("")}</div>`).join("")}
  </div>`;
}
function experiment(view, model) {
  const [awayId, homeId] = view.pair;
  const { snapshot } = view.day;
  const games = ranking.predict(snapshot, [{ id: "trial", awayId, homeId, round: snapshot.throughRound + 1 }], model && view.formula);
  return `<div class="gd-duel">${view.pair.map(id => {
    const r = row(snapshot.teams, id);
    return `<div>${logo(view, id)}<strong>${name(view, id)}</strong>
      <small>${record(r, /soccer$/.test(snapshot.sportKey))} · Poll ${rank(r.pollRank)} · Elo ${rank(r.eloRank)} · Yours ${model ? rank(row(model.rows, id).rank) : "—"}</small></div>`;
  }).join("")}</div>${previewCalls(view, games, true)}`;
}
function whatIf(view, model) {
  const selector = i => `<select aria-label="Team ${i + 1}" data-day-team="${i}"${disabled(view.blocked || view.readOnly)}>
    ${view.poll.teams.map(t => `<option value="${esc(t.id)}"${view.pair[i] === t.id ? " selected" : ""}>${esc(t.name)}</option>`).join("")}</select>`;
  return `<section class="gd-what">
    <div class="cp-line"><h3>What if they played tonight?</h3><span>Hypothetical only</span></div>
    <div class="gd-versus">${selector(0)}<b>vs.</b>${selector(1)}</div>
    <div data-day-experiment>${experiment(view, model)}</div>
  </section>`;
}
function rankBoard(view, model, title = "Live rankings") {
  if (!model) return '<p class="cp-diff">No teams ranked</p>';
  const { rows, baseline } = model, sport = view.poll.sportKey;
  return `<div class="cp-line"><h4>${title}</h4><span>Change vs. equal weights · ${statTerm("Score / 100", "weightedScore", sport)}</span></div>
    ${rows.map(r => `<details class="gd-rank${r.teamId === "student" ? " gd-mine" : ""}" data-day-rank="${esc(r.teamId)}"${view.details?.includes(r.teamId) ? " open" : ""}>
      <summary><span>${rank(r.rank)}</span><span>${logo(view, r.teamId)}
        <b>${name(view, r.teamId)}${r.teamId === "student" ? ' <span class="cp-own">You</span>' : ""}</b>${formulaBar(r)}</span>
        <span>${move(row(baseline, r.teamId).rank - r.rank)}</span><strong>${r.score.toFixed(1)}</strong></summary>
      <p>Poll ${rank(r.pollRank)} · Elo ${rank(r.eloRank)}</p>
      <div class="gd-breakdown"><div><span></span>Factor<span>${statTerm("Raw", "rawFactor", sport)}</span><span>${statTerm("Scaled", "scaledFactor", sport)}</span><span>${statTerm("Points", "factorPoints", sport)}</span></div>${breakdown(r, sport)}</div>
      <p>Game margins · ${r.margins.map(n => n > 0 ? "+" + n : n).join(", ")} ${ranking.limits(sport).unit}</p>
    </details>`).join("")}`;
}
function mathDetails(sport) {
  return `<details class="gd-math"><summary>How the scores work</summary>
    <p>Clip each win and loss at the margin cap before averaging. A loss is negative and a draw adds zero.
    ${/soccer$/.test(sport) ? "A draw counts as half a win in the winning percentage." : ""}
    Schedule strength pools opponents’ records excluding games against that team.</p>
    <p>Each factor scales from 0 to 100 using (value − league minimum) ÷ (league maximum − league minimum) × 100.
    If all teams tie or a value is missing, use 50.</p>
    <p>Multiply each scaled value by its share of the total weight, then add the points.
    Each bar shows those contributions. Equal scores share a rank. Picks use unrounded scores. Open a team for its calculation.</p>
  </details>`;
}
function lockedRankings(view, snapshot, formula) {
  return `${formulaSummary(formula, snapshot.sportKey)}
    <div class="gd-board">${rankBoard(view, { rows: ranking.rank(snapshot, formula),
      baseline: ranking.rank(snapshot, { ...ranking.defaults(snapshot.sportKey), cap: formula.cap }) }, "Round " + snapshot.throughRound + " rankings")}</div>
    ${mathDetails(snapshot.sportKey)}`;
}

function replay(view, model) {
  if (!model) return "";
  const { before, round } = view.day.history[0];
  return `<p class="cp-tag">Retrospective test · Round ${round}</p><h3>Would you have called it?</h3>
    <p>Move the sliders to test the same games again. Every pick uses only information through round ${before.throughRound}. Your trial picks stay out of season accuracy.</p>
    ${totalsPanel(model.trial.totals, view.formula, view.poll.sportKey)}
    ${resultsByGame(view, model.trial, view.formula, false)}
    ${predictionRules(view.poll.sportKey)}`;
}
function share(view, key) {
  const sum = factors.reduce((n, k) => n + view.formula[k], 0);
  return `${view.formula[key]} · ${sum ? percent(view.formula[key] / sum) : "—"}`;
}
function slider(view, key) {
  const sport = view.day.snapshot.sportKey, limit = ranking.limits(sport);
  const value = view.formula[key], cap = key === "cap";
  const title = key === "margin" ? `${limit.unit.slice(0, -1)} differential`.replace(/^./, c => c.toUpperCase()) : metrics[key] || "Margin cap";
  return `<div class="gd-slider"><span><i class="gd-chip gd-${key}"></i>${statTerm(title, key, sport)}
    <b data-day-value="${key}">${cap ? units(sport, value) : share(view, key)}</b></span>
    <input type="range" min="${cap ? 1 : 0}" max="${cap ? limit.max : 100}" step="1" value="${value}" data-day-weight="${key}" aria-label="${title}"${disabled(view.blocked || view.readOnly)}></div>`;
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
  const check = canSave(view), model = labModel(view);
  const { snapshot } = view.day;
  view.pair ||= matchupPair(snapshot, view.formula);
  return `<section class="cp-panel gd-lab" tabindex="-1">
    <div class="cp-line"><h3>Ranking Lab</h3>
      ${view.readOnly ? "" : `<button type="button" class="cp-link" data-day-reset${disabled(view.blocked)}>Reset weights &amp; cap</button>`}</div>
    <div class="gd-live${model ? " sr-only" : ""}" role="status" data-day-live>${liveSummary(view, model)}</div>
    <div class="gd-tools">
      <div class="gd-inputs"><div class="cp-line"><h4>Set the weights</h4>
        <span>${statTerm("Weight", "factorWeight", snapshot.sportKey)} · % of total</span></div>
        ${factors.map(k => slider(view, k)).join("")}
        <details><summary>Advanced · margin cap</summary>${slider(view, "cap")}</details>
      </div>
      <div class="gd-board" data-day-board>${rankBoard(view, model)}</div>
    </div>
    <div class="gd-upcoming"><div class="cp-line"><h4>Upcoming predictions</h4><span>Round ${snapshot.throughRound + 1} · Preview</span></div>
      <div data-day-preview>${previewCalls(view, model?.upcoming || view.day.predictions)}</div></div>
    ${whatIf(view, model)}
    ${mathDetails(snapshot.sportKey)}
    <details><summary>Retrospective test · Round ${view.day.history[0].round}</summary><div data-day-replay>${replay(view, model)}</div></details>
  </section>
  <section class="cp-panel gd-lock">
    <div><h3>Name your system</h3>
      <p>Locking saves your formula and its upcoming picks permanently. You can still change starters.</p></div>
    <label>Ranking system name
      <input type="text" maxlength="40" data-day-name placeholder="The Woods Index" autocomplete="off" value="${esc(view.formula.name)}"${disabled(view.blocked || view.readOnly)}>
      <small>Use a fictional name, 2–40 letters with spaces or simple punctuation.</small></label>
    <div class="cp-actions"><span class="cp-diff" data-day-notice role="status">${check.notice}</span>
      ${saveButton(view, "draft", "Save draft", !check.draft)}${saveButton(view, "lock", "Lock In My Rankings →", !check.lock)}</div>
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
      <div class="cp-row cp-hd"><span>${statTerm("Elo rank / Team", "eloRank", snapshot.sportKey)}</span>${Object.keys(labels).map(key => `<span>${term(key)}</span>`).join("")}</div>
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
  return `<section class="cp-panel"><p class="cp-tag">Season accuracy · ${formula ? "Shared " : ""}advance predictions only</p><h3>Ranking comparison</h3>
    ${totalsPanel(formula ? ranking.compare(entries).totals : ranking.aggregate(entries), formula, view.poll.sportKey)}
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
    ${totalsPanel(selected.formula ? ranking.compare([selected.score]).totals : selected.score.totals, selected.formula, view.poll.sportKey)}
    ${resultsByGame(view, selected.score, selected.formula)}
    ${expectation(view, selected)}
    ${selected.formula ? `<details><summary>Original formula &amp; pregame inputs</summary>${lockedRankings(view, selected.before, selected.formula)}</details>` : ""}
    <details><summary>Rankings before play</summary>${rankingTable(view, selected.before, selected.formula)}</details>
    </section>` : ""}
  <div class="cp-actions">${historyLink(view)}</div>`;
}

export function renderGameDay(league, view = {}, { section, completedWeeks, review, coachAvailable = false, readOnly = false, blocked = false, busy = false } = {}) {
  const day = league.gameDay;
  if (!day || !league.poll) return "";
  const { stage, snapshot } = day;
  if (view.stage !== stage) {
    view.starterIds = day.starterIds.slice();
    view.upsetId = day.upsetId;
    view.formula = { ...(day.formula || ranking.defaults(snapshot.sportKey)) };
    view.labOpen = !!day.formula;
    view.pair = null;
    view.lineupOpen = false;
    view.dirty = false;
  }
  Object.assign(view, { day, stage, preview: league.simulation, review, poll: league.poll, roster: league.roster,
    slots: league.lineupConfig?.slots, readOnly, blocked: blocked || busy, coachAvailable });
  if (section === "custom" && stage === "lab") view.labOpen = true;
  if (section) {
    view.tab = section === "comparison" ? "history" : section === "elo" ? "elo" :
      section === "custom" && stage !== "lab" ? "custom" : "work";
  }
  const status = renderWeekStatus(6, { completedWeeks, confirmed: stage === "complete",
    draft: !["prepare", "first"].includes(stage) || !!day.upsetId,
    detail: "Your formula and advance picks are locked. Revisit My Rankings as the season continues. " +
      (coachAvailable ? "Week 7 coaching is available on Game Day." : "Check Team Home for the next assignment."),
    nextStep: { first: "Your saved upset pick can change until you simulate.",
      lab: day.formula ? "Draft saved. You can change the formula until you lock it." : "Your first round is final.",
      second: "Predictions saved. You can still adjust your lineup.",
      results: "Both rounds are saved. Refresh to load your current progress.",
      ballot: "Both rounds are saved. Refresh to load your current progress." }[stage] });
  function content() {
    if (view.tab === "history") return history(view);
    if (view.tab === "elo") return rankingTable(view, snapshot, null);
    if (view.tab === "custom" && day.formula && ["second", "results", "ballot", "complete"].includes(stage)) {
      return `<section class="cp-panel"><h3>My rankings</h3>${lockedRankings(view, snapshot, day.formula)}
        <div class="cp-actions">${historyLink(view)}</div></section>`;
    }
    if (stage === "lab") return view.labOpen ? lab(view) : firstResults(view);
    if (stage === "prepare") return renderMatchupStart(view);
    if (stage === "first" || stage === "second") return gameDay(view);
    return results(view);
  }
  return `<main class="management-main coaches-poll game-day">
    ${status}
    <header class="cp-header"><div class="cp-mast">${aspnMark()}<h2>Can You Beat the Experts?</h2>
      <span>${readOnly ? "Read-only preview · " : ""}Week 6 · How Much Is an Upset Worth?</span></div>
      ${view.tab && view.tab !== "work" ? `<div class="gd-menu">${historyLink(view)}</div>` : progress(view)}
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
  const motion = globalThis.matchMedia?.("(prefers-reduced-motion: no-preference)").matches;
  const positions = new Map(), calls = new Map(), logos = new Map();
  // Reuse the approved rendered SVGs. A roster can include the same mascot
  // twice, so the cache key includes both colors.
  const badgeKey = el => [el.dataset.logoId, el.dataset.logoPrimary, el.dataset.logoSecondary].join("|");
  for (const el of area.querySelectorAll("[data-logo-id]")) if (el.innerHTML) logos.set(badgeKey(el), el.innerHTML);
  for (const el of area.querySelectorAll("[data-day-call]")) calls.set(el.dataset.dayCall, el.dataset.winner);
  if (motion) for (const el of board.querySelectorAll("[data-day-rank]")) positions.set(el.dataset.dayRank, el.getBoundingClientRect().top);
  const model = labModel(view), live = area.querySelector("[data-day-live]");
  view.details = [...board.querySelectorAll("[data-day-rank][open]")].map(el => el.dataset.dayRank);
  live.innerHTML = liveSummary(view, model);
  live.classList?.toggle("sr-only", !!model);
  board.innerHTML = rankBoard(view, model);
  area.querySelector("[data-day-preview]").innerHTML = previewCalls(view, model?.upcoming || view.day.predictions);
  area.querySelector("[data-day-experiment]").innerHTML = experiment(view, model);
  area.querySelector("[data-day-replay]").innerHTML = replay(view, model);
  for (const el of area.querySelectorAll("[data-logo-id]")) {
    if (el.innerHTML) continue;
    const cached = logos.get(badgeKey(el));
    if (cached) el.innerHTML = cached;
    else renderLogo(el.dataset.logoId, { primaryColor: el.dataset.logoPrimary, secondaryColor: el.dataset.logoSecondary })
      .then(svg => { if (el.isConnected) el.innerHTML = svg; }).catch(() => {});
  }
  if (positions.size) for (const el of board.querySelectorAll("[data-day-rank]")) {
    const dy = positions.get(el.dataset.dayRank) - el.getBoundingClientRect().top;
    if (dy) el.animate?.([{ transform: `translateY(${dy}px)`, backgroundColor: "#326080" }, { transform: "none" }],
      { duration: 240, easing: "ease-out" });
  }
  if (motion) for (const el of area.querySelectorAll("[data-day-call]")) {
    if (calls.get(el.dataset.dayCall) !== el.dataset.winner) el.animate?.(
      [{ backgroundColor: "#37664e" }, { backgroundColor: "#193958" }], { duration: 600, easing: "ease-out" });
  }
  for (const k of factors) area.querySelector(`[data-day-value="${k}"]`).textContent = share(view, k);
  const status = canSave(view);
  area.querySelector("[data-day-notice]").textContent = status.notice;
  for (const key of ["draft", "lock"]) area.querySelector(`[data-day-save="${key}"]`).disabled = !status[key];
}

export function bindGameDay(root, view, render, { save, openPoll, selectTab } = {}) {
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
  on("[data-day-build]", "click", () => {
    if (view.blocked) return;
    view.labOpen = true;
    render();
    root.querySelector(".gd-lab")?.focus?.({ preventScroll: true });
    root.querySelector(".game-day")?.scrollIntoView?.({ block: "start" });
  });
  if (openPoll) on("[data-day-poll]", "click", openPoll);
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
  on("[data-day-team]", "change", el => {
    const index = Number(el.dataset.dayTeam), other = 1 - index;
    if (el.value === view.pair[other]) {
      view.pair[other] = view.pair[index];
      area.querySelector('[data-day-team="' + other + '"]').value = view.pair[other];
    }
    view.pair[index] = el.value;
    redrawLab(area, view);
  });
  on("[data-day-weight]", "input", el => {
    const key = el.dataset.dayWeight;
    view.formula[key] = Number(el.value);
    view.dirty = true;
    if (key === "cap") area.querySelector('[data-day-value="cap"]').textContent = units(view.day.snapshot.sportKey, Number(el.value));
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
