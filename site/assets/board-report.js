import { evidenceTerm, metricLegend } from "./stat-help.js?v=20261225-sideline";
import { renderWeekStatus } from "./week-status.js?v=20261224-completion";
import { escapeText as esc } from "./athletic-type.js?v=20261221-week2";
import { workingButton } from "./working.js?v=20261223-progress";
import { targetFrequency } from "./season.js?v=20261225-sideline";
import { meeting1, reportSelection, selectedEvidence, validTarget } from "./board-data.js?v=20261223-board";

const loadPDF = () => import("./board-pdf.js?v=20261225-sideline");
const loadSlides = () => import("./board-slides.js?v=20261225-sideline");
const paths = {
  report: "M5 3h10l4 4v14H5z M14 3v5h5 M9 17v-3m3 3V9m3 8v-5",
  download: "M12 3v12m-5-5 5 5 5-5 M4 15v5h16v-5",
  print: "M7 8V3h10v5 M7 17H3V8h18v9h-4 M7 13h10v8H7z M16 11h1",
  slides: "M3 4h18v12H3z M12 16v5m-4 0h8 M8 12v-2m4 2V7m4 5V9",
  zoom: "M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6",
  check: "m5 12 5 5L20 7", arrow: "M4 12h16m-6-6 6 6-6 6",
};
function icon(key) {
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + paths[key] + '"/></svg>';
}
const cash = (amount, currency) => Number.isFinite(amount)
  ? new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(amount) : "Unavailable";
const number = value => Number.isFinite(value) ? value.toLocaleString("en-US", { maximumFractionDigits: 3 }) : "Unavailable";
const choice = { more: "Increase", less: "Reduce", same: "Maintain" };
const disabled = value => value ? " disabled" : "";
const label = (item, suffix) => item.label + (suffix ? " · " + suffix : "");

// The working selection and the confirmed edition stay separate, including
// while the student views the prior edition in the middle of a revision.
export function activeReport(meeting, view) {
  const { draft, confirmed, evidence } = meeting;
  view.section ??= 0;
  view.page ??= meeting1.sections[view.section].page;
  view.archive ??= !!confirmed && !draft;
  if (!view.selection) {
    const base = draft || confirmed;
    const edits = reportSelection(base?.selection || {});
    const stale = base?.staleSections || [];
    if (stale.includes("lineup")) Object.assign(edits, { slotId: null, rateId: null });
    if (stale.includes("decision")) Object.assign(edits, { statisticId: null, playingTime: null, target: null });
    view.selection = edits;
  }
  return view.archive && confirmed
    ? { evidence: confirmed.evidence, selection: confirmed.selection, confirmed: true }
    : { evidence, selection: view.selection, confirmed: false };
}

export function editReport(view, key, value, badInput = false) {
  const edits = view.selection;
  if (view.archive || !Object.hasOwn(edits, key)) return;
  if (key === "slotId") edits.rateId = null;
  if (key === "recruitId" || key === "recruiting") edits.alternativeId = null;
  if (key === "recruitId") edits.recruiting = null;
  if (key === "statisticId" || key === "playingTime") {
    edits.target = null;
    view.targetError = false;
    view.targetInput = "";
  }
  if (key === "target") {
    view.targetInput = value;
    // A number input can expose an empty value for partially typed, invalid
    // text. Preserve the difference between this state and an empty draft.
    view.targetError = badInput || (value !== "" && !validTarget(Number(value)));
    edits.target = !view.targetError && value !== "" ? Number(value) : null;
  } else edits[key] = value || null;
  view.page = meeting1.sections[view.section].page;
  view.dirty = true;
}

function select(field, title, prompt, options, selected) {
  return '<label class="br-field">' + esc(title) + '<select data-report-field="' + field + '" data-focus-key="br-' + field + '">' +
    '<option value="">' + esc(prompt) + '</option>' + options.map(([id, name]) =>
      '<option value="' + esc(id) + '"' + (id === selected ? ' selected' : '') + '>' + esc(name) + '</option>').join('') +
    '</select></label>';
}

function radioCards(field, selection, rows) {
  const prompt = field === "recruiting" ? "Choose one type of evidence" : "Choose one way to show this statistic";
  return '<fieldset class="br-options"><legend>' + prompt + '</legend>' +
    rows.map(([id, description]) => '<label><input type="radio" name="' + field + '" data-report-field="' + field +
      '" data-focus-key="br-' + id + '" value="' + id + '"' + (selection[field] === id ? ' checked' : '') + '><span><strong>' +
      esc(meeting1[field][id]) + '</strong><small>' + esc(description) + '</small></span></label>').join('') + '</fieldset>';
}

