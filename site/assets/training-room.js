// Local evidence exploration and one combined instruction per fixture.
// Server projections supply the original sample and frozen official results.
import "./training-math.js?v=20261228-training";
import { athleticText, escapeText as esc } from "./athletic-type.js?v=20261221-week2";
import { statTerm, helpTerm } from "./stat-help.js?v=20261228-training";
import { simulationCard } from "./simulation.js?v=20261228-playoffs";
import { renderWeekStatus } from "./week-status.js?v=20261224-completion";

const levels = ["Full Rest", "Reduced Workload", "Normal Workload", "Push Harder"];
const finite = Number.isFinite;
const usable = point => finite(point.x) && finite(point.y);
const hasLine = fit => finite(fit?.slope) && finite(fit?.intercept);
const disabled = on => on ? " disabled" : "";
const action = (id,text,lock,cls="") =>
  `<button type="button" class="gp-btn ${cls}" data-tr="${esc(id)}"${disabled(lock)}>${esc(text)}</button>`;
const term = (text,key) => statTerm(text,key,"");
const rate = (m,text=m.yLabel+(m.yUnit==="%"&&!m.yLabel.includes("%")?" (%)":"")) => helpTerm(text,{name:m.yLabel,description:
  m.definition+" "+(m.lower?"Lower values are generally favorable.":"Higher values are generally favorable.")});
const mark = t => `<span class="gp-mark" aria-hidden="true" data-logo-id="${esc(t.logoId)}"
  data-logo-primary="${esc(t.primaryColor)}" data-logo-secondary="${esc(t.secondaryColor || "#ededed")}"></span>`;

