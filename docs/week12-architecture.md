# Week 12 — The Third Board Meeting

**Front Office → Board Reports · Meeting 3** opens the builder directly.
The `boardThird` feature starts locked and requires the Week 12 unlock
and all eleven earlier completions. The second posted home final in
[Ticket Office](week11-architecture.md) closes the reporting period.
The meeting has no fixture allocation and does not advance the calendar.

## Evidence at the meeting

[BoardThird.gs](../backend/apps_script/BoardThird.gs) assembles the
`third-v1` evidence bank from the saved league. The same reader serves
all nine sport variants.

- **Team update.** The split follows the coached final used by
  [Meeting 2](week8-architecture.md). The next six student games cover
  three two-game assignments. Byes count toward the league calendar and
  published poll history only. Official standings use the poll service.
  Team rates pool recorded inputs from each period using the Week 2
  catalog. An incomplete series removes that rate. ERA uses pitching outs
  and the sport's inning count. OPS requires both complete fractions.
- **Practice.** The three archived proposals and practice observations stay
  separate from the [Week 9](week9-architecture.md) official comparison.
  Each final supplies its own minutes, including general practice. Later
  training changes do not affect the comparison. Individual samples use
  recorded appearances and the denominator for that measure.
- **Game Plan.** Both [Week 10](week10-architecture.md) finals retain
  the opening and resumed probabilities, break score, matchup estimates
  and two sets of eligible plays. Scouting form comes from the last
  published results available when the preview opened. Actual shares
  count personal and delegated calls. The outcome measure uses the
  recorded payoff and number of eligible decisions in each stage.
- **Attendance and revenue.** The first commitment supplies the prior
  home ledger. Both dates retain the original projection, sale, costs
  and score. A price curve uses [TicketMath](../site/assets/ticket-math.js)
  with the saved offer and capacity at each allowed price. Its marker
  identifies the selected price. No sale is recalculated or replaced.

## Selection and persistence

An eligible read can assemble the bank without a write. League-specific
ordering keeps related graph variants together and stays stable across
reads. The first explicit draft or confirmation freezes the bank, including
team colors, opponents, source tables, graph values, scale bounds and
option order. A bank shares the 150,000 UTF-16 unit limit and segmented
storage used by the [earlier reports](week4-architecture.md).

The existing `student.league.boardReport` action accepts `meeting3` and a
version 2 selection. The client submits option IDs. [MeetingData](../site/assets/meeting-data.js)
checks the selections against the frozen bank. Confirmation requires five
graphs, a headline, a concern from a selected exhibit and a recommendation. A second recommendation may cover a different area.
The existing revision check, script lock, durable receipt and transaction
journal cover the single-account update. A subsequent draft preserves
the confirmed edition until reconfirmed. A Week 12 reset removes this
meeting and retains the earlier reports, games and receipts for ticket sales.

## Presentation and verification

Graph selection, preview, printing and export share the selected series.
Bars include zero. Full and focused lines use identical categories and
values, with the range labeled in each view. The two Letter pages use the
same drawing instructions for preview and PDF. The nine-slide presentation
includes editable charts with embedded data. Preparation links follow the
student's current feature gates. The report retains its saved extracts
when an earlier tool is relocked.

[Evidence checks](../tests/board-third.test.cjs) compare the graphs with
official games, raw opportunities and financial inputs.
[Navigation checks](../tests/third-navigation.test.mjs) exercise the
source links and return path. [Export checks](../tests/third-exports.test.mjs)
cover page bounds, chart data and presentation content. Generating complete
fictional checkpoints requires the restricted model sources.
