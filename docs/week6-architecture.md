# Week 6 — Can You Beat the Experts?

The course question is **How Much Is an Upset Worth?** The student calls an
upset before seeing the first results, then builds a ranking system and tests
it on games that have yet to be played. The official comparison uses only
forecasts saved before play.

## Access and persistence

The `gameDay` feature starts locked. It requires the effective Week 6 unlock
and all five previous completion facts, including the submitted Week 5 ballot
with evidence. A later Week 5 relock leaves eligible Game Day access intact.
A Week 6 relock limits an eligible Week 5 view to its earlier checkpoint.
A Week 3 relock withholds the detailed game logs and media. Instructor
inspection gets a separate read-only archive. View as Student follows
student gates. Reads never advance a round.

`student.league.gameDay` accepts an expected revision, request ID and a
stage-specific change. The service checks durable receipts before retrying.
For a new action it checks access, revision and saved stage. The server
chooses the round and validates the submitted lineup, pick or formula.
It commits the complete change under the shared script lock with the
segmented row image, transaction journal and receipt. A saved draft
survives logout. A stale page cannot simulate the same round again.

## Three student stages

The internal states preserve the difference between preparing a fixture,
making a decision and completing the assignment.

| Stage | Server state | Saved action |
| --- | --- | --- |
| Pick an Upset | `prepare` if the bye is pending | Play the two round 10 games once |
| Pick an Upset | `first` | Save a draft or play round 11 with one eligible upset pick and a valid lineup |
| Build Your Rankings | `lab` | Save a formula draft or lock a named system with round 12 forecasts |
| Put Your System to the Test | `second` | Save lineup changes or play round 12 using the frozen predictions |
| Completed assignment | `complete` | View finals, current rankings and the archive |

### Pick an Upset

`GameDayCore` records which Week 5 checkpoint preceded the first change.
When round 10 is pending, Team Home and Game Day show the same fixtures.
**Simulate League Games & View Matchups** commits that round. If the student
already played the night off, the matchups are ready immediately. **While you
were away** uses the two recorded finals and the pre-bye and post-bye polls.

A team is eligible if the Coaches Poll or Elo has a unique favorite and
favors its opponent. When the experts disagree either club qualifies. The
student can change the pick until **Simulate Round**. The first managed
lineup starts with the players used for games 6 and 7. Each managed round
stores the actual starters and latest confirmed Playing Time plan. Its
adjustment applies only when the starter and reserve retain those roles.

Round 11 saves both fixtures, their pregame inputs and picks, and the new
poll. The results show the personal pick alongside both finals, changes in
poll rank, Elo rank and rating, and the estimated win chance for a hypothetical
rematch. A draw gives the student no win. The rematch estimate uses the new
ratings and never enters the pregame record.

### Build Your Rankings

The Ranking Lab in [game-day.js](../site/assets/game-day.js) uses the same
[ranking calculations](../site/assets/rankings.js) as Apps Script. Sliders
update the five-team table and both actual upcoming fixtures without saving
or simulating anything. The table shows movement versus equal weights at the
same cap. Each team expands to its raw values, normalized values, contributions
and game margins. Keyboard focus remains on the active slider and movement
respects reduced motion.

**What if they played tonight?** starts with a close pairing, giving priority
to teams whose order reverses under a trial change or whose strengths differ.
Students can choose any two distinct clubs. This works on a fixed legacy
calendar even if neither upcoming pick changes. The optional round 11
retrospective uses only the saved round 10 inputs. Neither experiment changes
the schedule, official predictions, accuracy, poll or game records.

Weights are integers from 0 to 100. At least one must be positive. New trials
start with four weights of 5, each contributing 25% of the whole. Existing
drafts keep their saved values. Drafts may have a blank name. Locking requires
a fictional name of 2–40 permitted characters and a valid sport-specific cap.
The server freezes the formula, round 11 evidence and round 12 predictions.
A later lineup change cannot alter this forecast.

### Put Your System to the Test

The preview shows the two real fixtures and all three systems' locked
predictions. The student can revise the lineup and then choose **Simulate
Round**. The server scores the saved picks against the two new finals,
appends the automatic poll and archives the before and after snapshots.

`GameDayCore.complete` and `LeagueCore.completion` recognize the saved round
11 pick and results, named locked system and round 12 advance predictions
and results. A successful second simulation completes the week immediately.
There is no review acknowledgment, second ballot, new evidence choice,
reflection or accuracy requirement. A tie, matching predictions or no shared
decision can all be legitimate outcomes. The completed assignment stays
available for review while unlocked.

## Ratings and comparisons

Include `site/assets/rankings.js` before `GameDay.gs` in the combined Apps
Script source. Each snapshot uses only recorded current-season games through
its specified round. Prior seasons have aggregate records without individual
game chronology. Retain each publication number, standings, signed game
margins, schedule strength, Elo and prior ranks. The browser receives no
private votes, simulation seeds or future results.

