# Recruiting upgrade, backup and rollback

This records the earlier recruiting rollout. Private instructor documentation
for the current instructor-enabled backend is maintained under ignored
`.local/docs/`. Keep all seven source modules and the current Apps Script manifest,
including the external-request scope used solely for Google sign-in token exchange.

The first recruiting round was upgraded to save schema 3 on 2026-12-19,
following the procedure below. Apps Script deployment version 4 also moves
all Sheet readiness checks and reads inside the script lock. See [release verification](recruiting-release.md)
for the private backup and acceptance record. Keep the existing Sheet, access
codes, Script Properties, deployment URL, and instructor configuration.

Save schema 3 is additive. API requests remain `apiVersion: 1`; a record's
`version` is its independent optimistic concurrency counter. Stored schema 1,
2, and legacy unversioned states remain readable. Reading a record neither
initializes a league nor rewrites old state. A finalized team's first explicit
`student.league.initialize` creates its league and increments its version once.
A repeat initialization of an existing league is read-only. The website calls
this action on team home, with the normal pending-save/retry controls.

## Backup and upgrade the existing deployment

Schedule maintenance while students are not submitting changes. Do not rerun
Python `setup`, clear Games, initialize replacement rows, or rotate credentials.

1. Retain private copies of the instructor configuration and issued code CSV.
   Record the current deployment version and keep its previous source files for
   rollback. Preserve all current Script Properties. Feature settings, if any,
   live in `RECRUITING_FEATURES_JSON`; keep a private copy of its exact value too.
