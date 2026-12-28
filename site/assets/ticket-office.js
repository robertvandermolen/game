// The price and promotion stay in this view until either game action. Once
// play begins the server's snapshot is the only source for receipts and charts.
import "./ticket-math.js?v=20261227-seats";
import { sportFamily } from "./catalog.js?v=20261221-week2";
import { athleticText, escapeText as esc } from "./athletic-type.js?v=20261221-week2";
import { renderLogo } from "./branding.js?v=20261221-week2";
import { statTerm } from "./stat-help.js?v=20261228-training";
import { simulationCard } from "./simulation.js?v=20261228-playoffs";
import { renderWeekStatus } from "./week-status.js?v=20261224-completion";
import { createVenue } from "./ticket-venue.js?v=20261227-seats";

const format = new Intl.NumberFormat("en-US");
const fmt = n => format.format(n);
const money = n => (n<0?"−":"")+"$"+fmt(Math.abs(n));
const diff = (n,unit=money) => (n>0?"+":n<0?"−":"")+unit(Math.abs(n));
const fill = (n,count) => (n===count?100:Math.min(99.9,n*100/count)).toFixed(1)+"%";
const offers = {none:"No Promotion",giveaway:"Giveaway Night",family:"Family Night"};
const off = disabled => disabled?" disabled":"";
const mark = team => `<span class="to-mark" aria-hidden="true" data-logo-id="${esc(team.logoId)}"
  data-logo-primary="${esc(team.primaryColor)}" data-logo-secondary="${esc(team.secondaryColor||"#ededed")}"></span>`;
const action = (key,label,blocked,cls="") => `<button type="button" class="gp-btn ${cls}" data-to="${esc(key)}"${off(blocked)}>${esc(label)}</button>`;
const row = (title,data,key="") => `<div class="to-row"><span>${title}</span><b${key?` data-to-value="${key}"`:""}>${data}</b></div>`;

