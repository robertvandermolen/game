import { meeting1, selectedEvidence } from "./board-data.js?v=20261223-board";

// Only describe a destination. The assignment owns its controls, edits and saves.
const task = (page, focus, description) => ({ page, focus, description });

function recruiting(league) {
  const open = league.totalSpots - league.roster.length;
  return task("recruiting", null, `Compare recruits and fill ${open} open roster ${open === 1 ? "spot" : "spots"}.`);
}

function lineup(league) {
  const count = league.lineup?.decisions?.length || 0;
  return count === 3
    ? task("lineup", "confirm-lineup", "3 of 3 starting decisions completed. Review and confirm your lineup.")
    : task("lineup", "decision-" + count, count
      ? `Choose a starter, an alternative and a rate for decision ${count + 1} of 3.`
      : "Select three starters, each with an alternative and a supporting rate.");
}

function playingTime({ season }) {
  if (!season) return task("playing-time", "open-season", "Review your starting lineup and simulate your first five games.");
  return season.decision
    ? task("playing-time", "confirm-playing-time", "Review and confirm your playing-time decision.")
    : task("playing-time", "compare", "Compare a starter and a reserve to decide their playing time.");
}

function meetingTask(meeting, page) {
  if (!meeting?.brief) return null;
  const { bank, draft } = meeting.brief;
  const start = page === "board-report" ? "Explore your first five games and prepare Board Meeting 1." :
    "Choose evidence from your team, rankings and coached game for Board Meeting 2.";
  if (!bank && meeting.draft) return task(page, "original-draft", "Continue your original-format report or start a new edition.");
  if (!bank) return task(page, "brief-start", start);
  const missing = bank.groups.find(g => !draft?.choices[g.key]);
  return task(page, "brief-edit", missing ? "Choose evidence for " + missing.label + "." :
    !draft?.choices.fan ? "Choose a fan question to investigate." : "Rehearse your answers, then review and confirm your report.");
}
function boardReport({ boardReports }) {
  const meeting = boardReports?.meeting1;
  if (meeting?.brief) return meetingTask(meeting, "board-report");
  if (!meeting?.evidence) return null;
  const { draft, evidence } = meeting;
  const { ready } = selectedEvidence(evidence, draft?.selection || {});
  const index = meeting1.sections.findIndex(({ id }) => !ready[id] || draft?.staleSections?.includes(id));
  if (index === -1) return task("board-report", "confirm-report", "Review all three sections and confirm your board report.");
  const descriptions = {
    recruiting: "Choose evidence for a signing in your board report.",
    lineup: "Choose evidence for a starter comparison in your board report.",
    decision: "Choose evidence for your playing-time decision in the board report."
  };
  return task("board-report", "report-" + index, descriptions[meeting1.sections[index].id]);
}

function ballot({ poll }) {
  if (!poll) return task("coaches-poll", "open-poll", "Play games 6 and 7 before ranking your league.");
  const { teams, ballot } = poll;
  const ranked = ballot?.order.length || 0;
  if (ranked < teams.length) return task("coaches-poll", "rank", ranked
    ? `Finish ranking your teams. ${ranked} of ${teams.length} are on your ballot.`
    : `Rank all ${teams.length} teams on your Coaches Poll ballot.`);
  return ballot.evidence
    ? task("coaches-poll", "review-ballot", "Review and submit your Coaches Poll ballot.")
    : task("coaches-poll", "evidence", "Choose one piece of evidence for your No. 1 team.");
}