function fmt(n,digits=1) {
  if (!finite(n)) return "—";
  return String(+n.toFixed(digits)).replace("-","−");
}
function value(m,n,residual=false) {
  if (!finite(n)) return "—";
  const text=fmt(n,m.precision);
  return (residual && n>0 && text!=="0"?"+":"")+text+
    (m.yUnit==="%" ? residual ? " pp" : "%" : m.yUnit ? " "+esc(m.yUnit) : "");
}
const workload = (m,x) => finite(x) ? fmt(x,2)+" "+esc(m.xUnit) : "—";
const modelNumber = n => finite(n) ? fmt(n,Math.min(8,Math.max(3,3-Math.floor(Math.log10(Math.abs(n)||1))))) : "—";
function source(p) {
  return p.points[0]?.source==="assessment" ? "Training assessments" : "Season games";
}
function series(p) {
  // Compute in-sample residuals at full precision. Posted observations use
  // the original saved predictions, even when an updated line is overlaid.
  const points = p.points.filter(usable).map(point=>{
    const predicted=hasLine(p.fit)?globalThis.TrainingMath.predict(p.fit,point.x,p.metric):null;
    return {...point,predicted,residual:finite(predicted)?point.y-predicted:null};
  });
  return points.concat(p.games.filter(usable));
}
function scale(values,count,limits) {
  const min=Math.min(...values),max=Math.max(...values);
  const raw=(max-min || Math.max(1,Math.abs(min)*.1))/count;
  const unit=10**Math.floor(Math.log10(raw));
  const step=([1,1.5,2,2.5,3,4,5,6,8,10].find(n=>n*unit>=raw)||10)*unit;
  const start=Math.floor(min/step);
  let ticks=Array.from({length:Math.max(1,Math.ceil(max/step)-start)+1},(_,i)=>(start+i)*step);
  if(limits && (ticks[0]<limits.min || ticks.at(-1)>limits.max)) {
    const top=Math.min(limits.max,ticks.at(-1)),low=Math.max(limits.min,Math.min(top-step,ticks[0]));
    ticks=[low,...ticks.filter(v=>v-low>.6*step && top-v>.6*step),top];
  }
  return {ticks, fraction:n=>(n-ticks[0])/(ticks.at(-1)-ticks[0])};
}
function lineEnds(fit,m) {
  if (!hasLine(fit)) return [];
  let {minX:a,maxX:b,slope,intercept}=fit;
  // Never extend the line past the sample or outside the metric domain.
  if (slope) {
    const low=(m.min-intercept)/slope,high=(m.max-intercept)/slope;
    if (finite(m.min)) { if(slope>0)a=Math.max(a,low); else b=Math.min(b,low); }
    if (finite(m.max)) { if(slope>0)b=Math.min(b,high); else a=Math.max(a,high); }
  }
  return a<=b ? [a,b].map(x=>({x,y:slope*x+intercept})) : [];
}
function pointLabel(p,d) {
  const m=p.metric;
  return [d.label,workload(m,d.x),m.yLabel+" "+value(m,d.y),"Predicted "+value(m,d.predicted),
    "Residual "+value(m,d.residual,true),d.extrapolated?"Extrapolation":"",d.detail].filter(Boolean).join(". ");
}
function chart(p,{large=false,residual=false,line=true,selected,updated}={}) {
  const m=p.metric, data=series(p);
  const rows=data.map((d,i)=>({...d,i})).filter(d=>!residual||finite(d.residual));
  if (!rows.length) return '<p class="tr-empty">No comparable observations for this plot.</p>';
  const a=residual?[]:lineEnds(p.fit,m),b=residual?[]:lineEnds(updated,m);
  const visibleValue=d=>residual?d.residual:d.y;
  const domain=rows.concat(a,b);
  const sx=scale(domain.map(d=>d.x),4);
  const sy=residual ? scale([0,...rows.map(visibleValue)],4) :
    scale([...domain.map(visibleValue),...rows.map(d=>d.predicted).filter(finite)],large?4:3,m);
  const w=large?440:352,h=large?238:138,left=large?52:46,right=w-20,bottom=h-27;
  const x=n=>left+sx.fraction(n)*(right-left),y=n=>bottom-sy.fraction(n)*(bottom-12);
  function path(ends,cls) {
    return ends.length ? `<path class="tr-line ${cls}" d="M${x(ends[0].x)} ${y(ends[0].y)} L${x(ends[1].x)} ${y(ends[1].y)}"/>`:"";
  }
  return `<svg class="tr-chart" viewBox="0 0 ${w} ${h}" role="${large?"group":"img"}"
    aria-label="${esc((residual?"Residuals":m.yLabel)+" by "+m.xLabel+". "+rows.length+" observations.")}">
    ${sy.ticks.map(n=>`<path class="${residual&&n===0?"tr-zero":"tr-gridline"}" d="M${left} ${y(n)}H${right}"/>
      <text x="${left-8}" y="${y(n)+4}" text-anchor="end">${fmt(n,4)}</text>`).join("")}
    ${sx.ticks.map(n=>`<path class="tr-gridline tr-vertical" d="M${x(n)} 12V${bottom}"/>
      <text x="${x(n)}" y="${h-6}" text-anchor="middle">${fmt(n,3)}</text>`).join("")}
    ${line?path(a,"tr-original")+path(b,"tr-updated"):""}
    ${rows.map(d=>{
      const current=d.i===selected, official=Number.isInteger(d.level), xx=x(d.x),yy=y(visibleValue(d));
      const ref=residual?0:d.predicted;
      const showGap=large && (residual||line) && finite(ref);
      const boundary=d.x<p.fit.minX?a[0]:a[1];
      const extension=showGap && !residual && d.extrapolated && boundary ?
        `<path class="tr-gap tr-extension" d="M${x(boundary.x)-xx} ${y(boundary.y)-yy}L0 ${y(ref)-yy}"/>`:"";
      return `<g class="tr-point${current?" tr-selected":""}${official?" tr-new":d.recent?" tr-recent":""}"
        transform="translate(${xx} ${yy})"${large?` role="button" tabindex="0" data-tr-point="${d.i}" aria-pressed="${current}" aria-label="${esc(pointLabel(p,d))}"`:""}>
        ${extension}${showGap?`<path class="tr-gap" d="M0 0V${y(ref)-yy} m-4 0h8"/>`:""}
        ${large?'<circle class="tr-hit" r="12"/><circle class="tr-halo" r="10"/>':""}
        ${official?`<path class="tr-dot" d="M0 -9 9 0 0 9 -9 0Z"/><text class="tr-number" y="3.5" text-anchor="middle">${p.games.findIndex(g=>g.label===d.label)+1}</text>`
          :`<circle class="tr-dot" r="${d.recent?5.7:4.4}"/>`}
      </g>`;
    }).join("")}
  </svg>`;
}
function legend(p,comparing) {
  const keys=p.games.filter(usable).map(g=>`<span class="tr-gkey">${esc(g.label)}</span>`);
  return `<div class="tr-legend"><span class="tr-older">Earlier</span><span class="tr-latest">Recent</span>
    ${keys.join("")}${comparing?'<span class="tr-old-key">Original line</span><span class="tr-fit-key">Updated line</span>':""}</div>`;
}
function predictionNote(d) {
  if(!usable(d))return "";
  const outside=d.extrapolated;
  const warning=finite(d.predicted)?outside?"Extrapolation":"Interpolation":outside?"Extrapolation · no valid prediction":"No valid prediction";
  return `<span class="tr-note">${warning}</span>`;
}
function detail(p,d) {
  if (!d) return "";
  const m=p.metric;
  return `<div class="tr-row"><strong>${esc(d.label)}</strong>${predictionNote(d)}</div>
    <div class="tr-measures">
      <div>${term(m.xLabel,"workload")}<b>${fmt(d.x,2)}</b></div>
      <div>${rate(m,"Actual")}<b>${value(m,d.y)}</b></div>
      <div>${term("Predicted","predicted")}<b>${value(m,d.predicted)}</b></div>
      <div>${term("Residual","residual")}<b>${value(m,d.residual,true)}</b></div>
    </div><p>${esc(d.detail || "")}</p>`;
}
function equation(fit,heading) {
  const known=hasLine(fit);
  const message=!known ? fit.n<3 ? "Too few observations to fit a line." : "No variation in workload. A slope is unavailable." :
    !finite(fit.r) ? "No variation in performance. Correlation and R² are unavailable." : "";
  return `<div class="tr-equation">
    <div class="tr-row"><b>${heading}</b><span>${term("n","trainingSample")} = ${fit.n}</span></div>
    <div class="tr-coefs"><span>${term("r","correlation")} <b>${fmt(fit.r,3)}</b></span>
      <span>${term("R²","determination")} <b>${fmt(fit.r2,3)}</b></span></div>
    ${known?`<div>${term("Regression line","regression")}<strong>ŷ = ${modelNumber(fit.slope)}x ${fit.intercept<0?"−":"+"} ${modelNumber(Math.abs(fit.intercept))}</strong></div>
      <div class="tr-coefs"><span>${term("Slope","slope")} ${modelNumber(fit.slope)}</span>
        <span>${term("Intercept","intercept")} ${modelNumber(fit.intercept)}</span></div>`:""}
    ${message?`<p>${message}</p>`:""}
  </div>`;
}
const toggle=(key,label,on)=>`<button type="button" data-tr-plot="${key}" aria-pressed="${on}">${label}</button>`;
// Also used by the private, inert layout checks. No state or service calls.
export function renderTrainingAnalysis(p,state={}) {
  const {residual=false,line=true,compare=false}=state;
  const data=series(p),m=p.metric;
  const selected=state.selected??data.length-1;
  const extra=p.games.some(usable)?globalThis.TrainingMath.fit(data):null;
  const updated=!residual && line && compare && hasLine(extra)?extra:null;
  const y=residual?term("Residual"+(m.yUnit==="%"?" (pp)":m.yUnit?" ("+m.yUnit+")":""),"residual"):rate(m);
  return `<div class="tr-tools">
    <div class="tr-switch" role="group" aria-label="Plot type">
      ${toggle("performance","Performance",!residual)}${toggle("residual","Residuals",residual)}
    </div>
    ${!residual&&hasLine(p.fit)?toggle("line",line?"Hide line":"Show line",line):""}
    ${!residual&&hasLine(extra)&&hasLine(p.fit)?toggle("compare",updated?"Hide updated fit":"Compare fits",!!updated):""}
  </div>
  <div class="tr-insight">
    <section class="tr-evidence">
      <div class="tr-row"><b>${y}</b><span>${esc(source(p))}</span></div>
      ${chart(p,{large:true,residual,line,selected,updated})}
      <div class="tr-axis">${term(m.xLabel,"workload")}</div>
      ${legend(p,updated)}
      <div class="tr-inspector">
        <div class="tr-arrows">
          <button type="button" data-tr-step="-1" aria-label="Previous observation">‹</button>
          <button type="button" data-tr-step="1" aria-label="Next observation">›</button>
        </div>
        <div class="tr-detail" aria-live="polite">${detail(p,data[selected])}</div>
      </div>
    </section>
    <aside class="tr-stats">
      ${equation(p.fit,"Original fit")}
      ${p.points[0]?.source==="assessment"?"<p>The original sample uses fictional game-format training assessments, separate from official games.</p>":""}
      ${updated?equation(updated,"Updated fit"):""}
      <p><b>${rate(m)}</b> · ${esc(m.definition)} ${m.lower?"Lower":"Higher"} values are generally favorable.</p>
      <p>${term("Workload","workload")} is x. ŷ is the ${term("predicted performance","predicted")}.${m.yUnit==="%"?" Residuals use percentage points (pp).":""}</p>
      ${p.games.length?"<p>Predictions and residuals use the original fit. Only comparable results enter an updated fit.</p>":""}
    </aside>
  </div>`;
}

