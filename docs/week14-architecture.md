# Week 14 | Can We Make the Playoffs?

The bracket challenge starts locked. It requires the Week 14 unlock and
all thirteen earlier completions, including the second Training Room final.
This week is an exception to individual game controls. A student finishes
the entire remaining schedule in one action and later simulates exactly one
tournament round per action. Students whose teams are eliminated continue
through the same four rounds.

## From the existing season to the field

[PlayoffSeason.gs](../backend/apps_script/PlayoffSeason.gs) reads the
remaining dates from the actual league schedule. The current calendar has
24 games per team over 30 rounds. The student has six games left after
Week 13. The preview shows the open fixtures and current North standings.
Only **Finish Regular Season** plays those fixtures, including other teams'
games on a student bye. Each date records its forecast before play and its
finals and poll afterward. The extra segments, poll editions and ranking
history extend the existing archives without rewriting earlier checkpoints.

North keeps the actual teams and their identities. East, South and West
each use five fictional rosters from the same sport, filled lineups and a
60-game round robin through the shared season engine. The same standings
rules select the first three teams from each league. The external qualifiers
use the remaining logos after reserving the three North qualifiers' marks.
The saved field contains all four leagues' records, placement, comparison
statistics, supporting samples, last five results and head-to-head scores.
The public team field `seed` is a place from 1 to 5. Simulation inputs and
the compact roster archive for the 12 qualifiers stay private.

Each team-game contributes one observation. Rates pool complete game totals
using the sport's denominators. For instance, volleyball counts the actual
sets in a match, OPS uses both on-base opportunities and at-bats, and ERA
uses pitching outs over nine innings for baseball or seven for softball.
A missing opportunity leaves the measure unavailable. Regular-season evidence
stays fixed throughout the tournament.

## Four independent actions

| Round | Matchups | Forecasts still open before play |
| --- | --- | --- |
| Opening round | No. 2 vs. No. 3 in each league | 11 |
| League finals | No. 1 vs. the opening winner | 7 |
| National semifinals | North vs. East and South vs. West | 3 |
| National championship | Semifinal winners | 1 |

[Shared bracket rules](../site/assets/bracket.js) process the eleven games
in dependency order. Completed slots carry the actual winners forward.
A future pick survives as long as that team can still win the matchup,
even if the opponent changes. When a forecast becomes impossible, only
its affected path clears. A replacement stays editable until the next
simulation. The server reconstructs the locks from the previous submitted
version and permanent results on every mutation.

[Playoffs.gs](../backend/apps_script/Playoffs.gs) accepts only stage-matched
changes. A simulation requires a complete bracket and captures all picks
before resolving the round. The engine receives actual participants, their
saved rosters and a bounded adjustment from regular-season performance.
Picks never enter the simulation. The sport adapters settle ties, including
extra time followed by kicks in soccer. Shootout goals stay separate from
the game score.

Each result stores the pick in force when that game began. The recap compares
those eleven picks against the original eleven, then evaluates each saved
version on just the games that were still ahead. The championship completes
Week 14 when all four submissions and eleven finals are saved and the recap
is available. Accuracy and team placement have no effect on completion.

## Recovery and access

The [save queue](../site/assets/playoff-sync.js) groups rapid picks into
one draft and lets the student continue while it saves. When browser
storage is available it retains only pending picks, the stage and revision
under the league identifier. Matching saved progress lets an interrupted
draft resume. A reset, changed stage or conflicting revision invalidates
stale picks. Access codes, credentials and records never enter this cache.

The student action uses the existing script lock, expected game revision,
request receipts, bounded cells and verified single-row journal. A round's
prediction snapshot and finals commit together. Drafts and intermediate
rounds can return a compact bracket update when permissions are unchanged.
The season finish and championship return the full authorized projection.
Reads never generate a field or advance the bracket.

The instructor and student views share [the bracket renderer](../site/assets/playoffs.js).
Instructor inspection receives the saved bracket separately after a relock.
View as Student uses only the student projection. Both views omit all write
callbacks. A [Week 14 reset](week-reset-architecture.md) removes the entire
extension and returns to the second Training Room final. Resetting any
earlier week clears the extension as well. The completed bracket satisfies
the last prerequisite for [the offseason](week15-architecture.md), which
also requires Week 15 access. Resetting Week 14 clears that dependent work.