function selection(context,view) {
  if(context.projected)return context;
  const {price,promotion} = view.draft?.gameId===context.gameId ? view.draft : {price:context.initial,promotion:"none"};
  return {price,promotion,projected:globalThis.TicketMath.project(context,price,promotion)};
}
function current(league,view) {
  const {context,next,results}=league.ticketOffice;
  const result=next?.game || view.prepare&&next ? null : results[view.result] || results.at(-1);
  const date=result?.ticket.context || context;
  const ticket=result?.ticket || selection(date,view);
  const teams=(result || next).teams;
  const home={...league.roster?.[0]?.team,...teams.find(team=>team.id==="student")};
  return {date,ticket,result,home,away:teams.find(team=>team.id===date.opponentId),
    term:(label,key)=>statTerm(label,"ticket"+key,league.sportKey),sport:league.sportKey};
}
function score(game,sport) {
  const {homeScore:a,awayScore:b}=game;
  return (a===b?"Draw":a>b?"Win":"Loss")+" · "+esc(a)+"–"+esc(b)+(sportFamily(sport)==="volleyball"?" sets":"");
}
function header({date},blocked,data) {
  const number=date.number;
  const tabs=data.results.length===2 ? `<div class="to-tabs" role="group" aria-label="Game receipts">${[1,2].map(n=>
    `<button type="button" data-to="result/${n-1}" aria-pressed="${n===number}"${off(blocked)}>Game ${n}</button>`).join("")}</div>` : "";
  return `<header class="to-hero to-row">
    <div class="to-brand"><span data-team-logo aria-hidden="true"></span><div>
      <div class="to-label">Week 11 · Fill the Seats</div><h2>${athleticText("Ticket Office")}</h2>
    </div></div>
    <div class="to-date"><span><b>Game ${number} of 2</b> · Round ${esc(date.round)}</span>${tabs}</div>
  </header>`;
}
function venue({date,home,away,term,ticket,result}) {
  const {capacity,day,venue,headline}=date;
  const actual=!!result, n=(ticket.actual||ticket.projected).attendance, sold=n===capacity;
  return `<section class="to-panel to-left">
    <div class="to-event">${mark(away)}<div>
      <div class="to-label">${esc(venue)} · ${esc(day)}${actual?" · Final":""}</div>
      <h3>${esc(home.name)} vs. ${esc(away.name)}</h3>
      <p>${esc(headline)}</p>
    </div></div>
    <div class="to-arena">
      <canvas class="to-map" width="1500" height="840" role="img"
        aria-label="${esc(venue)}. ${fmt(n)} of ${fmt(capacity)} seats filled."></canvas>
      <div class="to-legend"><span><i></i>${actual?"Tickets sold":"Projected sales"}</span><span><i></i>Empty seats</span></div>
    </div>
    <div class="to-stats">
      <div><div class="to-label">${actual?term("Paid attendance","Attendance"):term("Projected fans","Projection")}</div>
        <strong><span data-to-value="attendance">${fmt(n)}</span> <em>/ ${fmt(capacity)}</em></strong></div>
      <div><div class="to-label">${term("Capacity filled","Fill")}</div>
        <strong data-to-value="fill" class="${sold?"to-full":""}">${sold?"SOLD OUT":fill(n,capacity)}</strong></div>
      <div><div class="to-label">${term("Open seats","Open")}</div>
        <strong data-to-value="open">${fmt(capacity-n)}</strong></div>
    </div>
  </section>`;
}
function costLabel(promotion,groups,price) {
  return promotion==="family"?"Family discounts · "+fmt(groups)+" × "+money(price):
    promotion==="giveaway"?"Giveaway cost":"Promotion cost";
}
function summary({ticket,term}) {
  const {price,promotion,projected,actual}=ticket;
  const {gross,groups,cost,net}=actual||projected;
  return `<div class="to-summary">
    ${row(term(actual?"Gross ticket sales":"Projected gross sales","Gross"),money(gross),"gross")}
    ${row(term(costLabel(promotion,groups,price),"Cost"),money(-cost),"cost")}
    <div class="to-net to-row"><span>${term(actual?"Net ticket revenue":"Projected net revenue","Net")}</span><b data-to-value="net">${money(net)}</b></div>
  </div>`;
}
function controls(item,locked) {
  const {date,term,ticket:{price,promotion}}=item;
  const copy={none:"Standard admission for everyone.",
    giveaway:"Team hats for early arrivals. "+money(date.giveawayCost)+" total.",
    family:"Four tickets for the price of three. About "+date.familyPercent+"% of seats in packs."};
  return `<section class="to-panel to-controls">
    <div><div class="to-row"><b>${term("Ticket price","Price")}</b>
      <div class="to-step"><button type="button" aria-label="Decrease price" data-to="minus"${off(locked||price===date.min)}>−</button>
        <output for="to-price" class="to-price" data-to-value="price">${money(price)}</output>
        <button type="button" aria-label="Increase price" data-to="plus"${off(locked||price===date.max)}>+</button>
      </div></div>
      <input type="range" id="to-price" step="1" min="${date.min}" max="${date.max}" value="${price}" aria-label="Ticket price"
        aria-valuetext="${money(price)}"${off(locked)}>
      <div class="to-row to-ticks"><span>${money(date.min)}</span><span>${money(date.max)}</span></div>
    </div>
    <div class="to-promo" role="group" aria-label="Promotion">
      <div class="to-label">Promotion</div>
      ${Object.keys(offers).map(id=>`<button type="button" data-to-promo="${id}" aria-pressed="${id===promotion}"${off(locked)}>
        <span>${offers[id]}<small>${copy[id]}</small></span></button>`).join("")}
    </div>
    ${summary(item)}
    <span class="sr-only" role="status" data-to-live></span>
  </section>`;
}
function receipt(item,blocked) {
  const {result,ticket,term,sport}=item;
  const {price,promotion,projected,actual}=ticket;
  return `<section class="to-panel to-receipt">
    <div class="to-row"><div class="to-label">Game ${ticket.context.number} final · ${result.mode==="play"?"Coached":"Simulated"}</div>
      <button type="button" class="gp-btn gp-link" data-to="skip" hidden>Skip reveal</button></div>
    <h3>${score(result.game,sport)}</h3>
    ${row(term("Ticket price","Price"),money(price))}
    ${row("Promotion",offers[promotion])}
    <div class="to-check">
      ${row(term("Projected attendance","Projection"),fmt(projected.attendance))}
      ${row(term("Actual attendance","Attendance"),fmt(actual.attendance))}
      ${row(term("Difference","Difference"),diff(actual.attendance-projected.attendance,fmt)+" seats")}
    </div>
    ${summary(item)}
    <div class="to-check">
      ${row(term("Projected net revenue","Net"),money(projected.net))}
      ${row(term("Difference","Difference"),diff(actual.net-projected.net))}
    </div>
    ${result.mode==="play"?action("recording/"+result.gameId,"Watch Recording",blocked,"gp-link"):""}
  </section>`;
}