function projection(p,level) {
  const choice=p.options[level];
  return `<div class="tr-row"><strong>${esc(choice.range)}</strong><b>${esc(choice.impact)}</b></div>
    <div>${esc(choice.recovery)} · ${esc(choice.availability)}</div>`;
}
function controls(p,index,level,locked) {
  return `<section class="tr-control" data-tr-control="${index}">
    <div class="tr-row">${term("Workload","workload")}<output for="tr-slider-${index}">${levels[level]}</output></div>
    <div class="tr-slider" data-level="${level}">
      <input id="tr-slider-${index}" aria-label="${esc(p.name)} workload" type="range" min="0" max="3" step="1"
        value="${level}" aria-valuetext="${levels[level]}"${disabled(locked)}>
      <div class="tr-ticks" aria-hidden="true"><span>Rest</span><span>Reduced</span><span>Normal</span><span>Push</span></div>
    </div>
    <div class="tr-projection" aria-live="polite">${projection(p,level)}</div>
  </section>`;
}
function identity(p,player,subtitle) {
  const latest=p.points.filter(usable).at(-1),m=p.metric;
  return `<header class="tr-profile">
    <canvas class="player-portrait" width="300" height="375" data-player-id="${esc(p.id)}" role="img"
      aria-label="Fictional player ${esc(p.name)}"></canvas>
    <div><div class="tr-tag">#${esc(player.number)} · ${esc(player.positionLabel || p.position)}</div>
      <h3>${esc(p.name)}</h3>
      ${subtitle?`<p>${esc(subtitle)}</p>`:latest?`<p>${esc(latest.label.split(" · ")[0])} · ${workload(m,latest.x)} · ${rate(m,value(m,latest.y))}</p>`:""}
    </div>
  </header>`;
}
function observed(p,g) {
  const m=p.metric;
  return `<section class="tr-observed">
    <div class="tr-row"><b>${esc(g.label)} · ${levels[g.level]}</b><strong>${workload(m,g.x)}</strong></div>
    ${usable(g)?`<div class="tr-measures">
      <div>${rate(m,"Actual")}<b>${value(m,g.y)}</b></div>
      <div>${term("Predicted","predicted")}<b>${value(m,g.predicted)}</b></div>
      <div>${term("Residual","residual")}<b>${value(m,g.residual,true)}</b></div></div>
      ${g.extrapolated || !finite(g.predicted) ? predictionNote(g) : ""}`:""}
    ${!usable(g)||g.effective!==g.level?`<p>${esc(g.detail || (g.level===0?"Rested. No performance observation.":"Insufficient opportunities."))}</p>`:""}
    <p>${esc(g.recovery)} · ${esc(g.availability)}</p>
  </section>`;
}
function card(p,i,player,level,mode,options) {
  const m=p.metric,blocked=options.blocked;
  return `<article class="tr-card">
    ${identity(p,player,p.games.length?p.availability:null)}
    <div class="tr-mini">
      <div class="tr-row"><b>${rate(m)}</b><span>${esc(source(p))} · ${p.fit.n}</span></div>
      ${chart(p)}
      <div class="tr-axis">${term(m.xLabel,"workload")}</div>
      <div class="tr-row">${legend(p,false)}
        ${action("open/"+i,"Investigate ↗",blocked,"gp-link")}</div>
    </div>
    ${!p.games.length?`<p class="tr-trainer"><b>Trainer</b> ${esc(p.observation)}</p>`:""}
    ${p.games.map(g=>observed(p,g)).join("")}
    ${mode==="edit"?controls(p,i,level,blocked||options.readOnly):""}
  </article>`;
}
function firstFinal(league,blocked) {
  return `<div class="tr-first">${league.trainingRoom.players.map(p=>{
    const g=p.games[0], m=p.metric;
    return `<article>
      ${identity(p,league.roster.find(r=>r.id===p.id),levels[g.level])}
      <div class="tr-first-outcome">
        <div class="tr-row">${term(m.xLabel,"workload")}<b>${fmt(g.x,2)}</b></div>
        ${usable(g)?`<div class="tr-row">${rate(m)}<b>${value(m,g.y)}</b></div>`:`<p>${esc(g.detail)}</p>`}
        <div class="tr-row">${term("Next game","availability")}<b>${esc(g.availability)}</b></div>
      </div>
    </article>`;
  }).join("")}</div>
  <div class="tr-transition">${action("continue","Prepare for Game 2 →",blocked,"gp-primary")}</div>`;
}
function scoreboards(results,options,sport) {
  return `<section class="tr-scores">${results.map(({game:g,teams,mode,gameId,record},i)=>{
    const home=g.homeId==="student";
    const difference=(home?1:-1)*(g.homeScore-g.awayScore);
    const who=(id,points)=>`<div>${mark(teams.find(t=>t.id===id))}<h3>${esc(teams.find(t=>t.id===id).name)}</h3><strong>${esc(points)}</strong></div>`;
    return `<article class="gp-result">
      <div class="tr-row"><b class="tr-tag">Game ${i+1} · Final · ${difference>0?"Win":difference<0?"Loss":"Draw"}</b>
        <span>Round ${esc(g.round)}</span></div>
      <div class="gp-score">${who(g.awayId,g.awayScore)}${who(g.homeId,g.homeScore)}</div>
      <div class="tr-row">
        ${record?`<span>${statTerm("Record","record",sport)} · ${[record.wins,record.losses,sport.endsWith("soccer")?record.draws:null].filter(finite).join("–")}</span>`:""}
        ${mode==="play"?action("recording/"+gameId,"Watch Recording",options.blocked,"gp-link"):"<span>Simulated</span>"}
      </div>
    </article>`;
  }).join("")}</section>`;
}
function setup(league,options) {
  const {next,players,plan}=league.trainingRoom;
  const {blocked,readOnly}=options;
  const fixture=next.preview?.fixtures.find(g=>[g.awayId,g.homeId].includes("student"));
  const away=fixture?.awayId==="student";
  const other=fixture&&next.teams.find(t=>t.id===(away?fixture.homeId:fixture.awayId));
  const practice=next.practiceMinutes.map((n,i)=>n?
    (league.practice?.proposals[i]?.drill || (i===3?"General practice":"Drill "+(i+1)))+" "+n+" min":null).filter(Boolean);
  return `<section class="tr-ready">
    <div class="tr-row">
      ${other?`<div class="tr-identity">${mark(other)}<h3>${away?"At":"Vs."} ${esc(other.name)}</h3></div>`:"<h3>Workloads confirmed</h3>"}
      ${!readOnly&&!next.game?action("edit","Edit Workloads",blocked,"gp-link"):""}
    </div>
    <div class="tr-previews">${players.map((p,i)=>`<div>
      ${identity(p,league.roster.find(r=>r.id===p.id),p.availability)}
      <div class="tr-confirmed"><b>${levels[plan[i]]}</b><p>${esc(p.options[plan[i]].range)} · ${esc(p.options[plan[i]].impact)}</p>
        ${action("open/"+i,"Investigate ↗",blocked,"gp-link")}</div>
    </div>`).join("")}</div>
    ${next.game?`<div class="gp-setup"><p>Workloads locked. ${next.stage==="finish"?"The final is ready to post.":"Game in progress."}</p>
      ${action("inspect",readOnly?"Inspect Game":"Resume Game",blocked,"gp-primary")}</div>`:
      simulationCard("fixture",{...options,gamePlan:true,preview:next.preview,starterIds:next.starterIds,roster:league.roster,
        title:"Coach as many plays as you like or delegate from the start. Workloads lock when play begins.",
        note:`<p>Daily practice · ${esc(practice.join(" · "))}</p>`,
        action:action("start","Play Game",blocked)+action("simulate","Simulate Game",blocked,"gp-primary")})}
  </section>`;
}
function choices(data,view) {
  const {next,players,plan}=data;
  if(next && view.draft?.gameId===next.gameId) return view.draft.levels.slice();
  return plan?.slice() || players.map(p=>p.games.at(-1)?.level??2);
}
function submitLabel(data,values) {
  return data.results.length && !data.plan && data.players.every((p,i)=>p.games.at(-1).level===values[i]) ?
    "Keep Current Plan" : "Confirm Workloads & Continue";
}
function modeOf(data,view) {
  if(data.results.length===2)return "report";
  if(data.next.game || data.plan && view.editing!==data.next.gameId)return "pregame";
  return view.result===1 && data.results.length===1 ? "final" : "edit";
}
export function renderTrainingRoom(league,view={},options={}) {
  const data=league.trainingRoom;
  if(!data?.players?.length || !data.next && data.results.length!==2)return "";
  const {results,next,players,plan}=data, {blocked,readOnly}=options;
  const mode=modeOf(data,view), values=choices(data,view), game=results.length+1;
  const done=mode==="report",final=mode==="final",edit=mode==="edit";
  const status=renderWeekStatus(13,{
    completedWeeks:options.completedWeeks, confirmed:done,draft:!!plan||!!results.length||!!view.draft,
    detail:"Both games are final. Your workload plans and results are saved here for review.",
    nextStep:next?.game?"Finish the game to record the result. Workloads are locked.":mode==="pregame"?"Your plan is saved. You can change it until the game starts.":
      final?"Game 1 is final. Review the results before setting your next workloads.":plan?"Your saved plan stays in place until you confirm changes.":
        game===2?"Keep the same workloads or adjust them before Game 2.":"Confirm all three workloads together to save your plan."
  });
  return `<main class="management-main gp training-room" tabindex="-1">
    <header class="tr-head">
      <div class="tr-identity"><span data-team-logo aria-hidden="true"></span><div>
        <div class="tr-tag">Week 13 · Running on Empty</div><h2>${athleticText("Training Room")}</h2>
      </div></div>
      <div class="tr-heading">${done?"Did the Rest Help?":final?"Game 1 results":"Game "+game+" of 2"}</div>
    </header>
    ${status}
    ${mode==="pregame"?setup(league,options):`
      ${results.length?scoreboards(results,options,league.sportKey):""}
      ${edit&&!results.length?'<p class="tr-intro">Your athletic training staff flagged three players ahead of your next two games. Review their recent workloads and decide how hard to push them.</p>':""}
      ${results.length&&!final?`<p class="tr-intro">${players.some(p=>p.games.some(usable))?"Numbered diamonds mark new observations. Predictions use the original line.":"No comparable performance observations in the posted games."}</p>`:""}
      ${final?firstFinal(league,blocked):`<div class="tr-cards">${players.map((p,i)=>card(p,i,league.roster.find(r=>r.id===p.id),values[i],mode,options)).join("")}</div>`}
      ${edit?`<div class="tr-submit">
        <p><span class="tr-draft" role="status">${view.draft?"Unsaved changes. ":""}</span>Estimates show usage this game, ${term("recovery","recovery")} and ${term("availability","availability")} afterward.</p>
        ${readOnly?"<p>Only the student can confirm workloads.</p>":`<div>${plan?action("cancel","Back to saved plan",blocked,"gp-link"):""}
          ${action("plan",submitLabel(data,values),blocked,"gp-primary")}</div>`}
      </div>`:""}
    `}
    <dialog class="tr-dialog" aria-labelledby="tr-name">
      <div class="tr-row"><h3 id="tr-name"></h3>${action("close","Close",false)}</div>
      <div class="tr-host"></div>
    </dialog>
  </main>`;
}

