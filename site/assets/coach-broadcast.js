// The only playback state is an in-memory cursor over confirmed, immutable events.
import { escapeText as esc } from "./athletic-type.js?v=20261221-week2";
import { renderLogo, createAssetLoader } from "./branding.js?v=20261221-week2";
import { aspnMark } from "./broadcast.js?v=20261223-aspn-final";
import { sportFamily, sportLabel } from "./catalog.js?v=20261221-week2";
import { createField } from "./coach-motion.js?v=20261225-coach7";

export const player = (c,side,id) => c.players[side].find(p => p.id === id);
export function percent(n, decimals = 1) {
  const x = Number((n * 100).toFixed(decimals));
  if (!x && n > 0) return "<" + 10 ** -decimals + "%";
  if (x === 100 && n < 1) return ">" + (100 - 10 ** -decimals) + "%";
  return x + "%";
}
const soccer = c => sportFamily(c.sportKey) === "soccer";
export const likelihood = (c, w, d) => `${percent(w)} win${soccer(c) ? " · " + percent(d) + " draw" : ""} · ${percent(Math.max(0, 1 - w - d))} loss`;
const label = (c, o) => "#" + (player(c,o.side,o.playerId)?.number ?? "–");
const optionFor = call => call.options.find(o => o.id === call.selection);

export function breakdown(c, call, review = false) {
  return `<div class="c7-breakdown"><p>Model estimates for ${esc(c.teams[0].nickname)}. The first percentage is the chance of that outcome. The rest show your chances if it happens.</p>
    ${call.options.map(o => `<article><h4>${esc(o.label)} · ${esc(label(c,o))}${review && call.selection === o.id ? " · Your call" : ""}</h4>
      <p>${esc(o.description)} ${esc(call.metric)} · ${esc(percent(o.chance,2))}</p>
      <dl>${o.branches.map(b => `<div><dt>${esc(percent(b.chance,2))} · ${esc(b.label)}</dt>
        <dd>${esc(likelihood(c,b.win,b.draw))}</dd></div>`).join("")}</dl>
      ${review ? `<p>Expected win chance · ${o.branches.map(b => "("+esc(percent(b.chance,2))+" × "+esc(percent(b.win,2))+")").join(" + ")} ≈ <b>${esc(percent(o.win,2))}</b></p>` : ""}
    </article>`).join("")}
    <p>Play estimates use prior player performance and the matchup. Limited opportunities give the sport baseline more weight. Win estimates use the game situation and pregame strength. Displayed values are rounded.</p></div>`;
}

export function totals(c, end) {
  const rows = c.players.map(roster => new Map(roster.map(p => [p.id,{}])));
  for (const e of c.game.events.slice(0,end)) {
    for (const [side,id,delta] of e.deltas) {
      const stats = rows[side].get(id);
      for (const [k,n] of Object.entries(delta)) stats[k] = (stats[k] || 0) + n;
    }
  }
  return rows;
}

function trio(sport, p, s, play) {
  const ratio = (a,b) => (s[a] || 0) + " / " + (s[b] || 0);
  switch (sport) {
    case "basketball": return [["Points",s.points],["Field goals",ratio("fgm","fga")],["Threes",ratio("threePm","threePa")]];
    case "soccer": return p.position === "GK" ? [["Saves",s.saves],["Allowed",s.goalsAllowed],["Minutes",s.minutes]]
      : [["Shots",s.shots],["On target",s.shotsOnTarget],["Goals",s.goals]];
    case "volleyball": return ["S","L"].includes(p.position) ? [["Digs",s.digs],["Assists",s.assists],["Aces",s.aces]]
      : [["Kills",s.kills],["Errors",s.attackErrors],["Attempts",s.attacks]];
    case "football":
      if (p.position === "QB") return [["Passing",ratio("passCompletions","passAttempts")],["Yards",s.passYards],["Touchdowns",s.passTd]];
      if (p.position === "K") return [["Field goals",ratio("fgMade","fgAttempts")],["Extra points",s.extraPoints],["Snaps",s.snaps]];
      if (p.position === "P") return [["Punts",s.punts],["Yards",s.puntYards],["Snaps",s.snaps]];
      if (p.position === "RB") return [["Carries",s.rushAttempts],["Yards",s.rushYards],["Touchdowns",s.rushTd]];
      if (["WR","TE"].includes(p.position)) return [["Catches",s.receptions],["Yards",s.receivingYards],["Touchdowns",s.receivingTd]];
      return [["Snaps",s.snaps],["Tackles",s.tackles],["Sacks",s.sacks]];
    default: return p.position === "P" ? [["Outs",s.outs],["Strikeouts",s.strikeouts],["Runs allowed",s.earnedRuns]]
      : [["At bats",s.ab],["Hits",s.hits],play === "steal" ? ["Steals",s.steals] : ["Runs",s.runs]];
  }
}

