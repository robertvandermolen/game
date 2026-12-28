import { isFilmRoom, filmRoom, bindFilmRoom, canReplay } from "./film-room.js?v=20261228-training";
import { statTerm } from "./stat-help.js?v=20261228-training";
import { simulationCard } from "./simulation.js?v=20261228-playoffs";
import { escapeText as esc } from "./athletic-type.js?v=20261221-week2";
import { aspnMark } from "./broadcast.js?v=20261228-training";
import { renderWeekStatus } from "./week-status.js?v=20261224-completion";
import { sportFamily, sportLabel } from "./catalog.js?v=20261221-week2";
import { bindBroadcast, broadcast, box, probabilityChart, bindProbabilityChart, likelihood, player, percent, breakdown, transcript } from "./coach-broadcast.js?v=20261228-training";

const logo = t => `<span class="c7-mark" data-logo-id="${esc(t.logoId)}" data-logo-primary="${esc(t.primaryColor)}" data-logo-secondary="${esc(t.secondaryColor)}"></span>`;
const button = (step, label, blocked) => `<button type="button" data-coach-save="${step}"${blocked ? " disabled" : ""}>${label}</button>`;

function header(c, title) {
  return `<div class="c7-intro"><div><b class="c7-kicker">${c.minimumCalls === 0 ? "Game Day · Practice Facility" : "Week 7 · Do You Play It Safe?"}</b>
    <h2>${esc(title)}</h2></div><span>${esc(sportLabel(c.sportKey))} · Round ${c.round} · ${esc(c.date)}</span></div>`;
}

function planCopy(c, ids) {
  if (!c.plan) return "No plan on file.";
  const {starterId, reserveId, direction} = c.plan;
  const kept = ids.includes(starterId) && !ids.includes(reserveId);
  const starter = player(c, 0, starterId).name, reserve = player(c, 0, reserveId).name;
  return kept ? `Confirmed plan active · ${starter} starts. You planned ${{more:"more", same:"the same", less:"less"}[direction]} playing time for ${reserve}.`
    : `A change in roles pauses your plan. It applies when ${starter} starts and ${reserve} is a reserve.`;
}

function scouting(c) {
  const row = (label, key, value) => `<tr><td>${esc(value(c.teams[0]))}</td>
    <th scope="row">${statTerm(label,key,c.sportKey)}</th><td>${esc(value(c.teams[1]))}</td></tr>`;
  const club = (t,i) => `<th scope="col" class="c7-home-team" style="--club:${esc(t.primaryColor)}">
    <div>${logo(t)}<div><b class="c7-kicker">${c.home === i ? "Home" : "Away"}${i ? "" : " · Your team"}</b>
      <h3>${esc(t.name)}</h3></div></div></th>`;
  return `<section class="c7-match">
    <table aria-label="Pregame team comparison">
      <thead><tr>${club(c.teams[0],0)}<th scope="col">${aspnMark()}<span class="sr-only">Measure</span></th>${club(c.teams[1],1)}</tr></thead>
      <tbody>
        ${row("Record", "record", t => [t.wins,t.losses,...(sportFamily(c.sportKey) === "soccer" ? [t.draws] : [])].join("–"))}
        ${row("Last five", "recentForm", t => t.form)}
        ${row("Coaches Poll", "poll", t => "No. " + t.pollRank)}
        ${row("Elo rank", "eloRank", t => "No. " + t.eloRank)}
        ${row(c.rankingName, "custom", t => "No. " + t.customRank)}
        ${row("Relative strength","scoutStrength",t => t.strength)}
        ${row("Relative weakness","scoutWeakness",t => t.weakness)}
      </tbody>
    </table>
    <div class="c7-odds">${statTerm("Your pregame win chance", "eloWin", c.sportKey)}
      <strong>${esc(likelihood(c, c.win, c.draw))}</strong></div>
    </section>`;
}

