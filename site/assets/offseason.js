// One projection serves the student, the saved roster and read-only inspection.
// The controller owns persistence. Only draft player IDs change in this view.
import { escapeText as esc } from "./athletic-type.js?v=20261221-week2";
import { sportLabel } from "./catalog.js?v=20261220-leagues";
import { contrastRatio, renderLogo } from "./branding.js?v=20261221-week2";
import { renderPortrait } from "./portraits/index.mjs?v=20261225-analytics";
import { seasonStatHelp, helpTerm, statTerm, metricNumber } from "./stat-help.js?v=20261228-training";
import { currentLeague, pooledRate } from "./season.js?v=20261228-playoffs";
import { renderWeekStatus } from "./week-status.js?v=20261224-completion";
import { workingButton, workingNotice } from "./working.js?v=20261223-progress";

const money = n => "$" + n.toLocaleString("en-US");
const last = player => esc(player.name.split(" ").at(-1));
const button = (action, text, style = "", attrs = "") =>
  `<button type="button" class="os-btn ${style}" data-os="${action}" ${attrs}>${text}</button>`;
const canvas = (p, home = false) => `<canvas width="300" height="375" data-os-face="${esc(p.id)}"
  data-os-home="${home || p.own}" role="img" aria-label="${esc(p.name)} · #${esc(p.number)}"></canvas>`;
const logo = (id = "") => `<span class="os-logo" data-os-logo="${esc(id)}" aria-hidden="true"></span>`;
const valid = measure => Number.isFinite(measure?.value);
const shown = (p, m) => valid(p.measures[m.id]) ? esc(p.measures[m.id].display) :
  '<span aria-label="Unavailable">—</span>';
const sample = (p, m) => {
  const count = p.measures[m.id]?.games;
  return Number.isFinite(count) && count < p.stats.gp ? `<small class="os-sample">${count} game${count === 1 ? "" : "s"}</small>` : "";
};
const delta = diff => diff ? (diff < 0 ? "−" : "+") + money(Math.abs(diff)) : "$0";

// Use a club color directly on the light sheet when it is legible.
// If both colors are light, CSS shades the primary for text and controls.
export function offseasonInk(team) {
  return [team.primaryColor,team.secondaryColor].find(color => contrastRatio(color,"#eef3f8") >= 5);
}

// Replacing an offer releases it before reserving the minimum for each open slot.
export function offseasonBudget(market) {
  const {slots, picks, budget, underContract} = market;
  const selected = slots.map((s,i) => s.players.find(p => p.id === picks[i]));
  const filled = selected.filter(Boolean).length;
  const committed = selected.reduce((n,p) => n + (p?.salary || 0), 0);
  const reserved = slots.map((s,i) => selected[i]?.salary ?? Math.min(...s.players.map(p => p.salary)));
  const shortfall = (i,p) => Math.max(0, reserved.reduce((n,amount,j) => n + (j === i ? p.salary : amount), 0) - budget);
  return { selected, filled, committed, remaining:budget - committed, payroll:underContract + committed, shortfall };
}

function definition(m, sportKey) {
  return seasonStatHelp({key:m.rate ? "rate:" + m.id : m.id}, sportKey, m.rate ? [m.rate] : []) ||
    {name:m.description || m.label, description:m.rate?.formula || m.description};
}
function metric(m, sportKey, p, full = false) {
  const help = definition(m, sportKey);
  const measured = p?.measures[m.id];
  if (valid(measured) && m.rate && measured.formula) help.description += " " + measured.formula + ".";
  return helpTerm(full ? help.name : m.label, help);
}

