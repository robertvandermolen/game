# SM 400 Sports Analytics

The only playable game is the [published project site](https://robertvandermolen.github.io/game/).
Development uses the existing source and nonplayable automated tests. See
[AGENTS.md](AGENTS.md) for the permanent live-only project rule.
The [live-only cleanup manifest](docs/live-only-cleanup.md) lists the removed
playable copies and the source, assets, live credentials and backups preserved.

**Student navigation** groups the existing tools under Team Home, My Team,
Game Day and Front Office. Game Day appears with the first available schedule
or managed round. Continue follows the earliest unfinished week and its saved
step. The Week 3 opening five and the next two games in Week 5 each require
an explicit simulation action. Pregame screens list actual fixtures and link to
applicable controls. Each later bye or managed round has its own action.
Playing Time remains editable while Week 3 is available. Its first confirmation
completes Week 3. A draft keeps the most recent confirmation active. New plans
affect only games that have not started.

When extending the course, register the server access, completion and reset
rules first. Then add the next required step to `next-step.js`, map its tool
and any focus target in `management.js`, and place it in an existing section
in `navigation.js`. Both the section links and direct routes use the same
access checks. The existing nine-sport fixtures cover reopening and relocking.

**Week 7 — Do You Play It Safe?** opens after the second confirmed ballot
and the Week 7 unlock. Students scout the next scheduled opponent, set a
lineup and make three coaching calls during an overhead ASPN broadcast.
They can compare conditional win estimates with recorded outcomes, replay
each call and save a Coaching Review for Week 8. See the
[coached game architecture](docs/week7-architecture.md).

**Week 6 — How Much Is an Upset Worth?** opens Game Day after the first
published ballot and the Week 6 unlock. Students call an upset, manage two
league rounds, test and lock a ranking system, compare advance forecasts
and vote again. The ranking archive retains historical Elo and picks.
See the [Game Day architecture](docs/week6-architecture.md).

**Week 5 — Who’s Number One?** opens after Board Meeting 1 confirmation and
the Week 5 unlock. Students compare teams through seven games, rank their
entire league and choose supporting evidence. The optional night off updates
the ASPN Coaches Poll while the student's team sits out. See the
[poll, schedule and storage architecture](docs/week5-architecture.md).

**Week 4 — The Board Meeting** adds a two-page Board Meeting 1 report after
recruiting, lineup confirmation and the playing-time decision. It starts
locked. Students select evidence, save drafts and confirm a version they can
reprint. Once all three sections are ready, students can download an editable
PowerPoint with player cards. Preview, PDF, printing and slide generation run
in the browser. No games advance. See [report architecture](docs/week4-architecture.md).

**Week 3 — “Boom or Bust?”** Sequential instructor unlocks
include five permanent opening-season games, league standings, procedural sports
news, game logs, variability comparisons and ongoing playing-time decisions.
Week 3 starts locked and requires full recruiting and a confirmed Week 2 lineup.
Permanent recruiting history, position-aware rates and lineup tools are retained. Team creation, team home
and basic roster access remain available regardless of weekly locks. The
[instructor dashboard](https://robertvandermolen.github.io/game/admin/) retains
Google-only authorization, anonymous account management and read-only progress
inspection. Private instructor documentation is maintained under ignored
`.local/docs/`.

Existing leagues keep their teams, rosters, statistics, portraits, budgets,
recruiting decisions and access codes. Generator versions preserve historical
data. New leagues include additional recorded opportunities. Roster, profile and
assignment comparisons use role-specific raw totals and eligibility. The
shared glossary explains statistics on hover, focus or tap. Reports preserve
the actual samples, including the separate components of OPS.
Backend projections withhold derived statistics until Week 2 and all current-season
information until Week 3 prerequisites and unlocks are met, and prevent locked mutations. Default tables use totals; rates retain their underlying opportunities
and calculations. No grades, personal student information or automatic player
judgments are stored. The API remains version 1 and save schema 3.

See [Week 3 architecture](docs/week3-architecture.md) for simulation, news and
future expansion contracts, [Week 3 verification](docs/week3-verification.md) for
release evidence, and [Week 2 architecture](docs/week2-architecture.md) for retained rates and lineup rules. Instructor procedures and release records remain private.

**Previously verified live onboarding:** Earlier onboarding used Apps Script
deployment version 2 at the existing API URL. The complete Games tab was backed up before schema migration;
all three issued codes and their record versions were preserved during migration.
The published Pages flow passed login, draft persistence, final team creation,
independent Incognito retrieval, failed-save retry, and instructor reset checks.
At the end of that earlier verification, the three issued codes were ready for
fresh onboarding after private backups and the test-game reset. That is historical
test state, not an inspection of current class records. See the [recorded acceptance results](docs/verification.md#onboarding-rollout-acceptance)
for the historical 105 offline checks, tested viewports, and browser limits.
Those results establish the earlier onboarding rollout, not recruiting browser
acceptance. Current recruiting acceptance is recorded in the
[release verification](docs/recruiting-release.md).

## Onboarding and storage

The website uses existing issued access codes. Server-confirmed progress
determines the next screen: sport selection, team creation, or team home.
Team-name, color and logo edits remain in page memory until the student confirms
**Create Team**. Returning to sport selection does not save those edits, and
reloading or logging out discards them. Confirmed teams are stored in the
restricted Google Sheet through the owner-executed Apps Script API; browser-only
storage is never a fallback. Existing saved teams are unchanged.
Once **Create Team** is confirmed, its sport and identity are locked for the
student. An instructor can reset one game while preserving its access code.

The graphical dashboard handles daily instructor work without the terminal or
Google Sheets. Python utilities remain available for maintenance, private backups,
versioned changes and recovery. Private instructor documentation is maintained
under ignored `.local/docs/`. See [Google setup](docs/google-setup.md) for account
configuration and the [architecture assessment](docs/architecture.md) for service
constraints.

## Modular layout

| Path | Purpose |
| --- | --- |
| `site/index.html`, `site/assets/app.js` | Login, onboarding, team home and recruiting screens |
| `site/assets/season.js`, `season.css` | Current-season dashboard, news, box scores, performance comparisons and playing-time assignment |
| `site/assets/board-*.js`, `board-*.css` | Board Report selections, shared page layout, PDF, duplex printing and editable PowerPoint downloads |
| `site/assets/api.js` | Google API transport and response validation |
| `site/admin/`, `site/assets/admin*` | Existing live instructor portal; authenticated administration and strictly read-only student preview |
| `site/assets/progression.js` | Saved onboarding stages and transitions |
| `site/assets/branding.js`, `catalog.js`, `jerseys.js` | Team identity, sport/logo catalog, and jersey previews |
| `site/assets/styles.css`, `athletic-type.js` | Shared visual styling and athletic headings |
| `site/assets/images/`, `site/assets/sports/`, `site/assets/logos/` | Authorized public photo, sport icons, and team logos |
| `site/assets/portraits/` | Approved v3 portrait runtime, masks, font and license |
| `backend/apps_script/` | Versioned sport generation, simulation, news, rates, lineup rules, server validation, authorization, storage, migration, and private backup actions |
| `tools/` | Python instructor management of the existing live Google backend |
| `tests/` | Offline backend, frontend, and Python checks with fictional fixtures |
| `mockups/`, `SM400-Assets/` | Design references and supplied asset originals/manifest |
| `docs/` | Public setup, maintenance, architecture and verification records |
| `.local/` | Ignored private instructor documentation under `docs/`, credentials, issued live codes, backups, deployment source bundles and retry journals |

Only `site/` is deployed by Pages. The approved portrait runtime belongs in the
public frontend; source packages, references, review-only portraits, and local
data stay outside it. All nine sports use the 339 approved portraits for
returning players and the original 15 recruits. Signing changes the uniform
and retains the face. Opponent rosters use jersey artwork. Names, interviews,
statistics and scouting reports are fictional. Photographs are courtesy of
SMWC Athletics. Private state and future
hidden simulation attributes stay outside public files.

## Privacy, authorization, and deployment

The dashboard securely issues student codes; existing privately issued codes
remain valid. The independent maintenance instructor key stays private. Google
stores code hashes, and the server derives each student's game from
its code. Student responses contain only the public game projection; instructor
raw backups remain private. No student names, emails, student IDs, grades,
or grade conversion data belong here. Keep any association between codes and
real people outside the application.

Server validation, script locks, expected record versions, and durable request
receipts protect changes. Failed responses remain unconfirmed and can be
retried with the same request ID. The earlier onboarding migration used
`saveSchemaVersion: 2`. The deployed recruiting upgrade uses schema 3
while preserving existing code hashes, versions and unrelated server state;
the request API remains version 1. Instructor feature settings have a separate
revision and do not rewrite student records.

The remote is `https://github.com/robertvandermolen/game.git`; the project base
path is `/game/`. The existing GitHub Actions deployment remains configured
for pushes to `main`. This public repository's standard Pages hosting requires
no Pro subscription; Google storage uses a free personal account without a
billing account. The separate personal Pages site is unchanged.