function statLine(c, side, id, rows, detailed, play) {
  const p = player(c,side,id);
  if (!p) return "";
  const metrics = trio(sportFamily(c.sportKey),p,rows[side].get(id),play);
  const heading = detailed ? p.name + " · " + p.positionLabel : c.teams[side].nickname;
  return `<div class="c7-small">${esc(heading)} &nbsp; / &nbsp; #${esc(p.number)}</div><div class="c7-values">${metrics.map(([key,n]) =>
    `<div><strong>${esc(n || 0)}</strong><span>${key}</span></div>`).join("")}</div>`;
}

const columnKeys = {
  basketball:"points fgm fga threePm threePa rebounds assists steals blocks turnovers",
  soccer:"goals shots shotsOnTarget assists saves goalsAllowed",
  volleyball:"kills attacks attackErrors assists aces serviceErrors digs blocks",
  football:"passCompletions passAttempts passYards passTd rushYards rushTd receptions receivingYards receivingTd tackles fgMade extraPoints punts",
  baseball:"ab hits runs rbi hr walks steals sacHits outs strikeouts earnedRuns"
};
const human = key => ({ab:"At bats",sacHits:"Sacrifices",hr:"Home runs",rbi:"RBI",fgm:"FG made",fga:"FG attempts",threePm:"3PT made",threePa:"3PT attempts",
  fgMade:"Field goals"}[key] || key.replace(/[A-Z]/g,x => " " + x.toLowerCase()));
export function box(c, end) {
  const rows = totals(c,end);
  const keys = (columnKeys[sportFamily(c.sportKey)] || columnKeys.baseball).split(" ");
  const cells = s => keys.map(k => `<td>${s[k] || 0}</td>`).join("");
  return c.teams.map((t,i) => {
    const total = {};
    const body = c.players[i].map(p => {
      const s = rows[i].get(p.id);
      if (!Object.keys(s).length) return "";
      keys.forEach(k => total[k] = (total[k] || 0) + (s[k] || 0));
      return `<tr><th scope="row">#${esc(p.number)} ${esc(p.name)} · ${esc(p.position)}</th>${cells(s)}</tr>`;
    }).join("");
    return `<div class="c7-overflow" tabindex="0"><table><caption>${esc(t.name)}</caption>
      <thead><tr><th>Player</th>${keys.map(k => `<th>${human(k)}</th>`).join("")}</tr></thead>
      <tbody>${body}</tbody><tfoot><tr><th scope="row">Team</th>${cells(total)}</tr></tfoot></table></div>`;
  }).join("");
}

