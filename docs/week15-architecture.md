# Week 15 — Is It Worth It?

**Management → The Offseason** opens the three contract decisions. Week 15
starts locked and requires every earlier completion, including the
[Bracket Challenge](week14-architecture.md). Qualification, playoff results
and prediction accuracy have no effect on access. The season has ended.
No offseason action plays a game.

[SportsStorage](../backend/apps_script/Core.gs) registers both `offseason`
and `boardFinal` under Week 15. [LeagueCore](../backend/apps_script/League.gs)
marks the week complete when the roster is confirmed. That same response
opens **Should We Renew Your Contract?** under **Management → Final Board
Meeting**. Report preparation and confirmation have their own status.
Students can prepare during Week 15 and present at the final exam. There
is no separate Week 16 unlock.

## Contracts and historical evidence

[OffseasonCore](../backend/apps_script/Offseason.gs) reads the complete
regular season from the original league's recorded box scores. It selects
three distinct positions, one incumbent at each position and five players
from the other four teams. Two positions have two free agents each. The
third has one. The market favors players with regular appearances and
expiring one-year deals. Mutual options allow earlier contract endings
where needed. Other expiring contracts renew at existing pay.

An eligible read can construct the same market without writing to the
league. The first save freezes the players, offers, regular-season evidence,
branding and portrait assignments. Opponents whose previous appearance was
a jersey receive a face from the approved sport pool. Allocation reserves
the entire current roster and respects the women's soccer goalkeeper pool.
It uses previously unassigned artwork first, then faces from the closed
class of unsigned recruits when needed. The [market view](../site/assets/offseason.js)
keeps the face and number when a free agent changes into the team's uniform.

Each position has three featured measures and additional comparisons.
[Week2Core](../backend/apps_script/Week2.gs) defines eligibility and rate
calculations. A rate pools only appearances with every required input.
OPS uses the same games for both fractions and retains both denominators.
ERA uses pitching outs, with nine innings in baseball and seven in softball.
A softball pitcher who only batted counts toward appearances but has no
pitching observation that day. Sample standard deviation uses individual
game values with valid opportunities and the sample divisor of *n* − 1.
Games played describe participation. The game draws no injury conclusions
from a player's absences.

## Signing fund and payroll

The salary scale combines the current team's average pay, the other teams'
average pay and the three outgoing salaries. The market varies requests
within pay bands and funds multiple combinations. Every individual offer
can fit alongside the least expensive choices at the other positions.

| Figure | Calculation |
| --- | --- |
| Under contract | Previous annual payroll less all three outgoing salaries |
| Committed | Sum of the current picks' annual requests |
| Signing funds left | Signing budget less committed offers |
| New annual payroll | Under contract plus committed offers |
| Shortfall | Amount by which selected offers and each open position's lowest request exceed the budget, or zero |

Replacing a pick first releases its full cost. The interface previews
the new totals immediately. The server checks position membership and
remaining affordability on every save. Confirmation requires one valid
choice at each position. The new roster contains the retained contracts
and the three selected players exactly once.

## Saving, reopening and reset

The [shared save queue](../site/assets/playoff-sync.js) groups rapid changes
and accepts more edits while a draft is in flight. When browser storage is
available, the league's outbox holds only pending choice IDs and revision
information. It can resume after a matching refresh or a known in-flight
draft commit. A conflicting revision or reset invalidates stale edits.
Browser storage never initiates final confirmation.

The `student.league.offseason` action accepts three player IDs, with empty
positions allowed in drafts. The shared script lock, expected revision,
request receipt and verified transaction journal protect each mutation.
A draft can return just its picks and revision when permissions are
unchanged. **Confirm Roster & Open Board Meeting** commits an immutable
next-season snapshot and returns the full authorized projection. A retry
with the same request ID can recover the result. A new request cannot
rewrite a confirmed roster.

Relocking hides the tools and retains the work. Read-only inspection can
retrieve saved evidence separately. Student preview follows current access.
A [Week 15 reset](week-reset-architecture.md) removes the market, contracts,
roster snapshot and final report. The original roster, finances, results,
bracket, film and first three reports remain intact. Earlier resets also
clear the dependent offseason work.

## Final board meeting

[BoardFinal](../backend/apps_script/BoardFinal.gs) assembles the
`final-v1` evidence bank for `meeting4`. Students select four exhibits
around three questions.

| Board question | Available evidence |
| --- | --- |
| What did you accomplish? | One results graph and one decision graph. Options include standings, team performance, postseason results when available, personnel, coaching, tactics and attendance. |
| What did you learn? | One comparison from forecasts, bracket changes, training, practice or ticket finances. |
| Why should we renew your contract? | One payroll or personnel comparison for next season, alongside all three confirmed contracts. |

The first report save freezes the evidence, order, sources and team identity.
[MeetingData](../site/assets/meeting-data.js) resolves the selected IDs for
drafts, confirmations, previews and exports. A revision leaves the prior
confirmation available. **Prepare for Your Meeting** includes calculations,
source tables and links to accessible tools. The student supplies the
interpretation.

The [two-page Letter handout](../site/assets/board-brief-layout.js) shares
drawing instructions with the PDF. The [six-slide presentation](../site/assets/board-brief-slides.js)
includes editable charts, presenter notes and a roster slide with prior and
next-season portraits and salaries. Both formats use the same selected
series and payroll totals. Preparation directions stay off the printed
pages and projected slides.

## Verification

[Market checks](../tests/offseason.test.cjs) reconcile statistics, portraits,
contracts, partial selections, confirmed rosters and cascading resets.
[Calibration](../tests/calibrate-offseason.cjs) enumerates all eighteen
combinations in each fictional league. [Interface checks](../tests/offseason-ui.test.mjs),
[queue checks](../tests/offseason-sync.test.mjs) and
[authenticated workflow checks](../tests/game-plan-storage.test.mjs)
exercise the nine variants, recovery, relocks and read-only access.
[Report checks](../tests/board-final.test.mjs) cover final evidence and
exports. Generating full fictional checkpoints requires the restricted
season models.
