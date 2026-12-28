import { escapeText as esc } from "./athletic-type.js?v=20261221-week2";

const teamGame = g => g.homeId === "student" || g.awayId === "student";
const games = n => n + (n === 1 ? " game" : " games");
const titles = {
  season: "It’s time to start your season!",
  opening: "It’s time to play your next two games!",
  nightOff: "The night off",
  first: "Ready for the first round?",
  second: "Ready for the second round?",
  coach: "Coach one game"
};

function fixturesPanel(stage, preview) {
  const { fixtures = [], teams = [] } = preview;
  const own = fixtures.filter(teamGame);
  const others = fixtures.filter(g => !teamGame(g));
  const name = id => esc(teams.find(t => t.id === id)?.name || id);
  const rows = list => `<ol>${list.map(g => `<li>
    <span>Round ${g.round}</span><b>${g.homeId === "student" ? "vs. " + name(g.awayId)
      : g.awayId === "student" ? "at " + name(g.homeId) : name(g.awayId) + " at " + name(g.homeId)}</b>
    </li>`).join("")}</ol>`;
  if (!fixtures.length) return "";
  const league = others.length ? `<details${others.length <= 2 ? " open" : ""}>
    <summary>Elsewhere in the league · ${games(others.length)}</summary>${rows(others)}</details>` : "";
  return `<aside class="sim-fixtures" aria-label="Upcoming games">
    <h4>Your team · ${games(own.length)}${stage === "nightOff" ? " · Bye" : ""}</h4>
    ${rows(own)}${league}</aside>`;
}