// Only include plays whose outcome has already appeared on screen.
export function probabilityChart(c, end) {
  const series = [c, ...c.game.events.slice(0,end)], last = series.at(-1);
  const x = i => 42 + 533 * i / Math.max(1,end), y = p => 15 + 102 * (1-p);
  const path = k => series.map((e,i) => (i ? "L" : "M") + x(i).toFixed(1) + " " + y(e[k]).toFixed(2)).join("");
  return `<figure class="c7-graph"><figcaption><b>${esc(c.teams[0].nickname)} · Win probability</b>
    <span>${esc(percent(last.win))} win${soccer(c) ? " · " + esc(percent(last.draw)) + " draw" : ""}</span></figcaption>
    <svg viewBox="0 0 600 130" role="img" aria-label="Win probability from ${esc(percent(c.win))} to ${esc(percent(last.win))} after ${end} plays">
      ${[0,0.5,1].map(n => `<text x="0" y="${y(n)+4}">${100*n}%</text><path d="M42 ${y(n)}H575" stroke="#38526b"/>`).join("")}
      ${soccer(c) ? `<path d="${path("draw")}" stroke-dasharray="5 4" stroke="#acc1d7" stroke-width="2" fill="none"/>` : ""}
      <path d="${path("win")}" stroke="#83d5ff" stroke-width="3" stroke-linejoin="round" fill="none"/>
      ${c.game.calls.map((call,i) => call.eventIndex >= end ? "" : `<g transform="translate(${x(call.eventIndex+1)},${y(call.afterWin)})"><circle r="10" fill="#ffcd68"/><text text-anchor="middle" y="4" fill="#07101c">${i+1}</text></g>`).join("")}
      <circle r="4" fill="#fff" cx="${x(end)}" cy="${y(last.win)}"/>
    </svg><small>Pregame → ${end} plays · Numbers mark coaching calls${soccer(c) ? " · Dashes show draws" : ""}</small></figure>`;
}

const arrow = '<svg viewBox="0 0 30 24" aria-hidden="true"><path d="M2 12h25M17 2l10 10-10 10" stroke="currentColor" stroke-width="3" fill="none"/></svg>';
function scoreboard(c) {
  const club = i => `<div class="c7-side" data-c7-team="${i}">
    <span class="c7-emblem"></span><strong>${esc(c.teams[i].nickname)}</strong><b data-c7-score="${i}">0</b></div>`;
  return `<header class="c7-strip"><div class="c7-brand">${aspnMark()}<div><b>GAME DAY</b><span>${esc(sportLabel(c.sportKey))}</span></div></div>
    ${club(0)}<div class="c7-time"><span data-c7-period></span><strong data-c7-clock></strong></div>${club(1)}
    <div class="c7-state"><b data-c7-state></b><button type="button" data-c7-full aria-label="Toggle full screen" title="Full screen">
      <svg viewBox="0 0 40 40" aria-hidden="true"><path d="M4 14V4h10m12 0h10v10m0 12v10H26m-12 0H4V26" stroke="currentColor" stroke-width="2" fill="none"/></svg></button></div></header>`;
}

export function playbook(c, call, selected, locked) {
  return `<div class="c7-small c7-label">Coach’s call</div><h2>${esc(call.title)}</h2><p class="c7-sub">${esc(call.situation)}</p>
    <div class="c7-fact"><span>${esc(call.contextLabel)}</span><b>${esc(call.contextValue)}</b></div>
    <div class="c7-small c7-legend"><span>Play</span><span>${esc(call.metric)}</span></div>
    <div class="c7-options" role="group" aria-label="Choose a play">${call.options.map(o =>
      `<button type="button" data-c7-option="${esc(o.id)}" aria-pressed="${selected?.id === o.id}"${locked ? " disabled" : ""}>
        <i></i><span>${esc(label(c,o))}</span><strong>${esc(o.label)}</strong><b>${esc(percent(o.chance,0))}</b></button>`).join("")}</div>
    <button type="button" class="c7-run" data-coach-save="choose"${locked || !selected ? " disabled" : ""}>Run this play ${arrow}</button>
    <p class="c7-caption" aria-live="polite">${esc(selected?.description || "Select a play to preview its routes.")}</p>`;
}

