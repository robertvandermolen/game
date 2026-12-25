# Week 4 — Board Meeting 1

**Front Office → Board Reports** opens the first five games report. Week 4
starts locked. The `boardReports` feature requires its own unlock, a full
roster, a confirmed Week 2 lineup and the first confirmed Week 3 playing-time
decision. The server checks these conditions on reads and writes. Confirmation
completes Week 4 and satisfies the [Week 5](week5-architecture.md) prerequisite.

## Opening evidence

[BoardOpening.gs](../backend/apps_script/BoardOpening.gs) uses only the team's
first five played games. Byes contribute no observations. Page one pairs the
team's performance with a game or statistical development. Page two covers a
signing, one of the student's three lineup decisions and the original playing-time
comparison. Students choose a fan concern tied to their evidence and a plan.
League standings, rankings, polls and subsequent games stay out of this report.

- A replacement for a required signing must fit that position. For the additional
  signing, the other contracts already meet every required minimum. An unsigned
  recruit from any position can replace that signing if the original fund covers
  the swap. The preparation table shows costs, prior production, appearances
  and the resulting balance. Cross-position comparisons keep each role's own
  totals. Availability says nothing about prior interest.
- New seasons retain the opening Week 2 comparison across later edits. If an
  older season lacks that history, the report labels the surviving saved
  comparison and marks earlier revisions unavailable. The first confirmed
  playing-time decision remains separate from the active plan.
- [Week 2 rates](week2-architecture.md) and [Week 3 observations](week3-architecture.md)
  distinguish observed zero, no appearance and an unavailable rate. Pooled
  rates use raw totals and opportunities. Sample standard deviation needs at
  least two observations. ERA uses pitching outs and a factor of 27 for
  baseball or 21 for softball. OPS retains both on-base opportunities and
  official at-bats. A game with no at-bats has no individual OPS.

## Shared meeting contract

[Board.gs](../backend/apps_script/Board.gs) handles `student.league.boardReport`
for `meeting1` and [`meeting2`](week8-architecture.md). Both use the existing
authenticated request ID and game revision. The API remains version 1 with
save schema 3.

1. **Start Week 4 Report** or **Start Week 8 Report** on Team Home or in
   Front Office starts the meeting once and opens its builder on success. A direct
   link waits for the same explicit action. The request sends `selection: {version: 2, start: true}` with
   `confirmed: false`. It saves a fixed set of eligible evidence, sources,
   definitions, team branding and option order. Before this action the
   meeting's `brief.bank` is null. Login, navigation and inspection never start it.
2. Under the shared script lock, anonymous counts for the same sport and
   meeting favor less frequently featured topics and first-listed story
   angles. A league-specific seed breaks ties. The student can choose any
   eligible option. No other account data, counts or seed reach the browser.
3. **Save draft** and **Confirm and save** send `selection: {version: 2, choices}`
   with `confirmed` false or true. [MeetingData](../site/assets/meeting-data.js)
   validates option IDs and dependencies in both environments. Week 4 uses
   `team`, `game`, `signing`, `lineup`, `usage`, `plan` and `fan`. Confirmation
   requires all choices. A later draft leaves the confirmed edition intact.
4. The server stores Week 4 under `league.boardReports.briefing1` and Week 8
   under `league.boardReports.meeting2`. Each bank is capped at 150,000 UTF-16
   units of serialized JSON. [Segmented storage](week5-architecture.md#persistence),
   durable receipts and journal recovery protect starts, saves and retries.

## History and presentation

**Open original-format report** retains access to older `meeting1` drafts
and confirmed snapshots, including the two-fraction OPS supplement. A valid
original confirmation still counts. A reset to Week 4 removes both formats
and all later work. Relocking preserves progress. An open meeting can show
focused evidence from a completed, relocked week without reopening that tool.

[Prepare for Your Meeting](../site/assets/meeting.js) links each investigation
to the relevant game, player, decision or comparison. Preparation remains
available after confirmation. Students provide their own oral interpretation.
The game collects no written defense, grade or student identity.

Both meetings share a two-page, team-branded US Letter layout for preview,
PDF and long-edge duplex printing. Player photos stay off the handout. A
complete draft or confirmation also exports four editable widescreen slides
with chart data, selected visuals and presenter notes. The browser generates
the files. Downloads never alter the archive or advance play.

[Opening fixtures](../tests/board-opening.test.cjs) cover all nine sports,
roles, missing observations and later edits. [Original-format tests](../tests/board.test.cjs)
protect earlier reports. See [shared verification](week8-architecture.md#verification)
for both meetings.
