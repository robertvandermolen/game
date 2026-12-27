// The server owns all observations, group assignments and posted results.
// This controller keeps only display state and edits the student hasn't sent.
import { escapeText as esc } from "./athletic-type.js?v=20261221-week2";
import { renderWeekStatus } from "./week-status.js?v=20261224-completion";
import { statTerm, practiceTerm, officialPracticeTerm } from "./stat-help.js?v=20261226-facility";
import { simulationCard } from "./simulation.js?v=20261226-facility";
import { practiceCamera } from "./facility-motion.js?v=20261226-facility";
import { sportFamily } from "./catalog.js?v=20261221-week2";

const phases = ["Coaching staff","Practice sessions","Practice plan","Game day","Results"];
const paths = ["staff","sessions","plan","games","summary"];
const methods = {
  existing:"Use existing groups", random:"Randomly divide players", manual:"Choose the groups myself",
  matched:"Same players in both blocks", previous:"Compare with previous practice"
};
const methodNotes = {
  existing:"The first practice group runs the new drill. The second keeps its regular routine.",
  random:"The staff will randomly split your selected players into two groups when practice starts.",
  manual:"Assign each player to the new drill or to regular practice.",
  matched:"Each player runs both the new drill and the regular routine.",
  previous:"Run the new drill and compare with each selected player’s recorded block immediately before the change."
};
const off = test => test ? " disabled" : "";
const button = (key, label, style="", disabled=false, extra="") =>
  `<button type="button" class="pf-button ${style}" data-pf="${esc(key)}"${off(disabled)} ${extra}>${esc(label)}</button>`;
const primary = (key,label,disabled=false,extra="") => button(key,label,"pf-primary",disabled,extra);
const evidenceLink = (id,label="View Evidence",style="pf-link") => button("evidence/"+id,label,style);
const labelFor = (id,players) => players.find(p=>p.id===id)?.name || "Unavailable";
const portrait = id => `<canvas class="player-portrait" width="300" height="375" data-player-id="${esc(id)}" role="img" aria-label="Player portrait"></canvas>`;
const option = (value,label,active) => `<option value="${esc(value)}"${String(value)===String(active)?" selected":""}>${esc(label)}</option>`;
const select = (id,label,choices,active,disabled=false) => `<label class="pf-control">${esc(label)}<select data-pf-field="${esc(id)}"${off(disabled)}>${
  choices.map(([key,text])=>option(key,text,active)).join("")}</select></label>`;
const tag = title => `<p class="pf-tag">${esc(title)}</p>`;
const groupLabel = (setup, index) => index ? (setup.method==="previous"?"Previous practice":"Regular practice") : "New drill";
const sum = list => list.reduce((t,v)=>t+v,0);
const total = (rows,key) => sum(rows.map(row=>row[key]));
const sample = (rows,key) => ({n:total(rows,key),d:sum(rows.map(r=>r.n??1))});
const valueOf = ({n,d}) => d>0 && Number.isFinite(n) ? n/d : null;
const rate = (pair,percent=true) => valueOf(pair)===null?"—":percent?(100*pair.n/pair.d).toFixed(1)+"%":valueOf(pair).toFixed(3);
const count = ({n,d}) => d>0 && Number.isFinite(n) ? `${n} / ${d}` : "Unavailable";
const compact = (pair,percent=true) => `<b>${rate(pair,percent)}</b><small>${count(pair)}</small>`;
const actor = (p,id) => p.players.find(a=>a.id===id);
const atProposal = (p,id) => p.proposals.find(item=>item.id===id) || p.proposals[0];
const positions = p => [...new Set(p.players.map(a=>a.position))];
const record = (r,sport) => [r.wins,r.losses,...(sportFamily(sport)==="soccer"?[r.draws]:[])].join("–");
const hasLive = f => !!f?.next && f.next.stage!=="pregame";
const getResults = f => f?.results || [];
// Both Pages entry points enforce style-src 'self'. Apply numeric lengths
// via the CSSOM after each render, including slider-only updates.
function sizeBars(root) {
  root.querySelectorAll("[data-pf-width]").forEach(bar=>{
    bar.style.width=Number(bar.dataset.pfWidth)+"%";
    if (bar.dataset.pfLeft!=null) bar.style.left=Number(bar.dataset.pfLeft)+"%";
  });
}
const phase = page => ({evidence:0,watch:1,result:1,final:3})[page] ?? paths.indexOf(page);
const resolve = (p,f) => f?.summary ? "summary" : hasLive(f) ? "games" :
  getResults(f).length ? "final" : p.plan ? "games" : p.sessions.length===3 ? "plan" : p.sessions.length ? "result" : "staff";
const canOpen = (p,f,index) => index<2 || (index===2 && p.sessions.length===3) ||
  (index===3 && (!!f?.next || !!getResults(f).length)) || (index===4 && !!f?.summary);

function chart(title,rows,unit,percent=true) {
  const values = rows.map(r=>valueOf(r.pair)).filter(v=>v!==null);
  const low = percent?0:Math.min(0,Math.floor(Math.min(...values)));
  const high = percent?1:Math.max(1,Math.ceil(Math.max(...values)));
  const scale = v => 100*(v-low)/(high-low);
  const tick = v => percent?Math.round(100*v)+"%":Number(v.toFixed(2));
  return `<section class="pf-chart"><div class="pf-chart-head"><h3>${title}</h3>
    <small>Count / ${esc(unit)}</small></div>
    <div class="pf-chart-axis" aria-hidden="true">${[0,.25,.5,.75,1].map(t=>`<span>${tick(low+t*(high-low))}</span>`).join("")}</div>
    ${rows.map(({label,pair,accent},i)=>{
      const value=valueOf(pair);
      const fill=value===null ? "" : `<i class="pf-tone-${accent??i}" data-pf-left="${Math.min(scale(0),scale(value))}" data-pf-width="${Math.abs(scale(value)-scale(0))}"></i>`;
      return `<div class="pf-bar"><span>${esc(label)}</span><div class="pf-track">${fill}</div><span>${compact(pair,percent)}</span></div>`;
    }).join("")}</section>`;
}

