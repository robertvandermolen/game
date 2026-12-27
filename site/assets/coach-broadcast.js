// The only playback state is an in-memory cursor over confirmed, immutable events.
import { statTerm, seasonStatHelp, helpTerm } from "./stat-help.js?v=20261226-facility";
import { escapeText as esc } from "./athletic-type.js?v=20261221-week2";
import { renderLogo, createAssetLoader } from "./branding.js?v=20261221-week2";
import { aspnMark } from "./broadcast.js?v=20261226-facility";
import { sportFamily, sportLabel } from "./catalog.js?v=20261221-week2";
import { createField } from "./coach-motion.js?v=20261225-sideline";

export const player = (c,side,id) => c.players[side].find(p => p.id === id);
export function percent(n, decimals = 1) {
  const x = Number((n * 100).toFixed(decimals));
  if (!x && n > 0) return "<" + 10 ** -decimals + "%";
  if (x === 100 && n < 1) return ">" + (100 - 10 ** -decimals) + "%";
  return x + "%";
}
const soccer = c => sportFamily(c.sportKey) === "soccer";
export const likelihood = (c, w, d) => `${percent(w)} win${soccer(c) ? " · " + percent(d) + " draw" : ""} · ${percent(Math.max(0, 1 - w - d))} loss`;
const label = (c, o) => !o.playerId ? "Team" : "#" + (player(c,o.side,o.playerId)?.number ?? "–");
const optionFor = call => call.options.find(o => o.id === call.selection);

export function breakdown(c, call, review = false) {
  const rows = totals(c,call.eventIndex);
  const participants = [...new Map(call.options.map(o => [o.side + "-" + o.playerId,o])).values()];
  return `<div class="c7-breakdown"><p>${esc(c.teams[0].nickname)} before the call · ${esc(likelihood(c,call.win,call.draw))}. Each outcome shows its probability and your chances if it happens.</p>
    ${call.options.map(o => `<article><h4>${esc(o.label)} · ${esc(label(c,o))} ${esc(player(c,o.side,o.playerId)?.name || "")}${review && call.selection === o.id ? " · Your call" : ""}</h4>
      <p>${esc(o.description)} ${statTerm(call.metric,"callPlay")} · ${esc(o.display || percent(o.chance,2))}</p>
      <dl>${o.branches.map(b => `<div><dt>${esc(percent(b.chance,2))} · ${esc(b.label)}</dt>
        <dd>${esc(likelihood(c,b.win,b.draw))}</dd></div>`).join("")}</dl>
      <p>${statTerm("Expected win chance","forecast")} · ${o.branches.map(b => "("+esc(percent(b.chance,2))+" × "+esc(percent(b.win,2))+")").join(" + ")} ≈ <b>${esc(percent(o.win,2))}</b>${soccer(c) ? " · " + esc(percent(o.draw,2)) + " draw" : ""}</p>
    </article>`).join("")}
    ${call.eventIndex && !review ? `<details><summary>Players before this call</summary>${participants.map(o =>
      Object.keys(rows[o.side].get(o.playerId) || {}).length ? statLine(c,o.side,o.playerId,rows,true,o.play) :
        `<p>${esc(label(c,o))} · No statistics recorded yet.</p>`).join("")}</details>` : ""}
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

function trio(sport, p, s, play, extended) {
  const ratio = (a,b) => (s[a] || 0) + " / " + (s[b] || 0);
  const spot = p.position;
  const items = {
    basketball: spot === "PG" ? "points assists turnovers" : ["PF","C"].includes(spot) ? "points rebounds fgm" : "points fgm threePm",
    soccer: spot === "GK" ? "saves goalsAllowed minutes" :
      extended && spot === "DEF" ? "tacklesWon interceptions clearances" :
      extended && spot === "MID" ? "passCompletions keyPasses assists" : "shots shotsOnTarget goals",
    volleyball: spot === "S" ? "assists digs aces" : spot === "L" ?
      (extended ? "digs receptions receptionErrors" : "digs sets aces") :
      spot === "MB" ? "blocks kills attacks" : "kills attackErrors attacks",
    football: {
      QB:"passCompletions passYards passTd", K:"fgMade extraPoints snaps", P:"punts puntYards snaps",
      RB:"rushAttempts rushYards rushTd", WR:"receptions receivingYards receivingTd", TE:"receptions receivingYards receivingTd",
      OL:extended ? "snaps passBlockSnaps" : "snaps", DB:"snaps tackles", DL:"snaps tackles", LB:"snaps tackles",
    }[spot],
    diamond: spot === "P" ? "outs strikeouts earnedRuns" : play === "steal" ? "ab hits steals" : "ab hits runs"
  };
  const attempts = {fgm:"fga",threePm:"threePa",passCompletions:"passAttempts",fgMade:"fgAttempts"};
  const labels = {
    fgm:"Field goals", threePm:"Threes", passCompletions:"Passing", fgMade:"Field goals",
    goalsAllowed:"Allowed", earnedRuns:"Earned runs", ab:"At bats", shotsOnTarget:"On target",
    passTd:"Pass TD", rushTd:"Rush TD", receivingTd:"Rec TD", passBlockSnaps:"Pass blocks",
    attackErrors:"Errors", receptionErrors:"Receive errors", receptions:sport === "volleyball" ? "Received" : "Catches",
    passYards:"Pass yds", rushYards:"Rush yds", receivingYards:"Rec yds", puntYards:"Punt yds", rushAttempts:"Carries",
    extraPoints:"PAT made", steals:sport === "basketball" ? "Steals" : "Steals"
  };
  return (items[sport] || items.diamond).split(" ").map(key => [
    labels[key] || human(key), attempts[key] ? ratio(key, attempts[key]) : s[key], key, attempts[key]
  ]);
}

function statLine(c, side, id, rows, detailed, play) {
  const p = player(c,side,id);
  if (!p) return "";
  const metrics = trio(sportFamily(c.sportKey),p,rows[side].get(id),play,c.game.statsVersion >= 2);
  const heading = detailed ? p.name + " · " + p.positionLabel : c.teams[side].nickname;
  const metric = ([label,n,key,attempt]) => {
    const help = seasonStatHelp({key}, c.sportKey);
    if (help && attempt) help.description += " Shown as successes / attempts so far.";
    return `<div><strong>${esc(n ?? 0)}</strong><span>${helpTerm(label,help)}</span></div>`;
  };
  return `<div class="c7-small">${esc(heading)} &nbsp; / &nbsp; #${esc(p.number)}</div><div class="c7-values">${metrics.map(metric).join("")}</div>`;
}