export function clockAt(e, t) {
  if (t >= 1) return e.clockEnd;
  if (!/^\d+:\d\d$/.test(e.clock) || !/^\d+:\d\d$/.test(e.clockEnd)) return e.clock;
  const seconds = s => Number(s.split(":")[0]) * 60 + Number(s.split(":")[1]);
  const left = seconds(e.clock)*(1-t) + seconds(e.clockEnd)*t;
  if (left < 10) return left.toFixed(1).padStart(4,"0");
  const s = Math.ceil(left - 1e-8);
  return Math.floor(s/60) + ":" + String(s%60).padStart(2,"0");
}

export function livePanel(c, index, t, rows) {
  const e = c.game.events[index], result = t >= 1, final = result && c.game.finished && index === c.game.events.length - 1;
  const title = final ? (c.game.draw === 1 ? "Draw" : c.teams[c.game.score[0] > c.game.score[1] ? 0 : 1].nickname + " win!") :
    result ? e.headline : e.title;
  const beats = [];
  for (let i = index; i >= 0 && beats.length < 4; i--) {
    const play = c.game.events[i];
    if (i < index || result) beats.push([play.clockEnd,play.outcome]);
    for (const [at, description] of play.beats.slice().reverse()) {
      if (i < index || at <= t) beats.push([clockAt(play,at),description]);
    }
  }
  return `<div class="c7-small c7-label">${final ? "Final score" : result ? "Play result" : "Live coverage"}</div>
    <h2>${esc(title)}</h2><p class="c7-sub${result ? " c7-accent" : ""}">${esc(result ? e.outcome : e.description)}</p>
    <div class="c7-comment"><div class="c7-small">Play-by-play</div>
    <ol>${beats.slice(0,4).map(([at,desc]) => `<li>${at.includes(":") || at.includes(".") ? "<time>"+esc(at)+"</time>" : ""}<span>${esc(desc)}</span></li>`).join("")}</ol></div>
    <div class="c7-key">${statLine(c,e.side,e.playerId,rows,false,e.play)}</div>`;
}

export function broadcast(c,view,{readOnly}) {
  return `<section class="c7-stage" aria-label="ASPN Game Day">
    <div class="c7-screen">${scoreboard(c)}
      <div class="c7-track"><div class="c7-field"><canvas width="864" height="838" aria-label="Overhead view of the play"></canvas>
        <div class="c7-targets"></div></div></div>
      <div class="c7-panel"></div>
    </div>
    <div class="c7-tools">
      <button type="button" data-c7-action="pause">Pause</button>
      <button type="button" data-c7-action="normal">1×</button>
      <button type="button" data-c7-action="fast">4×</button>
      <button type="button" data-c7-action="skip">Next decision</button>
      <button type="button" data-c7-action="chance" hidden>Compare risks</button>
      <button type="button" data-c7-action="chart">Win chance</button>
      <button type="button" data-c7-action="stats">Stats</button>
      <button type="button" data-c7-action="log">Play-by-play</button>
      ${view.replay != null ? '<button type="button" data-c7-action="return">Back to review</button>' : !readOnly ?
      '<button type="button" data-coach-save="finish" hidden>Record final &amp; review →</button>' : ""}
    </div>
    <div role="status" class="sr-only" data-c7-live></div>
    <dialog class="c7-detail"><div><h3></h3><button type="button" data-c7-close>Close ×</button></div><section></section></dialog>
    </section>`;
}

const loadLogo = createAssetLoader({fetchFn: path => fetch(new URL(path.replace("./assets/",""),import.meta.url))});
async function clubArt(el, team) {
  const svg = await renderLogo(team.logoId,team,{loadSvg:loadLogo,decorative:true});
  el.innerHTML = svg;
  const source = URL.createObjectURL(new Blob([svg], {type:"image/svg+xml"}));
  try {
    const image = new Image();
    image.src = source;
    await image.decode();
    return image;
  } finally { URL.revokeObjectURL(source); }
}