// Include zero and use one common, signed axis for both players. Values
// without observations get neither a bar nor a display value of zero.
function comparisonBars(players, m, confirmed) {
  const values = players.map(p => p.measures[m.id]?.value);
  const finite = values.filter(Number.isFinite);
  const low = Math.min(0,...finite), high = Math.max(0,...finite), scale = high - low || 1;
  const zero = -low / scale * 100;
  return players.map((p,i) => {
    const width = Number.isFinite(values[i]) ? values[i] / scale * 100 : 0;
    return `<div class="os-graph"><span>${!i ? "Previous" : confirmed ? "Signed" : "Proposed"}</span>
      <svg viewBox="0 0 100 12" preserveAspectRatio="none" aria-hidden="true">
        <rect x="${zero + Math.min(0,width)}" y="0" width="${Math.abs(width)}" height="12" rx="1"></rect>
        <path d="M${zero} 0v12" vector-effect="non-scaling-stroke"></path>
      </svg><b>${shown(p,m)}</b></div>`;
  }).join("");
}

// Keep this log inside the market so a profile can be inspected while offers
// save. Only already-authorized, recorded box scores supply individual games.
function gameLog(league, p, metrics) {
  const season = currentLeague(league).season;
  if (!season?.games?.length) return "";
  const rows = [];
  for (const game of season.games) {
    const box = game.boxScores.find(b => b.teamId === p.team.id);
    const line = box?.players.find(row => row.playerId === p.id);
    if (!line) continue;
    const other = game.homeId === box.teamId ? game.awayId : game.homeId;
    const opponent = season.teams.find(t => t.id === other)?.name;
    const cells = metrics.map(m => {
      const pooled = m.rate && pooledRate(m.rate,[line],p.position);
      const value = m.rate ? pooled?.value : line.stats[m.id];
      return `<td>${line.participated ? metricNumber(m,value) : "—"}</td>`;
    });
    rows.push(`<tr><th scope="row">${esc(game.date)}<small>${esc(opponent || "Opponent unavailable")} ·
      ${!line.participated ? "Did not play" : line.starter ? "Starter" : "Reserve"}</small></th>${cells.join("")}</tr>`);
  }
  return rows.length ? `<details><summary>Game log · ${rows.length} games available</summary>
    <div class="os-scroll" tabindex="0"><table><thead><tr><th>Game / Role</th>${metrics.map(m =>
      `<th>${metric(m,league.sportKey)}</th>`).join("")}</tr></thead>
      <tbody>${rows.reverse().join("")}</tbody></table></div></details>` : "";
}

