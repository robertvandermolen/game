import {} from "./meeting-data.js?v=20261228-offseason";
import { escapeText as esc } from "./athletic-type.js?v=20261221-week2";
import { renderWeekStatus } from "./week-status.js?v=20261224-completion";
import { workingButton } from "./working.js?v=20261223-progress";
import { helpTerm, reportTerm } from "./stat-help.js?v=20261228-training";

import { graphCard, meetingTerm, prepareThird } from "./meeting-graphs.js?v=20261228-offseason";

const load = () => import("./board-brief.js?v=20261228-offseason");
const data = globalThis.MeetingData;
const disabled = value => value ? " disabled" : "";
const button = (text, attrs, off = false, style = "") =>
  `<button type="button" class="${style}" ${attrs}${disabled(off)}>${esc(text)}</button>`;
const groupTitle = (bank, key) => bank.groups.find(g => g.key === key)?.label || "Fan mail";
const pageFor = key => ["team", "game", "ranking", "practice", "tactics", "story", "results", "decisions"].includes(key) ? 1 : 2;
const topics = {
  team: "Give the board a team update",
  game: "Which result will the board ask about?",
  signing: "What did you spend to fill the opening?",
  lineup: "Who got the start, and what did you compare?",
  usage: "What does the opening sample tell you?",
  ranking: "Which forecast or ranking deserves a closer look?",
  defend: "Which evidence will you show for Defend?",
  reconsider: "What was the tradeoff on Reconsider?",
  film: "Which fact best explains the practice priority?",
  tradeoff: "What else could the team have practiced?",
  plan: "What will you watch next?",
  fan: "Which fan question will you take?"
};

const thirdTopics = {
  team:"How is your team doing?", practice:"What will you show from practice?",
  tactics:"Which part of your game plan will you show?", attendance:"Who came to the two home games?",
  finance:"How did the two dates compare financially?", story:"What leads your report?",
  fan:"Which board concern will you address?", plan:"What will you propose to the board?"
};
const finalTopics = {
  results:"What did you accomplish?", decisions:"Which decision will you discuss?",
  lessons:"What did you learn?", renewal:"Why should we renew your contract?"
};