function setup(league,item,options) {
  const {ticketOffice:{next,results},practice}=league;
  const {blocked}=options;
  if(item.result) {
    return results.length===1 ? `<div class="to-next">${action("prepare","Prepare for Game 2 →",blocked,"gp-primary")}</div>` : "";
  }
  const back=results.length?action("back","← Game 1 results",blocked,"gp-link"):"";
  if(next.game)return `<div class="gp-setup"><p>Pricing is final. ${next.stage==="finish"?"Awaiting the official final.":"Game in progress."}</p>
    ${action("inspect",options.readOnly?"Inspect Game":"Resume Game",blocked,"gp-primary")}</div>`;
  const minutes=next.practiceMinutes.map((n,i)=>n?
    (practice?.proposals[i]?.drill || (i===3?"General practice":"Drill "+(i+1)))+" "+n+" min":null).filter(Boolean);
  return simulationCard("fixture",{
    ...options,gamePlan:true,preview:next.preview,starterIds:next.starterIds,roster:league.roster,
    title:"Play or simulate to lock your price and promotion for this game.",
    note:`<p>Daily practice · ${esc(minutes.join(" · "))}</p><p>Coach as many plays as you like or delegate from the start.</p>`,
    action:action("start","Play Game",blocked)+action("simulate","Simulate Game",blocked,"gp-primary")
  })+back;
}

// The table mirrors the plot. Every point is focusable, with a large hit
// target and a linked table row for points that happen to land together.
function history(rows,term) {
  if(!rows?.length)return "";
  const maxPrice=Math.ceil(Math.max(...rows.map(r=>r.price))/4)*4;
  const capacity=Math.max(...rows.map(r=>r.capacity));
  const detail=r=>`Round ${r.round} · ${r.opponentName} · ${money(r.price)} · ${fmt(r.attendance)} of ${fmt(r.capacity)} seats · ${offers[r.promotion]} · ${money(r.net)} net`;
  const y=n=>145-116*n/capacity;
  return `<details class="to-panel to-history"><summary>Ticket history · Last ${rows.length===5?"five":rows.length} home games</summary>
    <div class="to-history-grid"><div>
      <svg viewBox="0 0 400 185" class="to-scatter" role="group" aria-label="Paid attendance by ticket price" font-size="11" fill="#cfe6fa">
        <text x="48" y="12">Paid attendance</text>
        ${[0,Math.round(capacity/2),capacity].map(n=>`<path stroke="#365676" d="M48 ${y(n)}h333"/><text text-anchor="end" x="43" y="${y(n)+4}">${fmt(n)}</text>`).join("")}
        ${[0,1,2,3,4].map(i=>`<text x="${48+333*i/4}" y="161" text-anchor="middle">${money(maxPrice*i/4)}</text>`).join("")}
        <text x="215" y="181" text-anchor="middle">Ticket price</text>
        ${rows.map((r,i)=>`<g transform="translate(${48+333*r.price/maxPrice} ${y(r.attendance)})" role="button" tabindex="0"
            aria-label="${esc(detail(r))}" data-to-point="${i}"><circle r="14" fill="transparent"/><circle r="5" fill="#89deff"/></g>`).join("")}
      </svg>
      <p class="to-detail" aria-live="polite">Select a point to see that home game.</p>
    </div>
    <table><thead><tr><th scope="col">Opponent</th><th scope="col">${term("Price","Price")}</th>
      <th scope="col">${term("Fans","Attendance")} / ${term("Seats","Capacity")}</th><th scope="col">${term("Net","Net")}</th></tr></thead>
      <tbody>${rows.map((r,i)=>`<tr data-to-row="${i}"><th scope="row">${esc(r.opponentName)}
        <small>Round ${esc(r.round)} · ${offers[r.promotion]}</small></th>
        <td>${money(r.price)}</td><td>${fmt(r.attendance)} / ${fmt(r.capacity)}</td><td>${money(r.net)}</td></tr>`).join("")}</tbody>
    </table></div>
  </details>`;
}

