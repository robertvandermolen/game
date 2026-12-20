import { createApi, createSession, DEFAULT_BRANDING } from "./api.js?v=20261220-leagues";
import { SPORTS, LOGOS, sportFamily, sportLabel } from "./catalog.js?v=20261220-leagues";
import { renderLogo, renderSportIcon, colorsHaveLowContrast } from "./branding.js?v=20261220-leagues";
import { renderJersey } from "./jerseys.js?v=20261220-leagues";
import { athleticText, escapeText as esc } from "./athletic-type.js?v=20261220-leagues";
import { stageForRecord, normalizeTeamName, validTeamName } from "./progression.js?v=20261220-leagues";
import { createManagement } from "./management.js?v=20261220-leagues";
import { LIVE_GAME_URL, isCanonicalGameLocation, bootstrapGame } from "./deployment.js?v=20261220-leagues";

const root = document.getElementById("app");
const dialog = document.getElementById("team-confirmation");
const arrow = '<svg viewBox="0 0 32 24" aria-hidden="true"><path d="M1 12h27M19 2l10 10-10 10" fill="none" stroke="currentColor" stroke-width="3"/></svg>';
const backArrow = '<svg viewBox="0 0 24 20" aria-hidden="true"><path d="M22 10H2m7-7-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
const check = '<svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="18"/><path d="m10 18 5 5 11-12" fill="none" stroke="#071d38" stroke-width="4"/></svg>';
const chevron = '<svg viewBox="0 0 20 12" aria-hidden="true"><path d="m2 2 8 8 8-8" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
const PALETTE = ["#0D2C6C", "#61AEE1", "#FFFFFF", "#111827", "#DC2626", "#EA580C", "#FBBF24", "#15803D", "#0F766E", "#7C3AED"];
let api;
let session;
let view = "welcome";
let sportChoice = null;
let sportFamilyChoice = null;
let divisionChoice = null;
const DIVIDED_SPORTS = ["basketball", "soccer", "volleyball"];
let draft = { ...DEFAULT_BRANDING };
let savedDraft = "";
let draftTimer;
let activeWrite = null;
let pendingIntent = null;
let needsReload = false;
let previewRevision = 0;
let sportRevision = 0;
let homeRevision = 0;
let sessionRevision = 0;
let preparingConfirmation = false;
let loggingOut = false;
let draftFlush = null;
let statusMessage = "";
let statusError = false;
let management = null;

const $ = (id) => document.getElementById(id);
const signature = (value) => JSON.stringify(value);
const selectedSport = () => {
  const id = sportChoice || session?.record?.sport;
  const family = SPORTS.find(sport => sport.id === sportFamily(id));
  return family ? { ...family, id, label: sportLabel(id) } : undefined;
};
const normalizeName = normalizeTeamName;
const normalizedDraft = () => ({ ...draft, homeCity: normalizeName(draft.homeCity), nickname: normalizeName(draft.nickname) });
const validName = validTeamName;

function notify(message = "", error = false) {
  statusMessage = message;
  statusError = error;
  const status = $("save-status");
  if (status) {
    status.textContent = message;
    status.classList.toggle("is-error", error);
  }
  syncControls();
}

function statusMarkup() {
  return `<div class="save-feedback"><p id="save-status" class="save-status${statusError ? " is-error" : ""}" role="status" aria-live="polite">${esc(statusMessage)}</p><div id="recovery-actions" class="recovery-actions" hidden><button type="button" id="retry-save">Retry save</button><button type="button" id="reload-record">Reload saved progress</button></div></div>`;
}

function header() {
  return `<header class="app-header"><div class="brand" aria-label="SM 400 Sports Analytics">${athleticText("SM 400", { className: "brand-course" })}${athleticText("SPORTS ANALYTICS", { className: "brand-name", stretch: true })}</div><button type="button" class="logout-button" id="logout">Log out</button></header>`;
}

function bindRecovery() {
  $("retry-save")?.addEventListener("click", () => void retrySave());
  $("reload-record")?.addEventListener("click", () => void reloadRecord());
  $("logout")?.addEventListener("click", () => void logout());
  syncControls();
}

