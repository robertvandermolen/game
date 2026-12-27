// The staff's selections are frozen on the posted game. Opening a clip,
// watching a replay or comparing options never changes the practice draft.
import { escapeText as esc } from "./athletic-type.js?v=20261221-week2";
import { statTerm, helpTerm } from "./stat-help.js?v=20261226-facility";
import { percent } from "./coach-broadcast.js?v=20261226-facility";
import { sportFamily, sportLabel } from "./catalog.js?v=20261221-week2";
import { workingNotice } from "./working.js?v=20261223-progress";

export const isFilmRoom = c => c.game?.version === 3 && c.game.finished &&
  (c.stage === "review" || (c.stage === "complete" && c.review?.version === "film-v1"));
const filmFor = c => c.film || c.review;
const source = c => filmFor(c)?.clips || [];
const owner = e => e.automatic ? "Staff call" : "Your call";
const hasFilm = clip => Number.isInteger(clip.anchor);
export const canReplay = c => !isFilmRoom(c) || source(c).some(hasFilm);
const phase = (c,clip) => sportFamily(c.sportKey)==="volleyball" ? clip.phase+" · "+clip.score.join("–") : clip.phase;
const disabled = b => b ? " disabled" : "";
const selected = (c,view) => c.review || (view.practice?.recording === filmFor(c)?.recording ? view.practice : null);
const drill = clip => helpTerm(clip.drill, { name:clip.drill, description:clip.help });
const playIcon = '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M3 1.3v13.4L14 8z"/></svg>';
const sign = n => '<span class="fr-number" aria-hidden="true">' + n + '</span>';

function graph(c) {
  const clips = source(c).filter(hasFilm), events = c.game.events;
  const soccer = sportFamily(c.sportKey) === "soccer";
  const path = key => [c,...events].map((row,i) =>
    (i ? "L" : "M") + (1000*i/Math.max(1,events.length)).toFixed(3) + " " + (100*(1-row[key])).toFixed(3)).join("");
  const line = (name,key) => '<span class="fr-'+key+'">'+statTerm(name,key === "win" ? "chance" : "callDraw",c.sportKey)+'</span>';
  return `<figure class="fr-graph">
    <figcaption>${line("Win probability","win")}${soccer ? line("Draw probability","draw") : ""}</figcaption>
    <div class="fr-plot">
      <div class="fr-axis" aria-hidden="true"><span>100%</span><span>50%</span><span>0%</span></div>
      <svg viewBox="0 0 1000 100" preserveAspectRatio="none" role="img"
        aria-label="Your win probability from ${esc(percent(c.win))} to ${esc(percent(c.game.win))} over ${events.length} plays${soccer ? ', draw probability from '+esc(percent(c.draw))+' to '+esc(percent(c.game.draw)) : ''}">
        <path d="M0 0H1000M0 50H1000M0 100H1000" stroke="#385471"/>
        ${soccer ? `<path d="${path("draw")}" stroke="#edf4fa" stroke-width="2" stroke-dasharray="5 4"/>` : ""}
        <path d="${path("win")}" stroke="#79d3ff" stroke-width="2.5"/>
        ${clips.map((_,i) => `<path data-fr-guide="${i}" stroke="#ffce6a" stroke-dasharray="3 3"/>`).join("")}
      </svg>
      ${clips.map(({id,anchor,title,phase},i) => `<button type="button" data-fr-marker="${i}" aria-controls="fr-${esc(id)}"
        aria-label="Watch clip ${i+1} · ${esc(phase)} · ${esc(title)} · ${esc(percent(events[anchor].win))} win probability after the play">${sign(i+1)}</button>
        <span data-fr-point="${i}" aria-hidden="true"></span>`).join("")}
    </div>
    <div class="fr-axis-x"><span>${statTerm("Pregame","eloWin",c.sportKey)} ${esc(percent(c.win))}</span>
      <span>${events.length} plays</span><span>Final</span></div>
  </figure>`;
}

