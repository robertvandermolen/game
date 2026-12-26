# Week 5 — Who’s Number One?

## Gates and saved work

The existing anonymous league is the entire electorate. The Week 5 feature
`coachesPoll` starts locked. `SportsStorage.weekRules` requires the effective
unlock plus four completion facts, including the confirmed first Board Report.
A report revision leaves the existing confirmation intact. Students see the
earliest available assignment and can return to the poll after submission.

Opening or completing Week 5 leaves Playing Time editable whenever Week 3
access permits it. Drafts keep the last confirmed plan in effect. Future
confirmations preserve the assignment evidence, completed games and published
reports. The shared lock and game revision protect the management choices
reviewed before a simulation from concurrent changes.

Opening Coaches Poll shows a preview. Only **Simulate 2 Games** triggers
`student.league.pollAdvance` for the opening checkpoint. Continue, direct links,
browser history, login and instructor inspection cannot start those games. The first standings view pairs both saved results with the updated
record, schedule strength and the two players' recorded performances. The ballot
opens on request. The optional night off requires an explicit student action
after submission. The server rejects arbitrary round numbers.
A ballot request contains an ordered list of team IDs, an evidence ID or null
and a confirmation flag. Drafts can be partial. The server checks unique
league membership, resolves evidence from that checkpoint and ties it to the
first team. Only a full confirmation publishes the first edition.

`LeagueCore.completion` checks the original submitted ballot and its evidence.
The night off, both managed rounds and the coached final update the simulated
coaches' votes automatically. The student keeps the standing vote. A Week 5
reset removes the extension,
drafts and editions in `league.poll`. Weeks 1–4 cascade through that handler.
The opening season, reports and team survive a Week 5 reset. Instructor
inspection can read locked archives. View as Student receives only the gated
student record and never invokes advancement.

## Calendar and observations

The original five-team league had eight games per team in ten rounds.
The opening five student games end in round 7. `SeasonCore.calendar(1)`
retains rounds 1–9, extends the calendar to six rotations and exchanges
the unplayed rounds 10 and 11. The student now has a bye in round 10.
Each team plays 24 games in 30 rounds, leaving 17 student games after Week 5.
Four league games in rounds 8–9 include the student's games 6 and 7. Two
other games in round 10 leave the student idle. Legacy schedules list all 30
rounds from the start. New seasons publish opponents through round 11 first.
The round 11 save fixes the remaining fixtures, retaining round 13 for the
coached game, 24 games per team and equal home and away opportunities. The
calendar contains no future scores.

Games 6 and 7 use the latest confirmed Week 2 lineup and playing-time plan.
Each new opening segment stores those starters and the confirmed adjustment
and statistic. If the two players no longer fill their original roles, their
usage adjustment pauses for those games. The preview and impact report indicate
whether the plan applies. Older segments without explicit starters retain their
original opening lineup. Later
coaching edits cannot change recorded performances. Results, team totals and
media combine the recorded segments. Week 3 analysis and Board Meeting 1 use
the original five observations. Relocking Week 3 removes detailed results
tools, box scores and media. The unlocked poll retains its schedule,
comparisons and bounded role observations.

## Standings and evidence

Soccer awards three points for a win and one for a draw. Other standings
use winning percentage. Score differential (goals, runs, sets or points),
then team ID, resolve ties. Winning percentage uses wins plus half the
draws divided by games. Missing denominators display as unavailable.
Overall and recent records use a colon before the calculation, including
draws, for example `4–2–1: (4 + ½ × 1) ÷ 7 = 64.3%`. When validating older
ballots, the server accepts the original centered dot in that position only.
The poll, instructor views and report preparation format the recorded numbers
without recomputing them from later results or editing an archived submission.

For strength of schedule, remove **all** direct meetings from each opponent's
record. Count the adjusted wins, draws and games once per meeting. Sum each
column, then divide pooled wins plus half the pooled draws by pooled games.
Quality of wins uses the same adjusted records once per win over the opponent.
A split series counts twice for strength of schedule and once for quality of
wins. Details show the excluded games and remaining opportunities.

After an equal number of meetings with every opponent, each game between
opponents contributes one win-equivalent and two appearances at equal weight.
Strength of schedule would be .500 for everyone. Publishing during a partial
rotation allows genuine variation. Equal values and unchanged rankings are valid.

## Poll history and reuse

`PollCore` derives four distinct coaching emphases deterministically per
league. Each coach compares teams in pairs on record, schedule, quality of
wins, head-to-head results and recent form. New season profiles also use
average scoring differential. Three coaches emphasize schedule, quality of
wins and margin. The fourth priority varies among the remaining criteria. Earlier
leagues retain their original coach priorities. Pairwise wins, tied comparisons
and standings resolve cycles. Missing comparisons are neutral. Each of five
ballots awards 5, 4, 3, 2 and 1 points. Ties break by first-place votes,
then counts at each subsequent rank and finally team ID. Movement equals
previous rank minus current rank. Simulated votes and weights remain private.

Append future calendar checkpoints in `PollCore.CHECKPOINTS`. Use `vote` to
open a new ballot, `automatic` to carry forward the last ballot and repoll
other coaches, or `hold` to play without publishing. Register each week's
access, mutation, completion and reset rules separately. Extend the public
checkpoint allowlist and interface only for authorized dates. Future reports
can read earlier editions by number, including preserved evidence, standings
order and rankings. `SeasonNews.pollEdition` derives coverage with stable IDs.

The private poll schema distinguishes the old round 12 voting checkpoint
(version 1) from automatic publication (version 2). The API keeps version 1
and marks carried entries with `carriedFrom`, the number of the edition in
which the student actually voted. An unchanged second submission from a
version 1 account is still a separate submission.

For a version 1 league with both finals recorded and no round 12 publication,
`LeagueCore.validate` first checks the original history, then derives that
missing automatic edition on a copy using the recorded results and the
confirmed Week 5 ballot. The next authorized game save persists the copy
through the existing transaction. An unsubmitted second draft stays in
private `poll.legacyDraft` and never enters the tally. No existing edition,
forecast, game, timestamp, receipt or report is rewritten on read.

## Persistence

API and save schema remain at versions 1 and 3. Small legacy records still
use the original four cells. A poll or oversized save uses a
`sm400-segments-v1` manifest in column D. It records offset, count, length
and a checksum bound to the game ID. Up to 12 ordered, prefixed segments of
at most 40,000 UTF-16 units occupy the same row after retained private
columns. Splits keep surrogate pairs together. No bulk conversion is needed.
Reads check order, bounds, length and checksum before parsing.

Under the shared script lock, the redo journal stores the complete row image,
metadata, revision and request receipts before live row changes. Recovery
precedes new work. Readback checks the reassembled state. Rewriting a shorter
record clears old segments. Backups include logical records and physical images.
The class still shares a bounded whole-class journal. Review payload size and
lock duration as later mechanics add history.