function syncControls() {
  const busy = !!activeWrite || !!session?.busy;
  const unresolved = !!session?.hasPendingSave;
  const blocked = busy || unresolved || needsReload || loggingOut;
  if ($("team-form")) $("team-form").inert = loggingOut;
  for (const element of document.querySelectorAll("[data-write-control]")) element.disabled = blocked;
  if ($("continue")) $("continue").disabled = blocked || !sportChoice;
  if ($("create-team")) $("create-team").disabled = blocked || preparingConfirmation || !isComplete();
  if ($("confirm-create")) $("confirm-create").disabled = blocked;
  if ($("cancel-create")) $("cancel-create").disabled = busy;
  if ($("logout")) $("logout").disabled = busy || loggingOut;
  if ($("recovery-actions")) $("recovery-actions").hidden = !unresolved && !needsReload;
  if ($("retry-save")) {
    $("retry-save").hidden = !unresolved;
    $("retry-save").disabled = busy;
  }
  if ($("reload-record")) $("reload-record").disabled = busy;
}

function showWelcome(message = "") {
  view = "welcome";
  window.scrollTo?.(0, 0);
  document.body.dataset.screen = "welcome";
  root.innerHTML = `<main class="welcome-screen"><div class="welcome-panel"><h1 class="welcome-title" aria-label="Sports Analytics, SM 400">${athleticText("SPORTS", { className: "welcome-sports", stretch: true })}${athleticText("ANALYTICS", { className: "welcome-analytics", stretch: true })}<span class="welcome-course"><span></span>${athleticText("SM 400", { className: "welcome-course-text", stretch: true })}<span></span></span></h1><form id="login-form" class="welcome-form" autocomplete="off"><label for="access-code" class="sr-only">Access code</label><input id="access-code" type="password" placeholder="Access code" autocomplete="one-time-code" autocapitalize="off" spellcheck="false" required><button class="primary-button enter-button" type="submit" id="enter-game"><span>Enter Game</span>${arrow}</button><p class="login-feedback" id="login-feedback" role="status" aria-live="polite">${esc(message)}</p></form></div></main>`;
  $("login-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!session || session.busy) return;
    const code = $("access-code").value;
    $("enter-game").disabled = true;
    $("access-code").disabled = true;
    $("enter-game").querySelector("span").textContent = "Entering…";
    $("login-feedback").textContent = "";
    try {
      await session.login(code);
      $("access-code").value = "";
      adoptRecord();
      showSavedStage();
    } catch (error) {
      $("login-feedback").textContent = error.code === "AUTH" ? "Access code not recognized. Please try again." : "Unable to connect. Please try again.";
      $("enter-game").disabled = false;
      $("access-code").disabled = false;
      $("enter-game").querySelector("span").textContent = "Enter Game";
      $("access-code").focus();
    }
  });
  if (!api) {
    $("enter-game").disabled = true;
    $("access-code").disabled = true;
  }
}

function showCanonicalGameLink() {
  document.body.dataset.screen = "welcome";
  root.innerHTML = `<main class="welcome-screen"><div class="welcome-panel"><h1 class="welcome-title" aria-label="Sports Analytics, SM 400">${athleticText("SPORTS", { className: "welcome-sports", stretch: true })}${athleticText("ANALYTICS", { className: "welcome-analytics", stretch: true })}<span class="welcome-course"><span></span>${athleticText("SM 400", { className: "welcome-course-text", stretch: true })}<span></span></span></h1><p>Play Sports Analytics at the game’s website.</p><a class="primary-button enter-button" href="${LIVE_GAME_URL}"><span>Open Game</span>${arrow}</a></div></main>`;
}

function adoptRecord() {
  sessionRevision += 1;
  const record = session.record;
  sportChoice = record.sport;
  sportFamilyChoice = sportFamily(record.sport);
  divisionChoice = record.sport && DIVIDED_SPORTS.includes(sportFamilyChoice) ? (record.sport.startsWith("mens-") ? "mens" : "womens") : null;
  draft = { ...record.teamDraft };
  savedDraft = signature(normalizedDraft());
  needsReload = false;
  pendingIntent = null;
  statusMessage = "";
  statusError = false;
}

function showSavedStage() {
  const record = session.record;
  if (stageForRecord(record) === "team-home") showHome();
  else if (stageForRecord(record) === "team-creation") showTeam();
  else showSports();
}