// Shared scales for each pair of dates, including a left-of-zero segment if
// a fixed giveaway expense exceeded sales. Values remain visible as text.
function comparison(results,{home,term,sport}) {
  const dates=results.map(r=>r.ticket);
  const fans=dates.map(t=>t.actual.attendance), nets=dates.map(t=>t.actual.net);
  const totals=values=>values.reduce((a,b)=>a+b,0);
  function chart(title,series,unit) {
    const values=series.flatMap(s=>s.values);
    const min=Math.min(0,...values),range=Math.max(0,...values)-min||1,zero=-min*100/range;
    return `<div class="to-chart"><h4>${title}</h4>${series.map(({label,values,cls})=>`
      <div class="to-pair to-bars"><div>${label}</div>${values.map(value=>`<div>
        <b>${unit(value)}</b>
        <svg class="to-track ${cls}" aria-hidden="true" viewBox="0 0 100 10" preserveAspectRatio="none">
          <rect x="${zero+Math.min(0,value)*100/range}" y="0" height="10" width="${Math.abs(value)*100/range}"/>
          ${min<0?`<path stroke="white" stroke-width=".5" d="M${zero} 0v10"/>`:""}
        </svg></div>`).join("")}</div>`).join("")}</div>`;
  }
  const pair=(label,read)=>`<div class="to-pair"><div>${label}</div>${dates.map(t=>`<b>${read(t)}</b>`).join("")}</div>`;
  return `<section class="to-panel to-report" aria-label="Two-game financial comparison">
    <div class="to-row to-report-head"><div class="to-brand"><span data-team-logo aria-hidden="true"></span>
      <div><div class="to-label">${esc(home.name)}</div><h3>Two-game comparison</h3></div></div>
      <div class="to-totals">
        <div>${term("Total attendance","Attendance")}<strong>${fmt(totals(fans))}</strong></div>
        <div>${term("Combined net revenue","Net")}<strong>${money(totals(nets))}</strong></div>
      </div></div>
    <div class="to-opponents">${results.map(({game,teams,ticket})=>{
      const other=teams.find(t=>t.id===game.awayId);
      return `<div>${mark(other)}<div><div class="to-label">Game ${ticket.context.number}</div>
        <h4>${esc(other.name)}</h4><b>${score(game,sport)}</b></div></div>`;
    }).join("")}</div>
    ${pair(term("Price","Price"),t=>money(t.price))}
    ${pair("Promotion",t=>offers[t.promotion])}
    ${pair(term("Capacity","Capacity"),t=>fmt(t.context.capacity))}
    ${pair(term("Filled","Fill"),t=>fill(t.actual.attendance,t.context.capacity))}
    ${pair(term("Promo cost","Cost"),t=>money(-t.actual.cost))}
    ${chart(term("Attendance","Attendance"),[
      {label:term("Projected","Projection"),values:dates.map(t=>t.projected.attendance),cls:"to-estimate"},
      {label:term("Actual","Attendance"),values:fans,cls:"to-actual"}
    ],fmt)}
    ${chart(term("Ticket revenue","Net"),[
      {label:term("Gross sales","Gross"),values:dates.map(t=>t.actual.gross),cls:"to-actual"},
      {label:term("Projected net","Net"),values:dates.map(t=>t.projected.net),cls:"to-estimate"},
      {label:term("Actual net","Net"),values:nets,cls:"to-final"}
    ],money)}
  </section>`;
}

