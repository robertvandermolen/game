import { statTerm } from "./stat-help.js?v=20261225-experts";
import { simulationCard } from "./simulation.js?v=20261225-experts";
import { escapeText as esc } from "./athletic-type.js?v=20261221-week2";
import { aspnMark } from "./broadcast.js?v=20261225-experts";
import { renderWeekStatus } from "./week-status.js?v=20261224-completion";
import { sportFamily, sportLabel } from "./catalog.js?v=20261221-week2";
import { bindBroadcast, broadcast, box, probabilityChart, likelihood, player, percent, breakdown } from "./coach-broadcast.js?v=20261225-experts";

const logo = t => `<span class="c7-mark" data-logo-id="${esc(t.logoId)}" data-logo-primary="${esc(t.primaryColor)}" data-logo-secondary="${esc(t.secondaryColor)}"></span>`;
const button = (step, label, blocked) => `<button type="button" data-coach-save="${step}"${blocked ? " disabled" : ""}>${label}</button>`;
const line = (label, value) => `<div><dt>${statTerm(label, ({
  Record:"record", Elo:"elo", "Win chance before the call":"chance", "Expected after your choice":"forecast",
  "After the actual play":"chance", "Draw chance · before / forecast / after":"forecast"
})[label] || (label.startsWith("Coaches Poll ") ? "poll" : ""))}</dt><dd>${esc(value)}</dd></div>`;

function header(c, title) {
  return `<div class="c7-intro"><div><b class="c7-kicker">Week 7 · Do You Play It Safe?</b>
    <h2>${esc(title)}</h2></div><span>${esc(sportLabel(c.sportKey))} · Round ${c.round} · ${esc(c.date)}</span></div>`;
}

function planCopy(c, ids) {
  if (!c.plan) return "";
  const {starterId, reserveId, direction} = c.plan;
  const kept = ids.includes(starterId) && !ids.includes(reserveId);
  const starter = player(c, 0, starterId).name, reserve = player(c, 0, reserveId).name;
  return kept ? `Confirmed plan active · ${starter} starts. You’ve set ${{more:"more", same:"the same", less:"less"}[direction]} playing time for ${reserve}.`
    : `A change in roles pauses your confirmed plan. It applies when ${starter} starts and ${reserve} is a reserve.`;
}

function pregame(c, view, { blocked, readOnly, preview, review }) {
  const ids = view.starters || c.starterIds;
  return `${header(c,"Pregame scouting")}
    <section class="c7-scout">
      ${c.teams.map((t,i) => `<article><div class="c7-club">${logo(t)}
        <div><b class="c7-kicker">${c.home === i ? "Home" : "Away"}${i ? "" : " · Your team"}</b>
        <h3>${esc(t.name)}</h3></div></div>
        <dl>${line("Record", [t.wins,t.losses,...(sportFamily(c.sportKey) === "soccer" ? [t.draws] : [])].join("–"))}
          ${line("Last five · newest on right", t.form)}${line("Coaches Poll " + c.pollNumber,"No. " + t.pollRank)}
          ${line("Elo", Math.round(t.elo) + " · No. " + t.eloRank)}${line(c.rankingName, "No. " + t.customRank)}
          ${line("Relative strength",t.strength)}${line("Relative weakness",t.weakness)}</dl>
        </article>`).join("")}
      <div class="c7-outlook">${aspnMark()}<div><b>${statTerm("Pregame estimate", "chance")}</b>
        <strong>${likelihood(c, c.win, c.draw)}</strong></div>
        <p>Based on Elo ratings before this round${c.draw ? " and the league’s draw rate" : ""}. This small sample leaves room for surprises.</p></div>
    </section>
    <section class="c7-paper"><h3>Starting lineup</h3>
      <p>Pick eligible players for this game. Your Week 2 lineup stays on file.</p>
      <div class="c7-lineup">${c.slots.map((slot,i) =>
        `<label>${esc(slot.positionLabel)}<select data-c7-slot="${i}"${readOnly || blocked ? " disabled" : ""}>
          ${slot.eligibleIds.map(id => {
            const p = player(c,0,id);
            return `<option value="${esc(id)}"${ids[i] === id ? " selected" : ids.includes(id) ? " disabled" : ""}>#${esc(p.number)} ${esc(p.name)}</option>`;
          }).join("")}</select></label>`).join("")}
      </div>
      ${simulationCard("coach", {
        kicker: "Week 7 · Interactive broadcast", preview, review, blocked, readOnly,
        planText: planCopy(c, ids),
        note: `<p>Allow 10–15 minutes. Starting the game commits the lineup and plan for this game.</p>
          <p data-c7-note>${view.starters ? "Unsaved lineup changes." : "Using your saved lineup."}</p>`,
        action: button("draft", "Save lineup", blocked) + button("start", "Start Game →", blocked)
      })}
    </section>`;
}

