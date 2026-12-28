import { escapeText as esc } from "./athletic-type.js?v=20261221-week2";

// Student-facing stat definitions. Calculations still come from the backend.
const COMMON = Object.freeze({
  workload: ["Workload", "The amount of activity in one game or match-length assessment, in the units on the horizontal axis. The slider sets a target role. Game conditions can change actual usage."],
  trainingSample: ["Observations", "The number of usable workload and performance pairs in the fit. Each has equal weight. Missed games and rates without enough opportunities are excluded."],
  regression: ["Regression line", "The straight line that minimizes the sum of squared residuals. Its slope and intercept describe the fitted relationship in these observations. A pattern alone cannot establish what caused a change."],
  slope: ["Slope", "Change in predicted performance for one more unit of workload. Divide the sum of products of both variables’ deviations from their averages by the sum of squared workload deviations. For percentages, the change is in percentage points."],
  intercept: ["Intercept", "Average performance minus slope × average workload. It gives the line’s height at zero workload, which can be outside the sample or physically meaningless."],
  predicted: ["Predicted performance", "Slope × workload + intercept. The value on the fitted line uses the same units as performance. Predictions inside the observed workload range are interpolations. Estimates beyond it are extrapolations."],
  residual: ["Residual", "Actual performance minus predicted performance. Positive means above the line, negative means below. Use the performance measure’s direction to interpret the sign. Percentage differences are in percentage points."],
  correlation: ["Pearson’s correlation coefficient (r)", "Sum the products of deviations from each average. Divide by the square root of the product of the two sums of squared deviations. Values near −1 or +1 indicate a strong linear relationship. A value near zero can miss a curve."],
  determination: ["Coefficient of determination (R²)", "The fraction of variation in performance explained by the fitted line. Subtract the sum of squared residuals divided by the sum of squared deviations from average performance from 1. With one predictor and an intercept, this equals r squared."],
  recovery: ["Recovery", "The staff’s estimate of how much the athlete can recover after this workload. It reflects the size of the role and recent activity. Individual responses vary."],
  availability: ["Availability", "The player’s participation status. A limit caps the role for that game. Forward estimates describe what may happen after the game."],
  ticketPrice: ["Ticket price", "The posted price in dollars for one admission before discounts. It applies to this home game only."],
  ticketCapacity: ["Capacity", "Seats available for paid admission. This is the most tickets the venue can sell for a home game."],
  ticketAttendance: ["Paid attendance", "Tickets sold, including all four seats in a family pack. A sellout fills every available seat. A two-game total counts admissions across both dates."],
  ticketProjection: ["Projected attendance", "Estimated tickets sold at this price and promotion, rounded to whole seats and limited by capacity. Actual attendance can vary."],
  ticketFill: ["Capacity filled", "Tickets sold divided by available seats and multiplied by 100. Higher percentages mean more of the venue is occupied."],
  ticketOpen: ["Open seats", "Available seats minus tickets sold. Zero means a sellout."],
  ticketGross: ["Gross ticket sales", "Ticket price multiplied by attendance, in dollars, before any promotional expenses or discounts."],
  ticketCost: ["Promotion cost", "Dollars deducted from gross sales. A giveaway costs a fixed amount regardless of turnout. Family Night discounts one ticket per qualifying group of four."],
  ticketNet: ["Net ticket revenue", "Gross ticket sales minus the promotion cost in dollars. Higher values leave more money for the team. Combined net revenue adds the two home dates."],
  ticketDifference: ["Difference from projection", "Actual figure minus the projection at game time, in seats or dollars. A positive number means the actual figure was higher."],
  fouls: ["Fouls", "Personal or team fouls called against a player. More fouls can limit playing time or grant the opponent a restart."],
  travels: ["Travels", "Possessions lost because a player took steps illegally."],
  doubleDribbles: ["Double dribbles", "Possessions lost when a player dribbled again after stopping."],
  charges: ["Charges", "Offensive fouls committed against an established defender."],
  shotClockViolations: ["Shot clock violations", "Possessions ending without a legal shot in time."],
  outOfBounds: ["Out of bounds", "Possessions lost when the ball went over a boundary line."],
  heldBalls: ["Held balls", "Contested balls settled by alternating possession."],
  ballHandlingErrors: ["Ball handling errors", "Points lost to illegal contacts, including double contacts and four touches."],
  netViolations: ["Net violations", "Points lost when a player touched the net during play."],
  rotationFaults: ["Rotation faults", "Service faults from an illegal rotation. Also included in service errors."],
  footFaults: ["Foot faults", "Service errors for stepping on the end line. Included in service errors."],
  serves: ["Serves", "Total attempts to start a rally, including errors."],
  ownGoals: ["Own goals", "Deflections into the player’s own goal. These count for the opposition."],
  yellowCards: ["Yellow cards", "Cautions issued by the referee. A second caution means dismissal."],
  redCards: ["Red cards", "Dismissals that leave a team short for the remainder of the game."],
  offsides: ["Offsides", "Attacks stopped for receiving the ball from an offside position."],
  corners: ["Corners", "Corner kicks taken after the defense put the ball behind its goal line."],
  blockedShots: ["Blocked shots", "Opponent shots stopped by a field player."],
  fumbles: ["Fumbles", "Times the ball carrier lost control of the ball."],
  puntReturns: ["Punt returns", "Punts run back, excluding fair catches and touchbacks."],
  puntReturnYards: ["Punt return yards", "Net yards from receiving punts to the end of each return."],
  kickReturns: ["Kick returns", "Kickoffs run back, excluding touchbacks."],
  kickReturnYards: ["Kick return yards", "Net yards gained on kickoff returns."],
  returnYards: ["Return yards", "Total yards gained running back defensive takeaways or blocked kicks."],
  defensiveTd: ["Defensive touchdowns", "Touchdowns scored by the defense, worth six points each."],
  recoveries: ["Recoveries", "Loose balls secured by a player."],
  blockedKicks: ["Blocked kicks", "Opposing kicks or punts stopped before clearing the defense."],
  safeties: ["Safeties", "Two-point scores for stopping an opponent in its own end zone."],
  defensiveTries: ["Defensive tries", "Conversions returned by the defense for two points."],
  kickoffs: ["Kickoffs", "Kicks that started a half or restarted play after a score."],
  penalties: ["Penalties", "Accepted fouls assessed against a player."],
  penaltyYards: ["Penalty yards", "Yards marked off for accepted fouls."],
  pitches: ["Pitches", "Total pitches thrown, including fouls and balls put in play."],
  wildPitches: ["Wild pitches", "Uncatchable pitches allowing a runner to advance, charged to the pitcher."],
  passedBalls: ["Passed balls", "Catchable pitches getting past the catcher and allowing advancement."],
  keyPasses: ["Key passes", "Final passes leading to a shot that did not score. Use with assists to assess chance creation."],
  clearances: ["Clearances", "Defensive actions that move the ball away from danger. Frequent clearances can also reflect pressure."],
  tacklesWon: ["Tackles won", "Tackles after which the defending team regained possession or put the ball safely out."],
  receptionErrors: ["Serve-receive errors", "Serves the passer could not handle, resulting in an ace for the opposition."],
  soloBlocks: ["Solo blocks", "Points won by a single blocker stopping the attack at the net."],
  blockAssists: ["Block assists", "Credit for a player participating in a successful block with teammates."],
  targets: ["Receiving targets", "Passes intended for this receiver, whether caught or incomplete."],
  passBlockSnaps: ["Pass-blocking snaps", "Plays on which the lineman was protecting the passer."],
  inside20: ["Punts inside the 20", "Punts that left the opponent starting inside its own 20-yard line."],
  battingStrikeouts: ["Batting strikeouts", "Plate appearances that ended in a strikeout for the batter."],
  caughtStealing: ["Caught stealing", "Times the runner was put out while trying to steal a base."],
  runnersCaught: ["Runners caught stealing", "Opponents thrown out attempting to steal against this catcher."],
  stealsAllowed: ["Stolen bases allowed", "Successful steals by opponents against this catcher."],
  errors: ["Fielding errors", "Misplays charged to the fielder on chances that could have been handled with ordinary effort."],
  putouts: ["Putouts", "Outs completed directly by this fielder, including catches, tags and force plays."],
  fieldingAssists: ["Fielding assists", "Contributions such as throws or deflections that helped another fielder record an out."],
  battersFaced: ["Batters faced", "Opposing hitters who completed a plate appearance against this pitcher."],
  wins: ["Wins", "Games won. Read the count alongside games played."],
  losses: ["Losses", "Games lost. Read the count alongside games played."],
  draws: ["Draws", "Matches that finished level. A draw earns one standings point and counts as half a win for winning percentage."],
  record: ["Team record", "Wins, losses and, in soccer, draws, in that order."],
  recentForm: ["Last five games", "Results run from oldest to newest. W means a win, L a loss and D a draw. Byes do not count."],
  scoutStrength: ["Relative strength", "A team’s highest league rank among the scouting measures. Each is a total divided by games played. Fewer errors, turnovers or scores allowed improve the rank for those measures."],
  scoutWeakness: ["Relative weakness", "A team’s lowest league rank among the scouting measures. Compare the per-game figure and rank with the opponent. A tie is possible."],
  personalCalls: ["Your calls", "Plays you personally chose and committed, including any close-game returns. Staff calls appear in the recording and do not count toward your minimum."],
  automaticCalls: ["Assistant calls", "Eligible decisions handled by the assistant coach. This excludes routine events with no coaching choice."],
  callDraw: ["Draw probability", "Estimated chance of finishing level. The forecast weights each possible outcome by its chance. The after-play estimate uses the observed result."],
  callPlay: ["Immediate event probability", "The chance that the event named for this play happens. Add the probabilities of the branches that meet that condition."],
  standingPoints: ["Standings points", "Three points for a soccer win and one for a draw. More points improve league position."],
  for: ["Scoring for", "Total scored by the team. Compare with scoring against across the same games."],
  against: ["Scoring against", "Total scored by opponents. Lower is generally better for a similar schedule."],
  winPct: ["Winning percentage", "Wins plus half the draws, divided by games played and multiplied by 100. Higher means a larger share of possible wins."],
  sos: ["Strength of schedule", "Pool opponents’ wins and half-draws and divide by their pooled games, counting once per meeting and excluding all results against this team. A higher percentage indicates a tougher schedule."],
  qow: ["Quality of wins", "Use the same pooled winning percentage as strength of schedule, counting opponents once per victory over them. A higher percentage means stronger defeated opponents. Unavailable without qualifying games."],
  margin: ["Capped margin of victory", "Subtract the opponent’s score from yours in each game and limit both wins and losses to the chosen cap. Average those differences. Higher indicates a stronger scoring margin."],
  cap: ["Margin cap", "Largest absolute score difference counted per game. A smaller cap reduces the influence of blowouts."],
  elo: ["Elo rating", "Teams start at 1,500. Add 20 times the difference between result and expectation. A win counts as 1 and a draw as ½. Higher ratings imply stronger past results adjusted for opposition."],
  eloRank: ["Elo rank", "One plus the number of teams with a higher Elo rating. No. 1 is highest. Teams with the same rating share a place."],
  expectation: ["Elo expectation", "1 ÷ (1 + 10 raised to the rating gap divided by 400). The gap is opponent minus team rating. A draw counts half."],
  poll: ["Coaches Poll rank", "The position based on points awarded by all submitted ballots. A smaller rank number is a higher place."],
  pollPoints: ["Coaches Poll points", "Each coach gives five points to the team ranked first, then four, three, two and one. Add the points from every ballot. Higher totals rank first."],
  firstPlaceVotes: ["First-place votes", "Number of ballots putting this team first. More first-place votes break a tie in poll points."],
  ballotRank: ["My ballot rank", "The team’s position on your submitted ballot. No. 1 is your first choice."],
  rankChange: ["Change in rank", "Previous place minus current place. A positive change means a move up. A dash means there is no earlier rank to compare."],
  previousElo: ["Previous Elo rating", "The team’s rating before this round. A bye leaves it unchanged."],
  eloChange: ["Change in Elo rating", "20 × (result − pregame Elo expectation). Positive values mean the team exceeded expectations. A win over a stronger opponent earns more points."],
  drawChance: ["Draw probability", "Prior league draws plus one, divided by prior matches plus five. The estimate is limited to twice the smaller Elo expectation so neither win chance falls below zero."],
  custom: ["Your team ranking system", "Teams are ranked by your weighted score, highest first. Equal scores share a place."],
  factorWeight: ["Factor weight", "The factor’s weight divided by the sum of all weights is its share of the ranking score. A weight of zero leaves it out."],
  rawFactor: ["Raw value", "This team’s figure before scaling or weighting. A dash means it is unavailable."],
  scaledFactor: ["Scaled value", "100 × (team value − league minimum) / (league maximum − league minimum). A missing value or a tie across the league gets 50."],
  factorPoints: ["Weighted points", "Scaled value × factor weight / total weight. More points raise this team’s score."],
  weightedScore: ["Weighted team score", "The sum of the weighted points across the four factors, out of 100. Higher scores rank first."],
  accuracy: ["Prediction accuracy", "Correct picks divided by scored picks, shown as a percentage. Games without a winner or a pick are excluded. Higher means more correct picks for the same sample."],
  upset: ["Upset", "A win by the lower-ranked team according to the selected system’s pregame rankings."],
  unranked: ["Not ranked", "A team with no rank for this system. The system skips games involving that team."],
  chance: ["Win probability", "Estimated chance of a win given the game information available at this point. A change from 50% to 55% is five percentage points. The estimate does not guarantee the outcome."],
  forecast: ["Conditional win probability", "Estimated win probability after this choice, weighted by the chances of its possible outcomes. Compare with the recorded outcome separately."],
  observations: ["Observations", "Games with a recorded value. Zeros count. A missed game or an undefined rate contributes no observation."],
  average: ["Average", "Add the available game values and divide by the number observed. Each game has equal weight. A pooled rate weights opportunities instead."],
  highest: ["Highest", "Largest observed game value in this sample."],
  lowest: ["Lowest", "Smallest observed game value in this sample."],
  range: ["Range", "Highest minus lowest observation. Larger ranges mean the extremes were further apart."],
  sampleSD: ["Sample standard deviation", "Take the square root of the sum of squared distances from the average divided by n − 1. Smaller means less spread. Requires two observations. For percentages, spread is in percentage points."],
  total: ["Total", "Sum of recorded counts across the selected games. Compare the number of opportunities as well."],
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
  unearnedRuns: ["Unearned runs", "Runs charged while pitching that would not have scored without defensive misplays. They are excluded from earned run average."],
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
// The pregame matrix describes a reference situation, while the results
// count the actual eligible decisions made on either side of the break.
const gamePlanMetrics = {
  basketball: {
    name:"Points per shot decision",unit:"shot decisions",total:"points",places:2,
    event:"Points through the next decision, including free throws. A turnover scores zero. A pull-up for two counts with attacks on the basket.",
    estimate:"For the starting five in a settled offense, weight each scoring outcome by its chance. A basket counts for two or three points, plus any made free throws."
  },
  football: {
    name:"Yards per play",unit:"plays",total:"yards",places:1,
    event:"Yards before penalty enforcement. Sacks lose yards. Interceptions and pre-snap flags count as zero. A scramble on a called pass stays with passes.",
    estimate:"On first and ten at our 25, weight each yardage outcome by its chance, using the usual quarterback reads."
  },
  soccer: {
    name:"Chance of reaching a runner",unit:"attacks",total:"passes through",
    event:"The first attacking pass finds a runner for a shot or a ball across goal.",
    estimate:"With both sides at full strength, add the chances of reaching a runner on the selected route."
  },
  volleyball: {
    name:"Chance of an immediate point",unit:"sets to hitters",total:"points",
    event:"The first hit scores directly, off a block or on a net fault. Bad sets and balls played back count as zero, even if we win the rally later.",
    estimate:"Add the chances of scoring on the first hit after a clean pass, averaged over rotations."
  },
  baseball: {
    name:"Chance of adding a strike",unit:"pitches",total:"strikes added",
    event:"A called or swinging strike, including a strikeout, or a foul with fewer than two strikes.",
    estimate:"Add the chances of each way to gain a strike at 0–0, averaged over the batting order with standard pitch targets."
  },
  softball: {
    name:"Chance of adding a strike",unit:"pitches",total:"strikes added",
    event:"A called or swinging strike, including a strikeout, or a foul with fewer than two strikes.",
    estimate:"For a hard pitch or changeup at 0–0, add the chances of gaining a strike, averaged over the batting order with standard pitch targets."
  }
};
export function gamePlanMetric(sport) { return gamePlanMetrics[family(sport)]; }
function definition(key, sportKey) {
  const sport = family(sportKey);
  const metric = gamePlanMetrics[sport];
  if (metric && key === "tacticEstimate") return ["Estimated " + metric.name.toLowerCase(),
    metric.estimate + " " + metric.event + " Higher favors your team. Game situations can vary."];
  if (metric && key === "tacticResult") return ["Observed " + metric.name.toLowerCase().replace("chance","share"),
    metric.event + " Divide " + metric.total + " by eligible " + metric.unit + (metric.places ? "." : " and multiply by 100.") + " Higher favors your team."];
  if (metric && key === "tacticMix") return ["Planned mix","Your assistant draws a fresh choice each time both tactics are available. A higher percentage makes that option more likely. Your own calls take priority."];
  if (metric && key === "tacticUse") return ["Actual mix","Calls of each type divided by eligible " + metric.unit + " × 100. This includes both personal and assistant decisions. More use means a more frequent choice."];
  if (metric && key === "responseMix") return ["Opponent’s response","Times the opponent used this approach divided by eligible " + metric.unit + " × 100. A higher share means we faced it more often."];
  if (metric && key === "responseEstimate") return ["Scouting estimate","Approximate chance of this opponent choosing the indicated response early in the game. It may change as the coach sees our calls."];
  if (key === "standingRank") return ["League standing", "Ranked by " + (sport === "soccer" ? "standings points" : "winning percentage") + ", then scoring difference, then team ID. No. 1 is the highest place."];
  if (key === "recent") return ["Recent results", "The team’s last three results. W means win, L means loss" + (sport === "soccer" ? " and D means draw." : ".")];
  if (key === "headToHead") return ["Head-to-head result", "The final score when these teams played each other. W means win, L means loss" + (sport === "soccer" ? " and D means draw." : ".")];
  if (key === "eloWin") return ["Pregame win probability", sport === "soccer" ? "Elo expectation minus half the estimated draw probability, shown as a percentage." : "Use the gap in pregame Elo ratings. The chance of a win is 1 / (1 + 10 raised to the opponent’s rating minus the team’s rating, divided by 400)."];
  if (sport !== "soccer") {
    if (key === "record") return ["Team record", "Wins followed by losses. Compare games played as well as wins."];
    if (key === "winPct") return ["Winning percentage", "Wins divided by games played, multiplied by 100. A higher percentage means a larger share of games won."];
    if (key === "sos") return ["Strength of schedule", "Exclude every result against this team. Pool opponents’ remaining wins and games once per meeting. Divide pooled wins by pooled games. A higher percentage indicates a tougher schedule."];
    if (key === "elo") return ["Elo rating", "Teams start at 1,500. Add 20 times the difference between result and expectation. A win counts as 1 and a loss as 0. Higher ratings imply stronger past results adjusted for opposition."];
  }
  if (sport === "soccer") {
    const field = {
      passAttempts: ["Pass attempts", "Attempts to send the ball to a teammate."],
      passCompletions: ["Passes completed", "Passes reaching a teammate. Compare with attempts to understand ball retention."],
      interceptions: ["Interceptions", "Opponent passes cut out by anticipating the path of the ball."],
      tackles: ["Tackles", "Challenges that take the ball from an opponent. Compare tackles won to see how often the team kept or cleared the ball."],
    };
    if (Object.hasOwn(field, key)) return field[key];
  }
  if (key === "receptions" && sport === "volleyball") return ["Serve receptions", "Opponent serves this player received, including reception errors."];
  if (key === "gp" && ["soccer", "volleyball"].includes(sport)) return ["Games played", "Number of matches in which the player appeared last season."];
  if (key === "assists" && sport === "soccer") return ["Assists", "Final passes credited with directly setting up a teammate’s goal."];
  if (key === "assists" && sport === "volleyball") return ["Assists", "Passes or sets that directly lead to a teammate’s kill."];
  if (key === "blocks" && sport === "volleyball") return ["Blocks", "Recorded blocks that stop an opponent’s attack at the net."];
  if (key === "steals" && ["baseball", "softball"].includes(sport)) return ["Stolen bases", "Bases advanced by stealing before the defense can record an out."];
  if (key === "era") return ["Earned run average", "Earned runs allowed per " + (sport === "softball" ? "seven" : "nine") + " innings pitched."];
  return Object.hasOwn(COMMON, key) ? COMMON[key] : null;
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

const interpretations = {
  battingAverage: "How often a batter gets a hit in an official at-bat.",
  onBase: "How often a batter reaches on a hit, walk or hit by pitch.",
  slugging: "Bases earned from hits per at-bat, giving extra weight to power.",
  ops: "Combines reaching base with hitting for power.",
  iso: "Extra bases per at-bat. Subtract batting average from slugging.",
  walkRate: "Share of batting turns that result in a walk.",
  strikeoutRate: "Share of batting turns ending on strikes.",
  whip: "Baserunners allowed by walks and hits for each inning pitched.",
  era: "Earned runs allowed over a regulation game of pitching.",
  pitchingKRate: "Share of opposing batters struck out.",
  pitchingBBRate: "Share of opposing batters issued a walk.",
  fieldingPct: "Share of fielding chances handled without a charged error. It does not measure range.",
  caughtStealingPct: "How often the catcher throws out an attempted steal.",
  stealPct: "How often a steal attempt succeeds.",
  astTo: "Scoring chances converted by teammates per lost possession.",
  efgPct: "Shooting efficiency with extra credit for a made three.",
  tsPct: "Scoring efficiency including free throws. The 0.44 free-throw weight estimates shooting possessions.",
  "saves:shotsFaced": "Share of on-target shots stopped by the goalkeeper.",
  "goals:shots": "Share of shots that produce a goal.",
  "shotsOnTarget:shots": "Share of attempts forcing a save or a goal.",
  passPct: "Share of passes reaching teammates.",
  tacklesWonPct: "Share of tackles that recover possession or put the ball safely out.",
  "hitting:attacks": "Net kills per attack. More errors than kills produces a negative value.",
  receptionErrorPct: "Share of serves received that cost a point.",
  sacksAllowedPct: "Sacks charged to this lineman for every 100 pass-blocking plays.",
  catchPct: "Share of intended passes caught.",
  yardsTarget: "Receiving production including incomplete passes.",
  inside20Pct: "Share of punts pinning opponents inside their 20.",
};
const lower = new Set(["losses","turnovers","goalsAllowed","attackErrors","serviceErrors","receptionErrors","interceptionsThrown","sacksAllowed","earnedRuns","hitsAllowed","walksAllowed","battingStrikeouts","caughtStealing","stealsAllowed","errors","pointsAllowed","era"]);
const positive = new Set(["wins","points","goals","assists","rebounds","steals","blocks","saves","kills","digs","aces","hits","hr","runs","rbi","strikeouts","runnersCaught","passTd","rushTd","receivingTd","sacks","tacklesWon","cleanSheets","interceptions"]);
const preference = down => down ? "Lower is generally better." : "Higher is generally better.";
const rateName = rate => rate.label?.split(" · ").at(-1) || rate.statistic;
export function metricLegend(rate) {
  if (!rate) return "";
  const id = rate.id.replace(/^rate:/, "");
  const meanings = {
    ops: "OPS = on-base percentage + slugging percentage. Samples are on-base chances and at-bats.",
    onBase: "OBP = (hits + walks + hit by pitch) / (at-bats + walks + hit by pitch + sacrifice flies).",
    battingAverage: "AVG = hits / at-bats.",
    slugging: "SLG = total bases from hits / at-bats.",
    iso: "ISO = slugging percentage minus batting average.",
    tsPct: "TS% = points / [2 × (field-goal attempts + 0.44 × free throws attempted)] × 100.",
    efgPct: "eFG% = (field goals made + 0.5 × threes made) / field-goal attempts × 100.",
    fieldingPct: "Fielding percentage = (putouts + assists) / (putouts + assists + errors).",
    whip: "WHIP = (walks allowed + hits allowed) × 3 / pitching outs.",
    "hitting:attacks": "Hitting percentage = (kills minus attack errors) / attacks.",
  };
  const formula = meanings[id] || (rate.kind === "total" ? rate.label + " per observed game." :
    rate.numeratorLabel + " / " + rate.opportunityLabel + (rate.multiplier === 1 ? "" : " × " + rate.multiplier) + ".");
  return formula + " " + preference(rate.lowerIsBetter);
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
    if (rateId === "ops") return total ?
      { name: "On base · total bases", description: "Last-season total: hits, walks and hit by pitch, then total bases from hits. The samples are on-base opportunities and at-bats respectively. Sort by times on base." } :
      { name: "On-base plus slugging", description: "Combines reaching base with power. (H + BB + HBP) / (AB + BB + HBP + SF) + total bases / AB. Higher is generally better. Both denominators must be positive." };
    if (total) {
      const name = rate.id === "battingAverage" ? "Hits total" : rate.id === "hitting:attacks" ? "Net kills total" : rate.id === "slugging" ? "Total bases" : rateId === "onBase" ? "Times on base" : rateId === "whip" ? "Walks + hits" :
        rateId === "iso" ? "Extra bases" : rateId === "fieldingPct" ? "Putouts + assists" :
        rateId === "efgPct" ? "Adjusted makes" : rateId.startsWith("points:") ? "Points total" :
        fullName(numeratorTerms[0]?.key, sportKey) + " total";
      return { name, description: "Last-season total: " + numerator + ". The figure below shows the recorded " + denominator + "." };
    }
    const multiplier = rate.multiplier === undefined ? 1 : rate.multiplier;
    const scale = multiplier === 1 ? "" : ", multiplied by " + multiplier + (rate.format === "percent1" ? " to show a percentage" : rateId === "strikeouts:innings" ? " (three outs per inning)" : rateId === "era" ? " (" + (family(sportKey) === "softball" ? "seven" : "nine") + " innings)" : "");
    const metricNames = { era: "Earned run average", battingAverage: "Batting average", onBase: "On-base percentage", slugging: "Slugging percentage", "hitting:attacks": "Hitting efficiency" };
    const message = interpretations[rateId] || "";
    return { name: metricNames[rateId] || rateName(rate) || rate.statistic + " per " + rate.denominatorLabel,
      description: [message, "(" + numerator + ") divided by (" + denominator + ")" + scale + ".",
        preference(rate.lowerIsBetter ?? lower.has(rateId.split(":")[0])), "Unavailable without recorded opportunities."].filter(Boolean).join(" ") };
  }
  const found = definition(column.key, sportKey);
  return found ? { name: found[0], description: found[1] + (lower.has(column.key) || positive.has(column.key) ? " " + preference(lower.has(column.key)) + " Compare similar workloads." : "") } : null;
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

// A real button gives the same term a touch target and keyboard focus.
// Labels are escaped here so a roster, club or report name stays plain text.
export function statTerm(label, key, sport, rates = [], current = false) {
  const column = typeof key === "string" ? { key } : key;
  const help = (current ? seasonStatHelp : statHelp)(column, sport, rates);
  return helpTerm(label, help);
}

export function helpTerm(label, help) {
  if (!help) return esc(label);
  return '<button type="button" class="stat-term" data-stat-term data-stat-help data-stat-info data-stat-name="' +
    esc(help.name) + '" data-stat-description="' + esc(help.description) + '" aria-label="About ' +
    esc(help.name) + '" aria-describedby="stat-tooltip">' + esc(label) + '</button>';
}

// A locked earlier week can leave only a narrow report or poll extract.
// Explain the extract using its own archived terms and direction.
export function evidenceTerm(stat, sport, rates = [], label = stat.label) {
  const key = stat.id || stat.statisticId || "";
  const rateKey = key.replace(/^rate:/, "");
  const rate = rates.find(r => r.id === rateKey);
  if (rate) return statTerm(label, "rate:" + rateKey, sport, rates, true);
  const raw = seasonStatHelp({ key }, sport);
  const description = stat.numeratorLabel ? metricLegend(stat) :
    [interpretations[rateKey], stat.formula, preference(stat.lowerIsBetter)].filter(Boolean).join(" ");
  return helpTerm(label, raw || { name: rateName({label: stat.label || label}), description });
}

export function metricNumber(stat, value, missing = "—", spread = false) {
  if (!Number.isFinite(value)) return missing;
  if (stat.format === "percent1") return value.toFixed(spread ? 2 : 1) + (spread ? " pp" : "%");
  if (stat.format === "decimal3") {
    const text = value.toFixed(3);
    return /^(?:rate:)?(?:battingAverage|onBase|slugging|ops|iso|fieldingPct)$/.test(stat.id) ? text.replace(/^0\./, ".") : text;
  }
  if (stat.format === "decimal2") return value.toFixed(2);
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 3 }).format(value);
}

// One tooltip per rendered screen. Student management and read-only instructor
// views use the same focus, hover and touch bindings, including dynamic rows.
export function bindStatHelp(root, viewport = window) {
  const host = root.querySelector("#stat-tooltip")?.parentElement || root;
  let disposed = false;
  let statHelpAnchor = null, statHelpPinned = false, statHelpCloseTimer;
  function hideStatHelp(event) {
    clearTimeout(statHelpCloseTimer);
    const tooltip = root.querySelector('#stat-tooltip');
    if (event?.type === 'scroll' && event.target === tooltip) return;
    if (tooltip) {
      if (tooltip.hidePopover && tooltip.matches(":popover-open")) tooltip.hidePopover();
      tooltip.hidden = true;
      if (tooltip.closest?.("dialog")) host.append(tooltip);
    }
    statHelpAnchor = null; statHelpPinned = false;
  }

  function showStatHelp(trigger, pinned = false) {
    clearTimeout(statHelpCloseTimer);
    if (disposed) return;
    const tooltip = root.querySelector('#stat-tooltip');
    if (!tooltip) return;
    if (!pinned && statHelpPinned && statHelpAnchor === trigger) return;
    statHelpAnchor = trigger; statHelpPinned = pinned;
    tooltip.innerHTML = '<strong>' + esc(trigger.dataset.statName) + '</strong><span>' + esc(trigger.dataset.statDescription) + '</span>';
    // A native modal occupies the top layer and makes siblings inert.
    const modal = trigger.closest?.("dialog[open]");
    if (modal && !modal.contains(tooltip)) {
      modal.append(tooltip);
      modal.addEventListener("close", hideStatHelp, { once: true });
    }
    tooltip.hidden = false;
    if (tooltip.showPopover && !tooltip.matches(":popover-open")) {
      tooltip.setAttribute("popover", "manual");
      tooltip.showPopover();
    }
    const anchor = trigger.getBoundingClientRect(), box = tooltip.getBoundingClientRect();
    const viewportWidth = viewport.innerWidth, viewportHeight = viewport.innerHeight;
    tooltip.style.left = Math.max(12, Math.min(anchor.left + anchor.width / 2 - box.width / 2, viewportWidth - box.width - 12)) + 'px';
    const top = anchor.top - box.height - 10;
    tooltip.style.top = Math.max(12, Math.min(top >= 12 ? top : anchor.bottom + 10, viewportHeight - box.height - 12)) + 'px';
  }

  function leaveStatHelp(event) {
    if (disposed || statHelpPinned) return;
    const next = event.relatedTarget, tooltip = root.querySelector('#stat-tooltip');
    if (next && (tooltip?.contains(next) || statHelpAnchor?.closest('.stat-heading')?.contains(next))) return;
    clearTimeout(statHelpCloseTimer);
    statHelpCloseTimer = setTimeout(hideStatHelp, 150);
  }

  // Dynamic broadcast panels, report previews and ranking rows can replace
  // their contents without rerendering the controller. Delegate their terms.
  function dynamicHelp(event) {
    const term = event.target.closest?.("[data-stat-term]");
    if (!term || term.dataset.helpBound || disposed) return;
    if (event.type === "click") {
      event.preventDefault();
      if (statHelpPinned && statHelpAnchor === term) hideStatHelp();
      else showStatHelp(term, true);
    } else if (event.type === "keydown") {
      if (event.key === "Escape") { event.preventDefault(); hideStatHelp(); }
    } else if (event.type === "focusout" || event.type === "mouseout") leaveStatHelp(event);
    else showStatHelp(term);
  }
  const helpEvents = ["click", "mouseover", "mouseout", "focusin", "focusout", "keydown"];
  helpEvents.forEach(event => root.addEventListener(event, dynamicHelp));
  function outsideStatHelp(event) {
    if (statHelpAnchor && !statHelpAnchor.contains(event.target) && !statHelpAnchor.closest('.stat-heading')?.contains(event.target) && !root.querySelector('#stat-tooltip')?.contains(event.target)) hideStatHelp();
  }

  root.querySelectorAll('[data-stat-help]').forEach(trigger => {
    trigger.dataset.helpBound = "true";
    trigger.addEventListener('mouseenter', () => showStatHelp(trigger));
    trigger.addEventListener('focus', () => showStatHelp(trigger));
    trigger.addEventListener('mouseleave', leaveStatHelp);
    trigger.addEventListener('blur', leaveStatHelp);
    trigger.addEventListener('keydown', event => { if (event.key === 'Escape') { hideStatHelp(); event.preventDefault(); } });
  });
  root.querySelectorAll('[data-stat-info]').forEach(button => button.addEventListener('click', () => {
    if (statHelpPinned && statHelpAnchor === button) hideStatHelp();
    else showStatHelp(button, true);
  }));
  root.querySelector('#stat-tooltip')?.addEventListener('mouseenter', () => clearTimeout(statHelpCloseTimer));
  root.querySelector('#stat-tooltip')?.addEventListener('mouseleave', leaveStatHelp);
  viewport.addEventListener('resize', hideStatHelp);
  viewport.addEventListener('scroll', hideStatHelp, true);
  viewport.addEventListener('pointerdown', outsideStatHelp);

  return () => {
    disposed = true;
    hideStatHelp();
    helpEvents.forEach(event => root.removeEventListener?.(event, dynamicHelp));
    viewport.removeEventListener('resize', hideStatHelp);
    viewport.removeEventListener('scroll', hideStatHelp, true);
    viewport.removeEventListener('pointerdown', outsideStatHelp);
  };
}

// Board exhibits use plain-language and abbreviated labels. Match those
// labels to the report's frozen rates, including on a relocked earlier week.
export function reportTerm(value, sport, context = "", rates = []) {
  const label = String(value ?? "");
  const clean = s => s.toLowerCase().replaceAll(" / ", " per ").replaceAll(" ", "");
  const name = clean(label);
  const key = Object.keys(COMMON).find(k => clean(fullName(k, sport)) === name || k.toLowerCase() === name);
  const aliases = {
    made:"fgm", makes:"fgm", shots:family(sport) === "basketball" ? "fga" : "shots",
    offensiveboards:"offensiveRebounds", defensiveboards:"defensiveRebounds", games:"gp",
    ontarget:"shotsOnTarget", faced:"shotsFaced", allowed:"goalsAllowed", serveerrors:"serviceErrors",
    attempts:"attacks", rushyards:"rushYards", carries:"rushAttempts", passyards:"passYards",
    passes:"passAttempts", picksthrown:"interceptionsThrown", rushtd:"rushTd", passtd:"passTd",
    catches:"receptions", complete:"passCompletions", completions:"passCompletions", samplesd:"sampleSD",
    yards:"receivingYards", threes:"threePm", fieldgoals:"fgm", winrate:"winPct", schedule:"sos",
    "points/25":"pollPoints", "firsts/5":"firstPlaceVotes", elowin:"eloWin",
    "cappedmarginpergame":"margin", standing:"standingRank", winestimate:"chance", rank:"custom",
    "hit%":"hitPct", "yards/carry":"rushYards", "sets":"sets", "outs":"outs"
  };
  const custom = text => helpTerm(label, {name:label,description:text});
  if (/record|w–l|^games 6–/i.test(label)) return statTerm(label,"record",sport);
  if (/^standings/i.test(label)) return statTerm(label,"standingRank",sport);
  if (/^capped margin/i.test(label)) return statTerm(label,"margin",sport);
  if (/margin|differential|running difference/i.test(label)) return custom("Our score minus the opponent’s in the units shown. A positive value favors our team. A running total adds each game’s difference in order.");
  if (/^(points|goals|runs|sets) (scored|won)$|^scored$/i.test(label)) return statTerm(label,"for",sport);
  if (/^(points|goals|runs|sets) (allowed|lost)$/i.test(label)) return statTerm(label,"against",sport);
  if (/^our vote/i.test(label)) return statTerm(label,"ballotRank",sport);
  if (/^poll( |$)/i.test(label)) return statTerm(label,"poll",sport);
  if (name === "elorank" || name === "elo" && /pregame ranks/i.test(context)) return statTerm(label,"eloRank",sport);
  if (/^elo win/i.test(label)) return statTerm(label,"eloWin",sport);
  if (/^(model|locked|trial) score$/i.test(label)) return statTerm(label,"weightedScore",sport);
  if (/^(locked|trial) rank$/i.test(label)) return statTerm(label,"custom",sport);
  if (/^(win|loss|draw)$/.test(name)) return custom("Estimated probability of this final result given the game state at the point shown. Compare alternatives at the same point in time.");
  if (/chance|immediate event|play success/i.test(label)) return custom("Estimated probability of the named event on this play. The team can still win or lose after this event.");
  if (/pitching|pitcher|pitching line|workload|mound|whip/i.test(context) && /^(hits|walks)$/.test(name)) return statTerm(label,name + "Allowed",sport);
  if (name === "errors" && family(sport) === "volleyball") return statTerm(label,"attackErrors",sport);
  if (name === "yards/carry") return custom("Rushing yards divided by carries. Compare the number of attempts. More yards per carry generally indicates more productive runs.");
  const matches = rates.filter(r => r.label.split(" · ").concat(r.label).some(a => clean(a) === name));
  const rate = matches.length === 1 ? matches[0] : matches.find(r => context.includes(r.label));
  if (rate) return statTerm(label,"rate:" + rate.id,sport,rates,true);
  if (matches.length > 1) return custom(matches.map(r => r.label + " = " + r.formula).join(". "));
  if (name === "slugging") return custom(metricLegend({id:"slugging"}));
  const stat = aliases[name] || key;
  return stat ? statTerm(label,stat,sport,[],!/last season|prior|recruit|opening day/i.test(context)) : esc(label);
}

// Both practice measures count outcomes over all recorded repetitions. An
// official game comparison has its own, possibly different, denominator.
export function practiceTerm(proposal, index) {
  const name = proposal.metrics[index], unit = proposal.unit;
  return helpTerm(name, {name, description:
    "Practice only. " + name + " divided by " + unit + ", multiplied by 100. " +
    "A higher percentage means this outcome occurred more often in the drill. " +
    (index ? "Includes only attempts that also count toward " + proposal.metrics[0] + "." : "Each attempt counts once.")});
}

export function officialPracticeTerm(metric) {
  const calculation = metric.numerator + " divided by " + metric.denominator +
    (metric.percent ? ", multiplied by 100." : ".");
  return helpTerm(metric.label, {name:metric.label, description:
    [metric.description,calculation,metric.lowerIsBetter ? "A lower rate is generally favorable." :
      "A higher rate is generally favorable."].filter(Boolean).join(" ")});
}