const groups = {
  football: [["Offense","QB RB WR TE OL"],["Defense","DL LB DB"],["Special Teams","K P"]],
  basketball: [["Guards","PG SG"],["Forwards","SF PF"],["Centers","C"]],
  soccer: [["Goalkeeper","GK"],["Defenders","DEF"],["Midfielders","MID"],["Forwards","FWD"]],
  volleyball: [["Setters","S"],["Hitters","OH OPP"],["Blockers","MB"],["Defensive specialists","L"]],
  baseball: [["Pitching","P"],["Catcher and infield","C IF"],["Outfield","OF"]]
};
function lineupEditor(c, view, ids, {blocked, readOnly}) {
  const family = sportFamily(c.sportKey), tabs = family === "football";
  const sections = (groups[family] || groups.baseball).map(([name, positions]) =>
    ({name, slots:c.slots.map((s,i) => i).filter(i => positions.split(" ").includes(c.slots[i].position))}))
    .filter(group => group.slots.length);
  const active = view.lineupGroup || 0;
  function field(i) {
    const slot = c.slots[i];
    const number = c.slots.slice(0,i+1).filter(s => s.position === slot.position).length;
    const repeated = c.slots.some((s,j) => j !== i && s.position === slot.position);
    return `<label>${esc(slot.positionLabel)}${repeated ? " " + number : ""}
      <select data-c7-slot="${i}"${readOnly || blocked ? " disabled" : ""}>
        ${slot.eligibleIds.map(id => {
          const p = player(c,0,id);
          return `<option value="${esc(id)}"${ids[i] === id ? " selected" : ids.includes(id) ? " disabled" : ""}>#${esc(p.number)} ${esc(p.name)}</option>`;
        }).join("")}</select></label>`;
  }
  return `${tabs ? `<div class="c7-unit-tabs" role="tablist" aria-label="Lineup units">
    ${sections.map(({name}, i) => `<button type="button" role="tab" id="c7-tab-${i}" data-c7-tab="${i}"
      aria-controls="c7-unit-${i}" aria-selected="${i === active}" tabindex="${i === active ? 0 : -1}">${name}</button>`).join("")}</div>` : ""}
    ${sections.map(({name,slots}, i) => `<div class="c7-unit"${tabs ? ` id="c7-unit-${i}" role="tabpanel" aria-labelledby="c7-tab-${i}"${i === active ? "" : " hidden"}` : ""}>
      ${tabs ? "" : `<h4>${name}</h4>`}<div class="c7-lineup">${slots.map(field).join("")}</div></div>`).join("")}
    <div class="c7-unit-foot"><p>These starters apply to this game only. Your Week 2 lineup stays on file.</p>
      ${readOnly ? "" : button("draft","Save lineup",blocked)}</div>`;
}

function lineupNote(ids, changed) {
  return `${ids.length} starters ${changed ? "· Unsaved changes" : "confirmed"}`;
}

function pregame(c, view, options) {
  const ids = view.starters || c.starterIds;
  const {blocked, readOnly, preview, review} = options;
  return `${header(c,"Pregame scouting")}${scouting(c)}
    ${c.minimumCalls === 0 ? `<div class="c7-guide">Daily practice · ${c.practiceMinutes.map((n,i)=>esc(options.drills?.[i] || "General team practice") + " " + n + " min").join(" · ")}</div>` : ""}
    ${simulationCard(c.minimumCalls === 0 ? "fixture" : "coach", {
      preview, review, blocked, readOnly, planText:planCopy(c,ids),
      coachEditor:{open:view.lineupOpen, content:lineupEditor(c,view,ids,options)},
      note:`<p data-c7-note role="status">${lineupNote(ids,!!view.starters)}</p>`,
      action:c.minimumCalls === 0 ? button("start","Play Game",blocked) + button("simulate","Simulate Game",blocked) : button("start","Start Game →",blocked)
    })}`;
}

const selected = call => call.options.find(o => o.id === call.selection);
const swing = call => call.afterWin - call.win;
const points = delta => (delta >= .00005 ? "+" : "") + Number((delta * 100).toFixed(2)) + " percentage points";

// A call index refers to the immutable personal archive, even in a sorted
// or filtered list. The event index separately locates the recorded replay.
function context(c, call) {
  const e = call.event, f = sportFamily(c.sportKey);
  const [us, them] = e.scoreBefore;
  const lead = us === them ? "Tied" : (us > them ? "Up " : "Down ") + Math.abs(us - them);
  const score = e.scoreBefore.join("–");
  const period = Number(e.period.match(/\d+/)?.[0]);
  const [m, s] = e.clock.split(":").map(Number);
  const overtime = /^OT/.test(e.period);
  const offense = e.side === 0;
  let time, state, late;
  if (c.game.version===3) {
    const clock = /(\d+):(\d+)/.exec(e.period);
    const seconds = clock ? Number(clock[1])*60+Number(clock[2]) : null;
    late = f==="volleyball" ? period===5 || Math.max(us,them)>=20 :
      f==="baseball" || f==="softball" ? period>=(f==="baseball"?8:6) :
      f==="soccer" ? seconds>=4500 :
      overtime || (period===(c.sportKey==="mens-basketball"?2:4) && seconds!=null && seconds<=(f==="football"?300:120));
    return {time:e.period,state:e.clock,score,lead,offense,late:late||call.closeReturn};
  }
  if (e.bases) {
    const occupied = e.bases.map((id,i) => id && ["1st","2nd","3rd"][i]).filter(Boolean);
    time = e.period.replace("BOT ","Bottom ").replace("TOP ","Top ") + " · " + e.outs + (e.outs === 1 ? " out" : " outs");
    state = occupied.length ? "On " + occupied.join(" + ") : "Bases empty";
    late = period >= (f === "softball" ? 6 : 8);
  } else if (f === "volleyball") {
    time = e.period + " · Sets " + e.clock;
    state = e.server == null ? "" : e.server ? "Receiving" : "Serving";
    late = period === 5 || Math.max(us,them) >= 20;
  } else {
    const quarters = c.sportKey === "womens-basketball" || f === "football";
    time = (overtime ? e.period : e.period.toLowerCase() + (quarters ? " quarter" : " half")) + " · " + e.clock;
    state = e.isCorner ? "Corner" : offense ? "Our possession" : "Their possession";
    if (f === "football") {
      state = e.tryPoint || call.options.some(o => o.id === "extra") ? "Conversion" :
        e.down + ["","st","nd","rd","th"][e.down] + " & " + (e.toGo === e.yard ? "goal" : e.toGo);
    }
    late = overtime || period === (quarters ? 4 : 2) && m*60+s <= ({basketball:120,football:300,soccer:900})[f];
  }
  return {time, state, score, lead, offense, late:late || call.closeReturn};
}

function decisionRows(c, view) {
  const calls = c.game.calls, picks = c.review || view.picks || {};
  const all = calls.map((call, i) => ({i, call, ...context(c,call)}));
  const rows = all.filter(r => !view.filter || view.filter === "all" ||
    (view.filter === "offense" && r.offense) || (view.filter === "defense" && !r.offense) ||
    (view.filter === "late" && r.late) || (view.filter === "return" && r.call.closeReturn));
  if (view.order === "change") rows.sort((a,b) => Math.abs(swing(b.call))-Math.abs(swing(a.call)) || a.i-b.i);
  const active = rows.find(r => r.i === view.selectedCall) || rows[0];
  const html = rows.map(({i,call,time,score,lead,state}) => {
    const marker = i === picks.defend ? "Defend" : i === picks.reconsider ? "Reconsider" : "";
    const chance = `${percent(call.win)} → ${percent(call.afterWin)}`;
    return `<button type="button" data-c7-row="${i}" aria-controls="c7-focus" aria-pressed="${active.i === i}">
      <b><span class="sr-only">Call </span>${i+1}</b>
      <span>${esc(time)}<small>${esc(score)} · ${lead}${state ? " · "+esc(state) : ""}</small></span>
      <span><strong>${esc(selected(call).label)}</strong>
        <small>${call.closeReturn ? "Close-game return" : call.event.side ? "Defense" : "Offense"}
        <em data-c7-assigned="${i}">${marker}</em></small></span>
      <span><span class="sr-only">Win chance </span>${esc(chance)}</span></button>`;
  }).join("");
  return {html:html || '<p role="status">No personal calls match this filter.</p>', index:active?.i, count:rows.length};
}

function participants(c, call) {
  const o = selected(call), e = c.game.events[call.eventIndex];
  // Only name players on the recorded play. Time and participation deltas
  // may include a full lineup, so they cannot identify the actors.
  const ids = new Set([o.playerId, e.playerId, e.defenderId, e.passerId, e.batterId, e.receiver].filter(Boolean));
  if (c.game.version===3) {
    const volume = new Set(['minutes','snaps','sets','gp','passBlockSnaps']);
    for (const [,id,d] of e.deltas) if (Object.keys(d).some(k=>!volume.has(k)&&d[k])) ids.add(id);
    if (!ids.size) return '<p>No individual action was credited on this play.</p>';
  }
  return c.players.map((roster,i) => {
    const names = roster.filter(p => ids.has(p.id)).map(p => `#${p.number} ${p.name}`);
    return names.length ? `<p><b>${esc(c.teams[i].nickname)}</b> · ${esc(names.join(" · "))}</p>` : "";
  }).join("");
}