function showSports() {
  clearTimeout(draftTimer);
  view = "sports";
  window.scrollTo?.(0, 0);
  document.body.dataset.screen = "sports";
  root.innerHTML = `<div class="game-shell">${header()}<main class="sport-screen"><h1 class="screen-heading">${athleticText("SELECT YOUR SPORT")}</h1><p class="sport-subtitle">You’ll manage a team in this sport for the semester.</p><div class="sport-grid" role="radiogroup" aria-label="Sport">${SPORTS.map((sport, index) => `<button type="button" class="sport-card${sportFamilyChoice === sport.id ? " is-selected" : ""}" role="radio" aria-checked="${sportFamilyChoice === sport.id}" tabindex="${sportFamilyChoice === sport.id || (!sportFamilyChoice && index === 0) ? "0" : "-1"}" data-sport="${sport.id}" data-write-control><span class="sport-card-icon" aria-hidden="true"></span><span class="sport-card-label">${sport.label}</span><span class="sport-check">${check}</span></button>`).join("")}</div>${divisionMarkup()}<button id="continue" class="primary-button sports-continue" type="button" data-write-control><span>Continue</span>${arrow}</button>${statusMarkup()}</main></div>`;
  for (const card of document.querySelectorAll("[data-sport]")) {
    card.addEventListener("click", () => selectSport(card.dataset.sport));
    card.addEventListener("keydown", (event) => {
      if (!["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const index = SPORTS.findIndex((sport) => sport.id === card.dataset.sport);
      const next = event.key === "Home" ? 0 : event.key === "End" ? SPORTS.length - 1 : (index + (["ArrowRight", "ArrowDown"].includes(event.key) ? 1 : -1) + SPORTS.length) % SPORTS.length;
      selectSport(SPORTS[next].id);
      document.querySelector(`[data-sport="${SPORTS[next].id}"]`).focus();
    });
  }
  for (const button of document.querySelectorAll("[data-division]")) {
    button.addEventListener("click", () => selectDivision(button.dataset.division));
    button.addEventListener("keydown", event => {
      if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const id = event.key === "Home" ? "womens" : event.key === "End" ? "mens" : button.dataset.division === "womens" ? "mens" : "womens";
      selectDivision(id);
      document.querySelector(`[data-division="${id}"]`).focus();
    });
  }
  $("continue").addEventListener("click", () => void continueToTeam());
  bindRecovery();
  void paintSports();
}

async function paintSports() {
  const revision = ++sportRevision;
  for (const sport of SPORTS) {
    const svg = await renderSportIcon(sport.id, { color: sportFamilyChoice === sport.id ? "#FFFFFF" : "#85C4EE", selected: sportFamilyChoice === sport.id });
    if (revision !== sportRevision || view !== "sports") return;
    const target = document.querySelector(`[data-sport="${sport.id}"] .sport-card-icon`);
    if (target) target.innerHTML = svg;
  }
}

function selectSport(id) {
  if (activeWrite || session.hasPendingSave || needsReload) return;
  if (sportFamilyChoice !== id) divisionChoice = null;
  sportFamilyChoice = id;
  sportChoice = DIVIDED_SPORTS.includes(id) ? divisionChoice ? divisionChoice + "-" + id : null : id;
  for (const card of document.querySelectorAll("[data-sport]")) {
    const selected = card.dataset.sport === id;
    card.classList.toggle("is-selected", selected);
    card.setAttribute("aria-checked", String(selected));
    card.tabIndex = selected ? 0 : -1;
  }
  updateDivisionControls();
  syncControls();
  void paintSports();
}

function divisionMarkup() {
  return `<section class="division-choice" id="division-choice"${DIVIDED_SPORTS.includes(sportFamilyChoice) ? "" : " hidden"}><h2>Choose your league</h2><div class="division-options" role="radiogroup" aria-label="League">${[["womens", "Women’s"], ["mens", "Men’s"]].map(([id, label], index) => `<button type="button" class="division-option${divisionChoice === id ? " is-selected" : ""}" role="radio" aria-checked="${divisionChoice === id}" tabindex="${divisionChoice === id || (!divisionChoice && index === 0) ? "0" : "-1"}" data-division="${id}" data-write-control>${label}</button>`).join("")}</div></section>`;
}

function updateDivisionControls() {
  const group = $("division-choice");
  if (group) group.hidden = !DIVIDED_SPORTS.includes(sportFamilyChoice);
  for (const button of document.querySelectorAll("[data-division]")) {
    const selected = button.dataset.division === divisionChoice;
    button.classList.toggle("is-selected", selected);
    button.setAttribute("aria-checked", String(selected));
    button.tabIndex = selected || (!divisionChoice && button.dataset.division === "womens") ? 0 : -1;
  }
}

function selectDivision(id) {
  if (activeWrite || session.hasPendingSave || needsReload || !DIVIDED_SPORTS.includes(sportFamilyChoice) || !["womens", "mens"].includes(id)) return;
  divisionChoice = id;
  sportChoice = id + "-" + sportFamilyChoice;
  updateDivisionControls();
  syncControls();
}

async function continueToTeam() {
  if (!sportChoice || activeWrite || session.hasPendingSave) return;
  if (session.record.sport === sportChoice) { notify(); showTeam(); return; }
  const success = await write(() => session.save(sportChoice), "sport");
  if (success) { draft = { ...session.record.teamDraft }; savedDraft = signature(normalizedDraft()); showTeam(); }
}

function colorField(slot, label) {
  const color = draft[slot];
  return `<div class="field"><label>${label}</label><details class="color-field" data-color-field="${slot}"><summary><span class="color-swatch" data-swatch="${color}"></span><span class="color-value" data-color-value="${slot}">${color}</span>${chevron}</summary><div class="color-popover"><div class="preset-grid">${PALETTE.map((value) => `<button type="button" class="preset-color" data-preset="${value}" data-slot="${slot}" data-swatch="${value}" aria-label="${label} ${value}"></button>`).join("")}</div><label class="custom-color-label">Custom color<input type="color" value="${color}" data-custom="${slot}" aria-label="Custom ${label.toLowerCase()}"></label><label class="hex-label">Hexadecimal<input type="text" value="${color}" pattern="#[A-Fa-f0-9]{6}" maxlength="7" data-hex="${slot}" aria-label="${label} hexadecimal" autocomplete="off" spellcheck="false"></label></div></details></div>`;
}

function showTeam() {
  view = "team";
  window.scrollTo?.(0, 0);
  document.body.dataset.screen = "team";
  root.innerHTML = `<div class="game-shell">${header()}<main class="team-screen"><div class="team-editor"><h1 class="screen-heading team-heading">${athleticText("CREATE YOUR TEAM")}</h1><form id="team-form" novalidate><div class="form-row names-row"><div class="field"><label for="home-city">Home city</label><input id="home-city" value="${esc(draft.homeCity)}" placeholder="Terre Haute" maxlength="48" autocomplete="off" spellcheck="false"></div><div class="field"><label for="nickname">Team nickname</label><input id="nickname" value="${esc(draft.nickname)}" placeholder="Mustangs" maxlength="32" autocomplete="off" spellcheck="false"></div></div><div class="form-row colors-row">${colorField("primaryColor", "Primary color")}${colorField("secondaryColor", "Secondary color")}</div><fieldset class="logos-field"><legend>Team logo</legend><div class="logo-grid" role="radiogroup" aria-label="Team logo">${LOGOS.map((logo) => `<button type="button" class="logo-card${draft.logoId === logo.id ? " is-selected" : ""}" data-logo="${logo.id}" role="radio" aria-checked="${draft.logoId === logo.id}" aria-label="${logo.label}" tabindex="${draft.logoId === logo.id ? "0" : "-1"}"><span aria-hidden="true"></span></button>`).join("")}</div></fieldset><p class="contrast-warning" id="contrast-warning" role="status" hidden>These colors may be difficult to read on a jersey. Try a lighter and a darker color.</p></form><button class="back-button" type="button" id="back-to-sports" data-write-control>${backArrow}<span>Back to sports</span></button></div><div class="team-preview-column"><section class="team-preview" aria-label="Live team branding preview"><div class="preview-brand"><div class="preview-logo" id="preview-logo"></div><div class="preview-name"><p id="preview-city"></p><div id="preview-nickname"></div></div></div><div class="jersey-preview" id="jersey-preview" aria-label="Jersey preview"></div></section><button type="button" class="primary-button create-submit" id="create-team" data-write-control><span>Create Team</span>${arrow}</button></div>${statusMarkup()}</main></div>`;
  for (const [id, key] of [["home-city", "homeCity"], ["nickname", "nickname"]]) {
    $(id).maxLength = key === "homeCity" ? 96 : 64;
    $(id).addEventListener("input", () => {
      draft[key] = Array.from($(id).value).slice(0, key === "homeCity" ? 48 : 32).join("");
      $(id).value = draft[key];
      changedDraft();
    });
    $(id).addEventListener("blur", () => { draft[key] = normalizeName($(id).value); $(id).value = draft[key]; changedDraft(); });
  }
  $("team-form").addEventListener("submit", (event) => { event.preventDefault(); void openConfirmation(); });
  for (const item of document.querySelectorAll("[data-preset]")) item.addEventListener("click", () => setColor(item.dataset.slot, item.dataset.preset));
  for (const input of document.querySelectorAll("[data-custom]")) input.addEventListener("input", () => setColor(input.dataset.custom, input.value));
  for (const input of document.querySelectorAll("[data-hex]")) input.addEventListener("input", () => {
    const valid = /^#[a-f0-9]{6}$/i.test(input.value);
    input.setAttribute("aria-invalid", String(!valid));
    if (valid) setColor(input.dataset.hex, input.value);
  });
  const chooseLogo = (id) => {
    draft.logoId = id;
    for (const card of document.querySelectorAll("[data-logo]")) {
      const selected = card.dataset.logo === id;
      card.classList.toggle("is-selected", selected);
      card.setAttribute("aria-checked", String(selected));
      card.tabIndex = selected ? 0 : -1;
    }
    changedDraft();
  };
  for (const card of document.querySelectorAll("[data-logo]")) {
    card.addEventListener("click", () => chooseLogo(card.dataset.logo));
    card.addEventListener("keydown", (event) => {
      if (!["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const index = LOGOS.findIndex((logo) => logo.id === card.dataset.logo);
      const step = event.key === "ArrowDown" ? 6 : event.key === "ArrowUp" ? -6 : event.key === "ArrowRight" ? 1 : -1;
      const next = event.key === "Home" ? 0 : event.key === "End" ? LOGOS.length - 1 : (index + step + LOGOS.length) % LOGOS.length;
      chooseLogo(LOGOS[next].id);
      document.querySelector(`[data-logo="${LOGOS[next].id}"]`).focus();
    });
  }
  $("back-to-sports").addEventListener("click", async () => { if (await flushDraft()) { notify(); showSports(); } });
  $("create-team").addEventListener("click", () => void openConfirmation());
  paintSwatches();
  bindRecovery();
  void paintBranding(true);
}

function setColor(slot, value) {
  if (!/^#[a-f0-9]{6}$/i.test(value) || !["primaryColor", "secondaryColor"].includes(slot)) return;
  draft[slot] = value.toUpperCase();
  document.querySelector(`[data-color-value="${slot}"]`).textContent = draft[slot];
  const details = document.querySelector(`[data-color-field="${slot}"]`);
  details.querySelector(".color-swatch").dataset.swatch = draft[slot];
  details.querySelector("[data-custom]").value = draft[slot];
  const hex = details.querySelector("[data-hex]");
  if (document.activeElement !== hex) hex.value = draft[slot];
  paintSwatches();
  changedDraft(true);
}

function paintSwatches() {
  for (const element of document.querySelectorAll("[data-swatch]")) {
    if (/^#[0-9a-f]{6}$/i.test(element.dataset.swatch)) element.style.backgroundColor = element.dataset.swatch;
  }
}

function changedDraft(repaintLogos = false) {
  clearTimeout(draftTimer);
  if (session.hasPendingSave) notify("Save not confirmed. Retry the same save or reload saved progress.", true);
  else if (needsReload) notify("Your saved progress changed elsewhere. Reload to continue.", true);
  else notify();
  void paintBranding(repaintLogos);
  if (!loggingOut && validDraft()) draftTimer = setTimeout(() => void flushDraft(), 1300);
}

function validDraft() {
  const current = normalizedDraft();
  const valid = validName(current.homeCity, 48) && validName(current.nickname, 32);
  $("home-city")?.setAttribute("aria-invalid", String(!validName(current.homeCity, 48)));
  $("nickname")?.setAttribute("aria-invalid", String(!validName(current.nickname, 32)));
  if (!valid) notify("Use letters, numbers, spaces, apostrophes, periods, hyphens, or & in team names.", true);
  return valid;
}

function isComplete() {
  const current = normalizedDraft();
  return validName(current.homeCity, 48, true) && validName(current.nickname, 32, true);
}

async function paintBranding(repaintLogos = false) {
  const revision = ++previewRevision;
  const current = { ...draft };
  const logo = await renderLogo(current.logoId, current);
  if (view !== "team" || revision !== previewRevision) return;
  $("preview-logo").innerHTML = logo;
  $("preview-city").textContent = current.homeCity || "Terre Haute";
  $("preview-nickname").innerHTML = athleticText(current.nickname || "Mustangs");
  $("jersey-preview").innerHTML = renderJersey({ ...current, sport: session.record.sport, logoSvg: logo, number: 40, nickname: current.nickname || "Mustangs" });
  $("contrast-warning").hidden = !colorsHaveLowContrast(current.primaryColor, current.secondaryColor);
  {
    const rendered = await Promise.all(LOGOS.map((item) => renderLogo(item.id, current)));
    if (view !== "team" || revision !== previewRevision) return;
    LOGOS.forEach((item, index) => {
      const target = document.querySelector(`[data-logo="${item.id}"] span`);
      if (target) target.innerHTML = rendered[index];
    });
  }
}

async function flushDraft() {
  if (draftFlush) return draftFlush;
  draftFlush = flushDraftWork();
  try { return await draftFlush; }
  finally { draftFlush = null; }
}

async function flushDraftWork() {
  clearTimeout(draftTimer);
  while (view === "team") {
    if (activeWrite) { await activeWrite; if (view !== "team") return true; }
    if (session.hasPendingSave || needsReload || !validDraft()) return false;
    const current = normalizedDraft();
    if (signature(current) === savedDraft) return true;
    const targetSignature = signature(current);
    const succeeded = await write(() => session.saveDraft(session.record.sport, current), "draft");
    if (!succeeded) return false;
    savedDraft = signature(session.record.teamDraft);
    if (signature(normalizedDraft()) === targetSignature) draft = { ...session.record.teamDraft };
  }
  return !session?.hasPendingSave;
}

async function write(operation, intent) {
  if (activeWrite || session.hasPendingSave || needsReload) return false;
  pendingIntent = intent;
  const task = (async () => {
    notify(intent === "create" ? "Creating your team…" : "Saving…");
    try { await operation(); notify(intent === "draft" ? "Progress saved" : ""); return true; }
    catch (error) { handleError(error); return false; }
  })();
  activeWrite = task;
  syncControls();
  const result = await task;
  if (activeWrite === task) activeWrite = null;
  if (!session.hasPendingSave) pendingIntent = null;
  syncControls();
  return result;
}

function handleError(error) {
  if (["FINALIZED", "ALREADY_CREATED", "CONFLICT"].includes(error.code)) {
    needsReload = true;
    notify(error.code === "CONFLICT" ? "Your saved progress changed elsewhere. Reload to continue." : "This organization is already established. Reload saved progress.", true);
  } else if (session.hasPendingSave) {
    notify("Save not confirmed. Retry the same save or reload saved progress.", true);
  } else notify(error.message || "Unable to save. Please try again.", true);
}

async function retrySave() {
  if (activeWrite || !session.hasPendingSave) return;
  const intent = pendingIntent;
  activeWrite = session.retry();
  notify("Confirming save…");
  try {
    await activeWrite;
    activeWrite = null;
    pendingIntent = null;
    if (intent === "create" || session.record.organization) { dialog.close(); adoptRecord(); showHome(); }
    else if (intent === "sport") { adoptRecord(); showTeam(); }
    else { savedDraft = signature(session.record.teamDraft); notify("Progress saved"); if (signature(normalizedDraft()) !== savedDraft) void flushDraft(); }
  } catch (error) { activeWrite = null; handleError(error); }
  syncControls();
}

async function reloadRecord() {
  if (activeWrite) return;
  clearTimeout(draftTimer);
  activeWrite = session.refresh();
  notify("Loading saved progress…");
  try { await activeWrite; activeWrite = null; dialog.close(); adoptRecord(); showSavedStage(); }
  catch (error) { activeWrite = null; handleError(error); }
  syncControls();
}

async function openConfirmation() {
  if (preparingConfirmation || loggingOut || activeWrite || session.hasPendingSave || needsReload || !isComplete()) return;
  preparingConfirmation = true;
  syncControls();
  const generation = sessionRevision;
  const gameId = session.record.gameId;
  let current;
  let logo;
  try {
    if (!await flushDraft() || generation !== sessionRevision || view !== "team") return;
    current = normalizedDraft();
    logo = await renderLogo(current.logoId, current);
  } catch {
    if (generation === sessionRevision && view === "team") notify("Team artwork could not load. Please try Create Team again.", true);
    return;
  } finally {
    preparingConfirmation = false;
    syncControls();
  }
  if (generation !== sessionRevision || view !== "team" || session.record?.gameId !== gameId) return;
  if (signature(current) !== signature(normalizedDraft())) { void openConfirmation(); return; }
  dialog.innerHTML = `<form method="dialog" class="confirmation-card"><h2>${athleticText("CREATE YOUR TEAM")}</h2><div class="confirmation-brand"><div class="confirmation-logo">${logo}</div><div><p>${esc(current.homeCity)}</p><strong>${esc(current.nickname)}</strong><span>${esc(selectedSport().label)}</span></div></div><div class="confirmation-colors"><span data-swatch="${current.primaryColor}"></span>${current.primaryColor}<span data-swatch="${current.secondaryColor}"></span>${current.secondaryColor}</div><p class="confirmation-copy">Your sport and organization will be established for the semester.</p><p id="confirmation-status" class="save-status" role="status" aria-live="polite"></p><div class="confirmation-actions"><button type="button" class="text-button" id="cancel-create">Keep editing</button><button type="button" class="primary-button" id="confirm-create">Create Team ${arrow}</button></div></form>`;
  paintSwatches();
  $("cancel-create").addEventListener("click", () => dialog.close());
  $("confirm-create").addEventListener("click", async () => {
    if (activeWrite || session.hasPendingSave) return;
    $("confirmation-status").textContent = "Creating your team…";
    const succeeded = await write(() => session.createTeam(session.record.sport, current), "create");
    if (succeeded) { dialog.close(); adoptRecord(); showHome(); }
    else {
      // Leave the failed creation pending on the main screen, where retry is available.
      dialog.close();
      notify(statusMessage, true);
    }
  });
  dialog.showModal();
  syncControls();
  $("cancel-create").focus();
}

async function showHome() {
  clearTimeout(draftTimer);
  view = "home";
  management?.dispose();
  management = createManagement({ root, session, onLogout: () => void logout() });
}

async function logout() {
  if (activeWrite || loggingOut || management?.busy) return;
  management?.dispose();
  management = null;
  loggingOut = true;
  sessionRevision += 1;
  homeRevision += 1;
  preparingConfirmation = false;
  syncControls();
  clearTimeout(draftTimer);
  let failedFlush = false;
  try { if (view === "team" && !session.hasPendingSave && !needsReload) await flushDraft(); }
  catch { failedFlush = true; }
  const unconfirmed = failedFlush || session.hasPendingSave || (view === "team" && signature(normalizedDraft()) !== savedDraft);
  session.logout();
  draft = { ...DEFAULT_BRANDING };
  sportChoice = null;
  sportFamilyChoice = null;
  divisionChoice = null;
  savedDraft = "";
  pendingIntent = null;
  needsReload = false;
  statusMessage = "";
  loggingOut = false;
  dialog.close();
  showWelcome(unconfirmed ? "Logged out. Unsaved changes were not confirmed; log in again to check saved progress." : "");
  $("access-code").focus();
}

dialog.addEventListener("cancel", (event) => { if (activeWrite) event.preventDefault(); });
window.addEventListener("beforeunload", (event) => {
  if (activeWrite || session?.hasPendingSave || (view === "team" && signature(normalizedDraft()) !== savedDraft)) {
    event.preventDefault(); event.returnValue = "";
  }
});

if (isCanonicalGameLocation(location.href)) showWelcome();
try {
  const initialized = await bootstrapGame({
    pageUrl: location.href,
    loadConfig: async () => {
      const response = await fetch(new URL("./config.json", import.meta.url), { cache: "no-store" });
      if (!response.ok) throw new Error("Missing public configuration");
      return response.json();
    },
    makeApi: createApi,
    makeSession: createSession,
  });
  if (initialized.kind === "canonical-link") showCanonicalGameLink();
  else { api = initialized.api; session = initialized.session; showWelcome(); }
} catch {
  showWelcome("The game is temporarily unavailable. Please try again later.");
}
