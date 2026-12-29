// The selection cards and print preview share scale limits and value formats.
// All observations come from the same frozen bank as the downloadable charts.
import { chartNumber, scaleFor } from "./board-brief-layout.js?v=20261228-offseason";
import { escapeText as esc } from "./athletic-type.js?v=20261221-week2";
import { reportTerm, statTerm, officialPracticeTerm, helpTerm } from "./stat-help.js?v=20261228-training";

const inks = ["#7fd5ff","#ffd184","#9cedc6"];
const ticks = (chart, value) => chartNumber(chart,value).replace(/\.0%$/, "%");
const tag = (x,y,value,anchor="middle") =>
  `<text x="${x}" y="${y}" text-anchor="${anchor}">${esc(value)}</text>`;
const grid = (path, zero) => `<path d="${path}" stroke="${zero?"#a7bfd6":"#415973"}"/>`;

function plot(chart) {
  const {categories,series,type,marker} = chart, n = categories.length;
  const axis = scaleFor(chart);
  const fraction = v => (v-axis.lo)/(axis.hi-axis.lo);
  const labels = axis.ticks.filter((t,i,a) => !t || !i || i===a.length-1 || a.length<=7 || i%2===0 && i<a.length-2);
  const parts = [];
  if (type==="bar") {
    const left=69, width=220, row=126/n, bar=row*.74/series.length;
    const x = v => left + fraction(v)*width;
    for (const t of labels) {
      parts.push(grid(`M${x(t)} 8V135`,!t),tag(x(t),153,ticks(chart,t)));
    }
    categories.forEach((name,i)=>{
      const y = 8+row*(i+.5);
      parts.push(tag(left-8,y+4,name,"end"));
      series.forEach((s,j)=>{
        const v=s.values[i];
        if (v != null) parts.push(`<rect x="${x(Math.min(0,v))}" y="${y+(j-series.length/2)*bar}" width="${Math.abs(x(v)-x(0))}" height="${bar*.9}" fill="${inks[j]}"/>`);
      });
    });
  } else {
    const left = Math.max(...labels.map(t=>ticks(chart,t).length))*7.6+13;
    const gap=(317-left)/n, x=i=>left+gap*(i+.5), y=v=>126-112*fraction(v);
    for (const t of labels) parts.push(grid(`M${left} ${y(t)}H317`,!t),tag(left-6,y(t)+4,ticks(chart,t),"end"));
    const points = n<=8 ? categories.map((_,i)=>i) : Array.from({length:5},(_,i)=>Math.round((n-1)*i/4));
    points.forEach(i=>{
      if (marker != null && i!==marker && Math.abs(x(i)-x(marker))<40) return;
      String(categories[i]).split("\n").forEach((name,j)=>{
        parts.push(tag(x(i),145+14*j,name,x(i)>311?"end":x(i)<left+10?"start":"middle"));
      });
    });
    if (marker != null) {
      if (!points.includes(marker)) parts.push(tag(x(marker),145,categories[marker],x(marker)>295?"end":"middle"));
      parts.push(`<path d="M${x(marker)} 8V130" stroke="#ffcf78" stroke-dasharray="3 3"/>`);
    }
    series.forEach((s,j)=>{
      const color=inks[j], bar=gap*.7/series.length;
      s.values.forEach((v,i)=>{
        if (v==null) return;
        if (type==="line") {
          if (i && s.values[i-1]!=null)
            parts.push(`<path d="M${x(i-1)} ${y(s.values[i-1])}L${x(i)} ${y(v)}" stroke="${color}" stroke-width="2.7"/>`);
          if (n<=16 || i===marker)
            parts.push(`<circle cx="${x(i)}" cy="${y(v)}" r="${i===marker?5:3.6}" fill="${i===marker?inks[1]:color}" stroke="#0b2036"/>`);
        } else {
          parts.push(`<rect x="${x(i)+(j-series.length/2)*bar}" y="${Math.min(y(0),y(v))}" width="${bar*.94}" height="${Math.abs(y(v)-y(0))}" fill="${color}"/>`);
        }
      });
    });
  }
  return `<svg class="bm-mini" viewBox="0 0 332 165" aria-hidden="true">${parts.join("")}</svg>`;
}

export function meetingTerm(bank, label, context="") {
  if (bank.week===15) {
    const notes={
      "Annual payroll":"Sum of salaries under contract and the three commitments for next season, in US dollars. Each player counts once.",
      "Postseason":"The last round reached, the championship or no qualification. Only the first three teams in the North qualified.",
      "Previous":"Last regular season’s salary at the open position, in US dollars.",
      "Salary":"Annual amount owed under the next contract, in US dollars.",
      "Request":"Annual salary requested for a one-season contract, in US dollars.",
      "Changed":"Count of picks replaced since the previous version. Only impossible picks can change.",
      "Correct":"Number of pregame picks that matched the eventual winner. Compare the number of eligible games.",
      "Remaining":"Items still available at this checkpoint, before the next round of decisions."
    };
    if (label==="North standings") return statTerm(label,"standingRank",bank.sportKey);
    if (Object.hasOwn(notes,label)) return helpTerm(label,{name:label,description:notes[label]});
    const c=bank.groups.flatMap(g=>g.options).find(o=>o.panel.chart.title===label)?.panel.chart;
    if (c?.help) return helpTerm(label,{name:label,description:c.help});
    if (c?.statKey==="salary") return helpTerm(label,{name:label,description:notes.Salary});
    if (c?.statKey) return statTerm(label,c.statKey,bank.sportKey,bank.rates,true);
  }
  if (bank.week===12 || bank.week===15) {
    const measure = bank.measures.find(m=>m.label===label);
    if (measure) return officialPracticeTerm(measure);
    const key = new Map([
      ["Since Meeting 2","record"],["Price","ticketPrice"],["Capacity","ticketCapacity"],["Fans","ticketAttendance"],
      ["Capacity filled","ticketFill"],["Gross","ticketGross"],["Cost","ticketCost"],["Family discounts","ticketCost"],
      ["Giveaway cost","ticketCost"],["Net","ticketNet"],["Net ticket revenue","ticketNet"],["Opening","tacticMix"],
      ["Resumed","tacticMix"],["Planned","tacticMix"],["For","for"],["Against","against"],["Our place","poll"]
    ]).get(label);
    if (key) return statTerm(label,key,bank.sportKey);
  }
  return reportTerm(label,bank.sportKey,context,bank.rates);
}

