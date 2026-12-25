# Week 2 architecture

The canonical game and instructor dashboard remain on the existing `/game/`
GitHub Pages site, using the same owner-executed Apps Script deployment and
restricted Google Sheet. There is no alternative playable environment.

## Access

Instructor unlock settings remain independent: Week 1 controls recruiting and
its history; Week 2 controls statistical rates, comparisons and starting lineups.
Student availability is sequential and requires every earlier week’s completion. Class
settings share the existing feature revision and durable receipt mechanism.
League overrides require the account and game revisions. Existing recruiting
permissions map to Week 1 without rewriting saved games. Week 2 defaults locked;
Week 3 is now implemented (see [season architecture](week3-architecture.md));
Week 4 adds [Board Meeting 1](week4-architecture.md). Weeks 5–7 cover polling, ranking and coaching. Reserved weeks 8–16 remain locked. Legacy feature
configuration is retained for compatibility.

Login, sport selection, team creation/customization, team home and basic roster
access remain available. Backend projections withhold locked data, and backend
mutations enforce effective permissions. Relocking preserves recorded decisions.
Instructor detail reporting can inspect saved progress while View as Student
uses the effective student projection. Neither view initializes a league,
records a student login or writes student progress.

Team home shows only the earliest unfinished week's assignment card once that
week is unlocked. Recruiting completion advances from Week 1 to Week 2; Week 2
requires saved lineup confirmation. Later unlocked work stays off home until
earlier work is complete. A prominent catch-up notice appears when an unfinished
earlier week trails a later unlock; locked earlier work directs the student to
the instructor. Locked/redacted completion uses neutral waiting copy. The
read-only instructor preview follows the same home presentation. Navigation and data access use the student’s prerequisite-gated backend
permissions.

A completed recruiting roster combined with effective Week 2 access closes
student Recruiting and Recruiting History. Their menu entries and roster
shortcuts disappear, and direct routes return to team home. Student projections
omit unsigned candidates and recruiting history; new shortlist, interview and
signing mutations are refused. Weekly settings and saved history are unchanged.
Owned-roster reports and Week 2 lineup activity remain available. Authorized
instructor inspection uses the retained recruiting history; View as Student
applies the same closure as the student interface.

The backend week registry defines implemented features for the 16-week chain;
`LeagueCore.completion` supplies its authoritative completion facts. Week 1 completes when its roster is full; Week 2 requires
saved lineup confirmation. Unimplemented weeks and unregistered future feature
flags remain unavailable, including legacy preview toggles. Class settings and
individual overrides are retained. Student reads/saves use gated feature flags;
locked rates, derived report figures, comparisons and lineup data are withheld.

Records add an allowlisted `progression` projection: `unlockedWeeks`,
`availableWeeks`, `completedWeeks`, `currentWeek` and `behind`. The original
`weeks` field retains configured access, while `features` reports tools the
student can currently use. A pure compact completion helper avoids regenerating
player data merely to report readiness. Legacy out-of-order decisions stay
private and intact until the prerequisites are met. Instructor inspection may
review saved progress; View as Student applies the same restrictions as the game.

## Domain and persistence

`League.gs` retains compact deterministic league storage and stable portrait
assignments. Generator versions 1 and 2 retain their original statistics and
reports. Version 3 adds independently seeded position-specific opportunities to
new leagues. A missing statistic in a historical record remains unavailable.
Validation checks the exact earlier catalog when older saved evidence contains
a retired ID, label, position or display format.

`Week2.gs` contains pure rate definitions, calculation, position eligibility,
lineup configurations, validation and automatic completion. It has no service
calls. Rate metadata identifies raw numerator and denominator terms, position
eligibility, scaling and formatting. Zero or missing opportunities produce an
unavailable value, never infinity or an invented zero. Baseball innings use
recorded outs, with 27-out baseball and 21-out softball ERA scaling.

Week 1 uses totals. Week 2 statistic and denominator selectors display adjacent
total/opportunity and calculated-rate columns. Both columns can be sorted, and
the rate keeps its calculation visible. Comparisons use the same definition for
both players. Stat headings use `stat-help.js` for full names and short
sport-aware explanations, shown in a viewport-positioned tooltip on hover,
keyboard focus or a touch help button. Previously derived
columns and report text are withheld until Week 2.

Recruiting history reconstructs original candidates through the saved generator
version, retaining original statistics, reports and salary costs after signing.
Signed, currently shortlisted and other available players are distinct states.
Earlier unrecorded interview views and consideration history are unavailable;
availability never implies active consideration.

Lineup saves accept only role, starter, alternative and rate identifiers for up
to three student decisions, plus confirmation. The server validates roster
membership and position eligibility, requires three decisions to confirm, and
snapshots both players' statistics and calculated rates. Remaining roles use
stable roster order, with no performance recommendation. No player fills two
roles and no automatic assignment replaces a student choice. Missing coverage
is explicitly reported while preserving the student's choices.

Each mutation retains expected-version checks, the shared script lock, and
request receipts. Confirmation and draft changes survive fresh retrieval.
No grades, written justifications, student identities, LLM integrations or paid
services are introduced. Instructor documentation and release records are
maintained only in ignored `.local/docs/`.