// Keep the clickable numbers separate even at phone widths. Leader lines
// always end at the actual, unshifted after-play point on the graph.
function placeMarkers(root,c) {
  const plot = root.querySelector(".fr-plot"), clips = source(c).filter(hasFilm);
  if (!clips.length) return;
  const markers = plot.querySelectorAll("[data-fr-marker]");
  const layout = () => {
    const width = plot.getBoundingClientRect().width;
    if (!width) return;
    const gap = Math.min(44,width/clips.length);
    let previous = -gap/2;
    clips.forEach(({anchor},i) => {
      const x = (anchor+1)/c.game.events.length, y = 1-c.game.events[anchor].win;
      const center = Math.max(previous+gap, Math.min(x*width, width-gap*(clips.length-i-.5)));
      previous = center;
      markers[i].style.left = center+"px";
      const dot = plot.querySelector('[data-fr-point="'+i+'"]');
      dot.style.left = x*100+"%";
      dot.style.top = y*100+"%";
      const guide = plot.querySelector('[data-fr-guide="'+i+'"]');
      guide.setAttribute("d",`M${1000*center/width} -8L${1000*x} 0V${100*y}`);
    });
  };
  layout();
  if (typeof ResizeObserver === "undefined") return;
  const observer = new ResizeObserver(layout);
  observer.observe(plot);
  return () => observer.disconnect();
}

function card(c,clip,i,editable,blocked) {
  const taped = hasFilm(clip), key = esc(clip.id);
  const frame = taped ? `<button type="button" class="fr-frame" data-fr-watch="${i}" aria-controls="fr-${key}"
      aria-expanded="false" aria-label="Watch clip ${i+1} · ${esc(clip.title)}">
      <canvas width="824" height="640" aria-hidden="true"></canvas>
      <span class="fr-still-status"><span class="work-spinner"></span>Opening film…</span>
      <span class="fr-phase">${sign(i+1)} ${esc(phase(c,clip))}</span>
      <span class="fr-watch-label">${playIcon} Watch clip ${i+1}</span>
    </button>` : '<b class="c7-kicker">Team totals</b>';
  const practice = editable ? `<button type="button" class="fr-pick" data-fr-pick="${i}" aria-pressed="false"
    aria-label="Practice this drill · ${esc(clip.drill)}" aria-controls="fr-practice"${disabled(blocked)}>Practice this</button>` : "";
  return `<article class="fr-card" data-fr-card="${i}">${frame}
    <div class="fr-copy">
      <h3>${esc(clip.title)}</h3>
      <span>${taped ? owner(c.game.events[clip.anchor]) : esc(clip.context)} · ${esc(clip.action)}</span>
      <p>${esc(clip.outcome)}</p>
    </div>
    <div class="fr-card-foot"><div><small>Drill</small>${drill(clip)}</div>${practice}
      ${c.review?.clipId === clip.id ? "<b>Scheduled</b>" : ""}</div>
  </article>`;
}

function compare(c,clip) {
  const event = c.game.events[clip.anchor], call = c.game.calls[event.callIndex];
  const chance = (value,after) => [value,after].every(Number.isFinite)
    ? esc(percent(value))+" → "+esc(percent(after)) : "Unavailable";
  const count = clip.total > 0 && clip.n > 0 ? `<p>Our team chose “${esc(clip.action)}” on
    ${helpTerm(clip.n+" of "+clip.total,{name:"Calls with the same choices",description:"Times you or the staff chose this option out of matching opportunities in this game. The count describes the choices, regardless of their results."})}
    matching occasions with these options. This counts calls, including staff calls.</p>` : "";
  const estimate = clip.origin === "reconstructed" ? "Estimates reconstructed from the recorded situation." : "Estimates recorded before the play.";
  return `<details class="fr-compare"><summary>Compare</summary>
    ${clip.options.length ? `<p>${estimate} ${clip.comparable ? statTerm(clip.metric,"callPlay",c.sportKey) : "These choices have different targets."}</p>
    ${clip.options.map((o,i) => `<div class="fr-option">
      <strong>${esc(o.label)}${i===clip.choice ? " · "+owner(event) : ""}</strong>
      <span>${!clip.comparable && o.target ? statTerm(o.target,"callPlay",c.sportKey)+" " : ""}
        ${esc(o.display || (Number.isFinite(o.chance) ? percent(o.chance) : "Unavailable"))}</span>
      ${o.description ? `<small>${esc(o.description)}</small>` : ""}
    </div>`).join("")}` : ""}
    ${count}
    <p>Before → after this play<br>${statTerm("Win probability","chance",c.sportKey)} ${chance(clip.win,event.win)}
      ${sportFamily(c.sportKey)==="soccer" ? "<br>"+statTerm("Draw probability","callDraw",c.sportKey)+" "+chance(clip.draw,event.draw) : ""}</p>
    <small>These game estimates reflect the recorded situation. We can’t know how another call would have played out.</small>
    ${call ? '<small>See your decision timeline in Game archive for the full calculation.</small>' : ""}
  </details>`;
}

