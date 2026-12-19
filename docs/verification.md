# Onboarding and persistence acceptance checks

Local fixtures and Python requests cannot establish browser CORS or a working
published interface. Keep current onboarding outcomes separate from the
historical storage-only results at the end of this document.

## Offline checks

```bash
python3 -m unittest discover -s tests -p 'test_*.py'
node --test tests/backend.test.cjs tests/frontend.test.mjs tests/branding.test.mjs tests/ui.test.mjs
git diff --check
```

Node is only a developer-test dependency. This computer's bundled runtime can
be used without installing anything:

```bash
/Applications/ChatGPT.app/Contents/Resources/node --test tests/backend.test.cjs tests/frontend.test.mjs tests/branding.test.mjs tests/ui.test.mjs
```

These suites exercise strict projections, legacy save normalization, branding
validation, finalization, instructor reset/backup, request replay, conflicts,
authentication boundaries, UI transitions, transport failures, and private-file
handling using temporary fictional fixtures. They do not prove Google behavior.

## Safe live inspection

After updating the existing backend using the [instructor migration procedure](instructor.md#migrate-existing-saves-with-a-private-backup):

```bash
python3 tools/instructor.py health
python3 tools/instructor.py list
python3 tools/instructor.py backup
```

Keep raw snapshots and code files private. The sport-only
`verify --confirm-fictional` command changes the first game in its chosen local
fixture set; use a separate nonfinalized fictional test set, not the class code
list or a created team. BUSY or unreadable outcomes make a check inconclusive.

## Live onboarding acceptance

Use the updated frontend with the existing Google API deployment. Repeat the
browser checks at https://robertvandermolen.github.io/game/ after the new
Pages workflow succeeds; a locally served frontend is not published-site proof.

1. Enter a designated fictional code and choose **Enter Game**. Confirm a real
   Google response selects the saved stage. An invalid 43-character code must
   show a readable authentication rejection, not a generic network failure.
2. In browser Network tools inspect POST `/exec` and its Google response
   redirect. Check for readable JSON, no OPTIONS preflight or login redirect,
   and no access code or instructor token in request URLs.
3. For an unfinalized game, select a sport and **Continue**. Check the server
   version and team-creation stage. All six sports, including football, should
   use their supplied icons and appropriate jersey preview.
4. Enter fictional city/nickname, colors, and logo. Wait for **Progress saved**
   before leaving. Log out and re-enter the same code; the confirmed draft
   must load from Google, including its sport and branding.
5. Choose **Create Team**. Review the confirmation, then confirm creation.
   Wait for a server-confirmed team home. Verify an organization ID exists and
   the stored sport and branding match the confirmation.
6. Log out and re-enter in another browser session/device. Confirm the same
   organization is retrieved, with no sport/team editor exposed. A duplicate
   click or same-request retry must not create a second organization.
7. Use another issued code: it must load its independent game. Confirm no code
   hashes, receipts, other records, or server-only attributes are in student
   responses.
8. For a designated unfinalized test game, save from two stale browser sessions.
   The later stale change must report a conflict and require **Reload saved
   progress**, rather than overwrite the first change.
9. Attempt a draft save while offline. It must show **Save not confirmed**.
   Reconnect and use **Retry save**; verify the same request applies at most
   once. Never infer persistence from a local preview.
10. With instructor permissions, attempt a sport-only update to a created test
    team; it must receive `FINALIZED`. Back up and deliberately test a versioned
    reset of that test game. The same issued code must return to sport selection,
    with other games unchanged. See [reset commands](instructor.md#reset-one-game).
11. Check keyboard/focus navigation, narrow/mobile layout, each logo's color
    preview, and sport-specific jerseys. Record actual browser/device results;
    include Safari/Firefox and a second physical device where available.
12. Recheck restricted Sheet sharing, hashes instead of plaintext codes,
    `apiUrl`-only public configuration, ignored `.local/` files, and unchanged
    project-site Pages workflow/base path.

Browser sessions and unconfirmed edits use memory; they are not persistent
browser-storage substitutes. Re-entering a code retrieves confirmed Google
state. Record the final Pages commit/workflow, Google deployment version,
browsers/devices, test date, and outcomes without credentials or Sheet contents.

## Onboarding rollout acceptance

Current verified milestones against the upgraded Google backend:

| Check | Current result |
| --- | --- |
| Apps Script backend | Deployment version 2 deployed using the existing `/exec` URL |
| Original-data backup | Complete Games tab copied privately before schema migration |
| Migration preservation | All three issued code hashes and record versions preserved; no code replacement |
| Live browser login | Passed against the upgraded backend |
| Live draft roundtrip | Saved draft retrieved from Google after login roundtrip |
| Final creation and locked team home | Passed locally against Google; organization creation confirmed by Python at version 15 |
| Newly published Pages interface | Pending deployment/published-site acceptance |
| Additional browser/device families | Pending; no new universal compatibility claim |

The milestones above do not claim that final creation, the newly published
Pages build, or another physical device has passed. Add those results only
after completing the corresponding live checks.

## Recorded live results

These are historical results for the original storage-only proof of concept,
not acceptance results for the new onboarding interface.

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

At the end of that original test, the first fictional league had basketball
at version 6 and the other two were unselected. This is historical state, not
a current record inventory. It demonstrated persistence across independent
browser contexts. A second physical device, Safari, and Firefox were not
available for that run; quota exhaustion and synchronized classroom load
were not stress-tested.
