# Fictional league and recruiting configuration

`backend/apps_script/League.gs` is the pure domain module for the live Apps Script
V8 backend and nonplayable automated tests. It uses no network service, athlete
identity, model, or future performance rating. All names, reports, interviews,
statistics, teams and history are fictional. Photographs are supplied separately
by SMWC Athletics and are never used to infer a player record.

Existing onboarding selections map explicitly: `basketball` →
`womens-basketball`, `soccer` → `womens-soccer`, and `volleyball` →
`womens-volleyball`. `football`, `baseball`, and `softball` retain their keys.
The generator also supports the three corresponding `mens-` variants for
configuration and automated fixtures, without adding a student setup step. A
variant may use an existing organization with the same sport family.

## Defaults

All amounts are whole US dollars in a fictional professional setting. Salary
is an annual commitment. One signing deducts that displayed salary exactly once
from the dedicated recruiting fund; existing annual payroll does not consume
that fund. Signing a player increases annual payroll by the same salary. This
milestone does not simulate contract payments or later seasons.

| Sport (both variants where available) | Total roster | Initial roster | Vacancies | Starting recruiting fund | Scheduled games in fictional prior season |
| --- | ---: | ---: | --- | ---: | ---: |
| Basketball | 12 | 9 | PG, SF, C | $420,000 | 30 |
| Soccer | 22 | 18 | GK, DEF, MID, FWD | $500,000 | 22 |
| Volleyball | 16 | 13 | S, OH, MB | $360,000 | 30 |
| Football | 45 | 40 | QB, WR, OL, DL, DB | $650,000 | 12 |
| Baseball | 26 | 22 | P, C, IF, OF | $500,000 | 60 |
| Softball | 20 | 16 | P, C, IF, OF | $400,000 | 48 |

Role capacities are defined in the `configure(...)` calls:


| Sport | Final position capacities |
| --- | --- |
| Basketball | PG 2, SG 2, SF 3, PF 2, C 3 |
| Soccer | GK 2, DEF 7, MID 7, FWD 6 |
| Volleyball | S 3, OH 4, OPP 3, MB 4, L 2 |
| Football | QB 3, RB 4, WR 7, TE 3, OL 8, DL 7, LB 5, DB 6, K 1, P 1 |
| Baseball | P 12, C 2, IF 7, OF 5 |
| Softball | P 6, C 2, IF 7, OF 5 |

Each sport's `configure(...)` call also ends with its currency options, currently
`{ currency: 'USD', currencyLabel: 'USD' }` for every sport. `currency` is a
three-letter uppercase ISO currency code used by the frontend formatter;
`currencyLabel` is its nonempty display label, at most 32 characters without
control characters. The domain validates these private configuration values and
projects them as `config.currency` and `config.currencyLabel`. For example, a
new reviewed Canadian-dollar configuration can use
`{ currency: 'CAD', currencyLabel: 'Canadian dollars' }`. Amounts remain whole
units of that configured currency; changing the unit does not convert prices or
budgets. Set those numeric defaults consistently when designing a new sport
configuration. Existing generator-v1 saves retain their current USD settings;
a currency revision needs the same versioning/migration review as other saved
league configuration. Students cannot supply or override currency settings.

Each league starts with 15 candidates. Players have one position in this round;
the display does not imply secondary-position eligibility. Some candidates may
have a position already filled, so the board explains that no opening remains.
Prices vary independently of generated statistics and observations. There is
no combined rating or guaranteed best choice.

The server checks position capacity, affordability and the least expensive
remaining completion before accepting every signing. Because each player has
one role, summing the cheapest needed candidates for each role gives an exact
completion check. A signing that would prevent filling every remaining role
is rejected with an explanation. The public candidate fields `recruitable` and
`signingBlockReason` use these same rules for the confirmation screen.

## Stable generation and storage

`LeagueCore.create({sport, organization, seed, leagueId})` requires a private,
independently generated seed of at least 16 characters and a separately generated
league ID. The authoritative service supplies those values; callers must never
derive the seed from a public access code. The seed is excluded from student
projections. Distinct seeds produce independent same-sport teams, four opponent
rosters, prior histories, candidates, reports and interview answers.

For each of the three completed seasons, historical records cover the same five
teams. Every team has its configured game count, league-wide wins equal losses,
and soccer draws occur in pairs. A separate deterministic stream tallies these
past results from equal pair meeting counts and, where needed, one additional
meeting around a five-team ring. This history is separate from the
[current season](week3-architecture.md), which starts only when the student
chooses **Simulate First 5 Games**.