function callDetail(c, view, i, {readOnly, blocked}) {
  if (i == null) return "";
  const call = c.game.calls[i], chosen = selected(call), e = c.game.events[call.eventIndex];
  const {time, score, state} = context(c,call);
  const picks = c.review || view.picks || {};
  const edit = c.stage === "review" && !readOnly && !c.review && !isFilmRoom(c);
  const pick = (key, label) => `<button type="button" data-c7-assign="${key}" aria-pressed="${picks[key] === i}"
    aria-label="${label} call ${i+1}"${blocked ? " disabled" : ""}>${label}</button>`;
  const line = (label, key, value) => `<div><dt>${statTerm(label,key,c.sportKey)}</dt><dd>${esc(value)}</dd></div>`;
  return `<article class="c7-call-card" data-c7-call="${i}">
    <div class="c7-summary-line"><b class="c7-kicker">Call ${i+1}${call.closeReturn ? " · Close-game return" : ""}</b>
      <button type="button" data-c7-back>← Timeline</button></div>
    <h4>${esc(call.title)}</h4>
    <p>${esc(time)} · ${esc(score)}${state ? " · "+esc(state) : ""}</p>
    <p>${esc(call.situation)} ${esc(call.contextLabel)} · ${esc(call.contextValue)}</p>
    <div class="c7-observed"><strong>${esc(chosen.label)}</strong>
      <p>${esc(call.outcome)}</p>
      <b>${esc(e.scoreBefore.join("–"))} → ${esc(e.score.join("–"))}</b>
      ${canReplay(c) ? `<button type="button" data-c7-replay="${call.eventIndex}">Replay call ${i+1}</button>` : ""}</div>
    <div class="c7-detail-actions">
      ${edit ? pick("defend","Defend")+pick("reconsider","Reconsider") :
        picks.defend === i ? "Defend" : picks.reconsider === i ? "Reconsider" : ""}
    </div>
    <dl>
      ${line(call.metric, "callPlay",chosen.display||percent(chosen.chance,2))}
      ${line("Win chance before the call", "chance",percent(call.win,2))}
      ${line("Expected after your choice", "forecast",percent(chosen.win,2))}
      ${line("After the actual play", "chance",percent(call.afterWin,2))}
      ${line("Actual change", "chance",points(swing(call)))}
      ${sportFamily(c.sportKey) === "soccer" ? line("Draw chance · before / forecast / after","callDraw",
        [call.draw,chosen.draw,call.afterDraw].map(x => percent(x,2)).join(" / ")) : ""}
    </dl>
    <details><summary>Compare all options and calculations</summary>${breakdown(c,call,true)}</details>
    <details><summary>Players involved</summary>${participants(c,call)}</details>
  </article>`;
}

