import { ApiError, createApi, createSession } from "./api.js";

const $ = (id) => document.getElementById(id);
const ui = {
  status: $("status"), connection: $("connection"), check: $("check-connection"),
  login: $("login-form"), code: $("access-code"), enter: $("enter"), game: $("game"),
  gameId: $("game-id"), version: $("version"), saved: $("saved-sport"), updated: $("updated-at"),
  sport: $("sport"), save: $("save"), retry: $("retry"), refresh: $("refresh"),
  logout: $("logout"), pending: $("pending-note"),
};
let api = null;
let session = null;
let working = false;
let needsRefresh = false;

function message(text, kind = "info") {
  ui.status.textContent = text;
  ui.status.dataset.kind = kind;
}

function render({ replaceSelection = false } = {}) {
  const record = session?.record;
  ui.login.hidden = !!record;
  ui.game.hidden = !record;
  ui.check.disabled = !api || working;
  ui.enter.disabled = !api || working;
  ui.code.disabled = !api || working;
  if (!record) return;
  ui.gameId.textContent = record.gameId;
  ui.version.textContent = String(record.version);
  ui.saved.textContent = record.sport || "No sport selected";
  ui.updated.textContent = new Date(record.updatedAt).toLocaleString();
  if (replaceSelection) ui.sport.value = record.sport || "";
  const pending = session.hasPendingSave;
  ui.pending.hidden = !pending;
  ui.retry.hidden = !pending;
  ui.retry.disabled = working;
  ui.sport.disabled = working || pending || needsRefresh;
  ui.save.disabled = working || pending || needsRefresh || !ui.sport.value || ui.sport.value === record.sport;
  ui.refresh.disabled = working;
  ui.logout.disabled = working;
}

async function run(operation, { success, replaceSelection = false, write = false } = {}) {
  if (working) return;
  working = true;
  let succeeded = false;
  render();
  message(write ? "Saving to the private Google Sheet…" : "Contacting Google…");
  try {
    await operation();
    succeeded = true;
    message(success || "Request confirmed by the server.", "success");
  } catch (error) {
    if (error.code === "CONFLICT") {
      needsRefresh = true;
      message("This record changed in another session. Reload the server record before choosing and saving again.", "error");
    } else if (write && session?.hasPendingSave) {
      message("Save not confirmed. Google may already have saved it. Retry the same save, or reload to read the current server record.", "error");
    } else {
      message(error instanceof ApiError ? error.message : "The request failed. No browser-only record has been created.", "error");
    }
  } finally {
    working = false;
    render({ replaceSelection: replaceSelection && succeeded });
  }
}

ui.login.addEventListener("submit", (event) => {
  event.preventDefault();
  const code = ui.code.value.trim();
  ui.code.value = "";
  void run(() => session.login(code), {
    success: "Record retrieved from the private Google Sheet.", replaceSelection: true,
  });
});

ui.check.addEventListener("click", () => {
  void run(async () => {
    const data = await api.send(api.makeRequest("health"));
    if (data.service !== "sports-storage" || data.storageReady !== true) {
      throw new ApiError("NOT_CONFIGURED", "The backend is reachable, but private storage is not ready.");
    }
    ui.connection.textContent = "Passed: this Pages browser read a JSON response from Google.";
  }, { success: "Browser transport check passed. Next, test login and a confirmed save." });
});

ui.sport.addEventListener("change", () => render());
ui.save.addEventListener("click", () => {
  void run(() => session.save(ui.sport.value), {
    success: "Saved and confirmed by the private Google Sheet.", replaceSelection: true, write: true,
  });
});
ui.retry.addEventListener("click", () => {
  void run(() => session.retry(), {
    success: "Save confirmed by the server.", replaceSelection: true, write: true,
  });
});
ui.refresh.addEventListener("click", () => {
  void run(async () => {
    await session.refresh();
    needsRefresh = false;
  }, { success: "Latest server record loaded.", replaceSelection: true });
});
ui.logout.addEventListener("click", () => {
  const unresolved = session.hasPendingSave;
  session.logout();
  needsRefresh = false;
  ui.code.value = "";
  ui.sport.value = "";
  for (const element of [ui.gameId, ui.version, ui.saved, ui.updated]) element.textContent = "";
  render();
  message(unresolved
    ? "Logged out. The last save was not confirmed; log in again to read its actual result from Google."
    : "Logged out. Enter the same access code on another browser or device to retrieve the server record.");
  ui.code.focus();
});

window.addEventListener("beforeunload", (event) => {
  if (session?.hasPendingSave || (working && session?.record)) {
    event.preventDefault();
    event.returnValue = "";
  }
});

async function start() {
  try {
    const response = await fetch(new URL("./config.json", import.meta.url), { cache: "no-store" });
    if (!response.ok) throw new Error("Missing public configuration");
    const config = await response.json();
    api = createApi(config.apiUrl);
    session = createSession(api);
    ui.connection.textContent = "Not tested in this browser. Use Check connection first.";
    message("Enter your fictional league access code. Only server-confirmed records are displayed.");
  } catch (error) {
    ui.connection.textContent = "Backend not configured.";
    message(error instanceof ApiError ? error.message : "Could not load backend configuration.", "error");
  }
  render();
}

void start();
