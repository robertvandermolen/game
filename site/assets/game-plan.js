// Game Day · Week 10. Only start, break and the existing play controls save.
// All comparisons here are views of recorded eligible events.
import { sportFamily } from "./catalog.js?v=20261221-week2";
import { escapeText as esc } from "./athletic-type.js?v=20261221-week2";
import { statTerm, gamePlanMetric } from "./stat-help.js?v=20261228-training";
import { simulationCard } from "./simulation.js?v=20261228-playoffs";
import { renderWeekStatus } from "./week-status.js?v=20261224-completion";
import { workingButton } from "./working.js?v=20261223-progress";
import { previewTactics } from "./game-plan-art.js?v=20261228-training";

const books = {
  basketball:{
    calls:["Attack the basket","Shoot from outside"],responses:["Protect the basket","Guard the perimeter"],
    actions:["protect the basket","guard our outside shooters"],player:"PG",pause:"Halftime",time:"the first half"
  },
  football:{
    calls:["Run","Pass"],responses:["Stop the run","Cover the pass"],
    actions:["focus on the run","drop into pass coverage"],player:"QB",pause:"Halftime",time:"the first half"
  },
  soccer:{
    calls:["Through the middle","Down the wings"],responses:["Protect the middle","Defend wide"],
    actions:["close off the middle","guard the wings"],player:"MID",pause:"Halftime",time:"the first half"
  },
  volleyball:{
    calls:["Outside attack","Quick middle"],responses:["Block outside","Block the middle"],
    actions:["shift their blockers outside","block the middle"],player:"S",pause:"After set 2",time:"the first two sets"
  },
  baseball:{
    calls:["Fastballs","Off-speed & breaking"],responses:["Look for speed","Wait for the break"],
    actions:["look for a fastball","wait for something slower"],player:"P",pause:"After inning 4",time:"four innings"
  },
  softball:{
    calls:["Hard pitches","Changeups"],responses:["Look for speed","Wait for a changeup"],
    actions:["look for speed","wait for a changeup"],player:"P",pause:"After inning 3",time:"three innings"
  }
};
const disabled=off=>off?" disabled":"";
const button=(key,label,off=false,type="")=>`<button type="button" data-gp="${esc(key)}" class="gp-btn ${type}"${disabled(off)}>${esc(label)}</button>`;
const tag=label=>`<span class="gp-tag">${esc(label)}</span>`;
const mark=t=>`<span class="gp-mark" aria-hidden="true" data-logo-id="${esc(t.logoId)}" data-logo-primary="${esc(t.primaryColor)}" data-logo-secondary="${esc(t.secondaryColor)}"></span>`;
const terms=sport=>{
  const family=sportFamily(sport);
  return {...books[family],family,sport,metric:gamePlanMetric(sport),stat:(label,key)=>statTerm(label,key,sport)};
};
const record=(team,book)=>[team.wins,team.losses,...(book.family==="soccer"?[team.draws]:[])].join("–");
const percent=value=>Math.round(value*100)+"%";
const format=(metric,value)=>metric.places?value.toFixed(metric.places):percent(value);
const two=p=>[p,100-p];
const mixText=(book,p)=>two(p).map((n,i)=>book.calls[i]+" "+n+"%").join(", ");
const share=(rows,k)=>rows.length?rows.filter(r=>r[k]===0).length/rows.length:null;
const total=rows=>rows.reduce((value,row)=>value+row[3],0);
const average=rows=>rows.length?total(rows)/rows.length:null;

function scoreboard(teams,score,home,book) {
  return `<div class="gp-score">${teams.map((team,i)=>`<div>
    ${mark(team)}<div>${tag((i?"Opponent":"Your team")+" · "+(i===home?"Home":"Away"))}<h3>${esc(team.name)}</h3></div>
    <strong>${score[i]}</strong></div>`).join("")}</div>
    ${book.family==="volleyball"?'<small class="gp-units">Score in sets won</small>':""}`;
}

