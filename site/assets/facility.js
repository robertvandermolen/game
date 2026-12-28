// The server owns practice histories, confirmed schedules and official results.
// This controller keeps only display state and edits the student hasn't sent.
import { escapeText as esc } from "./athletic-type.js?v=20261221-week2";
import { renderWeekStatus } from "./week-status.js?v=20261224-completion";
import { statTerm, practiceTerm, officialPracticeTerm } from "./stat-help.js?v=20261228-training";
import { simulationCard } from "./simulation.js?v=20261228-playoffs";
import { sportFamily } from "./catalog.js?v=20261221-week2";

const phases = ["Practice plan","Official games","Results"];
const paths = ["plan","games","summary"];
const off = test => test ? " disabled" : "";
const button = (key, label, style="", disabled=false, extra="") =>
  `<button type="button" class="pf-button ${style}" data-pf="${esc(key)}"${off(disabled)} ${extra}>${esc(label)}</button>`;
const primary = (key,label,disabled=false,extra="") => button(key,label,"pf-primary",disabled,extra);
const evidenceLink = (id,label="View Evidence",style="pf-link") => button("evidence/"+id,label,style);
const portrait = id => `<canvas class="player-portrait" width="300" height="375" data-player-id="${esc(id)}" role="img" aria-label="Player portrait"></canvas>`;
const option = (value,label,active) => `<option value="${esc(value)}"${String(value)===String(active)?" selected":""}>${esc(label)}</option>`;
const select = (id,label,choices,active,disabled=false) => `<label class="pf-control">${esc(label)}<select data-pf-field="${esc(id)}"${off(disabled)}>${
  choices.map(([key,text])=>option(key,text,active)).join("")}</select></label>`;
const tag = title => `<p class="pf-tag">${esc(title)}</p>`;
const sum = list => list.reduce((t,v)=>t+v,0);
const total = (rows,key) => sum(rows.map(row=>row[key]));
const sample = (rows,key) => ({n:total(rows,key),d:total(rows,"n")});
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
const phase = page => ({evidence:0,final:1})[page] ?? paths.indexOf(page);
const resolve = (p,f) => f.summary ? "summary" : p.plan && f.next ? "games" : "plan";
const canOpen = (f,page) => page==="plan" || page==="evidence" || (page==="games" && !!f.next) ||
  (page==="final" && getResults(f).length>0) || (page==="summary" && !!f.summary);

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

function trail(practice,fixtures,view) {
  const current=phase(view.page), done=[!!practice.plan,getResults(fixtures).length>=2,!!fixtures.summary];
  return `<nav class="pf-steps" aria-label="Practice Facility">${paths.map((key,i)=>{
    const page=key==="games" && !fixtures.next && done[i]?"final":key;
    return `<button type="button" data-pf="${page}"${current===i?' aria-current="step"':""}${off(!canOpen(fixtures,page))}>
      <span>${done[i]?"✓":"0"+(i+1)}</span> <b>${phases[i]}</b><em>${["Plan","Games","Results"][i]}</em></button>`;
  }).join("")}</nav>`;
}

function proposals(p) {
  return `<section class="pf-proposals" aria-label="Coaching proposals">${p.proposals.map((item,i)=>{
    const argument=item.request && item.claim.endsWith(item.request) ?
      item.claim.slice(0,-item.request.length).trim() : item.claim;
    return `<article class="pf-proposal pf-tone-${i}">
      <header>${tag(item.role)}<strong>${item.minutes} min requested</strong></header>
      <div><h3>${esc(item.drill)}</h3><p>${esc(item.emphasis)}${item.film?" · Week 7 Film Room":""}</p></div>
      <blockquote>“${esc(argument)}”</blockquote>
      <div class="pf-row"><span>${practiceTerm(item,0)}</span>
        ${button("evidence/"+item.id,"View Evidence →","pf-link",false,`aria-label="View Evidence for ${esc(item.drill)}"`)}
      </div></article>`;
  }).join("")}</section>`;
}

