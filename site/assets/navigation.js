import { athleticText } from "./athletic-type.js?v=20261221-week2";

export function sectionAllowed(section, day) {
  if (!section) return true;
  switch (section) {
    case "elo": return !!day?.snapshot;
    case "comparison": return !!day?.history?.length;
    case "custom": return day?.stage === "lab" || !!day?.formula && ["second", "results", "ballot", "complete"].includes(day.stage);
    case "lineup": return ["first", "second"].includes(day?.stage);
    default: return false;
  }
}

const myTeam = [
  ["roster", "Roster"], ["lineup", "Starting Lineup"], ["season-analysis", "Performances"],
  ["playing-time", "Playing Time"], ["facility", "Practice Facility"], ["training-room", "Training Room"], ["team-stats", "Team Stats"]
];
const office = [
  ["Scouting", [
    ["recruiting", "Recruiting", "Scout prospects and fill open roster spots.", "scout"],
    ["recruiting-history", "Recruiting History", "Revisit signings, shortlists and scouting reports.", "history"]
  ]],
  ["Analytics", [
    ["playoffs", "Bracket Challenge", "Review standings, compare qualifiers and pick the national champion.", "poll"],
    ["coaches-poll", "Coaches Poll", "Compare teams, cast your ballot and see the vote.", "poll"],
    ["game-day", "Elo Rankings", "Track how each result changes team ratings.", "elo", "elo"],
    ["game-day", "Custom Rankings", "Weight the factors in your own ranking system.", "sliders", "custom"],
    ["game-day", "Ranking Comparisons", "See which systems called the most winners.", "compare", "comparison"]
  ]],
  ["Management", [
    ["offseason", "The Offseason", "Review three expiring contracts and next season’s payroll.", "team"],
    ["board-final", "Final Board Meeting", "Should We Renew Your Contract? Prepare your final exam presentation.", "report"],
    ["ticket-office", "Ticket Office", "Price two home dates and review attendance and ticket revenue.", "ticket"],
    ["board-report", "Board Reports", "Meeting 1 · First five games and roster decisions.", "report"],
    ["board-meeting-2", "Board Reports · Meeting 2", "Team development, rankings and the coached game.", "report"],
    ["board-meeting-3", "Board Reports · Meeting 3", "Team results, practice, tactics and ticket sales.", "report"]
  ]],
  ["Media", [
    ["press-row", "Press Row", "Catch up on stories from around the league.", "mic"]
  ]]
];

const paths = {
  ticket: "M2 5h20v5a2 2 0 0 0 0 4v5H2v-5a2 2 0 0 0 0-4zM15 6v2m0 3v2m0 3v2",
  home: "M3 10 12 3l9 7v11h-7v-7h-4v7H3z",
  team: "M8 3 2 6l1 6 3-1v10h12V11l3 1 1-6-6-3a4 4 0 0 1-8 0ZM10 12h4m-4 4h4",
  day: "M3 7h18v13H3zM6 7V3m12 4V3M6 12h3v4H6zm9 0h3v4h-3zM12 13h.1M12 16h.1",
  office: "M3 7h18v13H3zM8 7V4h8v3M3 11l9 3 9-3M12 13v3",
  back: "M20 12H4m6-6-6 6 6 6",
  exit: "M11 4H4v16h7m-1-8h11m-4-4 4 4-4 4",
  scout: "M17 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0Zm-2 5 6.5 6.5M12 8.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0ZM5 15c2-4 7-4 9 0",
  history: "M2.5 5v5h5M3 10a9 9 0 1 1 .7 6M12 7v5l4 2",
  poll: "M8 3h8v5c0 4-1 6-4 7-3-1-4-3-4-7zM8 5H3c0 5 2 7 6 7m7-7h5c0 5-2 7-6 7m-3 3v4m-5 2h10m-8-2h6",
  elo: "M3 21h18M5 17v-4m6 4V9m6 8v-6M3 9l6-6 5 4 6-5m-5 0h5v5",
  sliders: "M3 5h10m4 0h4M3 12h4m4 0h10M3 19h12m4 0h2M13 3h4v4h-4zM7 10h4v4H7zM15 17h4v4h-4z",
  compare: "M2 7h4c6 0 6 10 12 10h4m-4-4 4 4-4 4M2 17h4l3-2m6-7 3-1h4m-4-4 4 4-4 4",
  report: "M5 2h10l5 5v15H5zM14 2v6h6M9 17v-3m3 3v-6m3 6v-4",
  mic: "M9 9a6.5 6.5 0 1 1 6 6M3 18 10 8l6 6L6 21zm9-13 7 7",
  arrow: "M4 12h16m-6-6 6 6-6 6"
};
function icon(name) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true" class="nav-icon"><path d="${paths[name]}"/></svg>`;
}
function destination(page, section) {
  return `data-route="${page}"${section ? ' data-section="' + section + '"' : ""}`;
}
function link(page, label, active, symbol, section) {
  return `<button type="button" ${destination(page, section)}${active ? ' aria-current="page" class="is-current"' : ""}>
    ${symbol ? icon(symbol) : ""}<span>${label}</span></button>`;
}

