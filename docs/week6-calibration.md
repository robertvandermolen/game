# Week 6 calibration

The measurement used **900 independent fictional leagues in each version**, 100 per
sport variant, with the same seed list in each run. Each version produced
21,600 league finals through round 12. Every table with arrows reads **previous
→ revised**. Values are percentages unless indicated. Samples contain no
student accounts. These are simulation diagnostics, with sampling variation
and deliberate fixture selection. They do not predict an individual student's
experience.

## Experimental design

Run `node tests/calibrate-week6.cjs 100` against the current source. For the
baseline, run the same script with the pure backend modules and ranking math
from revision `b9a1f6a`. The script prints one JSON line per sport. Seeds are
`fictional-ranking-study-<sport>-<index>`, indices 0–99. It signs eligible
recruits by price in either direction, games played or seeded choice, including
the discretionary spot. It varies three lineup decisions, eligible reserve
pairs, playing-time plans, Week 5 votes, the night-off route, personal picks,
managed starters and locked weights. Ballots sample standings, scoring margin,
schedule plus win percentage, win quality and shuffled orders. Eligible
comparisons and results can differ between versions.

The harness compares two first-round saves from identical inputs with different
legal personal picks in every league. The two games and any schedule assignment
must match exactly. It checks the saved poll, games and ranking
history. `tests/season-profiles.test.cjs` separately checks the previous build's
complete opening vectors, all 24 oriented schedule permutations, the private
schedule boundary, the Week 5 checkpoint, different starters and playing-time
choices, and identical game records after locking different formulas.

## Ranking sensitivity

A flip requires a different **unique** favorite. Creating or breaking a tie
alone never qualifies. The next two fixtures use the actual round 11 snapshot.
The ranking columns measure the share of leagues with a pair reversing order
anywhere among the five teams. The pick columns require a reversal in at
least one of the two scheduled round 12 games.

| Sport | Rank 10 | Rank 20 | Rank 25 | Pick 10 | Pick 20 | Pick 25 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Men’s basketball | 46 → 89 | 73 → 96 | 82 → 97 | 10 → 89 | 22 → 95 | 30 → 96 |
| Women’s basketball | 55 → 90 | 82 → 97 | 91 → 97 | 6 → 89 | 25 → 93 | 34 → 95 |
| Men’s soccer | 54 → 94 | 85 → 100 | 90 → 100 | 18 → 94 | 26 → 100 | 34 → 100 |
| Women’s soccer | 51 → 87 | 86 → 96 | 91 → 96 | 13 → 87 | 23 → 94 | 30 → 95 |
| Men’s volleyball | 51 → 82 | 77 → 97 | 89 → 97 | 14 → 81 | 23 → 95 | 30 → 96 |
| Women’s volleyball | 53 → 89 | 81 → 94 | 88 → 94 | 10 → 89 | 23 → 93 | 28 → 93 |
| Football | 56 → 95 | 90 → 98 | 95 → 99 | 15 → 95 | 33 → 97 | 39 → 98 |
| Baseball | 64 → 92 | 86 → 97 | 92 → 98 | 22 → 92 | 35 → 96 | 40 → 98 |
| Softball | 56 → 95 | 86 → 96 | 92 → 96 | 14 → 95 | 29 → 96 | 34 → 96 |
| **All** | 54 → 90.3 | 82.9 → 96.8 | 90 → 97.1 | 13.6 → 90.1 | 26.6 → 95.4 | 33.2 → 96.3 |

Each step changes **one raw weight** by exactly 10, 20 or 25 from the default,
in either legal direction, holding the others and cap fixed. Equal defaults
changed from 25 to 5, so adding 10 now raises the effective share from 25% to
50%, up from 31.8% under the old defaults. This is a larger change in influence.
To compare sensitivity on a common scale, the next table tests the same ±10
**percentage points of effective share** in each version, redistributing the
balance equally. The two changes should be interpreted separately.

