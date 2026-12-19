# Persistence acceptance checks

Local mocks and Python requests cannot establish browser CORS support. See
the recorded live results below for the checks actually completed.

## Offline checks

```bash
python3 -m unittest discover -s tests -p 'test_*.py'
node --test tests/backend.test.cjs tests/frontend.test.mjs
git diff --check
```

Node is only a developer-test dependency. This computer's bundled runtime can
be used without installing anything:

```bash
/Applications/ChatGPT.app/Contents/Resources/node --test tests/backend.test.cjs tests/frontend.test.mjs
```

Tests use temporary fixtures. They exercise authentication boundaries,
projections, strict fields, versions, idempotent retries, unavailable storage,
lock cleanup, redirects, file permissions and unconfirmed client saves.

## Live Google/Python checks

After [Google setup](google-setup.md):

```bash
python3 tools/instructor.py health
python3 tools/instructor.py init
python3 tools/instructor.py verify --confirm-fictional
python3 tools/instructor.py list
```

The integration command changes the first fictional league. It tests two-code
record isolation, invalid credentials, student/instructor separation, repeated
initialization, save/replay/stale-version behavior, two concurrent saves, and
instructor updates visible to student readback. The second league must remain
unchanged. BUSY or unreadable responses make a test inconclusive, not passed.

## Live Pages browser and cross-device checks

Use https://robertvandermolen.github.io/game/ after configuring the endpoint
and waiting for the Pages deployment to succeed.

1. In a signed-out/private browser, select **Check connection**. The page must
   report that it read JSON from Google, not merely sent a request.
2. In Developer Tools → Network, check the POST to `/exec` and Google's response
   redirect. Confirm no OPTIONS preflight, CORS failure or Google login redirect.
   Access codes and instructor tokens must never appear in request URLs.
3. Enter an invalid 43-character test code. The browser must display the server's
   authentication rejection. A generic network failure does not pass this test.
4. Use league-001's generated code. Confirm its league ID, sport and version,
   with no other league or private fields returned.
5. Select a sport and save. Wait for **Saved and confirmed by the private
   Google Sheet** and an incremented server version.
6. Log out. On another browser or device enter the same code. Confirm the
   persisted sport and version are retrieved from Google.
7. Use league-002's code separately; its record must remain unchanged.
8. Load league-001 in two tabs. Save in one, then save in the second without
   reloading. The second must report a conflict rather than overwrite the first.
9. Run Python `list`, then `update` with the current version. On the website
   choose **Reload server record** and verify the instructor's value/version.
10. Test each browser/device family the class uses, including mobile Safari if
    applicable. Record actual results rather than inferring universal support.
11. After loading a record, turn on the browser's offline mode and attempt a
    save. It must show **Save not confirmed** and keep the prior confirmed
    record separate. Reconnect, choose **Retry same save**, and confirm readback
    with exactly one version increment.
12. Recheck Sheet sharing (**Restricted**), code storage (hashes only), public
    configuration (`apiUrl` only), and Git tracking (no `.local/` files).

No localStorage, sessionStorage, IndexedDB or fixture record replaces Google
storage. Closing a page discards its in-memory code and pending request;
logging in again reads the persisted result.

Record the commit/workflow URL, Apps Script deployment version, test date,
browsers/devices and outcomes. Keep codes, tokens, live Sheet contents and
student identity data out of public logs/screenshots/issues. If browser CORS
fails, evaluate the documented free alternative before changing architecture.

## Recorded live results

Tested 2026-12-19 against Apps Script deployment version 1 and Pages commit
`a809464`. The [Pages deployment succeeded](https://github.com/robertvandermolen/game/actions/runs/50525038863).
The Sheet's Chrome sharing control reported **Private to only me**. Private
Sheet/project identifiers and credentials remain in ignored local files.

| Check | Result |
| --- | --- |
| Offline backend/frontend/Python tests | 52 passed (22 backend, 8 frontend, 22 Python) |
| Python anonymous health and initialization | Passed against real Google services; three fictional leagues |
| Code isolation and invalid credential rejection | Passed; two codes returned separate records; unknown codes rejected |
| Student/instructor credential separation | Passed; a student code could not list instructor records |
| Server-side version and retry behavior | Passed; identical replay applied once, stale update rejected |
| Two concurrent Python saves | Passed; exactly one success and one conflict, one version increment |
| Pages → Apps Script browser requests | Passed in normal Chrome and signed-out Incognito Chrome |
| Readable authentication error in Pages | Passed in normal Chrome |
| Redirects/CORS | DevTools showed POST `/exec` → 302 → `script.googleusercontent.com` 200; readable JSON and no preflight request |
| Browser save and logout | Passed; soccer saved at version 4, then logout |
| Independent browser-session retrieval | Incognito retrieved soccer/version 4 without Google login or the first page's memory |
| Python instructor update visible in website | Baseball/version 5 loaded in the already-open Incognito session |
| Offline save failure and retry | Displayed unconfirmed save while retaining baseball/version 5; after reconnection, exact retry saved basketball/version 6 |
| Privacy and deployment configuration | No `.local/` files tracked; only `site/` deployed; existing Pages workflow unchanged |

The first fictional league now has basketball at version 6. The other two
fixtures remain unselected. This proves real server persistence across
independent browser contexts; a second physical device, Safari and Firefox
were not available for this run and are not claimed as tested. Free-service
quota exhaustion and large synchronized classroom load were not stress-tested.
