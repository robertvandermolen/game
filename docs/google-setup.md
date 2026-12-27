# Set up private Google storage

Use your free personal Gmail account. No payment, billing account,
service-account key, or Google credentials in GitHub are needed.

**Existing installation:** the current backend has already been upgraded to
Apps Script deployment version 11 at its existing URL, with the instructor
dashboard added after a full private Games backup. Save schema remains 3;
all three existing issued codes and records are preserved. Do not repeat setup
or replace these codes. Private instructor documentation is maintained under
ignored `.local/docs/`. The steps below describe a new installation, not a
requirement to recreate the working one.

The published recruiting flow has passed Chrome creation, persistence,
filtering, sorting, signing, cross-session retrieval, instructor-lock and reset
checks. The designated `league-001` and `league-002` codes are ready for fresh
onboarding; the existing `league-003` team was preserved. See
[release acceptance](recruiting-release.md) for coverage and remaining limits,
and [earlier onboarding results](verification.md#onboarding-rollout-acceptance)
for historical checks.

## 1. Generate fictional access codes locally

In a terminal in this repository:

```bash
python3 tools/instructor.py setup --count 3
```

Start with three fictional leagues. Setup refuses to replace existing
credentials. It prints `ADMIN_TOKEN_HASH` and creates owner-only private files:

- `.local/config.json`: instructor token and, later, API URL.
- `.local/access-codes.csv`: fictional league IDs and plaintext student codes.
- `.local/initial-records.json`: fictional league IDs and code hashes only.

`.local/` is ignored by Git. Do not commit its contents or paste them into chat.
Keep code distribution and any association with real people outside this app.
Retain a private backup; rerunning setup is not a way to recover existing codes.

This project is inside OneDrive, so ignored files may still sync through
OneDrive. To keep credentials outside synced folders, choose a private local
directory and pass it **before the subcommand on every command**, for example:

```bash
python3 tools/instructor.py --local-dir "$HOME/.sports-analytics-poc" setup --count 3
```

The examples below use the default `.local/` directory.

## 2. Create a restricted Sheet

1. Open [Google Sheets](https://sheets.google.com/) with your personal Gmail.
2. Create a blank spreadsheet named **Sports Analytics Storage POC**.
3. Open **Share** and confirm **General access → Restricted**. Do not add
   students, enable link access, or use **Publish to web**.
4. Copy its ID: the text between `/spreadsheets/d/` and `/edit` in the URL.

## 3. Install the backend in your private Google project

1. In the Sheet, choose **Extensions → Apps Script**. Name the project
   **Sports Analytics Storage API**.
2. Replace the default `Code.gs` with all of
   [`backend/apps_script/Code.gs`](../backend/apps_script/Code.gs).
3. Add separate script files for `League`, `Core`, `Admin`, `Auth`, and
   `InstructorAdapter`, copying the corresponding `.gs` files from
   [`backend/apps_script/`](../backend/apps_script/). Keep each global definition
   only once. The existing live installation instead uses one combined file
   containing all six modules; preserve that layout when maintaining it.
4. In **Project Settings** (gear), enable **Show appsscript.json manifest
   file in editor**. In the editor, replace `appsscript.json` with
   [`backend/apps_script/appsscript.json`](../backend/apps_script/appsscript.json).
5. In **Project Settings → Script Properties → Add script property**, add:

   | Property | Value |
   | --- | --- |
   | `SPREADSHEET_ID` | Your private Sheet ID |
   | `ADMIN_TOKEN_HASH` | The hash printed by local setup |

   Save the properties. Use the hash, not the plaintext instructor token.

6. Select `setupStorage` from the editor's function menu and click **Run**.
7. Review and grant spreadsheet access for your own script using your personal
   account. The manifest requests the existing Sheets access and an external HTTPS
   connection for Google instructor sign-in token exchange. It requests no Gmail
   access or student identity access. If Google blocks authorization, stop and report the exact message.
   Keep the Sheet restricted.
8. Verify the Sheet now contains a **Games** tab with headers `game_id`,
   `access_code_hash`, `enabled`, and `state_json`.

Do not share the Apps Script editor with students. Public backend source code
does not make its Google project, configuration or data public.

## 4. Deploy the anonymous API

1. Choose **Deploy → New deployment**.
2. In the type/gear picker, select **Web app**.
3. Set **Execute as → Me** (your personal account).
4. Set **Who has access → Anyone**, including visitors without a Google login.
   **Anyone with a Google account** is not the needed setting.
5. Click **Deploy**, completing owner authorization yourself.
6. Copy the **Web app URL** ending in `/exec`:
   `https://script.google.com/macros/s/DEPLOYMENT_ID/exec`.

Opening this URL directly returns POST-only guidance, not the website. That
is expected. Do not configure `/dev`, a Sheet/editor URL, or the temporary
`googleusercontent.com` response URL. If anonymous **Anyone** is unavailable,
stop; do not make the Sheet public or add a public proxy.

## 5. Configure Python and initialize the fictional records

Replace the example URL with your deployment URL. The URL is public
configuration, not a credential:

```bash
python3 tools/instructor.py configure \
  --api-url 'https://script.google.com/macros/s/DEPLOYMENT_ID/exec' \
  --publish-frontend
python3 tools/instructor.py health
python3 tools/instructor.py init
python3 tools/instructor.py list
```

`--publish-frontend` writes **only** the API URL to `site/assets/config.json`.
It never copies the instructor token. Confirm that Games has three fictional
rows, hashes in the code column, and no plaintext codes. Repeating `init`
preserves existing game records.

An unconfirmed mutation leaves a private retry journal. Resolve it with:

```bash
python3 tools/instructor.py retry
```

Retry reuses the exact request ID and payload. Do not manufacture a new request
to retry an uncertain save. Python follows Google's redirects with TLS
certificate verification enabled; login redirects or unreadable JSON are errors.

## 6. Publish the endpoint configuration

Commit and push the real public endpoint configuration. The existing Pages
workflow deploys automatically:

```bash
git add site/assets/config.json
git commit -m 'Connect private Google storage API'
git push origin main
```

If the proof-of-concept source is still uncommitted, commit the reviewed source
files too. Never add credential files. GitHub Pages settings stay unchanged.
The site remains https://robertvandermolen.github.io/game/.

Alternatively, provide just the public `/exec` URL to the coding assistant
after deployment so it can configure the frontend and continue testing.
Do not provide the instructor token or access codes in chat.

## 7. Run the persistence checks

Follow [verification.md](verification.md). Browser login must retrieve a real
record from Google; Python success cannot prove browser CORS. Open the existing
private code file on your computer to obtain a designated fictional test code.
The onboarding flow saves sport selection and branding drafts, then confirms
team creation. These checks passed for the current published deployment in
Chrome; repeat the [acceptance checklist](verification.md) after later changes
and test additional browser/device families before relying on them in class.

For a separate nonfinalized fictional fixture set only, this sport-only test
changes its first game and leaves its sport as volleyball. Do not run it on
the existing class code list as a routine check; it refuses created teams:

```bash
python3 tools/instructor.py verify --confirm-fictional
```

To demonstrate a later instructor update:

```bash
python3 tools/instructor.py list
python3 tools/instructor.py update \
  --game-id league-001 --sport baseball --expected-version 4
```

Replace `4` with the actual current version from `list`. This sport-only update
is allowed before a team is created. After creation it receives `FINALIZED`;
use a deliberate instructor reset to reopen onboarding. Log out and re-enter
the code to verify server progress. Stale versions are rejected to prevent
lost updates.

## Updating and revoking access

The existing deployment combines all modules in `Code.gs`. The order is
`League`, `Week2`, `News`, `site/assets/performance-options.js`, `Season`, `site/assets/meeting-data.js`,
`BoardOpening`, `BoardDevelopment`, `Board`, `Poll`, `site/assets/rankings.js`,
`GameDay`, `CoachEngine`, `site/assets/tactics.js`, `site/assets/live-film.js`, `site/assets/live-court.js`,
`site/assets/live-field.js`, `site/assets/live-diamond.js`, `site/assets/live-decisions.js`, `Continuous`, `FilmRoom`, `Coach`,
the restricted `PracticeModel` from the private deployment sources,
`Practice`, the restricted `StrategyModel`, `Fixtures`, `WeekReset`, `Core`,
`Admin`, `Auth`, `InstructorAdapter`, then `Code`. The repository
keeps them separate for testing and maintenance. Replace the whole combined file
with the current source-only private bundle; preserve the current manifest,
Script Properties, project and deployment URL. Do not omit the instructor modules
or append duplicate definitions. Private instructor documentation is maintained
under ignored `.local/docs/`.

After changing Apps Script code, choose **Deploy → Manage deployments → Edit
(pencil) → Version: New version → Deploy** on the existing deployment. This
retains its `/exec` URL. Editing source alone does not update a versioned app.

Use the dashboard to disable/reactivate accounts, archive semesters, regenerate
codes, or reset selected accounts with confirmation. These actions validate both
account and game revisions and preserve private backups where required. Avoid
manual Sheet edits. Logout clears a browser session; it does not revoke the
account's bearer code. Existing Python tools remain maintenance utilities.

To revoke instructor access, generate a new independent local token and update
both its private local value and `ADMIN_TOKEN_HASH` in Script Properties. Never
use a student code as the instructor token. Keep private backups of credentials
and the Sheet; backups do not belong in the public repository.