const columnKeys = {
  basketball:"minutes points fgm fga threePm threePa rebounds assists steals turnovers",
  soccer:"minutes goals shots shotsOnTarget assists saves goalsAllowed",
  volleyball:"sets kills attacks attackErrors assists aces serviceErrors digs blocks",
  football:"snaps passCompletions passAttempts passYards passTd rushAttempts rushYards rushTd receptions receivingYards receivingTd tackles fgAttempts fgMade extraPointAttempts extraPoints punts puntYards",
  baseball:"plateAppearances ab hits runs rbi hr doubles triples walks steals sacHits outs strikeouts earnedRuns hitsAllowed walksAllowed"
};
const newColumns = {
  soccer:"passCompletions passAttempts keyPasses tackles tacklesWon clearances interceptions",
  volleyball:"receptions receptionErrors",
  football:"targets passBlockSnaps inside20",
  baseball:"battingStrikeouts caughtStealing battersFaced putouts fieldingAssists runnersCaught stealsAllowed"
};
function liveRole(f, key, position, extended) {
  if (extended && f === "football" && (position === "QB" && key.startsWith("rush") ||
      position === "RB" && ["targets","receptions","receivingYards","receivingTd"].includes(key))) return false;
  if (f === "soccer" && key !== "minutes") {
    if (["saves","goalsAllowed","shotsFaced","cleanSheets"].includes(key)) return position === "GK";
    if (["tackles","tacklesWon","interceptions"].includes(key)) return ["MID","DEF"].includes(position);
    return key === "clearances" ? position === "DEF" : position !== "GK";
  }
  if (f === "volleyball") {
    if (["kills","attacks","attackErrors","blocks"].includes(key)) return ["OH","MB","OPP"].includes(position);
    if (["receptions","receptionErrors"].includes(key)) return ["L","OH","OPP"].includes(position);
    if (key === "assists") return position === "S";
  }
  if (f === "football" && key !== "snaps") {
    if (["targets","receptions","receivingYards","receivingTd"].includes(key)) return ["RB","WR","TE"].includes(position);
    if (key.startsWith("rush")) return ["QB","RB"].includes(position);
    if (key === "sacksAllowed" || key === "passBlockSnaps") return position === "OL";
    if (key.startsWith("pass") || key === "interceptionsThrown") return position === "QB";
    if (key === "interceptions") return ["LB","DB"].includes(position);
    if (key.startsWith("fg") || key.startsWith("extra")) return position === "K";
    if (key.startsWith("punt") || key === "inside20") return position === "P";
    return ["DL","LB","DB"].includes(position);
  }
  if (["baseball","softball"].includes(f)) {
    if (["outs","strikeouts","earnedRuns","unearnedRuns","hitsAllowed","walksAllowed","battersFaced"].includes(key)) return position === "P";
    if (["stealsAllowed","runnersCaught"].includes(key)) return position === "C";
    if (["putouts","fieldingAssists","errors"].includes(key)) return position !== "P";
    return f === "softball" || position !== "P";
  }
  return true;
}
const human = key => ({ab:"At bats",sacHits:"Sacrifices",hr:"Home runs",rbi:"RBI",fgm:"FG made",fga:"FG attempts",threePm:"3PT made",threePa:"3PT attempts",
  fgMade:"Field goals"}[key] || key.replace(/[A-Z]/g,x => " " + x.toLowerCase()));