function table(t, bank) {
  const term = text => text === "Times called" || text === "Opportunities" ?
    helpTerm(text,{name:"Matching calls", description:"Count how often this team chose the play, including staff calls, out of all situations with the same role, target and options. The outcome can vary."}) :
    meetingTerm(bank,text,t.title);
  return `<div class="bm-table${t.headers[1] === "Game detail" ? " bm-facts" : ""}" tabindex="0" role="region" aria-label="${esc(t.title)}"><table>
    <caption>${esc(t.title)}</caption><thead><tr>${t.headers.map(h => `<th scope="col">${term(h)}</th>`).join("")}</tr></thead>
    <tbody>${t.rows.map(row => `<tr>${row.map((v,i) => i ? `<td>${esc(v ?? "—")}</td>` :
      `<th scope="row">${term(v)}</th>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}
function filmPlot(chart,bank) {
  const end = chart.categories.length - 1;
  const x = i => 72 + 494*i/end, y = n => 128 - 1.1*n;
  const marker = chart.marker;
  const lines = chart.series.slice(0,marker === null ? undefined : -1);
  const label = chart.title + (marker === null ? "" : " · " + chart.series.at(-1).name);
  const path = values => values.map((n,i) => x(i).toFixed(2)+","+y(n).toFixed(3)).join(" ");
  return `<figure class="bm-timeline"><figcaption>${esc(label)}</figcaption>
    <svg viewBox="0 0 610 170" role="img" aria-label="${esc(label)}">
      ${[0,50,100].map(n=>`<text text-anchor="end" x="63" y="${y(n)+5}">${n}%</text><path d="M72 ${y(n)}H566" stroke="#455e77"/>`).join("")}
      ${[0,.25,.5,.75,1].map(f=>Math.round(end*f)).map(i=>`<text text-anchor="middle" x="${x(i)}" y="160">${i||"Start"}</text>`).join("")}
      ${lines.map((s,i)=>`<polyline points="${path(s.values)}" fill="none" stroke="${i?"white":"#72ceff"}" stroke-width="2.6" stroke-linejoin="round" ${i?'stroke-dasharray="5 4"':""}/>`).join("")}
      ${marker === null ? "" : `<circle cx="${x(marker)}" cy="${y(lines[0].values[marker])}" r="7" fill="#ffcd68" stroke="#071728" stroke-width="2"/>`}
    </svg><div>${reportTerm("Win",bank.sportKey)} · solid${lines.length===2 ? " / " + reportTerm("Draw",bank.sportKey) + " · dashed" : ""}</div></figure>`;
}
function plotTable(chart) {
  const dp = { integer: 0, decimal1: 1, decimal2: 2, decimal3: 3, percent1: 1 };
  return { title: chart.title, headers: ["Comparison", ...chart.series.map(s => s.name)],
    rows: chart.categories.map((cat, i) => [cat, ...chart.series.map(s => {
      const v = s.values[i];
      if (v == null) return s.labels?.[i] || "Unavailable";
      const raw = chart.format === "money" ? v.toLocaleString("en-US",{style:"currency",currency:"USD",maximumFractionDigits:0}) : chart.format === "percent1" && v > 0 && v < .05 ? "<0.1%" :
        chart.format === "percent1" && v >= 99.95 && v < 100 ? ">99.9%" : v.toFixed(dp[chart.format] ?? 1) + (chart.format === "percent1" ? "%" : "");
      return s.labels?.[i] && !s.labels[i].includes(raw) ? raw + " · " + s.labels[i] : s.labels?.[i] || raw;
    })]) };
}
const cues = report => report.panels.flatMap((p, i) => (p?.prep || []).map(cue => ({...cue, panel: i})));
function evidence(cue, bank, report, coach) {
  const p = report.panels[cue.panel];
  const source = cue.replay;
  const replay = source && coach?.gameId === source.gameId && coach.review &&
    (source.clipId ? coach.review.version === "film-v1" && coach.review.clips.some(clip =>
      clip.id === source.clipId && clip.anchor === source.eventIndex && clip.start === source.start && clip.end === source.end) :
      coach.game.calls.some(c => c.eventIndex === source.eventIndex));
  const back = button("← Return to preparation", "data-bm-return", false, "br-primary");
  return `<section class="br-controls bm-evidence" tabindex="-1">${back}
    <p class="br-kicker">Private rehearsal · Read only</p><h2>${esc(cue.title)}</h2>
    <p>${esc(cue.source)}</p><p><strong>${esc(cue.task)}</strong></p>
    ${report.variant === "film-v1" && cue.panel >= 2 ? `<p class="bm-practice">${esc(report.plan)}</p>` : ""}
    ${replay ? button(source.clipId ? "Replay this sequence" : "Replay this call", "data-bm-replay") : ""}
    ${p.chart?.timeline ? filmPlot(p.chart,bank) : ""}
    ${cue.tables.map(t => table(t,bank)).join("")}
    ${p.chart && !p.chart.timeline ? table(plotTable(p.chart),bank) : ""}
    ${(p.tables || []).filter(t => !cue.tables.includes(t)).map(t => table(t,bank)).join("")}
    <p>${esc(p.caption || "")}</p>${bank.week >= 12 ? "" : `<h3>Be ready for a follow-up</h3>
    <p>${esc(cue.question)}</p>`}${back}</section>`;
}
function preparation(report) {
  const cases = cues(report);
  return `<section class="bm-prep br-controls" tabindex="-1"><p class="br-kicker">Private rehearsal · Three minutes, then one question</p>
    <h2>Prepare for Your Meeting</h2>
    ${report.variant === "film-v1" ? `<p class="bm-practice"><strong>${esc(report.plan)}</strong><br>Our staff had 30 minutes. Why did this part of the game deserve that time?</p>` : ""}
    <p>Open the evidence below. Keep one fact off the handout for a follow-up. Your choices stay here while you investigate.</p>
    ${cases.length ? `<ol>${cases.map((cue,i) => `<li><div><h3>${esc(cue.title)}</h3>
      <small>${esc(cue.source)}</small><p>${esc(cue.task)}</p>
      <p class="bm-question">${esc(cue.question)}</p></div>
      ${button("Open evidence →", `data-bm-cue="${i}" aria-label="Open evidence · ${esc(cue.title)}"`)}</li>`).join("")}</ol>` :
      "<p>Choose a graph or investigation to see your rehearsal tasks.</p>"}
    ${report.fan ? `<blockquote>Fictional fan mail · “${esc(report.fan)}”</blockquote>` : ""}
    <p><strong>Explain one graph aloud.</strong> Identify the axes, units and period. Point to two values and compare their opportunities. What can the graph establish?</p>
    <p><strong>Practice the objection.</strong> Check a competing option or a smaller sample. Which fact would make you change your plan?</p>
    <small>These prompts stay off the handout and projected slides. The PowerPoint includes private rehearsal cues in the speaker notes.</small></section>`;
}
function choicesFor(bank, ids, result) {
  const groups = bank.groups.map(g => ({...g, options: data.choices(bank,g,ids)}));
  if (bank.week === 15) return groups;
  const fans = result.fans.map(f => ({ id:f.id, label:groupTitle(bank, f.id), detail:f.text }));
  fans.sort((a,b) => Number(b.id === bank.featured) - Number(a.id === bank.featured));
  groups.splice(bank.variant === "film-v1" ? groups.length : groups.length-1, 0, { key:"fan", label:bank.week===12?"Board concern":"Fan mail", options:fans });
  return groups;
}

function summary(bank, groups, ids) {
  const second = data.additionalPlans(bank,ids).find(o=>o.id===ids.secondPlan);
  return `<dl class="bm-summary">${bank.practice ? `<div><dt>Scheduled practice</dt><dd>${esc(bank.practice)}</dd></div>` : ""}${groups.map(g => {
    const item = g.options.find(o => o.id === ids[g.key]);
    return `<div><dt>${esc(g.label)}</dt><dd>${item ? esc(g.key === "fan" ? item.detail : item.text || item.label) : "No selection yet"}</dd></div>`;
  }).join("")}${second ? `<div><dt>Second recommendation</dt><dd>${esc(second.text)}</dd></div>` : ""}</dl>`;
}
function editor(bank, groups, ids, view, blocked, readOnly) {
  const i = view.step, group = groups[i], key = group.key;
  const chosen = group.options.find(item => item.id === ids[key]);
  const third = bank.week === 12;
  const options = [...group.options];
  // Keep both versions of a scale or an athlete comparison side by side.
  const scales = key==="attendance" ? ["capacity","focused"] : ["wins","wins-focused"];
  if (third && options.some(o=>o.id===scales[1]))
    options.sort((a,b)=>Number(!scales.includes(a.id))-Number(!scales.includes(b.id)));
  const visual = (third || bank.week === 15) && !!options[0]?.panel?.chart;
  const limit = visual ? (options.length===3 ? 3 : 4) : 4;
  const buttonFor = item => {
    const idx = group.options.indexOf(item);
    if (visual) return graphCard(bank,item,idx,item===chosen,blocked);
    const graph = item.panel?.chart, exhibit = graph ? ({column:"Columns",bar:"Bars",line:"Line",stacked:"Stacked bars"})[graph.type] + " · " + graph.title :
      item.panel?.tables?.map(t => t.title).join(" · ");
    return `<button type="button" data-bm-option="${idx}" aria-pressed="${item === chosen}" data-focus-key="bm-opt-${idx}"${disabled(blocked)}>
      <strong>${esc(item.label)}</strong><span>${esc(item.detail)}</span>
      ${exhibit && key !== "tradeoff" ? `<small>${esc(exhibit)}</small>` : ""}</button>`;
  };
  const featured = third ? null : groups.find(g => g.key === bank.featured);
  const lead = featured?.options[0];
  const panel = chosen?.panel;
  const extra = key === "plan" ? data.additionalPlans(bank,ids) : [];
  return `<div class="bm-tabs${bank.variant === "film-v1" ? " bm-film-tabs" : ""}">${groups.map((g,j) =>
    button((ids[g.key] ? "✓ " : "") + g.label, `data-bm-step="${j}" aria-pressed="${i===j}"`, blocked)).join("")}</div>
    <div class="bm-editor"><h3 tabindex="-1">${bank.week === 15 ? finalTopics[key] : third ? thirdTopics[key] : topics[key]}</h3>
    ${visual ? "<p>Choose a graph for your handout and slides.</p>" : ""}
    ${third && key === "fan" ? "<p>These fictional board questions come from your selected exhibits. Replacing a graph also clears its question.</p>" : ""}
    ${["film","tradeoff"].includes(key) ? `<div class="bm-practice"><small>Scheduled in Week 7</small><br><strong>${esc(bank.practice)}</strong></div>` : ""}
    ${key === "film" ? `<p>${esc(group.options[0].panel.subtitle)}</p>${bank.timeline ? filmPlot(data.timeline(bank.timeline),bank) : ""}` : ""}
    ${key === "tradeoff" ? "<p>Choose a competing use of the same 30 minutes for the meeting. Your scheduled drill stays in place.</p>" : ""}
    ${!third && key === "team" ? `<p>${bank.week === 4 ? "First five games" : "Through the coached final"} · Choose the graph that opens your report.</p>` : ""}
    ${key === "signing" ? "<p>Available alternatives fit the original budget and position. Availability alone tells us nothing about your shortlist.</p>" : ""}
    ${!third && key === "fan" ? "<p>Each fictional comment draws on the evidence you chose. Changing that evidence clears its question.</p>" : ""}
    ${!third && key === "plan" ? "<p>Your current view goes in the report. Earlier decisions and recorded games stay as played.</p>" : ""}
    <div class="bm-options${visual?" bm-charts":""}">${options.slice(0,limit).map(buttonFor).join("")}
    ${options.length > limit ? `<details${options.indexOf(chosen) >= limit ? " open" : ""}><summary>See ${options.length-limit} more ${visual?"graph":"choice"}${options.length===limit+1?"":"s"}</summary>${options.slice(limit).map(buttonFor).join("")}</details>` : ""}
    ${options.length ? "" : "<p>Choose the earlier evidence first to see the related options.</p>"}</div>
    ${extra.length ? `<details class="bm-extra"${ids.secondPlan ? " open" : ""}>
      <summary>Add a second recommendation from another area (optional)</summary>
      <div class="bm-options">${extra.map((o,i)=>`<button type="button" data-bm-extra="${i}" aria-pressed="${ids.secondPlan===o.id}"${disabled(blocked)}>
        <strong>${esc(o.label)}</strong><span>${esc(o.text)}</span></button>`).join("")}</div>
      ${ids.secondPlan ? button("Remove second recommendation","data-bm-remove",blocked) : ""}</details>` : ""}
    ${chosen && key !== "film" && (!third || visual) ? `<div class="bm-selected"><b>${esc(panel?.title || "In your report")}</b>
      ${key === "tradeoff" ? "" : `<p>${esc(chosen.text || chosen.intro || panel?.subtitle || chosen.detail)}</p>`}
      ${panel?.chart?.marker != null && third ?
        `<details><summary>View projections at every price</summary>${table(plotTable(panel.chart),bank)}</details>` :
        panel?.chart ? table(plotTable(panel.chart),bank) : ""}
      ${(panel?.tables || []).map(t => table(t,bank)).join("")}
      ${key==="renewal" ? table(bank.contracts,bank) : ""}
      ${panel?.caption ? `<p>${esc(panel.caption)}</p>` : ""}</div>` : ""}
    ${key === "team" && lead && !ids[bank.featured] ? `<div class="bm-selected">
      <b>One question to investigate · ${esc(featured.label)}</b>
      <p>${esc(lead.panel.prep[0].question)}</p>
      ${button("Explore " + featured.label, `data-bm-step="${groups.indexOf(featured)}"`, blocked)}</div>` : ""}
    <div class="br-actions">${button("Save draft",'data-save-report="draft"',blocked || readOnly)}
      ${i+1 < groups.length ? button("Next · " + groups[i+1].label,`data-bm-step="${i+1}"`,blocked,"br-primary") :
        button("Prepare for Your Meeting ↓","data-bm-prepare",false,"br-primary")}</div></div>`;
}
function preview(view) {
  return `<aside class="br-preview"><div class="br-toolbar"><strong>Handout</strong>
    <div class="br-pages">${[1,2].map(p => button("Page " + p,`data-bm-page="${p}" aria-pressed="${p===view.page}"`)).join("")}</div>
    ${button("Enlarge", "data-bm-enlarge")}</div>
    <div class="br-paper" data-bm-preview="${view.page}"></div>
    <p class="br-note">US Letter · Print double-sided, flip on the long edge.</p></aside>`;
}
export function renderMeeting(meeting, view = {}, {completedWeeks, blocked=false, readOnly=false, coach, canVisit}={}) {
  const {bank, week, confirmed, draft} = meeting.brief;
  const third = week === 12, final = week === 15;
  const film = week === 8 && (bank ? bank.variant === "film-v1" : coach?.review?.version === "film-v1");
  const legacy = meeting.confirmed || meeting.draft;
  const status = renderWeekStatus(week, {completedWeeks, confirmed:final || !!(confirmed || meeting.confirmed), draft:!!draft,
    detail: final ? "Next season’s roster is final. " + (confirmed ? "The confirmed report stays on file until you confirm a revision." :
      draft ? "The final board report is saved as a draft." : "The final board report is ready to prepare.") :
      readOnly ? "The saved edition is available for inspection." : "Your confirmed edition stays on file until you explicitly confirm another. You can revise it while this week is open.",
    nextStep:film ? "Choose your evidence and a competing use of practice time. Review and confirm the report to finish the week." :
      "Choose your evidence. Review and confirm the report to finish the week."});
  const title = final ? `<p class="br-kicker">Week 15 · Final Board Meeting</p><h2>Should We Renew Your Contract?</h2>` : `<p class="br-kicker">Week ${week} · Board Meeting ${week / 4}</p>
    <h2>${third ? "The Third Board Meeting" : week === 4 ? "The first five games" : "Since the first meeting"}</h2>`;
  const previous = legacy ? button("Open original-format report", "data-bm-legacy", blocked) : "";
  const introduction = final ? `<p class="bm-introduction">Choose four graphs for your final exam presentation. What did you accomplish? What did you learn? Why should we renew your contract? Save a draft to continue later. Your handout and slides include all three offseason contracts.</p>` :
    third ? `<p class="bm-introduction">Choose five graphs, a headline, a board concern and one or two recommendations. Save a draft to pick up on another visit, or confirm the report when you’re ready.</p>` : `<p class="bm-introduction">${week === 4 ? "Investigate one result and connect your signing, starting lineup and original playing-time decision." :
    film ? "Check a ranking or prediction against the result. Why did your drill deserve 30 minutes of practice?" :
      "Check a ranking or prediction against the result and bring evidence from Week 7."}
    Prepare a two-page handout and four editable slides for a three-minute presentation and one board question.</p>`;
  if (!bank) {
    const rec = meeting.evidence?.record;
    return `<main class="management-main board-report bm"><header class="br-head"><div>${title}</div>${previous}</header>${status}
      <section class="br-controls bm-start"><h3>${rec ? esc(meeting.evidence.team.name) + " · " + [rec.wins,rec.losses,rec.draws].filter(n => n!=null).join("–") : "Board Meeting 2"}</h3>
        ${introduction}
        ${readOnly ? "This meeting has not been started." : button("Start Week " + week + " Report", 'data-bm-start data-save-report="start"', blocked,"br-primary")}
      </section></main>`;
  }
  view.archive ??= !!confirmed && !draft;
  view.ids ??= {...(draft || confirmed)?.choices};
  const frozen = view.archive && !!confirmed;
  const ids = frozen ? confirmed.choices : view.ids;
  const result = data.resolve(bank, ids), groups = choicesFor(bank,ids,result);
  const missing = groups.filter(g => !ids[g.key]);
  view.step ??= Math.max(0, groups.indexOf(missing[0]));
  view.page ??= pageFor(groups[view.step].key);
  const report = data.compose(bank,ids,frozen);
  if (view.cue != null && cues(report)[view.cue])
    return `<main class="management-main board-report bm">${evidence(cues(report)[view.cue], bank, report, coach)}</main>`;
  const {name,logoId,primaryColor,secondaryColor} = bank.team;
  const locked = readOnly || blocked;
  return `<main class="management-main board-report bm${third || final ? " bm-third" : ""}">
    <header class="br-head"><div>${title}</div>
    <div class="br-downloads"><div class="br-export">
      ${button("Download PDF",'data-bm-export="downloadReport"',blocked)}
      ${button("Print",'data-bm-export="printReport"',blocked)}
      ${button("Download PowerPoint",'data-bm-export="downloadSlides"',blocked || !!missing.length)}</div>
      <p>${frozen ? "Confirmed" : "Draft"} · ${missing.length ? third || final ? "Complete all sections to export slides." : "Choose all sections to export four slides." : final ? "Two pages and six editable slides" : third ? "Two pages and nine editable slides" : "Two pages and four editable slides"}</p></div></header>
    ${status}${frozen || readOnly ? "" : introduction}<div class="bm-strip"><div><span class="bm-logo" data-logo-id="${esc(logoId)}" data-logo-primary="${esc(primaryColor)}" data-logo-secondary="${esc(secondaryColor)}"></span>
      <strong>${esc(name)}</strong></div>${bank.metrics.map(m => `<div><b>${esc(m.value)}</b>${meetingTerm(bank,m.label)}</div>`).join("")}</div>
    <p class="br-error" role="alert"></p>
    <div class="br-grid"><section class="br-controls" data-bm-editor>
      <div class="br-edition"><span tabindex="-1" class="br-status ${frozen ? "is-confirmed" : ""}" role="status">${frozen ? "Confirmed" : view.dirty ? "Unsaved changes" : draft ? "Saved draft" : !confirmed && (third || final) ? "New report" : "Revision"}</span>
      ${confirmed && (!readOnly || draft) ? button(frozen ? draft || view.dirty ? "Continue draft" : "Revise report" : "View confirmed report","data-bm-switch",blocked) : ""}
      ${previous}</div>
      ${frozen || readOnly ? summary(bank,groups,ids) : `<div class="bm-progress">${groups.length - missing.length} of ${groups.length} choices made · ${button("Go to preparation ↓","data-bm-prepare")}</div>${editor(bank,groups,ids,view,blocked,readOnly)}`}
    </section>${preview(view)}</div>
    ${third || final ? prepareThird(report,cues(report),readOnly ? null : canVisit) : preparation(report)}
    ${frozen || readOnly ? "" : `<section class="br-controls bm-confirm"><p>${missing.length ? "Still to choose · " + missing.map(g => esc(g.label)).join(", ") :
      third || final ? "Your report is ready for review." : "Check both pages and practice your answers before confirming."}</p><div class="br-actions">
      ${button("Save draft",'data-save-report="draft"',locked)}
      ${button("Review & confirm",'data-save-report="confirm"',locked || !!missing.length,"br-primary")}</div></section>`}
    <dialog class="br-dialog" aria-labelledby="bm-dialog-title"></dialog></main>`;
}

async function draw(el, report, page) {
  el.innerHTML = '<span role="status" class="br-preparing"><span class="work-spinner"></span>Preparing preview…</span>';
  try {
    const output = await load();
    if (el.isConnected) await output.previewReport(el, report, page);
  } catch {
    el.textContent = "Preview unavailable. Check your connection and select a page to retry.";
  }
}
export function bindMeeting(root, meeting, view, {render, save, replay, visit, readOnly=false}) {
  const area = root.querySelector(".bm");
  if (!area) return;
  const { bank, confirmed } = meeting.brief;
  const on = (selector, fn) => area.querySelectorAll(selector).forEach(b => b.addEventListener("click", () => {
    if (!b.disabled && area.isConnected) fn(b);
  }));
  function focus(selector) {
    const node = root.querySelector(selector);
    node?.focus({preventScroll:true});
    node?.scrollIntoView?.({block:"nearest"});
  }
  on("[data-bm-legacy]", () => { view.legacy = true; render(); });
  if (!readOnly) on("[data-bm-start]", () => save({ version:2, start:true }, false));
  if (!bank) return;
  const frozen = !!(view.archive && confirmed), ids = frozen ? confirmed.choices : view.ids;
  const result = data.resolve(bank, ids), groups = choicesFor(bank,ids,result);
  const report = data.compose(bank,ids,frozen);
  const dialog = area.querySelector(".br-dialog");
  const paper = area.querySelector("[data-bm-preview]");
  if (paper) void draw(paper,report,view.page);
  on("[data-bm-switch]", () => { view.archive = !frozen; render(); });
  on("[data-bm-page]", b => { view.page = Number(b.dataset.bmPage); render(); focus(`[data-bm-page="${view.page}"]`); });
  on("[data-bm-prepare]", () => { const el = area.querySelector(".bm-prep"); el.focus({preventScroll:true}); el.scrollIntoView({block:"start"}); });
  if (!readOnly) on("[data-bm-visit]", b=>visit?.(b.dataset.bmVisit));
  on("[data-bm-top]", () => focus(".br-edition .br-status"));
  on("[data-bm-cue]", b => { view.cue = Number(b.dataset.bmCue); render(); focus(".bm-evidence"); });
  on("[data-bm-return]", () => { const i = view.cue; delete view.cue; render(); focus(`[data-bm-cue="${i}"]`); });
  on("[data-bm-replay]", () => replay?.(cues(report)[view.cue].replay));
  on("[data-bm-enlarge]", () => {
    dialog.classList.add("is-enlarged");
    dialog.innerHTML = `<div class="br-toolbar"><h3 id="bm-dialog-title">${frozen ? "Confirmed" : "Draft"} handout</h3>${button("Close","data-close")}</div>
      <div class="br-paper"></div><div class="br-paper"></div>`;
    dialog.querySelector("[data-close]").onclick = () => dialog.close();
    dialog.showModal();
    dialog.querySelectorAll(".br-paper").forEach((el, i) => {
      void draw(el, report, i+1);
      if (view.page === i+1) el.scrollIntoView({block:"start"});
    });
  });
  on("[data-bm-export]", async b => {
    const kind = b.dataset.bmExport;
    const restore = workingButton(b, {downloadReport:"Preparing PDF…",printReport:"Preparing print…",downloadSlides:"Building slides…"}[kind]);
    const live = () => area.isConnected && root.contains(area);
    const status = area.querySelector(".br-error");
    status.textContent = "";
    const controls = [...area.querySelectorAll("[data-bm-export]")].filter(el => !el.disabled);
    controls.forEach(el => el.disabled = true);
    try {
      const out = await load();
      if (live()) await out[kind](report, live);
    } catch {
      if (live()) status.textContent = "Unable to prepare this file. Check your connection and try again.";
    } finally {
      restore();
      controls.forEach(el => el.disabled = false);
    }
  });
  if (readOnly || frozen) return;
  on("[data-bm-extra]", b=>{
    ids.secondPlan=data.additionalPlans(bank,ids)[Number(b.dataset.bmExtra)].id;
    view.dirty=true;
    render(); focus(`[data-bm-extra="${b.dataset.bmExtra}"]`);
  });
  on("[data-bm-remove]", ()=>{
    delete ids.secondPlan;
    view.dirty=true;
    render(); focus(".bm-extra summary");
  });
  on("[data-bm-step]", b => {
    view.step = Number(b.dataset.bmStep);
    view.page = pageFor(groups[view.step].key);
    render(); focus(".bm-editor h3");
  });
  on("[data-bm-option]", b => {
    const g = groups[view.step], item = g.options[Number(b.dataset.bmOption)];
    if (ids[g.key] !== item.id) {
      if (ids.fan === g.key) delete ids.fan;
      ids[g.key] = item.id;
      if (g.key==="plan" && ids.secondPlan && !data.additionalPlans(bank,ids).some(o=>o.id===ids.secondPlan))
        delete ids.secondPlan;
      const plans = bank.groups.find(group => group.key === "plan");
      if (plans && !data.choices(bank,plans,ids).some(p => p.id === ids.plan)) delete ids.plan;
      view.dirty = true;
    }
    view.page = pageFor(g.key);
    render();
    focus(`[data-bm-option="${b.dataset.bmOption}"]`);
  });
  on('[data-save-report="draft"]', () => save({version:2,choices:{...ids}},false));
  on('[data-save-report="confirm"]', () => {
    dialog.classList.remove("is-enlarged");
    dialog.innerHTML = `<div class="br-confirm"><h3 id="bm-dialog-title">Review your report</h3>
      ${summary(bank,groups,ids)}
      <p>${confirmed || meeting.confirmed ? "Confirming replaces the current edition. " : ""}Your earlier decisions and game results stay unchanged.</p>
      <div class="br-actions">${button("Keep editing","data-close")}${button("Confirm and save","data-commit",false,"br-primary")}</div></div>`;
    dialog.querySelector("[data-close]").onclick = () => dialog.close();
    dialog.querySelector("[data-commit]").onclick = e => {
      workingButton(e.currentTarget,"Confirming…");
      dialog.close();
      save({version:2,choices:{...ids}},true);
    };
    dialog.showModal();
  });
}
