# Local recruiting review

This isolated review runs the same recruiting save rules against synthetic
data on this computer; it does not
contact Google or read the existing instructor configuration or class code CSV.
It remains separate from the published game and its Google data. See
[release verification](recruiting-release.md) for the current live deployment.

## Start the review

Run from the repository directory:

```bash
node tools/local-review.mjs serve
```

If `node` is unavailable on the shell PATH, the installed ChatGPT app includes
this executable:

```bash
/Applications/ChatGPT.app/Contents/Resources/node tools/local-review.mjs serve
```

Leave that terminal running. Open the familiar private `.local/access-codes.csv`
and find an `environment` of `local-review`. Copy the entire 43-character
`accessCode` cell, then open that row's `gameUrl`:
[the local game](http://127.0.0.1:8765/game/). Copy the code, not the `gameId`
or the whole CSV row. `league-811` is the fixture initially prepared for fresh
onboarding. Progress is preserved after you start it.

The [local review page](http://127.0.0.1:8765/__local/review) also lists these
synthetic access codes. The review includes women's and men's sport variants,
football, baseball, softball, a second basketball organization, and a fresh
onboarding record. These codes have no access to class records.

The server binds only to `127.0.0.1`. Use that exact host and default port for
this review. Stop it with Ctrl+C. Restarting the same command recovers confirmed
progress, feature settings, independently generated league seeds, receipts and
portrait assignments from disk; it does not reset records.

The review's data files are exclusively:

- `.local/recruiting-review/store.json`: synthetic records, local instructor
  token, compact league decisions, feature settings and save receipts.
- `.local/recruiting-review/access-codes.csv`: synthetic review codes.

The existing `.local/config.json` remains separate. At the user's request,
`.local/access-codes.csv` now combines the original live code rows and the local
review rows, with `environment`, `gameUrl`, and `sportVariant` columns. Original
issued IDs/codes are preserved and the previous CSV has a private backup under
`.local/backups/`. Local codes work only on the loopback preview; live codes work
on the published GitHub Pages site. The Python instructor tools filter live
rows and reject local review targets before contacting Google. The dedicated
review server still reads only its own isolated directory and does not update
the combined roster on restart.

Keep all local files private and outside `site/`; do not copy
codes or store contents into screenshots, commits, or deployment artifacts.
Do not use the production Python instructor commands against this review data.

## Try feature locks locally

In a second terminal, with the review server running:

```bash
node tools/local-review.mjs features list
node tools/local-review.mjs features enable teamStats
node tools/local-review.mjs features disable teamStats
```

Use the absolute Node executable above in place of `node` if needed. The final
command reverses the example. Other supported flags are `advancedAnalytics`
and `gameLog`; traditional scouting stays available. Refresh the game after a
change so its session receives the current flags. The command reads the current
local feature revision and sends a versioned update to the loopback server.
These commands affect only the review store's local feature property, preserve
student data, and do not touch Google Script Properties. Future simulation and
advanced analytics remain outside this milestone; an enabled feature displays
the appropriate current availability/preview message.

The prepared production Python commands and their explicit feature-version
arguments are documented in [the recruiting upgrade guide](recruiting-upgrade.md).
They are separate from these local diagnostics.

## Try uncertain saves locally

These diagnostics arm a single synthetic shortlist/sign save. Keep a review
team with an open recruiting spot selected, and use the normal game controls:

```bash
node tools/local-review.mjs failure drop-after-write
```

The next successful shortlist or signing commits its state and receipt to disk,
then the server drops the response. The game should show an unconfirmed save.
Use its retry control to send the exact same request; a signing must deduct the
cost only once. Refresh or sign out and re-enter the same synthetic code to
check the confirmed roster and budget.

```bash
node tools/local-review.mjs failure unavailable-before-write
```

The next shortlist/sign attempt receives a synthetic unavailable response
before any write. Retry the pending save normally after the failure. Both modes
are consumed once; they do not affect ordinary reads or league initialization.
Clear an armed diagnostic explicitly with:

```bash
node tools/local-review.mjs failure off
```

Diagnostics reset to off when the server restarts. They never inject failures
into the live deployment. Do not use a fresh request ID or a different signing
to retry an uncertain save.

## Isolation and publication boundaries

The review server serves `site/` under `/game/`, plus explicitly named local
review pages. Its synthetic `config.json` enables the local API transport. The
frontend uses that transport only when the hostname is exactly `127.0.0.1` or
`localhost` **and** the fetched configuration explicitly sets `localReview: true`.
Other hosts use the normal configured Apps Script transport. Local transport
sends to `/__local/api` on the current origin and never forwards to Google; the
server rejects a supplied browser Origin that differs from its exact loopback
origin. The ordinary public configuration is unchanged.

Only `site/` belongs in the Pages publication output. Keep source archives,
`SM400-Portraits-v3/`, references, review-only portraits, sources and `.local/`
outside it. Use only the approved `site/assets/portraits/` runtime. Baseball and
softball retain jersey fallbacks while their photographs await approval. The
visible fiction/attribution note applies throughout: names, interviews,
statistics and scouting reports are fictional; photographs are courtesy of
SMWC Athletics. No invented statement is attributed to a real athlete.

This review adds no service or billing requirement. The existing free Pages
hosting, private Sheet and project `/game/` path remain the deployment design;
the separate personal Pages site remains unchanged.

Before any deployment, review the three Apps Script sources (`League.gs`,
`Core.gs`, `Code.gs`) and follow the precise private backup, additive schema-3
migration and rollback steps in [the recruiting upgrade guide](recruiting-upgrade.md).
Do not update the deployed script, reset class records, rotate credentials,
or deploy merely to run local review.

## Verification record

See [recruiting-verification.md](recruiting-verification.md) for the completed
local checks, commands, review screenshots, and remaining deployment gates.
Live Google persistence/CORS results are recorded separately in the release
verification. The historical onboarding acceptance is preserved in
[verification.md](verification.md).
