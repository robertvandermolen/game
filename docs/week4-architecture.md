# Week 4 — The Board Meeting

Board Meeting 1 uses the existing anonymous game, instructor dashboard and
storage service. It adds no simulation, request on selection, external renderer,
student identity, free response or grading data. The opening record covers
the five games played before the coaching adjustment.

## Progress and evidence

SportsStorage registers boardReports for Week 4, locked by default. Both the
projection and student.league.boardReport require that unlock plus the Week 1
roster, Week 2 lineup confirmation and Week 3 playing-time confirmation.
The authoritative Week 4 completion fact is the presence of a valid confirmed
meeting1 archive. The existing earliest-assignment rule and catch-up notice
apply. Completed students can revisit the report through navigation while open.

Board.gs builds a separate bounded historical projection. It can supply this
assignment after a completed earlier week is relocked without restoring the
earlier tools. It includes signed recruits and feasible same-position unsigned
alternatives, personal lineup choices and comparisons, and only the selected
starter and reserve from the coaching decision. An alternative's availability
does not imply the student considered that player. Rates use Week2Core and
opening observations use SeasonCore. The game distinguishes an observed zero,
no appearance and an undefined rate. Pooled production rates and per-game
averages have different denominators. Sample SD requires two observations.

## Transactions and history

The browser sends a meeting key, allowlisted selection fields and a confirmation
flag with the normal authentication, request ID and game revision. It cannot
supply player data, calculations or snapshots. Normal script locking, durable
receipts, transaction recovery and [bounded storage](week5-architecture.md#persistence) apply.
Class controls and overrides journal metadata without rewriting game cells.

A draft stores selections and source references. When an earlier choice changes,
affected draft fields appear unselected until reviewed. A confirmation freezes
the selected player identities, historical evidence, calculations, opportunities,
game observations, record and branding in a versioned compact archive. Later
edits preserve this edition until the student explicitly reconfirms. Instructor
detail can inspect saved editions after relocking. View as Student follows the
student projection. Neither view changes the game. WeekResetCore clears both
editions for a Week 4 or earlier reset while preserving all prior weeks.

## Presentation and extension

- board-data.js defines section membership, page count and selection resolution.
- board-report.js manages the working selection and confirmed edition. Only
  explicit saves use the backend. Report changes, preview and output are local.
- board-layout.js produces fixed page instructions in PDF points. Both pages
  are 612 × 792. A signing and one supporting evidence format share the front
  with one historical starter comparison. The reverse holds one coaching
  comparison. Each section has a bounded print area.
- board-pdf.js shares those instructions between canvas preview, dedicated
  print pages and a browser-only vector PDF. The MIT-licensed pdf-lib 1.17.1
  distribution is bundled with its license in site/assets/vendor and loaded
  on demand. The approved team artwork and nonstandard glyph runs are rendered
  as local images. No PDF data enters a game record.
- board-slides.js creates a four-slide PowerPoint once all three sections
  have evidence. The selected draft or confirmation supplies the facts.
  A matching roster ID and fictional name allow the game to reuse the
  assigned portrait and jersey in every sport. The archived palette and
  matching team's nickname supply the uniform colors and lettering.
  An unsigned recruiting alternative appears in the text
  comparison only. No recruiting history needs to be reopened.
- board-slide-package.js groups pictures and text into editable player
  cards and formats the embedded chart workbooks. The game loads the
  bundled PptxGenJS and JSZip module on demand. The download runs in the
  browser and never writes to the game. Editing a file has no effect on
  the saved edition. The slide export leaves the oral defense to the student.

For a later meeting, register a new definition, validator, archive version and
reader, section renderers and page budget. Register its separate week gate,
completion fact and cascading reset rules. Preserve previous meeting keys,
readers and print layouts. Before storing more games or meetings, introduce
bounded storage segments under the same journal. Never reclaim space by
dropping earlier reports or rerunning completed games. Weeks 5–7 use bounded
season segments. Weeks 8–16 remain closed.

Pure fixture tests cover the domain, service gate, reset paths, UI and printable
layout. The PowerPoint tests inspect slide XML, embedded workbooks and
internal links using the Python standard library. Verification includes
all nine sport variants, report regeneration,
retries and interrupted transactions. Instructor procedures and release
records stay in ignored private documentation.

## Statistic samples and exports

The report only offers comparisons for the same position with usable observations
on both sides. Each edition preserves the exact selected numbers and formula.
Single-fraction reports retain the original array layout. An OPS comparison adds
a bounded version 2 supplement with the second fraction and, for game logs,
the official at-bats alongside on-base opportunities. A reprint validates the
two fractions before displaying them. The on-base fraction includes walks and
hit batters even in a game without an official at-bat. A single-game OPS is
undefined in that case. The pooled result uses both complete samples.

The report layout and editable slides include a static interpretation of the
selected statistic. They distinguish averages of observed games from overall
pooled rates. See [MLB on OPS](https://www.mlb.com/glossary/standard-stats/on-base-plus-slugging),
[MLB on isolated power](https://www.mlb.com/glossary/advanced-stats/isolated-power)
and the [NBA statistics glossary](https://www.nba.com/stats/help/glossary).
