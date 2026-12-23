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
Week 4 adds [Board Meeting 1](week4-architecture.md). Reserved weeks 5–16 cannot be unlocked before implementation. Legacy feature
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
assignments. Saved generator-v1 leagues retain their original statistics.
Generator-v2 applies only to new leagues and varies playing opportunities
without introducing a player rating or a recommended answer.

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

## Maintenance

The private deployment bundle includes League, Week2, News, Season, Board, WeekReset, Core, Admin, Auth,
InstructorAdapter and Code in that order. Preserve the existing manifest and
Google project configuration. Publish only `site/` through the existing Pages
workflow. Deploy the compatible backend before the frontend. Keep existing
credentials, hashes, records and verified private backups intact.

Tests are pure domain or mocked service/controller tests and must never serve
a playable application. Live verification uses newly issued temporary anonymous
accounts on the existing backend, followed by removal of only those accounts.