function scout(c,book) {
  const index=Number(c.strategy.estimate<.5), p=index?1-c.strategy.estimate:c.strategy.estimate;
  const starter=c.players[0].find(player=>player.position===book.player && c.starterIds.includes(player.id));
  const line=starter ? `We’ve got ${esc(starter.name)} starting at ${esc(starter.positionLabel.toLowerCase())}. ` : "";
  const opponent=c.teams[1];
  const rate=book.stat((Math.round(p*20)*5)+"%","responseEstimate");
  return `<div class="gp-scout">
    <section class="gp-opponent">${mark(opponent)}<div>${tag("Next opponent · "+(c.home===0?"Home":"Away"))}
      <h3>${esc(opponent.name)}</h3>
      <p>${book.stat("Record","record")} ${record(opponent,book)} &nbsp; · &nbsp; ${book.stat("Last five","recentForm")} ${esc(opponent.form)}</p>
    </div></section>
    <section class="gp-coach">${tag("Assistant coach")}
      <p>${line}I’d put the chance they ${book.actions[index]} on our first opportunity at about ${rate}. Let’s see how they play us.</p>
    </section>
  </div>`;
}

function matrix(s,book) {
  const {metric}=book;
  return `<section class="gp-matrix">${tag("Matchup estimates")}
    <h3>${book.stat(metric.name,"tacticEstimate")}</h3>
    <p>Our call on the left, their response across the top. Higher favors us.</p>
    <table aria-label="Estimated ${metric.name.toLowerCase()}"><thead><tr><th scope="col">Our call</th>
      ${book.responses.map(text=>`<th scope="col">${text}</th>`).join("")}</tr></thead>
      <tbody>${s.matrix.map((row,i)=>`<tr><th scope="row">${book.calls[i]}</th>
        ${row.map(value=>`<td>${format(metric,value)}</td>`).join("")}</tr>`).join("")}</tbody>
    </table>
    <small>${metric.event}</small>
  </section>`;
}

function slider(book,p,{blocked,readOnly},fixed=false) {
  return `<section class="gp-mix" aria-label="Your game plan">
    <div class="gp-mix-header">${book.stat(fixed?"Starting plan":"Your game plan","tacticMix")}
      <small>${fixed?"At the break":readOnly?"Preview":"5% steps"}</small></div>
    <div class="gp-surface">${book.calls.map((label,i)=>`
      <div><div class="gp-caption"><b>${label}</b><output for="gp-slider" data-gp-value="${i}">${two(p)[i]}%</output></div>
        <canvas width="640" height="352" role="img" aria-label="${label} route" data-gp-tactic="${i}"></canvas></div>`).join("")}
    </div>
    <input type="range" min="0" max="100" step="5" id="gp-slider" value="${100-p}"
      aria-label="Chance of ${book.calls[1].toLowerCase()}" aria-valuetext="${esc(mixText(book,p))}"
      aria-describedby="gp-instructions"${disabled(blocked||readOnly||fixed)}>
    <small id="gp-instructions">${fixed?"Your opening probabilities. Adjust them or keep this mix for the rest of the game.":
      "Your assistant chooses each time both options are available. Your own calls take priority."}</small>
  </section>`;
}

function pregame(league,book,view,options) {
  const {gamePlan:{next:c,results},practice}=league;
  const minutes=c.practiceMinutes.map((n,i)=>
    n ? (practice?.proposals[i]?.drill || (i===3?"General practice":"Drill "+(i+1)))+" "+n+" min":null).filter(Boolean);
  const note=`<p>Daily practice · ${esc(minutes.join(" · "))}</p>`;
  return `${scout(c,book)}<div class="gp-grid">
      ${matrix(c.strategy,book)}
      ${slider(book,view.percent??c.strategy.original,options)}
    </div>
    ${simulationCard("fixture",{
      ...options,gamePlan:true,preview:c.preview,starterIds:c.starterIds,roster:league.roster,note,
      title:"Both modes pause after "+book.time+".",
      action:button("start","Play Game",options.blocked)+button("simulate","Simulate Game",options.blocked,"gp-primary")
    })}
    ${results.length?button("back","← Game 1 results",options.blocked,"gp-link"):""}`;
}

// Two equal, disjoint samples at opposite ends of the first segment.
// Leave an odd or unused middle observation out of this comparison only.
export function responseWindows(rows) {
  const n=Math.min(10,Math.floor(rows.length/2));
  return n ? [rows.slice(0,n),rows.slice(-n)] : [];
}
function assistant(rows,book) {
  const windows=responseWindows(rows);
  if(!windows.length) return "We haven’t seen enough of their choices to compare two stretches yet.";
  const diff=share(windows[1],2)-share(windows[0],2);
  if(windows[0].length<4)return "It’s a small sample. We’ve only seen a handful of chances to compare their calls.";
  const verb=book.actions[diff>0?0:1];
  const note=Math.abs(diff)<.25 ? "They haven’t shown much change between the opening stretch and the last few calls." :
    "Lately we’ve seen them "+verb+" more often.";
  return note + (windows[0].length<7 ? " That’s still a small sample." : "");
}

