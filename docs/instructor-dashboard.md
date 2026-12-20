# Instructor Dashboard

Open [the SM 400 Instructor Dashboard](https://robertvandermolen.github.io/game/admin/).
It is part of the existing published game and uses the same private Google
Sheet and Apps Script deployment. There is no second game or local dashboard.
Students are not shown a dashboard link; authorization is enforced on the
server regardless of whether someone knows the URL.

## Sign in and sign out

Choose **Sign in with Google** when that option is configured, and use the
instructor's approved Google account. Google sign-in requests only `openid`
and `email` identity scopes. It does not request access to a student's Google
account, grades, or another database. The backend verifies the Google response
and pins the approved account's immutable Google subject. Another Google account
and every student access code are rejected.

The Google OAuth client uses the exact redirect
`https://robertvandermolen.github.io/game/admin/`. The current Google project
setup uses External audience mode; its test-user list is not the application's
authorization boundary. The backend's approved account and pinned subject are
the boundary. Google project/consent setup is separate from daily dashboard use
and must be completed before the Google button can work. It creates no billing
account or paid service.

If Google sign-in is unavailable, the existing **private instructor access key**
can establish an instructor session. Enter it only on the exact dashboard URL;
it is never embedded in public files or a URL. The server verifies its hash and
also rejects a student code used in its place. Keep the existing private key
and code records private.

Initial Google configuration has a one-time private bootstrap operation,
`admin.auth.setupGoogle`. It requires the existing master instructor key over
the existing verified HTTPS transport and is not exposed as a browser/dashboard
control. OAuth client secrets never enter public configuration, game journals,
or issuance receipts. Once configured, a private setup marker seals this
bootstrap against reuse. Any later OAuth-client or approved-account change
requires a reviewed private Script Properties update; ordinary dashboard use
does not require that maintenance step.

Sessions expire after **45 minutes**, with a **15-minute idle limit**, and have
an explicit **Log out** button. Session tokens and revealed account codes stay
in page memory and are cleared on logout; they are not saved in browser local
storage. The Google redirect uses a short-lived sign-in challenge/verifier,
cleared after its callback. Closing or refreshing the page can require signing
in again. Use **Refresh** to retrieve current information when returning to an
open dashboard.

## Dashboard and Accounts

The sidebar provides Dashboard, Accounts, Activity History, Game Controls,
Semester Management, Backups, Settings, and Logout. On a phone, use **Menu** to
open the navigation. Wide tables scroll horizontally and retain keyboard focus
and labeled controls.

Dashboard summarizes total, active, disabled, archived, created-team and
completed-recruiting accounts, recent recorded events, and global feature
availability. An account whose historical login information is unavailable is
distinguished from a newly issued account with no recorded login. Missing old
timestamps never establish that an existing account has never been used.

In **Accounts**, search by league ID or fictional team, filter by status, sport
or semester, and use column headings to sort. The dashboard retrieves additional
account pages as needed. Check individual rows or select all visible rows before applying
a bulk operation; review the displayed count before confirming.

**Create accounts** accepts a quantity from **1 to 30** and an optional semester
batch. Every account receives a unique random code; only its hash is stored.
New dashboard codes begin with a letter to avoid spreadsheet numeric/formula
coercion when exported, while all existing issued codes remain valid.
Newly issued codes appear in a masked issuance panel, where you can reveal,
copy, or download them as a private CSV. Save that CSV before leaving the page
or logging out. The dashboard cannot reconstruct a code from its stored hash
and does not display previously issued codes. Your existing private issued-code
CSV is preserved; downloading new codes does not replace that file.

**Export accounts** exports administrative account information, not stored
passwords, hashes, receipts or hidden raw state. The separate newly issued-code
CSV is sensitive and must be distributed privately. Neither export belongs in
GitHub, the public site, screenshots, Canvas grade data, or a shared public file.

| Operation | Effect on the live account |
| --- | --- |
| Disable | Prevents student access and preserves the code, team, league and progress. |
| Reactivate | Re-enables a disabled account. Restore an archived account first. |
| Archive | Preserves the league in its semester and disables student access. |
| Restore | Removes archival status and restores the account's prior enabled/disabled setting. |
| Reset | Clears sport selection, team identity and recruiting progress, while preserving the issued code and unrelated private fields. The game version advances. |
| Regenerate | Invalidates the old code and issues a replacement without changing the team, league, progress or game version. |
| Delete | Removes the selected accounts and game state from the live Games table. Their identifiers are not reused. Private pre-deletion backups and administrative audit history remain. |

Reset and regeneration require confirmation. Permanent deletion requires
stronger confirmation; for multiple accounts, type **DELETE followed by the exact
count**, such as `DELETE 5`. A private backup is created before every reset,
regeneration or deletion, including single-account operations, and before bulk
archival. If the backup cannot be confirmed, the destructive change stops.

## Inspect an account without changing it

Select a league ID to inspect its team identity, sport, roster, players,
statistics, scouting reports, recorded recruiting decisions, shortlist, payroll,
remaining recruiting budget, open positions and progress. **View as Student**
is a read-only inspection of the student's existing saved experience. It does
not create a team or league, sign a player, count a login, update a last-login
time, or submit a decision. Inspection of a not-yet-initialized account leaves
it not yet initialized.

Relevant activity recorded since this dashboard was introduced is shown with
the account. Current signed and shortlisted IDs can also be read from existing
saved decisions, but the dashboard does not invent their historical dates.
Instructor-only teaching mechanics that do not yet exist are explicitly marked
unavailable. No hidden ratings, future player outcomes or simulated teaching
opportunities are fabricated to fill that section.

## Game Controls

Global settings establish the default availability for every account. Supported
current controls are Recruiting, Team statistics, Advanced analytics, and Game
log. An enabled later section exposes only the tools or availability message
currently implemented; it does not implement future simulation mechanics.

Select accounts to apply individual overrides. An override can explicitly lock
or unlock a feature independently of the global default. **Restore default**
removes that account's override so it follows the global setting again. The
dashboard shows effective availability and the stored overrides separately.
Changing availability does not rewrite a student's roster or recruiting
choices. Recruiting locks also apply to direct backend shortlist/sign requests.

Future features can be registered in the instructor-side catalog and validators
as they are developed. Lineups, strategy, training, trades, financial management,
marketing and season simulation are not added by this dashboard, and future
teaching opportunities are not sent in student API responses.

## Activity History

Filter recorded events by account, event type, date range and sport. Dates and
times display in **America/Indiana/Indianapolis**. Events cover explicit student
login/logout, sport selection, draft/team creation, league initialization,
shortlists, signings, recruiting completion and administrative actions.
Refreshing saved state and instructor inspection are not student logins.

Tracking begins at the displayed **recorded-since** timestamp. Earlier account
creation and login history remain unknown where they were never recorded.
The application does not collect student names, emails, identification numbers,
IP addresses, physical locations, fingerprints or grades. Official grading
remains entirely in Canvas, outside this application.

The active activity history retains the newest **20,000 events**. When older
events are dropped, the API reports the boundary rather than suggesting the
history is complete. Take private semester backups if longer retention is
needed. Audit entries contain anonymous account IDs and allowlisted event
details, never plaintext access codes or session credentials.

## Semester Management

Create a named batch, then assign newly created accounts to it. Existing
accounts belong to **Existing accounts** unless assigned through a supported
future migration. Keep semester names organizational, such as `Fall 2027`;
do not use student identities.

Review the batch and affected count before disabling, archiving, restoring,
resetting or deleting its accounts. Batch operations validate the current
membership and versions; a changed membership requires refreshing the view.
Creating a new batch does not reset or overwrite any earlier semester. Archive
old accounts to preserve their leagues while preventing continued student access.

## Backups and recovery

**Backups → Create backup** saves a private snapshot in the existing restricted
spreadsheet. The dashboard lists backup metadata and lets the authenticated
instructor download its JSON. The download contains account-code **hashes**,
complete game progress, instructor metadata and feature state. It is a private
recovery artifact: never share it publicly, publish it, commit it, or put it in
`site/`. Hashes cannot recover lost plaintext codes; retain your private issued
code records separately.

There is no automatic full-database restore button. Restoring a raw snapshot
can replace newer progress and requires a reviewed recovery operation while
writes are paused. Archive restoration is a normal graphical account operation
and does not require restoring a database backup.

A network failure can occur after a change committed. If the dashboard says
**Operation not confirmed**, choose **Retry same operation**. Do not issue a
new create/reset/regenerate/delete request to retry it. The same request ID and
payload let the server replay the recorded result without repeating the change.
If the session expires, sign in again and inspect current accounts before
attempting any new change.

Plaintext newly issued codes are intentionally absent from recovery journals
and receipts. If creation or regeneration committed but its response was lost,
a successful retry identifies the affected accounts and reports that the codes
are unavailable. Explicitly regenerate the intended accounts, with confirmation,
to obtain replacements; their game progress remains intact.

Every administrative transaction runs under the same script lock as student
saves. It validates the complete proposed snapshot and both account/game
versions, writes and flushes a private redo journal, applies Games plus metadata
and feature changes, verifies them, and marks the journal complete. An
interrupted journal is completed before subsequent reads or writes. A stale
account or feature view is rejected; refresh it instead of overwriting newer
student progress. Sheets remains a small classroom storage system rather than
an unlimited transactional database.

## Configuration and limits

The dashboard uses the existing free Pages project, owner-executed Apps Script
and restricted Sheet, with no new paid hosting, subscription, billing setup or
student Google-account requirement. Avoid polling; pages load on navigation,
explicit refresh and confirmed changes.

- At most **999 retained account rows/permanent issued IDs** are supported;
  deleted IDs remain reserved to keep old audit entries unambiguous.
- Create at most **30 accounts** in one request.
- Select at most **100 accounts** in one versioned bulk mutation. This also keeps
  full versioned target lists within the existing 16 KiB request-body limit.
- Account and backup pages contain at most **50 entries**; activity pages contain
  at most **200 events**.
- Metadata and redo snapshots use private chunked Sheet storage, keeping each
  JSON cell below the Sheet cell size limit.
- Administrative receipts and per-account activity deduplication retain the
  newest **64 requests**. Create operations also require the current global
  administrative version, so a very old issuance retry cannot create duplicates
  after its receipt ages out.

These are application bounds, not increased Google quotas. Apps Script execution,
concurrency, Properties and Sheets service limits still apply. The expected
15–30 students per semester are the intended workload. Archived leagues consume
storage and read time; review capacity and private backups before approaching
the permanent-ID limit.

Google's published consumer-account limits include 20,000 URL Fetch calls per
day, 50,000 Properties reads/writes per day, six minutes per execution, and 30
simultaneous executions per owner. Each Properties value is limited to 9 KB;
the authentication store stops below that limit. Token exchange happens only
during instructor Google sign-in. Account tables use batched reads and explicit
refreshes instead of polling. Quotas can change; consult
[Google's current Apps Script limits](https://developers.google.com/apps-script/guides/services/quotas).

The backend accepts identity tokens only from its direct, TLS-validated exchange
with Google's fixed token endpoint, then validates the intended client, issuer,
expiry, browser challenge/nonce, and pinned instructor subject. It never accepts
an ID token supplied by the browser. This follows
[Google's server OpenID Connect flow](https://developers.google.com/identity/openid-connect/openid-connect).
The identity-only `openid email` scopes fall under Google's exception to the
seven-day test authorization expiry; the configured account allowlist and pinned
subject still enforce instructor access. See
[Google's audience guidance](https://support.google.com/cloud/answer/15549945).

Backend modules are `Auth.gs` (sign-in/session authorization), `Admin.gs` (pure
administrative rules), `InstructorAdapter.gs` (private persistence/backups), plus
the existing `League.gs`, `Core.gs` and `Code.gs`. Legacy Python instructor
utilities remain available for recovery and maintenance; normal dashboard tasks
do not require Python, GitHub, a terminal or direct Sheet editing.
The legacy Python game-record backup accepts up to 999 records with an 8 MiB
response bound. Dashboard backups additionally include instructor metadata,
feature state and the full Games image needed for administrative recovery.

## API and verification notes

Administrative actions use API version 1, UUID request IDs and an authenticated
instructor session. Their allowlisted namespaces are `admin.auth.*`,
`admin.dashboard.*`, `admin.accounts.*`, `admin.activity.*`, `admin.controls.*`,
`admin.batches.*` and `admin.backups.*`. Account mutations supply both the current
`accountVersion` and `recordVersion`; global feature changes use
`featureVersion`. Creation uses `adminVersion`. Old game saves remain schema 3;
separate private instructor metadata uses schema 1 and does not invent old
student history.

Pure and mocked tests cover authorization, private projections, code issuance,
regeneration, status changes, resets/deletion, batches, feature overrides,
concurrent versions, interrupted transaction replay and bounded audit retention.
Live Google sign-in, deployed transport, temporary-account lifecycle and mobile
acceptance were verified on the existing infrastructure. See the
[dashboard release record](instructor-dashboard-release.md) for the performed
checks, preservation results and browser limitations.