export function graphCard(bank, option, index, active, blocked) {
  const {chart:c}=option.panel;
  const measure=bank.measures.find(m=>m.label===c.measure);
  const title=c.help ? helpTerm(c.title,{name:c.title,description:c.help}) :
    measure ? officialPracticeTerm(measure) : c.statKey && c.statKey!=="salary" ?
    statTerm(c.title,c.statKey,bank.sportKey,bank.rates,true) : meetingTerm(bank,c.title);
  const legend=c.series.length>1 ? c.series.map(s=>`<span><i></i>${esc(s.name)}</span>`).join("") : "";
  const desc=c.series.map(s=>s.name+" · "+s.values.map((v,i)=>c.categories[i]+" "+(v===null?"unavailable":chartNumber(c,v))).join(", ")).join(". ");
  return `<div class="bm-chart-card">
    <button type="button" data-bm-option="${index}" aria-pressed="${active}" data-focus-key="bm-opt-${index}"
      aria-label="${esc([option.label,option.detail,c.title,desc].join(". "))}"${blocked?" disabled":""}>
      <strong>${esc(option.label)}</strong><span class="bm-card-detail">${esc(option.detail)}</span>
      ${plot(c)}<span class="bm-legend">${legend}</span>
    </button><div class="bm-unit">${title}</div></div>`;
}

const screens = [
  ["Team", [["results","Results"],["standings","Standings"],["rankings","Elo rankings"],["coaches-poll","Coaches Poll"],
    ["player-totals","Current player totals"],["roster","Roster statistics"],["season-analysis","Opening five comparisons"]]],
  ["Practice Facility", [["facility","Proposals and minutes"],["practice-report","Before and after"],
    ...[0,1,2].map(i=>["practice-proposal/"+i,"Proposal "+(i+1)])]],
  ["Game Plan", [["game-plan","Plans, breaks and finals"],["scouting/0","Game 1 scouting"],["scouting/1","Game 2 scouting"]]],
  ["Ticket Office", [["ticket-office","Ticket Office"],["ticket-history","Sales history"],["ticket/0","First receipt"],
    ["ticket/1","Second receipt"],["ticket-comparison","Two-game comparison"]]]
];

export function prepareThird(report, cases, canVisit) {
  const final=report.week===15;
  const links = (entries) => entries.filter(([page])=>canVisit?.(page)).map(([page,label])=>
    `<button type="button" data-bm-visit="${esc(page)}">${esc(label)} →</button>`).join("");
  const sources=final ? [
    ["Board reports",[["board-report","Opening report"],["board-meeting-2","Second meeting"],["board-meeting-3","Third meeting"]]],
    ["Personnel and coaching",[["lineup","Starting lineup"],["playing-time","Playing Time"],["coach","Coached game and film"]]],
    ...screens,
    ["Season finish",[["training-room","Training Room"],["playoffs","Bracket and recap"],["offseason","Confirmed roster"]]]
  ] : screens;
  const directories = sources.map(([label,items])=>{
    const buttons=links(items);
    return buttons ? `<div><h3>${label}</h3>${buttons}</div>` : "";
  }).join("");
  const seen = new Set();
  const rows = cases.map((cue,i)=>{
    const id = JSON.stringify([cue.page,cue.title,cue.tables]);
    if (seen.has(id)) return "";
    seen.add(id);
    const p=report.panels[cue.panel];
    const name=cue.page?.startsWith("player/") ? p.portraits?.find(person=>"player/"+person.id===cue.page)?.name : "";
    const target=cue.page && canVisit?.(cue.page) ? links([[cue.page,name ? name+" · player profile" : cue.source]]) : "";
    return `<li><div><h3>${esc(cue.title)}</h3><p>${esc(cue.task)}</p>${target}</div>
      <button type="button" data-bm-cue="${i}" aria-label="View saved evidence · ${esc(cue.title)}">View evidence</button></li>`;
  }).join("");
  return `<section class="bm-prep br-controls" tabindex="-1">
    <p class="br-kicker">${final?"Final exam · Presentation preparation":"Week 12 · Optional review"}</p><h2>Prepare for Your Meeting</h2>
    <p>${rows?"View the saved figures behind your graphs.":"Choose a graph to see the figures behind it here."}
    ${directories?"Open a team screen and use Return to report to come back with your choices intact.":""}</p>
    ${directories?`<details class="bm-sources"><summary>Find team records and earlier decisions</summary>${directories}</details>`:""}
    ${rows?`<ol>${rows}</ol>`:""}
    ${final?`<p><strong>Before the exam</strong> · Check the periods, scales and sample sizes on both pages. Match the three salaries to the roster review. Open the downloaded PowerPoint in presentation mode and check the charts. Source directions are in the speaker notes.</p>`:""}
    <button type="button" data-bm-top>↑ Back to report</button>
  </section>`;
}