export function box(c, end) {
  const rows = totals(c,end);
  const f = sportFamily(c.sportKey), family = f === "softball" ? "baseball" : f;
  const keys = columnKeys[family].split(" ");
  if (c.game.statsVersion >= 2 && newColumns[family]) keys.push(...newColumns[family].split(" "));
  if (c.game.statsVersion >= 3 && family === "basketball") keys.push("ftm","fta","offensiveRebounds");
  if (c.game.statsVersion >= 3 && family === "football") keys.push("interceptions","interceptionsThrown");
  if (c.game.version===3 && family==="baseball") {
    for (const key of ["sacHits","steals","caughtStealing","runnersCaught","stealsAllowed"]) if (keys.includes(key)) keys.splice(keys.indexOf(key),1);
  }
  const appearances = [new Set(),new Set()];
  for (const e of c.game.events.slice(0,end)) {
    if (family === "baseball") e.active.forEach((ids,i) => ids.forEach(id => appearances[i].add(id)));
    for (const [, , delta] of e.deltas) for (const k of Object.keys(delta)) {
      if (k !== "gp" && !keys.includes(k) && seasonStatHelp({key:k}, f)) keys.push(k);
    }
  }
  const cells = (s,p) => keys.map(k => `<td>${p && !liveRole(f,k,p.position,c.game.statsVersion >= 2) && !s[k] ? "—" : s[k] ?? 0}</td>`).join("");
  return c.teams.map((t,i) => {
    const total = {};
    const body = c.players[i].map(p => {
      const s = rows[i].get(p.id);
      if (!Object.keys(s).length && !appearances[i].has(p.id)) return "";
      keys.forEach(k => total[k] = (total[k] || 0) + (s[k] || 0));
      return `<tr><th scope="row">#${esc(p.number)} ${esc(p.name)} · ${esc(p.position)}</th>${cells(s,p)}</tr>`;
    }).join("");
    return `<div class="c7-overflow" tabindex="0"><table><caption>${esc(t.name)}</caption>
      <thead><tr><th>Player</th>${keys.map(k => `<th scope="col">${statTerm(human(k), k, c.sportKey, [], true)}</th>`).join("")}</tr></thead>
      <tbody>${body}</tbody><tfoot><tr><th scope="row">Team</th>${cells(total)}</tr></tfoot></table></div>`;
  }).join("");
}