function transcript(c,clip) {
  const events = c.game.events.slice(clip.start,clip.end+1);
  const names = [new Set(),new Set()];
  for (const e of events) for (const [side,id,d] of e.deltas) {
    if (Object.keys(d).some(k => !["gp","minutes","sets","snaps","passBlockSnaps"].includes(k) && d[k])) names[side].add(id);
  }
  return `<details><summary>Sequence transcript</summary>
    <ol>${events.map((e,j) => `<li${clip.start+j===clip.anchor ? ' class="fr-anchor"' : ""}>
      <b>${esc(e.period)} · ${esc(e.scoreBefore.join("–"))} · ${owner(e)}</b>
      <p>${esc(e.title)} · ${esc(e.outcome)}</p>
    </li>`).join("")}</ol>
    ${names.map((ids,i) => ids.size ? `<p>${esc(c.teams[i].name)} · ${esc(c.players[i].filter(p=>ids.has(p.id)).map(p=>"#"+p.number+" "+p.name).join(" · "))}</p>` : "").join("")}
  </details>`;
}

function viewer(c,clip,i,editable,blocked) {
  if (!hasFilm(clip)) return "";
  const choice = clip.options[clip.choice], event = c.game.events[clip.anchor];
  const target = choice?.target || (clip.comparable ? clip.metric : "");
  const before = clip.score.join("–"), after = event.score.join("–");
  const score = sportFamily(c.sportKey)==="volleyball" ? "" : before+(before===after ? "" : " → "+after)+" · ";
  const chance = target && Number.isFinite(choice?.chance) && !choice.display ?
    `<p class="fr-estimate">${statTerm(target,"callPlay",c.sportKey)} <b>${esc(percent(choice.chance))}</b>
      <small>${clip.origin==="reconstructed" ? "Reconstructed estimate" : "Pre-play estimate"}</small></p>` : "";
  return `<section class="fr-viewer" hidden id="fr-${esc(clip.id)}" data-fr-panel="${i}" tabindex="-1" aria-label="Clip ${i+1} · ${esc(clip.title)}">
    <div class="fr-monitor">
      <div class="fr-screen">
        <canvas width="1236" height="960" role="img" aria-label="Overhead replay · ${esc(clip.action)} · ${esc(clip.outcome)}"></canvas>
        <div data-fr-busy hidden>${workingNotice("Opening replay…")}</div>
      </div>
      <div class="fr-controls">
        <button type="button" data-fr-replay>Replay</button>
        <button type="button" data-fr-pause hidden>Pause</button>
        <button type="button" data-fr-skip hidden>Skip</button>
        ${clip.anchor>clip.start || c.sportKey!=="football" && clip.end>clip.anchor ? '<button type="button" data-fr-full>Full sequence</button>' : ""}
      </div>
      <span data-fr-caption role="status"></span>
    </div>
    <div class="fr-notes">
      <div class="fr-heading"><b class="c7-kicker">Clip ${i+1} · ${esc(phase(c,clip))}</b><button type="button" data-fr-close>Close</button></div>
      <h3>${esc(clip.title)}</h3>
      <p>${esc(score+clip.context)}</p>
      <p class="fr-action">${owner(event)} · ${esc(clip.action)}</p>
      ${chance}
      <p class="fr-observed">${esc(clip.outcome)}</p>
      ${compare(c,clip)}${transcript(c,clip)}
      ${editable ? `<button type="button" class="fr-pick" data-fr-pick="${i}" aria-pressed="false" aria-controls="fr-practice"${disabled(blocked)}>Practice this drill · ${esc(clip.drill)}</button>` : ""}
    </div>
  </section>`;
}