function bindAnalysis(dialog,p) {
  const body=dialog.querySelector(".tr-host"),data=series(p);
  const state={selected:data.length-1,line:true};
  dialog.querySelector("#tr-name").textContent=p.name+" · "+p.position;
  function draw(focus) {
    body.innerHTML=renderTrainingAnalysis(p,state);
    const points=Array.from(body.querySelectorAll("[data-tr-point]"));
    function choose(node) {
      if(!node)return;
      state.selected=Number(node.dataset.trPoint);
      points.forEach(point=>{
        point.classList.toggle("tr-selected",point===node);
        point.setAttribute("aria-pressed",String(point===node));
      });
      body.querySelector(".tr-detail").innerHTML=detail(p,data[state.selected]);
    }
    function step(n) {
      const i=points.findIndex(t=>Number(t.dataset.trPoint)===state.selected);
      choose(points[(i+n+points.length)%points.length]);
    }
    points.forEach(node=>{
      for(const event of ["focus","click","pointerenter"])node.addEventListener(event,()=>choose(node));
      node.addEventListener("keydown",event=>{
        if(event.key===" "||event.key==="Enter"){event.preventDefault();choose(node);}
        if(["ArrowLeft","ArrowRight"].includes(event.key)){
          event.preventDefault(); step(event.key==="ArrowLeft"?-1:1);
          points.find(t=>Number(t.dataset.trPoint)===state.selected)?.focus({preventScroll:true});
        }
      });
    });
    body.querySelectorAll("[data-tr-step]").forEach(button=>button.addEventListener("click",()=>step(Number(button.dataset.trStep))));
    body.querySelectorAll("[data-tr-plot]").forEach(button=>button.addEventListener("click",()=>{
      const key=button.dataset.trPlot;
      if(key==="line")state.line=!state.line;
      else if(key==="compare"){state.compare=!state.compare||!state.line;state.line=true;}
      else state.residual=key==="residual";
      if(state.residual&&!finite(data[state.selected]?.residual)) state.selected=data.findLastIndex(d=>finite(d.residual));
      else if(state.selected<0)state.selected=data.length-1;
      draw(key);
    }));
    if(focus)body.querySelector('[data-tr-plot="'+focus+'"]')?.focus({preventScroll:true});
  }
  draw();
  dialog.showModal();
  dialog.scrollTop=0;
}

