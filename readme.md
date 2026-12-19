# SM 400 Sports Analytics

Project site: https://robertvandermolen.github.io/game/

This project provides code-based onboarding for independent fictional sports
organizations: enter an existing access code, select a sport, create a team
identity, and return to its saved team home. Current work covers onboarding
and secure persistence. Recruiting, gameplay, simulation, and grading systems
are outside this implementation.

**Current onboarding status:** Apps Script deployment version 2 is live at the
existing API URL. The complete Games tab was backed up before schema migration;
all three issued codes and their record versions were preserved during migration.
The published Pages flow passed login, draft persistence, final team creation,
independent Incognito retrieval, failed-save retry, and instructor reset checks.
All three codes are ready for fresh onboarding after private backups and the
test-game reset. See the [recorded acceptance results](docs/verification.md#onboarding-rollout-acceptance)
for the 105 offline checks, tested viewports, and browser limits.

## Onboarding and storage

The website uses existing issued access codes. Server-confirmed progress
determines the next screen: sport selection, team creation, or team home.
Drafts and confirmed teams are stored in the restricted Google Sheet through
the owner-executed Apps Script API; browser-only storage is never a fallback.
Once **Create Team** is confirmed, its sport and identity are locked for the
student. An instructor can reset one game while preserving its access code.

Local Python provides instructor listing, private backups, versioned changes,
and individual resets. See the [instructor guide](docs/instructor.md) for
commands and the backed-up migration procedure, [Google setup](docs/google-setup.md)
for account configuration, and the [architecture assessment](docs/architecture.md)
for service constraints.

## Modular layout

| Path | Purpose |
| --- | --- |
| `site/index.html`, `site/assets/app.js` | Login and onboarding screen coordination |
| `site/assets/api.js` | Google API transport and response validation |
| `site/assets/progression.js` | Saved onboarding stages and transitions |
| `site/assets/branding.js`, `catalog.js`, `jerseys.js` | Team identity, sport/logo catalog, and jersey previews |
| `site/assets/styles.css`, `athletic-type.js` | Shared visual styling and athletic headings |
| `site/assets/images/`, `site/assets/sports/`, `site/assets/logos/` | Authorized public photo, sport icons, and team logos |
| `backend/apps_script/` | Server validation, authorization, storage, migration, and private backup actions |
| `tools/` | Dependency-free local Python instructor management |
| `tests/` | Offline backend, frontend, and Python checks with fictional fixtures |
| `mockups/`, `SM400-Assets/` | Design references and supplied asset originals/manifest |
| `docs/` | Setup, instructor procedures, architecture, and verification records |
| `.local/` | Ignored private credentials, fictional codes, backups, and retry journals |

Only `site/` is deployed by Pages. The supplied photo, icons, and logos are
authorized for the public frontend. Private state and future hidden simulation
attributes stay outside public files.

## Privacy, authorization, and deployment

Student codes and the independent instructor token are generated locally.
Google stores their hashes, and the server derives each student's game from
its code. Student responses contain only the public game projection; instructor
raw backups remain private. No student names, emails, student IDs, grades,
or grade conversion data belong here. Keep any association between codes and
real people outside the application.

Server validation, script locks, expected record versions, and durable request
receipts protect changes. Failed responses remain unconfirmed and can be
retried with the same request ID. Migration to `saveSchemaVersion: 2` preserves
existing code hashes and unrelated server state; the request API remains
version 1.

The remote is `https://github.com/robertvandermolen/game.git`; the project base
path is `/game/`. The existing GitHub Actions deployment remains configured
for pushes to `main`. This public repository's standard Pages hosting requires
no Pro subscription; Google storage uses a free personal account without a
billing account. The separate personal Pages site is unchanged.