Start each club at 1500. In round order the home expectation is
`1 / (1 + 10^((away − home)/400))`. Exchange `20 × (result − expectation)`
rating points, counting a draw as half. A bye leaves the rating unchanged.
For soccer, estimate the draw probability from earlier games with one prior
draw in five games. Limit it to twice the smaller expectation, then subtract
half the draw probability from each expectation for the outright win
estimates. Carry ratings forward at full precision. These are model estimates.

Use win percentage, signed scoring margin, strength of schedule and Elo.
[Week 5 standings](week5-architecture.md#standings-and-evidence) define
the win and schedule calculations. Clip each game margin symmetrically
before averaging. The minimum cap is one unit.

| Sport | Unit | Default cap | Maximum cap |
| --- | --- | ---: | ---: |
| Basketball | Points | 15 | 40 |
| Soccer | Goals | 2 | 6 |
| Volleyball | Sets | 2 | 3 |
| Football | Points | 21 | 49 |
| Baseball and softball | Runs | 5 | 15 |

Scale each factor from 0 to 100 using that snapshot's minimum and maximum.
A missing value or constant factor receives 50. Multiply each scaled value
by its weight divided by the sum of all weights. Sum these contributions
for the score. Equal scores share a place and skip the next rank. Comparisons
ignore floating-point noise at nine decimal places. Display rounding never
breaks ties.

A system picks the higher-ranked team. Missing or equal ranks produce no
pick. A draw contributes no scored decision. Individual accuracy counts
correct calls divided by decisive games that system picked. Head-to-head
comparisons count only decisive games all three systems picked. Report all
tied leaders or no shared decision when appropriate. Round 11 predates the
student formula and stays outside its accuracy. A system experiences an
upset only when its unique underdog wins. Opposing expert picks alone tell
us nothing about the outcome.

## Scheduling and calibration safeguards

Only new generator 4 leagues receive `seasonProfileVersion: 1`. Preserve
the profile on resets. Existing leagues retain the engine behavior, calendar
and poll rules attached to their original records. New profiles vary athlete
opportunities and the timing and spread of team form using the private seed.
The simulator still uses actual rosters, lineups and applicable Playing Time
choices. Conditions are drawn when a game is played. The student's predicted
winner, formula and ranking position never drive a game's outcome.

New profiles announce opponents through round 11. After the round 11 poll,
`SeasonCore.scheduleNext` uses the completed evidence to compare possible
round 12 pairings with contrasting strengths, close rankings or expert
disagreement. It favors changes in the favorite under alternative weights,
penalizes consecutive repeat matchups and breaks close choices with seeded
variation. The student's upcoming formula has yet to be chosen. The draw
never simulates a candidate game or examines future results.

The round 11 segment stores `fixtureOrder` once. Remapping two mirrored
rotations and exchanging rounds 12 and 22 preserves the announced schedule,
the coached round 13 assignment, all 24 games per team in 30 rounds and
balanced venues. The actual remaining calendar follows that saved draw.
An older league keeps its original published fixtures.

[Calibration measurements](week6-calibration.md) separate individual-game
upsets from rounds with at least one upset. A genuine prediction flip needs
opposite unique favorites. Test single-slider changes of 10, 20 and 25 units
alongside equal changes in effective share and alternative multi-factor
systems. Keep draw rates, sport limits and sample uncertainty visible. These
are population targets. Never retry a result, change a recorded opponent or
reward a student's prediction to meet one.

## Compatibility, later weeks and resets

[PollCore](week5-architecture.md#poll-history-and-reuse) carries the Week 5
ballot forward while simulated coaches update after each managed round and
the coached final. `carriedFrom` identifies the source edition. A genuine
historical second ballot remains a distinct submission, even if identical
to the first. Reopening a version 1 league with both managed rounds saved
recognizes completion without further action. If the round 12 edition was
never published, validate the original history first and derive the automatic
edition on a copy. The next authorized save persists it. An unfinished ballot
remains private in `legacyDraft` and stays out of the tally. Keep the original
version 1 after-game snapshot as recorded before that publication.

**My Rankings** and **Ranking comparison** retain the locked formula, current
rankings, historical inputs, official picks and accuracy. The [coached
game](week7-architecture.md) uses the published poll and unchanged formula.
Keep its history separate from the managed rounds. [Board Meeting 2](week8-architecture.md)
can compare the first vote with the poll, Elo and student formula. Preserve
earlier report banks and genuine historical votes. `SeasonNews` derives
coverage from archived inputs, finals and published changes. All five teams
currently receive a poll rank. Exits from the top three are labeled as such.

`WeekResetCore` clears dependents first. A Week 6 reset restores the exact
earlier Week 5 checkpoint and removes the managed rounds, draw, formula,
forecast archive, later poll editions and any legacy Week 6 ballot or draft.
Earlier resets cascade. Relocking or editing an earlier lineup leaves games
intact.

Future weeks must register their course, reset and completion rules, add
authorized checkpoints and follow the managed forecast and play sequence.
Keep formula versions with their effective round and reuse already locked
predictions. Update stage allowlists and version validation together. Recheck
the existing 12-segment limit of 40,000 UTF-16 units each, class journal
capacity and lock duration before extending stored history.
