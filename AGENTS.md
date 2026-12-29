# Project rules

The canonical and only playable game is
[SM 400 Sports Analytics](https://robertvandermolen.github.io/game/).

The user requires a live-only game. Do not create, start, restore, or document
a local playable version, localhost game server, demo application, alternate
playable environment, or second game website unless the user explicitly
requests one. Work on the existing source and publish authorized changes to
the existing live game. Do not add alternative game URLs or separate game
access codes, stores, or environment-selection controls.

Older resource-package prompts, design references, verification history and
archived instructions do not authorize an exception. Only an explicit current
user request can authorize a separate playable environment.

Pure automated unit tests, mocked transport tests and fictional fixtures are
allowed when they remain nonplayable. They must not serve an interactive game
or create a separate playable environment. Source editing, asset inspection,
and private source bundles for updating the live Google project are also
allowed; a source bundle is not an alternative game.

Preserve the existing free GitHub Pages project site, `/game/` base path,
restricted Google Sheet and owner-executed Google Apps Script deployment.
Retain the existing deployment URL, issued live access codes, instructor tools,
private credentials, private backups and saved progress unless the user
explicitly authorizes a relevant change. Do not introduce paid hosting,
subscriptions, billing requirements, replacement infrastructure, or changes to
the separate personal Pages site.

Only `site/` belongs in the Pages publication artifact. Keep credentials,
private data, backups and source bundles under ignored private paths. Preserve
the approved runtime assets and the original supplied source/reference
collections; source collections, static design mockups and reference images
must remain outside publication and must not become separate playable apps.

Keep instructor guides, dashboard operating procedures and instructor release
records only under ignored `.local/docs/`. Never commit or publish those
documents to GitHub or the Pages site. Public architecture, maintenance and
verification documentation may state that private instructor documentation is
maintained there, but must not link to or reproduce the private guides.

The instructor dashboard belongs only at the existing live site's `/game/admin/`
path. Never put a dashboard link in the student interface. Its source is public;
every administrative read and write must independently authenticate and authorize
the instructor on the backend. Student codes never authorize administration.
Keep Google OAuth client secrets, the instructor key, owner identity allowlists,
session hashes, raw game records, audit history and private backups outside
public source and student API projections. A public OAuth client ID and the
existing public Apps Script endpoint are configuration, not credentials.

Instructor dashboard sign-in is Google-only. Do not reintroduce an instructor
access-code, password or fallback login. Preserve private maintenance credentials
and tools separately; they are not a dashboard sign-in method.

Instructor sessions expire and are revocable. Keep session credentials only in
memory; a short-lived browser-bound OAuth state/PKCE verifier may use session
storage only during the Google redirect and must be removed on return. Never
persist instructor sessions or student access codes in browser storage.

All student accounts remain anonymous. Never collect student names, emails,
identification numbers, grades, grade calculations/conversions, or Canvas grade
data. Do not collect IP addresses, locations or device fingerprints. Official
grading remains exclusively in Canvas. Use Indianapolis time in instructor
displays. Mark historical information that was never recorded as unavailable.

Instructor inspection and View as Student are strictly read-only. They must
never initialize a league, count a login, alter login timestamps, save decisions,
or advance student progress. Track explicit successful student logins separately
from refreshes and reads. Instructor-only teaching information must remain on
the backend and must not be fabricated to populate the dashboard.

Preserve hash-only access codes. Reveal/copy/export a newly issued code only
from its issuance response; retain existing private code records. Never store
plaintext codes in Sheets, audit logs, operation receipts, or recovery journals.
Regeneration preserves progress; reset preserves the code. Disabling, archiving,
resetting and permanent deletion are distinct operations with clear safeguards.
Use both account and game revisions, durable idempotency receipts, the existing
shared script lock, verified private backups before destructive changes, and
recoverable transactions. No Sheets read may occur before acquiring that lock.

When live verification is needed, use temporary anonymous accounts on the
existing live backend, then remove only those test accounts. Never reset, regenerate, disable, delete,
log in to, or otherwise modify existing student accounts as part of testing
unless the user explicitly authorizes that specific change. Preserve all
existing game rows, issued codes, instructor credentials and private backups.


Keep verification proportional to the change. For small, reversible interface,
text or table-layout edits, prefer user verification and do not run automated
test suites unless requested. For functional changes, run the smallest relevant
set of meaningful checks. Broaden testing only when the change affects shared
behavior, authentication, storage, concurrency or unresolved failures. Preserve
the existing tests; do not run broad regression suites by default. Honor an
explicit request to skip testing for the current change.

## Loading feedback

Every save, login and step that waits for a result must show immediate progress.
Use the shared working buttons and status notices in `site/assets/working.js`
and `working.css` for future actions. Keep feedback visible in the active
dialog or viewport, use a short action-specific message, respect reduced motion
and prevent duplicate submissions. Clear the indicator on success or failure
and keep recovery controls usable. Never indicate completion before the
server confirms a save. Immediate local navigation needs no artificial delay.

## Weekly course progression (Weeks 1–15)

Team creation and customization, sport selection, login, team home and the basic
roster are always available. Week 1 governs recruiting, reports, interviews,
shortlisting, signing and permanent recruiting history. Week 2
governs rates, enhanced comparisons and starting lineup decisions. Instructor
unlocks remain independently configurable; student availability requires all
earlier weeks to be complete. Week 3 governs the opening five games, current-season
news, performance variability and playing-time decisions. Week 3 defaults locked.
Week 4 controls Board Meeting 1 and defaults locked. Week 5 controls the ASPN
Coaches Poll and defaults locked. Week 6 controls the managed rounds and
ranking system. Week 7 controls the coached game and Coaching Review. Week 8 controls
Board Meeting 2. Week 9 controls the Practice Facility and the next two official games.
Week 10 controls Game Plan and the next two fixtures. Week 11 controls the
Ticket Office and two home games. Week 12 controls Board Meeting 3. Week 13
controls the Training Room and two games. Week 14 controls the end of the
regular season and the Bracket Challenge. Week 15 controls the offseason
and final board meeting. Weeks 6–15 default locked. Week 16 has no separate
game assignment or unlock. The final exam is the presentation period.
Class defaults and league overrides must preserve legacy permissions.
Locking never removes progress or invalidates saved choices. Enforce access
in backend projections and mutations as well as navigation.

Default player displays use raw totals. Derive rates only from appropriate raw
numerators/opportunities, show sample size and the calculation, and handle zero
or missing denominators as unavailable. Never divide an existing rate again.
Keep rate definitions and position eligibility authoritative on the backend for
all nine sport variants. New generation may vary opportunity counts; retain
versioned generation so saved leagues never silently change statistics.
Show role-specific traditional totals during Week 1. From Week 2, compare
distinct eligible players with observed inputs and put conventional rates
directly in the lineup decision. Calculate pooled rates from complete raw
inputs, keep both denominators for OPS and use pitching outs for all inning
rates. Use nine innings for baseball ERA and seven for softball ERA. Preserve
legacy evidence verbatim and never backfill missing historical observations.

Recruiting history retains every original candidate, distinguishing signed,
shortlisted and other available recruits. Availability does not mean a student
considered that player. Preserve original statistics, reports, costs and any
recorded interview history; mark earlier unrecorded activity unavailable.

Use actual recruiting completion to control the team banner. Keep remaining
funds and open spots visible while recruiting, even if later weeks are open.
Once the roster is full, remove the budget and unrelated spending reminders.
Show the original budget, total spent and unspent funds in Recruiting History
whenever that tool is available. Preserve individual signing costs, financial
calculations, Board Report evidence and instructor access.

Each Week 2 lineup requires exactly three student decisions, each with a unique
eligible starter, an eligible alternative and a supporting rate. Snapshot both
players' raw statistics, denominators and rates on the server. Automatically
assign remaining roles without overriding student choices or duplicating a
player. Explain insufficient coverage without requiring purchases or new
recruiting. Keep drafts and confirmation persistent and editable. Record no
written justifications, grades or judgments about which choice is correct.

Keep discovery implicit: no recommended player, exposed teaching pattern,
combined rating, LLM evaluation or answer key in student projections. Instructor
inspection and lineup reporting remain strictly read-only. Extend meaningful
nonplayable tests across every sport and preserve existing regression coverage.

Team home shows one assignment card: the earliest unfinished week, only when
that week is unlocked. Completed and later weeks do not retain home cards.
Week 1 completes when recruiting is full; Week 2 completes only on saved lineup
confirmation. A later unlocked week with earlier work unfinished shows a
prominent catch-up notice for every implemented week, including Week 2 when
Week 3 is unlocked and all future weeks. Render the notice independently of the
assignment card so adding a new card cannot hide it. If earlier work is locked,
explain instructor access is needed and keep the later card hidden. Locked, redacted progress gets neutral
waiting copy. Class unlock settings remain independent. Student tool availability follows
completion prerequisites; home presentation never changes saved progress or
infers due dates or grades.

Every statistical label, including in profiles, assignment comparisons, game
logs, broadcast dialogs and rankings, uses the shared sport-aware definitions
on hover, keyboard focus and touch. Include the units, calculation, coaching
meaning and preference direction where relevant. Use static legends on exports. Keep these popovers outside
scrolling tables so descriptions remain visible. Once Week 2 is available to that student, the
selected statistic uses adjacent total/opportunity and calculated-rate columns,
both sortable; retain the formula and sample size. Week 1 still exposes totals
only, using the original roster table and adjacent player sidebar. Switch to the
full-width analysis layout only when Week 2 rates become available to that
student. Stat terminology is maintained in `site/assets/stat-help.js`.

Once a league has completed Week 1 recruiting and its effective Week 2 access
is unlocked, student Recruiting and Recruiting History close automatically.
Remove their navigation entries, lock placeholders and roster shortcuts; direct
URLs return to team home. The backend withholds the candidate/history projection
and rejects new recruiting actions, while preserving all saved records, weekly
settings, owned-player reports and instructor inspection. This lifecycle rule
supersedes general student review access to completed recruiting work.

Sequential access applies to all present and future course features. Register
each implemented week’s feature membership in `SportsStorage.weekRules` and
its authoritative completion fact in `LeagueCore.completion`. Week 1 completes with a full recruited roster; Week 2
completes with saved lineup confirmation; Week 3 completes with a saved, confirmed
playing-time decision. Week 4 completes when Board Meeting 1 has a saved
confirmation. Week 5 completes with the first confirmed ballot and its evidence.
Week 6 completes automatically when both managed rounds, the upset pick,
named locked formula, advance forecasts and results are saved.
Week 7 completes on a saved Coaching Review after
the coached final is posted. Week 8 completes when Board Meeting 2 has a saved
confirmation. Week 9 completes with a confirmed 60-minute practice
schedule and two posted official fixtures. Week 10 completes when both subsequent
fixtures have posted finals and saved tactical evidence. Week 11 completes
with two posted home finals and their sales. Week 12 completes on a
confirmed third board report. Week 13 completes with both Training Room
finals and their report. Week 14 completes after the regular season and
the final tournament round, with every prediction version and the recap
available. Week 15 completes when the server confirms all three offseason
contracts and saves next season's roster. The final report builder opens
immediately on that confirmation. Drafting or confirming the report has
its own status and never changes Week 15 completion.
Later weeks require every earlier completion, even if the instructor opens
several weeks ahead. Unimplemented
weeks and unregistered future features fail closed. Enforce this in projections
and saves, and hide unavailable student tools and navigation. Preserve class
unlocks, league overrides and any legacy out-of-order decisions; do not reset
or manufacture progress. `record.weeks` describes configured access,
`record.progression` describes readiness, and `record.features` contains the
student’s gated tools. Keep catch-up notices based on configured class access.

Every assignment, including future weeks, uses `renderWeekStatus` from
`site/assets/week-status.js` above its selection controls. Show a prominent
“Week N complete” notice as soon as the server confirms completion and on
every return to that assignment. Use the saved `progression.completedWeeks`
fact. Explain what can still change and the actual cutoff, if any. Distinguish
drafts and unsaved edits from confirmed work. Bring the notice into view on
confirmation. Keep completed assignments off Team Home. When the last signing
closes Recruiting, acknowledge it once on the redirect.


## Week 3: “Boom or Bust?”

`Season.gs` owns versioned pure simulation, sport adapters, recorded game logs,
statistics and playing-time decisions. `News.gs` owns event detection,
newsworthiness, selection and factual article templates. Keep those boundaries
when adding later course mechanics. Never use external content generation.

Only an eligible student's explicit season advancement mutation may initialize
current-season results. Request it only after the student presses **Simulate
First 5 Games** and include explicit confirmation in the mutation. Logins,
navigation, refreshes, reads, instructor inspection and View as Student never
advance the season. Use the pregame component in `site/assets/simulation.js`
for every simulation. Show actual fixtures, counts, opponent and bye details,
which confirmed plans apply and links back to available management tools.
Keep Week 7 interactive. Use one intentional action without a second dialog.
Persist the opening lineup and private simulation seed with the completed
opening games. Simulate the entire league through the student's fifth game,
respecting schedule byes, and stop before the student's sixth game. Keep future
outcomes and private simulation inputs outside student projections. Relocking,
refreshing, logging in or editing a Week 2 lineup never rerolls recorded games.
Use the shared lock, game revisions, durable request receipts and existing
verified transaction journal. Interrupted advancement must recover the same
complete result before another request can proceed.

Current-season results, news, comparisons and decisions require effective Week 3
access and both earlier completion facts. Never include any of those fields in
ineligible student payloads. Keep recruiting statistics and earlier seasons
intact and visibly separate. Published news persists with simulated Season Day
dates; every factual claim must be supported by recorded events. Do not invent
quotes, injuries or teaching judgments. New event types can extend the news
registry without changing the publication pipeline.

Analysis distinguishes participation with zero from no appearance and undefined
rates. Use sample standard deviation with n-1; use “Average” in student copy.
Use only position-appropriate statistics and compare a recorded starter with an
eligible reserve. Show observations and opportunities, shared-scale dot plots,
stack repeated observations, and target frequencies for either preference
direction. Historical frequency is not a guaranteed future probability.

For new Playing Time choices use the shared performance-options.js rules
on the server and in the interface. Require at least two valid observations
per player. Omit duplicate measures, identical flat series and comparisons
without meaningful opportunities. Keep a real zero when the other player
produced a different result. Show up to six relevant statistics first,
favoring three or more observations each. Flag two-observation samples and
put remaining eligible measures under **More statistics**. Retain saved
choices and original evidence even when they no longer pass a new filter.

The first confirmed Week 3 coaching decision permanently completes the
assignment until an explicit reset. Retain the original player histories,
roles and comparison. Keep Playing Time editable whenever the student has
instructor-controlled access to Week 3, including after later weeks open or
finish. A later draft never clears completion or replaces the active confirmed
plan. On simulation, capture the applicable confirmed plan and actual starters
for each game. Never change a result, in-progress game, published report or
review to reflect later edits. If a different lineup changes the roles, explain
that the plan pauses for those games. Game 6 waits for the explicit Week 5
simulation action. Do not require purchases, recruiting, written explanations,
manual calculations or a revised Week 2 lineup. Preserve
confirmed choices during relocking and backend schema upgrades. Instructor
season and assignment inspection is strictly read-only, including locked saves.

Keep the compact record below the Sheets cell limit. Future expansion must add
versioned bounded season segments/private storage before growing a record past
that limit; do not discard historical games or silently rerun an older engine.
Pure or mocked tests must cover all nine sports, news facts, statistical
invariants, eligibility, persistence, idempotency and read-only inspection.


## Instructor week resets

The instructor may explicitly reset one account to the beginning of an
implemented week. Clear the selected week and every later implemented week;
preserve earlier work, team identity, sport, the access code, account status,
private league seed, generator version, portraits, unlock settings and unrelated
private fields. Week 1 restores recruiting choices and its original budget;
Week 2 clears lineup decisions and dependent season records; Week 3 clears its
season games, news and coaching decisions. Week 4 clears the draft and confirmed
report, including its archive. Week 5 clears the extension segments, ballots and
poll history. Week 6 removes the managed rounds, schedule draw, ranking work,
forecasts, dependent poll editions and any legacy Week 6 ballot or draft.
Restore the exact Week 5 checkpoint, including whether the bye was played.
Week 7 clears the coached game, dependent results and review and restores
the Week 6 checkpoint.
Week 8 clears only Board Meeting 2 and any later dependent work.
Week 9 clears the practice data, later games, recordings and dependent work.
Preserve the original Week 7 archive and Week 8 board evidence.
Week 10 clears only Game Plan fixtures, recordings and dependent results. Restore
the Week 9 checkpoint, practice schedule, films and original report.
Week 11 clears the ticket ledger, sales, home games and their recordings.
Week 12 clears Board Meeting 3, retaining the two home finals and sales.
Week 13 clears Training Room plans, results, report and recordings.
Week 14 clears the regular-season finish, regional field, predictions,
postseason results and recap. Restore the season through the second
Training Room final. Week 15 clears the offseason market, tentative offers,
confirmed roster and final board report, including drafts and frozen evidence.
Preserve the entire Week 14 checkpoint, completed season, original roster,
prior financial records and all three earlier board reports. Each reset
also clears all later dependent work.
A subsequent eligible student visit uses the retained seed and lineup, so an
unchanged setup reproduces the same opening results. Only an explicit reset
can clear those results. Reading, relocking or changing a lineup preserves them.

Every reset needs an authenticated instructor, a read-only preview of affected
work, exact typed confirmation, both current account and game revisions, and a
verified private backup before the existing recoverable transaction. Clear
student save receipts so a pre-reset pending request cannot restore erased
choices. Preserve audit and backup history; record the selected and affected
weeks. Inspection and View as Student never offer or invoke reset actions.

Each new implemented week MUST register its progress detector and clear handler
in `WeekResetCore` alongside `SportsStorage.weekRules` and
`LeagueCore.completion`. Its handler must clear all of that week's dependent
records without touching earlier work, and its tests must cover cascading resets.
An implemented week missing reset rules blocks its own reset and every earlier
reset that could leave unknown dependent progress behind. Unimplemented weeks
remain unavailable. Instructor operating documentation stays in `.local/docs/`.


## ASPN Sports Central and Press Row

Week 3 media belongs to the existing `currentSeason` feature and inherits all
sequential completion and unlock gates. Team Home contains one compact ASPN
Sports Central featured story and an independent ticker; complete chronological
coverage belongs in Press Row. Never restore the oversized Sports Wire grid.
ASPN means All Sports Programming Network. Keep its original red-and-white
broadcast identity and the distinct fictional outlet voices. Students cannot
post or communicate through Press Row.

Derive the versioned media edition from recorded public game facts, actual
schedule identities and publication-round standings. Reading a new edition must
never rewrite a saved archive, rerun a simulation, change progress or count a
login. Retain existing packed and legacy articles losslessly. Upcoming coverage
contains no outcomes; completed games are Finals, never live. Meaningful local
stories, rivalries, streaks, rematches and league developments outrank routine
reserve observations. Prevent repeated player, category and event wording.
Future mechanics add registered event detectors and outlet templates only when
those mechanics exist. Do not invent quotes, injuries, controversies or causes.

Use approved team logos, player portraits and existing jersey fallbacks. Keep
carousel controls, focus and hover pausing, reduced motion, touch gestures and
independent ticker controls accessible. Dispose all media timers and listeners
on rerender, navigation, logout and session expiry. Keep instructor inspection
and View as Student strictly read-only. Verify all nine sports and compatibility
with already-simulated leagues.


## Week 4 — The Board Meeting

Board Meeting 1 requires its own unlock and all three previous completions.
It does not advance the season. The report may show bounded historical extracts of earlier work when a completed week is subsequently relocked.
Keep those extracts separate from the interactive tools and full projections.
Report choices are student-selected. Never generate arguments or recommendations.
Revisions leave the last confirmed edition in place until reconfirmation.

Board.gs owns the server evidence and versioned archive. Keep confirmed reports
reproducible from their own selected facts. Reprints must never depend on later
games or a later roster. Use the shared board layout for preview, print and
browser-generated PDF. Never store PDFs, session data or private record fields
in a report. No student identity, assessment text or grade belongs in it.
Register future meetings separately when implemented and preserve existing
formats. Add bounded storage before expanding beyond the current cell limit.


## Week 5 — Who’s Number One?

Require the Week 5 unlock and all four previous completion facts. Only an
eligible student pressing **Simulate 2 Games** in Coaches Poll can start
games 6 and 7. Use the latest confirmed starting lineup and applicable
confirmed Playing Time plan. The optional bye requires its own action. Preserve the opening five observations and
Board Meeting 1. Keep the optional night off separate from completion.

Rank every team once and require server-derived evidence for the first team
to publish. Never prefill votes or expose coach formulas. Keep each edition,
its ballot, evidence and voting totals. Later polling never reopens Week 5.
Use recorded games for standings, pooled schedule and win quality
calculations, head-to-head comparisons and media. Never force movement.
Keep poll access independent of earlier relocks while withholding detailed
game logs and media when currentSeason is locked.

Use a colon between a record and its calculation in overall and recent
evidence, including soccer draws. Accept the original separator on older
records. Preserve saved evidence, arithmetic and unrelated separators.

Keep additional season and poll history in bounded versioned segments under
the shared transaction journal. Preserve legacy rows, private columns and
complete backup and reset behavior. See docs/week5-architecture.md.

## Week 6 — Can You Beat the Experts?

Keep “How Much Is an Upset Worth?” as the course topic. Require the Week 6
unlock and five earlier completions. Play a pending night off only on the
student's explicit action. Reuse a completed bye and show its recorded recap.
Keep the assignment to three stages across all nine sports.

1. **Pick an Upset** requires one team ranked lower by the Coaches Poll or
   Elo. Save the actual starters, applicable Playing Time plan, advance picks
   and round 11 finals. Show the outcome and ranking changes.
2. **Build Your Rankings** lets the student preview relative factor weights,
   a sport-specific margin cap, current rankings and upcoming picks. Keep
   hypothetical matchups and retrospective tests separate from official
   accuracy. Lock a valid named formula and its round 12 forecasts before play.
3. **Put Your System to the Test** saves the second managed lineup, round 12
   finals and forecast comparison. Complete Week 6 on that successful save.
   Never require another ballot, evidence choice, review acknowledgment,
   reflection or accuracy threshold. Recognize equivalent legacy progress.

Carry the actual Week 5 vote forward while simulated coaches vote again.
Identify automatic carryovers and preserve authentic historical second
ballots. Keep unsubmitted legacy drafts private and out of the tally.
Preserve the locked formula, inputs and forecast history for later games.
Score only decisive games with unique picks. Compare systems head to head
only on common decisions. A disagreement alone does not establish an upset.

Version form, participation and scheduling changes for new leagues. Use only
completed evidence to schedule unannounced opponents after round 11. Preserve
existing schedules, balanced rotations and the round 13 coached fixture.
Never let a personal prediction or formula affect play. Keep lineup and
playing-time consequences, genuine uncertainty and mathematical integrity.
Measure variety across fictional leagues without forcing a result, retrying
a simulation or exposing private scenarios. See docs/week6-architecture.md
and docs/week6-calibration.md.

## Week 7 — Do You Play It Safe?

Require the separate Week 7 unlock and all six prior completions. Coach the
next scheduled student fixture with the actual venue, eligible lineup and
applicable playing-time plan. Only explicit student actions can start play,
commit a decision, post the final or save the review. Batch recorded events
up to each unresolved call. Keep future outcomes and private inputs off the
client. Replay, skipping, inspection, refreshes and relocks cannot resolve
decisions, reroll events or post a result.

Require eight personal decisions on newly started games. Advance assistant
plays in server batches and offer full playback on demand. At eight calls,
offer 0%, 25%, 50%, 75% or 100% of eligible opportunities, initially 50%.
Return control before critical late plays by default, including at 0%.
Honor an explicit opt-out. Only personal selections count toward the eight calls. Film Room and
Week 8 practice evidence may use any verified sequence, including staff calls. Keep completed and unfinished three-call
archives on their original engine. New starts after reset use current rules.

Use the same event history for overhead animation, player statistics, scores,
commentary and win estimates. Preserve the approved tactical preview and
stationary transition into live action across all nine sport variants.
Keep estimates and outcomes distinct. Retain each situation, all options,
conditional forecasts and actual changes. Never preselect or grade a play.

Post the coached result exactly once through the existing season pipeline.
Never simulate a second result for that fixture. Preserve previous ranking
and poll snapshots. For continuous games, review the entire posted recording once and save up to
three distinct verified clips with sport-specific practice menus. Keep gameplay
and background saves independent of film selection. Schedule Practice saves one
situation and one emphasis for 30 minutes. Keep earlier engines and all saved
Defend and Reconsider reviews on their original paths. Retain the
archive for Week 8 without automatically opening it or collecting written responses.
See docs/week7-architecture.md.

## Week 8 — Board Meeting 2 and shared report rules

Require the independent Week 8 unlock and all seven earlier completions.
Freeze the reporting window at the coached final. Preserve recorded poll
editions, locked forecasts, eligible results and the exact practice plan,
supporting situation and tradeoff. Preserve the original Defend and
Reconsider calls for legacy reviews. Separate pre-call evidence, observed outcomes and the
student’s current view. Keep both reports independent of season advancement.

Build new Week 8 evidence from the original vote, saved ranking system and
actual forecasts and results. No second ballot or change of opinion is
required. Preserve authentic earlier votes and all started and confirmed
reports with their own frozen evidence.

Assign evidence order only on explicit start, using anonymous counts and
seeded ties. Save the choices, alternatives and private preparation sources
with each meeting. Keep the opening report limited to the first five games
and decisions through Week 3. Preserve earlier formats, originals, reopening
and exports. Keep rehearsal directions off handouts and visible slides.
For Meetings 1 and 2, use two Letter pages and four editable slides with
presenter notes. See
docs/week4-architecture.md and docs/week8-architecture.md.

## Week 9 — Did It Actually Work?

Use the original Week 7 drill when recorded. Preserve legacy reviews.
Keep the practice model private and separate practice observations from official
statistics. Show all three staff proposals and the allocation controls together.
Evidence exploration is optional and preserves unsaved edits. Keep older
experimental records private. Never require or simulate extra sessions.
Freeze each started game's schedule and retain the original two-game report
when the student changes future practice. See docs/week9-architecture.md.

For each student fixture from Week 9 onward, except Week 14, use the shared
choice of Play Game or Simulate Game. No personal calls or additional review are
required. Retain Week 7's eight-call rule. Store film by fixture and
load it on demand. Never change modes midgame or post another final.

## Week 10 — Pick Your Poison

Require all earlier completion facts and the separate Week 10 unlock. The
Game Plan slider controls independent assistant choices at eligible moments.
A personal call takes priority. Opponents use only scouting information and
completed actions. Keep classification and scenario selection private.
Use one required break per game in either mode. Retain the original and
resumed mixes, manual calls, opposing responses and actual outcomes for the
automatic report and Week 12. Never require a strategy change, review or
extra submission. See docs/week10-architecture.md.

## Week 11 — Fill the Seats

Freeze the selected price and promotion for each home game when play
starts. Reveal the actual sale with the final. Preserve the historical
ledger, both sales and the financial comparison. Ticket choices never
affect play. See docs/week11-architecture.md.

## Week 12 — The Third Board Meeting

Close the reporting period at the second Ticket Office final. Freeze
the evidence bank on the first save. Retain the selected graphs,
recommendations and confirmed report when a student starts a revision.
Use the same evidence for preview, print and exports. This meeting never
advances the season. See docs/week12-architecture.md.

## Week 13 — Running on Empty

Use the Training Room to confirm three workload choices for each of two
games. Retain the original observations, fitted lines, instructions and
recorded performances. Keep practice samples distinct from official games.
Freeze the instructions at kickoff and allow changes for the second game
before it starts. See docs/week13-architecture.md.

## Week 14 — Can We Make the Playoffs?

Week 14 is the exception to individual game controls. One explicit action
finishes the remaining regular season across the league. Each subsequent
simulation settles exactly one tournament round of four, four, two or one
games. Never stop for coaching, simulate on a read, or let picks affect scores.
Preserve the real league in the North and the three generated regional
leagues. Qualification, the bye, elimination and accuracy never gate completion.

Require a full 11-game prediction sheet before the opening round. Archive
the picks before each simulation. Lock surviving picks even when their
opponent changes. Only impossible picks reopen. Show replacements ready to
make in gold and replacements still editable this round in purple. Clear
only downstream picks that become invalid. Keep the backend authoritative.

Compare original and updated accuracy over all 11 games, using the last
permitted pick before each game for the updated total. Score the four
versions over the 11, 7, 3 and 1 games still to come. Keep all final
standings, the roster, tournament results and prediction evidence for
the offseason and final board report. See docs/week14-architecture.md.

## Week 15 — Is It Worth It?

Require the Week 15 unlock and all fourteen prior completions. Keep the
professional league setting across all nine sports. Offer three distinct
positions with one current player each and five actual free agents from
the league. Prefer expiring one-year contracts. Use mutual options for
early endings and renew other expiring contracts at existing pay. Preserve
every historical contract and the completed season. No further games occur.

Use observed regular-season appearances and position-specific measures.
Show sample sizes and complete inputs, including both OPS denominators and
pitching outs. Never infer injury history from missed appearances. Keep
existing portraits, jersey numbers and sport-specific uniforms. Show free
agents in their former colors and selected players in the student's colors.

Keep the signing fund separate from committed payroll. Remove all three
prior salaries before adding each selected offer once. Reserve the cheapest
available contract at each unfilled position. Show the exact shortfall for
blocked choices and recheck every draft and confirmation on the server.
Save tentative picks in the background and let students revise them until
**Confirm Roster & Open Board Meeting** succeeds. Keep the confirmed
roster immutable and separate from the completed season.

Open **Should We Renew Your Contract?** immediately under Week 15 access.
Use the existing board builder with four student-selected exhibits, all
three contracts and the payroll summary. Freeze evidence on the first
report save. Preserve prior confirmations during revisions. Keep procedural
preparation cues off the handout and projected slides. Generate two Letter
pages and six editable slides with presenter notes. Never require a written
defense or provide the student's conclusions. See docs/week15-architecture.md.