const points = delta => (delta > 0 ? "+" : "") + Number((delta * 100).toFixed(2)) + " percentage points";

function card(c, call, i) {
  const e = call.event, chosen = call.options.find(o => o.id === call.selection);
  const mark = c.review?.defend === i ? " · Defend" : c.review?.reconsider === i ? " · Reconsider" : "";
  return `<article class="c7-paper c7-call-card"><b class="c7-kicker">Call ${i+1}${mark} · ${esc(e.period)} · ${esc(e.clock)} · ${e.scoreBefore.join("–")}</b>
    <h3>${esc(call.title)}</h3><p>${esc(call.situation)} ${esc(call.contextLabel)} · ${esc(call.contextValue)}</p>
    <p><strong>${esc(chosen.label)}</strong> · ${esc(call.outcome)}</p>
    <dl>${line("Win chance before the call",percent(call.win,2))}
    ${line("Expected after your choice",percent(chosen.win,2) + " (" + points(chosen.win - call.win) + ")")}
    ${line("After the actual play",percent(call.afterWin,2) + " (" + points(call.afterWin - call.win) + ")")}
    ${sportFamily(c.sportKey) === "soccer" ? line("Draw chance · before / forecast / after", [call.draw, chosen.draw, call.afterDraw].map(x => percent(x,2)).join(" / ")) : ""}</dl>
    <details><summary>Compare all options and calculations</summary>${breakdown(c, call, true)}</details>
    <button type="button" data-c7-replay="${call.eventIndex}">Replay call ${i + 1}</button></article>`;
}

function review(c, view, { blocked, readOnly, inspect }) {
  const {game:g} = c, final = g.finished;
  const picks = c.review || view.picks || {};
  const disabled = blocked || !validPicks(picks,g.calls.length);
  const choose = (key,label) => `<label>${label}
    <select data-c7-pick="${key}"${blocked ? " disabled" : ""}><option value="">Choose a call</option>
    ${g.calls.map((call,i) => `<option value="${i}"${picks[key] === i ? " selected" : ""}>${i+1} · ${esc(call.title)}</option>`).join("")}</select></label>`;
  const [us, them] = g.score;
  const outcome = us > them ? "Win" : us < them ? "Loss" : "Draw";
  const team = c.teams[0];
  const record = [team.wins + Number(us > them), team.losses + Number(us < them)];
  if (sportFamily(c.sportKey) === "soccer") record.push(team.draws + Number(us === them));
  return `${header(c,final ? "Coaching Review" : "Saved coaching decisions")}
    <section class="c7-paper">
      <div class="c7-final"><strong>${logo(c.teams[0])} ${esc(c.teams[0].nickname)}</strong>
      <div><b class="c7-kicker">${final ? "Final" : "At checkpoint"}${sportFamily(c.sportKey) === "volleyball" ? " · Sets" : ""}</b>
      <h2>${g.score.join(" – ")}</h2></div><strong>${esc(c.teams[1].nickname)} ${logo(c.teams[1])}</strong></div>
      ${final && ["review","complete"].includes(c.stage) ? `<p class="c7-consequence">${outcome} · ${statTerm("Record", "record", c.sportKey)} ${record.join("–")}
        · ${statTerm("Pregame win chance", "eloWin", c.sportKey)} ${percent(c.win)}</p>` : ""}
      ${probabilityChart(c,g.events.length)}
      <details><summary>Player and team statistics</summary>${box(c,g.events.length)}</details>
      <button type="button" data-c7-replay="0">Watch recorded plays</button>
      ${inspect && !c.review ? `<p>${g.calls.length} calls committed · ${c.stage === "finish" ? "Awaiting final score confirmation" : c.stage === "review" ? "Review pending" : "Awaiting the next call"}</p>` : ""}
    </section>
    <p class="c7-guide">The forecast weighs every possible outcome. The actual change follows the one play that happened. Would you make the same choice with only the information you had then?</p>
    ${g.calls.map((call,i) => card(c,call,i)).join("")}
    ${c.review ? `<section class="c7-paper"><h3>Saved for Week 8</h3>
      <p>Defend call ${c.review.defend+1} · Reconsider call ${c.review.reconsider+1}</p></section>` : readOnly ? "" :
      `<section class="c7-paper"><h3>For the Week 8 Board Meeting</h3>
      <p>Select two different calls. You’ll explain your thinking in class. These choices are final once saved.</p>
      <div class="c7-lineup">${choose("defend","A call to defend")}${choose("reconsider","A call to reconsider")}</div>
      <div class="c7-end"><span role="status" data-c7-choice></span>${button("review","Save Coaching Review",disabled)}</div></section>`}
    `;
}

