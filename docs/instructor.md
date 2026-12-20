# Instructor management

Use Python 3.10 or later from the repository directory. Commands use the
existing private configuration and issued access codes. Do not rerun `setup`
to reset a team or migrate progress: setup generates new credentials and
refuses to overwrite existing files.

The new onboarding actions require updated Apps Script code at the existing
`/exec` deployment. Pushing the website does not update a Google deployment.

## Private files

| File under `.local/` | Purpose |
| --- | --- |
| `config.json` | Private instructor token and public API URL |
| `access-codes.csv` | Fictional game IDs, codes, environment, and matching website URL |
| `initial-records.json` | Hash-only initialization records |
| `pending-request.json`, `pending-race-*.json` | Exact unconfirmed mutation requests |
| `backups/snapshot-*.json` | Instructor-only raw storage snapshots |

The tools create private directories with mode `700` and files with mode
`600`. Keep these files out of Git, chat, screenshots, and `site/`. Snapshots
contain access-code hashes, receipts, and raw server state students must not
receive. Keep code distribution and any real identities outside this app.

The familiar `access-codes.csv` can contain both issued live codes and isolated
review codes. Its extended columns are
`gameId,accessCode,environment,gameUrl,sportVariant`; the original two-column
format remains supported as live-only. Use the exact `gameUrl` beside a code:
`local-review` rows use the loopback preview, and `live` rows use the published
Pages site. Copy only the complete `accessCode` cell. Instructor commands and
integration verification exclude local review rows from Google requests.

Git ignores do not prevent OneDrive synchronization. If the existing files
are outside synced folders, pass their directory before every subcommand:

```bash
python3 tools/instructor.py --local-dir "$HOME/.sports-analytics-poc" list
```

Use the directory containing the existing credentials; do not generate a
second set accidentally. Examples below use the default `.local/` directory.

## Check current records and versions

```bash
python3 tools/instructor.py health
python3 tools/instructor.py list
```

`list` retrieves each game's public projection using instructor permissions.
It includes onboarding progress, draft or created team, and record version;
it does not print access-code hashes or raw private state.

- `version` is a game's concurrency counter. Supply its current value as
  `--expected-version`; successful changes increment it.
- `saveSchemaVersion: 3` identifies the current recruiting format, with older
  saves accepted by additive normalization. It is not the expected record
  version. The request API remains `apiVersion: 1`.

Stages are `sport-selection`, `team-creation`, and `team-home`. Progress is
saved on the server. Once **Create Team** is confirmed, students cannot change
its sport or identity; an instructor must explicitly reset it. A local preview
or an unconfirmed save is not a committed team.

## Back up private storage

With the updated backend deployed:

```bash
python3 tools/instructor.py backup
```

This read-only action creates a new timestamped JSON file in `.local/backups/`.
It prints only the destination, never snapshot contents or credentials, and
refuses to overwrite an existing file. Raw rows are preserved separately from
the public projection. Back up the private issued code list too: server hashes
cannot recover a lost plaintext code. There is no automatic restore command;
pause writes and review recovery before restoring data manually.

## Reset one game

Back up first and obtain the current record version with `list`. By game ID:

```bash
python3 tools/instructor.py reset-team \
  --game-id league-001 --expected-version 7
```

Replace the ID and `7` with the intended fictional game and its actual current
`version`. A stale version is rejected rather than overwriting newer progress.

To identify the game by its issued code without exposing it in terminal
history or process arguments:

```bash
python3 tools/instructor.py reset-team \
  --prompt-code --expected-version 7
```

The prompt hides input. The tool resolves the code through the private local
`access-codes.csv`, then sends that game ID with instructor authorization.
The reset request does not contain the student code. One unique local mapping
is required; there is deliberately no `--access-code CODE` argument.

A confirmed reset clears that game's sport, draft, created organization and recruiting league,
returns it to `sport-selection`, and increments its version. It preserves its
issued code, game ID, enabled flag, and unrelated server-only attributes. It
does not reset other games or rotate credentials. The same code can start
onboarding again. Recover the private local mapping if it is missing rather
than inventing a replacement or publishing the code.

## Retry an unconfirmed change

A timeout can occur after the server has committed. The private journal keeps
the exact request ID, target, expected version, and payload:

```bash
python3 tools/instructor.py retry
```

Do not create a new reset/update to retry an uncertain one, edit its journal,
or delete it to unblock a command. Identical requests are recognized and not
applied twice. On a definitive conflict, retrieve current state and review it
before a new intentional change. Receipts have a bounded history; expected
versions still prevent old requests from overwriting newer state.

## Update an unfinalized sport or inspect one code

For a game that has not confirmed **Create Team**:

```bash
python3 tools/instructor.py update \
  --game-id league-001 --sport football --expected-version 3
```

Use its actual current version. Sport-only updates receive `FINALIZED` after
creation; use the explicit reset procedure to reopen onboarding. To retrieve
only one game's public record with a hidden code prompt:

```bash
python3 tools/instructor.py student-get
```

## Migrate existing saves with a private backup

Retain the existing codes, Sheet, Script Properties, API URL, and Pages setup.
Perform maintenance while students are not submitting changes:

1. Keep a private copy of the local credential/code files. Do not rerun
   `setup`, clear Games, or create replacement student rows.
2. Update source in the **existing private Apps Script project** from
   `backend/apps_script/Core.gs` and `backend/apps_script/Code.gs`. If both
   modules are currently combined in `Code.gs`, replace the combined file
   with Core followed by the adapter, or split them into the two-file layout
   in [Google setup](google-setup.md). Do not append duplicate modules or
   replace Script Properties.
3. In the editor select **backupAndMigrateOnboarding → Run**. It first copies
   the original Games tab to a private `Games_backup_...` tab in the same
   restricted spreadsheet, validates all records, adds onboarding fields,
   and verifies the write. It returns backup metadata, not rows.
4. Confirm the backup exists and migration succeeds. Game IDs, code hashes,
   enabled flags, record versions, timestamps, receipts, and unrelated
   server-only fields are preserved. Old unselected games open at sport
   selection; old selected sports open at team creation. Migration does not
   silently confirm teams.
5. Choose **Deploy → Manage deployments → Edit → New version → Deploy** on
   the existing web app. Retain **Execute as: Me**, anonymous **Anyone**
   access, the same `/exec` URL, and restricted Sheet sharing.
6. Run `health`, `list`, and `backup`. Confirm existing rows and versions,
   retain the original backup tab, then verify the new browser flow with a
   designated fictional test game.

The editor migration backs up original data even when the older deployed API
has no Python `backup` action. New API reads can normalize legacy projections,
but explicit backed-up migration is preferable before classroom use.

## Test without altering class progress

Offline checks use temporary fixtures:

```bash
python3 -m unittest discover -s tests -p 'test_instructor*.py'
```

`verify --confirm-fictional` is a **mutating, sport-only** test against the
first record in its selected local fixture directory. It refuses created
teams and never resets one automatically. Use separate nonfinalized test
records; do not run it on the class code list as a routine health check.
Read-only `health`, `list`, and `student-get` are suitable for inspection.

Onboarding acceptance must separately verify draft persistence, final
creation, locked identity, logout/re-entry, conflicts, and instructor reset
against deployed Pages and Google services. Offline tests do not establish
live deployment or browser compatibility.