function reviewPicks(c, view, {blocked, readOnly}) {
  if (isFilmRoom(c)) return "";
  const g = c.game;
  if (c.review) return `<div class="c7-saved"><h3>Saved for Week 8</h3>
    <p>Defend call ${c.review.defend+1} · Reconsider call ${c.review.reconsider+1}</p></div>`;
  if (readOnly || c.stage !== "review") return "";
  const picks = view.picks || {};
  const choose = (key,label) => `<label>${label}
    <select data-c7-pick="${key}"${blocked ? " disabled" : ""}><option value="">Choose a call</option>
    ${g.calls.map((call,i) => `<option value="${i}"${picks[key] === i ? " selected" : ""}>${i+1} · ${esc(selected(call).label)}</option>`).join("")}</select></label>`;
  return `<div class="c7-save-review">
    ${choose("defend","Defend") + choose("reconsider","Reconsider")}
    ${button("review","Save Coaching Review",blocked || !validPicks(picks,g.calls.length))}
    <span role="status" data-c7-choice>Choose two different calls. Your choices are final once saved.</span>
    </div>`;
}

function timeline(c, view, options) {
  const rows = decisionRows(c,view);
  const choice = (value,label,mode) => `<option value="${value}"${mode === value ? " selected" : ""}>${label}</option>`;
  const fielding = ["baseball","softball"].includes(c.sportKey);
  return `<section class="c7-paper c7-timeline">
    <div class="c7-summary-line"><h3>Decision timeline</h3>
      <div class="c7-filters">
      <label>Show<select data-c7-filter>
        ${choice("all","All personal calls",view.filter)}
        ${choice("offense",fielding ? "At bat" : "Offense",view.filter)}
        ${choice("defense",fielding ? "In the field" : "Defense",view.filter)}
        ${choice("late","Late game",view.filter)}
        ${c.game.calls.some(r => r.closeReturn) ? choice("return","Close-game returns",view.filter) : ""}
      </select></label>
      <label>Sort<select data-c7-order>
        ${choice("time","Game order",view.order)}
        ${choice("change","Largest win chance change",view.order)}
      </select></label></div></div>
    ${reviewPicks(c,view,options)}
    <div class="c7-timeline-grid">
      <div><div class="c7-column-labels"><span>Call</span><span>Situation</span><span>Your decision</span>
        ${statTerm("Win chance","chance",c.sportKey)}</div>
        <div class="c7-decisions" data-c7-rows role="group" aria-label="Your coaching decisions">${rows.html}</div></div>
      <div id="c7-focus" tabindex="-1">${callDetail(c,view,rows.index,options)}</div>
    </div>
  </section>`;
}