function schedule(c,view,blocked) {
  const clips = source(c), plan = selected(c,view);
  const clip = clips.find(k=>k.id===plan?.clipId);
  if (!clip) return "";
  const choice = clip.emphases.find(e=>e.id===plan.emphasisId);
  const text = "30 minutes · "+clip.drill+(choice ? " · "+choice.label : "");
  if (c.review) return `<div class="fr-booked"><b class="c7-kicker">Practice scheduled</b>
    <h3>${esc(text)}</h3><p>${esc(choice.detail)}</p></div>`;
  return `<h3 tabindex="-1">What will you emphasize?</h3>
    <div class="fr-choices" role="group" aria-label="Choose one emphasis for ${esc(clip.drill)}">
      ${clip.emphases.map(e=>`<button type="button" data-fr-emphasis="${esc(e.id)}" aria-pressed="${e===choice}"${disabled(blocked)}>
        <b>${esc(e.label)}</b><span>${esc(e.detail)}</span></button>`).join("")}
    </div>
    <div class="fr-plan">
      <div role="status"><small>${choice ? "Unsaved · Final once scheduled" : "Choose one emphasis"}</small><strong>${esc(text)}</strong></div>
      <button type="button" data-coach-save="review"${disabled(!choice || blocked)}>Schedule practice</button>
    </div>`;
}

export function filmRoom(c,view,{readOnly,blocked},scoreboard,archive) {
  const clips = source(c), editable = !c.review && !readOnly;
  const totals = clips[0]?.origin === "totals";
  const question = totals ? (c.review ? "Revisit the evidence behind your practice plan." : "Which technique gets tomorrow’s 30 minutes?") :
    c.review ? "Revisit the plays behind your practice plan." :
      "Tomorrow we have 30 minutes for one drill. Which situation gets the time?";
  const intro = totals ? "The film was unavailable. Use the recorded team totals." :
    "We watched the whole "+(["soccer","volleyball"].includes(sportFamily(c.sportKey)) ? "match." : "game.");
  return `<section class="fr-room">
    <div class="fr-board">${scoreboard}${graph(c)}</div>
    <div class="fr-intro"><div><b class="c7-kicker">${esc(sportLabel(c.sportKey))} · Round ${c.round} · <span>${esc(c.date)}</span></b>
      <h2>Film Room</h2></div>
      ${clips.length ? `<p>${intro} <strong>${question}</strong></p>` : ""}</div>
    ${clips.length ? `<div class="fr-cards" data-count="${clips.length}">
      ${clips.map((clip,i)=>card(c,clip,i,editable,blocked)+viewer(c,clip,i,editable,blocked)).join("")}</div>
      <div id="fr-practice">${c.review || editable ? schedule(c,view,blocked) : ""}</div>` :
      '<p role="alert">We couldn’t verify the game film or team totals. Reload your saved game. If this continues, contact your instructor. Your final stays on file.</p>'}
    <details class="fr-archive"><summary>Game archive</summary>${archive}</details>
  </section>`;
}

