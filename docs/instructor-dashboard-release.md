# Instructor Dashboard release

The dashboard is part of the existing live game at
https://robertvandermolen.github.io/game/admin/.
Use **Sign in with Google** with the personal account that owns the private
Sheet. Account authorization is enforced by the existing backend; students
are not shown a dashboard link. No daily terminal, GitHub or Sheet work is
required. See the [instructor guide](instructor-dashboard.md).

## Deployment and preservation

The existing Apps Script deployment was updated to **version 6** on
2026-12-19 (Indianapolis time), keeping its project, deployment URL, owner
execution identity, anonymous transport, API version 1 and game save schema 3.
Google sign-in uses an owner-pinned identity, browser-bound one-time challenges,
private server-side token exchange, revocable sessions, a 45-minute absolute
expiry and a 15-minute idle limit. The existing private maintenance key remains
available as a separate instructor sign-in method.

Before deployment, private configuration, issued codes, source and raw records
were backed up under ignored `.local/backups/`. A complete Google Games tab copy
was created inside the original spreadsheet; sharing was visibly verified as
**Private to only me**. Private JSON backups include game records, administrative
metadata, global features and the Games image. Destructive operations stop when
a required backup cannot be confirmed. Credentials are excluded from downloads.

The existing public repository and GitHub Pages workflow still publish only
`site/`. The project path remains `/game/`; the separate personal Pages site is
unchanged. No local playable environment, alternate website, paid service,
subscription or billing account was introduced.

## Verification

All **256 automated checks passed**: 206 JavaScript checks and 50 Python checks.
Coverage includes all existing game/portrait/publication checks and new
administrative authentication, expiration/revocation, account lifecycle,
version conflicts, idempotent retries, private projections, feature overrides,
activity, backup handling and interrupted transaction recovery.

Live API checks used newly created, anonymous test accounts. They verified:

- Private instructor sign-in and rejection of unauthorized/student credentials.
- Single and bulk issuance, unique hash-only codes, and exact issuance retries.
- Explicit successful login tracking; refresh and instructor inspection do not
  count as student logins or change student timestamps.
- Independent same-sport leagues, onboarding, shortlists, signing and replay
  without charging twice.
- Disabling/reactivation, regeneration without losing progress, and reset while
  preserving the replacement code.
- Per-account recruiting lock/unlock, direct API enforcement and override removal.
- Semester creation, archive/restore/disable, private backups and activity filters.
- Graphical CSV codes authenticating only their corresponding fresh records.
- CSV-safe new code generation, with existing code formats still accepted.
- Server-side logout invalidating the corresponding instructor session.

Global feature defaults and their revision were preserved during live tests.
Global flag transitions were verified with isolated automated fixtures so the
original accounts were not affected by a live test toggle.

Chrome browser checks on the existing live website verified Google sign-in,
logout/re-login, account search and reversible sorting, fresh student onboarding,
team branding/creation, scouting reports, signing, saved funds after logout and
re-login, and roster filters/sorts surviving profile navigation. Instructor views
showed the saved student changes while the student's recorded login count
remained unchanged. No inspector action initialized a league or submitted a
student decision.

At **390 × 844 CSS pixels** in Chrome responsive emulation, navigation, account
search, inspection, read-only roster/player profiles, approved logos/portraits,
and the account-creation dialog worked. One account was issued through the
mobile dashboard; reveal/hide, copy and private CSV download were checked. A
private backup was also created and downloaded through the graphical interface.
Real-device Safari and other physical phones were not separately tested.

## Cleanup and remaining limits

Six temporary accounts were tracked separately from the original three, with
all mutations guarded against the original IDs. Their temporary semester and
all six live records were permanently removed after verification; private
backups and audit history were retained intentionally. The final comparison
passed: only the original three accounts remain, with identical code hashes,
enabled states, record versions and complete saved state. The original private
code CSV and instructor credentials are byte-for-byte unchanged. Global feature
values and their revision are unchanged. A final public-source scan found no
private credentials, issued live codes or private owner identity in published
source. Temporary source/credential transfer pages were removed.

Historical creation/login events that were never recorded remain unavailable.
The dashboard labels recorded logins and excludes legacy unknown histories from
its never-used count. Codes are available only at issuance/regeneration and in
private exports; stored hashes cannot be reversed. Full database restoration
requires reviewed maintenance rather than an automatic restore button.
The activity history retains the newest 20,000 events and reports its retention
boundary. Google quotas and the documented account/bulk-operation limits apply.
Future mechanics and hidden teaching attributes have not been invented.