function decisionCards(field, title, description, rows) {
  return '<div class="br-picks"><strong>' + esc(title) + '</strong><p class="br-note">' + esc(description) + '</p>' +
    rows.map(([value, player, detail, note]) => '<button type="button" data-report-pick="' + field + '" value="' + esc(value) + '">' +
      '<canvas class="player-portrait portrait-thumb" aria-hidden="true" data-player-id="' + esc(player.id) + '" width="300" height="375"></canvas>' +
      '<span>' + esc(player.name) + '<small>' + esc(detail) + '</small></span><b>' + esc(note) + '</b>' + icon("arrow") + '</button>').join('') + '</div>';
}

function recruiting({ evidence, selection }, { recruit, alternative }) {
  const field = select("recruitId", "Week 1 signing", "Choose a signed player",
    evidence.recruits.map(p => [p.id, p.name + " · " + p.positionLabel]), selection.recruitId);
  if (!recruit) return decisionCards("recruitId", "Choose one player you signed in Week 1",
    "Then choose one type of evidence to support that signing.",
    evidence.recruits.map(p => [p.id, p, p.positionLabel, cash(p.cost, evidence.currency)]));
  const cards = [
    ["scouting", number(recruit.observedGames) + " games scouted. " + (recruit.strength || "Unavailable") + " " + (recruit.concern || "Unavailable")],
    ["history", (recruit.history || "Unavailable") + " Played " + number(recruit.played) + " of " + number(recruit.scheduled) + " games."],
    ["cost", number(recruit.openings) + " open " + recruit.position + (recruit.openings === 1 ? " spot. " : " spots. ") + "Signing cost " + cash(recruit.cost, evidence.currency) + " from a " + cash(evidence.startingBudget, evidence.currency) + " budget."],
  ];
  if (recruit.alternatives.length) cards.push(["comparison", "Compare cost and production with an unsigned " + recruit.position + " who fit the budget."]);
  let comparison = "";
  if (selection.recruiting === "comparison") {
    comparison = select("alternativeId", "Choose one unsigned player to compare", "Choose a Week 1 alternative",
      recruit.alternatives.map(p => [p.id, p.name + " · " + cash(p.cost, evidence.currency)]), selection.alternativeId);
    if (alternative) comparison += '<p class="br-note"><strong>' + esc(alternative.name) + '</strong> · ' + esc(alternative.history || "Unavailable") + '</p>';
  }
  return field + radioCards("recruiting", selection, cards) + comparison;
}

function pair(players) {
  return '<div class="br-pair">' + players.map(([role, player, value, detail]) =>
    '<div><small>' + esc(role) + ' · ' + esc(player.position) + '</small><strong>' + esc(player.name) + '</strong>' +
    (value == null ? '' : '<b>' + esc(value) + '</b>') + (detail ? '<span>' + esc(detail) + '</span>' : '') + '</div>'
  ).join('') + '</div>';
}

function lineup({ evidence, selection }, { lineup, rate }) {
  const field = select("slotId", "Week 2 starting decision", "Choose one of your three starters",
    evidence.lineups.map(item => [item.slotId, item.label + " · " + item.starter.name]), selection.slotId);
  if (!lineup) return decisionCards("slotId", "Choose one of your three Week 2 starters",
    "Then choose one rate to compare that starter with the alternative you recorded.",
    evidence.lineups.map(item => [item.slotId, item.starter, item.label, "vs. " + item.alternative.name]));
  const players = pair([["Starter", lineup.starter, rate?.starter.display, rate?.starter.formula],
    ["Alternative", lineup.alternative, rate?.alternative.display, rate?.alternative.formula]]);
  const selector = select("rateId", "Choose one rate from last season", "Choose a comparison",
    lineup.rates.filter(r => r.id === lineup.originalRateId || r.id === selection.rateId ||
      r.starter.value !== 0 || r.alternative.value !== 0).map(item =>
      [item.id, label(item, item.id === lineup.originalRateId && "Week 2 selection")]), selection.rateId);
  return field + selector + players + (rate ? '<p class="br-note">' + evidenceTerm(rate, evidence.sportKey) + ' · ' + esc(metricLegend(rate)) + '</p>' : '');
}