export function bindFilmRoom(root,c,view,{blocked,readOnly,save}) {
  const clips = source(c), q = s=>root.querySelector(s);
  const disconnect = placeMarkers(root,c);
  const each = (s,fn) => root.querySelectorAll(s).forEach(fn);
  const panel = i => q('[data-fr-panel="'+i+'"]');
  const poster = i => q('[data-fr-watch="'+i+'"]');
  let disposePlayer, requested = 0, disposed = false, saving = false;
  let restoreFocus;
  const practice = q("#fr-practice");
  function stop() {
    requested++;
    disposePlayer?.();
    disposePlayer = null;
  }
  function syncSelection() {
    const id = selected(c,view)?.clipId;
    each("[data-fr-pick]",b=>b.setAttribute("aria-pressed",String(id===clips[b.dataset.frPick].id)));
  }
  function controls() {
    const scheduleButton = q('[data-coach-save="review"]');
    each("[data-fr-emphasis]",b=>b.addEventListener("click",()=>{
      if (blocked || readOnly || c.review || saving) return;
      view.practice.emphasisId = b.dataset.frEmphasis;
      each("[data-fr-emphasis]",option=>option.setAttribute("aria-pressed",String(option===b)));
      scheduleButton.disabled = false;
      const chosen = clips.find(k=>k.id===view.practice.clipId);
      const summary = q(".fr-plan");
      summary.querySelector("strong").textContent = "30 minutes · "+chosen.drill+" · "+chosen.emphases.find(e=>e.id===b.dataset.frEmphasis).label;
      summary.querySelector("small").textContent = "Unsaved · Final once scheduled";
      summary.scrollIntoView?.({block:"nearest"});
    }));
    scheduleButton?.addEventListener("click",()=>{
      if (blocked || readOnly || c.review || saving) return;
      const plan = selected(c,view), clip = clips.find(k=>k.id===plan?.clipId);
      if (!clip?.emphases.some(e=>e.id===plan.emphasisId)) return;
      saving = true;
      scheduleButton.disabled = true;
      const {version,gameId,recording} = filmFor(c);
      save({stage:"review",step:"review",version,gameId,recording,clipId:clip.id,emphasisId:plan.emphasisId});
    });
  }
  each("[data-fr-pick]",b=>b.addEventListener("click",()=>{
    if (blocked || readOnly || c.review || saving) return;
    const clip = clips[b.dataset.frPick];
    if (selected(c,view)?.clipId !== clip.id) {
      view.practice = {recording:filmFor(c).recording, clipId:clip.id};
      practice.innerHTML = schedule(c,view,blocked);
      controls();
      syncSelection();
    }
    practice.querySelector("h3").focus({preventScroll:true});
    practice.scrollIntoView?.({block:"nearest"});
  }));
  syncSelection();
  controls();

  // No live game or save channel is mounted for a Film Room clip.
  // Request only the display module, and only for an actual recording.
  const posters = [...root.querySelectorAll("[data-fr-watch]")].map(b=>b.querySelector("canvas"));
  const ready = posters[0]?.getContext && import("./film-replay.js?v=20261226-facility").then(module=>{
    if (disposed) return;
    module.paintPosters(c,clips,posters);
    each(".fr-still-status",s=>s.hidden=true);
    return module;
  }).catch(()=>{
    if (disposed) return;
    each(".fr-still-status",s=>s.textContent="Read the play");
    each("[data-c7-watch], [data-c7-replay]",b=>b.hidden=true);
    each(".fr-watch-label",s=>s.hidden=true);
    each("[data-fr-watch]",b=>b.setAttribute("aria-label",b.getAttribute("aria-label").replace("Watch clip","Read clip")));
  });
  function update(i) {
    each("[data-fr-panel]",p=>p.hidden=Number(p.dataset.frPanel)!==i);
    for (const key of ["watch","marker"]) each("[data-fr-"+key+"]",b=>{
      b.setAttribute("aria-expanded",String(Number(b.dataset[key==="watch" ? "frWatch" : "frMarker"])===i));
    });
  }
  function play(i,full=false,standby=false) {
    stop();
    const request = requested, el = panel(i);
    const busy = el.querySelector("[data-fr-busy]");
    busy.hidden = false;
    Promise.resolve(ready).then(module=>{
      if (disposed || requested!==request) return;
      busy.hidden = true;
      if (!module) {
        el.querySelector(".fr-monitor").hidden = true;
        el.querySelector("details:last-of-type")?.setAttribute("open","");
        return;
      }
      disposePlayer = module.playClip(c,clips[i],el,full,standby);
    });
  }
  function open(i,button,full=false,standby=false) {
    restoreFocus = button;
    view.filmOpen = clips[i].id;
    update(i);
    const el = panel(i);
    if (!standby) {
      el.focus({preventScroll:true});
      el.scrollIntoView?.({block:"start"});
    }
    play(i,full,standby);
  }
  function close() {
    stop();
    delete view.filmOpen;
    update(-1);
    restoreFocus?.focus();
  }
  clips.forEach((clip,i)=>{
    if (!hasFilm(clip)) return;
    const marker = q('[data-fr-marker="'+i+'"]');
    const copy = q('[data-fr-card="'+i+'"]').querySelector(".fr-copy");
    copy.addEventListener("click",()=>open(i,poster(i)));
    for (const b of [poster(i),marker]) b.addEventListener("click",()=>open(i,b));
    const el = panel(i);
    el.querySelector("[data-fr-close]").addEventListener("click",close);
    el.addEventListener("keydown",e=>{if(e.key==="Escape"){e.preventDefault();close();}});
    el.querySelector("[data-fr-replay]").addEventListener("click",()=>play(i));
    el.querySelector("[data-fr-full]")?.addEventListener("click",()=>play(i,true));
  });
  const active = clips.findIndex(clip=>hasFilm(clip) && clip.id===view.filmOpen);
  update(-1);
  if (active>=0) {
    const full = view.filmAutoplay==="full";
    delete view.filmAutoplay;
    if (full) queueMicrotask(()=>{if(!disposed)open(active,poster(active),true);});
    else open(active,poster(active),false,true);
  }
  return ()=>{disposed=true;stop();disconnect?.();};
}
