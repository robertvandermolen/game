# Recruiting release verification

Release work began on 2026-12-19 with explicit approval to update the existing
free GitHub Pages and Google Apps Script infrastructure.

## Changes and offline verification

Roster and recruiting boards combine position filters with stable numeric or
alphabetical sorting. Repeated header clicks reverse direction; an arrow and
accessible sort state show the current order. Mobile sort controls cover every
column, including compact-view columns. Each board keeps its own filter/sort
settings when returning from a player profile or report. Evaluation-method
qualifiers were removed from student-facing labels; instructor locks remain.
Player generation, scouting reports and interviews were not revised in this
improvement step.

Commands:

```bash
node --test tests/*.test.mjs tests/*.test.cjs
python3 -m unittest discover -s tests -p 'test_*.py'
git diff --check
```

Results: 152 Node tests passed, one opt-in local HTTP integration test skipped,
and 45 Python tests passed. The existing local HTTP integration acceptance and
all 247 approved portraits were previously checked separately. New controller
and helper tests cover all nine sport variants, reversible sorting, combined
filters, independent boards, profile/back restoration and mobile controls.

## Backups and Google upgrade

Before live changes, a private raw snapshot of all three game records and
private copies of the existing application configuration, code CSV, Google
project metadata and initialization records were retained under ignored
`.local/backups/`. The exact previous Google script source and deployment
version 2 were retained for rollback. No credentials or backup contents belong
in this document or publication artifacts.

`backupAndMigrateRecruiting` completed successfully and created a full private
Games backup tab before its additive schema-3 migration. The existing deployment
was updated to version 4 with the same URL, owner execution and access settings.
Google Sheets still reports the spreadsheet as private to its owner.

A second private snapshot confirms all three game IDs, access-code hashes,
enabled flags, record versions, timestamps and existing state values were
preserved. Only the additive schema defaults changed. The existing `league-003`
softball organization is excluded from mutating acceptance tests. The unused
fictional `league-001` and `league-002` records were used for verification,
then reset after another private backup, preserving their codes.

The first live competing-save check exposed a pre-lock readiness read that
could prime a stale Sheets cache. Version 4 moves readiness checks under the
same lock as the version read/write and rejects any unlocked repository access.
New regressions model separate executions with cached read-ahead snapshots,
and the repeated live pair accepted exactly one update. All pending Sheet
writes still flush before releasing the lock, as described in Google's
[Lock documentation](https://developers.google.com/apps-script/reference/lock/lock)
and [batching/cache guidance](https://developers.google.com/apps-script/guides/support/best-practices).

## Publication and live acceptance

Pre-publication checks found no actual instructor token, student code or
stored production code hash in candidate repository files. The Pages workflow
publishes only `site/`; private files, source archives, references and
review-only portraits remain excluded. Only the approved 247 photo/mask pairs,
renderer, local font and license are included; baseball and softball keep jersey
fallbacks.

The [published game](https://robertvandermolen.github.io/game/) was deployed
successfully by the existing GitHub Actions workflow. Acceptance was performed
in native Chrome on 2026-12-19, including a separate Incognito session and a
390×844 phone viewport.

| Check | Observed outcome |
| --- | --- |
| Live transport and onboarding | Pages sent requests to the existing Google API and read redirected responses; sport, draft and final team creation saved |
| Roster controls | Default All positions, SF filtering, numeric salary ascending/descending, row selection and profile/back restoration passed |
| Recruiting controls | Position, shortlist and cost sorting combined; returning from a report retained the filter, shortlist view, selection and order |
| Mobile controls | Roster and recruiting sort selectors and direction buttons worked with keyboard input; the phone layout kept names, controls and costs readable |
| Signing | Shortlist saved, confirmation showed $100,000 cost/$320,000 remaining, and the confirmed roster moved from 9/12 to 10/12 exactly once |
| Saved retrieval | Fresh Incognito login restored the signed player, 10/12 roster and $320,000 balance from Google |
| Independent leagues | Two same-sport accounts had different identities, rosters and candidates; the second retained 9/12 and $420,000 when the first signed |
| Authoritative validation | Forged record target, student-as-instructor token, forged price and stale signing were rejected |
| Duplicate signing | Exact replay of the live signing request returned the same version, balance and one player without a second charge |
| Concurrent edits | Paired same-version shortlist writes accepted one update; persisted state advanced once and matched the winning request |
| Completed round | Remaining affordable signings produced 12/12 and $135,000; a fresh live login showed YOUR ROSTER IS READY |
| Instructor controls | Team stats unlocked and opened after an instructor command; reversal relocked both its button and direct URL; other locked sections stayed locked |
| Feature data isolation | Raw snapshots before/after unlock/relock contained identical student rows |
| Publication | Seven deployed assets byte-matched source, including a photo, mask and original license; five private/source/unapproved paths returned HTTP 404 |
| Final reset | league-001 returned to sport selection at version 32 and league-002 at version 8; all original codes/hashes survived; preserved code 001 reopened fresh sport selection |
| Existing progress | league-003 remained exactly equal to its post-migration baseline, including version 19 and its softball organization |

The complete 14-code CSV was byte-for-byte unchanged during deployment. Use
its `live` rows and their `gameUrl` for the published website; isolated local
review codes remain local. No private configuration, credentials, code lists,
backups, instructor data or unapproved portrait collections were published.

## Remaining limits

Browser acceptance used Chrome and basketball. All nine sport variants passed
automated sorting/filtering/controller checks, but Safari, Firefox and a second
physical device were not tested. Phone emulation checks layout and controls,
not physical-device performance. Classroom-scale load and quota exhaustion
were not stress-tested; temporary busy/uncertain saves retain the existing safe
retry path. Baseball and softball retain jersey portraits pending photo
approval. Hosting and storage remain the existing free Pages/Sheets/Apps Script
setup, without a new paid service or subscription.