2. Open [Apps Script](https://script.google.com/home) and select the **existing
   Sports Analytics Storage API project** associated with the current deployment
   URL. Do not create a second project through the spreadsheet's Extensions menu:
   a separately bound project would have a different script lock. The existing
   deployment was prepared with Core and the adapter combined in `Code.gs`.
   For that layout, replace **all** contents of `Code.gs` with the prepared
   combined source in `.local/deployment/AppsScript.gs` (League, Week2, Core, Admin, Auth, InstructorAdapter, then Code). Regenerate that private deployment source bundle after
   any source edits:

   ```bash
   mkdir -p .local/deployment
   cat backend/apps_script/League.gs backend/apps_script/Week2.gs backend/apps_script/Core.gs backend/apps_script/Admin.gs backend/apps_script/Auth.gs backend/apps_script/InstructorAdapter.gs backend/apps_script/Code.gs > .local/deployment/AppsScript.gs
   ```

   Alternatively, use seven separate files containing the repository's
   `League.gs`, `Week2.gs`, `Core.gs`, `Admin.gs`, `Auth.gs`, `InstructorAdapter.gs`, and `Code.gs`, after removing the old combined
   definitions. Save once; never retain duplicate global definitions. Preserve
   all project properties and the existing deployment. Use this procedure only
   for an authorized backend update.
3. In that editor run `backupAndMigrateRecruiting`. Before touching the active
   JSON column, it copies the complete Games tab—including extra columns,
   formulas, formatting, hashes and unchanged raw state—to a private
   `Games_backup_<timestamp>_<suffix>` tab in the same restricted spreadsheet,
   and flushes that backup. It validates every record before writing, preserves
   unrelated private state, identity, enabled flags, receipts, timestamps and
   record versions, then verifies the saved results. It adds schema defaults;
   it does **not** create student leagues or change instructor feature settings.
4. Check the returned backup-tab name, record count and schema version 3. Confirm
   the backup exists and the execution completed. Stop on any error. Source edits
   and this editor function do not update the public web-app deployment.
5. Only after review/authorization, choose **Deploy → Manage deployments → Edit
   → Version: New version → Deploy** for the existing deployment. Retain its
   URL, owner execution identity and anonymous access; keep Sheet sharing
   Restricted. Archive other active web-app deployments running older rules.
6. With the upgraded backend, run `python3 tools/instructor.py backup` to write a
   separate permission-600 raw snapshot in ignored `.local/backups/`. Never
   publish its contents. On a designated fictional test record verify readable
   browser responses, refresh/re-login, independent browser retrieval, a signed
   player and remaining funds, receipt retry, stale-write rejection and feature
   locks. Local tests do not establish Google's browser/CORS behavior.

`backupAndMigrateOnboarding` remains as an editor compatibility alias for the
schema-3 backup/migration function. Migration can be repeated: every invocation
first creates a backup, and already normalized records need no rewrite.

## Rollback

Pause all student writes. Keep the latest Games tab and feature-property value
as an additional private backup before attempting recovery. Restore the prior
source and deployment version saved in step 1. **The previous schema-2 code does
not understand schema-3 saves**: do not point that code at current schema-3 JSON.
Review and restore the complete pre-upgrade Games backup into the active Games
name under the same project's script lock, preserving all columns and row
identity. Confirm hashes, enabled flags, versions and record counts against that
backup, then restore the saved feature property if it changed. Restoring the
pre-upgrade snapshot loses any recruiting decisions made since that snapshot;
retain the later backup for reconciliation. There is intentionally no automatic
restore/reset command. Verify on a fictional record before reopening access.

If the issue affects only a later feature, disable that feature instead of
restoring student data. This leaves leagues and recruiting decisions intact.

## Instructor feature controls

Scouting reports, last-season player statistics and preset
interviews are available in week 1. Later features default to disabled:
`teamStats`, `advancedAnalytics`, and `gameLog`. Their UI shows a lock with
“Unlocks later in the semester” and checks direct routes. Enabling a later
feature exposes only the currently available semester preview; future
simulation and advanced analysis are outside this milestone.

These settings use one Script Property containing flags, a separate
`featureVersion`, and bounded retry receipts. Student row versions/data are
unchanged. The instructor token is read privately by the existing local tools;
student credentials cannot call these actions.

```bash
python3 tools/instructor.py features list
python3 tools/instructor.py features enable --feature teamStats --expected-feature-version 0
python3 tools/instructor.py features disable --feature teamStats --expected-feature-version 1
```

Use the actual `featureVersion` printed by `features list`; the numbers above
illustrate a fresh installation and its reversal. Concurrent stale changes are
rejected. An uncertain feature change keeps the exact private retry journal;
use `python3 tools/instructor.py retry` rather than issuing another change.
After toggling a setting, students refresh/re-login to receive its new flags.
Pass `--local-dir <existing-private-directory>` before `features` when needed.
Never put credentials in command arguments or public frontend configuration.

## Authoritative save contract

All student actions include a UUID `requestId` and private `accessCode` in the
POST body. `student.league.initialize` requires `expectedVersion`;
`student.league.shortlist` adds `playerId` and boolean `selected`;
`student.league.sign` adds only `playerId`. Unknown fields, including client
prices or player statistics, are rejected. The server derives the authorized
row from the code, computes costs and role feasibility from its versioned
league, and writes compact decisions plus its receipt atomically in one state
cell while holding the script lock. A signing cannot leave an unaffordable or
positionally impossible completion. A replay never deducts money twice.

League seeds are independently generated private UUIDs, checked for collisions
with every stored seed, league ID and organization ID; a separate UUID identifies
the league publicly. Public projections omit seeds, raw state, hashes and
receipts. Student opponent data is a summary containing `id`, `team`,
`lastSeasonRecord` and `rosterCount`; full opponent rosters/reports remain
reproducible on the server. `admin.list` deliberately omits the `league` field,
returning compact identity, onboarding status and feature flags rather than
every team's generated reports. Only compact league state/decisions and persistent portrait assignment
are stored; reports, rosters and histories are generated deterministically.
Python instructor lists intentionally project identity/onboarding/feature
settings without printing league reports or arbitrary private response fields.

Instructor actions are `admin.features.get` and `admin.features.set`; the latter
accepts `feature`, boolean `enabled`, and `expectedFeatureVersion`, using the
same request-ID receipt pattern. There are no later-feature mutation/data
endpoints in this milestone. Classroom work and grading stay in Canvas/offline.

The independent weekly progression introduced in Week 2 supersedes the earlier
primary feature-by-feature interface. See [current architecture](week2-architecture.md).