Compact state stores `schemaVersion: 1`, the league's `generatorVersion`, `seed`,
`leagueId`, `sportKey`, `signedIds`, `shortlistIds`, and `portraitAssignments`.
Every permanent player ID has a persisted portrait entry, including `null`.
The generator reconstructs content from that version and seed on read. Signing
changes the player's team and uniform number, preserves their ID, photograph,
statistics and report, removes them from available candidates and shortlist,
and derives the remaining money from signed decisions. No balance is accepted
from a client. Domain operations return a new state and preserve their input
for safe storage retries.

Changing an existing version's configuration, name arrays, observations, price
formula or random stream would change saved leagues. Preserve the generator
for each existing save. A future content/configuration revision must add a new
generator version and retain the old dispatch path, or prepare an explicit
reviewed migration.
Storage receipt handling, concurrency control and additive onboarding migration
are described separately in [the recruiting upgrade](recruiting-upgrade.md).

## Portraits and sport statistics

The backend pools match the 339 approved entries in the runtime catalog.
The initial roster and all 15 original candidates get distinct photos, even
after recruiting closes. The original candidate ID keeps the same face through
signing. Opponent rosters retain `null` and use the jersey fallback.

Women's soccer has 46 portraits. Only goalkeepers use `ws28`, `ws29` and
`ws40`–`ws44`. The remaining 39 are field players. Softball has 32 Varsity
portraits. Baseball's 40 Pinstripe portraits have independent `ba` IDs and
fitted layers, separate from men's soccer. The renderer loads visible players'
photo and mask pairs on demand and applies the fictional nickname, team
colors and uniform number. Photographs are courtesy of SMWC Athletics.

The approved SB03 and SB10 garment bases, masks and collars correct both
shoulders. SB13 changes only the viewer's left shoulder. The renderer uses
the same lettering, buttons and stripes. Keep originals and proof sheets
outside the publication tree. Check corrected layers with the production
renderer against the approved blue and white proofs and additional colors.

Existing saves reserve each assigned face before any empty slot is filled.
The private seed drives a separate cosmetic shuffle, independent of gameplay
and of which candidates were signed. Reading an old save fills its explicit
null slots on a copy. A subsequent game save persists the completed map.
Instructor inspection never writes a migration.

Column definitions live next to sport configuration and are projected as
`config.rosterColumns` and `config.statColumns` (`key`, `label`, optional
`format` and eligible `positions`). Values are season totals except explicitly labeled averages and
percentages. Basketball shooting percentages and soccer save percentage use
0–100 units. Volleyball hitting percentage and batting averages use decimal
fractions. Baseball innings use baseball notation (for example `42.2` means
42 innings and two outs), with the integer `outs` denominator retained in the
generated stats. ERA uses nine innings for baseball and seven for softball.
Rates use recorded totals. Missing applicable
rate denominators produce `null`, which the UI should show as a dash.

Scouting observations are authored per role. Coach notes, availability and the
three stable preset interview answers refer to the same player record. Absences
have no invented medical explanation and do not predict future availability.
Reports state the limited observed-game sample. Historical records and reports
are available for traditional scouting. Scouting never advances the season.

## Automated verification

Run `node --test tests/league.test.cjs` (or use the Node binary bundled with the
local ChatGPT application if Node is not on `PATH`). The suite covers all nine
variants, explicit defaults, deterministic reconstruction in an Apps Script V8
context, distinct private seeds, legal and illegal spending, preservation of
an affordable completion after each accepted signing, immutable decisions,
duplicate player protection, stable interviews, unique persistent photographs,
goalkeeper restrictions, fictional-name uniqueness, sport-specific totals/rates,
and corrupt-state rejection. Storage/API suites cover version conflicts,
duplicate request receipts, failed saves and second-session retrieval.

## Player statistics and lineup evidence

New leagues use generator version 3. Versions 1 and 2 retain their original
deterministic generation. New opportunity counts come from a separate seeded
stream. Missing historical counts remain unavailable. Compact league state includes recruiting events,
history completeness metadata and optional Week 2 decisions/assignments. No read
rewrites a saved league. Rate definitions, role eligibility, raw-total projections
and lineup snapshots are described in [Week 2 architecture](week2-architecture.md).
