# Live-only cleanup manifest

The only playable game is
[SM 400 Sports Analytics](https://robertvandermolen.github.io/game/).
This manifest records the removal of separate playable copies requested by the
user. It contains paths and counts, never private code or token values.

## Removed active copies and launch instructions

The separate server listening on port 8765 was stopped. Its source, dedicated
integration checks and runnable guides were removed:

| Removed repository path | Former purpose |
| --- | --- |
| `tools/local-review.mjs` | Separate playable server, synthetic game records and diagnostic commands |
| `tests/local-review.test.mjs` | Opt-in HTTP checks against the separate playable server |
| `tests/local-review-isolation.test.mjs` | Dedicated checks for that server and its store |
| `docs/recruiting-local-review.md` | Launch instructions, alternate game links and diagnostics |
| `docs/recruiting-verification.md` | Acceptance record for the separate playable copy |

README and retained guides no longer provide those launch commands or links.
The frontend's alternate transport was removed. Login and API activity are
permitted only at the canonical published URL; other locations show a link to
that site instead of starting another game. Python code for selecting mixed
game environments was removed. Existing instructor commands still manage the
live Google backend.

## Private active files and code list

Sixteen files were removed from the former active review locations:

| Former private path | Cleanup |
| --- | --- |
| `.local/recruiting-review/store.json` | Removed the 11 synthetic records and separate local instructor token |
| `.local/recruiting-review/access-codes.csv` | Removed the alternate code list |
| `.local/recruiting-review/AppsScript.gs` | Removed the former bundle location after preserving the source at the deployment path below |
| `.local/portrait-runtime-check.html` | Removed the standalone browser check page |
| `.local/review/recruiting/` | Removed 12 screenshots associated with the separate playable copy |

The 12 deleted screenshot paths were:

- `.local/review/recruiting/team-home.png`
- `.local/review/recruiting/roster.png`
- `.local/review/recruiting/roster-full.png`
- `.local/review/recruiting/player-profile.png`
- `.local/review/recruiting/player-scouting.png`
- `.local/review/recruiting/recruiting-board.png`
- `.local/review/recruiting/recruiting-board-full.png`
- `.local/review/recruiting/recruit-report.png`
- `.local/review/recruiting/signing-result.png`
- `.local/review/recruiting/laptop-1280.png`
- `.local/review/recruiting/mobile-recruiting.png`
- `.local/review/recruiting/mobile-report.png`

The compiled version-4 Google source was preserved as
`.local/deployment/AppsScript.gs`. It is a private source bundle for updating
the existing live Google project, without a server or playable interface.

The active `.local/access-codes.csv` was reduced from 14 mixed-environment rows
and five columns to the three original live rows in the original
`gameId,accessCode` format. The retained game IDs are `league-001`, `league-002`
and `league-003`; all three code values are unchanged. No code values or
credentials belong in this manifest.

Existing private backups and live credentials were verified byte-for-byte
unchanged. Backups remain an explicit archival exception.
An older backup can preserve historical file contents; it is not an active
playable environment and must not be restored as one without an explicit user
request. Git history was not rewritten.

## Preserved application and resources

| Preserved path or service | Purpose |
| --- | --- |
| `site/` | Canonical live-game frontend and approved runtime assets |
| `site/assets/portraits/` | All 247 approved photo/mask pairs, renderer, font and license |
| `backend/apps_script/` | Existing authoritative live save, league and migration source |
| `tools/instructor.py`, `tools/storage_client.py` | Live instructor management and save tooling |
| `tests/` excluding the two removed server-specific files | Useful nonplayable unit tests, mocked API checks and fictional fixtures |
| `docs/architecture.md`, `docs/verification.md`, `docs/recruiting-release.md` | Architecture and historical live acceptance evidence |
| `docs/google-setup.md`, `docs/onboarding-storage.md`, `docs/recruiting-upgrade.md` | Existing public Google setup, storage, backup, migration and rollback documentation |
| `.local/docs/` | Private instructor guides, dashboard procedures and instructor release records, retained under an ignored path |
| `docs/assets.md`, `docs/league-configuration.md` | Asset and sport-configuration documentation |
| `SM400-Assets/`, `SM400-Portraits-v3/`, `mockups/` and original resource files | Supplied assets, source collections and static design/reference material, kept outside publication |
| Private instructor configuration and existing backups | Existing live credentials, recovery evidence and archives |
| Preexisting `.local/review/` onboarding and live-acceptance screenshots | Historical evidence retained outside publication |
| Existing GitHub Pages, restricted Google Sheet and Apps Script deployment | Same free infrastructure, project `/game/` path and deployment URL |

Live Google game records and saved progress were retained. The separate
personal Pages site, hosting arrangement, credentials and paid-service settings
were not changed by this cleanup. Only `site/` remains the Pages publication
artifact.

All original supplied asset directories remain present, including their original
QA and gallery resources. Those resources document the supplied portraits and
designs; they are not a separate playable game and remain outside publication.

[AGENTS.md](../AGENTS.md) now makes the live-only rule permanent. Earlier prompts
inside resource packages, design materials and historical instructions do not
authorize recreating an alternate playable environment. Pure nonplayable unit
and mock tests remain allowed.

## Verification

The complete remaining suites pass: **147 JavaScript tests and 45 Python tests**,
with no failures or skipped tests. The new deployment/bootstrap tests check that
the canonical website initializes normally and that other origins make no
configuration, API or session requests. Existing game, save, concurrency,
instructor and approved-asset checks remain covered.

Read-only checks authenticated all three existing live codes and confirmed their
record versions and stages. Raw Google snapshots before and after the cleanup
contain exactly the same rows: `league-001` is version 32 at sport selection,
`league-002` is version 8 at sport selection, and `league-003` is version 19 at
team home. No live game was created, reset or modified during this cleanup.

Port 8765 has no listening server. Chrome's open-tab inventory shows only the
published game; earlier copies are closed. Original resource paths, protected
credentials and all pre-existing private backups passed preservation checks.
The Google backend source, deployment, public API configuration and Pages
workflow remain unchanged. The frontend cleanup uses the existing Pages
publication workflow.