function targetSummary(stat, value, error) {
  if (error) return "Use up to three decimal places and a value between −1,000,000 and 1,000,000.";
  if (value === null) return "Enter a threshold to count observed games.";
  return ["starter", "reserve"].map(role => {
    const result = targetFrequency(stat[role].values, value, stat.lowerIsBetter);
    return (role === "starter" ? "Starter" : "Reserve") + " · " + result.successes + " of " + result.observations;
  }).join("   /   ") + ". Historical frequency does not guarantee future results.";
}

function playingTime({ evidence, selection }, { statistic }, view) {
  const decision = evidence.decision;
  const players = [["Starter", decision.starter], ["Reserve", decision.reserve]].map(([role, player]) => {
    const record = statistic?.[role.toLowerCase()];
    return [role, player, record && (record.rate?.display ?? number(record.total)),
      record && (record.rate ? record.rate.formula + " · " : "") + number(record.n) + (record.n === 1 ? " observation" : " observations")];
  });
  // Keep previously selected evidence available in the older report editor.
  // The frozen report and each current meeting bank are independent of it.
  const subjects = ["starter","reserve"].map(role => ({position:decision[role].position,
    analyses:Object.fromEntries(decision.statistics.map(item => [item.id,item[role]]))}));
  const eligible = globalThis.PerformanceOptions.select(evidence.sportKey, subjects,
    decision.statistics.map(item => ({...item, positions:[decision.starter.position]})), 1).statisticIds;
  const available = decision.statistics.filter(item => item.id === decision.originalStatisticId ||
    item.id === selection.statisticId || eligible.includes(item.id));
  const selector = select("statisticId", "Choose one statistic from the first five games", "Choose a statistic",
    available.map(item => [item.id, label(item, (item.kind === "rate" ? "Rate" : "Total") +
      (item.id === decision.originalStatisticId ? " · Week 3 selection" : ""))]), selection.statisticId);
  const intro = '<p class="br-decision"><strong>Week 3 decision</strong>' + esc(choice[decision.adjustment]) +
    ' playing time for ' + esc(decision.reserve.name) + ' in future games.</p>' + selector + (statistic ? '<p class="br-note">' + evidenceTerm(statistic, evidence.sportKey) + ' · ' + esc(metricLegend(statistic)) + '</p>' : '') + pair(players);
  if (!statistic) return intro;
  const cards = radioCards("playingTime", selection, [
    ["games", "Each performance with its opportunities."],
    ["spread", "Average, range and sample standard deviation."],
    ["distribution", "Individual results on a shared scale."],
    ["target", "Games at or " + (statistic.lowerIsBetter ? "below" : "above") + " your threshold."],
  ]);
  const threshold = selection.playingTime !== "target" ? '' :
    '<label class="br-field">' + (statistic.lowerIsBetter ? 'At or below' : 'At or above') + ' · ' + esc(statistic.label) +
      (statistic.format === "percent1" ? ' (%)' : '') +
      '<input type="number" min="-1000000" max="1000000" step="0.001" data-report-target data-focus-key="br-threshold" aria-describedby="br-frequency" aria-invalid="' +
      !!view.targetError + '" value="' +
      esc(view.targetInput ?? selection.target ?? "") + '"></label><p id="br-frequency" class="br-note" role="status">' + esc(targetSummary(statistic, selection.target, view.targetError)) + '</p>';
  return intro + cards + threshold;
}

const editors = { recruiting, lineup, decision: playingTime };
function summary({ evidence, selection }, selected) {
  const lines = [
    [selected.recruit.name, meeting1.recruiting[selection.recruiting] + (selected.alternative ? " · " + selected.alternative.name : "")],
    [selected.lineup.starter.name, selected.rate.label + " · compared with " + selected.lineup.alternative.name],
    [choice[evidence.decision.adjustment] + " " + evidence.decision.reserve.name + "’s future playing time",
      selected.statistic.label + " · " + meeting1.playingTime[selection.playingTime] + (selection.target == null ? "" :
        (selected.statistic.lowerIsBetter ? " ≤ " : " ≥ ") + number(selection.target) + (selected.statistic.format === "percent1" ? "%" : ""))],
  ];
  return '<ol class="br-summary">' + lines.map(([name, detail], i) => '<li><small>' + meeting1.sections[i].title +
    '</small><strong>' + esc(name) + '</strong><span>' + esc(detail) + '</span></li>').join('') + '</ol>';
}