function track(value,split=false) {
  if (value==null) return "";
  return `<div aria-hidden="true" class="gp-track${split?" gp-split":""}"><i data-gp-width="${value*100}"></i></div>`;
}
function interval(name,rows,key) {
  const fraction=share(rows,key);
  const n=rows.filter(r=>r[key]===0).length;
  return `<div class="gp-interval"><span>${esc(name)}</span>${track(fraction)}
    <b>${n} of ${rows.length}</b></div>`;
}
function clips(rows,book,blocked) {
  if(!rows.length)return "";
  const last=rows.at(-1);
  const first=rows.find(row=>row[2]!==last[2]) || rows[0];
  const moments=first===last?[last]:[first,last];
  return `<div class="gp-replays">${moments.map(([index,call])=>
    button("clip/"+index,"▶ "+book.calls[call]+" · Play "+(index+1),blocked,"gp-link")).join("")}</div>
    <dialog class="gp-film" aria-label="Recorded play">
      <div class="gp-row">${tag("Game Day · Replay")} ${button("close","Close")}</div>
      <canvas width="988" height="768"></canvas><p data-fr-caption></p>
      <div class="gp-row"><button class="gp-btn" type="button" data-fr-pause>Pause</button>
        <button class="gp-btn" type="button" data-fr-replay>Replay</button>
        <button class="gp-btn" hidden type="button" data-fr-skip>Skip</button></div>
      <p data-gp-outcome></p>
    </dialog>`;
}
function coachingBreak(c,book,view,options) {
  const {strategy,game}=c, {blocked,readOnly}=options;
  const rows=game.events.flatMap((event,i)=>event.tactic?[[i,...event.tactic,event.tacticAutomatic??event.automatic]]:[]);
  const windows=responseWindows(rows);
  const p=view.adjust?(view.percent??strategy.original):strategy.original;
  const adjusting=view.adjust&&!readOnly;
  const clipsHtml=clips(rows,book,blocked);
  const personal=rows.filter(r=>!r[4]).length;
  return `<div class="gp-row gp-pause"><h3>${book.pause}</h3>
      <span>${c.mode==="simulate"?"Simulated":"Played"} through ${book.time}</span></div>
    ${scoreboard(c.teams,game.breakScore,c.home,book)}
    <div class="gp-grid">
      <section class="gp-break">${tag("Assistant coach")}
        <p>${assistant(rows,book)}</p>
        <h3>${book.stat(book.responses[0],"responseMix")}</h3>
        ${windows.length?windows.map((sample,i)=>interval(i?"Last "+sample.length:"First "+sample.length,sample,2)).join(""):"<p>Two separate samples unavailable.</p>"}
        <div class="gp-observed">${book.stat("Our actual calls","tacticUse")}
          <span>${personal} called by you</span></div>
        ${rows.length?`<div class="gp-row">${book.calls.map((label,i)=>`<span>${label} <b>${rows.filter(r=>r[1]===i).length} · ${two(Math.round(share(rows,1)*100))[i]}%</b></span>`).join("")}</div>
          ${track(share(rows,1),true)}`:"<small>No eligible plays so far.</small>"}
        ${clipsHtml}
      </section>
      ${slider(book,p,options,!adjusting)}
    </div>
    ${readOnly?"":`<div class="gp-setup"><p>${adjusting?"Opening plan · "+mixText(book,strategy.original):
      "Stick with your mix or adjust it for the rest of this game."}</p>
      <div class="gp-actions">${button("stick","Stick with the Plan",blocked,adjusting?"":"gp-primary")}
      ${adjusting?button("resume",c.mode==="simulate"?"Simulate to Final":"Resume Game",blocked,"gp-primary"):
        button("adjust","Make an Adjustment",blocked)}</div>
    </div>`}
    <details class="gp-review"><summary>Pregame estimates</summary>${matrix(strategy,book)}</details>`;
}

function paired(stat,values,subtitles,labels=null) {
  return `<div class="gp-pair">${stat}
    <div class="gp-row">${values.map((v,i)=>`<div><b>${v==null?"—":percent(v)}</b>${labels&&v!=null?`<span> / ${100-Math.round(v*100)}%</span>`:""}
      ${track(v,!!labels)}<small>${subtitles[i]}</small></div>`).join("")}</div></div>`;
}