function quickLook(p) {
  const labels=p.claimGroups==="attendance"?["Regular","Attended"]:["Before","After"];
  return labels.map((label,i)=>({label,pair:sample(p.history.filter(r=>p.claimGroups==="attendance" ?
    r.period===4 && Number(actor(p,r.playerId).attended)===i : r.period===3+i),"a")}));
}
function trail(practice,fixtures,view) {
  const current=phase(view.page), done=[practice.sessions.length>0,practice.sessions.length===3,
    !!practice.plan,getResults(fixtures).length===2,!!fixtures?.summary];
  return `<nav class="pf-steps" aria-label="Practice Facility">${paths.map((key,i)=>
    `<button type="button" data-pf="${key}"${current===i?' aria-current="step"':""}${off(!canOpen(practice,fixtures,i))}>
      <span>${done[i]?"✓":"0"+(i+1)}</span> <b>${phases[i]}</b><em>${["Staff","Sessions","Plan","Games","Results"][i]}</em></button>`).join("")}</nav>`;
}
function sessionsStrip(practice,view) {
  if (!practice.sessions.length) return "";
  return `<div class="pf-strip"><b>Session log</b>${practice.sessions.map((s,i)=>
    button("result/"+i,(i+1)+" · "+atProposal(practice,s.setup.proposalId).drill,
      view.page==="result" && view.index===i?"pf-current":"pf-link")).join("")}</div>`;
}
function onward(p,f) {
  if (p.sessions.length<3) return primary("sessions",p.sessions.length?"Run Another Practice →":"Set Up a Practice →");
  if (!p.plan) return primary("plan","Build Practice Plan →");
  return f?.summary ? primary("summary","View Week 9 Results →") : primary("games","Go to Game Day →");
}
function staff(p,f) {
  return `<div class="pf-lead"><div><h3>Three requests for practice time</h3>
    <p>Your staff has been tracking drills. You have three sessions to investigate before setting a 60-minute daily plan.</p></div>
    ${onward(p,f)}</div>
    <section class="pf-proposals">${p.proposals.map((item,i)=>{
      const pairs=quickLook(item);
      return `<article class="pf-proposal pf-tone-${i}">
        <header>${tag(item.role)}<strong>+${item.minutes} min</strong></header>
        <h3>${esc(item.drill)}</h3><p>${esc(item.emphasis)}</p>
        <div class="pf-micro"><div>${practiceTerm(item,0)}</div>${pairs.map(({label,pair})=>
          `<div><small>${label}</small><b>${rate(pair)}</b><i data-pf-width="${100*(valueOf(pair)||0)}"></i></div>`).join("")}</div>
        <blockquote>“${esc(item.claim)}”</blockquote>
        ${item.film?`<small>From your Film Room plan · ${item.film.minutes} minutes</small>`:""}
        ${evidenceLink(item.id,"View Evidence →","pf-outline")}</article>`;
    }).join("")}</section>
    <p class="pf-note">Practice observations are separate from official game statistics.</p>`;
}

const periods=["Block 1","Block 2","Block 3","Before","After"];
function evidence(p,f,view) {
  const item=atProposal(p,view.proposalId), filter=view.filter || {};
  const metric=filter.metric==="b"?"b":"a", attended=item.claimGroups==="attendance";
  const group=filter.compare || (attended?"attendance":"period");
  const selected=actor(item,filter.player);
  const eligible = item.players.filter(a=>(!filter.position||a.position===filter.position) && (!selected||a.id===selected.id));
  const rows=item.history.filter(r=>eligible.some(a=>a.id===r.playerId) &&
    (filter.condition==null || filter.condition==="" || r.condition===+filter.condition));
  const byPeriod = (period,subset=rows) => subset.filter(r=>r.period===period);
  const attendance = group==="attendance";
  const selectedBlock=+(filter.block??4);
  const subsets = attendance ? ["Regular","Attended"].map((label,i)=>[label,
    byPeriod(selectedBlock).filter(r=>Number(actor(item,r.playerId).attended)===i)]) :
    periods.map((label,i)=>[label,byPeriod(i)]).slice(group==="timeline"?0:3);
  const timeTally = key => subsets.map(([label,s],i)=>({label,pair:sample(s,key),accent:i===subsets.length-1?1:0}));
  const playerLine = a => `<tr><th scope="row"><button type="button" class="pf-link pf-button" data-pf="athlete/${esc(a.id)}">${esc(a.name)}</button>
    <small>${esc(a.position)} · ${a.attended?"Attended":"Regular"}</small></th>${[3,4].map(i=>`<td>${compact(sample(byPeriod(i).filter(r=>r.playerId===a.id),metric))}</td>`).join("")}</tr>`;
  const film=item.film;
  const returnPage=view.back || "staff";
  return `<div class="pf-row">${button("back","← "+(returnPage==="result"?"Session report":phases[phase(returnPage)]),"pf-link")}
      ${select("proposal","Staff proposal",p.proposals.map(a=>[a.id,a.drill]),item.id)}</div>
    <div class="pf-evidence">
    <aside class="pf-quote">${tag(item.role)}<h3>${esc(item.drill)}</h3>
      <blockquote>“${esc(item.claim)}”</blockquote>
      <p>${esc(item.detail)}</p>
      ${film?`<details><summary>Film Room · ${film.minutes} minutes</summary><p>${esc(item.emphasis)}</p>
        <p>${esc(film.phase || "")} ${esc(film.action)} · ${esc(film.outcome)}</p>
        <p>${(film.playerIds || []).map(id=>actor(item,id)?.name).filter(Boolean).map(esc).join(" · ")}</p></details>`:""}
      ${!view.readOnly && p.sessions.length<3?primary("test/"+item.id,"Test This Drill →"):onward(p,f)}</aside>
    <section class="pf-panel">
      ${tag("Practice observations")}
      ${chart(practiceTerm(item,metric==="a"?0:1),timeTally(metric),item.unit)}
      <div class="pf-filters">
        ${select("compare","Compare",[["period","Before and after"],["timeline","All five blocks"],["attendance","Practice attendance"]],group)}
        ${attendance?select("block","Practice block",periods.map((label,i)=>[i,label]),selectedBlock):""}
        ${select("metric","Measure",item.metrics.map((v,i)=>[i?"b":"a",v]),metric)}
        ${select("condition","Conditions",[["","All conditions"],...item.conditions.map((v,i)=>[i,v])],filter.condition??"")}
        ${positions(item).length>1?select("position","Position",[["","All positions"],...positions(item).map(v=>[v,v])],filter.position??""):""}
        ${select("player","Player",[["","All players"],...item.players.filter(a=>!filter.position||a.position===filter.position)
          .map(a=>[a.id,a.name])],filter.player??"")}
        ${button("clear","Reset filters","pf-link")}
      </div>
      ${selected?`<div class="pf-athlete">${portrait(selected.id)}<p><b>${esc(selected.name)}</b> · ${esc(selected.position)}<br>${selected.attended?"Attended the extra session":"Regular practice"}</p></div>`:""}
      <p class="pf-note">“Before” is the last block before the change. “After” is the next block. Attendance refers to the extra session. A dash means no recorded attempts.</p>
      <details><summary>Second measure</summary>${chart(practiceTerm(item,metric==="a"?1:0),timeTally(metric==="a"?"b":"a"),item.unit)}</details>
      <details><summary>Player comparisons · ${eligible.length}</summary>
        <table><thead><tr><th>Player</th><th>Before</th><th>After</th></tr></thead><tbody>${eligible.map(playerLine).join("")}</tbody></table></details>
      <details><summary>Attempts by condition</summary>
        ${item.conditions.map((label,i)=>`<div>${chart(esc(label),subsets.map(([name,r])=>({label:name,pair:sample(r.filter(row=>row.condition===i),metric)})),item.unit)}</div>`).join("")}</details>
    </section></div>`;
}