export function validPicks(picks, n) {
  return picks.defend !== picks.reconsider && [picks.defend,picks.reconsider].every(i => Number.isInteger(i) && i >= 0 && i < n);
}

export function renderCoach(c, view = {}, options = {}) {
  const {completedWeeks, readOnly, inspect} = options;
  const status = renderWeekStatus(7,{ completedWeeks, confirmed: !!c.review, draft: !!c.game,
    detail: "Your calls and review are final. Replay any recorded play and revisit your choices for Week 8.",
    nextStep: c.stage === "review" ? "The score is final. Save one call to defend and another to reconsider." :
      "Committed calls are saved. Return here to resume at the last checkpoint." });
  const showGame = view.replay != null || (!inspect && ["call","finish"].includes(c.stage));
  return `<main class="c7">${status}${readOnly ? '<p class="c7-guide">Read only · No results or decisions will be saved.</p>' : ""}
    ${showGame ? broadcast(c,view,options) : `<div class="c7-content">${c.game ? review(c,view,options) : pregame(c,view,options)}</div>`}
    </main>`;
}

export function bindCoach(root, c, view, rerender, options = {}) {
  const el = root.querySelector(".c7");
  if (!el) return;
  if (el.querySelector(".c7-stage")) return bindBroadcast(root, c, view, rerender, options);
  const {blocked, readOnly, save} = options;
  el.querySelectorAll("[data-c7-replay]").forEach(b => b.addEventListener("click", () => {
    view.replay = Number(b.dataset.c7Replay);
    delete view.cursor;
    rerender();
    root.querySelector(".c7-stage")?.scrollIntoView({block:"start"});
  }));
  if (blocked || readOnly) return;
  const lineup = el.querySelectorAll("[data-c7-slot]");
  el.querySelector("[data-review-starters]")?.addEventListener("click", () => {
    (Array.from(lineup).find(select => !select.disabled) || lineup[0])?.focus();
    el.querySelector(".c7-lineup")?.scrollIntoView?.({ block: "start" });
  });
  lineup.forEach(select => select.addEventListener("change", () => {
    view.starters = Array.from(lineup,s => s.value);
    for (const s of lineup) for (const o of s.options) o.disabled = !o.selected && view.starters.includes(o.value);
    el.querySelector("[data-c7-plan]").textContent = planCopy(c,view.starters);
    el.querySelector("[data-c7-note]").textContent = "Unsaved lineup changes.";
  }));
  el.querySelectorAll("[data-c7-pick]").forEach(select => select.addEventListener("change", () => {
    view.picks ||= {};
    view.picks[select.dataset.c7Pick] = select.value ? Number(select.value) : null;
    const ok = validPicks(view.picks,c.game.calls.length);
    el.querySelector("[data-c7-choice]").textContent = ok ? "Selections haven’t been saved." : "Choose two different calls.";
    el.querySelector('[data-coach-save="review"]').disabled = !ok;
  }));
  el.querySelectorAll("[data-coach-save]").forEach(b => b.addEventListener("click", () => {
    const step = b.dataset.coachSave;
    save({stage:c.stage,step,...(step === "review" ? view.picks : {starterIds:view.starters || c.starterIds})});
  }));
}