function resultCard(r,book,options) {
  const {strategy:s,game:g,mode}=r;
  const home=+(g.homeId!=="student");
  const teams=["student", home?g.homeId:g.awayId].map(id=>r.teams.find(t=>t.id===id));
  const score=home?[g.awayScore,g.homeScore]:[g.homeScore,g.awayScore];
  const samples=[s.before,s.after], tally=key=>samples.map(rows=>rows.filter(r=>r[key]===0).length+" of "+rows.length);
  const manual=samples.flat().filter(r=>!r[4]).length;
  const win=score[0]===score[1]?"Draw":score[0]>score[1]?"Win":"Loss";
  const label=book.calls.join(" / ");
  const actual=book.metric.name.replace("Chance","Share");
  return `<article class="gp-result">
    <div class="gp-row">${tag("Game "+s.number+" · "+win+" · "+(mode==="play"?"Coached":"Simulated"))}
      <span>${book.stat("Record","record")} ${record(r.record,book)}</span></div>
    ${scoreboard(teams,score,home,book)}
    <div class="gp-split-label"><b>Before</b><span>${book.pause} · ${s.score.join("–")}</span><b>After</b></div>
    <div class="gp-legend">${book.calls.map(name=>`<span>${name}</span>`).join("")}</div>
    ${paired(book.stat("Planned mix","tacticMix"),[s.original/100,s.current/100],["Opening plan",s.current===s.original?"Kept the plan":"Adjusted plan"],label)}
    ${paired(book.stat("Our actual mix","tacticUse"),samples.map(rows=>share(rows,1)),tally(1).map(value=>value+" · "+book.calls[0]),label)}
    ${paired(book.stat("Opponent · "+book.responses[0],"responseMix"),samples.map(rows=>share(rows,2)),tally(2))}
    <div class="gp-pair gp-output">${book.stat(actual,"tacticResult")}
      <div class="gp-row">${samples.map(rows=>`<div><b>${rows.length?format(book.metric,average(rows)):"—"}</b>
        <small>${rows.length?total(rows)+" "+book.metric.total+" / "+rows.length+" "+book.metric.unit:"No eligible plays"}</small></div>`).join("")}</div>
    </div>
    <div class="gp-row gp-post"><small>${manual} of ${samples.flat().length} eligible calls made by you</small>
      ${mode==="play"?button("recording/"+r.gameId,"Watch Recording",options.blocked,"gp-link"):""}</div>
    <details class="gp-review"><summary>Pregame estimates</summary>${matrix(s,book)}</details>
  </article>`;
}
function report(results,book,options) {
  const done=results.length===2;
  return `<div class="gp-row gp-report-title">
      <h3>${done?"Two-game report":"Game 1 final"}</h3>
      ${done?"":button("prepare","Prepare for Game 2 →",options.blocked,"gp-primary")}
    </div>
    <div class="gp-results${done?"":" gp-one"}">${results.map(r=>resultCard(r,book,options)).join("")}</div>
    <p class="gp-note">Only plays with both tactics available count here. Changes in performance can have more than one cause.</p>`;
}

function inspection(c,book,options) {
  const {game,strategy}=c;
  return `<section class="gp-row"><h3>${c.stage==="finish"?"Awaiting official post":"Game in progress"}</h3>
      ${button("inspect","Inspect Game",options.blocked,"gp-primary")}</section>
    <div class="gp-grid">${matrix(strategy,book)}${slider(book,strategy.current,options)}</div>
    <p>Opening plan · ${mixText(book,strategy.original)} · ${game.events.length} recorded plays</p>`;
}

export function renderGamePlan(league,view={},options={}) {
  const data=league.gamePlan;
  if(!data || !data.next&&!data.summary)return "";
  const {next,results,summary}=data,book=terms(league.sportKey);
  const paused=next?.stage==="break";
  const showReport=!!summary||(!paused&&results.length===1&&!view.prepare&&!next?.game);
  const status=renderWeekStatus(10,{
    completedWeeks:options.completedWeeks,confirmed:!!summary,draft:!summary&&!!results.length&&!showReport,
    detail:"Both results are final. Your plans, calls and opponents’ responses are saved here.",
    nextStep:paused?"Game 2 is at the coaching break.":"Game 1 is final. Set a fresh plan for Game 2."
  });
  return `<main class="management-main gp" tabindex="-1">
    <header class="gp-head"><span data-team-logo aria-hidden="true"></span>
      <div>${tag("Game Day · Week 10 · Pick Your Poison")}<h2>Game Plan</h2></div>
      <div>${showReport?tag("Official results"):tag("Game "+next.strategy.number+" of 2")}
        <b>${showReport?"":esc(next.date)+" · Round "+next.round}</b></div>
    </header>
    ${status}
    <div class="gp-body">${showReport?report(results,book,options):paused?coachingBreak(next,book,view,options):
      next.game?inspection(next,book,options):pregame(league,book,view,options)}</div>
  </main>`;
}