function gameDay(league) {
  const day = league.gameDay;
  if (!day || !league.poll) return null;
  const game = (focus, description) => task("game-day", focus, description);
  switch (day.stage) {
    case "prepare": return game("prepare", "Your team has a bye. The other teams play before you pick an upset.");
    case "first": return day.upsetId
      ? game("matchup", "Your upset pick is saved. Simulate the first round.")
      : game("matchup", "Review both matchups and predict one upset.");
    case "lab": return day.formula
      ? game("lock", day.formula.name ? "Review and lock in your ranking system." : "Name and lock in your ranking system.")
      : game("lab", "See the first-round finals and build your ranking system.");
    case "second": {
      const previous = day.history?.at(-1)?.starterIds;
      return previous && day.starterIds.some((id, i) => id !== previous[i])
        ? game("lineup", "Check your saved lineup and simulate the second round.")
        : game("matchup", "Review the predictions and simulate the second round.");
    }
    default: return null;
  }
}

// Extend this registry after the backend registers the new week's access and
// completion rules. A lesson can reuse another lesson's destination and steps.
function coaching({ coach }) {
  if (!coach) return null;
  const played = coach.game?.calls.length || 0;
  const minimum = coach.game?.version >= 2 ? 8 : 3;
  const copy = {
    pregame: "Scout your opponent and start the game with your lineup.",
    call: played < minimum ? `Resume the game and make coaching call ${played + 1} of ${minimum}.` :
      coach.game?.pending?.closeReturn ? "Take the next call in a close game or hand it back to your assistant." :
        "Resume coaching or let your assistant finish the game.",
    finish: "Return to Game Day and record the result.",
    review: coach.film ? "Choose a situation and schedule 30 minutes of practice in the Film Room." :
      "Choose a call to defend and a different call to reconsider."
  };
  return copy[coach.stage] ? task("coach", "coach", copy[coach.stage]) : null;
}

const assignments = {
  week1: { feature: "recruiting", resolve: recruiting },
  week2: { feature: "startingLineup", resolve: lineup },
  week3: { feature: "playingTime", resolve: playingTime },
  week4: { feature: "boardReports", resolve: boardReport },
  week5: { feature: "coachesPoll", resolve: ballot },
  week6: { feature: "gameDay", resolve: gameDay },
  week7: { feature: "coach", resolve: coaching },
  week11: { feature: "ticketOffice", resolve: ({ticketOffice}) => {
    if (!ticketOffice?.next) return null;
    const number = ticketOffice.results.length + 1;
    if (ticketOffice.next.game) return task("fixture-tickets","coach","Resume home game " + number + " of 2 and post the final.");
    return task("ticket-office","tickets","Set a price and promotion for home game " + number + " of 2.");
  } },
  week10: { feature: "gamePlan", resolve: ({gamePlan}) => {
    if (!gamePlan?.next) return null;
    const game = gamePlan.results.length + 1;
    if (gamePlan.next.stage === "break")
      return task("game-plan","game-plan","Check in with your assistant and finish game " + game + " of 2.");
    if (gamePlan.next.game) return task("fixture-plan","coach","Resume game " + game + " of 2 and post the final.");
    return task("game-plan","game-plan","Scout your opponent and set your strategy for game " + game + " of 2.");
  } },
  week9: { feature: "practiceFacility", resolve: ({practice,fixtures}) => {
    if (!practice || !fixtures) return null;
    const played = fixtures.results.length;
    if (fixtures.next?.game) return task("fixture","coach","Resume your game and post the final.");
    return task("facility","facility",practice.plan ? "Play or simulate game " + (played+1) + " of 2." :
      "Review three coaching proposals and confirm your 60-minute practice schedule.");
  } },
  week15: { feature: "offseason", resolve: ({offseason}) => {
    if (!offseason || offseason.confirmed) return null;
    const count = offseason.picks.filter(Boolean).length;
    return task("offseason","offers",count===3 ? "Review your three offers and confirm next season’s roster." :
      "Re-sign or replace three players within your signing budget. " + count + " of 3 positions filled.");
  } },
  week14: { feature: "playoffs", resolve: ({playoffs:p}) => {
    if (!p || p.stage===4) return null;
    const missing = p.picks?.filter(id=>!id).length;
    return task("playoffs","bracket",p.stage<0 ? "Finish the regular season and see who made the playoffs." :
      !missing ? "Simulate the " + ["opening round","league finals","national semifinals","national championship"][p.stage] + "." :
      p.stage ? "Replace the eliminated picks in gold before the next round." :
        "Compare teams and choose all 11 winners. You have " + missing + " left to pick.");
  } },
  week13: { feature: "trainingRoom", resolve: ({trainingRoom:room}) => {
    if (!room?.next) return null;
    const n = room.results.length + 1;
    if (room.next.game) return task("fixture-training","coach","Resume game " + n + " of 2 and post the final.");
    return task("training-room","training",room.plan ? "Play or simulate game " + n + " of 2." :
      n === 1 ? "Review three players and set their workloads in the Training Room." :
        "Compare Game 1 with your projections and set workloads for Game 2.");
  } },
  week12: { feature: "boardThird", resolve: ({ boardReports }) => {
    const brief = boardReports?.meeting3?.brief;
    if (!brief?.bank || brief.confirmed) return null;
    const choices = brief.draft?.choices || {};
    const missing = brief.bank.groups.find(g => !choices[g.key]);
    return task("board-meeting-3", "brief-edit", (!missing || missing.key === "plan") && !choices.fan ?
      "Choose a board concern." : missing?.key === "plan" ? "Choose a recommendation for the board." :
        missing ? "Choose an option for " + missing.label + "." : "Review your graphs and confirm your report.");
  } },
  week8: { feature: "boardFollowUp", resolve: league => meetingTask(league.boardReports?.meeting2, "board-meeting-2") },
};

