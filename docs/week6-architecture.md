# Week 6 — How Much Is an Upset Worth?

## Course gates and persistence

The gameDay feature requires the effective Week 6 unlock and five completed
weeks. It starts locked. The original ballot with evidence always controls
Week 5 completion. A new ballot has its own save gate. A Week 5 relock does
not prevent voting in Week 6. A Week 6 relock projects only the earlier
Week 5 checkpoint to a student with Week 5 access. A Week 3 relock withholds
the media and detailed game logs. Instructor inspection gets a separate copy
of the archive. View as Student uses the gated student data and never plays.

The student.league.gameDay action accepts an expected revision, request ID,
and a stage-specific change. The service checks its receipt before replay,
then checks access, revision and the saved stage for new actions. Only the
server chooses a round. Its complete state is committed with the existing
script lock, segmented row image, transaction journal and activity receipt.
The last saved draft survives logout. Reads never start a round.

GameDayCore records which Week 5 checkpoint preceded the first change.
When round 10 is pending, Team Home and Game Day show the same fixtures.
**Simulate League Games & View Matchups** issues the existing prepare action once.
If Week 5 already played the round, opening Week 6 goes straight to matchups.
The collapsible recap reads the pre-bye and post-bye editions and the two
recorded finals. Each managed round shows the score and actual pregame picks
before the next decision. The coached review remains separate.
The first managed lineup starts with the starters from Games 6 and 7.
Each simulation records the Game Day starters and the latest confirmed
playing-time plan. It applies the adjustment when both roles match. The
preview lists the league fixtures and separates the student's own game
from the concurrent matchup. A later edit cannot rewrite a posted round.
The first simulation requires one team ranked lower by either system and
a valid lineup. It plays round 11 and automatically republishes the poll
with the previous student ballot. The ranking lab uses the saved round 10
inputs for its replay. Locking a named formula freezes the next forecasts
before a second lineup can be submitted. The second simulation plays round
12. A review acknowledgment opens a blank ballot. Publication with evidence
completes the assignment independently of wins or forecast accuracy.

WeekResetCore clears dependents first. A Week 6 reset restores the exact
earlier poll and removes Game Day history. Earlier resets cascade. Neither
relocking nor changing the earlier lineup regenerates games.

## Ratings and comparison

The pure shared source site/assets/rankings.js runs in both the student
module graph and the combined Apps Script source, before GameDay.gs.
The browser receives no private votes, simulation seeds or future results.
Server snapshots retain the published poll number, standings inputs, signed
per-game margins, strength of schedule, Elo and prior ranks. The only earlier
seasons available as individual results are the recorded games of the current
season. Aggregate yearly records cannot establish a chronological game order.

Start each club at 1500. In round order the home expectation is
1 / (1 + 10^((away − home)/400)). Exchange 20 × (result − expectation)
rating points, counting a draw as half. Soccer estimates the draw rate from
prior league games with one prior draw in five games. It bounds the estimate
to keep probabilities nonnegative and subtracts half from each expectation
to obtain the two outright win estimates. Ratings carry full precision.

Each factor uses a 0–100 scale between that snapshot's league minimum and
maximum. A constant or unavailable factor receives 50. The signed margin
is clipped in both directions before averaging. Caps use goals, sets, runs
or points according to sport. Dividing weighted contributions by the sum of
weights keeps the total on the same scale. Equal rankings share a place.
A system skips a game with missing or equal ranks or a drawn result. The
head-to-head winner uses only decisive games with picks from all systems.
The season archive excludes hypothetical replays.

## Extending the season

PollCore owns the ordered calendar checkpoints, modes, evidence, votes and
edition history. SeasonCore owns managed segments with each game's actual
starters, unchanged legacy engines and the original Week 3 plan when the
two players keep their roles. SeasonNews derives coverage from archived
pregame snapshots, actual finals and published changes. All five clubs
currently receive a poll rank. Exits from the top three are labeled as such.

Future weeks must register their course, reset and completion rules, add
authorized checkpoints and call the managed forecast and play sequence.
Keep formula versions with their effective round and reuse already locked
predictions. Never update an earlier entry to reflect a later poll or formula.
Update stage allowlists and version validation together. The calendar supports
30 rounds. Recheck the existing 12-segment limit of 40,000 UTF-16 units each,
class journal capacity and lock duration before extending stored history.