export function bindTrainingRoom(root,league,view,{blocked,readOnly,redraw,save,replay,play}={}) {
  const main=root.querySelector(".training-room");
  if(!main)return ()=>{};
  const data=league.trainingRoom,{players,next}=data, values=choices(data,view);
  let disposed=false,sending=false;
  const locked=()=>disposed||blocked||sending;
  const dialog=main.querySelector(".tr-dialog");
  if(view.enter){
    delete view.enter;
    const target=main.querySelector('[data-week-complete="13"]')||main;
    target.focus({preventScroll:true});target.scrollIntoView?.({block:"start"});
  }
  // The graph itself is a large touch target. The adjacent Investigate
  // button opens the same dialog and provides the keyboard path.
  main.querySelectorAll(".tr-mini").forEach((panel,i)=>{
    panel.querySelector(".tr-chart")?.addEventListener("click",()=>{
      if(!locked())bindAnalysis(dialog,players[i]);
    });
  });
  main.querySelectorAll("[data-tr-control]").forEach(panel=>{
    const i=Number(panel.dataset.trControl),p=players[i],input=panel.querySelector("input");
    input.addEventListener("input",()=>{
      if(input.disabled||locked()||readOnly)return;
      const level=Number(input.value);
      if(!Number.isInteger(level)||level<0||level>3)return;
      values[i]=level;
      view.draft={gameId:next.gameId,levels:values.slice()};
      input.setAttribute("aria-valuetext",levels[level]);
      panel.querySelector("output").textContent=levels[level];
      panel.querySelector(".tr-slider").setAttribute("data-level",String(level));
      panel.querySelector(".tr-projection").innerHTML=projection(p,level);
      main.querySelector(".tr-draft").textContent="Unsaved changes. ";
      main.querySelector('[data-tr="plan"]').textContent=submitLabel(data,values);
    });
  });
  main.querySelectorAll("[data-tr]").forEach(button=>button.addEventListener("click",()=>{
    if(button.disabled||locked())return;
    const [key,arg]=button.dataset.tr.split("/");
    if(key==="open")return bindAnalysis(dialog,players[Number(arg)]);
    if(key==="close")return dialog.close();
    if(key==="recording")return replay?.(arg);
    if(key==="inspect")return play?.();
    if(key==="continue"){delete view.result;view.enter=true;redraw();return;}
    if(readOnly||next?.stage!=="pregame")return;
    if(key==="edit"||key==="cancel"){
      if(key==="edit")view.editing=next.gameId;
      else {delete view.editing;delete view.draft;}
      view.enter=true;redraw();return;
    }
    const {stage,gameId,starterIds}=next;
    if(key==="plan"&&modeOf(data,view)==="edit"){
      sending=true;save({stage,gameId,step:"plan",levels:values.slice()},key);
    } else if((key==="start"||key==="simulate")&&modeOf(data,view)==="pregame"){
      sending=true;save({stage,gameId,starterIds,step:key},key);
    }
  }));
  return ()=>{disposed=true;if(dialog.open)dialog.close();};
}