export function offseasonView(record, options = {}) {
  const {league} = record, {sportKey, offseason:market} = league;
  const {slots, confirmed, budget, roster, underContract, games} = market;
  const team = slots[0].players[0].team;
  const {selected, filled, committed, remaining, payroll, shortfall} = offseasonBudget(market);
  const open = selected.findIndex(p => !p);
  const locked = options.readOnly || confirmed;
  const status = renderWeekStatus(15, {
    completedWeeks:record.progression?.completedWeeks, confirmed, draft:!confirmed && (options.draft ?? filled > 0),
    detail:"Next season’s roster is final. You can still compare the offers and prepare your final board report.",
    nextStep:"Your offers stay editable until you confirm the roster."
  });
  const played = p => Number.isFinite(p.stats.gp) ? `Played ${p.stats.gp} of ${games} games.` : "Appearances unavailable.";
  function heading(review) {
    const title = review ? (confirmed ? "Your confirmed roster" : "Your proposed roster") : "The offseason";
    const copy = review ? "These numbers come from the past regular season. Next season’s results may differ." :
      confirmed ? "Your signings are final. You can revisit the offers for each position." :
      `Three contracts expire. Re-sign a player or choose a free agent at each position. Stay within ${money(budget)}.`;
    const steps = ["Contracts","Roster review","Board meeting"].map((label,i) =>
      `<span ${i === Number(review) ? 'aria-current="step"' : ""}><i>${i < Number(review) || confirmed && i < 2 ? "✓" : i+1}</i>${label}</span>`).join("");
    return `${status}<div class="os-spread os-heading">
      <div class="os-row">${logo()}<div><div class="os-label">Week 15 &nbsp; / &nbsp; ${esc(sportLabel(sportKey))} &nbsp; / &nbsp; ${esc(team.name)}</div>
      <h1 tabindex="-1">${title}</h1></div></div>
      <div class="os-steps">${steps}</div></div><p>${copy}</p>`;
  }
  function offer(slot, i, p, j) {
    const on = selected[i]?.id === p.id;
    const short = !locked && shortfall(i,p);
    const text = on ? "✓ Selected · Remove" : short ? "Over budget" : (p.own ? "Re-sign " : "Sign ") + last(p);
    return `<article class="os-card${on ? " os-chosen" : ""}">
      <div class="os-hero${p.own || on ? " os-home" : ""}" data-number="${esc(p.number)}">
        ${canvas(p,on)}<span class="os-tag${p.own ? " os-own" : ""}">${p.own ? "Expiring" : "Free agent"}</span>
        ${logo(p.own || on ? "" : p.id)}
      </div>
      <div class="os-body">
        <h3>${button("profile/"+i+"/"+j,esc(p.name),"os-name",'aria-label="Player profile · '+esc(p.name)+'"')}</h3>
        <small>${p.own ? "Your roster" : "Last team · " + esc(p.team.nickname || p.team.name)}</small>
        <div class="os-stats">${slot.metrics.slice(0,3).map(m => `<div><b>${shown(p,m)}</b>
          <span>${metric(m,sportKey,p)}</span>${sample(p,m)}</div>`).join("")}</div>
        <div class="os-price">${money(p.salary)} <small>/ year</small></div>
        <p class="os-note">${played(p)}${short ? `<strong>${money(short)} short of filling all three spots.</strong>` : ""}</p>
        ${locked ? (on ? '<b class="os-lock">✓ '+(confirmed ? "Signed" : "Selected")+'</b>' : "") :
          button("pick/"+i+"/"+j, text, on ? "os-accepted" : p.own ? "os-primary" : "",
            `aria-pressed="${on}"${short || options.blocked ? " disabled" : ""}`)}
      </div></article>`;
  }
  function budgetPanel() {
    const hint = confirmed ? "All three contracts are final." : filled === 3 ? "All positions filled. You can still change your offers." :
      `Fill ${3-filled} more position${filled === 2 ? "" : "s"} to continue.`;
    return `<aside class="os-budget">
      <div class="os-cap">
        <div class="os-label">Signing budget left</div><strong>${money(remaining)}</strong>
        <div class="os-track" role="meter" aria-valuemin="0" aria-valuemax="${budget}" aria-valuenow="${committed}"
          aria-label="Committed signing funds"><i data-os-width="${100*committed/budget}"></i></div>
        <small>${money(committed)} committed of ${money(budget)}</small></div>
      <div class="os-pad">
        <div class="os-spread"><h3>Next season</h3><b>${filled} / 3</b></div>
        ${slots.map((s,i) => {
          const p = selected[i];
          return `<div class="os-slot">
            <div class="os-badge">${p ? canvas(p,true) : esc(s.position)}</div>
            <div><b>${esc(p?.name || s.label)}</b><small>${p ? esc(s.position)+" · "+money(p.salary) : "Open position"}</small></div>
            ${button("slot/"+i,"→","",'aria-label="Review '+esc(s.label)+'"')}</div>`;
        }).join("")}
        <div class="os-summary"><div class="os-spread"><span>Under contract</span><b>${money(underContract)}</b></div>
          <div class="os-spread"><span>New annual payroll</span><b>${money(payroll)}</b></div></div>
        ${button("review","Review roster →","os-primary os-wide",filled !== 3 ? "disabled" : "")}
        <p class="os-hint">${hint}</p></div></aside>`;
  }
  function offers(active, notice) {
    const slot = slots[active];
    return `<div class="os-layout"><section>
      <div class="os-nav"><div class="os-mobile">${money(remaining)} left · ${filled} of 3 filled</div>
      <div class="os-positions">${slots.map((s,i) => button("slot/"+i,
        `<em>${selected[i] ? "✓" : i+1}</em>${esc(s.label)}`,
        (active === i ? "os-primary " : "") + (selected[i] ? "os-done" : ""), `aria-pressed="${active === i}"`)).join("")}</div></div>
      <div class="os-spread os-sub"><h2>${esc(slot.label)} offers</h2>${button("compare/"+active,"Compare stats ↗","os-link")}</div>
      <div class="os-cards${slot.players.length === 2 ? " os-pair" : ""}">
        ${slot.players.map((p,j) => offer(slot,active,p,j)).join("")}</div>
      <div class="os-next"><span role="status">${esc(notice)}</span>
        ${selected[active] && open >= 0 ? button("slot/"+open,"Next · "+esc(slots[open].label)+" →","os-primary") : ""}</div>
      <details><summary>How do contracts work?</summary>
        <p>Each offer covers one season. The signing fund covers only these three positions. Changing an offer releases the previous amount. Each open position needs enough money for its least expensive option.</p>
        <p>The rest of the roster stays at its current pay, including automatic renewals. An early contract ending uses a mutual option. A player you don’t re-sign enters free agency.</p>
        <p>Choose a name for the player’s profile. All statistics cover the completed regular season. Games played count appearances, regardless of why a player sat out.</p></details>
      </section>${budgetPanel()}</div>`;
  }
  function reviewCard(slot,i) {
    const p = selected[i], prior = slot.players[0];
    const m = slot.metrics.find(m => [prior,p].every(q => valid(q.measures[m.id]))) || slot.metrics[0];
    const context = q => {
      const measure = q.measures[m.id];
      const count = measure?.games ?? q.stats.gp;
      if (!valid(measure)) return "Unavailable";
      const fractions = m.rate ? (measure.components || [measure]).map(f => f.numerator+"/"+f.denominator).join(" + ")+
        (m.rate.multiplier === 1 ? "" : " × "+m.rate.multiplier)+" · " : "";
      return `${fractions}${count} game${count === 1 ? "" : "s"}`;
    };
    return `<section class="os-panel os-deal">
      <div class="os-row">${canvas(p,true)}
        <div><div class="os-label">${esc(slot.label)}</div><h3>${esc(p.name)}</h3>
        <small>${p.own ? "Returning" : "From "+esc(p.team.nickname || p.team.name)} · ${money(p.salary)}</small></div></div>
      <p>${metric(m,sportKey,null,true)}</p>
      ${comparisonBars([prior,p],m,confirmed)}
      <small>${last(prior)} · ${esc(context(prior))}${p.own ? "" : "<br>"+last(p)+" · "+esc(context(p))}</small>
      <p class="os-hint">${p.own ? esc(prior.name)+" returns." : esc(prior.name)+" departs."}</p>
      <div class="os-spread">${button("slot/"+i,locked ? "View offers" : "Change offer","os-link")}
      ${button("compare/"+i,"Compare stats ↗","os-link")}</div></section>`;
  }
  function review() {
    const kept = selected.filter(p => p.own).length;
    const actions = confirmed ? (options.openBoard ? button("board","Open Board Meeting →","os-primary") : "") :
      locked ? "" : button("confirm","Confirm Roster &amp; Open Board Meeting","os-primary",options.blocked ? "disabled" : "");
    return `<div class="os-review">${slots.map(reviewCard).join("")}</div>
      <section class="os-panel os-report">
        <div class="os-label">One-year contracts</div>
        <div class="os-spread"><h2>${money(committed)} committed</h2><b>${money(remaining)} remaining</b></div>
        <p>${money(underContract)} under contract plus ${money(committed)} in offers brings annual payroll to <strong>${money(payroll)}</strong>.
          You kept ${kept} of 3 players with expiring deals.</p>
        <details><summary>Returning players under contract · ${roster.length}</summary>
          <div class="os-scroll" tabindex="0"><table><thead><tr><th>Player</th><th>Position</th><th>Annual salary</th></tr></thead>
          <tbody>${roster.map(p => `<tr><th scope="row">#${esc(p.number)} · ${esc(p.name)}</th>
            <td>${esc(p.positionLabel || p.position)}</td><td>${money(p.salary)}</td></tr>`).join("")}</tbody>
          <tfoot><tr><th colspan="2">Under contract</th><td>${money(underContract)}</td></tr></tfoot></table></div></details></section>
      ${!locked ? '<p class="os-final">Confirmation locks all three contracts for next season.</p>' : ""}
      <div class="os-actions">${button("back",confirmed ? "View all offers" : "Back to offers")}${actions}</div>`;
  }

  function panel(i, j) {
    const {players,metrics,label} = slots[i];
    const profile = players[j], people = profile ? [profile] : players;
    const title = profile ? profile.name : label + " comparison";
    const row = (term,cell) => `<tr><th scope="row">${term}</th>${people.map(p => `<td>${cell(p)}</td>`).join("")}</tr>`;
    const table = rows => `<div class="os-scroll" tabindex="0"><table>
      <thead>${row("Player", p => profile ? esc(p.name) :
        button("profile/"+i+"/"+players.indexOf(p),esc(p.name),"os-link"))}</thead><tbody>${rows}</tbody></table></div>`;
    const measure = m => row(metric(m,sportKey,null,!!profile), p => {
      const measured = p.measures[m.id];
      const calculation = valid(measured) && m.rate ? `<small>${esc(measured.formula.split(" = ")[0])}</small>` : "";
      return `<b>${shown(p,m)}</b>${sample(p,m)}${calculation}`;
    });
    const first = metrics[0], percent = first.format === "percent1";
    const spread = !people.some(p => p.spread) ? "" : row(metric(first,sportKey)+" · "+
      statTerm("Sample SD","sampleSD",sportKey), p => {
        if (!Number.isFinite(p.spread?.sampleSD) || p.spread.n < 2) return "—";
        return p.spread.sampleSD.toFixed(first.format === "decimal3" ? 3 : 2) +
          (percent ? " percentage points" : "") + "<small>" + p.spread.n + " games</small>";
      });
    const extra = metrics.slice(3).map(measure);
    const inputs = [...new Set(metrics.flatMap(m => m.rate ?
      [m.rate.numeratorTerms,m.rate.denominatorTerms,m.rate.secondNumeratorTerms,m.rate.secondDenominatorTerms]
        .flat().filter(Boolean).map(t => t.key) : []))];
    for (const key of inputs) {
      if (key === "gp" || metrics.some(m => m.id === key) || !people.some(p => Number.isFinite(p.stats[key]))) continue;
      const help = seasonStatHelp({key},sportKey);
      if (help) extra.push(row(helpTerm(help.name,help),p => Number.isFinite(p.stats[key]) ? String(p.stats[key]) : "—"));
    }
    const details = profile ? `<div class="os-row os-bio">${canvas(profile)}
      <div><b>${esc(label)} · #${esc(profile.number)} · ${esc(profile.team.name)}</b>
      <p>Age ${profile.age} · ${profile.experience} year${profile.experience === 1 ? "" : "s"} pro</p>
      <p>Prior salary · ${money(profile.previousSalary)}${profile.contractYears > 1 ? " · Mutual option" : ""}</p></div></div>` : "";
    return `<div class="os-spread"><h2>${esc(title)}</h2>${button("close","Close")}</div>
      <p>Most recent regular season · ${esc(sportLabel(sportKey))}</p>${details}
      ${table(metrics.slice(0,3).map(measure).join("") + spread +
        row(statTerm("Games played","gp",sportKey,[],true),p => Number.isFinite(p.stats.gp) ? p.stats.gp + " / "+games : "—") +
        row("Annual offer",p => money(p.salary)) +
        (!profile ? row("Change in cost",p => p.own ? "Baseline" : delta(p.salary - players[0].salary)) : ""))}
      ${metrics.slice(0,3).map(m =>
        `<p class="os-hint"><b>${metric(m,sportKey)}</b> · ${esc(definition(m,sportKey).name)}</p>`).join("")}
      ${profile ? "" : "<p>Cost changes compare each offer with re-signing your current player.</p>"}
      <p class="os-hint">Check the opportunities below each rate. Shorter samples show the games with complete inputs. A dash means unavailable.</p>
      ${extra.length ? `<details><summary>More statistics &amp; totals</summary>${table(extra.join(""))}</details>` : ""}
      ${profile ? gameLog(league,profile,metrics.slice(0,3))+
        `<div class="os-actions">${profile.own && options.openProfile && !options.readOnly ?
          button("roster/"+i+"/"+j,"Full roster profile ↗","os-link") : ""}
          ${button("compare/"+i,"Compare stats →","os-primary")}</div>` : ""}`;
  }
  function main({active = open < 0 ? 0 : open, reviewRoster = confirmed, notice = ""} = {}) {
    return heading(reviewRoster) + (reviewRoster ? review() : offers(active,notice));
  }
  return {main,panel,shortfall};
}