// Older projections predate the progression block. A redacted assignment
// carries no completion fact, so keep the waiting message neutral.
function legacyProgress({ league, features = {}, weeks }) {
  const unlockedWeeks = weeks || {
    week1: features.recruiting !== false, week2: features.startingLineup === true,
    week3: features.currentSeason === true
  };
  const completedWeeks = { week1: league.complete, week2: league.lineup?.confirmed, week3: league.season?.originalDecision?.confirmed ?? league.season?.decision?.confirmed };
  const currentWeek = Object.keys(completedWeeks).find(key => !completedWeeks[key]) || null;
  return { unlockedWeeks, completedWeeks, currentWeek, availableWeeks: unlockedWeeks };
}

const weekNumber = key => /^week(?:[1-9]|1[0-6])$/.test(key) ? Number(key.slice(4)) : null;

export function nextStep(record, features = record?.features) {
  if (!record?.league || !features) return { week: null, laterWeek: null, latest: null, task: null, status: "waiting" };
  const { currentWeek, unlockedWeeks, completedWeeks, availableWeeks } = record.progression || legacyProgress(record);
  const week = weekNumber(currentWeek);
  let latest = null, laterWeek = null, destination = null;
  for (const [key, complete] of Object.entries(completedWeeks)) {
    const n = weekNumber(key);
    if (complete && n && (!latest || n > latest)) latest = n;
  }
  if (week) {
    for (const [key, open] of Object.entries(unlockedWeeks)) {
      const n = weekNumber(key);
      if (open && n > week && (!laterWeek || n < laterWeek)) laterWeek = n;
    }
    const assignment = assignments[currentWeek];
    const legacyRecruiting = !record.progression && week === 1 && features.recruiting !== false;
    if (assignment && !completedWeeks[currentWeek] && unlockedWeeks[currentWeek] && availableWeeks?.[currentWeek] &&
        (features[assignment.feature] === true || legacyRecruiting)) {
      destination = assignment.resolve(record.league);
    }
  }
  const waitingForUnlock = record.progression && unlockedWeeks[currentWeek] === false && latest === week - 1;
  const caughtUp = latest && !laterWeek && (currentWeek === null || waitingForUnlock);
  return { week, laterWeek, latest, task: destination, status: destination ? "active" : caughtUp ? "caught-up" : "waiting" };
}