function progress(selected) {
  return meeting1.sections.filter(item => selected.ready[item.id]).length + ' of ' + meeting1.sections.length + ' sections ready';
}

function editionStatus(meeting, view, report) {
  if (report.confirmed) return "Confirmed";
  const draft = meeting.confirmed ? "Revision" : "Draft";
  return draft + (view.dirty ? " · Unsaved" : meeting.draft ? " · Saved" : "");
}

// A ready section is a local choice. Only the saved, confirmed edition finishes
// the assignment. Keep the prompt and the controls tied to the same validator.
function actionPrompt(report, selected, view, revising) {
  if (view.targetError) return "Correct the playing-time threshold to continue.";
  if (selected.complete) return revising
    ? "Revision ready. Review and reconfirm to replace the report on file."
    : "Ready for review. Confirm and save to finish Week 4.";
  const current = meeting1.sections[view.section];
  if (selected.ready[current.id]) return current.title + " is ready.";
  if (current.id === "recruiting") {
    if (!selected.recruit) return "Select one signing to see the evidence options.";
    if (report.selection.recruiting === "comparison") return "Choose one unsigned player to finish this comparison.";
    return "Select one type of evidence for your signing.";
  }
  if (current.id === "lineup") return selected.lineup
    ? "Select one rate for both players." : "Select one starter to see the available rates.";
  if (!selected.statistic) return "Select one statistic to see the display options.";
  if (report.selection.playingTime === "target") return "Enter a threshold to finish this comparison.";
  return "Select one way to display your statistic.";
}

const requirements = {
  recruiting: ["1 signing", "1 evidence type"],
  lineup: ["1 starter", "1 rate"],
  decision: ["1 statistic", "1 view"],
};

function stepButtons(selected, section) {
  return meeting1.sections.map(({id, title}, i) => '<button type="button" data-report-section="' + i +
    '" data-focus-key="br-tab-' + i + '" aria-pressed="' + (section === i) + '">' +
    '<span class="br-step-index" data-ready="' + selected.ready[id] + '"><b>' + (i + 1) + '</b>' +
    icon("check") + '<span class="sr-only">Ready</span></span>' +
    '<span class="br-step-label">' + title + '<small>' + requirements[id].map(text => '<span>' + text + '</span>').join(' + ') +
    '</small></span></button>').join('');
}

function editPanel(report, meeting, view, selected, blocked, readOnly) {
  const current = meeting1.sections[view.section];
  const stale = (meeting.draft || meeting.confirmed)?.staleSections || [];
  const notices = stale.filter(id => !selected.ready[id]).map(id => meeting1.sections.find(section => section.id === id).title);
  const next = meeting1.sections.findIndex((item, i) => !selected.ready[item.id] && i !== view.section);
  const nextButton = next < 0 ? '' : '<button class="br-primary" data-report-next="' + next + '" type="button"' +
    disabled(blocked || !selected.ready[current.id]) + '>Next · ' + meeting1.sections[next].title + icon("arrow") + '</button>';
  const actions = readOnly ? '' : '<div class="br-footer">' +
    '<p role="status" data-report-prompt data-ready="' + selected.ready[current.id] + '">' +
    actionPrompt(report, selected, view, !!meeting.confirmed) + '</p>' +
    '<div class="br-actions"><button type="button" data-save-report="draft" data-focus-key="br-save"' +
    disabled(blocked || view.targetError) + '>Save draft</button>' + nextButton +
    '<button type="button" class="br-primary" data-save-report="confirm" data-focus-key="br-confirm"' +
    disabled(blocked || !selected.complete || view.targetError) + (next >= 0 ? ' hidden' : '') + '>' +
    (meeting.confirmed ? "Review &amp; reconfirm" : "Review &amp; confirm") + '</button></div></div>';
  return '<nav class="br-steps" aria-label="Report sections">' + stepButtons(selected, view.section) + '</nav>' +
    (notices.length ? '<p class="br-warning">Earlier decisions changed. Choose fresh evidence for ' + esc(notices.join(" and ")) + '.</p>' : '') +
    '<fieldset class="br-editor" aria-label="' + current.title + ' evidence"' + disabled(blocked || readOnly) + '>' +
    editors[current.id](report, selected, view) + '</fieldset>' + actions;
}