| Sport | ±10 pp pick | Alternative pick | Hypothetical | Opposing strengths | Cap | No extreme flip | Low variation |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Men’s basketball | 15 → 49 | 54 → 97 | 96 → 97 | 92 → 97 | 33 → 44 | 54 → 2 | 4 → 2 |
| Women’s basketball | 14 → 53 | 48 → 97 | 96 → 97 | 90 → 97 | 37 → 47 | 56 → 2 | 3 → 3 |
| Men’s soccer | 21 → 52 | 51 → 100 | 98 → 100 | 97 → 96 | 37 → 38 | 55 → 0 | 2 → 0 |
| Women’s soccer | 15 → 52 | 54 → 96 | 98 → 96 | 95 → 92 | 42 → 48 | 50 → 4 | 1 → 3 |
| Men’s volleyball | 16 → 46 | 54 → 97 | 96 → 97 | 89 → 95 | 23 → 33 | 57 → 3 | 3 → 3 |
| Women’s volleyball | 15 → 51 | 47 → 95 | 96 → 95 | 91 → 94 | 29 → 34 | 60 → 5 | 4 → 4 |
| Football | 22 → 53 | 52 → 99 | 99 → 99 | 95 → 97 | 45 → 45 | 51 → 1 | 0 → 1 |
| Baseball | 25 → 47 | 63 → 98 | 99 → 98 | 99 → 96 | 48 → 46 | 43 → 0 | 1 → 2 |
| Softball | 19 → 57 | 49 → 96 | 98 → 96 | 95 → 96 | 40 → 50 | 54 → 3 | 2 → 3 |
| **All** | 18 → 51.1 | 52.4 → 97.2 | 97.3 → 97.2 | 93.7 → 95.6 | 37.1 → 42.8 | 53.3 → 2.2 | 2.2 → 2.3 |

- Alternative picks compare equal weights with each factor at 55% or 70% and
  the rest equal. A matchup must have two opposite outright favorites across
  that set. Hypothetical coverage applies the same test to all ten pairings.
- Opposing strengths require two teams to lead one another on different factors
  by at least 20 normalized points in each direction.
- Cap tests the minimum and sport maximum with equal weights. No extreme flip
  means no default pick reversed with any single weight set to 0 or 100.
- Low variation means no hypothetical reversal, no cap reversal and no ranking
  reversal from an exact 25-unit slider move. Other combinations may still move.

## Upsets and expert disagreement

The first three columns count **individual games** across the 200 round 11
fixtures per sport. Both means the winner was an underdog under both systems.
The last column is the success rate of the single sampled personal pick per
league. Draws count in these denominators and never qualify as upsets. Games
with no unique favorite cannot count as an upset for that method.

| Sport | Elo | Poll | Both | Personal pick |
| --- | ---: | ---: | ---: | ---: |
| Men’s basketball | 38 → 47.5 | 40.5 → 48 | 35 → 42 | 36 → 44 |
| Women’s basketball | 38.5 → 41.5 | 37 → 40 | 32 → 35.5 | 40 → 41 |
| Men’s soccer | 34 → 35.5 | 38 → 37 | 32 → 29.5 | 34 → 40 |
| Women’s soccer | 40 → 40.5 | 39.5 → 38 | 33 → 33.5 | 48 → 40 |
| Men’s volleyball | 36.5 → 41 | 37.5 → 42.5 | 28.5 → 33.5 | 36 → 45 |
| Women’s volleyball | 45 → 49.5 | 44 → 48.5 | 39.5 → 44 | 43 → 47 |
| Football | 45.5 → 40 | 48.5 → 40.5 | 42 → 35 | 47 → 44 |
| Baseball | 45.5 → 49 | 41.5 → 47.5 | 38 → 40.5 | 51 → 46 |
| Softball | 47 → 53 | 42 → 55.5 | 37 → 46 | 46 → 60 |
| **All** | 41.1 → 44.2 | 40.9 → 44.2 | 35.2 → 37.7 | 42.3 → 45.2 |

The next table measures the share of **rounds** in which at least one
underdog won across the two round 11 games. Either includes wins against one system when experts differ,
so the stricter Elo and both columns are more informative than either alone.

| Sport | Elo | Poll | Both | Either |
| --- | ---: | ---: | ---: | ---: |
| Men’s basketball | 61 → 70 | 66 → 74 | 59 → 66 | 68 → 78 |
| Women’s basketball | 64 → 64 | 62 → 64 | 55 → 59 | 70 → 68 |
| Men’s soccer | 54 → 54 | 62 → 55 | 52 → 46 | 64 → 63 |
| Women’s soccer | 63 → 66 | 62 → 65 | 55 → 60 | 70 → 70 |
| Men’s volleyball | 59 → 65 | 60 → 71 | 51 → 57 | 68 → 78 |
| Women’s volleyball | 72 → 76 | 71 → 71 | 65 → 68 | 77 → 78 |
| Football | 68 → 64 | 71 → 64 | 65 → 58 | 74 → 70 |
| Baseball | 72 → 70 | 65 → 74 | 63 → 65 | 73 → 78 |
| Softball | 69 → 76 | 62 → 80 | 57 → 70 | 73 → 85 |
| **All** | 64.7 → 67.2 | 64.6 → 68.7 | 58 → 61 | 70.8 → 74.2 |

An expert split requires opposing outright pregame picks. Its frequency is
shown across all four Week 6 games and as the share of leagues with at least
one split in each window. A split itself is never scored as an upset.