## Position-specific evidence

The same eligible roles and raw terms drive the roster, Starting Lineup,
Performances, Playing Time and new Board Report evidence. A supporting rate
requires both players to have the inputs and a positive denominator. Playing
Time also requires two or more defined observations for each player. Per-game
averages and sample standard deviations describe variability. Pooled rates
sum the original counts for every appearance with recorded inputs, including
valid zeros. For example, a walk with no at-bat contributes to pooled OBP
even though the game has no standalone OPS.

| Sport | Evidence and formula references |
| --- | --- |
| Men's and women's basketball | The [NBA glossary](https://www.nba.com/stats/help/glossary) defines AST/TO, eFG% and TS%. Effective field goal percentage adds half a make for each three. True shooting estimates shooting attempts with FGA + 0.44 × FTA. The game also separates offensive and defensive rebounds. |
| Men's and women's soccer | [Opta event definitions](https://www.statsperform.com/opta-event-definitions/) distinguish assists, key passes, interceptions and tackles won. A key pass sets up a shot that does not score. Field players can compare passing and shooting, defenders and midfielders can compare recoveries, and keepers use saves and goals allowed. Per-90 comparisons scale by actual minutes. |
| Men's and women's volleyball | The [NCAA volleyball statistics rules](https://s3.amazonaws.com/fs.ncaa.org/Docs/stats/Stats_Manuals/Volleyball.pdf) define hitting efficiency, setting and reception errors. A terminal block charges the attacking player an error and scores one point. Liberos and setters do not receive attack or block comparisons. Reception error percentage divides individual errors by serves received. |
| Football | The [NCAA football statistics manual](https://s3.amazonaws.com/fs.ncaa.org/Docs/stats/Stats_Manuals/Football.pdf) covers rushing, passing and kicking. [Pro Football Reference](https://www.pro-football-reference.com/pfr-blog/2023/09/13-best-wide-receivers-in-the-nfl/) explains catch percentage. Receivers also have yards per target. Offensive line sacks allowed use pass-blocking snaps. Defensive tackles and sacks use defensive snaps. The game reports those workload comparisons per 100 snaps. |
| Baseball and softball | The [NCAA scorebook](https://s3.amazonaws.com/fs.ncaa.org/Docs/stats/Stats_Manuals/BaseballSoftballScorebook.pdf) and [softball scoring rules](https://ncaaorg.s3.amazonaws.com/championships/sports/softball/rules/PRWSB_RulesBook.pdf) distinguish the nine- and seven-inning ERA bases. Baseball uses a DH. Softball pitchers can also hit. The game tracks outs as integers and displays innings with the final digit counting remaining outs. |

[OBP](https://www.mlb.com/glossary/standard-stats/on-base-percentage) uses
(H + BB + HBP) / (AB + BB + HBP + SF). AVG divides hits by at-bats and SLG
divides total bases by at-bats. [OPS](https://www.mlb.com/glossary/standard-stats/on-base-plus-slugging)
adds unrounded OBP and SLG and keeps both sets of counts.
[ISO](https://www.mlb.com/glossary/advanced-stats/isolated-power) divides
extra bases from hits by at-bats. [Batter K% and BB%](https://library.fangraphs.com/offense/rate-stats/)
use plate appearances, including sacrifice bunts. Pitcher [K%](https://www.mlb.com/glossary/advanced-stats/strikeout-rate)
and [BB%](https://www.mlb.com/glossary/advanced-stats/walk-rate) use recorded
batters faced. [WHIP](https://www.mlb.com/glossary/standard-stats/walks-and-hits-per-inning-pitched)
divides walks plus hits allowed by outs / 3. Runners and catchers have
separate steal-attempt totals. Fielding percentage divides putouts plus
assists by total chances.

## Simulation and storage

Each game carries its own statistics format. Version 2 vectors pack two
small counts into a single code unit. Older arrays and packed vectors retain
their original order. Opening simulations retain the previous engines for
older leagues, including after an explicit weekly reset. The enhanced engine
records opportunities at simulation time. Automatic soccer, volleyball and
football games allocate additional opportunities from participation and team
event counts. The diamond simulation records each plate appearance, models
routine fielding errors with the bases empty and counts missed outs when
crediting earned runs. The coached engine records its extra observations as
deltas on committed events. No replay or read adds statistics to an old tape.

The coached game has a narrower play model than the automatic adapter.
Version 2 excludes unmodeled events from its box scores. Football omits sacks,
interceptions, quarterback rushes and running-back targets. Basketball omits
blocks, free throws and offensive rebounds. Diamond games omit fielding errors,
unearned runs, hit-by-pitches and sacrifice flies. A pooled rate skips a game
when a required input was never recorded. The other games remain available
for that rate.

## Maintenance

Use the existing private deployment bundle order for every backend module.
Preserve the existing manifest and
Google project configuration. Publish only `site/` through the existing Pages
workflow. Deploy the compatible backend before the frontend. Keep existing
credentials, hashes, records and verified private backups intact.

Tests are pure domain or mocked service/controller tests and must never serve
a playable application. Live verification uses newly issued temporary anonymous
accounts on the existing backend, followed by removal of only those accounts.
