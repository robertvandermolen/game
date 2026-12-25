// Student-facing stat definitions. Calculations still come from the backend.
const COMMON = Object.freeze({
  snaps: ["Snaps played", "Plays in which the player participated. Offensive, defensive and specialist roles have different opportunities."],
  plateAppearances: ["Plate appearances", "Completed batting turns, including at-bats, walks, hit-by-pitches and sacrifice flies."],
  runs: ["Runs scored", "Times a player reached home plate and scored a run."],
  hitsAllowed: ["Hits allowed", "Safe hits charged to the pitcher while pitching."],
  walksAllowed: ["Walks allowed", "Batters awarded first base on balls while this pitcher was pitching."],
  pointsAllowed: ["Points allowed", "Points scored by the opposing team in the recorded game or games."],
  extraPoints: ["Extra-point kicks made", "Successful one-point kicks after touchdowns; two-point conversions are excluded."],
  extraPointAttempts: ["Extra-point kick attempts", "One-point kick attempts following touchdowns, including makes and misses."],
  offensiveRebounds: ["Offensive rebounds", "Possessions regained after a teammate’s missed field goal or free throw."],
  defensiveRebounds: ["Defensive rebounds", "Possessions gained after an opponent’s missed field goal or free throw."],
  shotsFaced: ["Shots faced on target", "Opponent shots on target faced by the goalkeeper, equal to saves plus goals allowed."],
  gp: ["Games played", "Number of games in which the player appeared last season."],
  minutes: ["Minutes played", "Total playing time recorded in minutes last season."],
  points: ["Points scored", "Total points scored from field goals and free throws."],
  rebounds: ["Rebounds", "Possessions gained after a missed field goal or free throw."],
  assists: ["Assists", "Passes credited with directly setting up a teammate’s score."],
  steals: ["Steals", "Possessions won by causing an opponent’s turnover."],
  blocks: ["Blocked shots", "Opponent field-goal attempts blocked by this player."],
  turnovers: ["Turnovers", "Possessions lost to the opposing team."],
  fgm: ["Field goals made", "Successful two-point and three-point shots; free throws are excluded."],
  fga: ["Field goals attempted", "All two-point and three-point shot attempts, including makes and misses."],
  threePm: ["Three-pointers made", "Successful shots taken from beyond the three-point line."],
  threePa: ["Three-pointers attempted", "All three-point shot attempts, including makes and misses."],
  ftm: ["Free throws made", "Successful shots from the free-throw line."],
  fta: ["Free throws attempted", "All free-throw attempts, including makes and misses."],
  goals: ["Goals scored", "Goals credited to the player last season."],
  shots: ["Shots attempted", "All attempts to score a goal, including shots off target."],
  shotsOnTarget: ["Shots on target", "Shots that score or would score without a goalkeeper’s save."],
  saves: ["Goalkeeper saves", "Shots on target stopped by the goalkeeper."],
  goalsAllowed: ["Goals allowed", "Goals conceded while the goalkeeper was playing."],
  cleanSheets: ["Clean sheets", "Matches recorded without conceding a goal."],
  sets: ["Sets played", "Number of sets in which the player participated; one match contains several sets."],
  kills: ["Kills", "Attacks that directly win a point for the attacking team."],
  attackErrors: ["Attack errors", "Attacks that lose a point through a fault, an out-of-bounds ball or an opponent’s block."],
  attacks: ["Attack attempts", "All attacking attempts, including kills, errors and attacks kept in play."],
  aces: ["Service aces", "Serves that directly win a point."],
  digs: ["Digs", "Defensive contacts that keep an opponent’s attack in play."],
  serviceErrors: ["Service errors", "Serves that directly give the opposing team a point."],
  passCompletions: ["Pass completions", "Forward passes successfully caught by an eligible teammate."],
  passAttempts: ["Pass attempts", "Recorded forward-pass attempts, including completions, incompletions and interceptions."],
  passYards: ["Passing yards", "Yardage credited to completed passes."],
  passTd: ["Passing touchdowns", "Completed passes that result in touchdowns."],
  interceptionsThrown: ["Interceptions thrown", "Passes caught by an opposing defender."],
  rushAttempts: ["Rushing attempts", "Recorded carries of the ball on running plays."],
  rushYards: ["Rushing yards", "Yardage credited to the player’s running plays."],
  rushTd: ["Rushing touchdowns", "Touchdowns scored by carrying the ball across the goal line."],
  receptions: ["Receptions", "Forward passes caught by this player."],
  receivingYards: ["Receiving yards", "Yardage credited to this player’s catches, including yards gained after the catch."],
  receivingTd: ["Receiving touchdowns", "Catches that result in touchdowns."],
  tackles: ["Tackles", "Recorded tackles credited to this defender."],
  sacks: ["Quarterback sacks", "Recorded stops of the passer behind the line of scrimmage before a pass is thrown."],
  interceptions: ["Defensive interceptions", "Opponent passes caught by this defender."],
  sacksAllowed: ["Sacks allowed", "Quarterback sacks attributed to this offensive lineman’s pass protection."],
  fgMade: ["Field goals made", "Successful field-goal kicks; extra-point kicks are excluded."],
  fgAttempts: ["Field goals attempted", "All field-goal kick attempts, including makes and misses."],
  punts: ["Punts", "Recorded punts by this player."],
  puntYards: ["Punting yards", "Total distance recorded on the player’s punts."],
  ab: ["At-bats", "Official batting chances, excluding walks, hit-by-pitches and sacrifices."],
  hits: ["Hits", "Safe hits credited to the batter, including singles, doubles, triples and home runs."],
  doubles: ["Doubles", "Hits on which the batter is credited with reaching second base."],
  triples: ["Triples", "Hits on which the batter is credited with reaching third base."],
  hr: ["Home runs", "Hits on which the batter is credited with reaching home plate."],
  rbi: ["Runs batted in", "Runs credited as driven in by the batter’s plate appearances."],
  walks: ["Walks", "Plate appearances that award the batter first base on balls."],
  hbp: ["Hit by pitch", "Plate appearances that award the batter first base after being hit by a pitch."],
  sacHits: ["Sacrifice hits", "Bunts credited with advancing a runner at the cost of a batting out."],
  sacFlies: ["Sacrifice flies", "Fly balls credited with allowing a runner to score after the catch."],
  ip: ["Innings pitched", "Pitching workload in innings. A .1 ending means one out and .2 means two outs, not decimal tenths."],
  outs: ["Pitching outs", "Outs recorded by the pitcher; three outs make one complete inning."],
  earnedRuns: ["Earned runs allowed", "Runs charged to the pitcher that would have scored without fielding errors or passed balls."],
  strikeouts: ["Pitching strikeouts", "Strikeouts credited to the pitcher against opposing batters."],
  ppg: ["Points per game", "Points scored divided by games played."],
  rpg: ["Rebounds per game", "Rebounds divided by games played."],
  apg: ["Assists per game", "Assists divided by games played."],
  minPerGame: ["Minutes per game", "Minutes played divided by games played."],
  turnoversPerGame: ["Turnovers per game", "Turnovers divided by games played."],
  fgPct: ["Field-goal percentage", "Field goals made divided by field goals attempted, multiplied by 100."],
  threePct: ["Three-point percentage", "Three-pointers made divided by three-pointers attempted, multiplied by 100."],
  ftPct: ["Free-throw percentage", "Free throws made divided by free throws attempted, multiplied by 100."],
  savePct: ["Save percentage", "Saves divided by shots faced on target (saves plus goals allowed), multiplied by 100."],
  hitPct: ["Hitting efficiency", "Kills minus attack errors, divided by attack attempts. This value can be negative."],
  avg: ["Batting average", "Hits divided by at-bats."],
  obp: ["On-base percentage", "Hits, walks and hit-by-pitches divided by at-bats, walks, hit-by-pitches and sacrifice flies."],
  slg: ["Slugging percentage", "Total bases from hits divided by at-bats. Singles count as one base, doubles two, triples three and home runs four."],
});

