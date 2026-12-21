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

## Weekly course progression (Week 2: “Overrated?”)

Team creation and customization, sport selection, login, team home and the basic
roster are always available. Week 1 governs recruiting, reports, interviews,
shortlisting, signing and permanent recruiting history. Week 2
governs rates, enhanced comparisons and starting lineup decisions. Instructor
unlocks remain independently configurable; student availability requires all
earlier weeks to be complete. Weeks 3–16
remain locked until their mechanics are implemented. Class defaults and league
overrides must preserve legacy permissions. Locking never removes progress or
invalidates saved choices. Enforce access in backend projections and mutations,
not merely through navigation.

Default player displays use raw totals. Derive rates only from appropriate raw
numerators/opportunities, show sample size and the calculation, and handle zero
or missing denominators as unavailable. Never divide an existing rate again.
Keep rate definitions and position eligibility authoritative on the backend for
all nine sport variants. New generation may vary opportunity counts; retain
versioned generation so saved leagues never silently change statistics.

Recruiting history retains every original candidate, distinguishing signed,
shortlisted and other available recruits. Availability does not mean a student
considered that player. Preserve original statistics, reports, costs and any
recorded interview history; mark earlier unrecorded activity unavailable.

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
prominent catch-up notice. If earlier work is locked, explain instructor access
is needed and keep the later card hidden. Locked, redacted progress gets neutral
waiting copy. Class unlock settings remain independent. Student tool availability follows
completion prerequisites; home presentation never changes saved progress or
infers due dates or grades.

Roster stat headings provide full names and concise sport-aware definitions on
hover, keyboard focus or the touch help control. Keep these popovers outside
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
completes with saved lineup confirmation. Later weeks require every earlier
completion, even if the instructor opens several weeks ahead. Unimplemented
weeks and unregistered future features fail closed. Enforce this in projections
and saves, and hide unavailable student tools and navigation. Preserve class
unlocks, league overrides and any legacy out-of-order decisions; do not reset
or manufacture progress. `record.weeks` describes configured access,
`record.progression` describes readiness, and `record.features` contains the
student’s gated tools. Keep catch-up notices based on configured class access.