function slidesHelp(confirmed, complete) {
  if (!complete) return "Select evidence in all 3 sections for editable slides.";
  if (confirmed) return "Editing the slides won’t change your confirmed report.";
  return "The slides are editable. Downloads don’t save or confirm your report.";
}

function previewPanel(page, confirmed) {
  const pages = Array.from({ length: meeting1.pages }, (_, i) => '<button type="button" data-report-page="' + (i + 1) +
    '" data-focus-key="br-page-' + i + '" aria-pressed="' + (page === i + 1) + '">Page ' + (i + 1) + '</button>').join('');
  return '<section class="br-preview" aria-label="Print preview"><div class="br-toolbar">' +
    '<strong>' + (confirmed ? 'Confirmed' : 'Draft') + ' preview</strong><div class="br-pages">' + pages + '</div>' +
    '<button type="button" data-enlarge-report aria-label="Enlarge report preview" title="Enlarge preview">' + icon("zoom") + '</button></div>' +
    '<div class="br-paper" data-report-paper aria-label="Board report page ' + page + '" role="group"></div>' +
    '<p class="br-note">US Letter · Two pages · Print double-sided, flip on the long edge</p></section>';
}

export function renderBoardReport(meeting, view = {}, { completedWeeks, blocked = false, readOnly = false } = {}) {
  const resume = !readOnly && meeting.draft && view.section == null;
  const report = activeReport(meeting, view);
  const selected = selectedEvidence(report.evidence, report.selection);
  // Resume at the first gap only on entry. Keep the chosen section while
  // editing, including when the student saves a draft.
  if (resume && !report.confirmed && !selected.complete) {
    view.section = meeting1.sections.findIndex(section => !selected.ready[section.id]);
    view.page = meeting1.sections[view.section].page;
  }
  const status = editionStatus(meeting, view, report);
  const goal = report.confirmed || readOnly ? "" :
    '<p class="br-goal">Prepare to defend three decisions at the board meeting. Choose <strong>one piece of evidence per section</strong>, then ' +
    (meeting.confirmed ? 'review and reconfirm your revision.' : '<strong>confirm your report</strong> to finish Week 4. Saving a draft keeps your work in progress.') + '</p>';
  const versionSwitch = !meeting.confirmed || (readOnly && !meeting.draft) ? '' :
    '<button type="button" data-switch-report data-focus-key="br-switch"' + disabled(blocked) + '>' +
    (report.confirmed ? (meeting.draft || view.dirty ? 'Continue draft' : 'Revise report') : 'View confirmed report') + '</button>';
  const weekStatus = renderWeekStatus(4, {
    completedWeeks, confirmed: !!meeting.confirmed, draft: !!meeting.draft,
    detail: readOnly ? "The Board Report is confirmed." : report.confirmed ?
      "Your Board Report is confirmed. You can still revise it and confirm again." :
      "Your confirmed report stays on file until you reconfirm. Saving a revision as a draft keeps Week 4 complete.",
    nextStep: readOnly ? "The Board Report is a draft." : "Review and confirm your report to finish Week 4."
  });
  const archive = report.confirmed ? '<div class="br-archive"><p>Print both pages on one sheet for the board meeting.</p>' +
    summary(report, selected) + '</div>' : '';
  return '<main class="management-main board-report"><header class="br-head"><div><p class="br-kicker">' +
    icon("report") + 'Week 4 · ' + meeting1.title + '</p><h2>BOARD REPORT</h2></div>' +
    '<div class="br-downloads"><div class="br-export"><button type="button" data-enlarge-report class="br-mobile">' + icon("zoom") + 'Preview</button>' +
    '<button type="button" data-export-report="pdf">' + icon("download") + 'Download PDF</button>' +
    '<button type="button" data-export-report="print">' + icon("print") + 'Print</button>' +
    '<button type="button" data-export-report="pptx" aria-describedby="br-slides-help"' + disabled(!selected.complete) + '>' +
    icon("slides") + 'Download PowerPoint</button></div>' +
    '<p id="br-slides-help" role="status">' + slidesHelp(report.confirmed, selected.complete) + '</p></div>' + goal + '</header>' +
    weekStatus + '<p role="alert" class="br-error"></p><div class="br-grid"><section class="br-controls" aria-label="Report builder">' +
    '<div class="br-edition">' + (report.confirmed ? '' : '<strong role="status" data-report-progress>' + progress(selected) + '</strong>') +
    '<span role="status" class="br-status' + (report.confirmed ? " is-confirmed" : "") + '">' + status +
    '</span>' + (readOnly ? '<span>Read-only preview</span>' : '') + versionSwitch + '</div>' +
    (report.confirmed ? archive : editPanel(report, meeting, view, selected, blocked, readOnly)) +
    '</section>' + previewPanel(view.page, report.confirmed) + '</div>' +
    '<dialog class="br-dialog" aria-labelledby="br-dialog-title"></dialog></main>';
}