function family(sportKey) { return String(sportKey || "").replace(/^(mens|womens)-/, ""); }
function definition(key, sportKey) {
  const sport = family(sportKey);
  if (key === "gp" && ["soccer", "volleyball"].includes(sport)) return ["Games played", "Number of matches in which the player appeared last season."];
  if (key === "assists" && sport === "soccer") return ["Assists", "Final passes credited with directly setting up a teammate’s goal."];
  if (key === "assists" && sport === "volleyball") return ["Assists", "Passes or sets that directly lead to a teammate’s kill."];
  if (key === "blocks" && sport === "volleyball") return ["Blocks", "Recorded blocks that stop an opponent’s attack at the net."];
  if (key === "steals" && ["baseball", "softball"].includes(sport)) return ["Stolen bases", "Bases advanced by stealing before the defense can record an out."];
  if (key === "era") return ["Earned run average", "Earned runs allowed per " + (sport === "softball" ? "seven" : "nine") + " innings pitched."];
  return COMMON[key] || null;
}
function fullName(key, sportKey) { return definition(key, sportKey)?.[0] || key; }
function termsText(terms, sportKey) {
  return terms.map((term, index) => {
    const factor = term.factor ?? 1;
    return (index ? factor < 0 ? " − " : " + " : factor < 0 ? "−" : "") + (Math.abs(factor) === 1 ? "" : Math.abs(factor) + " × ") + fullName(term.key, sportKey).toLowerCase();
  }).join("");
}
function rateTerms(rate) {
  const special = {
    battingAverage: [["hits"], ["ab"]],
    onBase: [["hits", "walks", "hbp"], ["ab", "walks", "hbp", "sacFlies"]],
    slugging: [["hits", "doubles", { key: "triples", factor: 2 }, { key: "hr", factor: 3 }], ["ab"]],
    "hitting:attacks": [["kills", { key: "attackErrors", factor: -1 }], ["attacks"]],
    "saves:shotsFaced": [["saves"], ["saves", "goalsAllowed"]],
    "strikeouts:innings": [["strikeouts"], ["outs"]],
    era: [["earnedRuns"], ["outs"]],
  };
  const pair = special[rate.id] || rate.id.split(":").map(key => [key]);
  const normalize = terms => terms.map(term => typeof term === "string" ? { key: term, factor: 1 } : term);
  return [rate.numeratorTerms || normalize(pair[0] || []), rate.denominatorTerms || normalize(pair[1] || [])];
}