export function offseasonPortrait(market, sport, id, home) {
  const players = market.slots.flatMap(s => s.players);
  const p = players.find(p => p.id === id);
  const team = home ? players[0].team : p.team;
  return {sport, portraitId:p.portraitId, number:p.number,
    team:{name:team.nickname || team.name,primary:team.primaryColor,secondary:team.secondaryColor}};
}

export function renderOffseason(container, record, options = {}) {
  const market = {...record.league.offseason,picks:record.league.offseason.picks.slice()};
  const local = {...record,league:{...record.league,offseason:market}};
  const {slots, confirmed} = market, home = slots[0].players[0].team;
  const draft = market.picks.some(Boolean);
  let active = Math.max(0,market.picks.indexOf(null)), reviewRoster = confirmed, view;
  let disposed = false, pending = false, saving = false, failed = false, revision = 0;
  const logos = new Map(), portraits = new Map();
  container.innerHTML = `<section class="os" aria-label="Week 15 · Is It Worth It?">
    <div class="os-inner"></div><div class="os-save"></div>
    <dialog class="os-dialog"><div class="os-panel-inner" tabindex="-1" autofocus></div><div class="os-save"></div></dialog></section>`;
  const root = container.querySelector(".os"), body = root.querySelector(".os-inner");
  root.style.setProperty?.("--club-primary",home.primaryColor);
  root.style.setProperty?.("--club-secondary",home.secondaryColor);
  const ink = offseasonInk(home);
  if (ink) root.style.setProperty?.("--os-primary",ink);
  const modal = root.querySelector(".os-dialog"), panel = modal.querySelector(".os-panel-inner");
  function progress() {
    if (disposed) return;
    const message = failed ? '<p role="alert">Save unconfirmed. Use the recovery controls to continue.</p>' :
      pending ? workingNotice("Confirming roster…") : saving ? workingNotice("Saving offers…") : "";
    root.querySelectorAll(".os-save").forEach(n => { n.innerHTML = modal.contains(n) === modal.open ? message : ""; });
  }
  function paint(scope, previousWidth) {
    scope.querySelectorAll("[data-os-logo]").forEach(node => {
      const id = node.dataset.osLogo;
      const team = id ? slots.flatMap(s => s.players).find(p => p.id === id).team : home;
      if (!logos.has(id)) logos.set(id,renderLogo(team.logoId,team,{decorative:true,loadSvg:options.loadSvg}).catch(() => ""));
      logos.get(id).then(svg => { if (!disposed && scope.contains(node)) node.innerHTML = svg; });
    });
    scope.querySelectorAll("[data-os-face]").forEach(node => {
      if (!node.getContext) return;
      const {osFace:id,osHome} = node.dataset;
      const key = id + "/" + osHome;
      if (!portraits.has(key)) {
        const art = node.ownerDocument.createElement("canvas");
        portraits.set(key,renderPortrait(art,offseasonPortrait(market,record.league.sportKey,id,osHome === "true"))
          .then(status => ({art,status})).catch(() => null));
      }
      portraits.get(key).then(result => {
        if (disposed || !result || !scope.contains(node)) return;
        const {art,status} = result;
        node.width = art.width;
        node.height = art.height;
        node.getContext("2d").drawImage(art,0,0);
        node.dataset.portraitStatus = status;
      });
    });
    const bar = scope.querySelector("[data-os-width]");
    if (bar) {
      const width = bar.dataset.osWidth + "%";
      bar.style.width = width;
      if (previousWidth && !globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
        bar.animate?.([{width:previousWidth},{width}],{duration:250,easing:"ease-out"});
    }
    scope.querySelectorAll("[data-os]").forEach(node => node.addEventListener("click",() => handle(node)));
  }
  function draw(notice = "") {
    const previous = body.querySelector("[data-os-width]")?.style.width;
    view = offseasonView(local,{...options,draft,blocked:failed || options.blocked});
    body.innerHTML = view.main({active,reviewRoster,notice});
    paint(body,previous);
  }
  function inspect(i,j) {
    panel.innerHTML = view.panel(i,j);
    modal.setAttribute("aria-label",Number.isInteger(j) ? slots[i].players[j].name : slots[i].label + " comparison");
    paint(panel);
    if (!modal.open) modal.showModal();
    else panel.focus({preventScroll:true});
    modal.scrollTop = 0;
    progress();
  }
  async function track(save) {
    const request = ++revision;
    saving = true;
    progress();
    try { await save(); }
    catch {
      if (request === revision && !disposed) {
        failed = true;
        if (modal.open) modal.close();
        draw();
      }
    } finally {
      if (request === revision) { saving = false; progress(); }
    }
  }
  function handle(control) {
    if (disposed || pending || control.disabled) return;
    const [kind,slot,index] = control.dataset.os.split("/");
    const i = Number(slot), j = Number(index);
    if (kind === "close") return modal.close();
    if (kind === "profile" || kind === "compare") return inspect(i,j);
    if (kind === "roster") {
      modal.close();
      return options.openProfile(slots[i].players[j].id);
    }
    if (kind === "board") return options.openBoard();
    if (["slot","review","back"].includes(kind)) {
      if (kind === "slot") active = i;
      reviewRoster = kind === "review";
      draw();
      const target = reviewRoster ? body.querySelector("h1") : body.querySelector('[data-os="slot/'+active+'"]');
      target.focus({preventScroll:true});
      root.scrollIntoView?.({block:"start"});
      return;
    }
    if (confirmed || options.readOnly || options.blocked || failed) return;
    if (kind === "pick") {
      const p = slots[i].players[j];
      if (view.shortfall(i,p)) return;
      const remove = market.picks[i] === p.id;
      market.picks[i] = remove ? null : p.id;
      draw(remove ? "Offer removed." : p.name + " added. " + (market.picks.every(Boolean) ?
        "Review your contracts." : "Choose your next position."));
      body.querySelector('[data-os="'+control.dataset.os+'"]')?.focus({preventScroll:true});
      return track(() => options.save(market.picks.slice()));
    }
    if (kind === "confirm" && reviewRoster && market.picks.every(Boolean)) {
      pending = true;
      const restore = workingButton(control,"Confirming roster…");
      return track(() => options.confirm(market.picks.slice(),control)).finally(() => {
        pending = false;
        restore();
        progress();
      });
    }
  }
  modal.addEventListener("close",progress);
  draw();
  if (options.restoring && !options.readOnly) void track(() => options.restoring);
  if (options.reveal) body.querySelector("[data-week-complete]")?.scrollIntoView?.({block:"start"});
  return () => { disposed = true; if (modal.open) modal.close(); portraits.clear(); logos.clear(); };
}