export function renderTicketOffice(league,view={},options={}) {
  const data=league.ticketOffice;
  if(!data||!data.next&&!data.results.length)return "";
  const item=current(league,view);
  const status=renderWeekStatus(11,{
    completedWeeks:options.completedWeeks,confirmed:data.results.length===2,draft:!!data.next?.game||!!data.results.length,
    detail:"Both games are final. You can revisit your ticket sales and compare the two home dates here.",
    nextStep:data.next?.game?"Your price and promotion are locked for this game. Finish play to see the actual sales.":
      "Game 1 is final. Set the price and promotion for Game 2 before it starts."
  });
  return `<main class="management-main gp ticket-office" tabindex="-1">
    ${header(item,options.blocked,data)}${status}
    <div class="to-layout">${venue(item)}
      ${item.result?receipt(item,options.blocked):controls(item,options.blocked||options.readOnly||!!data.next.game)}
    </div>
    ${setup(league,item,options)}
    ${data.results.length===2?comparison(data.results,item):""}
    ${history(data.history,item.term)}
  </main>`;
}

function bindHistory(main) {
  const points=main.querySelectorAll("[data-to-point]");
  const rows=main.querySelectorAll("[data-to-row]");
  const detail=main.querySelector(".to-detail");
  points.forEach((point,index)=>{
    function show() {
      detail.textContent=point.getAttribute("aria-label");
      points.forEach((p,i)=>{
        p.classList.toggle("to-show",index===i);
        rows[i].classList.toggle("to-show",index===i);
      });
    }
    point.addEventListener("focus",show);
    point.addEventListener("click",show);
    point.addEventListener("pointerenter",show);
    point.addEventListener("keydown",event=>{
      if(event.key==="Enter"||event.key===" "){event.preventDefault();show();}
    });
    rows[index].addEventListener("pointerenter",show);
    rows[index].addEventListener("click",show);
  });
}

// Use the same sanitized, cached catalog art as the navigation, loaded once
// per mounted canvas. Pricing and promotion controls never request assets.
function brand(venue,home,loadSvg) {
  let closed=false,url;
  const release=()=>{if(url)URL.revokeObjectURL(url);url=null;};
  renderLogo(home.logoId,home,{loadSvg}).then(svg=>{
    if(closed)return;
    const image=new Image();
    image.onload=()=>{release();if(!closed)venue.brand(image);};
    image.onerror=release;
    const sized=svg.replace("<svg ",'<svg width="512" height="512" ');
    image.src=url=URL.createObjectURL(new Blob([sized],{type:"image/svg+xml"}));
  }).catch(release);
  return ()=>{closed=true;release();};
}