// Registered checkpoints use the same public schedule and plan. The host owns
// each mutation, including the interactive game's separate start and final.
export function simulationCard(stage, {
  preview = {}, roster = [], starterIds = preview.starterIds, review = {}, blocked, readOnly,
  kicker, action, note = "", className = "", planText, title = titles[stage], coachEditor, gamePlan
} = {}) {
  // Tournament opponents and seeds are visible on the bracket. Keep the
  // entire round on a single action, including from the previous results.
  if (stage === "tournament") {
    return readOnly ? "" : `<div class="sim-round" data-simulation="tournament">${note}${action}</div>`;
  }
  const link = (page, label, enabled) => enabled && !readOnly
    ? `<button type="button" data-review-before-sim data-route="${page}"${blocked ? " disabled" : ""}>${label}</button>`
    : label;
  const lineup = link("lineup", "Starting Lineup", review.lineup);
  const playingTime = link("playing-time", "Playing Time", review.playingTime);
  const managedLineup = readOnly ? "Game Day lineup" :
    `<button type="button" data-review-starters${blocked ? " disabled" : ""}>Game Day lineup</button>`;
  const managed = stage === "first" || stage === "second";
  const bye = stage === "nightOff";
  const coach = stage === "coach";
  const introduction = {
    postseason: `Your remaining games will use your confirmed ${lineup}, ${playingTime} and ${link("facility","practice",review.practiceFacility)} plans.`,
    fixture: `Review the starters and ${playingTime}. You can coach any number of plays, hand off to your staff or simulate this game.`,
    season: `Review your ${lineup} and confirm any final adjustments before playing your first five games.`,
    opening: `Review your ${lineup} and ${playingTime} decisions for games 6 and 7. Confirm any changes before you simulate.`,
    nightOff: "Your team sits out. The other teams play and the coaches vote again. Your ballot stays the same. There’s no lineup to set.",
    first: `Check your ${managedLineup} and ${playingTime} before you play. Your upset pick won’t affect the scores.`,
    second: `Review your ${managedLineup} and ${playingTime}. Your ranking system and predictions are already locked.`,
    coach: `Check your ${managedLineup} and ${playingTime}. Coach eight calls, then choose how often to take over. The other game becomes final when you post your result.`
  }[stage];
  const names = id => roster.find(p => p.id === id)?.name || "your player";
  const plan = preview.plan;
  let planCopy = "";
  if (plan) {
    const applies = (managed || stage === "fixture") && starterIds
      ? starterIds.includes(plan.starterId) && !starterIds.includes(plan.reserveId) : plan.applies;
    const share = { more: "more", same: "the same", less: "less" }[plan.direction];
    planCopy = applies
      ? `Confirmed plan · ${names(plan.starterId)} starts. Your plan calls for ${share} playing time for ${names(plan.reserveId)}.`
      : `Plan paused for this lineup. It applies when ${names(plan.starterId)} starts and ${names(plan.reserveId)} is a reserve.`;
  } else if (stage !== "season" && !bye) {
    planCopy = "Your confirmed plan applies if both players keep their roles.";
  }
  const confirmed = !managed && !coach && !bye;
  const lineupCopy = !confirmed ? "" : !starterIds?.length ? "<p><strong>Starting lineup confirmed.</strong></p>" :
    `<details class="sim-starters">
      <summary>Starting lineup confirmed · ${starterIds.length} starters</summary>
      <ul>${starterIds.map(id => {
        const player = roster.find(p => p.id === id);
        return player ? `<li><b>${esc(player.position)}</b> ${esc(player.name)}</li>` : "";
      }).join("")}</ul>
    </details>`;
  const closed = [confirmed && stage !== "fixture" && review.lineup === false && "Starting Lineup",
    !bye && stage !== "season" && review.playingTime === false && "Playing Time"].filter(Boolean);
  const unavailable = closed.length && !readOnly
    ? `<p class="sim-alert">${closed.join(" and ")} ${closed.length === 1 ? "is" : "are"} closed for changes. Your confirmed choices remain on file.</p>` : "";
  const changed = confirmed && stage !== "fixture" && review.lineupChanged
    ? "<p class=\"sim-alert\">Unsaved lineup edits won’t be used. Confirm them in Starting Lineup to use them here.</p>" : "";
  const draft = !bye && stage !== "season" && (review.timeChanged || preview.playingTimeDraft)
    ? `<p class="sim-alert">${review.timeChanged ? "Unsaved Playing Time edits." : "Playing Time draft saved."} Only your last confirmed plan applies.</p>` : "";
  if (stage === "fixture" && gamePlan) {
    return `<section class="gp-setup" data-simulation="fixture" tabindex="-1" aria-label="Game setup">
      <div><p>${esc(title)}</p>
        <details><summary>Lineup, practice &amp; schedule</summary>
          ${lineupCopy}<p>${playingTime} · ${esc(planCopy)}</p>${draft}${unavailable}${note}
          ${fixturesPanel(stage, preview)}</details>
      </div>
      ${readOnly ? "<p>Only the student can start play.</p>" : `<div class="gp-actions">${action}</div>`}
    </section>`;
  }
  if ((coach || stage === "fixture") && coachEditor) {
    const controls = readOnly ? "<p>Read-only preview. Only the student can start play.</p>" : action;
    return `<section class="sim-preview c7-ready" data-simulation="${stage}" tabindex="-1" aria-label="Game setup">
      <div class="c7-ready-bar">
        <div><h3>Starting lineup</h3>${note}
          <button type="button" data-review-starters aria-expanded="${!!coachEditor.open}" aria-controls="c7-lineup"${blocked ? " disabled" : ""}>
            ${readOnly ? "Review lineup" : "Review or edit lineup"}</button></div>
        <div><h3>Playing Time</h3><p data-c7-plan>${esc(planText || planCopy)}</p>
          ${!readOnly && review.playingTime ? link("playing-time", "Review Playing Time", true) : ""}
          ${draft}${unavailable}</div>
        <div class="c7-start">${controls}</div>
      </div>
      <div id="c7-lineup"${coachEditor.open ? "" : " hidden"}>${coachEditor.content}</div>
      <div class="c7-ready-foot"><p>Start with this lineup and plan. ${coach ? "Make eight calls, then choose how often to coach." : "Delegate from the start or take any number of calls. You can also simulate this game."}</p>
        ${preview.fixtures?.length ? `<details><summary>League schedule</summary>${fixturesPanel(stage, preview)}
          <p>${coach ? "The other game becomes final when you post your result." : "Other scheduled games through this round become final with your result."}</p></details>` : ""}</div>
    </section>`;
  }
  const outcome = stage === "postseason" ? "All remaining results become final. You’ll see the standings before picking your bracket." :
    stage === "fixture" ? "Each choice applies to this matchup only. Once play begins, the lineup and practice plan are fixed for that game." : bye || coach ? "" : managed
    ? "Simulating commits this lineup and makes both scores final."
    : "Simulate when you’re ready. These results are permanent. You can still change decisions for later games.";
  return `<section class="sim-preview ${className}" data-simulation="${stage}" tabindex="-1" aria-labelledby="sim-title">
    <div class="sim-copy">
      <p class="sim-eyebrow">${esc(kicker)}</p>
      <h2 id="sim-title">${esc(title)}</h2>
      <p>${introduction}</p>
      ${lineupCopy}${changed}
      ${coach ? `<p data-c7-plan>${esc(planText || planCopy)}</p>` : planCopy ? `<p>${esc(planCopy)}</p>` : ""}
      ${draft}${unavailable}${note}
    </div>
    ${fixturesPanel(stage, preview)}
    <div class="sim-controls">
      ${readOnly ? "<p>Read-only preview. Only the student can start play.</p>" :
        `${outcome ? `<p>${outcome}</p>` : ""}<div class="sim-actions">${action}</div>`}
    </div>
  </section>`;
}

export function openingCard(league, stage, { review, blocked, readOnly } = {}) {
  const first = stage === "season";
  const action = `<button type="button" class="management-primary cp-primary" ${first ? "data-season-start" : "data-poll-open"}${blocked ? " disabled" : ""}>
    ${first ? "Simulate First 5 Games" : "Simulate 2 Games"}</button>`;
  return `<main class="management-main sim-opening${first ? "" : " coaches-poll"}">
    ${simulationCard(stage, { preview: league.simulation, roster: league.roster, review, blocked, readOnly, action,
      kicker: first ? "Week 3 · Boom or Bust?" : "Week 5 · ASPN Coaches Poll" })}
    </main>`;
}

export function byeCard(poll, view, action, optional) {
  const preview = { teams: poll.teams, fixtures: poll.schedule.filter(g => g.round === poll.throughRound + 1) };
  return simulationCard("nightOff", { preview, readOnly: view.readOnly, action,
    kicker: optional ? "Week 5 · Day 2 · Optional" : "Week 6 · Can you beat the experts?",
    title: optional ? "The night off" : "Your team has a bye",
    note: optional ? "" : "<p>After these games, review the new matchups and pick one underdog to win.</p>",
    className: optional ? "cp-night" : "gd-bye" });
}