// Only include plays whose outcome has already appeared on screen.
export function probabilityChart(c, end, interactive = false) {
  const series = [c, ...c.game.events.slice(0,end)], last = series.at(-1);
  const x = i => 42 + 533 * i / Math.max(1,end), y = p => 15 + 102 * (1-p);
  const path = k => series.map((e,i) => (i ? "L" : "M") + x(i).toFixed(1) + " " + y(e[k]).toFixed(2)).join("");
  const calls = c.game.calls.filter(call => call.eventIndex < end);
  const markers = interactive && calls.length > 0;
  // A single dense plot retains every event. Limit only the printed labels,
  // keeping every personal marker addressable with arrows or the timeline.
  let previous = -100;
  const printed = new Set();
  const ticks = series.slice(1).map((e,i) => {
    const pos = x(i+1).toFixed(1), score = e.score.some((n,j) => n !== e.scoreBefore[j]);
    const start = !i || e.period !== series[i].period;
    const show = start && pos - previous > 73 && pos < 545;
    if (show) previous = Number(pos);
    return (start ? `<path d="M${pos} 15V117" stroke="#425b72" stroke-dasharray="2 3"/>` : "") +
      (show ? `<text x="${pos}" y="149">${esc(e.period)}</text>` : "") +
      (e.automatic ? `<path d="M${pos} 128v4" stroke="#acc1d7"/>` : "") +
      (score ? `<path d="M${pos} 121v5" stroke="#6ce6bb" stroke-width="2"/>` : "");
  }).join("");
  return `<figure class="c7-graph"><figcaption><b>${esc(c.teams[0].nickname)} · ${statTerm("Win probability","chance")}</b>
    <span>${esc(percent(last.win))} win${soccer(c) ? " · " + esc(percent(last.draw)) + " draw" : ""}</span></figcaption>
    <svg viewBox="0 0 600 155" role="${markers ? "group" : "img"}" aria-label="Win probability from ${esc(percent(c.win))} to ${esc(percent(last.win))} after ${end} plays">
      ${[0,0.5,1].map(n => `<text x="0" y="${y(n)+4}">${100*n}%</text><path d="M42 ${y(n)}H575" stroke="#38526b"/>`).join("")}
      ${ticks}
      ${soccer(c) ? `<path d="${path("draw")}" stroke-dasharray="5 4" stroke="#acc1d7" stroke-width="2" fill="none"/>` : ""}
      <path d="${path("win")}" stroke="#83d5ff" stroke-width="3" stroke-linejoin="round" fill="none"/>
      <circle r="4" fill="#fff" cx="${x(end)}" cy="${y(last.win)}"/>
      ${calls.map((call,i) => {
        const e = call.event, pos = x(call.eventIndex+1);
        const numbered = calls.length <= 14 && calls.every((other,j) => i === j ||
          Math.hypot(x(other.eventIndex+1) - pos, y(other.afterWin) - y(call.afterWin)) >= (printed.has(j) ? 21 : 14));
        if (numbered) printed.add(i);
        const title = esc(`Call ${i+1} · ${e.period} ${e.clock} · ${optionFor(call).label} · ${percent(call.afterWin)} win`);
        return `<g transform="translate(${pos},${y(call.afterWin)})"${markers ? ` role="button" tabindex="${i ? -1 : 0}" data-c7-marker="${i}" aria-label="${title}"` : ""}>
          <title>${title}</title><circle r="${numbered ? 10 : Math.max(1.5,Math.min(5,180/calls.length))}" fill="#ffcd68"/>
          ${numbered ? `<text text-anchor="middle" y="4" fill="#07101c">${i+1}</text>` : ""}</g>`;
      }).join("")}
    </svg><small>Pregame → ${end} plays · Gold marks your calls · Green ticks show scoring${c.game.version >= 2 ? " · Gray ticks show assistant calls" : ""}${soccer(c) ? " · Dashes show draws" : ""}
    ${markers ? " · Select a call or use the arrow keys and Enter." : ""}</small></figure>`;
}

