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

After updating the existing backend using the private instructor migration
procedure maintained under ignored `.local/docs/`:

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
   once. Confirm persistence with a readable Google save response and a fresh
   login to the published game using the same issued code.
10. With instructor permissions, attempt a sport-only update to a created test
    team; it must receive `FINALIZED`. Back up and deliberately test a versioned
    reset of that test game. The same issued code must return to sport selection,
    with other games unchanged. Private instructor documentation is maintained
    under ignored `.local/docs/`.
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

Verified against published Pages source commit `914783b` and Apps Script
web-app deployment version 2 at the existing API URL. The
[Pages workflow succeeded](https://github.com/robertvandermolen/game/actions/runs/50536758814).
Browser checks used native Chrome in normal and signed-out Incognito sessions;
Incognito did not require a Google login.

| Check | Result |
| --- | --- |
| Offline suites | 105 passed: 35 backend, 16 branding, 11 frontend, 8 UI, and 35 Python |
| Original-data backup and migration | Complete Games tab backed up privately before migration; all three issued code hashes and existing record versions preserved during migration |
| Existing deployment | Version 2 published at the same `/exec` URL; no new Sheet or student codes required |
| Initial Google integration | Draft roundtrip and final creation confirmed through Google; initial created organization verified at record version 15 |
| Independent session retrieval | Published Pages in signed-out Incognito retrieved that same organization without the original page's memory or a Google login |
| Readable rejection | Invalid 43-character code returned readable `AUTH` rejection |
| Instructor finalization boundary | Python sport-only update to a created organization rejected with `FINALIZED` |
| Fresh sport screen | After reset, all six sports were unselected and Continue was disabled until selection |
| Published sport and draft saves | Sport selection and name draft autosave succeeded; logout/login restored the saved draft |
| Failed-save handling | DevTools offline draft attempt showed **Save not confirmed**; online **Retry save** completed and displayed **Progress saved** |
| Redirects and CORS | Observed POST `/exec` → 302 → `script.googleusercontent.com` 200 with readable responses; no OPTIONS preflight observed |
| Long-name layout | A 30-character nickname was checked and then reverted |
| Published final creation | Create Team completed from Pages; Python private backup confirmed the created organization at version 21 |
| Final instructor reset | Private backup retained before resetting the test game; league-001 reset to version 22 with the same issued code |
| Other game isolation | league-002 and league-003 stayed at version 1, unselected and unchanged |
| Responsive layout | Screenshots reviewed at 1800×1080 desktop, 1280×800 laptop, and 390×844 mobile viewport sizes |
| Public assets | Supplied photo, sport icons, and team logos used with the owner's authorization |

After the final backed-up reset, all three issued codes are ready for fresh
onboarding: `sport` and `organization` are null, and draft city/nickname are
empty. Only league-001 advanced through these tests; its current version is
22, while league-002 and league-003 remain at version 1. Migration itself did
not increment those pre-existing versions or replace code hashes.

Review screenshots remain private under `.local/review/`:
`welcome-desktop.png`, `sports-desktop.png`, `create-team-desktop.png`,
`create-team-laptop.png`, `create-team-mobile.png`, and `team-home-live.png`.
They are not public site assets or committed records. Raw before/after backups,
credential files, and Sheet identifiers also remain private.

Safari, Firefox, a second physical device, synchronized classroom load, and
quota-exhaustion behavior were not tested. A mobile-sized Chrome viewport is
layout evidence, not proof on a physical mobile browser. These results establish
the tested deployment and Chrome sessions, not universal CORS compatibility.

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
