# Local recruiting verification

This document records the **local acceptance before the initial release**.
See [release verification](recruiting-release.md) for subsequent deployment and
live checks. During local acceptance no Google script was
overwritten, live Sheet record reset, credential changed, commit created or
deployment requested during this work. The existing Pages workflow and public
Google configuration remain unchanged. Local test records are separate from
the existing class codes and instructor configuration.

## Commands and automated results

```bash
node --test tests/*.test.cjs tests/*.test.mjs
python3 -m unittest discover -s tests -p 'test_*.py'
git diff --check
```

On this computer, `/Applications/ChatGPT.app/Contents/Resources/node` can replace
`node` without installing a package. The pre-release suites passed **148 Node tests
and 45 Python tests**. One HTTP integration test is intentionally skipped by
default so ordinary test runs cannot mutate a running review fixture. Its
explicit local run also passed:

```bash
SM400_LOCAL_REVIEW_INTEGRATION=1 node --test tests/local-review.test.mjs
```

That integration uses only the isolated review server and league-802. It
checks complete recruitment, rereads, stable photographs and interviews, exact
replay, stale/duplicate requests, competing saves, independent same-sport leagues
and exclusion of private/source paths.

The offline tests cover nine sport configurations, legacy schemas, all approved
portrait pools/masks, sport-specific totals and rates, balanced historical
records, affordable positional completion, duplicate and uncertain mutations,
instructor flags, projection isolation, UI lifecycle, routes, formatting,
per-sport currency configuration, failed conflict reloads that keep edits blocked,
publication boundaries, and unsafe/corrupt local review stores.

The follow-up code roster combines the existing live codes and local review
codes in private `.local/access-codes.csv`, after an exact private backup.
Existing issued IDs/codes are unchanged. Seven additional Python checks cover
legacy/unified CSV compatibility and environment routing; the contract workflow
places a local row first and verifies that no local code reaches the live API
adapter. The local browser reached fresh sport selection at the loopback URL;
the earlier rejection was observed on the published Pages site.

## Native Chrome checks

Checked locally on 2026-12-19, including signed-out Incognito Chrome, using
`http://127.0.0.1:8765/game/` and the same authoritative Core/League rules loaded
by the isolated disk-backed review server.

| Check | Observed result |
| --- | --- |
| Saved team home | Restored independent league identity, historical record, funds and roster count |
| Roster and profiles | Selecting a row changed the portrait, identity, stats and profile; Back restored selection |
| Recruiting | Fifteen initial candidates; position/shortlist controls, prices, availability and open roles available |
| Interviews | Preset selection changed the stable answer; report navigation preserved filters |
| Shortlist persistence | Confirmed server save survived refresh/login and appeared in another session |
| Lost signing response | Server committed a $90,000 signing and dropped the reply; UI retained 9/12 and $420,000 as unconfirmed |
| Double confirmation / retry | Exact retry restored 10/12, $330,000 and the same player once; no second charge |
| Signed player identity | Alex Haven retained the same portrait and changed to the Mustangs uniform, number 10 |
| Independent retrieval | Incognito restored the signed roster and balance without the first page's memory |
| Stale browser save | A second session's edit caused the first to show a conflict; Reload retrieved the confirmed shortlist |
| Restart persistence | Server stopped/restarted; store bytes, versions and decisions were unchanged; completed league-802 restored 12/12 and $130,000 |
| Feature locks | Default direct Team stats URL showed the lock screen; keyboard focus exposed the unlock explanation |
| Instructor reversal | Local feature command enabled Team stats; reversal returned flags to disabled without changing any student record |
| Portrait runtime | Real browser PASS for all 247 approved photos and 247 masks in dark/light kits |
| Portrait edge cases | Font, long nickname, 02/00 numbers, native proportions, untouched upper pixels, both keeper kits, missing photo, stale rendering and diamond-sport fallbacks passed |
| Responsive views | Reviewed 1800-wide desktop, 1280×800 laptop, and 390×844 phone views; costs and controls stayed within the page |
| Publication output | Only approved runtime copied; sources, references, review-only assets, archives and private data excluded |

The local server rejects outside Host/Origin values. The browser's explicit
loopback transport never forwards to Google; using a generic local file server
without review configuration fails closed. No browser-only storage fallback is
used.

## Private review artifacts

Screenshots are saved under `.local/review/recruiting/`, outside publication:

- `team-home.png`
- `roster-full.png`
- `player-profile.png`
- `player-scouting.png`
- `recruiting-board-full.png`
- `recruit-report.png`
- `signing-result.png`
- `laptop-1280.png`
- `mobile-recruiting.png`
- `mobile-report.png`

Large full-page table captures use taller desktop viewports so the visibility
observer can render all displayed rows before export. The 1280×800 and 390×844
captures preserve the tested viewport sizes.

## Before deployment

The user subsequently authorized deployment. Follow
[recruiting-upgrade.md](recruiting-upgrade.md) for the existing project's
combined-source layout, private backup, additive schema-3 migration, same-URL
deployment, flags and rollback. Upgrade the backend before publishing the
frontend, then verify real Google redirects/CORS, cross-session persistence and
save failures using designated fictional records.

Google execution latency, new-payload CORS, classroom concurrency/load and quota
exhaustion have not been tested for recruiting. Safari, Firefox and a second
physical device were not tested; Chrome viewport emulation establishes layout
only. Baseball and softball gameplay are present, with jersey fallback pending
photo approval. Future simulations, advanced analytical tools and grading are
outside this milestone.
