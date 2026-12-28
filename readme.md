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

**Week 14 — Can We Make the Playoffs?** opens the
[Bracket Challenge](docs/week14-architecture.md) after the two Training Room
games and the Week 14 unlock. Finish the regular season, compare the
qualifiers and predict all 11 winners. Simulate one whole round at a time
and replace eliminated picks. Everyone completes the same challenge.

**Week 13 — Running on Empty** opens the
[Training Room](docs/week13-architecture.md) after Board Meeting 3 and
the Week 13 unlock. Review three players’ workload charts, choose how
much they should play and compare predictions with two official games.

**Week 12 — The Third Board Meeting** opens [Meeting 3](docs/week12-architecture.md)
after both home dates and its own unlock. Choose five graphs, a headline,
a board concern and one or two recommendations. The two-page report and nine editable
slides use the same historical evidence. No additional games are played.

**Week 11 — Fill the Seats** opens the [Ticket Office](docs/week11-architecture.md)
after both Week 10 finals and the Week 11 unlock. Set a ticket price and
promotion for each of two home games. Play or simulate each game, then
compare projected and actual attendance and revenue.

**Week 10 — Pick Your Poison** adds Game Plan to Game Day after two Week 9
finals and the Week 10 unlock. Scout each opponent, set a tactical mix and
choose Play Game or Simulate Game. Keep or adjust the plan at the break.
The second final opens the saved [two-game report](docs/week10-architecture.md).

**Week 9 — Did It Actually Work?** opens the [Practice Facility](docs/week9-architecture.md)
after the second board meeting and the Week 9 unlock. Set a 60-minute daily
schedule and play or simulate two official games.

**Week 8 — Board Meeting 2** opens after the coached final, saved Coaching
Review and Week 8 unlock. Students show what changed since the opening five,
investigate one poll or prediction story and explain how they spent practice
time and what they left out. Earlier reports retain their two personal calls. They can compare their Week 5 vote with their locked
rankings, the poll and Elo even if all four agree. The report separates what
they knew at the time from the result. See [the follow-up report](docs/week8-architecture.md).

**Week 7 — Do You Play It Safe?** opens after the second managed round
and the Week 7 unlock. Students scout the next scheduled opponent, set a
lineup and make eight coaching calls during an overhead ASPN broadcast.
After eight calls they can simulate, coach a share of the remaining plays
or take every eligible decision. The assistant can return control for
critical plays even at 0%. After posting the final, students review clips
from the entire game in the Film Room. They choose a drill and an emphasis
for 30 minutes of practice. The graph, comparisons and full archive remain
available. See the
[coached game architecture](docs/week7-architecture.md).

**Week 6 — Can You Beat the Experts?** opens Game Day after the first
published ballot and the Week 6 unlock. Students pick an upset, play round 11
and build their rankings. The Ranking Lab previews how changing the weights
affects team order, upcoming picks and hypothetical matchups. Students lock
a named formula and test its advance predictions against the Coaches Poll
and Elo. Saving round 12 completes Week 6 automatically. The poll carries
forward the student's vote. No second ballot or review acknowledgment is
required. My Rankings retains the formula, inputs and prediction history.
See the [Game Day architecture](docs/week6-architecture.md) and
[nine-sport calibration results](docs/week6-calibration.md).

**Week 5 — Who’s Number One?** opens after Board Meeting 1 confirmation and
the Week 5 unlock. Students compare teams through seven games, rank their
entire league and choose supporting evidence. The optional night off updates
the ASPN Coaches Poll while the student's team sits out. Overall and recent
records use a colon before the calculation, as in `5–2: 5 ÷ 7 = 71.4%`. See the
[poll, schedule and storage architecture](docs/week5-architecture.md).

**Week 4 — Board Meeting 1** opens after recruiting, lineup confirmation,
the first confirmed playing-time decision and the Week 4 unlock. Students
present their first five games, a signing, a starter comparison and their
playing-time decision. See [the opening report](docs/week4-architecture.md).

Both meetings start locked. **Start Week 4 Report** and **Start Week 8 Report**
on Team Home or in Front Office each open the builder after saving the
available evidence and its order. Students choose what to show, address a
fan concern and select a plan. **Prepare for Your Meeting** links directly
to the selected evidence. Each meeting produces a two-page handout and four
editable slides in the browser. Only a confirmed save completes the week.
Revisions preserve the previous confirmation. Neither meeting advances play.

**Week 3 — “Boom or Bust?”** Sequential instructor unlocks
include five permanent opening-season games, a results summary, ASPN sports
news, game logs, variability comparisons and ongoing playing-time decisions.
Week 3 starts locked and requires full recruiting and a confirmed Week 2 lineup.
Playing Time shows up to six measures suited to the position and each player's
recorded opportunities. **More statistics** lists additional valid comparisons.
Two-observation samples are flagged. Earlier saved evidence stays intact.
Team creation, team home and basic roster access remain available regardless
of weekly locks. The
[instructor dashboard](https://robertvandermolen.github.io/game/admin/) retains
Google-only authorization, anonymous account management and read-only progress
inspection. Private instructor documentation is maintained under ignored
`.local/docs/`.

Existing leagues keep their teams, rosters, statistics, portraits, budgets,
recruiting decisions and access codes. Generator versions preserve historical
data. Fresh leagues use [generator 4](docs/league-configuration.md). They add one
any-position signing beyond the required roles. Students can sign in any order.
The banner shows remaining funds and spots until the roster is full.
Recruiting History shows original funds, spending, unspent funds and individual
costs while available. Student recruiting and history close when recruiting
is complete and Week 2 is unlocked. The original records remain available for
instructor inspection and relevant Board Report evidence. Roster, profile and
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
| `site/assets/performance-options.js` | Shared selection rules for role-specific measures and observed samples |
| `site/assets/game-day.js`, `game-day.css`, `rankings.js` | Managed rounds, Ranking Lab, shared forecast calculations and ranking history |
| `backend/apps_script/Poll.gs`, `GameDay.gs` | Poll publication, managed simulations, locked formulas, forecasts and legacy ballot handling |
| `backend/apps_script/Board*.gs` | Meeting evidence, story ordering, validation and versioned archives |
| `site/assets/meeting.js`, `meeting-data.js` | Report choices, shared selection rules and private preparation |
| `site/assets/board-*.js`, `board-*.css` | Shared page layout, PDF, duplex printing, editable PowerPoint downloads and original-format reports |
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
returning players and all original recruits (15–25 per league). Signing changes the uniform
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
