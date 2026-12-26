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

## Scope of the original verification

This record describes the initial Week 3 release. The [current workflow](week3-architecture.md)
requires an explicit action to start the five-game sample. Weeks 5 and 6
add separate simulation steps. Week 7 adds interactive coaching. Later games
use bounded storage and preserve the original observations and assignment.

## Pair-specific statistics audit

Run `PERFORMANCE_AUDIT=1 node --test tests/performance-options.test.mjs`
for the full nonplayable audit. It compares 10 matched fictional seeds per
sport before and after the change. The fixtures vary starters and cycle the
extra roster spot across positions, including backup kickers and punters.
Each comparison uses the two players' full five-game logs. The earlier
measurement uses the unprofiled season, the prior catalog and the two-value
rule. Each mean is per eligible starter/reserve pair in its own version.
The expanded mean includes the primary choices.

| Sport | Old mean | New initial mean | Expanded mean | Pairs before → after | Initial choices with 3+ values each | Graphs checked |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Men's basketball | 32.80 | 6.00 | 24.25 | 80 → 80 | 480 / 480 | 1,940 |
| Women's basketball | 32.92 | 6.00 | 24.36 | 80 → 80 | 480 / 480 | 1,949 |
| Men's soccer | 22.61 | 5.99 | 14.03 | 248 → 234 | 1,123 / 1,402 | 3,283 |
| Women's soccer | 22.86 | 6.00 | 13.83 | 250 → 237 | 1,187 / 1,422 | 3,278 |
| Men's volleyball | 20.67 | 6.00 | 14.24 | 84 → 144 | 840 / 864 | 2,050 |
| Women's volleyball | 20.65 | 6.00 | 14.32 | 84 → 144 | 840 / 864 | 2,062 |
| Football | 7.04 | 4.81 | 5.46 | 622 → 624 | 2,975 / 3,002 | 3,408 |
| Baseball | 20.86 | 6.00 | 14.53 | 143 → 146 | 756 / 876 | 2,121 |
| Softball | 22.84 | 6.00 | 16.15 | 74 → 101 | 540 / 606 | 1,631 |

The 90 new leagues covered all 46 sport and position combinations. Across
1,790 starter/reserve pairs, 9,221 of 9,996 primary selections had at least
three observations per athlete. The remaining selections had at least two.
For each of the 21,722 available comparisons, the test checked the rendered
SVG dot count, finite values, role eligibility, variation, sample standard
deviation, nonappearances and applicable rate denominators. Reversing the
players left the choices and order unchanged. The earlier menus included
3,898 comparisons in which both athletes had only observed zeros.

### Findings by role

- Basketball guards can compare assists and turnovers, or shooting and
  points per minute. Frontcourt pairs can compare rebounds, blocks and field
  goal percentage. A historical pair with zero blocks in every appearance
  remained readable, while a fresh pair no longer saw that series.
- Soccer defenders received tackles won, clearances and interceptions.
  Midfielders received key passes and passing accuracy. Forwards received
  shots and finishing measures. A keeper's pair could compare saves, save
  percentage and goals allowed. Keeper changes consumed an existing
  substitution, reducing the number of field-player pairs in this sample.
- Volleyball setters could compare assists per set. Hitters could compare
  kills and hitting efficiency. Middle blockers saw blocking opportunities.
  The new reserve libero rotation supported digs and serve-receive errors.
- Football quarterbacks had passing and completion measures. Running backs
  had carries and rushing efficiency. Receivers and tight ends had receiving
  measures. Linemen could compare sacks allowed per 100 pass blocks. The
  three defensive positions had tackles per 100 snaps plus applicable sack
  or interception counts. The extra specialists had real kicks and punts.
- Baseball and softball pitchers could compare strikeouts, earned runs, ERA
  and WHIP. ERA used 27 and 21 pitching outs respectively. Softball pitchers'
  batting observations required trips to the plate. Catchers, infielders
  and outfielders had role-specific fielding measures alongside batting
  and baserunning evidence. OPS required both on-base chances and at-bats.

These are coverage checks on fictional samples. Actual availability depends
on roster composition, appearances and opportunities. Sparse positions can
have fewer than four choices. Previously saved evidence and retired
definitions are covered separately from new comparison eligibility.