export function statHelp(column, sportKey, rates = []) {
  if (!column || typeof column.key !== "string") return null;
  const prefix = /^(total|rate):/.exec(column.key);
  const rateId = column.rateId || (prefix ? column.key.slice(prefix[0].length) : null);
  if (rateId) {
    const rate = rates.find(item => item.id === rateId);
    if (!rate) return null;
    const [numeratorTerms, denominatorTerms] = rateTerms(rate);
    const numerator = termsText(numeratorTerms, sportKey), denominator = termsText(denominatorTerms, sportKey);
    const total = column.mode === "totals" || !column.mode && prefix?.[1] === "total";
    if (total) {
      const name = rate.id === "battingAverage" ? "Hits total" : rate.id === "hitting:attacks" ? "Net kills total" : rate.id === "slugging" ? "Total bases" : rate.statistic + " total";
      return { name, description: "Last-season total: " + numerator + ". The figure below shows the recorded " + denominator + "." };
    }
    const multiplier = rate.multiplier === undefined ? 1 : rate.multiplier;
    const scale = multiplier === 1 ? "" : ", multiplied by " + multiplier + (rate.format === "percent1" ? " to show a percentage" : rateId === "strikeouts:innings" ? " (three outs per inning)" : rateId === "era" ? " (" + (family(sportKey) === "softball" ? "seven" : "nine") + " innings)" : "");
    const metricNames = { era: "Earned run average", battingAverage: "Batting average", onBase: "On-base percentage", slugging: "Slugging percentage", "hitting:attacks": "Hitting efficiency" };
    return { name: metricNames[rateId] || rate.statistic + " per " + rate.denominatorLabel,
      description: "(" + numerator + ") divided by (" + denominator + ")" + scale + ". Unavailable when opportunities are zero or missing." };
  }
  const found = definition(column.key, sportKey);
  return found ? { name: found[0], description: found[1] } : null;
}


// Reuse the authoritative vocabulary while identifying the current-season
// scope. Previous-season roster definitions and rate calculations stay intact.
export function seasonStatHelp(column, sportKey, rates = []) {
  const help = statHelp(column, sportKey, rates);
  if (!help) return null;
  return { name: help.name, description: help.description
    .replace(/last season/gi, 'in the recorded current-season game or games')
    .replace(/Last-season total:/g, 'Recorded current-season total:') };
}