| Sport | Games | Round 11 | Round 12 | Either round |
| --- | ---: | ---: | ---: | ---: |
| Men’s basketball | 13.2 → 27 | 17 → 22 | 31 → 76 | 41 → 82 |
| Women’s basketball | 12.5 → 26.5 | 22 → 20 | 23 → 80 | 36 → 83 |
| Men’s soccer | 13.5 → 27.5 | 18 → 30 | 33 → 72 | 44 → 81 |
| Women’s soccer | 15.2 → 29.2 | 29 → 24 | 29 → 82 | 50 → 87 |
| Men’s volleyball | 15.8 → 26.2 | 31 → 32 | 28 → 69 | 50 → 79 |
| Women’s volleyball | 11.2 → 23.2 | 19 → 18 | 24 → 66 | 37 → 69 |
| Football | 13.5 → 26.2 | 19 → 20 | 32 → 75 | 43 → 81 |
| Baseball | 15 → 30.5 | 21 → 29 | 33 → 77 | 49 → 82 |
| Softball | 16 → 31.2 | 28 → 30 | 29 → 86 | 52 → 88 |
| **All** | 14 → 27.5 | 22.7 → 25 | 29.1 → 75.9 | 44.7 → 81.3 |

## Probability and scoring checks

For all four managed games, the **revised** Elo table pairs average estimated
underdog win probability with actual outright win frequency. Draws are separate.
No managed matchup in this sample had a tied pregame Elo ranking. The last two columns compare
average squared error of the home expectation against a constant one-half
forecast. A win is 1, a draw 0.5 and a loss 0. Lower error is better. A small
gap in the pooled event rates cannot establish individual-game accuracy.

| Sport | Elo estimate / actual | Draw estimate / actual | Elo error | Even error |
| --- | ---: | ---: | ---: | ---: |
| Men’s basketball | 45.2 / 47.8 | 0 / 0 | 0.250 | 0.250 |
| Women’s basketball | 45.2 / 42.8 | 0 / 0 | 0.241 | 0.250 |
| Men’s soccer | 35.2 / 37.2 | 21.4 / 21 | 0.196 | 0.198 |
| Women’s soccer | 35.5 / 37 | 21.4 / 23.8 | 0.191 | 0.191 |
| Men’s volleyball | 45.1 / 43 | 0 / 0 | 0.245 | 0.250 |
| Women’s volleyball | 45.1 / 47.8 | 0 / 0 | 0.247 | 0.250 |
| Football | 44.8 / 40.8 | 0 / 0 | 0.239 | 0.250 |
| Baseball | 45.8 / 48 | 0 / 0 | 0.249 | 0.250 |
| Softball | 45.8 / 50.5 | 0 / 0 | 0.251 | 0.250 |
| **All** | 43.1 / 43.9 | 4.75 / 5 | 0.234 | 0.238 |

For rounds 1–12, the next table reports **team scores**, with 4,800 per sport
and version. Review flags are above 125 basketball points, 7 goals, 3 sets,
70 football points or 20 runs. They are screening thresholds, never caps.
Volleyball reports sets won. Basketball shot volume was tempered at the player
level, with the largest reduction in flagged scores. Soccer draws and the
limited range of volleyball sets constrain some comparisons. Large genuine
results remain possible in every open-ended scoring model.

| Sport | Mean | Range | Flagged % |
| --- | ---: | ---: | ---: |
| Men’s basketball | 89.8 → 84.9 | 34–158 → 40–135 | 3.02 → 0.40 |
| Women’s basketball | 88.8 → 84 | 35–171 → 39–148 | 3.23 → 0.52 |
| Men’s soccer | 2 → 1.9 | 0–9 → 0–9 | 0.44 → 0.15 |
| Women’s soccer | 2.1 → 1.9 | 0–11 → 0–10 | 0.56 → 0.25 |
| Men’s volleyball | 2 → 2 | 0–3 → 0–3 | 0.00 → 0.00 |
| Women’s volleyball | 2 → 2 | 0–3 → 0–3 | 0.00 → 0.00 |
| Football | 24.8 → 24.3 | 0–83 → 0–85 | 0.25 → 0.21 |
| Baseball | 4.2 → 4.2 | 0–21 → 0–22 | 0.04 → 0.06 |
| Softball | 3.5 → 3.5 | 0–20 → 0–20 | 0.00 → 0.00 |

## Targets and limits

The targets were 90–100% for an alternative upcoming favorite, 80–90% for
at least one expert split and 70–80% for a first-round upset. The revised
sample measured **97.2%**, **81.3%**
and **67.2%** respectively using the Elo definition for the
last target. Requiring the winner to have trailed both experts gives
**61%**. Round 12 pairings use completed evidence to choose opponents.
No completed result is retried to meet a target. A 100-league sample for a
single variant has appreciable uncertainty. The pilot and final runs used
the same seeds, so these results measure calibration on the development
sample. An independent validation run could give different rates.
