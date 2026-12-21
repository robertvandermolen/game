# Week 2 verification

Verified December 21, 2026 using nonplayable tests and the existing live backend.
No local game server or alternate playable environment was created.

## Automated checks

All 268 Node checks and 54 Python checks passed in grouped runs.
The existing regression files and new Week 2 cases cover all nine sport variants.
Checks include weekly independence, legacy permissions, always-available team
creation, recruiting history after signing, appropriate denominators, exact
rates, missing/zero opportunities, formulas and rounding, sorting/comparisons,
lineup eligibility and uniqueness, automatic completion preserving all three
student decisions, saved supporting snapshots, lost-confirmation retries,
logout/login retrieval, instructor progress, authentication and backend gates.

All original generator-v1 player identity, statistics, reports and portraits are
compared against pre-change golden checksums for every sport. New generation
checks validate internal shot/opportunity consistency and realistic total/rate
reversals without exposing a recommended player. The 247 approved portrait
photo/mask pairs and publication exclusions are included in regression checks.
The Python suite passes 54 checks, including private maintenance contracts.

Existing onboarding UI tests were updated to the current preview-until-confirmed
team creation behavior; they retain logout, pending-save and artwork isolation
coverage. A pre-existing Unicode comparison error in the private maintenance
code lookup was corrected. No access codes were changed.

## Live backend

The existing Apps Script deployment was updated from version 11 to version 12,
retaining its endpoint, owner execution, anonymous web access, Sheet and private
configuration. A private pre-update snapshot and prior source were retained.
Read-only live backup/list requests then confirmed all four original records
were exactly equivalent to the baseline, with their hashes, versions, timestamps
and saved states unchanged. Compact projections include the new weekly fields.
No existing student account was logged in to or changed during verification.

## Frontend publication

Implementation commit `be51cb5` was pushed to `main`. The existing
[Pages workflow](https://github.com/robertvandermolen/game/actions/runs/50886025260)
completed successfully. Both HTML entry pages and five changed JavaScript/CSS
assets were fetched from the canonical live site and matched the committed
source byte for byte. Cache versions use `20261221-week2`.

Native Chrome completed Google instructor sign-in and loaded the weekly controls
with four original leagues, Week 1 unlocked and Week 2 locked. No weekly setting
or student record was changed during this inspection. Student gameplay and
lineup screens were checked through the nonplayable all-sport controller tests.
Private instructor procedures and release records remain under ignored
`.local/docs/`.

## Limits

Full student save/logout/login behavior is covered by mocked transport and
backend integration tests. A new live temporary-account gameplay cycle has not
been performed in this release. Other browser engines, physical mobile devices
and classroom-scale concurrent load have not been tested. Existing leagues
retain their original data, so rates with historically missing opportunities
remain unavailable; historical interview activity is never fabricated.