// Replay and skip move only to confirmed positions in the archive. A pending
// decision has no result, and no amount of local elapsed time can resolve it.
export function frameAt(g, cursor) {
  const atEnd = cursor.index >= g.events.length;
  const waiting = atEnd && !!g.pending;
  const index = waiting ? cursor.index : Math.min(cursor.index, g.events.length - 1);
  const call = waiting ? g.pending : g.calls.find(x => x.eventIndex === index);
  const selection = waiting ? call.options.find(o => o.id === cursor.selected) : call && optionFor(call);
  const e = waiting ? call.event : g.events[index];
  const wipe = call && !waiting ? 0.45 : 0;
  const elapsed = cursor.seconds - wipe;
  const t = waiting ? 0 : atEnd ? 1 : elapsed < 0 ? cursor.seconds / wipe : Math.min(1, elapsed / (0.8 * e.seconds));
  const phase = waiting ? "preview" : atEnd || t >= 1 ? "result" : elapsed < 0 ? "wipe" : "live";
  const end = index + (phase === "result" ? 1 : 0);
  return {index, call, selection, event:e, t, phase, atEnd, end, final: g.finished && end === g.events.length};
}
export function moveCursor(g, cursor, seconds, skip = false) {
  if (skip) { cursor.index = g.events.length; cursor.seconds = 0; }
  cursor.seconds += seconds;
  while (cursor.index < g.events.length) {
    const e = g.events[cursor.index], duration = e.seconds + (e.callIndex == null ? 0 : 0.45);
    if (cursor.seconds < duration) break;
    cursor.seconds -= duration;
    cursor.index++;
  }
  return frameAt(g,cursor);
}

function transcript(c,end) {
  return `<ol class="c7-transcript" reversed>${c.game.events.slice(0,end).reverse().map(e =>
    `<li><b>${esc(e.period)} · ${esc(e.clockEnd)} · ${esc(c.teams[e.side].nickname)} · ${e.score.join("–")}</b>
      <p>${esc(e.title)} · ${esc(e.outcome)}</p></li>`).join("") || "<li>Opening play</li>"}</ol>`;
}

