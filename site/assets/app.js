import { createApi, createSession, DEFAULT_BRANDING } from "./api.js?v=20261226-practice2";
import { SPORTS, LOGOS, sportFamily, sportLabel } from "./catalog.js?v=20261221-week2";
import { renderLogo, renderSportIcon } from "./branding.js?v=20261221-week2";
import { renderJersey } from "./jerseys.js?v=20261221-week2";
import { athleticText, escapeText as esc } from "./athletic-type.js?v=20261221-week2";
import { stageForRecord, normalizeTeamName, validTeamName } from "./progression.js?v=20261221-week2";
import { workingButton } from "./working.js?v=20261223-progress";
import { createManagement } from "./management.js?v=20261226-practice2";
import { LIVE_GAME_URL, isCanonicalGameLocation, bootstrapGame } from "./deployment.js?v=20261221-week2";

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
let activeWrite = null;
let pendingIntent = null;
let needsReload = false;
let previewRevision = 0;
let mascotArtwork, teamPreview;
let sportRevision = 0;
let homeRevision = 0;
let sessionRevision = 0;
let preparingConfirmation = false;
let loggingOut = false;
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
const hasUnsavedTeamSetup = () => !!session?.record && !session.record.organization && signature(normalizedDraft()) !== savedDraft;
const validName = validTeamName;