async function drawPreview(container, report, page) {
  if (!container?.isConnected) return;
  // Replace the mount on every edit. Older async image loads can then finish
  // without painting over a newer selection, another page or another league.
  const mount = document.createElement("div");
  mount.innerHTML = '<span class="br-preparing" role="status"><span class="work-spinner" aria-hidden="true"></span>Preparing preview…</span>';
  container.replaceChildren(mount);
  try {
    const { previewReport } = await loadPDF();
    if (mount.isConnected) await previewReport(mount, report, page);
  } catch {
    mount.textContent = "Preview unavailable. Check your connection and try again.";
  }
}

function enlarge(dialog, report, page) {
  dialog.classList.add("is-enlarged");
  dialog.innerHTML = '<div class="br-toolbar"><h3 id="br-dialog-title">' + (report.confirmed ? "Confirmed" : "Draft") +
    ' preview</h3><button type="button" data-close-report>Close</button></div>' +
    Array.from({ length: meeting1.pages }, (_, i) => '<div data-report-large="' + (i + 1) +
      '" class="br-paper" role="group" aria-label="Board report page ' + (i + 1) + '"></div>').join('');
  dialog.querySelector("[data-close-report]").addEventListener("click", () => dialog.close());
  dialog.showModal();
  dialog.querySelectorAll("[data-report-large]").forEach(item => void drawPreview(item, report, Number(item.dataset.reportLarge)));
  dialog.querySelector('[data-report-large="' + page + '"]').scrollIntoView?.({ block: "start" });
}

function confirmReport(dialog, report, replaces, save) {
  dialog.classList.remove("is-enlarged");
  dialog.innerHTML = '<div class="br-confirm"><p class="br-kicker">' + meeting1.title +
    '</p><h3 id="br-dialog-title">' + (replaces ? 'Replace confirmed report?' : 'Confirm your Board Report?') + '</h3>' +
    summary(report, selectedEvidence(report.evidence, report.selection)) +
    '<p>' + (replaces ? 'This revision will replace your previous confirmation.' : 'Confirmation completes Week 4.') +
    ' You can revise while Week 4 is open.</p><div class="br-actions"><button type="button" data-close-report>Keep editing</button>' +
    '<button type="button" class="br-primary" data-confirm-report>' + (replaces ? 'Replace report' : 'Confirm and save') + '</button></div></div>';
  dialog.querySelector("[data-close-report]").addEventListener("click", () => dialog.close());
  dialog.querySelector("[data-confirm-report]").addEventListener("click", () => {
    dialog.close();
    save({ ...report.selection }, true);
  });
  dialog.showModal();
}