export function renderNavigation(route, allowed, league, busy) {
  const day = league?.gameDay;
  const play = allowed("game-day");
  const planning = !!league?.gamePlan && allowed("game-plan");
  const coaching = !!league?.coach && allowed("coach");
  const games = allowed("schedule") && !!league?.season;
  const inTeam = route.page === "fixture-training" || route.page === "fixture" || myTeam.some(([page]) => route.page === page);
  const inGames = ["schedule", "opening-five", "results", "game-day", "coach", "game-plan", "fixture-plan"].includes(route.page);
  const tools = inTeam ? (league?.season ? myTeam : myTeam.filter(([page]) => page !== "season-analysis")
    .map(item => item[0] === "playing-time" ? ["playing-time", "Start Season"] : item)) : inGames ? [
    ...(planning ? [["game-plan", "Game Plan"]] : []),
    ...(coaching ? [["coach", league.coach.film ? "Film Room" : league.coach.review ? "Coaching Review" : "Coach Game"]] : []),
    ["game-day", ({ prepare: "Matchups", first: "Matchups", lab: "Ranking Lab", second: "Matchups" })[day?.stage] || "Predictions"],
    ["game-day", "Lineup", "lineup"], ["schedule", "Schedule"], ["opening-five", "Opening Five"], ["results", "Results"],
    ["game-day", "Elo", "elo"], ["game-day", "Comparisons", "comparison"]
  ] : [];
  const links = tools.filter(([key, , section]) =>
    !(route.page === "opening-five" && ["game-day", "coach"].includes(key)) && allowed(key, section) && (inTeam || key === "game-day" || key === "coach" || key === "game-plan" || games))
    .map(([page, title, section]) => link(page, title, (route.page === page || route.page === "fixture-training" && page === "training-room" || route.page === "fixture-plan" && page === "game-plan") &&
      (route.section === section || route.section === "custom" && !section && day.stage === "lab"), null, section));
  const inOffice = !inTeam && !inGames && route.page !== "home";
  if (inOffice && route.page !== "front-office" || inGames && ["elo", "custom", "comparison"].includes(route.section)) {
    links.unshift(link("front-office", "Front Office", false, "back"));
  }
  if (inGames && route.page !== "opening-five" && allowed("game-day", "custom") && day.stage !== "lab") {
    links.push(link("game-day", "My Rankings", route.section === "custom", null, "custom"));
  }
  const parent = inTeam ? "My Team" : inGames ? "Game Day" : "Front Office";
  const secondary = links.length ? `<nav class="section-nav" aria-label="${parent} tools">${links.join("")}</nav>` : "";
  return `<header class="management-header">
    <div class="management-brand"><span>${athleticText("SM 400", { stretch: true })}</span><strong>SPORTS ANALYTICS</strong></div>
    <nav aria-label="Team navigation">
      ${link("home", "Team Home", route.page === "home", "home")}
      ${link("roster", "My Team", inTeam, "team")}
      ${planning || coaching || play || games ? link(planning ? "game-plan" : coaching ? "coach" : play ? "game-day" : "schedule", "Game Day", inGames, "day") : ""}
      ${link("front-office", "Front Office", inOffice, "office")}
    </nav>
    <button type="button" class="management-logout" data-logout${busy ? " disabled" : ""}>${icon("exit")}Log Out</button>
  </header>${secondary}`;
}

export function renderFrontOffice(allowed, league, task, canStart = false) {
  const groups = office.map(([name, tools]) => {
    const tiles = tools.filter(([page, , , , section]) => allowed(page, section) && (page !== "press-row" || league?.season))
      .map(([page, label, copy, symbol, section]) => {
        const next = task?.page === page && (!section || section === "custom" && league.gameDay.stage === "lab");
        if (section === "custom" && league.gameDay.stage !== "lab") copy = "Review your locked formula and team rankings.";
        if (page === "ticket-office" && league?.ticketOffice?.summary) copy = "Compare ticket sales and replay recorded home games.";
        if (page === "board-final" && league?.boardReports?.meeting4?.brief?.confirmed) label = "✓ View Final Board Report";
        const week = page === "board-report" ? 4 : page === "board-meeting-2" ? 8 : page === "board-meeting-3" ? 12 : null;
        const report = week && league?.boardReports?.["meeting" + week / 4];
        const start = week !== 12 && canStart && report?.brief && !report.brief.bank && !report.confirmed && !report.draft;
        if (report?.brief) {
          label = report.confirmed || report.brief.confirmed ? "✓ View Board Report" :
            report.brief.bank || report.draft ? "Continue Week " + week + " Report" :
            start ? "Start Week " + week + " Report" : label;
          copy = "Week " + week + " · " + copy;
        }
        return `<button type="button" class="office-tile" ${destination(page, section)}${start ? ' data-bm-start' : ''}>
          <span class="office-emblem">${icon(symbol)}</span>
          <span class="office-label"><strong>${label}</strong><span>${copy}</span>
            ${next ? '<small class="office-action">Action needed</small>' : ""}
          </span>${icon("arrow")}</button>`;
      });
    if (!tiles.length) return "";
    return `<section class="office-group${tiles.length > 1 ? " office-wide" : ""}"><h3>${name}</h3>
      <div class="office-grid">${tiles.join("")}</div></section>`;
  }).join("");
  return `<main class="management-main front-office"><h2>Front Office</h2>
    <div class="office-groups">${groups || '<section class="management-panel office-wide"><p>Your tools will appear here as they open.</p><button type="button" class="text-button" data-route="roster">View roster →</button></section>'}</div></main>`;
}