export function bindGamePlan(root,league,view,{blocked,readOnly,redraw,save,replay,play:inspect}={}) {
  const main=root.querySelector(".gp"),coach=league.gamePlan?.next;
  if(!main)return ()=>{};
  main.querySelectorAll("[data-gp-width]").forEach(node=>node.style.width=node.dataset.gpWidth+"%");
  let disposed=false,sending=false,stop,reel=0;
  const lock=()=>disposed||blocked||sending;
  const input=main.querySelector("#gp-slider");
  if(view.enter){
    view.enter=false;
    const target=view.adjust?input:main;
    target?.focus?.({preventScroll:true});
    target?.scrollIntoView?.({block:view.adjust?"center":"start"});
  }
  const art=previewTactics(main,coach);
  if(input){
    const book=terms(league.sportKey);
    function update(){
      const p=100-Number(input.value);
      input.setAttribute("aria-valuetext",mixText(book,p));
      main.querySelectorAll("[data-gp-value]").forEach((node,i)=>node.textContent=two(p)[i]+"%");
      art.update(p);
    }
    update();
    input.addEventListener("input",()=>{
      if(input.disabled||lock()||readOnly)return;
      view.percent=100-Number(input.value);
      update();
    });
  }
  async function play(index,control){
    const film=main.querySelector(".gp-film"),event=coach.game.events[index];
    if(!event?.tactic || !film)return;
    const serial=++reel;
    const restore=workingButton(control,"Opening replay…");
    stop?.();
    try{
      const {playClip}=await import("./film-replay.js?v=20261228-training");
      if(disposed||serial!==reel)return;
      const book=terms(league.sportKey);
      film.querySelector("[data-gp-outcome]").textContent=book.responses[event.tactic[1]]+" · "+event.outcome;
      if(!film.open)film.showModal();
      film.querySelector("[data-fr-replay]").onclick=e=>play(index,e.currentTarget);
      film.querySelector("canvas").hidden=false;
      // The outcome may be recorded one event after the snap or set.
      const previous=coach.game.events[index-1];
      const snap=book.family==="football" && event.tactic[0]===1 &&
        previous?.kinds.some(([kind])=>kind==="coverage");
      const set=book.family==="volleyball" && /^(High outside|Quick middle)\b/.test(previous?.title);
      const start=(snap||set)&&!previous.tactic ? index-1 : index;
      stop=playClip(coach,{start,end:index,anchor:index},film,true,false);
    }catch{
      if(!disposed && serial===reel){
        film.querySelector("[data-fr-caption]").textContent="Replay unavailable. "+event.outcome;
        if(!film.open)film.showModal();
      }
    }finally{restore();}
  }
  main.querySelector(".gp-film")?.addEventListener("close",()=>{reel++;stop?.();});
  main.querySelectorAll("[data-gp]").forEach(node=>node.addEventListener("click",()=>{
    if(node.disabled||lock())return;
    const [key,arg]=node.dataset.gp.split("/");
    if(key==="clip")return play(+arg,node);
    if(key==="close")return main.querySelector(".gp-film").close();
    if(key==="prepare"||key==="back"){
      view.prepare=key==="prepare";view.enter=true;redraw();return;
    }
    if(key==="recording")return replay?.(arg);
    if(key==="inspect"&&readOnly)return inspect?.();
    if(readOnly)return;
    if(key==="adjust"&&coach.stage==="break"){view.adjust=true;view.enter=true;redraw();return;}
    const {stage,starterIds,gameId,strategy}=coach;
    const percent=key==="stick"?strategy.original:view.percent??strategy.original;
    if(stage==="pregame"&&["start","simulate"].includes(key)){
      sending=true;save({stage,step:key,gameId,starterIds,percent},key);
    } else if(stage==="break"&&(key==="stick"||key==="resume"&&view.adjust)){
      sending=true;save({stage,step:"resume",gameId,percent},key);
    }
  }));
  return ()=>{disposed=true;reel++;stop?.();art.dispose();};
}