export function setupIssue(item,setup) {
  if (!item || !setup?.method) return "Choose how to group the players.";
  const players=item.players.filter(a=>setup.players.includes(a.id));
  if (!players.length) return "Choose at least one player.";
  if (setup.method==="random" && players.length<2) return "Choose at least two players for a random split.";
  if (setup.method==="existing" && new Set(players.map(a=>a.group)).size<2) return "Include at least one player from each practice group.";
  if (setup.method==="manual" && (!setup.comparison.length || setup.comparison.length===players.length))
    return "Include at least one player in each group.";
  return "";
}
function freshSetup(item) {
  return {proposalId:item.id,method:"",players:item.players.map(a=>a.id),comparison:[],conditions:["both","both"],focus:"a"};
}
function rosterEditor(item,setup,view) {
  const byHand=setup.method==="manual", all=setup.players;
  const rows=item.players.filter(a=>!view.position || view.position===a.position);
  return `<details class="pf-roster"${byHand||view.rosterOpen?" open":""}><summary>Players · ${all.length} of ${item.players.length} selected</summary>
    <div class="pf-row">
      ${positions(item).length>1?select("role","Show",[["","All positions"],...positions(item).map(v=>[v,v])],view.position || ""):""}
      ${button("include","Select shown","pf-link")}${button("exclude","Clear shown","pf-link")}</div>
    <div class="pf-picks">${rows.map(a=>{
      const checked=all.includes(a.id), comparison=setup.comparison.includes(a.id);
      const name=`<span>${esc(a.name)}<small>${esc(a.position)} · #${esc(a.number)}${setup.method==="existing"?" · "+groupLabel(setup,a.group):""}</small></span>`;
      return byHand?`<label>${name}<select data-pf-field="group/${esc(a.id)}">${[["drill","Drill"],["regular","Regular"],["out","Sit out"]].map(
        ([k,l])=>option(k,l,!checked?"out":comparison?"regular":"drill")).join("")}</select></label>`:
        `<label><input type="checkbox" data-pf-field="player/${esc(a.id)}"${checked?" checked":""}>${name}</label>`;
    }).join("")}</div></details>`;
}
function setupForm(p,f,view,{blocked,readOnly}) {
  const noRuns=p.sessions.length===3;
  if (noRuns||readOnly) return `<div class="pf-lead"><div><h3>Practice sessions</h3>
    <p>${noRuns?"All three sessions are on file. Select any session to revisit the results or watch the replay.":"Only the student can run a new session."}</p></div>${noRuns?onward(p,f):""}</div>`;
  const setup=view.setup;
  if (!setup) return `<div class="pf-lead"><div><h3>Session ${p.sessions.length+1} · Choose a drill</h3>
    <p>Test any proposal. You can repeat a drill in later sessions.</p></div></div>
    <div class="pf-proposals">${p.proposals.map((a,i)=>`<article class="pf-proposal pf-tone-${i}">
      ${tag(a.role)}<h3>${esc(a.drill)}</h3><p>${esc(a.emphasis)}</p>
      ${evidenceLink(a.id)}${button("test/"+a.id,"Set Up This Drill →","pf-outline")}</article>`).join("")}</div>`;
  const item=atProposal(p,setup.proposalId), issue=setupIssue(item,setup);
  const alternatives=Object.entries(methods).filter(([key])=>["previous","matched"].includes(key) ||
    (item.players.length>=2 && (key!=="existing" || new Set(item.players.map(a=>a.group)).size>1)));
  const conditions=[["both","Both conditions"],...item.conditions.map((x,i)=>[i,x])];
  const description = setup.method==="random"?"Random split" : setup.method==="manual" || setup.method==="existing" ?
    ["Drill","Regular"].map((label,i)=>label+" · "+setup.players.filter(id=>
      setup.method==="manual"?Number(setup.comparison.includes(id))===i:actor(item,id).group===i).length).join("   /   ") :
    setup.method==="matched"?"Two blocks each":setup.method==="previous"?"Previous block on file":"";
  return `<div class="pf-lead"><div>${tag("Session "+(p.sessions.length+1)+" of 3")}<h3>${esc(item.drill)}</h3></div>
    ${evidenceLink(item.id)}${button("choose","Change drill")}</div>
    <div class="pf-setup">
      <div class="pf-panel">
        ${select("method","Group assignment",[["","Choose a method"],...alternatives],setup.method)}
        <p>${esc(methodNotes[setup.method] || "Select a grouping to get started.")}</p>
        ${rosterEditor(item,setup,view)}
        <div class="pf-filters">
          ${select("new","New drill",conditions,setup.conditions[0])}
          ${setup.method==="previous"?"":select("other","Regular practice",conditions,setup.conditions[1])}
        </div>
        ${select("focus","Track during practice",item.metrics.map((v,i)=>[i?"b":"a",v]),setup.focus)}
        <p class="pf-note">The report includes ${practiceTerm(item,0)} and ${practiceTerm(item,1)}.</p>
      </div>
      <aside class="pf-quote">${tag("Practice order")}
        <h3>${esc(item.emphasis)}</h3>
        <p>${setup.players.length} players · ${esc(methods[setup.method] || "Groups undecided")}<br>${esc(description)}</p>
        <p>Drill · ${esc(item.conditions[setup.conditions[0]] || "Both conditions")}<br>
          ${setup.method==="previous"?"Comparison · Previous practice": "Regular · "+esc(item.conditions[setup.conditions[1]] || "Both conditions")}</p>
        <p>Track ${practiceTerm(item,setup.focus==="a"?0:1)}.</p>
        <p class="pf-note">${setup.method==="previous"?"24 new attempts":"24 attempts per group"} · One session. You can replay every attempt afterward.</p>
        ${issue?`<p role="status">${issue}</p>`:""}
        ${primary("run","Run Practice →",blocked||!!issue,'data-pf-save="experiment"')}</aside>
    </div>`;
}

// Repeated trials can differ in which measure was displayed during playback.
// The actual groups and conditions must match. Never pool a repeated baseline.
export function compatible(a,b) {
  const x=a.setup,y=b.setup;
  return x.method!=="previous" && x.method===y.method && x.proposalId===y.proposalId &&
    x.conditions.every((c,i)=>c===y.conditions[i]) &&
    a.groups.every((group,i)=>group.length===b.groups[i].length && group.every(id=>b.groups[i].includes(id)));
}
function tally(session,attempts,group,metric) {
  return sample(group===1 && session.setup.method==="previous" ?
    session.baseline : attempts.filter(r=>r.group===group), metric);
}
function result(p,f,view) {
  const session=p.sessions[view.index], {setup}=session, item=atProposal(p,setup.proposalId);
  const matched=p.sessions.filter(other=>compatible(session,other));
  const pooled=view.pool && matched.length>1;
  const attempts=pooled?matched.flatMap(s=>s.attempts):session.attempts;
  const byGroup=key=>[0,1].map(i=>({label:groupLabel(setup,i),pair:tally(session,attempts,i,key)}));
  const choices=key=>key==="a"?0:1;
  return `<div class="pf-lead"><div>${tag("Practice only · Session "+(view.index+1))}
    <h3>${esc(item.drill)}</h3><p>${esc(methods[setup.method])} · ${attempts.length} recorded attempts</p></div>
    ${button("watch/"+view.index,"Replay Session")}${onward(p,f)}</div>
    <div class="pf-panel">
      ${matched.length>1?`<div class="pf-row"><b>${pooled?"Pooled sessions "+matched.map(s=>p.sessions.indexOf(s)+1).join(", "):"Session "+(view.index+1)}</b>
        ${button("pool",pooled?"Show only this session":"Combine "+matched.length+" matching sessions","pf-link")}</div>`:""}
      <div class="pf-two">${[setup.focus,setup.focus==="a"?"b":"a"].map(key=>
        chart(practiceTerm(item,choices(key)),byGroup(key),item.unit)).join("")}</div>
      <div class="pf-two">${session.groups.map((ids,i)=>`<div><b>${groupLabel(setup,i)}</b>
        <p>${esc((i && setup.method==="previous")?"Last block before the change":item.conditions[setup.conditions[i]]||"Both conditions")}</p>
        <details ${ids.length<6?"open":""}><summary>${ids.length} ${ids.length===1?"athlete":"athletes"}</summary>
        <p>${ids.map(id=>esc(labelFor(id,item.players))).join(" · ")}</p></details></div>`).join("")}</div>
      ${p.sessions.length>1?`<details><summary>Compare sessions · Tracked measures</summary>
        <div class="pf-log"><table><thead><tr><th>Drill</th><th>Setup</th><th>Measure</th><th>New drill</th><th>Comparison</th></tr></thead>
        <tbody>${p.sessions.map((s,i)=>{
          const proposal=atProposal(p,s.setup.proposalId), key=s.setup.focus;
          return `<tr><th scope="row">${button("result/"+i,(i+1)+" · "+proposal.drill,"pf-link")}</th>
            <td>${esc(methods[s.setup.method])}</td><td>${practiceTerm(proposal,key==="a"?0:1)}</td>
            <td>${compact(tally(s,s.attempts,0,key))}</td><td>${compact(tally(s,s.attempts,1,key))}</td></tr>`;
        }).join("")}</tbody></table></div></details>`:""}
      <details><summary>Attempt log · Session ${view.index+1}</summary>
        <div class="pf-log"><table><thead><tr><th>#</th><th>Player</th><th>Group</th><th>Conditions</th><th>Outcome</th></tr></thead>
        <tbody>${session.attempts.map((a,i)=>`<tr><td>${i+1}</td><td>${esc(labelFor(a.playerId,item.players))}</td>
          <td>${groupLabel(setup,a.group)}</td><td>${esc(item.conditions[a.condition])}</td><td>${esc(a.outcome)}</td></tr>`).join("")}</tbody></table></div></details>
      <div class="pf-row">${evidenceLink(item.id,"Review original evidence")}${button("staff","Review Coaching Proposals","pf-link")}</div>
    </div>`;
}
function liveStat(session,i,countSoFar) {
  return compact(tally(session,session.attempts.slice(0,countSoFar),i,session.setup.focus));
}
function watch(p,view) {
  const session=p.sessions[view.index], {setup}=session, item=atProposal(p,setup.proposalId);
  const attempt=session.attempts[0];
  return `<section class="pf-watch">
    <div class="pf-reel"><canvas width="1728" height="1676" data-pf-canvas role="img" aria-label="Recorded practice attempts"></canvas></div>
    <aside>${tag("Practice · Session "+(view.index+1))}<h3>${esc(item.drill)}</h3>
      <div class="pf-athlete"><span data-pf-portraits>${item.players.filter(player=>setup.players.includes(player.id)).map(a=>
        `<span data-pf-person="${esc(a.id)}"${a.id===attempt.playerId?"":" hidden"}>${portrait(a.id)}</span>`).join("")}</span>
        <div><p data-pf-count>Attempt 1 of ${session.attempts.length}</p><b data-pf-name>${esc(labelFor(attempt.playerId,item.players))}</b>
          <small data-pf-condition>${esc(item.conditions[attempt.condition])}</small></div></div>
      <strong data-pf-call role="status">${groupLabel(setup,attempt.group)}</strong>
      <p>${practiceTerm(item,setup.focus==="a"?0:1)}</p>
      <div class="pf-score">${[0,1].map(i=>`<div data-pf-group="${i}" aria-current="${i===attempt.group}">
        <small>${groupLabel(setup,i)}</small><span data-pf-rate="${i}">${liveStat(session,i,0)}</span></div>`).join("")}</div>
      <div class="pf-row">${button("pause","Pause")}${[1,2,4,8].map(x=>button("speed/"+x,x+"×","",false,`aria-pressed="${x===(view.speed||1)}"`)).join("")}</div>
      ${primary("result/"+view.index,"Skip to Results →")}
    </aside></section>`;
}
function playSession(root,league,view,end) {
  const session=league.practice.sessions[view.index], item=atProposal(league.practice,session.setup.proposalId);
  const find=selector=>root.querySelector(selector), canvas=find("[data-pf-canvas]");
  const window=root.ownerDocument.defaultView;
  if (!canvas?.getContext || !window?.requestAnimationFrame) return ()=>{};
  const draw=practiceCamera(league,item);
  const reduced=window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  let frame,elapsed=0,last,paused=!!reduced,displayed="",disposed=false;
  const pause=find('[data-pf="pause"]');
  function update() {
    pause.textContent=paused?"Play":"Pause";
    pause.setAttribute("aria-pressed",String(paused));
  }
  function tick(time) {
    if (disposed) return;
    if (!paused && last!=null) elapsed+=Math.min(100,time-last)*(view.speed||1);
    last=time;
    const cursor=elapsed/2760, index=Math.floor(cursor), portion=cursor-index;
    if (index>=session.attempts.length) {end();return;}
    const a=session.attempts[index], player=actor(item,a.playerId), done=portion>=.77 || !!reduced;
    const frameId=index+"-"+done;
    if (!reduced || displayed!==frameId) draw(canvas,a,portion,reduced);
    if (displayed!==frameId) {
      displayed=frameId;
      find("[data-pf-count]").textContent="Attempt "+(index+1)+" of "+session.attempts.length;
      find("[data-pf-name]").textContent="#"+player.number+" "+player.name;
      find("[data-pf-condition]").textContent=item.conditions[a.condition];
      find("[data-pf-call]").textContent=groupLabel(session.setup,a.group)+(done?" · "+a.outcome:"");
      root.querySelectorAll("[data-pf-person]").forEach(node=>{node.hidden=node.dataset.pfPerson!==a.playerId;});
      for (const i of [0,1]) {
        find('[data-pf-group="'+i+'"]').setAttribute("aria-current",String(a.group===i));
        find('[data-pf-rate="'+i+'"]').innerHTML=liveStat(session,i,index+Number(done));
      }
    }
    if (!paused) frame=window.requestAnimationFrame(tick);
  }
  pause.addEventListener("click",()=>{
    paused=!paused; update();
    if (paused) window.cancelAnimationFrame(frame);
    else {last=null;frame=window.requestAnimationFrame(tick);}
  });
  update();
  tick(0);last=null;
  return ()=>{disposed=true;window.cancelAnimationFrame(frame);};
}

const drills = p => p.proposals.map(a=>a.drill).concat("General team practice");
function minuteBar(p,minutes) {
  return `<div class="pf-rail" aria-hidden="true">${minutes.map((m,i)=>
    `<div class="pf-tone-${i}" data-pf-width="${100*m/60}">${m>5?m+" min":""}</div>`).join("")}</div>
    <div class="pf-legend">${drills(p).map((name,i)=>`<span class="pf-tone-${i}">${esc(name)} · <b>${minutes[i]} min</b></span>`).join("")}</div>`;
}
function minutesSummary(p,minutes) {
  return `<strong>${60-sum(minutes)} minutes remaining</strong>${minuteBar(p,minutes)}`;
}
function schedule(p,f,view,{blocked,readOnly}) {
  const minutes=view.minutes || p.plan || [0,0,0,60], live=hasLive(f), fixed=readOnly || live;
  const modified=!p.plan || p.plan.some((m,i)=>m!==minutes[i]);
  return `<div class="pf-lead"><div><h3>60 minutes a day</h3><p>${live?"Your game is underway. You can change the schedule after the final.":"Set aside time for each drill or keep general team practice. Changes apply to future games only."}</p></div>
    ${p.plan?onward(p,f):""}</div>
    <section class="pf-panel">
    <div class="pf-allocation" data-pf-allocation aria-live="polite">${minutesSummary(p,minutes)}</div>
    ${drills(p).map((name,i)=>`<div class="pf-minute pf-tone-${i}">
      <label for="pf-time-${i}">${esc(name)}<small>${i===3?"Team routine":esc(p.proposals[i].role)+" · Requested "+p.proposals[i].minutes+" min"}</small></label>
      <input type="range" min="0" max="60" step="5" value="${minutes[i]}" id="pf-time-${i}" data-pf-time="${i}"${off(fixed||blocked)}>
      <output for="pf-time-${i}" data-pf-output="${i}">${minutes[i]} min</output>
      ${i<3?evidenceLink(p.proposals[i].id):""}</div>`).join("")}
    <div class="pf-row">
      <p data-pf-minutes-note>${modified&&!fixed?"Unsaved · Drill increases draw from general practice first.":"Confirmed schedule"}</p>
      ${fixed?"":primary("confirm","Confirm Practice Schedule",blocked||sum(minutes)!==60||!modified,'data-pf-save="plan"')}
    </div></section>`;
}

function bindMinutes(root,p,view) {
  const sliders=root.querySelectorAll("[data-pf-time]");
  sliders.forEach((slider,i)=>slider.addEventListener("input",()=>{
    if (slider.disabled) return;
    const values=view.minutes ||= (p.plan || [0,0,0,60]).slice();
    const other=sum(values.slice(0,3))- (i===3?0:values[i]);
    values[i]=Math.min(+slider.value,60-other);
    if (i!==3) values[3]=Math.min(values[3],60-other-values[i]);
    const modified=!p.plan || values.some((v,i)=>p.plan[i]!==v);
    root.querySelector("[data-pf-allocation]").innerHTML=minutesSummary(p,values);
    sizeBars(root);
    sliders.forEach((node,j)=>{
      node.value=values[j];
      root.querySelector('[data-pf-output="'+j+'"]').textContent=values[j]+" min";
    });
    root.querySelector("[data-pf-minutes-note]").textContent=modified?
      "Unsaved · Drill increases draw from general practice first.":"Confirmed schedule";
    root.querySelector('[data-pf-save="plan"]').disabled=!modified || sum(values)!==60;
  }));
}

function logo(team) {
  return `<span class="pf-mark" aria-hidden="true" data-logo-id="${esc(team.logoId)}" data-logo-primary="${esc(team.primaryColor)}" data-logo-secondary="${esc(team.secondaryColor)}"></span>`;
}
function matchup(sport,teams,home,score) {
  return `<div class="pf-match">${teams.map((t,i)=>`<div>${logo(t)}<div>${tag(i===home?"Home":"Away")}
    <h3>${esc(t.name)}</h3>${score?"":`<p>${statTerm("Record","record",sport)} ${record(t,sport)} · ${statTerm("Poll","poll",sport)} #${t.pollRank}</p>`}
    </div>${score?`<strong>${score[i]}</strong>`:""}</div>`).join("")}</div>`;
}
function games(league,view,options) {
  const {practice:p,fixtures:f,sportKey:sport}=league, c=f.next;
  const active=hasLive(f), n=getResults(f).length;
  const controls=button("play","Play Game","pf-primary",options.blocked)+
    primary("simulate","Simulate Game",options.blocked,'data-pf-save="simulate"');
  const summary=`<div class="pf-lead"><div>${tag("Game "+(n+1)+" of 2 · Round "+c.round)}
    <h3>${esc(c.date)}</h3></div>${n?button("final/0","Previous Final"):""}</div>${matchup(sport,c.teams,c.home)}`;
  if (active) return summary+`<div class="pf-lead"><p>${c.stage==="finish"?"The recording is complete. The final is waiting to be posted.":"Play is underway with the original lineup and practice schedule."}</p>
    ${button("play",options.readOnly?"Inspect Game":"Resume Game →","pf-primary",options.blocked)}</div>`;
  return summary+simulationCard("fixture",{
    preview:c.preview, roster:league.roster, starterIds:c.starterIds, ...options, className:"pf-ready",
    kicker:"Practice Facility · Game Day",title:"Set for the next matchup?",action:controls,
    note:`<div class="pf-row">${button("play",options.readOnly?"Review lineup":"Scout & edit lineup","pf-link",options.blocked)}
      ${button("plan","Practice plan","pf-link",options.blocked)}</div>${minuteBar(p,c.practiceMinutes||p.plan)}
      ${view.minutes?.some((v,i)=>p.plan[i]!==v)?"<p>Unsaved practice edits. The confirmed schedule above will apply.</p>":""}`
  });
}

const finalKeys = {
  basketball:["points","assists","rebounds","turnovers"],
  soccer:["goals","shotsOnTarget","saves","assists"],
  volleyball:["kills","aces","digs","blocks"],
  football:["passYards","rushYards","receivingYards","tackles"],
  baseball:["hits","hr","rbi","strikeouts"],softball:["hits","hr","rbi","strikeouts"]
};
function standings(result,sport) {
  return `<details><summary>Standings & rankings</summary><div class="pf-log">
    <table><thead><tr><th>Team</th>${[["Record","record"],["Standing","standingRank"],["Poll","poll"],["Elo rank","eloRank"],["My system","custom"]]
      .map(([label,id])=>`<th>${statTerm(label,id,sport)}</th>`).join("")}</tr></thead><tbody>
      ${result.standings.map(r=>{
        const t=result.teams.find(t=>t.id===r.teamId), rank=result.rankings.find(t=>t.teamId===r.teamId);
        return `<tr><th>${esc(t.name)}</th><td>${record(r,sport)}</td><td>${r.rank}</td><td>${rank?.pollRank??"—"}</td>
          <td>${rank?.eloRank??"—"}</td><td>${rank?.rank??"—"}</td></tr>`;
      }).join("")}</tbody></table></div></details>`;
}
function box(result,sport) {
  const [ours,theirs]=["student","other"].map((_,i)=>result.game.boxScores.find(b=>(b.teamId==="student")===!i));
  const term=key=>statTerm(key.replace(/([A-Z])/g," $1").toLowerCase().replace(/^./,s=>s.toUpperCase())
    .replace("Hr","Home runs").replace("Rbi","Runs batted in"),key,sport,[],true);
  const stats=finalKeys[sportFamily(sport)].filter(k=>ours.totals[k]!=null || theirs.totals[k]!=null);
  const leaders=stats.map(k=>{
    const players=ours.players.filter(a=>a.participated && a.stats[k]>0);
    const best=Math.max(...players.map(a=>a.stats[k])), top=players.filter(a=>a.stats[k]===best);
    return `<tr><th>${term(k)}</th><td>${ours.totals[k]??"—"}</td><td>${theirs.totals[k]??"—"}</td>
      <td>${top.length?esc(top.map(a=>a.name).join(", "))+" · "+best:"—"}</td></tr>`;
  });
  return `<div class="pf-log"><table><thead><tr><th>Final totals</th><th>Our team</th><th>Opponent</th><th>Our highest total</th></tr></thead>
    <tbody>${leaders.join("")}</tbody></table></div>`;
}
function gameNote(result,sport) {
  const {game}=result, d=game.details;
  const home=game.homeId==="student", us=home?game.homeScore:game.awayScore, them=home?game.awayScore:game.homeScore;
  const margin=Math.abs(us-them);
  const family=sportFamily(sport);
  const unit={soccer:"goal",football:"point",basketball:"point",volleyball:"set",baseball:"run",softball:"run"}[family];
  const lead=margin ? (us>them?"Win":"Loss")+" by "+margin+" "+unit+(margin===1?"":"s") : "Draw";
  const totals=game.boxScores.find(b=>b.teamId==="student").totals;
  const stat=(label,key)=>statTerm(label,key,sport,[],true);
  let detail="";
  if (family==="basketball" && totals.fga) {
    detail=totals.fgm+" of "+totals.fga+" "+stat("field goals","fgm")+" made";
  } else if (family==="soccer" && totals.shots!=null) {
    detail=totals.shotsOnTarget+" "+stat("on target","shotsOnTarget")+" from "+totals.shots+" "+stat("shots","shots");
  } else if (d?.periods) {
    detail="By period · "+d.periods[+!home].map((v,i)=>v+"–"+d.periods[+home][i]).join(" / ")+" (our score first)";
  } else if (d?.sets) {
    detail="By set · "+d.sets.map(set=>set[+!home]+"–"+set[+home]).join(" / ")+" (our score first)";
  } else if (d?.lineScore) {
    detail="Our runs by inning · "+d.lineScore[home?"home":"away"].map(n=>n??"×").join("  ");
  }
  return `<p><b>${lead}</b>${d?.overtimes?" · Overtime periods "+d.overtimes:""}${detail?" · "+detail:""}</p>`;
}
function finalScreen({sportKey:sport,fixtures:f,practice:p},view,options) {
  const result=f.results[view.gameIndex], game=result.game;
  const order=[game.awayId,game.homeId].map(id=>result.teams.find(t=>t.id===id));
  return `<div class="pf-lead"><div>${tag("Official final · Round "+game.round+" · "+(result.mode==="play"?"Coached":"Simulated"))}
    <h3>${statTerm("Season record","record",sport)} ${record(result.record,sport)}</h3></div>
    ${result.mode==="play"?button("replay","Watch Recording","",options.blocked):""}
    ${f.summary?primary("summary","Week 9 Results →"):primary("games","Next Matchup →")}</div>
    ${matchup(sport,order,1,[game.awayScore,game.homeScore])}
    <section class="pf-panel">${gameNote(result,sport)}${box(result,sport)}${standings(result,sport)}
      <details><summary>Practice schedule for this game</summary>${minuteBar(p,result.minutes)}</details>
    </section>`;
}

function performance({practice:p,fixtures:f,sportKey:sport},view) {
  const {metrics,beforeGames,afterGames}=f.summary;
  const original=p.originalPlan || f.results[0].minutes, revised=f.results[1].minutes.some((m,i)=>m!==original[i]);
  const measure=metrics[view.metric] || metrics[0];
  return `<div class="pf-lead"><div>${tag("Official games · Week 9")}<h3>Team performance report</h3>
    <p>${statTerm("Season record","record",sport)} ${record(f.results[1].record,sport)} · ${beforeGames} prior games · ${afterGames} games since practice</p></div>
    ${button("plan","Future practice schedule")}</div>
    <div class="pf-two">${f.results.map((r,i)=>{
      const g=r.game;
      return `<section><div class="pf-row">${tag("Game "+(i+1)+" · Round "+g.round)}${button("final/"+i,"View Final →","pf-link")}</div>
        ${matchup(sport,[g.awayId,g.homeId].map(id=>r.teams.find(t=>t.id===id)),1,[g.awayScore,g.homeScore])}</section>`;
    }).join("")}</div>
    <div class="pf-report">
      <aside class="pf-quote">${tag("Original daily schedule")}${minuteBar(p,original)}
        ${revised?`<details><summary>Second game schedule</summary>${minuteBar(p,f.results[1].minutes)}</details>`:""}
        ${button("staff","Review Coaching Proposals")}</aside>
      <section class="pf-panel">${measure?`
        ${select("official","Official game measure",metrics.map((m,i)=>[i,m.label]),view.metric||0)}
        ${chart(officialPracticeTerm(measure),[{label:"Prior "+measure.before.games,pair:measure.before},{label:"Next "+measure.after.games,pair:measure.after}],measure.denominator,measure.percent)}
        <p>${evidenceLink(p.proposals[measure.proposalIndex].id,"Practice evidence · "+p.proposals[measure.proposalIndex].drill)}</p>
        ${measure.players?.length?`<details><summary>Individual performance</summary>
          <table><thead><tr><th>Player</th><th>Prior ${beforeGames}</th><th>Next ${afterGames}</th></tr></thead><tbody>
          ${measure.players.map(a=>`<tr><th scope="row">${esc(a.name)}<small>${esc(a.position)}</small></th>
            <td>${compact(a.before,measure.percent)}</td><td>${compact(a.after,measure.percent)}</td></tr>`).join("")}</tbody></table></details>`:""}
        <p class="pf-note">${esc(measure.description)} A dash means no comparable observations.</p>
      `:"<p>No official measure had comparable opportunities in both periods.</p>"}</section>
    </div>`;
}

export function facilitySaved(league,view,change) {
  const {practice:p,fixtures:f}=league;
  if (change.type==="experiment") {
    view.page="watch";view.index=p.sessions.length-1;view.pool=false;delete view.setup;
  } else if (change.type==="plan") {
    delete view.minutes;view.page=f?.summary?"summary":"games";
  } else if (["simulate","finish"].includes(change.step)) {
    view.gameIndex=getResults(f).length-1;view.page=f.summary?"summary":"final";
    delete view.minutes;
  }
  view.enter=true;
}

export function renderFacility(league,view={},options={}) {
  const {practice:p,fixtures:f}=league;
  if (!p || !f) return "";
  if (view.page==="games" && !f.next && f.summary) {
    view.page="final";view.gameIndex=f.results.length-1;
  }
  if (!view.page || !canOpen(p,f,phase(view.page)) ||
    (["watch","result"].includes(view.page) && !p.sessions[view.index]) ||
    (view.page==="final" && !getResults(f)[view.gameIndex])) {
    view.page=resolve(p,f);view.index=p.sessions.length-1;view.gameIndex=getResults(f).length-1;
  }
  view.readOnly=!!options.readOnly;
  const content={
    staff:()=>staff(p,f),evidence:()=>evidence(p,f,view),sessions:()=>setupForm(p,f,view,options),
    watch:()=>watch(p,view),result:()=>result(p,f,view),plan:()=>schedule(p,f,view,options),
    games:()=>games(league,view,options),final:()=>finalScreen(league,view,options),summary:()=>performance(league,view)
  };
  const complete=!!f.summary, n=getResults(f).length;
  const status=renderWeekStatus(9,{
    confirmed:complete,completedWeeks:options.completedWeeks,
    draft:!!p.sessions.length,detail:"Three practice sessions and two official games are on file. Change future practice time anytime. Your original schedule and these results stay on file.",
    nextStep:hasLive(f)?"Your lineup and schedule are set for this game. Resume play to finish the matchup.":
      p.plan?"Schedule confirmed · "+n+" of 2 games final. Changes apply only to games that haven’t started.":
        p.sessions.length===3?"All three sessions are on file. Confirm a 60-minute schedule to open Game Day.":
          p.sessions.length+" of 3 sessions on file. Try another drill or repeat a session with a new setup."
  });
  return `<main class="management-main pf" tabindex="-1">
    <header class="pf-head"><span data-team-logo aria-hidden="true"></span>
      <div>${tag("Week 9 · Did It Actually Work?")}<h2>Practice Facility</h2></div>
      <div class="pf-remaining">Practice sessions remaining: <strong>${3-p.sessions.length}</strong></div>
    </header>
    ${status}${trail(p,f,view)}
    <div class="pf-body${view.enter?" pf-enter":""}" tabindex="-1">${content[view.page]()}</div>
    ${sessionsStrip(p,view)}
  </main>`;
}

function fieldChanged(view,p,control) {
  const [name,id]=control.dataset.pfField.split("/"), value=control.value;
  if (view.page==="evidence") {
    if (name==="proposal") {view.proposalId=value;view.filter={};}
    else {
      (view.filter ||= {})[name]=value;
      if (name==="position") delete view.filter.player;
    }
    return;
  }
  if (name==="official") {view.metric=+value;return;}
  const setup=view.setup;
  if (name==="method") {
    setup.method=value;
    if (value!=="manual") setup.comparison=[];
    if (value==="previous") setup.conditions[1]="both";
  }
  if (name==="role") {view.position=value;view.rosterOpen=true;}
  if (name==="new" || name==="other") setup.conditions[Number(name==="other")]=value==="both"?"both":+value;
  if (name==="focus") setup.focus=value;
  if (name==="player" || name==="group") {
    view.rosterOpen=true;
    setup.players=setup.players.filter(k=>k!==id);
    setup.comparison=setup.comparison.filter(k=>k!==id);
    if (name==="player"?control.checked:value!=="out") setup.players.push(id);
    if (name==="group" && value==="regular") setup.comparison.push(id);
  }
}

export function bindFacility(root,league,view,{redraw,save,play,replay,blocked,readOnly}) {
  const {practice:p,fixtures:f}=league;
  let disposed=false, submitting=false,stop;
  const main=root.querySelector(".pf");
  if (!main || !p || !f) return ()=>{};
  sizeBars(main);
  function go(page) {
    view.enter=page!==view.page || page==="result";view.page=page;
    redraw();
  }
  function send(change) {
    if (blocked || readOnly || submitting || disposed) return;
    submitting=true;save(change);
  }
  if (view.enter) {
    view.enter=false;
    const area=view.page==="watch"?root.querySelector(".pf-body"):main;
    area.focus?.({preventScroll:true});
    area.scrollIntoView?.({block:"start"});
  }
  if (view.page==="watch") stop=playSession(root,league,view,()=>go("result"));
  if (view.page==="plan") bindMinutes(root,p,view);
  root.querySelectorAll("[data-pf-field]").forEach(node=>node.addEventListener("change",()=>{
    if (node.disabled || disposed || blocked) return;
    const list=root.querySelector(".pf-roster");
    if (list) view.rosterOpen=list.open;
    fieldChanged(view,p,node);redraw();
    const field=Array.from(root.querySelectorAll("[data-pf-field]")).find(n=>n.dataset.pfField===node.dataset.pfField);
    field?.focus?.();
  }));
  root.querySelectorAll("[data-pf]").forEach(node=>{
    const [key,arg]=node.dataset.pf.split("/");
    if (key==="pause") return;
    node.addEventListener("click",()=>{
      if (node.disabled || disposed || submitting || blocked) return;
      if (key==="play") return play();
      if (key==="replay") return replay(f.results[view.gameIndex].gameId);
      if (key==="speed") {
        view.speed=+arg;
        root.querySelectorAll("[data-pf]").forEach(n=>{
          if (n.dataset.pf.startsWith("speed/")) n.setAttribute("aria-pressed",String(n===node));
        });
        return;
      }
      if (key==="run" && !setupIssue(atProposal(p,view.setup?.proposalId),view.setup) && p.sessions.length<3)
        return send({type:"experiment",index:p.sessions.length,setup:view.setup});
      if (key==="confirm" && !hasLive(f)) return send({type:"plan",minutes:view.minutes || p.plan || [0,0,0,60]});
      if (key==="simulate" && f.next?.stage==="pregame") return send({type:"fixture",stage:"pregame",step:"simulate",
        gameId:f.next.gameId,starterIds:f.next.starterIds});
      if (key==="evidence") {view.back=view.page;view.proposalId=arg;view.filter={};return go("evidence");}
      if (key==="back") return go(view.back || "staff");
      if (key==="clear") {view.filter={};return go("evidence");}
      if (key==="athlete") {
        (view.filter ||= {}).player=arg;view.filter.compare="timeline";view.enter=true;
        redraw();return;
      }
      if (key==="test" || key==="choose") {
        view.setup=key==="test"?freshSetup(atProposal(p,arg)):null;
        view.position="";view.rosterOpen=false;
        return go("sessions");
      }
      if (key==="include" || key==="exclude") {
        view.rosterOpen=true;
        const setup=view.setup;
        const shown=atProposal(p,setup.proposalId).players.filter(a=>!view.position||a.position===view.position).map(a=>a.id);
        if (key==="include") setup.players=[...new Set([...setup.players,...shown])];
        else {
          setup.players=setup.players.filter(id=>!shown.includes(id));
          setup.comparison=setup.comparison.filter(id=>!shown.includes(id));
        }
        return go("sessions");
      }
      if (key==="watch" || key==="result") {view.index=+arg;view.pool=false;return go(key);}
      if (key==="pool") {view.pool=!view.pool;return go("result");}
      if (key==="final") {view.gameIndex=+arg;return go("final");}
      if (paths.includes(key) && canOpen(p,f,phase(key))) go(key);
    });
  });
  return ()=>{disposed=true;stop?.();};
}
