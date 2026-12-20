# Set up private Google storage

Use your free personal Gmail account. No payment, billing account,
service-account key, or Google credentials in GitHub are needed.

**Existing installation:** the current backend has already been upgraded to
Apps Script deployment version 4 at its existing URL, after a full private
Games backup and additive schema-3 migration. All three issued access codes
were preserved. Do not repeat setup or replace these codes.
Use the [instructor guide](instructor.md) for later backed-up migrations,
private snapshots, individual resets, and retries. The steps below describe a
new installation, not a requirement to recreate the working one.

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
3. Choose **+ → Script**, name it `Core`, and paste all of
   [`backend/apps_script/Core.gs`](../backend/apps_script/Core.gs).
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
   account. The manifest requests Sheets access, not Gmail or student identity
   access. If Google blocks authorization, stop and report the exact message.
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

The browser-assisted deployment created on 2026-12-19 stores the two source
modules concatenated in `Code.gs` (Core first, adapter second). The repository
keeps them separate for testing and maintenance. When updating that deployment,
replace the whole combined file, or convert it to the two-file layout in step
3 by replacing Code with the adapter and adding Core. Do not append duplicate
copies of the modules.

After changing Apps Script code, choose **Deploy → Manage deployments → Edit
(pencil) → Version: New version → Deploy** on the existing deployment. This
retains its `/exec` URL. Editing source alone does not update a versioned app.

To revoke a student code temporarily, pause classroom activity and set that
league's **enabled** cell to the boolean `FALSE` in the private Sheet. Normal
instructor state changes go through Python; do not edit `state_json` manually.
Request a credential-rotation workflow before replacing issued codes. Logout
clears a browser session but does not revoke a shared bearer code.

To revoke instructor access, generate a new independent local token and update
both its private local value and `ADMIN_TOKEN_HASH` in Script Properties. Never
use a student code as the instructor token. Keep private backups of credentials
and the Sheet; backups do not belong in the public repository.
