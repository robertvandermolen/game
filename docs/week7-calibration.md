# Week 7 coaching calibration

Run `node tests/calibrate-coaching.cjs 100 10` with the repository fixtures.
The output is one JSON record per fictional game. The 900 trials use
generator 4, 100 different roster and game seeds per sport, alternating
venue, the first opposing roster, a fixed 50% starting win estimate and
20% draw estimate in soccer. Personal choices cycle through the options
using the trial number and call count. The study measures this policy,
not the behavior or win rates of real students.

## Minimum participation with close returns

Each trial hands play to the assistant at 0% after eight personal calls.
The student takes each returned decision. Of the 900 games, 560 had at
least one return and 340 finished without another prompt. Personal and
eligible counts are means over the whole game. Eligible includes assistant
opportunities. Eighth-call times use median clocks or the modal half-inning.
Margins count points, goals, sets or runs according to sport.

| Sport | Personal | Eligible | Typical eighth call | Return | None | OT or extras | Median margin |
| --- | ---: | ---: | --- | ---: | ---: | ---: | ---: |
| Men's basketball | 8.64 | 152.89 | H2 · 15:42 left | 28% | 72% | 1% | 10.0 |
| Women's basketball | 8.73 | 153.93 | Q3 · 5:43 left | 29% | 71% | 5% | 10.5 |
| Men's soccer | 9.31 | 90 | H2 · 35:00 left | 77% | 23% | — | 1.0 |
| Women's soccer | 9.16 | 90 | H2 · 35:00 left | 66% | 34% | — | 1.0 |
| Men's volleyball | 10.14 | 185.34 | Set 2, leader on 20 | 93% | 7% | — | 2.0 |
| Women's volleyball | 9.78 | 177.33 | Set 2, leader on 20 | 88% | 12% | — | 2.0 |
| Football | 9.43 | 152.77 | Q3 · 9:03 left | 49% | 51% | 2% | 9.5 |
| Baseball | 9.56 | 81.02 | Top 6 | 61% | 39% | 12% | 2.0 |
| Softball | 9.62 | 64.81 | Top 5 | 69% | 31% | 9% | 2.0 |

Soccer had 21 men's and 24 women's draws. Volleyball had 41 men's and 32
women's fifth sets. In 44 men's and 38 women's matches at least one set
ran past its usual target. Football saw a successful two-point conversion
in 33 games. The line scores recorded 10 baseball and 15 softball walk-offs.

## Absolute final margins

| Sport | Tie | 1 | 2–3 | 4–7 | 8–14 | 15+ |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Men's basketball | 0 | 3 | 8 | 28 | 33 | 28 |
| Women's basketball | 0 | 7 | 11 | 15 | 33 | 34 |
| Men's soccer | 21 | 47 | 25 | 6 | 1 | 0 |
| Women's soccer | 24 | 35 | 32 | 9 | 0 | 0 |
| Men's volleyball | 0 | 41 | 59 | 0 | 0 | 0 |
| Women's volleyball | 0 | 32 | 68 | 0 | 0 | 0 |
| Football | 0 | 5 | 9 | 24 | 26 | 36 |
| Baseball | 0 | 39 | 33 | 22 | 6 | 0 |
| Softball | 0 | 43 | 27 | 25 | 5 | 0 |

## Matched play and sensitivity to coaching frequency

For the first ten seeds per sport, record the assistant's remaining actions
with returns off. Repeat from call eight at every slider value, selecting
that same play whenever prompted. The 90 paired trials had 5,242 eligible
post-minimum opportunities per setting. The personal shares were 0%,
28.5%, 53.9%, 77.3% and 100% respectively. Each paired trial retained
the exact final state and box score at all five settings. Different
tactical choices can change the result. Priority for key opportunities
and the limited sample explain why intermediate percentages are approximate.

The longest measured archive by uncompressed length was 622,850 UTF-16
units for 165 personal calls. Gzip plus web-safe base64 occupied 64,184
characters in the Node fixture. These figures cover the coached game
object alone. The Sheets adapter also stores the surrounding season and
account. Separate integration tests verify manifest recovery, selective
row writes, a long game with both meetings and the legacy formats.

## Limits of the model

Returns are more common in volleyball because every set can offer a
separate turning point. A long extra-inning game can produce several
more interruptions. The student can turn off returns and simulate at
any subsequent stop. Soccer compresses play to minute-level possessions.
Football uses play duration for clock management without a separate
timeout inventory. A send or hold instruction applies if a single occurs.
The softball drag bunt uses speed. These are simulated tactical models
and their forecasts have not been validated against real competitions.