function teamFigures(c) {
  const measures = {
    basketball:[["fgm","Field goals"],["turnovers","Turnovers"]],
    soccer:[["shotsOnTarget","Shots on target"],["saves","Saves"]],
    volleyball:[["kills","Kills"],["aces","Aces"]],
    football:[["passYards","Passing yards"],["rushYards","Rushing yards"]]
  }[sportFamily(c.sportKey)] || [["hits","Hits"],["walks","Walks"]];
  const values = [[0,0],[0,0]];
  for (const e of c.game.events) for (const [side,,delta] of e.deltas) {
    measures.forEach(([key],j) => { values[j][side] += delta[key] || 0; });
  }
  return `<div class="c7-team-figures">${measures.map(([key,label],j) => `<div>
    <b>${values[j][0]}</b>${statTerm(label,key,c.sportKey,[],true)}<b>${values[j][1]}</b></div>`).join("")}</div>`;
}

function review(c, view, options) {
  const g = c.game, final = g.finished;
  const [us, them] = g.score;
  const outcome = us > them ? "Win" : us < them ? "Loss" : "Draw";
  const team = c.teams[0], sets = sportFamily(c.sportKey) === "volleyball";
  const record = [team.wins + Number(us > them), team.losses + Number(us < them)];
  if (sportFamily(c.sportKey) === "soccer") record.push(team.draws + Number(us === them));
  const count = (name,key,value) => `<span>${statTerm(name,key,c.sportKey)} <strong>${esc(value)}</strong></span>`;
  const names = c.teams.map((t,i) => (t.nickname.toLowerCase() === c.teams[1-i].nickname.toLowerCase() ?
    (c.home===i ? "Home " : "Away ") : "") + t.nickname);
  const score = `<div class="c7-final"><strong>${logo(c.teams[0])} ${esc(names[0])}</strong>
        <div><b class="c7-kicker">${final ? "Final · "+outcome : "At checkpoint"}${sets ? " · Sets" : ""}</b>
          <h2>${g.score.join(" – ")}</h2></div><strong>${esc(names[1])} ${logo(c.teams[1])}</strong></div>
      ${final ? teamFigures(c) : ""}
      <div class="c7-consequence">
        ${final && ["review","complete"].includes(c.stage) ? count("Record","record",record.join("–")) : ""}
        ${isFilmRoom(c) ? "" : count("Pregame win chance","eloWin",percent(c.win))}
        ${count("Your calls","personalCalls",g.calls.length)}
        ${g.version >= 2 ? count("Assistant calls","automaticCalls",g.automaticCount) : ""}
      </div>`;
  const archive = g.events.length ? `<div class="c7-archive">
        ${canReplay(c) ? `<button type="button" data-c7-replay="0" data-c7-full-replay>${final ? "Watch full game" : "Watch recorded plays"}</button>` : ""}
        <details><summary>Box score</summary>${box(c,g.events.length)}</details>
        <details><summary>Play-by-play</summary><div class="c7-log" tabindex="0">${transcript(c,g.events.length,canReplay(c))}</div></details></div>` : "";
  if (isFilmRoom(c)) return filmRoom(c,view,options,`<div class="c7-result">${score}</div>`,
    `<div class="c7-paper">${archive}</div>`+(g.calls.length ? timeline(c,view,options) : ""));
  return `${header(c,final ? "Coaching Review" : "Saved coaching decisions")}
    <section class="c7-paper c7-result">
      ${score}${probabilityChart(c,g.events.length,true)}${archive}
      ${options.inspect && !c.review ? `<p>${g.calls.length} calls committed · ${c.stage === "finish" ? "Awaiting final score confirmation" : c.stage === "review" ? "Review pending" : "Awaiting the next call"}</p>` : ""}
    </section>
    ${g.calls.length ? timeline(c,view,options) : ""}`;
}

