# Week 11 — Fill the Seats

Ticket Office opens with the Week 11 unlock and all ten prior completions.
It starts locked. Each home date uses one price and one of three promotions.
Play Game and Simulate Game both commit the current terms. The second
official final completes the assignment and opens the two-game comparison.

## Calendar and gameplay

At the [Week 10 checkpoint](week10-architecture.md), the league has posted
round 18. [Season.gs](../backend/apps_script/Season.gs) exchanges the venues
of the same pair in rounds 20 and 25. Rounds 19 and 20 are then both at
home against distinct opponents. This preserves the fixture IDs, byes,
dates, earlier results and three meetings at each venue for every pair.
It works with the original calendar and every saved flex draw.

[Fixtures.gs](../backend/apps_script/Fixtures.gs) uses the saved lineup,
applicable Playing Time decision and current practice allocation. The sport
engine receives no ticket inputs. Play Game supports immediate delegation,
coaching frequency and a return to control for critical late plays. Both
modes use the established standings, poll and forecast publication path.
Interactive recordings stay in the verified film store and load on demand.

## Sales and evidence

The browser and server share [ticket-math.js](../site/assets/ticket-math.js).
Changing a price or offer updates the venue and projected totals entirely
in the browser. At kickoff, [TicketOffice.gs](../backend/apps_script/TicketOffice.gs)
validates the chosen offer and whole-dollar price against the current
fixture. It freezes the projection and actual sale before the first play.
The active game exposes the committed terms and projection. Posting the
final reveals the actual figures and attaches the score to the same sale.

The first commitment includes a fixed ledger of the last five completed
home games. The private model supplies consistent fictional sales for those
fixtures without writing to their original records. Each published Week 11
sale then joins the displayed history. Both finals retain the full terms,
projection, attendance, discounts or expenses, gross and net revenue and
score for subsequent reports. Reopening uses these archived facts.

## Recovery and verification

The existing lock, request receipts, revisions and transaction journal
cover the game and its ticket sale together. Relocking hides the tool and
its recordings. Read-only inspection preserves all decisions. A Week 11
reset restores the Week 10 checkpoint, including the earlier films. Earlier
resets cascade through both home dates.

Nonplayable tests in `tests/ticket-fixtures.test.mjs` exercise all nine
sports in all four mode orders. The storage and instructor adapter tests
cover relocking, interrupted writes, replay and reset. Full model coverage
requires the restricted deployment sources.