const periods=["Block 1","Block 2","Block 3","Before","After"];
function evidence(p,view) {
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
  const returnPage=view.back || "plan";
  return `<div class="pf-row">${button("back","← Back to "+phases[phase(returnPage)].toLowerCase(),"pf-link")}
      ${select("proposal","Staff proposal",p.proposals.map(a=>[a.id,a.drill]),item.id)}</div>
    <div class="pf-evidence">
    <aside class="pf-quote pf-tone-${p.proposals.indexOf(item)}">${tag(item.role)}<h3>${esc(item.drill)}</h3>
      <blockquote>“${esc(item.claim)}”</blockquote>
      <p>${esc(item.detail)}</p>
      ${film?`<details><summary>Film Room · ${film.minutes} minutes</summary><p>${esc(item.emphasis)}</p>
        <p>${esc(film.phase || "")} ${esc(film.action)} · ${esc(film.outcome)}</p>
        <p>${(film.playerIds || []).map(id=>actor(item,id)?.name).filter(Boolean).map(esc).join(" · ")}</p></details>`:""}
    </aside>
    <section class="pf-panel">
      ${tag("Historical practice observations")}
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
      ${selected?`<div class="pf-athlete">${portrait(selected.id)}<p><b>${esc(selected.name)}</b> · ${esc(selected.position)}<br>${selected.attended?"Attended extra practice":"Regular practice"}</p></div>`:""}
      <p class="pf-note">“Before” is the last block before the change. “After” is the next block. Attendance refers to extra practice. A dash means no recorded attempts.</p>
      <details><summary>Second measure</summary>${chart(practiceTerm(item,metric==="a"?1:0),timeTally(metric==="a"?"b":"a"),item.unit)}</details>
      <details><summary>Player comparisons · ${eligible.length}</summary><div class="pf-players">
        <table><thead><tr><th>Player</th><th>Before</th><th>After</th></tr></thead><tbody>${eligible.map(playerLine).join("")}</tbody></table></div></details>
      <details><summary>Attempts by condition</summary>
        ${item.conditions.map((label,i)=>`<div>${chart(esc(label),subsets.map(([name,r])=>({label:name,pair:sample(r.filter(row=>row.condition===i),metric)})),item.unit)}</div>`).join("")}</details>
    </section></div>`;
}

const drills = p => p.proposals.map(a=>a.drill).concat("General team practice");
const initial = p => p.plan || [0,0,0,60];
const changed = (p,minutes) => {
  const current=initial(p);
  return minutes.some((v,i)=>current[i]!==v);
};
function rail(minutes) {
  return `<div class="pf-rail" aria-hidden="true">${minutes.map((m,i)=>
    `<div class="pf-tone-${i}" data-pf-width="${100*m/60}">${m>5?m+" min":""}</div>`).join("")}</div>`;
}
function minuteBar(p,minutes) {
  return rail(minutes)+`<div class="pf-legend">${drills(p).map((name,i)=>
    `<span class="pf-tone-${i}">${esc(name)} · <b>${minutes[i]} min</b></span>`).join("")}</div>`;
}
function allocation(minutes) {
  const total=sum(minutes);
  return `<div class="pf-row"><h3>Your practice plan</h3><strong>${total} / 60 min</strong></div>${rail(minutes)}`;
}
function planNote(p,minutes) {
  const left=60-sum(minutes);
  if (left) return "Unsaved · Assign the remaining "+left+" min to confirm.";
  if (changed(p,minutes)) return "Unsaved changes · Confirm to use this schedule for future games.";
  return p.plan ? "Confirmed schedule · Changes apply to future games only." :
    "Adjust in 5-minute steps. Drill time comes from general practice first.";
}
function schedule(p,f,view,{blocked,readOnly,playing}) {
  const live=hasLive(f)||playing, fixed=readOnly || live;
  const minutes=fixed ? initial(p) : view.minutes || initial(p);
  return `<p class="pf-intro">Divide <b>60 minutes</b> of daily practice among your staff’s three proposals and general team practice.</p>
    ${proposals(p)}
    <section class="pf-panel pf-plan">
    <div class="pf-allocation" data-pf-allocation aria-live="polite">${allocation(minutes)}</div>
    ${drills(p).map((name,i)=>`<div class="pf-minute pf-tone-${i}">
      <label for="pf-time-${i}">${esc(name)}</label>
      <input type="range" min="0" max="60" step="5" value="${minutes[i]}" aria-valuetext="${minutes[i]} minutes"
        id="pf-time-${i}" data-pf-time="${i}"${off(fixed||blocked)}>
      <output for="pf-time-${i}" data-pf-output="${i}">${minutes[i]} min</output></div>`).join("")}
    <div class="pf-row pf-plan-actions">
      <p data-pf-minutes-note role="status">${live?"Your schedule is fixed for this game. You can change it after the final.":
        readOnly?(p.plan?"Confirmed schedule":"No confirmed schedule"):planNote(p,minutes)}</p>
      ${fixed?"":primary("confirm","Confirm Practice Schedule",blocked||sum(minutes)!==60||!!p.plan&&!changed(p,minutes),'data-pf-save="plan"')}
    </div></section>`;
}