export function validPicks(picks, n) {
  return picks.defend !== picks.reconsider && [picks.defend,picks.reconsider].every(i => Number.isInteger(i) && i >= 0 && i < n);
}

export function renderCoach(c, view = {}, options = {}) {
  const {completedWeeks, readOnly, inspect} = options;
  const status = c.strategy ? renderWeekStatus(10,{completedWeeks,draft:!!c.game,
    detail:"Both games are final. Replaying the film leaves your Game Plan report unchanged.",
    nextStep:"Your staff follows your game plan when both tactics are available. Your own calls take priority."}) :
    c.minimumCalls === 0 ? renderWeekStatus(9,{completedWeeks, draft:!!c.game,
    detail:"Your results are on file. Schedule changes apply to future games.",
    nextStep:"Coach any number of plays or hand the game to your staff. Post the final to record the result."}) : renderWeekStatus(7,{ completedWeeks, confirmed: !!c.review, draft: !!c.game,
    detail: isFilmRoom(c) ? "Your 30-minute practice plan is final. Revisit the film and your plan here." :
      "Your calls and review are final. Replay any recorded play and revisit your choices for Week 8.",
    nextStep: isFilmRoom(c) ? "Final posted. Choose a drill and an emphasis, then schedule practice to finish Week 7." :
      c.stage === "review" ? "The score is final. Save one call to defend and another to reconsider." :
      c.game?.version === 3 && !readOnly ? "Before leaving, check that all plays are saved. You can resume here." :
      "Committed calls are saved. Return here to resume at the last checkpoint." });
  const showGame = c.minimumCalls === 0 && !!c.game || view.replay != null || (!inspect && ["call","finish"].includes(c.stage));
  return `<main class="c7"${isFilmRoom(c) && !showGame ? " data-film-room" : ""}>${status}${readOnly ? '<p class="c7-guide">Read only · No results or decisions will be saved.</p>' : ""}
    ${showGame ? c.game.version===3 ? '<div class="c7-film"><p role="status">Opening the recorded game…</p></div>' : broadcast(c,view,options) : `<div class="c7-content">${c.game ? review(c,view,options) : pregame(c,view,options)}</div>`}
    </main>`;
}

