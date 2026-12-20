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

Results: 148 Node tests passed, one opt-in local HTTP integration test skipped,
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
was updated to version 3 with the same URL, owner execution and access settings.
Google Sheets still reports the spreadsheet as private to its owner.

A second private snapshot confirms all three game IDs, access-code hashes,
enabled flags, record versions, timestamps and existing state values were
preserved. Only the additive schema defaults changed. The existing `league-003`
softball organization is excluded from mutating acceptance tests. The unused
fictional `league-001` and `league-002` records are designated for verification,
followed by backed-up instructor resets preserving their codes.

## Publication and live acceptance

Pre-publication checks found no actual instructor token, student code or
stored production code hash in candidate repository files. The Pages workflow
publishes only `site/`; private files, source archives, references and
review-only portraits remain excluded. Only the approved 247 photo/mask pairs,
renderer, local font and license are included; baseball and softball keep jersey
fallbacks.

GitHub Pages rollout and live browser acceptance are in progress. This section
will be updated with observed outcomes, reset results and remaining limits.