function bindMinutes(root,p,view,locked) {
  const sliders=root.querySelectorAll("[data-pf-time]");
  sliders.forEach((slider,i)=>slider.addEventListener("input",()=>{
    if (slider.disabled || locked()) return;
    const values=view.minutes ||= initial(p).slice();
    const other=sum(values.slice(0,3))-(i===3?0:values[i]);
    // Keep a full plan balanced both ways. A coach can also free minutes
    // directly from general practice and assign those minutes by hand.
    const full=sum(values)===60;
    values[i]=Math.min(+slider.value,60-other);
    if (i!==3) values[3]=Math.min(full?60:values[3],60-other-values[i]);
    root.querySelector("[data-pf-allocation]").innerHTML=allocation(values);
    sizeBars(root);
    sliders.forEach((node,j)=>{
      node.value=values[j];
      node.setAttribute("aria-valuetext",values[j]+" minutes");
      root.querySelector('[data-pf-output="'+j+'"]').textContent=values[j]+" min";
    });
    root.querySelector("[data-pf-minutes-note]").textContent=planNote(p,values);
    root.querySelector('[data-pf-save="plan"]').disabled=!!p.plan&&!changed(p,values) || sum(values)!==60;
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
  const previous=getResults(f)[n-1], g=previous?.game;
  const lastFinal=previous ? `<div class="pf-last">${tag("Game "+n+" · Final")}
    <strong>${[g.awayId,g.homeId].map((id,i)=>
      esc(previous.teams.find(t=>t.id===id).name)+" "+[g.awayScore,g.homeScore][i]).join(" &nbsp;–&nbsp; ")}</strong>
    ${button("final/"+(n-1),"View Final →","pf-link")}</div>`:"";
  const summary=lastFinal+`<div class="pf-lead"><div>${tag("Game "+(n+1)+" of 2 · Round "+c.round)}
    <h3>${esc(c.date)}</h3></div></div>${matchup(sport,c.teams,c.home)}`;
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
    ${f.results.map((_,i)=>i===view.gameIndex?"":button("final/"+i,"Game "+(i+1)+" final","pf-link")).join("")}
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
    <div class="pf-two">${f.results.slice(0,afterGames).map((r,i)=>{
      const g=r.game;
      return `<section><div class="pf-row">${tag("Game "+(i+1)+" · Round "+g.round)}${button("final/"+i,"View Final →","pf-link")}</div>
        ${matchup(sport,[g.awayId,g.homeId].map(id=>r.teams.find(t=>t.id===id)),1,[g.awayScore,g.homeScore])}</section>`;
    }).join("")}</div>
    <div class="pf-report">
      <aside class="pf-quote">${tag("Original daily schedule")}${minuteBar(p,original)}
        ${revised?`<details><summary>Second game schedule</summary>${minuteBar(p,f.results[1].minutes)}</details>`:""}
        <div>${tag("Coaching proposals")}${p.proposals.map(a=>evidenceLink(a.id,a.drill+" →")).join("")}</div></aside>
      <section class="pf-panel">${measure?`
        ${select("official","Official game measure",metrics.map((m,i)=>[i,m.label]),view.metric||0)}
        ${chart(officialPracticeTerm(measure),[{label:"Prior "+measure.before.games,pair:measure.before},{label:"Next "+measure.after.games,pair:measure.after}],measure.denominator,measure.percent)}
        <p>${evidenceLink(p.proposals[measure.proposalIndex].id,"Practice evidence · "+p.proposals[measure.proposalIndex].drill)}</p>
        ${measure.players?.length?`<details><summary>Individual performance</summary>
          <div class="pf-players"><table><thead><tr><th>Player</th><th>Prior ${beforeGames}</th><th>Next ${afterGames}</th></tr></thead><tbody>
          ${measure.players.map(a=>`<tr><th scope="row">${esc(a.name)}<small>${esc(a.position)}</small></th>
            <td>${compact(a.before,measure.percent)}</td><td>${compact(a.after,measure.percent)}</td></tr>`).join("")}</tbody></table></div></details>`:""}
        <p class="pf-note">${esc(measure.description)} A dash means no comparable observations.</p>
      `:"<p>No official measure had comparable opportunities in both periods.</p>"}</section>
    </div>`;
}

export function facilitySaved(league,view,change) {
  if (change.type==="plan" || ["simulate","finish"].includes(change.step)) {
    delete view.minutes;
    view.page=resolve(league.practice,league.fixtures);
    view.enter=true;
  }
}

export function renderFacility(league,view={},options={}) {
  const {practice:p,fixtures:f}=league;
  if (!p || !f) return "";
  if (!canOpen(f,view.page) || view.page==="final" && !getResults(f)[view.gameIndex]) {
    view.page=resolve(p,f);
  }
  const content={
    evidence:()=>evidence(p,view),plan:()=>schedule(p,f,view,{...options,playing:!!(league.trainingRoom?.next?.game || league.gamePlan?.next?.game || league.ticketOffice?.next?.game)}),
    games:()=>games(league,view,options),final:()=>finalScreen(league,view,options),summary:()=>performance(league,view)
  };
  const status=renderWeekStatus(9,{
    confirmed:!!f.summary,completedWeeks:options.completedWeeks,draft:!!p.plan,
    detail:"Both official games are final. Changes to future practice leave this report and both games unchanged.",
    nextStep:hasLive(f)?"Your lineup and schedule are fixed for this game. Resume play to finish the matchup.":
      "Schedule confirmed · "+getResults(f).length+" of 2 games final. Changes apply only to games that haven’t started."
  });
  return `<main class="management-main pf" tabindex="-1">
    <header class="pf-head"><span data-team-logo aria-hidden="true"></span>
      <div>${tag("Week 9 · Did It Actually Work?")}<h2>Practice Facility</h2></div>
      ${trail(p,f,view)}
    </header>
    ${status}
    <div class="pf-body${view.enter?" pf-enter":""}" tabindex="-1">${content[view.page]()}</div>
  </main>`;
}

function fieldChanged(view,control) {
  const name=control.dataset.pfField, value=control.value;
  if (name==="official") view.metric=+value;
  else if (name==="proposal") {view.proposalId=value;view.filter={};}
  else {
    (view.filter ||= {})[name]=value;
    if (name==="position") delete view.filter.player;
  }
}

export function bindFacility(root,league,view,{redraw,save,play,replay,blocked,readOnly}) {
  const {practice:p,fixtures:f}=league;
  const main=root.querySelector(".pf");
  if (!main || !p || !f) return ()=>{};
  let disposed=false, submitting=false;
  const locked=()=>blocked || disposed || submitting;
  sizeBars(main);
  function go(page) {
    view.enter=page!==view.page;
    view.page=page;
    redraw();
  }
  function send(change) {
    if (locked() || readOnly) return;
    submitting=true;
    save(change);
  }
  if (view.enter) {
    view.enter=false;
    const target=view.returnTarget && [...main.querySelectorAll("[data-pf]")].find(n=>n.dataset.pf===view.returnTarget);
    delete view.returnTarget;
    const area=target || (view.page==="evidence"?root.querySelector(".pf-body"):main);
    area.focus?.({preventScroll:true});
    area.scrollIntoView?.({block:target?"nearest":"start"});
  }
  if (view.page==="plan" && !readOnly && !league.gamePlan?.next?.game && !league.ticketOffice?.next?.game && !league.trainingRoom?.next?.game) bindMinutes(root,p,view,locked);
  root.querySelectorAll("[data-pf-field]").forEach(node=>node.addEventListener("change",()=>{
    if (node.disabled || locked()) return;
    fieldChanged(view,node);redraw();
    const field=Array.from(root.querySelectorAll("[data-pf-field]")).find(n=>n.dataset.pfField===node.dataset.pfField);
    field?.focus?.();
  }));
  root.querySelectorAll("[data-pf]").forEach(node=>{
    const [key,arg]=node.dataset.pf.split("/");
    node.addEventListener("click",()=>{
      if (node.disabled || locked()) return;
      if (key==="play") return play();
      if (key==="replay") return replay(f.results[view.gameIndex].gameId);
      if (key==="confirm" && !hasLive(f) && !league.gamePlan?.next?.game && !league.ticketOffice?.next?.game && !league.trainingRoom?.next?.game) {
        const minutes=view.minutes || initial(p);
        if (sum(minutes)===60 && (!p.plan || changed(p,minutes))) send({type:"plan",minutes:minutes.slice()});
        return;
      }
      if (key==="simulate" && f.next?.stage==="pregame") return send({type:"fixture",stage:"pregame",step:"simulate",
        gameId:f.next.gameId,starterIds:f.next.starterIds});
      if (key==="evidence") {view.back=view.page;view.proposalId=arg;view.filter={};return go("evidence");}
      if (key==="back") {
        view.returnTarget="evidence/"+view.proposalId;
        return go(view.back || "plan");
      }
      if (key==="clear") {view.filter={};return go("evidence");}
      if (key==="athlete") {
        (view.filter ||= {}).player=arg;view.filter.compare="timeline";view.enter=true;
        redraw();return;
      }
      if (key==="final") {view.gameIndex=arg==null?getResults(f).length-1:+arg;return go("final");}
      if (paths.includes(key) && canOpen(f,key)) go(key);
    });
  });
  return ()=>{disposed=true;};
}