export function bindProbabilityChart(el) {
  const points = Array.from(el.querySelectorAll("[data-c7-marker]"));
  points.forEach((point,i) => point.addEventListener("keydown", event => {
    if (["Enter"," "].includes(event.key)) {
      event.preventDefault();
      point.dispatchEvent(new MouseEvent("click",{bubbles:true}));
      return;
    }
    const target = {ArrowLeft:i-1, ArrowRight:i+1, ArrowDown:i+1, ArrowUp:i-1, Home:0, End:points.length-1}[event.key];
    if (!Number.isInteger(target)) return;
    event.preventDefault();
    const next = points[Math.max(0,Math.min(points.length-1,target))];
    point.setAttribute("tabindex","-1");
    next.setAttribute("tabindex","0");
    next.focus();
  }));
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

function progress(g, count) {
  const minimum = g.version === 2 ? 8 : 3;
  return count < minimum ? `Coaching decisions · ${count} of ${minimum} required` :
    `${count} personal calls · ${minimum} required ✓`;
}
function possession(c, e) {
  const f = sportFamily(c.sportKey);
  const side = f === "volleyball" ? e.server : e.side;
  if (side == null) return "";
  const action = {volleyball:"serving",basketball:"ball",soccer:"attacking",football:"ball",
    baseball:"batting",softball:"batting"}[f];
  return `${esc(c.teams[side].nickname)} ${action}`;
}
export function playbook(c, call, selected, locked) {
  const e = call.event;
  const close = call.closeReturn === true;
  // At high save rates the whole-number percentages can all look identical.
  const distinct = precision => new Set(call.options.map(o => percent(o.chance,precision))).size;
  const precision = c.game.version >= 2 && distinct(1) > distinct(0) ? 1 : 0;
  return `<div class="c7-small c7-label${close ? " c7-close" : ""}">${close ? "Your call · Close game" : progress(c.game,call.eventIndex === c.game.events.length ? c.game.calls.length : e.callIndex)}
      <span>${possession(c,e)}</span></div><h2>${esc(call.title)}</h2><p class="c7-sub">${esc(call.situation)}</p>
    <div class="c7-fact"><span>${esc(call.contextLabel)}</span><b>${esc(call.contextValue)}</b></div>
    <div class="c7-small c7-legend"><span>Play</span><span>${statTerm(call.metric,"callPlay")}</span></div>
    <div class="c7-options" data-count="${call.options.length}" role="group" aria-label="Choose a play">${call.options.map(o =>
      `<button type="button" data-c7-option="${esc(o.id)}" aria-pressed="${selected?.id === o.id}"${locked ? " disabled" : ""}>
        <i></i><span>${esc(label(c,o))}</span><strong>${esc(o.label)}</strong><b>${esc(percent(o.chance,precision))}</b></button>`).join("")}</div>
    <button type="button" class="c7-run" data-coach-save="choose"${locked || !selected ? " disabled" : ""}>Run this play ${arrow}</button>
    <p class="c7-caption" aria-live="polite">${esc(selected?.description || "Select a play to preview its routes.")}</p>`;
}

const units = {
  basketball:"possessions", soccer:"attacks and defensive situations",
  volleyball:"serves and rallies", football:"snaps and special teams plays",
  baseball:"plate appearances, pitching and baserunning plays",
  softball:"plate appearances, pitching and baserunning plays"
};
const pace = {
  0:"Assistant handles play", 25:"Key situations", 50:"About half", 75:"Most opportunities", 100:"Every opportunity"
};
const returnHint = enabled => enabled ? "Control returns for critical late plays, even at 0%." :
  "Simulate Rest of Game finishes without interruptions.";
const unlocked = g => g.version === 2 && g.calls.length >= 8;
export function coachingControls(c, view, blocked = false) {
  const g = c.game;
  if (!unlocked(g) || !g.pending) return "";
  const first = g.awaitingControls, frequency = view.frequency ?? g.frequency ?? 50;
  const close = view.returnClose ?? g.returnClose ?? true, disabled = blocked ? " disabled" : "";
  return `<div class="c7-controls${first ? " c7-unlocked" : ""}">
    ${first ? `<div class="c7-small c7-label">✓ 8 required decisions complete</div><h2>Coaching controls</h2>
      <p>How much of the remaining game would you like to coach?</p>` : ""}
    <label class="c7-frequency">
      <span>Coach <b data-c7-amount>${frequency}% · ${pace[frequency]}</b></span>
      <input type="range" min="0" max="100" step="25" value="${frequency}" data-c7-frequency
        aria-label="Share of eligible coaching opportunities" aria-valuetext="${frequency}% · ${pace[frequency]}"${disabled}>
      <span class="c7-stops" aria-hidden="true">${[0,25,50,75,100].map(n => `<span>${n}%</span>`).join("")}</span>
      <small>${first ? "Eligible" : "After this call · eligible"} ${units[sportFamily(c.sportKey)]}</small>
    </label>
    <div class="c7-close-setting">
      <label><input type="checkbox" data-c7-return${close ? " checked" : ""}${disabled}>Return control to me in close-game situations</label>
      <small data-c7-handoff aria-live="polite">${returnHint(close)}</small>
    </div>
    <div class="c7-control-actions">
      ${first ? `<button type="button" class="c7-run" data-coach-save="continue"${blocked || !frequency ? " disabled" : ""}>Continue Coaching ${arrow}</button>` : ""}
      <button type="button" data-coach-save="simulate"${disabled}>Simulate Rest of Game</button>
    </div>
  </div>`;
}

// Only the recorded personal call and the subsequent interval contribute to
// this strip. Volleyball's points restart with each set, so show sets too.
export function recap(c, prior = false) {
  const g = c.game, call = g.calls.at(prior ? -2 : -1);
  if (!call) return "";
  const limit = prior ? g.calls.at(-1).eventIndex : g.events.length;
  const e = g.events[call.eventIndex], n = limit - call.eventIndex - 1;
  const end = g.events[limit-1], family = sportFamily(c.sportKey);
  const scores = play => family === "volleyball" ? `${esc(play.period)} · ${play.score.join("–")} (sets ${esc(play.clockEnd)})` : play.score.join("–");
  const unit = {soccer:"play",volleyball:"rally",football:"play",basketball:"possession"}[family] || "play";
  const count = n + " " + (n === 1 ? unit : unit === "rally" ? "rallies" : unit + "s");
  const [ours,theirs] = end.score.map((v,i) => v - e.score[i]);
  const interval = family === "volleyball" ? count :
    ours === theirs ? count + (ours ? " · " + ours + " apiece" : " without a score") :
    ours > theirs ? `You outscored ${esc(c.teams[1].nickname)} ${ours}–${theirs}` :
      `${esc(c.teams[1].nickname)} outscored you ${theirs}–${ours}`;
  return `<div class="c7-lookback" data-c7-${prior ? "prior" : "recap"} hidden>
    <div><strong>Your last call</strong> ${esc(e.outcome)}
      <span>${statTerm("Win chance","chance")} ${esc(percent(call.win))} → ${esc(percent(call.afterWin))}</span></div>
    ${n ? `<div><strong>Since your last call</strong> ${interval} <span>${scores(e)} → ${scores(end)}</span></div>` : ""}
    </div>`;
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
  const call = e.callIndex == null ? null : c.game.calls[e.callIndex];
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
  return `<div class="c7-small c7-label">${final ? "Final score" : result ? "Play result" : "Live coverage"}
    <span>${e.automatic ? "Assistant coach" : call ? "Your call " + (e.callIndex+1) : ""}</span></div>
    <h2>${esc(title)}</h2><p class="c7-sub${result ? " c7-accent" : ""}">${esc(result ? e.outcome : e.description)}</p>
    ${call && result ? `<p class="c7-swing">${statTerm("Win chance","chance")} · ${esc(percent(call.win))} → ${esc(percent(call.afterWin))}</p>` : ""}
    <div class="c7-comment"><div class="c7-small">Play-by-play</div>
    <ol>${beats.slice(0,4).map(([at,desc]) => `<li>${at.includes(":") || at.includes(".") ? "<time>"+esc(at)+"</time>" : ""}<span>${esc(desc)}</span></li>`).join("")}</ol></div>
    <div class="c7-key">${statLine(c,e.side,e.playerId,rows,false,e.play)}</div>`;
}

export function broadcast(c,view,{readOnly, blocked} = {}) {
  const g = c.game, live = view.replay == null, editable = live && !readOnly;
  // Retain the preview's dimensions through the wipe. Replace its summary
  // only when the just-committed call has been shown or skipped.
  const playing = live && (view.justCalled || view.cursor?.personal);
  return `<section class="c7-stage" aria-label="ASPN Game Day"${playing && g.calls.length > 8 ? " data-c7-paced" : ""}>
    ${playing ? recap(c,true) : ""}
    ${live ? recap(c) : ""}
    <div class="c7-screen">${scoreboard(c)}
      <div class="c7-track"><div class="c7-field"><canvas width="864" height="838" aria-label="Overhead view of the play"></canvas>
        <div class="c7-targets"></div></div></div>
      <div class="c7-panel"></div>
    </div>
    ${editable && unlocked(g) && g.pending && !g.awaitingControls ?
      `<div data-c7-controls hidden>${coachingControls(c,view,blocked)}</div>` : ""}
    <div class="c7-tools">
      <button type="button" data-c7-action="pause">Pause</button>
      <button type="button" data-c7-action="normal">1×</button>
      <button type="button" data-c7-action="fast">4×</button>
      <button type="button" data-c7-action="skip">Next decision</button>
      <button type="button" data-c7-action="chance" hidden>Compare risks</button>
      <button type="button" data-c7-action="chart">Win chance</button>
      <button type="button" data-c7-action="stats">Stats</button>
      <button type="button" data-c7-action="log">Play-by-play</button>
      <button type="button" data-c7-action="watch" hidden>Watch recorded plays</button>
      <button type="button" data-c7-action="again" hidden>Replay</button>
      <button type="button" data-c7-action="back" hidden>Return to game</button>
      ${!live ? '<button type="button" data-c7-action="return">Back to review</button>' : editable ?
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
export function startCursor(g, view, reduced = false) {
  if (view.replay != null && g.events.length) {
    const start = view.replay;
    return {index:start, seconds:0, start, limit:view.replaySingle ? start+1 : g.events.length};
  }
  // The current position is authoritative on refresh. Only a newly committed
  // personal call is played automatically, even in a legacy game.
  const last = view.justCalled && !reduced && g.calls.at(-1);
  return {index:last ? last.eventIndex : g.events.length, seconds:0, personal:!!last};
}
export function frameAt(g, cursor) {
  const limit = cursor.limit ?? g.events.length;
  const atEnd = cursor.index >= limit;
  const waiting = atEnd && !!g.pending && cursor.limit == null;
  const index = waiting ? limit : Math.min(cursor.index, limit - 1);
  const call = waiting ? g.pending : g.events[index].callIndex == null ? null : g.calls[g.events[index].callIndex];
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
  const limit = cursor.limit ?? g.events.length;
  if (skip) { cursor.index = limit; cursor.seconds = 0; }
  cursor.seconds += seconds;
  while (cursor.index < limit) {
    const e = g.events[cursor.index], duration = e.seconds + (e.callIndex == null ? 0 : 0.45);
    if (cursor.seconds < duration) break;
    cursor.seconds -= duration;
    cursor.index = cursor.personal ? limit : cursor.index + 1;
  }
  return frameAt(g,cursor);
}

export function transcript(c,end = c.game.events.length,watch = false) {
  return `<ol class="c7-transcript" reversed>${c.game.events.slice(0,end).reverse().map((e,i) =>
    `<li><b>${esc(e.period)} · ${esc(e.clockEnd)} · ${esc(c.teams[e.side].nickname)} · ${e.score.join("–")}</b>
      ${e.automatic ? " · Assistant coach" : e.callIndex != null ? " · Your call " + (e.callIndex+1) : ""}
      <p>${esc(e.title)} · ${esc(e.outcome)}
      ${watch ? `<button type="button" data-c7-watch="${end-i-1}" aria-label="Replay play ${end-i}">Replay</button>` : ""}</p></li>`
  ).join("") || "<li>Opening play</li>"}</ol>`;
}

export function callAction(g, view, step, optionId) {
  const change = {stage:"call", step, index:g.calls.length};
  if (!g.pending) return null;
  if (step === "choose") {
    if (g.awaitingControls || !g.pending.options.some(o => o.id === optionId)) return null;
    change.optionId = optionId;
  } else if (!unlocked(g) || step !== "simulate" && !(step === "continue" && g.awaitingControls)) return null;
  if (unlocked(g)) {
    change.frequency = step === "simulate" ? 0 : view.frequency ?? g.frequency;
    change.returnClose = view.returnClose ?? g.returnClose;
    if (![0,25,50,75,100].includes(change.frequency) || typeof change.returnClose !== "boolean" ||
        step === "continue" && !change.frequency) return null;
  }
  return change;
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
  let cursor = view.cursor ||= startCursor(g,view,reduced);
  delete view.justCalled;
  let saving = false;
  const submit = change => {
    if (!change || blocked || saving || readOnly || replay || disposed || cursor.limit != null) return;
    saving = true;
    save(change);
  };
  const controls = at("controls"), summary = at("recap"), prior = at("prior");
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
      const stats = trio(sportFamily(c.sportKey),player(c,p.side,p.id),rows[p.side].get(p.id),null,c.game.statsVersion >= 2);
      button.title = button.getAttribute("aria-label") + " · " + stats.map(([name,n]) => name + " " + (n || 0)).join(" · ");
    });
  }

  function showDetail(title,html) {
    dialog.querySelector("h3").textContent = title;
    dialog.querySelector("section").innerHTML = html;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
  }
  // Focusing the toolbar can scroll the score strip out of view. Keep a
  // laptop broadcast together, but leave stacked phone controls in reach.
  function alignBroadcast() {
    if (!readOnly && !blocked) {
      stage.scrollIntoView?.({block:"start",behavior:"instant"});
    }
  }
  function tools() {
    const watching = cursor.limit != null;
    const waiting = frame.phase === "preview" && !g.awaitingControls;
    const stopped = frame.atEnd || frame.final;
    const state = at("state");
    const status = frame.final ? "Final" : cursor.paused || pinned ? "Paused" : watching ? "Replay" :
      frame.phase === "preview" ? g.awaitingControls ? "Controls" : "Your call" :
      frame.phase === "result" ? "Result" : "In play";
    if (state.dataset.status !== status) {
      state.dataset.status = status;
      state.textContent = status;
    }
    if (finish) { finish.hidden = !frame.final || watching; finish.disabled = blocked; }
    if (summary) summary.hidden = watching || !(frame.atEnd || frame.final);
    if (prior) prior.hidden = watching || frame.atEnd || frame.final;
    if (controls) controls.hidden = !waiting;
    at('action="watch"').hidden = watching || !stopped || !g.events.length;
    at('action="again"').hidden = !watching || !stopped;
    at('action="back"').hidden = !watching || replay || cursor === view.cursor;
    for (const name of ["pause","normal","fast","skip"]) at('action="'+name+'"').hidden = stopped;
    risks.hidden = !waiting;
    pause.textContent = cursor.paused ? "Resume" : "Pause";
    for (const [name,speed] of [["normal",1],["fast",4]]) at('action="'+name+'"').setAttribute("aria-pressed",view.speed === speed);
    skip.textContent = watching ? "Skip replay" : "Skip animation";
    chart.textContent = "Win chance " + percent(frame.phase === "preview" ? frame.call.win : frame.end ? g.events[frame.end - 1].win : c.win);
  }
  function paint(now) {
    const {event:e,phase,call,selection,t,index,end,final} = frame;
    const preview = phase === "preview" || phase === "wipe", result = phase === "result";
    const key = preview ? phase + index : [index,phase,e.beats.filter(([at]) => at <= t).length].join("-");
    if (end !== credited) {
      rows = totals(c,end);
      credited = end;
    }
    if (drawn !== key) {
      drawn = key;
      panel.scrollTop = 0;
      if (phase === "preview" && g.awaitingControls && !readOnly) {
        panel.innerHTML = coachingControls(c,view,blocked);
        at("live").textContent = "Eight required decisions complete. Choose your coaching frequency.";
      } else if (preview) {
        panel.innerHTML = playbook(c,call,selection,blocked || readOnly || phase === "wipe");
        if (readOnly || cursor.limit != null) panel.querySelector(".c7-run")?.remove();
        at("live").textContent = (call.closeReturn ? "Control returned in a close game. " : "") + call.title + ". " +
          e.period + " " + e.clock + " · " + e.scoreBefore.join("–") + ". " + call.situation;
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
  function watch(start, limit) {
    if (!Number.isInteger(start) || start < 0 || start >= limit || limit > g.events.length || disposed) return;
    pinned = null;
    cursor = {start,index:start,seconds:0,limit};
    if (dialog.open) dialog.close();
    drawn = "";
    update();
    alignBroadcast();
  }
  stage.addEventListener("input",event => {
    if (blocked || readOnly || replay || !unlocked(g) || frame.phase !== "preview") return;
    const input = event.target;
    if (input.matches("[data-c7-frequency]")) {
      view.frequency = Number(input.value);
      const value = view.frequency + "% · " + pace[view.frequency];
      input.setAttribute("aria-valuetext",value);
      at("amount").textContent = value;
      const next = stage.querySelector('[data-coach-save="continue"]');
      if (next) next.disabled = !view.frequency;
    }
    if (input.matches("[data-c7-return]")) {
      view.returnClose = input.checked;
      at("handoff").textContent = returnHint(input.checked);
    }
  });
  stage.addEventListener("click",event => {
    const button = event.target.closest("button");
    if (!button || button.disabled || disposed) return;
    if (button.dataset.c7Watch != null) {
      const index = Number(button.dataset.c7Watch);
      if (index < frame.end) watch(index,index+1);
      return;
    }
    if (blocked || readOnly || replay || frame.phase !== "preview") return;
    const step = button.dataset.coachSave;
    if (button.dataset.c7Option) {
      cursor.selected = button.dataset.c7Option;
      const o = frame.call.options.find(o => o.id === cursor.selected);
      panel.querySelectorAll("[data-c7-option]").forEach(el => el.setAttribute("aria-pressed",el === button));
      panel.querySelector(".c7-caption").textContent = o.description;
      panel.querySelector(".c7-run").disabled = false;
      alignBroadcast();
      update();
    } else if (step) submit(callAction(g,view,step,frame.selection?.id));
  });
  dialog.addEventListener("close", () => { clearFocus(); update(); alignBroadcast(); });
  at("close").addEventListener("click",() => dialog.close());
  finish?.addEventListener("click", () => {
    if (frame.final) submit({stage:"finish",step:"finish"});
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
        delete view.replaySingle;
        delete view.cursor;
        if (document.fullscreenElement === root) void document.exitFullscreen();
        root.classList.remove("c7-expanded");
        rerender();
        root.querySelector(".c7-content")?.scrollIntoView({block:"start"});
        return;
      case "watch": return watch(0,frame.end);
      case "again": return watch(cursor.start,cursor.limit);
      case "back":
        cursor = view.cursor;
        drawn = "";
        break;
      case "pause": cursor.paused = !cursor.paused; break;
      case "normal": view.speed = 1; break;
      case "fast": view.speed = 4; break;
      case "skip":
        cursor.paused = false;
        moveCursor(g,cursor,0,true);
        break;
      case "chance": return showDetail(call.title,breakdown(c,call));
      case "chart": return showDetail("Live win probability",probabilityChart(c,end));
      case "stats": return showDetail("Game statistics",box(c,end));
      case "log": return showDetail("Play-by-play",transcript(c,end,true));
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