function bindPregame(el, c, view, {blocked, readOnly}) {
  const units = Array.from(el.querySelectorAll("[data-c7-tab]"));
  const panel = el.querySelector("#c7-lineup");
  el.querySelector("[data-review-starters]")?.addEventListener("click", event => {
    view.lineupOpen = !view.lineupOpen;
    event.currentTarget.setAttribute("aria-expanded", String(view.lineupOpen));
    panel.hidden = !view.lineupOpen;
    if (view.lineupOpen) {
      (units[view.lineupGroup || 0] || panel.querySelector("select"))?.focus();
      panel.scrollIntoView?.({block:"nearest"});
    }
  });
  function showUnit(index) {
    view.lineupGroup = index;
    units.forEach((tab, i) => {
      tab.setAttribute("aria-selected",String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
      el.querySelector("#c7-unit-"+i).hidden = i !== index;
    });
    units[index].focus();
  }
  units.forEach((tab,i) => {
    tab.addEventListener("click", () => showUnit(i));
    tab.addEventListener("keydown", event => {
      const j = {ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:units.length-1}[event.key];
      if (!Number.isInteger(j)) return;
      event.preventDefault();
      showUnit((j+units.length)%units.length);
    });
  });
  if (blocked || readOnly) return;
  const lineup = el.querySelectorAll("[data-c7-slot]");
  lineup.forEach(select => select.addEventListener("change", () => {
    // Positional groups and tabs need not match the immutable slot order.
    const ids = c.starterIds.slice();
    for (const slot of lineup) ids[Number(slot.dataset.c7Slot)] = slot.value;
    view.starters = ids.some((id,i) => id !== c.starterIds[i]) ? ids : null;
    for (const s of lineup) for (const o of s.options) o.disabled = !o.selected && ids.includes(o.value);
    el.querySelector("[data-c7-plan]").textContent = planCopy(c,ids);
    el.querySelector("[data-c7-note]").textContent = lineupNote(ids,!!view.starters);
  }));
}

function bindReview(el,c,view,options,play) {
  const g = c.game, list = el.querySelector("[data-c7-rows]"), detail = el.querySelector("#c7-focus");
  const filter = el.querySelector("[data-c7-filter]"), order = el.querySelector("[data-c7-order]");
  const editable = !options.readOnly && !options.blocked && c.stage === "review" && !c.review;
  function showRows() {
    const rows = decisionRows(c,view);
    view.selectedCall = rows.index;
    list.innerHTML = rows.html;
    list.scrollTop = 0;
    detail.innerHTML = callDetail(c,view,rows.index,options);
  }
  function open(i, marker) {
    if (!g.calls[i]) return;
    view.selectedCall = i;
    if (!list.querySelector('[data-c7-row="'+i+'"]')) {
      filter.value = view.filter = "all";
      showRows();
    }
    const old = list.querySelector('[aria-pressed="true"]');
    old?.setAttribute("aria-pressed","false");
    const row = list.querySelector('[data-c7-row="'+i+'"]');
    row.setAttribute("aria-pressed","true");
    detail.innerHTML = callDetail(c,view,i,options);
    if (marker) list.scrollTop = row.offsetTop - Math.round(list.clientHeight/2);
    if (marker || detail.offsetTop > list.offsetTop + list.offsetHeight) {
      detail.focus({preventScroll:true});
      detail.scrollIntoView?.({block:"start"});
    }
  }
  const picks = el.querySelectorAll("[data-c7-pick]");
  function setPick(key, i) {
    view.picks ||= {};
    view.picks[key] = i;
    const ok = validPicks(view.picks,g.calls.length);
    el.querySelector("[data-c7-choice]").textContent = ok ? "Selections haven’t been saved." : "Choose two different calls.";
    el.querySelector('[data-coach-save="review"]').disabled = !ok;
    picks.forEach(select => { select.value = String(view.picks[select.dataset.c7Pick] ?? ""); });
    el.querySelectorAll("[data-c7-assign]").forEach(b => {
      b.setAttribute("aria-pressed", String(view.picks[b.dataset.c7Assign] === Number(b.closest("[data-c7-call]").dataset.c7Call)));
    });
    el.querySelectorAll("[data-c7-assigned]").forEach(label => {
      const j = Number(label.dataset.c7Assigned);
      label.textContent = j === view.picks.defend ? "Defend" : j === view.picks.reconsider ? "Reconsider" : "";
    });
  }
  bindProbabilityChart(el);
  el.querySelectorAll("[data-c7-marker]").forEach(point => point.addEventListener("click", () => open(Number(point.dataset.c7Marker),true)));
  filter?.addEventListener("change", () => { view.filter = filter.value; showRows(); });
  order?.addEventListener("change", () => { view.order = order.value; showRows(); });
  list?.addEventListener("click", event => {
    const row = event.target.closest("[data-c7-row]");
    if (row) open(Number(row.dataset.c7Row),false);
  });
  detail?.addEventListener("click", event => {
    const b = event.target.closest("button");
    if (!b) return;
    const i = Number(b.closest("[data-c7-call]").dataset.c7Call);
    const key = b.dataset.c7Assign;
    if ("c7Back" in b.dataset) {
      const row = list.querySelector('[data-c7-row="'+i+'"]');
      row.focus();
      row.scrollIntoView?.({block:"center"});
    } else if ("c7Replay" in b.dataset) {
      view.selectedCall = i;
      play(g.calls[i].eventIndex, true);
    } else if (editable && key) {
      view.picks ||= {};
      const other = key === "defend" ? "reconsider" : "defend";
      if (view.picks[other] === i) view.picks[other] = null;
      setPick(key,view.picks[key] === i ? null : i);
    }
  });
  if (editable) picks.forEach(select => select.addEventListener("change", () => {
    setPick(select.dataset.c7Pick,select.value ? Number(select.value) : null);
  }));
}

export function bindCoach(root, c, view, rerender, options = {}) {
  const el = root.querySelector(".c7");
  if (!el) return;
  const host = el.querySelector(".c7-film");
  if (host) {
    let cancelled = false, dispose;
    import("./live-game.js?v=20261228-training").then(({mountGame}) => {
      if (!cancelled) dispose = mountGame(host,c,view,rerender,options);
    }).catch(error => {
      if (!cancelled) {
        console.error("Week 7 playback unavailable",error);
        host.textContent="Playback could not load. Reload your saved progress to resume.";
      }
    });
    return () => { cancelled=true; dispose?.(); };
  }
  if (el.querySelector(".c7-stage")) return bindBroadcast(root, c, view, rerender, options);
  const {blocked, readOnly, save} = options;
  if (c.game) {
    const play = (eventIndex, single) => {
      if (!c.game.events[eventIndex]) return;
      view.replay = eventIndex;
      view.replaySingle = single;
      delete view.cursor;
      rerender();
      root.querySelector(".c7-stage, .c7-film")?.scrollIntoView({block:"start"});
    };
    el.querySelector("[data-c7-full-replay]")?.addEventListener("click", () => play(0,false));
    el.querySelector(".c7-log")?.addEventListener("click", event => {
      const b = event.target.closest("[data-c7-watch]");
      if (b) play(Number(b.dataset.c7Watch),true);
    });
    bindReview(el,c,view,options,play);
    if (isFilmRoom(c)) return bindFilmRoom(el,c,view,options);
  } else bindPregame(el,c,view,options);
  if (blocked || readOnly) return;
  el.querySelectorAll("[data-coach-save]").forEach(b => b.addEventListener("click", () => {
    const step = b.dataset.coachSave;
    if (step === "review" && (!view.picks || !validPicks(view.picks,c.game.calls.length))) return;
    save({stage:c.stage,step,...(step === "review" ? view.picks : {starterIds:view.starters || c.starterIds})});
  }));
}