export function bindBoardReport(root, meeting, view, render, save, roster = []) {
  const area = root.querySelector(".board-report");
  if (!area) return;
  const report = activeReport(meeting, view);
  const dialog = area.querySelector(".br-dialog");
  const paper = area.querySelector("[data-report-paper]");
  void drawPreview(paper, report, view.page);
  area.querySelectorAll("[data-report-section], [data-report-next]").forEach(button => button.addEventListener("click", () => {
    view.section = Number(button.dataset.reportSection ?? button.dataset.reportNext);
    view.page = meeting1.sections[view.section].page;
    render();
    const tab = root.querySelector('[data-report-section="' + view.section + '"]');
    tab.focus({ preventScroll: true });
    tab.scrollIntoView?.({ block: "nearest" });
  }));
  area.querySelectorAll("[data-report-page]").forEach(button => button.addEventListener("click", () => {
    view.page = Number(button.dataset.reportPage);
    render();
  }));
  area.querySelectorAll("[data-enlarge-report]").forEach(button => button.addEventListener("click", () => enlarge(dialog, report, view.page)));
  area.querySelector("[data-switch-report]")?.addEventListener("click", () => {
    view.archive = !view.archive;
    render();
  });
  const slides = area.querySelector('[data-export-report="pptx"]');
  const help = area.querySelector("#br-slides-help");
  function updateSlides(complete) {
    if (slides.getAttribute("aria-busy") === "true") return;
    slides.disabled = !complete;
    help.textContent = slidesHelp(report.confirmed, complete);
  }
  area.querySelectorAll("[data-export-report]").forEach(button => button.addEventListener("click", async () => {
    if (button.disabled) return;
    const message = area.querySelector(".br-error");
    message.textContent = "";
    const format = button.dataset.exportReport;
    const pending = { pdf: "Preparing PDF…", print: "Printing…", pptx: "Preparing slides…" };
    const restore = workingButton(button, pending[format]);
    try {
      if (format === "pptx") {
        // Editing a threshold keeps the input mounted. Other edits and
        // navigation replace the report. Cancel stale downloads in both cases.
        const selection = { ...report.selection };
        const isCurrent = () => area.isConnected && report.selection.target === selection.target;
        help.textContent = "Preparing your editable PowerPoint…";
        const { downloadSlides } = await loadSlides();
        if (isCurrent()) {
          const portraits = roster.map(({ id, name, portraitId, number, team }) => ({
            id, name, portraitId, number,
            ...(team?.name === report.evidence.team.name ? { nickname: team.nickname } : {})
          }));
          await downloadSlides({ ...report, selection }, isCurrent, portraits);
        }
        return;
      }
      const { downloadReport, printReport } = await loadPDF();
      if (area.isConnected) await (format === "pdf" ? downloadReport : printReport)(report);
    } catch {
      message.textContent = format === "pptx" ? "Could not prepare the PowerPoint. Check your connection and try again." :
        "Could not prepare the report. Check your connection and try again.";
    } finally {
      restore();
      if (format === "pptx" && area.isConnected) updateSlides(selectedEvidence(report.evidence, report.selection).complete);
    }
  }));
  if (report.confirmed || !area.querySelector("[data-save-report]") || area.querySelector(".br-editor").disabled) return;
  area.querySelectorAll("[data-report-pick]").forEach(button => button.addEventListener("click", () => {
    const field = button.dataset.reportPick;
    editReport(view, field, button.value);
    render();
    const chosen = root.querySelector('[data-report-field="' + field + '"]');
    chosen.focus({ preventScroll: true });
    chosen.scrollIntoView?.({ block: "nearest" });
  }));
  area.querySelectorAll("[data-report-field]").forEach(field => field.addEventListener("change", () => {
    editReport(view, field.dataset.reportField, field.value);
    render();
  }));
  const target = area.querySelector("[data-report-target]");
  target?.addEventListener("input", () => {
    // Keep the numeric input and its caret in place while typing a threshold.
    editReport(view, "target", target.value, !!target.validity?.badInput);
    target.setAttribute("aria-invalid", String(view.targetError));
    const selected = selectedEvidence(report.evidence, view.selection);
    updateSlides(selected.complete);
    area.querySelector(".br-status").textContent = editionStatus(meeting, view, report);
    area.querySelector("#br-frequency").textContent = targetSummary(selected.statistic, view.selection.target, view.targetError);
    area.querySelector("[data-report-progress]").textContent = progress(selected);
    area.querySelector('[data-report-section="' + view.section + '"]').querySelector(".br-step-index").dataset.ready = String(selected.ready.decision);
    const prompt = area.querySelector("[data-report-prompt]");
    prompt.dataset.ready = String(selected.ready.decision);
    prompt.textContent = actionPrompt(report, selected, view, !!meeting.confirmed);
    const next = area.querySelector("[data-report-next]");
    if (next) next.disabled = !selected.ready.decision;
    area.querySelector('[data-save-report="confirm"]').disabled = !selected.complete || view.targetError;
    area.querySelector('[data-save-report="draft"]').disabled = view.targetError;
    area.querySelectorAll("[data-report-page]").forEach(button => button.setAttribute("aria-pressed", String(Number(button.dataset.reportPage) === view.page)));
    paper.setAttribute("aria-label", "Board report page " + view.page);
    void drawPreview(paper, report, view.page);
  });
  area.querySelectorAll("[data-save-report]").forEach(button => button.addEventListener("click", () => {
    if (button.disabled || view.targetError) return;
    if (button.dataset.saveReport === "confirm") confirmReport(dialog, report, !!meeting.confirmed, save);
    else save({ ...report.selection }, false);
  }));
}