function notify(message = "", error = false) {
  statusMessage = message;
  statusError = error;
  const status = dialog.open ? $("confirmation-status") : $("save-status");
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
  const loading = !api && !message;
  teamPreview = null;
  view = "welcome";
  window.scrollTo?.(0, 0);
  document.body.dataset.screen = "welcome";
  root.innerHTML = `<main class="welcome-screen"><div class="welcome-panel"><h1 class="welcome-title" aria-label="Sports Analytics, SM 400">${athleticText("SPORTS", { className: "welcome-sports", stretch: true })}${athleticText("ANALYTICS", { className: "welcome-analytics", stretch: true })}<span class="welcome-course"><span></span>${athleticText("SM 400", { className: "welcome-course-text", stretch: true })}<span></span></span></h1><form id="login-form" class="welcome-form" autocomplete="off"><label for="access-code" class="sr-only">Access code</label><input id="access-code" type="password" placeholder="Access code" autocomplete="one-time-code" autocapitalize="off" spellcheck="false" required><button class="primary-button enter-button${loading ? " is-working" : ""}" type="submit" id="enter-game" aria-busy="${loading}">${loading ? "Loading…" : "<span>Enter Game</span>" + arrow}</button><p class="login-feedback" id="login-feedback" role="status" aria-live="polite">${esc(message)}</p></form></div></main>`;
  $("login-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = $("enter-game"), input = $("access-code"), feedback = $("login-feedback");
    if (!session || session.busy || button.disabled) return;
    const restore = workingButton(button, "Signing in…");
    input.disabled = true;
    feedback.textContent = "Loading your game. This may take a few seconds.";
    try {
      await session.login(input.value);
    } catch (error) {
      feedback.textContent = error.code === "AUTH" ? "Access code not recognized. Please try again." : "Unable to connect. Please try again.";
      input.disabled = false;
      input.focus();
      return;
    } finally {
      restore();
    }
    input.value = "";
    adoptRecord();
    showSavedStage();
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
  teamPreview = null;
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
  // Overlap the single artwork request with the sport save.
  void loadMascotArtwork();
  if (session.record.sport === sportChoice) { notify(); showTeam(); return; }
  const keepDraft = { ...draft }, keepEdits = hasUnsavedTeamSetup();
  const success = await write(() => session.save(sportChoice), "sport");
  if (success) { draft = keepEdits ? keepDraft : { ...session.record.teamDraft }; savedDraft = signature(session.record.teamDraft); showTeam(); }
}

function colorField(slot, label) {
  const color = draft[slot];
  return `<div class="field"><label>${label}</label><details class="color-field" data-color-field="${slot}"><summary><span class="color-swatch" data-swatch="${color}"></span><span class="color-value" data-color-value="${slot}">${color}</span>${chevron}</summary><div class="color-popover"><div class="preset-grid">${PALETTE.map((value) => `<button type="button" class="preset-color" data-preset="${value}" data-slot="${slot}" data-swatch="${value}" aria-label="${label} ${value}"></button>`).join("")}</div><label class="custom-color-label">Custom color<input type="color" value="${color}" data-custom="${slot}" aria-label="Custom ${label.toLowerCase()}"></label><label class="hex-label">Hexadecimal<input type="text" value="${color}" pattern="#[A-Fa-f0-9]{6}" maxlength="7" data-hex="${slot}" aria-label="${label} hexadecimal" autocomplete="off" spellcheck="false"></label></div></details></div>`;
}

function showTeam() {
  view = "team";
  window.scrollTo?.(0, 0);
  document.body.dataset.screen = "team";
  root.innerHTML = `<div class="game-shell">${header()}<main class="team-screen"><div class="team-editor"><h1 class="screen-heading team-heading">${athleticText("CREATE YOUR TEAM")}</h1><form id="team-form" novalidate><div class="form-row names-row"><div class="field"><label for="home-city">Home city</label><input id="home-city" value="${esc(draft.homeCity)}" placeholder="Terre Haute" maxlength="48" autocomplete="off" spellcheck="false"></div><div class="field"><label for="nickname">Team nickname</label><input id="nickname" value="${esc(draft.nickname)}" placeholder="Mustangs" maxlength="32" autocomplete="off" spellcheck="false"></div></div><div class="form-row colors-row">${colorField("primaryColor", "Primary color")}${colorField("secondaryColor", "Secondary color")}</div><fieldset class="logos-field"><legend>Team logo</legend><div class="logo-grid" role="radiogroup" aria-label="Team logo">${LOGOS.map((logo) => `<button type="button" class="logo-card${draft.logoId === logo.id ? " is-selected" : ""}" data-logo="${logo.id}" role="radio" aria-checked="${draft.logoId === logo.id}" aria-label="${logo.label}" tabindex="${draft.logoId === logo.id ? "0" : "-1"}"><span aria-hidden="true"></span></button>`).join("")}</div></fieldset></form></div>
    <section class="team-preview" aria-label="Live team branding preview"><div class="preview-brand"><div class="preview-logo" id="preview-logo"></div><div class="preview-name"><p id="preview-city"></p><div id="preview-nickname"></div></div></div><div class="uniform-preview"><canvas id="mascot-preview" role="img" hidden></canvas><div class="jersey-preview" id="jersey-preview" hidden></div><span id="preview-loading" role="status"><span class="work-spinner" aria-hidden="true"></span>Loading preview…</span></div></section>
    <button class="back-button" type="button" id="back-to-sports" data-write-control>${backArrow}<span>Back to sports</span></button>
    <button type="button" class="primary-button create-submit" id="create-team" data-write-control><span>Create Team</span>${arrow}</button>${statusMarkup()}</main></div>`;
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
  $("back-to-sports").addEventListener("click", () => { notify(); showSports(); });
  $("create-team").addEventListener("click", () => void openConfirmation());
  paintSwatches();
  bindRecovery();
  startTeamPreview();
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
  changedDraft();
}

function paintSwatches() {
  for (const element of document.querySelectorAll("[data-swatch]")) {
    if (/^#[0-9a-f]{6}$/i.test(element.dataset.swatch)) element.style.backgroundColor = element.dataset.swatch;
  }
}

function changedDraft() {
  if (session.hasPendingSave) notify("Save not confirmed. Retry the same save or reload saved progress.", true);
  else if (needsReload) notify("Your saved progress changed elsewhere. Reload to continue.", true);
  else notify("Preview only. Save your choices by confirming Create Team.");
  void paintBranding();
  validDraft();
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

function loadMascotArtwork() {
  if (!window.Image?.prototype.decode || !window.Path2D) return Promise.resolve(null);
  if (!mascotArtwork) {
    const atlas = new Image();
    atlas.src = "./assets/images/mascot-heads.png?v=20261225-mascots";
    mascotArtwork = Promise.all([import("./mascot.js?v=20261225-mascots"), atlas.decode()])
      .then(([module]) => ({ ...module, atlas }))
      .catch(() => { mascotArtwork = null; return null; });
  }
  return mascotArtwork;
}

function startTeamPreview() {
  const canvas = $("mascot-preview");
  const preview = { canvas, loading: true };
  teamPreview = preview;
  const fallback = () => {
    if (teamPreview !== preview) return;
    preview.update = null;
    preview.loading = false;
    void paintBranding();
  };
  loadMascotArtwork().then(art => {
    if (teamPreview !== preview) return;
    if (!art) return fallback();
    preview.update = art.mountMascot(canvas, art.atlas, fallback);
    preview.colors = art.previewColors;
    preview.loading = false;
    void paintBranding();
  }).catch(fallback);
  void paintBranding();
}

async function paintBranding() {
  const revision = ++previewRevision;
  const preview = teamPreview;
  if (!preview) return;
  const current = { ...draft };
  const nickname = normalizeName(current.nickname) || "Mustangs";
  const city = normalizeName(current.homeCity) || "Terre Haute";
  $("preview-city").textContent = city;
  $("preview-nickname").textContent = nickname;
  $("preview-city").classList.toggle("long", Array.from(city).length > 19);
  $("preview-nickname").classList.toggle("long", Array.from(nickname).length > 11);
  $("preview-nickname").classList.toggle("very-long", Array.from(nickname).length > 20);
  const colors = preview.colors ? preview.colors(current) : current;
  const palette = colors.primaryColor + colors.secondaryColor;
  // Share in-flight logo work with subsequent keystrokes and logo selections.
  if (preview.palette !== palette) {
    preview.palette = palette;
    preview.grid = Promise.all(LOGOS.map(item => renderLogo(item.id, colors).catch(() => "")));
  }
  const rendered = await preview.grid;
  if (view !== "team" || revision !== previewRevision || teamPreview !== preview) return;
  if (preview.painted !== palette) {
    LOGOS.forEach((item, index) => {
      document.querySelector(`[data-logo="${item.id}"] span`).innerHTML = rendered[index] || esc(item.label);
    });
    preview.painted = palette;
    if (rendered.includes("")) preview.palette = preview.painted = null;
  }
  const index = LOGOS.findIndex(item => item.id === current.logoId);
  const logo = rendered[index];
  if (preview.logo !== logo) {
    $("preview-logo").innerHTML = logo;
    preview.logo = logo;
    preview.logoPaths = Array.from($("preview-logo").querySelectorAll("path"), path => ({
      d: path.getAttribute("d"), fill: path.getAttribute("fill"),
    }));
  }
  if (preview.loading) return;
  const sport = session.record.sport;
  const canvas = preview.canvas;
  if (preview.update) {
    canvas.closest(".team-preview").style.setProperty("--kit-light", current.secondaryColor + "33");
    canvas.setAttribute("aria-label", `${LOGOS[index].label} mascot wearing the ${nickname} ${sportLabel(sport)} uniform, number 40`);
    preview.update({ ...current, nickname, sport, logoPaths: preview.logoPaths });
    if (!preview.update) return;
  } else {
    $("jersey-preview").innerHTML = renderJersey({ ...current, sport, logoSvg: logo, number: 40, nickname });
  }
  $("preview-loading").hidden = true;
  canvas.hidden = !preview.update;
  $("jersey-preview").hidden = !!preview.update;
}

// Use the initiating button and the visible screen's live region together.
// Keep an uncertain save separate from the request that is currently in flight.
const setupActions = {
  sport: ["continue", "Saving…", "Saving your sport selection…"],
  create: ["confirm-create", "Creating…", "Creating your team. This may take a few seconds."],
  retry: ["retry-save", "Retrying…", "Checking your previous save…"],
  reload: ["reload-record", "Reloading…", "Loading saved progress…"],
};

async function write(operation, intent) {
  if (activeWrite) return false;
  if (intent !== "retry" && intent !== "reload") {
    if (session.hasPendingSave || needsReload) return false;
    pendingIntent = intent;
  }
  const [id, label, message] = setupActions[intent];
  const restore = workingButton($(id), label);
  activeWrite = intent;
  notify(message);
  try {
    await operation();
    notify();
    return true;
  } catch (error) {
    handleError(error);
    return false;
  } finally {
    activeWrite = null;
    if (!session.hasPendingSave) pendingIntent = null;
    restore();
    syncControls();
  }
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
  if (!await write(() => session.retry(), "retry")) return;
  if (intent === "create" || session.record.organization) { dialog.close(); adoptRecord(); showHome(); }
  else if (intent === "sport") { adoptRecord(); showTeam(); }
  else { savedDraft = signature(session.record.teamDraft); notify("Progress saved"); }
}

async function reloadRecord() {
  if (!await write(() => session.refresh(), "reload")) return;
  dialog.close();
  adoptRecord();
  showSavedStage();
}

async function openConfirmation() {
  if (preparingConfirmation || loggingOut || activeWrite || session.hasPendingSave || needsReload || !isComplete()) return;
  const restore = workingButton($("create-team"), "Preparing…");
  preparingConfirmation = true;
  notify("Preparing your team preview…");
  const generation = sessionRevision;
  const gameId = session.record.gameId;
  let current;
  let logo;
  try {
    if (generation !== sessionRevision || view !== "team") return;
    current = normalizedDraft();
    logo = await renderLogo(current.logoId, current);
  } catch {
    if (generation === sessionRevision && view === "team") notify("Team artwork could not load. Please try Create Team again.", true);
    return;
  } finally {
    restore();
    if (generation === sessionRevision) {
      preparingConfirmation = false;
      syncControls();
    }
  }
  if (generation !== sessionRevision || view !== "team" || session.record?.gameId !== gameId) return;
  if (signature(current) !== signature(normalizedDraft())) { void openConfirmation(); return; }
  notify();
  dialog.innerHTML = `<form method="dialog" class="confirmation-card"><h2>${athleticText("CREATE YOUR TEAM")}</h2><div class="confirmation-brand"><div class="confirmation-logo">${logo}</div><div><p>${esc(current.homeCity)}</p><strong>${esc(current.nickname)}</strong><span>${esc(selectedSport().label)}</span></div></div><div class="confirmation-colors"><span data-swatch="${current.primaryColor}"></span>${current.primaryColor}<span data-swatch="${current.secondaryColor}"></span>${current.secondaryColor}</div><p class="confirmation-copy">Your sport and organization will be established for the semester.</p><p id="confirmation-status" class="save-status" role="status" aria-live="polite"></p><div class="confirmation-actions"><button type="button" class="text-button" id="cancel-create">Keep editing</button><button type="button" class="primary-button" id="confirm-create">Create Team ${arrow}</button></div></form>`;
  paintSwatches();
  $("cancel-create").addEventListener("click", () => dialog.close());
  $("confirm-create").addEventListener("click", async () => {
    if (activeWrite || session.hasPendingSave) return;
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
  teamPreview = null;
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
  const unconfirmed = session.hasPendingSave, unsavedSetup = hasUnsavedTeamSetup();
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
  showWelcome(unconfirmed ? "Logged out. A save was not confirmed; log in again to check saved progress." : unsavedSetup ? "Logged out. Team setup changes were not saved because Create Team was not confirmed." : "");
  $("access-code").focus();
}

dialog.addEventListener("cancel", (event) => { if (activeWrite) event.preventDefault(); });
window.addEventListener("beforeunload", (event) => {
  if (activeWrite || session?.hasPendingSave || hasUnsavedTeamSetup()) {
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
