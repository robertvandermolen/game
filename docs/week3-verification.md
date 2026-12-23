# Week 3 verification

Verification uses pure nonplayable fixtures, mocked services or temporary
anonymous accounts on the existing live backend. No local game server or second
playable site is created. Existing student accounts are not used for mutations.

## Automated coverage

The existing JavaScript checks and new Week 3 checks passed, including backend
storage, instructor authorization and journal recovery, legacy leagues,
recruiting, Week 2 rates/lineups, student controllers, branding, portraits,
publication boundaries and all nine sports. The 54 Python maintenance checks
also passed. Focused checks were rerun after subsequent fixes.

New checks cover locked defaults and independent unlocks; prerequisites and
projection/save redaction; earlier-week relocks; deterministic independent
seasons; exactly five student games and coherent league schedules/standings;
sport-specific participation and scoring identities; factual persistent news;
sample SD with n-1; missing observations, valid zeros and lower-preferred
targets; negative rate scales; the supplied A/B statistical regression;
server-derived assignment snapshots; future usage adjustments for both home
and away rosters; storage bounds; interrupted journal recovery and request
replay; retained generator-v1/v2 leagues; read-only instructor inspection;
and rejection of altered snapshots, raw statistics, roles and scores.

## Live release

The existing Apps Script endpoint was updated to version 16 on December 23,
2026. A private owner-run acceptance flow on the same Sheet verified a fresh
anonymous football account: prerequisites, five-game advancement and exact
retry, draft/confirmation, usage snapshots, read-only instructor inspection and
relocks. The temporary account was removed with normal verified-backup safeguards.
A separate read-only backup comparison confirmed the four original rows exactly
unchanged. Class settings remain unchanged; Week 3 defaults locked.

The packed format additionally passed all nine sports with maximal recorded
interview/shortlist history and 16 outer receipts. The largest tested football
state is 44,526 characters. Legacy uncompressed statistics and news expand to the
same public projections. Source commit `055b988` was published by the existing Pages workflow.
[Deployment run 51412155209](https://github.com/robertvandermolen/game/actions/runs/51412155209)
completed successfully; all eleven checked live HTML, JavaScript and CSS files
match the tested source byte for byte. Only `site/` was uploaded. Private backup
snapshots, instructor procedures and owner-run acceptance tools stay in ignored
`.local/`; credentials, access codes, raw records and private documents are
never published.

## Scope

The engine records statistical competitions rather than interactive
play-by-play. Automatic sport adapters cover the modeled scoring and
participation rules; injuries, contracts, trades, finances and future coaching
controls are not implemented. Week 3 stops at five student games. Further
advancement requires a later implemented week and versioned bounded storage.
