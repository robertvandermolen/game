# Week 8 — Board Meeting 2

**Front Office → Board Reports · Meeting 2** opens the follow-up report.
The `boardFollowUp` feature starts locked and requires the Week 8 unlock
and all seven previous completion facts. These include a confirmed first
report in either format, the original Week 5 ballot, both managed finals
with the upset pick and locked ranking system, and a saved Coaching Review
after the coached final. Team Home, Continue, direct routes, projections and
saves follow the same gates. [Week 9](week9-architecture.md) and the later
assignments each have their own unlock.

## Evidence at the time

[BoardDevelopment.gs](../backend/apps_script/BoardDevelopment.gs) reads
recorded results through the coached final. The first page pairs a team
update with one investigation from [the poll](week5-architecture.md) or
[Game Day](week6-architecture.md). The second page uses the saved
[Week 7 review](week7-architecture.md). Each meeting retains its original
evidence and format.

- **Team development** compares the opening five with games six through the
  coached final. The overall record includes both periods. Byes never count
  as games. Comparisons use the actual games played or pooled opportunities.
- **Rankings and predictions** use the poll edition, ballot and forecasts
  available at each checkpoint. The Round 11 upset pick predates the locked
  ranking system. Round 12 comparisons can use all three systems. Tied ranks
  yield no pick. Shared accuracy counts only decisive finals with three picks.
  A hypothetical weight change uses the same pregame inputs and leaves the
  saved ranking and forecast intact.
- **Our first vote and the locked rankings** compares the actual Week 5 ballot
  with the poll, Elo and formula ranks available before round 12. This uses
  all five clubs and works even when every method agrees. The separate
  two-ballot comparison appears only for a league that really submitted two.
  Report preparation identifies the source edition of a standing vote.
  Opening a previously started or confirmed report keeps its frozen choices,
  ordering and evidence.
- **Film Room** carries forward the selected drill, emphasis and 30 minutes.
  The coach selects evidence about the play and chooses a competing use of
  the time from the other recorded sequences. With just one usable sequence,
  the coach can weigh another emphasis against the recorded final. The
  team-totals fallback has no replay or claim about a specific play.
  The frozen graph begins with the pregame estimate and includes every
  recorded event in order. Its marker follows the selected action. Soccer
  includes a separate draw series. A second exhibit shows estimates for
  options with equivalent targets or counts of comparable calls. These
  counts include both staff and student selections regardless of outcome.
- **Earlier Defend and Reconsider reviews** retain the two distinct calls, the situation,
  available options and the student's actual action. The chance of an
  immediate result, projected win chances and the estimate after play are
  separate measures. Soccer retains draw chances. Only the chosen play has
  an observed outcome. Students may keep or change their position today.

## Report lifecycle

The [shared meeting contract](week4-architecture.md#shared-meeting-contract)
uses `meeting2`. **Start Week 8 Report** freezes the available evidence and its
order. In the `film-v1` bank the choices are `team`, `ranking`, `film`,
`tradeoff` and `fan`. The practice plan is fixed. Staff clips retain their
original numbers and chronological order. Other evidence follows the
existing anonymous usage counts and seeded ties. Earlier banks keep
`team`, `ranking`, `defend`, `reconsider`, `plan` and `fan`, including the
dependency of the plan on Reconsider. In both cases the fan question
must come from the selected evidence.

**Prepare for Your Meeting** opens focused views of results, forecasts,
ranking inputs and coaching calls. When Week 7 remains accessible, replay
opens the saved inclusive range for a Film Room sequence or the relevant
personal call for an earlier report. Returning preserves report choices. Earlier
relocks retain the historical extracts and withhold the full tools.

Only a saved confirmation completes Week 8. Revisions preserve the last
confirmation until reconfirmed. Inspection, preview, replay and exports do
not change progress. Resetting Week 8 clears only the second report.
Resetting any earlier week clears this report with the later dependent work.

## Verification

Nonplayable [development fixtures](../tests/board-development.test.cjs)
check all nine sports, including tied ranks, draws and small samples.
[Class fixtures](../tests/meeting-classes.test.cjs) compare both meetings for
15 softball teams and 15 teams across all sports. They measure the variety
of topics, evidence and charts even when everyone selects the first option.
Ordering cannot guarantee unique presentations.

[Interface checks](../tests/meeting-ui.test.mjs) follow preparation links
and replay. [Film Room checks](../tests/film-meeting.test.mjs) verify staff
attribution, frozen evidence, relocks, tradeoffs and exact replay ranges.
[Export checks](../tests/meeting-exports.test.mjs) inspect page
bounds, editable slides, chart data and presenter notes. [Mock storage
checks](../tests/instructor-adapter.test.cjs) interrupt transactions and
retry them against the same saved records.