export function bindBroadcast(root,c,view,rerender,{blocked,readOnly,save}) {
  const stage = root.querySelector(".c7-stage"), g = c.game;
  const at = key => stage.querySelector("[data-c7-" + key + "]");
  const panel = stage.querySelector(".c7-panel"), targets = stage.querySelector(".c7-targets");
  const dialog = stage.querySelector("dialog"), chart = at('action="chart"'), pause = at('action="pause"');
  const skip = at('action="skip"'), risks = at('action="chance"');
  const finish = stage.querySelector('[data-coach-save="finish"]');
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const replay = view.replay != null;
  view.speed ||= 1;
  const cursor = view.cursor ||= {index: view.replay ?? g.segmentStart, seconds:0, paused:!!readOnly};
  let frame = frameAt(g,cursor), disposed = false, id, previous, field;
  let drawn = "", credited = -1, rows, identity = "", targetsList, pinned, ticking = false;
  const frozen = () => blocked || cursor.paused || dialog.open || document.hidden || !!pinned;
  const clearFocus = () => { if (pinned) { pinned = null; drawn = ""; update(); } };
  function inspect(p) {
    if (frame.phase === "preview" || frame.phase === "wipe" || disposed) return;
    pinned = p;
    tools();
    const stats = panel.querySelector(".c7-key");
    if (stats) stats.innerHTML = statLine(c,p.side,p.id,rows,true);
  }
  function buttons(positions) {
    const list = positions.map(p => p.side + "-" + p.id).join(",");
    if (list !== identity) {
      identity = list;
      targets.replaceChildren();
      targetsList = positions.map(p => {
        const button = document.createElement("button"), info = player(c,p.side,p.id);
        button.type = "button";
        button.setAttribute("aria-label",`${c.teams[p.side].nickname} #${info.number} · ${info.name} · ${info.positionLabel}`);
        button.addEventListener("pointermove", e => { if (e.pointerType === "mouse" && !pinned) inspect(p); });
        button.addEventListener("pointerleave", clearFocus);
        button.addEventListener("focus", () => inspect(p));
        button.addEventListener("blur", clearFocus);
        button.addEventListener("click", () => showDetail(info.name, statLine(c,p.side,p.id,rows,true)));
        targets.append(button);
        return button;
      });
    }
    positions.forEach((p,i) => {
      const button = targetsList[i];
      button.style.left = p.x / 8.64 + "%";
      button.style.top = p.y / 8.38 + "%";
      button.style.width = 2 * p.r / 8.64 + "%";
      if (button.dataset.credit === String(credited)) return;
      button.dataset.credit = credited;
      const stats = trio(sportFamily(c.sportKey),player(c,p.side,p.id),rows[p.side].get(p.id));
      button.title = button.getAttribute("aria-label") + " · " + stats.map(([name,n]) => name + " " + (n || 0)).join(" · ");
    });
  }

  function showDetail(title,html) {
    dialog.querySelector("h3").textContent = title;
    dialog.querySelector("section").innerHTML = html;
    dialog.showModal();
    dialog.scrollTop = 0;
  }
  // Focusing the toolbar can scroll the score strip out of view. Keep a
  // laptop broadcast together, but leave stacked phone controls in reach.
  function alignBroadcast() {
    if (stage.clientWidth >= 916 && !readOnly) {
      stage.scrollIntoView({block:"start",behavior:"instant"});
    }
  }
  function tools() {
    const waiting = frame.phase === "preview";
    const stopped = frame.atEnd || frame.final;
    const state = at("state");
    const status = frame.final ? "Final" : waiting || cursor.paused || pinned || frame.phase === "wipe" ? "Paused" :
      frame.phase === "result" ? "Result" : replay ? "Replay" : "In play";
    if (state.dataset.status !== status) {
      state.dataset.status = status;
      state.textContent = (status === "Paused" ? "Ⅱ  " : "●  ") + status;
    }
    if (finish) { finish.hidden = !frame.final; finish.disabled = blocked; }
    for (const name of ["pause","normal","fast","skip"]) at('action="'+name+'"').hidden = stopped;
    risks.hidden = !waiting;
    pause.textContent = cursor.paused ? "Resume" : "Pause";
    for (const [name,speed] of [["normal",1],["fast",4]]) at('action="'+name+'"').setAttribute("aria-pressed",view.speed === speed);
    skip.textContent = g.pending ? "Next decision" : "Skip to final";
    chart.textContent = "Win chance " + percent(frame.end ? g.events[frame.end - 1].win : c.win);
  }
  function paint(now) {
    const {event:e,phase,call,selection,t,index,end,final} = frame;
    const preview = phase === "preview" || phase === "wipe", result = phase === "result";
    const key = preview ? "preview" + index : [index,phase,e.beats.filter(([at]) => at <= t).length].join("-");
    if (end !== credited) {
      rows = totals(c,end);
      credited = end;
    }
    if (drawn !== key) {
      drawn = key;
      if (preview) {
        panel.innerHTML = playbook(c,call,selection,blocked || readOnly || phase === "wipe");
        if (readOnly) panel.querySelector(".c7-run")?.remove();
        at("live").textContent = call.title + " " + call.situation;
      } else {
        panel.innerHTML = livePanel(c,index,t,rows);
        at("live").textContent = result ? e.outcome : panel.querySelector("li span")?.textContent || "";
      }
      const headline = panel.querySelector("h2");
      headline.classList.toggle("c7-fit",headline.scrollWidth > headline.clientWidth || headline.scrollHeight > headline.clientHeight + 4);
      const score = final ? g.score : result ? e.score : e.scoreBefore;
      score.forEach((n,i) => { at('score="'+i+'"').textContent = n; });
      const period = at("period");
      period.textContent = final ? "Final" : e.period;
      tools();
      if (phase === "preview" || final) alignBroadcast();
    }
    const clock = final && sportFamily(c.sportKey) === "volleyball" ? "Sets" : preview ? e.clock : clockAt(e,t);
    if (at("clock").textContent !== clock) at("clock").textContent = clock;
    if (field) {
      const amount = reduced ? (result ? 1 : 0) : phase === "preview" ? now / 1000 : t;
      buttons(field.draw(e,phase,amount,selection || null));
    }
  }
  function loop(now) {
    if (disposed) return;
    ticking = false;
    const delta = previous == null ? 0 : Math.min(0.12, (now-previous) / 1000);
    previous = now;
    if (!frozen() && !frame.atEnd) {
      frame = moveCursor(g,cursor,delta * view.speed);
      paint(now);
    } else if (!reduced && frame.phase === "preview" && frame.selection && !document.hidden && !dialog.open) paint(now);
    if (!frame.atEnd || frame.phase === "preview" && frame.selection && !reduced) request();
  }
  function request() {
    if (ticking || disposed) return;
    ticking = true;
    id = requestAnimationFrame(loop);
  }
  function update() {
    if (disposed) return;
    frame = frameAt(g,cursor);
    paint(performance.now());
    tools();
    previous = null;
    request();
  }
  panel.addEventListener("click",event => {
    const button = event.target.closest("button");
    if (!button || blocked || readOnly || button.disabled || frame.phase !== "preview") return;
    if (button.dataset.c7Option) {
      cursor.selected = button.dataset.c7Option;
      const o = frame.call.options.find(o => o.id === cursor.selected);
      panel.querySelectorAll("[data-c7-option]").forEach(el => el.setAttribute("aria-pressed",el === button));
      panel.querySelector(".c7-caption").textContent = o.description;
      panel.querySelector(".c7-run").disabled = false;
      alignBroadcast();
      update();
    } else if (button.dataset.coachSave === "choose" && frame.selection) {
      save({stage:"call",step:"choose",index:g.calls.length,optionId:frame.selection.id});
    }
  });
  dialog.addEventListener("close", () => { clearFocus(); update(); alignBroadcast(); });
  at("close").addEventListener("click",() => dialog.close());
  finish?.addEventListener("click", () => {
    if (frame.final && !blocked && !readOnly) save({stage:"finish",step:"finish"});
  });
  const fullscreen = () => {
    if (document.fullscreenElement === root) return document.exitFullscreen();
    if (root.requestFullscreen) return root.requestFullscreen().catch(() => root.classList.toggle("c7-expanded"));
    root.classList.toggle("c7-expanded");
  };
  at("full").addEventListener("click",fullscreen);
  stage.querySelectorAll("[data-c7-action]").forEach(b => b.addEventListener("click",() => {
    clearFocus();
    const {end,call} = frame;
    switch (b.dataset.c7Action) {
      case "return":
        delete view.replay;
        delete view.cursor;
        if (document.fullscreenElement === root) void document.exitFullscreen();
        root.classList.remove("c7-expanded");
        rerender();
        root.querySelector(".c7-content")?.scrollIntoView({block:"start"});
        return;
      case "pause": cursor.paused = !cursor.paused; break;
      case "normal": view.speed = 1; break;
      case "fast": view.speed = 4; break;
      case "skip":
        moveCursor(g,cursor,0,true);
        break;
      case "chance": return showDetail(call.title,breakdown(c,call));
      case "chart": return showDetail("Live win probability",probabilityChart(c,end));
      case "stats": return showDetail("Game statistics",box(c,end));
      case "log": return showDetail("Play-by-play",transcript(c,end));
    }
    update();
    alignBroadcast();
  }));
  paint(0);
  Promise.all(c.teams.map((team,i) => {
    const el = at('team="'+i+'"');
    el.style.setProperty("--side",team.primaryColor);
    el.style.setProperty("--trim",team.secondaryColor);
    const nick = el.querySelector("strong");
    nick.classList.toggle("c7-long",team.nickname.length > 10);
    return clubArt(el.querySelector(".c7-emblem"),team).catch(() => null);
  })).then(logos => {
    if (disposed) return;
    field = createField(stage.querySelector("canvas"),{...c,logos});
    update();
  });
  return () => {
    disposed = true;
    cancelAnimationFrame(id);
    field?.destroy();
    if (dialog.open) dialog.close();
  };
}