export function bindTicketOffice(root,league,view,{blocked,readOnly,redraw,save,replay,play,loadSvg}={}) {
  const main=root.querySelector(".ticket-office");
  if(!main)return ()=>{};
  const {next}=league.ticketOffice;
  const {date,home,ticket,result}=current(league,view);
  const {capacity}=date;
  const find=selector=>main.querySelector(selector);
  const controls=key=>find('[data-to="'+key+'"]');
  const input=find("#to-price");
  const canvas=find(".to-map");
  const venue=canvas.getContext?.("2d") ? createVenue(canvas,league.sportKey,home) : null;
  const unload=venue&&brand(venue,home,loadSvg);
  main.style.setProperty?.("--club-primary",home.primaryColor);
  if(venue)main.style.setProperty("--to-seat",venue.palette.seats[1]);
  const reduced=!venue||globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const values=Object.fromEntries(Array.from(main.querySelectorAll("[data-to-value]"),n=>[n.dataset.toValue,n]));
  const lock=()=>disposed||blocked||sending;
  let disposed=false,sending=false,frame=0,shown=0,target=0,announce;
  let {price,promotion}=ticket;
  if(view.enter) {
    view.enter=false;
    const target=find('[data-week-complete="11"]') || main;
    target.focus?.({preventScroll:true});target.scrollIntoView?.({block:"start"});
  }
  bindHistory(main);
  function totals(n,gross,cost,net) {
    values.attendance.textContent=fmt(n);
    values.open.textContent=fmt(capacity-n);
    values.fill.textContent=n===capacity?"SOLD OUT":fill(n,capacity);
    values.fill.classList.toggle("to-full",n===capacity);
    values.gross.textContent=money(gross);
    values.cost.textContent=money(-cost);
    values.net.textContent=money(net);
  }
  function ease() {
    shown+=(target-shown)*.24;
    if(Math.abs(target-shown)<.0004)shown=target;
    venue.paint(shown);
    frame=shown!==target?requestAnimationFrame(ease):0;
  }
  function project(announceChange) {
    const {attendance:n,gross,cost,net,groups}=date.projected || globalThis.TicketMath.project(date,price,promotion);
    totals(n,gross,cost,net);
    input.value=price;
    input.style.setProperty?.("--to-percent",100*(price-date.min)/(date.max-date.min)+"%");
    input.setAttribute("aria-valuetext",money(price));
    controls("minus").disabled=input.disabled||price===date.min;
    controls("plus").disabled=input.disabled||price===date.max;
    values.price.textContent=money(price);
    values.cost.parentElement.querySelector(".stat-term").textContent=costLabel(promotion,groups,price);
    canvas.setAttribute("aria-label",date.venue+". "+fmt(n)+" of "+fmt(capacity)+" seats projected.");
    main.querySelectorAll("[data-to-promo]").forEach(node=>{
      node.setAttribute("aria-pressed",node.dataset.toPromo===promotion);
    });
    if(announceChange){
      view.draft={gameId:date.gameId,price,promotion};
      clearTimeout(announce);
      announce=setTimeout(()=>{
        find("[data-to-live]").textContent=fmt(n)+" projected fans, "+money(net)+" projected net revenue.";
      },180);
    }
    target=n/capacity;
    if(reduced)venue?.paint(target);
    else if(!frame)frame=requestAnimationFrame(ease);
  }
  function reveal(fraction) {
    const {attendance,gross,cost,net}=ticket.actual;
    const at=n=>Math.round(n*fraction);
    totals(at(attendance),at(gross),at(cost),at(net));
    venue?.paint(at(attendance)/capacity);
    controls("skip").hidden=fraction===1;
  }
  if(input){
    project(false);
    input.addEventListener("input",()=>{
      if(input.disabled||lock()||readOnly)return;
      price=Number(input.value);project(true);
    });
    main.querySelectorAll("[data-to-promo]").forEach(node=>node.addEventListener("click",()=>{
      if(input.disabled||lock()||readOnly)return;
      promotion=node.dataset.toPromo;project(true);
    }));
  } else if(reduced||readOnly||view.revealed===result.gameId){
    reveal(1);
  } else {
    view.revealed=result.gameId;
    reveal(0);
    const start=performance.now();
    function tick(now) {
      const t=Math.max(0,Math.min(1,(now-start)/1150));
      reveal(1-(1-t)**2);
      frame=t===1?0:requestAnimationFrame(tick);
    }
    frame=requestAnimationFrame(tick);
  }
  main.querySelectorAll("[data-to]").forEach(node=>node.addEventListener("click",()=>{
    if(node.disabled||lock())return;
    const [key,arg]=node.dataset.to.split("/");
    if(key==="skip"){if(frame)cancelAnimationFrame(frame);reveal(1);return;}
    if(key==="prepare"||key==="back"||key==="result"){
      view.prepare=key==="prepare";view.result=key==="result"?Number(arg):undefined;
      view.enter=true;redraw();return;
    }
    if(key==="recording")return replay?.(arg);
    if(key==="inspect")return play?.();
    if(readOnly||!input||input.disabled||next?.stage!=="pregame")return;
    if(key==="minus"||key==="plus"){
      price=Math.max(date.min,Math.min(date.max,price+(key==="plus"?1:-1)));project(true);
    }else if(key==="start"||key==="simulate"){
      sending=true;
      const {stage,gameId,starterIds}=next;
      save({stage,gameId,starterIds,step:key,price,promotion},key);
    }
  }));
  return ()=>{disposed=true;clearTimeout(announce);if(frame)cancelAnimationFrame(frame);unload?.();};
}
