# Week 7 — Do You Play It Safe?

## Access and fixture selection

The Game Day section has two independent features. `gameDay` owns the
[Week 6 ranking work](week6-architecture.md). `coach` requires the effective
Week 7 unlock and all six saved completion facts. It defaults to locked.
The server checks access on both projection and mutation. Team Home,
Continue Week, navigation and direct routes follow the same progression.
Inspection and View as Student are read-only.

`CoachCore` in `backend/apps_script/Coach.gs` uses the Week 6 checkpoint
through round 12. The second managed final completes Week 6 once the upset
pick, locked system and advance predictions are saved. There is no additional
vote, results acknowledgment or accuracy requirement. The pregame forecast
uses the published round 12 poll and the unchanged locked ranking formula.
`SeasonCore.nextStudentFixture` skips byes and returns the
next scheduled matchup, currently in round 13. Scouting uses only prior
results, including form, points or runs scored and allowed, sport-specific
team totals, Elo, the published poll and the student's locked ranking system.
The student starts with the last managed lineup. Its summary opens into
a position editor. Football uses offense, defense and special teams tabs.
Changes must use distinct players eligible for the original slots.
The latest confirmed playing-time plan applies when its starter and
reserve retain their respective roles.
The start action records that plan with the lineup. Later edits affect only
unstarted games. Every call, resumed broadcast, posted box score and replay
uses the plan captured at the start. Older games without an explicit plan
use their original Week 3 confirmation.

## Record versions

The server chooses the engine from the saved game. A pregame draft has
no recorded plays and can start on the current engine. An unfinished game
stays on its original engine, including after a relock or deployment.

| Coaching record | Game engine | Coached statistics | Personal decisions |
| --- | --- | --- | --- |
| 4 | 3, continuous play | 4 | Every tactical choice by default, with a minimum of eight |
| 3 | 2, selected opportunities | 3 | Eight scheduled stops, then a configurable share |
| 1 or 2 | 1, original format | Original vector for the game | Three |

The public coach projection has its own schema version. The browser
dispatches on `coach.game.version`. Older projections with no game version
use the original broadcast. The season segment's `coachVersion` identifies
the fixture format and is independent of the game engine.

## Saved transitions for engine 3

`student.league.coach` uses the existing game revision, request ID,
durable receipts, shared script lock and recoverable transaction journal.
The server validates the stage and the allowed inputs. Neither page entry
nor a projection advances the contest.

| Stage | Step | Committed change |
| --- | --- | --- |
| `pregame` | `draft` | Save the eligible starters and pregame forecast without playing. |
| `pregame` | `start` | Capture the plan and lineup, resolve the opening and stop at the first tactical decision. |
| `call` | `choose` | Check the personal call index, event index and option ID. Apply any legal pitch target, resolve one personal choice and follow any active delegation. |
| `call` | `delegate` | Validate the scope, tactical plan, frequency, pause preference and playback mode. Record assistant decisions up to the next stop. |
| `call` | `batch` | Replay 1–16 ordered choices or handoffs for this game, then commit the group under one revision. |
| `finish` | `finish` | Post the recorded final, other scheduled games and the new poll and ranking history. |
| `review` | `review` | Schedule 30 minutes of practice from the posted film. Engines 1 and 2 keep Defend and Reconsider. |
| `complete` | Read only | Retain the game and review for replay and Board Meeting 2. |

[CoachCore](../backend/apps_script/Coach.gs) owns access to the fixture,
the saved stages and the season handoff.
[ContinuousCoach](../backend/apps_script/Continuous.gs) owns the opening,
snapshots, server resolution and result for engine 3. Its public counterpart,
[LiveFilm](../site/assets/live-film.js), links the same sport routines to the
browser's drawing callbacks. The shared files run on both sides.

| Sport module | Opening, regulation and finish | Short handoff | Extended handoff |
| --- | --- | --- | --- |
| [Court](../site/assets/live-court.js) · basketball | Opening tip. Men's teams play two 20-minute halves and women's teams four 10-minute quarters. Ties add five-minute overtimes. | Possession | Half, quarter or overtime |
| Court · men's and women's volleyball | Opening serve. First to three sets, to 25 in the first four and 15 in the fifth, always by two. | Rally | Set |
| [Field](../site/assets/live-field.js) · football | Coin toss and kickoff. Four 15-minute quarters, then paired possessions from the 25. Two-point tries follow touchdowns in the second overtime. From the third, teams alternate two-point attempts. | Up to two snaps | Drive |
| Field · men's and women's soccer | Kickoff, two 45-minute halves and a possible draw. | Attack | Half |
| [Diamond](../site/assets/live-diamond.js) · baseball and softball | Visitors bat first. Nine innings in baseball and seven in softball. Play continues through a tie, skips an unnecessary home half and stops on a walk-off. | At-bat | Half-inning |

### Personal calls and delegation

The opening ceremony receives no credit. A tactical decision such as
receiving or deferring after winning the toss does count. The game stops
at each unresolved decision, including follow-up reads within the same
possession. The eighth personal choice unlocks additional controls without
interrupting play. Every later personal choice remains available for review.

Before eight, only a short `unit` is available. The server checks the
sport's lower bound on remaining opportunities before each delegated call,
leaves room for the outstanding personal decisions and rejects a final with
fewer than eight. An urgent short handoff covers one choice. An available
`period` handoff after eight stops when the current stretch ends.

A `game` handoff offers two tactical instructions and a personal share of
0%, 25%, 50%, 75% or 100%, initially 50%. The explicit handoff delegates
the current opportunity unless the student keeps every play. Later
opportunities use a separate draw for the share. The middle values describe
a probability per eligible stop, so the final proportion varies. At an
intermediate share the saved policy can resume after a personal call.
A manual takeover clears it on the next submitted choice.

Automatic returns default on, including at 0%. The current sport routine
identifies a reason to pause before a later decision, such as a fourth
down, a late shot, a play at home or set point. The student can turn
pauses off. Only engine 2 uses a threshold based on the range of win
estimates.

At 0% for the rest of the game, watching commits batches of up to four
assistant calls. The active viewing sequence requests the next batch when
the previous one finishes. Skipping can resolve the remaining stretch in a
single request. The play draws depend on the recorded event index, so the
same decisions produce the same play history across batch boundaries.
Takeover acts at the next unresolved opportunity. Committed calls stand
even if their animations have yet to play. Reopening a saved checkpoint
alone never requests more assistant play.

## Event history and replay

The private game holds `opening`, `tape`, `calls` and `pending`. The
opening records the draws consumed before the first choice. Each tape row
records one personal or assistant selection and can span several animation
scenes. It carries the active participants, score before and after, choice,
pitch target when used, consumed samples, event labels, commentary,
statistic changes and the resulting estimates. Assistant selections carry
a plan and a null personal call index. A personal call preserves the
pre-call situation, all alternatives and forecasts, selected option,
outcome, post-play estimates and event index. The pending snapshot points
to the next event and personal call positions.

The server owns the official tape. The opening and the single-action
fallback use private season inputs. During continuous play the browser
generates a random 128-bit value for each choice or handoff. Both sides
use [LiveDecisions](../site/assets/live-decisions.js) to derive the play
draws and coaching frequency separately. Watched stretches reuse their
initial value to keep skipping and watching consistent. The server
validates the choices and calculates scores and statistics itself. A
modified client could deliberately select a favorable random value.
The private season seed and results of future fixtures stay on the server.
Reconstruction starts from the recorded opening and advances the shared
callbacks with each recorded selection and its samples. Missing or unused
samples signal an incompatible replay. Drawing a frame must consume no
play draws. Changes to the order or number of draws require a compatible
reader for saved films.

[The browser broadcast](../site/assets/live-game.js) mounts inside the
existing management screen. [Shared drawing code](../site/assets/live-art.js)
renders numbered athletes, equipment, result banners and changes of
possession on an 824 × 640 surface at double resolution. Team zero is the
student. The scheduled home index controls venue and batting order. Similar
uniform colors use a contrasting opponent kit. Matching nicknames get home
and away qualifiers.

Selecting a play records the decision locally, disables repeat submission
and starts the animation immediately. A small indicator shows pending
plays, interrupted saves or confirmation. The
play log, previous comparison, replay speed and reduced-motion display
affect only presentation. Replay uses an in-memory reader and can revisit
a single call or a sequence without earning credit. The final remains at
`finish` until an explicit post.

## What the probabilities measure

**Immediate chance.** The sport module builds the playbook and resolves
the chosen action using the same situational rates. Compare supplies
secondary risks and the continuation assumption when the named event
extends past the immediate choice. For example, the batting estimate
assumes contact swings on subsequent pitches and ends before a decision
to take an extra base. A known possession order or penalty spot can be
shown directly. Its archive uses one certain branch.

The rate helper combines a raw count `x` over `n` opportunities with a
baseline `r` weighted by `w` prior opportunities, giving
`(x + r × w) / (n + w)`. Missing counts or absent opportunities retain
the baseline. The engines bound many adjustments. Inputs are recorded
roster statistics for the athletes in the selected roles. Prior season
results also inform pregame scouting and the matchup outlook. The game
does not infer new historical statistics from a lineup choice.

**Win and draw estimates.** These are approximations for the review.
Basketball, football, volleyball and the diamond sports use a logistic
estimate with a pregame term that fades as play progresses. The margin
and remaining opportunity terms depend on the sport. Football also
considers field position. Volleyball combines set and point margins.
Soccer uses two independent Poisson goal counts, summing from zero to
23 additional goals per club, and keeps draw probability separate.
At the final, the estimate reflects the recorded result.

For an uncertain option, let `p` be its card chance, `m` the mean card
chance at that decision, and `s` a sport-specific scale. The continuation
model applies opportunity shifts of `s × (1 − m)` and `−s × m` to the
current situation. It weights the two resulting estimates by `p` and
`1 − p`. This groups all other outcomes together and gives alternatives
at that stop the same two conditional estimates. It cannot distinguish
all consequences of gaining yards, scoring different point values or
choosing actions with different immediate targets. The ordering of the
win forecasts can therefore follow the card chances closely. The model
uses these heuristics without simulating all remaining plays. The observed change
compares the pre-call estimate with the estimate after the recorded
action. Only the chosen option has an observed result.

Other simplifications also matter. Soccer compresses midfield play into
23 attacks per half and limits follow-ups within an attack. The football
model treats a rushing fumble as lost. The diamond model uses missed outs
and runner history to classify unearned runs and limits ordinary foul
draws to the first three pitches. Its playbook has no steal, sacrifice or
hit-by-pitch sequence. Unsupported categories must remain unavailable
when pooling historical observations.

## Season integrity, review and resets

`ContinuousCoach.result` sums the recorded player changes and converts
student-first scores to the scheduled home and away order. Volleyball
records points within each set and sets won for the match.
[SeasonCore](../backend/apps_script/Season.gs) inserts this result for
the exact fixture in `playSegment` and simulates only other scheduled
games. Coached statistics version 4 uses position-specific integer
vectors, including signed rushing yardage. Participation distinguishes
a recorded zero from no appearance. Older vectors keep their original
columns. Validation compares the posted vector, plan and starters to
the archive.

`PollCore` publishes an automatic edition with the standing ballot.
This is normally the original Week 5 vote. Older leagues that submitted
a second vote retain that vote. The separate round history preserves
the original forecast, results and updated ranking snapshot. Standings,
logs and news read the same season results.

## Film Room

For a new engine 3 final, [FilmRoom.gs](../backend/apps_script/FilmRoom.gs)
makes one forward pass over the recorded observations during the official
post. It verifies the original scores, choices, outcomes and deltas with
the pregame inputs. It never draws a new sample. The selector ranks
situations across the full recording and keeps up to three separate
ranges with sport-specific practice options. The chronological event
index identifies a clip. A personal call has a matching reverse reference
and a staff call has no personal index. Caller identity gives no preference.

The saved shortlist carries a fixture ID, recording revision, selector and
catalog versions. Legacy unreviewed finals without a stored shortlist use
the same deterministic projection in memory until their first practice save.
Reading the record does not write a shortlist. If clips cannot be verified,
a supported box-score observation can supply a Team totals drill. If neither
source is usable, the final remains on file and completion stays pending.

[Film Room](../site/assets/film-room.js) connects graph markers to the
original sequences. Compare identifies recorded and reconstructed estimates
and separates estimates with different targets. The full archive stays
available. Schedule Practice sends the bound clip and emphasis IDs through
the existing revision and receipt checks. Only server confirmation of the
30-minute plan completes Week 7. [Board Meeting 2](week8-architecture.md)
uses that frozen plan, the alternatives and the original event ranges.

Earlier engines and already saved Defend and Reconsider reviews keep
their original two personal call indices, even for completed engine 3
reviews. Reopening preserves their report evidence and replay links.

Relocking Week 7 projects earlier checkpoints without deleting progress.
Earlier gates still control the full season logs, news and poll views.
A Week 7 reset restores the Week 6 poll and removes the coached game,
review and dependent work. Earlier resets clear dependent weeks first.

## Saving and recovering long games

[Background saving](../site/assets/coach-sync.js) keeps the confirmed
session and the displayed game separate. Browser storage holds only the
pending decisions and their random values, keyed by a unique game ID.
Earlier continuous games use an account-scoped key. An access code is
never stored. Without browser storage, each play waits for confirmation.

After four choices or twelve seconds the browser sends the next batch.
Leaving the coaching screen, hiding the page or reaching the final also
triggers a save. One request runs at a time. Play continues during a delay
or a network outage. A retry uses the same request ID. On return in the
same browser, the client matches saved event markers to the pending list,
skips the confirmed prefix and restores the remaining plays. Conflicting
histories pause play for explicit recovery. A new game after reset gets
a different ID. Clearing site data can erase unconfirmed choices.

Posting waits for every play to be confirmed. The season handoff and
Coaching Review remain separate, explicit server saves.

The server acquires the shared script lock before any Sheets access,
including readiness and recovery. Under that lock a coaching request
reads the account index and loads the target archive. The server checks
the account, effective access, request fingerprint, receipt and game
revision. The student record retains the latest 16 save receipts.
While a receipt is retained, a repeated request ID with the same contents
returns the current permitted record. An unrecognized request with a
stale revision fails.

During an engine 3 call the server can reuse the validated private inputs
within that request and validate the new game without rebuilding the
unchanged league. Engines 2 and 3 support compact responses when the
configured weeks and feature flags still match. The response includes
the prior event and call counts, appended entries and the new checkpoint.
[The client](../site/assets/api.js) checks account, fixture, revision,
engine, offsets and the merged projection. A replayed receipt or changed
permissions require a full projection on success. Busy retries reuse the
same request ID. A transport failure leaves the pending request in memory
until confirmation or an explicit reload.

A compact response reduces network traffic. Storage still rewrites the
target record and activity metadata. Journal version 2 captures the
single row, retaining adjoining private columns and formulas. It checks
account identity before redo, flushes the update, verifies the stored
manifest, chunks and metadata, and then marks the journal complete.
The next lock holder recovers any unfinished operation before serving
new work. Other transactions keep their existing full-image or
metadata-only journals.

Plain JSON records and v1 manifests remain readable. A v1 manifest can
address 12 segments. Saved engines 2 and 3 use a v2 manifest, gzip and
web-safe base64. The row-bound checksum covers the encoded payload and
the reader also checks the original length. Limits are 80 segments of
up to 40,000 payload characters each and 16 million uncompressed UTF-16
code units for the record. A capacity failure prevents the replacement
write. Oversized archives are never shortened to fit.

The browser validator accepts up to 16,000 engine 3 events and personal
calls and up to 8,192 samples per opening or event. Engine 2 retains its
2,400-event limit. Storage size and runtime can constrain a game sooner.
Rebuilding the current situation processes the recorded plays from the
start. Longer histories increase work, and the shared lock serializes
competing requests. Compact responses include timings for lock wait,
reads, validation, resolution, projection, persistence and total server
time. Persistence includes row preparation, journaling, writes and
verification. Server timing excludes browser rendering and network delay.

## Legacy games on engines 1 and 2

These paths remain available only to previously started games.
`CoachEngine.gs` resolves them and `coach-broadcast.js` plays them.
Engine 1 retains three personal decisions. Engine 2 retains its original
`choose` requests and the `continue` and `simulate` controls. Their
statistics and archives remain in their existing formats, including
legacy diamond observations of steals and sacrifice hits.

### Engine 2 decision windows

Engine 2 spreads the first eight personal decisions across regulation. Target
windows use elapsed game time, set progress or half-inning. Possession,
personnel options, corners and fourth downs help select the actual stop.
The eighth typically occurs early in the second half, late in set two,
at the top of the sixth in baseball or the fifth in softball.

At that checkpoint the student chooses how often to coach. Half of eligible
opportunities is the default. At 25%, 50% and 75%, a seeded priority draw
favors key plays. The endpoints always pass or always stop. The share
applies only to eligible choices after the minimum. An automatic event
has no personal call index. A separate assistant policy combines varied
ordinary tactics and situational decisions such as fourth-down kicks.
Neither the slider nor the policy changes the probability for a selected
play. Formation, involvement, assistant choice and resolution use separate
random streams. A matched-play experiment lives in
`tests/calibrate-coaching.cjs`.

The close-game preference defaults on even when all remaining play is
handed off. The server screens the current game state and compares possible
branch forecasts before sampling an outcome. No return occurs when the
range of potential win estimates, counting half a draw, is under 2.5
percentage points. Sport-specific spacing limits repeated prompts.

| Family | Eligible situations for returning control |
| --- | --- |
| Basketball | Final two minutes of regulation or overtime, within a possession or an intentional foul opportunity. |
| Soccer | Final 15 minutes, tied or one apart, with a corner, dangerous counterattack or final attacking chance. |
| Volleyball | Narrow set and match points or late deciding rallies, with longer gaps in extended sets. |
| Football | Final five minutes within eight, fourth downs, critical tries, red zone and overtime. |
| Baseball and softball | Last two innings and extras with a realistic tying run, runners in scoring position or a possible walk-off. |

After the eighth call, `continue` enables a nonzero share and
`simulate` hands off at 0%. The student can adjust the share or hand a
returned decision back. Turning off returns and simulating takes the game
to `finish` in one batch.

### Legacy event history and forecasts

`CoachEngine.gs` handles nine sport variants with six families of rules.
It uses the private season seed and fixture identity. At a call it records
the formation, situation and available options. It evaluates each possible
branch on a copy of the current state to estimate the consequences. The
accepted choice resolves one branch. The engine never samples a subsequent
segment while awaiting that choice.

Each option's immediate probability measures the event named in the
playbook. Player rates use prior raw counts with greater weight on the sport
baseline for small samples. Conditional win estimates describe the resulting
game states. The option forecast sums each branch's probability multiplied
by its conditional chance to win. The review compares that expectation with
the observed change from the pre-call estimate. A tied basketball score at
the end of regulation leads to an overtime estimate. Soccer retains draw
probabilities separately.

These are teaching models. Basketball, football and the diamond sports
estimate win chances from score margin, remaining opportunities, team
strength and possession or field position. Soccer uses remaining scoring
chances for both teams. Volleyball uses a rally probability and the
win-by-two rule for each set. The recorded contest can continue through
overtime, deciding sets or extra innings. Soccer can finish level.

The legacy archive stores formations once and packs player statistic
changes by roster index and statistic key. The public projection includes
recorded events, resolved calls and the next unanswered call. It omits the
private cursor and seed. Team index zero always represents the student.
The home index controls venue branding and conversion to home and away
order for the season. Volleyball event scores show points within a set,
while the match score counts sets won.

### Legacy broadcast and replay

`site/assets/coach-broadcast.js` advances an in-memory playback position
over the confirmed events. Opening or resuming goes directly to the next
unresolved play or saved final. Committing a play shows the selected
animation with skip and reduced-motion paths. A short recap of recorded
events replaces playback of intervening action. Full playback, single-call
replay, statistics and the transcript remain available on demand.
The legacy timeline defaults to personal calls in order. Filters, sorting and
keyboard-accessible graph markers retain the original call index. Review
selections are distinct indices into that list. Week 8 preserves those
indices, the pre-call forecasts, the selected option and the observed
result, even when either selection comes after the eighth call in engine 2.

`coach-surface.js` paints the home markings, textures and tactical surface.
`coach-routes.js` maps the active lineup and play to motion paths.
`coach-motion.js` draws the players, ball and shadows from above. The
864 × 838 field uses the approved 1600 × 960 layout. A selection redraws
the route preview. After confirmation, a 0.45-second wipe changes the
surface beneath the stationary formation. Reduced motion keeps the text
and results available. Reference animations and stills remain outside
the publication artifact.

## Verification

[Continuous game tests](../tests/continuous.test.mjs) exercise all nine
variants through manual and delegated play, reopening, incremental
responses, replay, the official final, Coaching Review and Week 8.
The [court](../tests/live-court.test.cjs), [field](../tests/live-field.test.cjs)
and [diamond](../tests/live-diamond.test.cjs) suites check both teams,
scoring, participants and selected forecast frequencies. Their movement
checks render multiple frames when the native canvas dependency is present.
[Adapter tests](../tests/instructor-adapter.test.cjs) exercise persistence
with mocked services. The original coaching tests continue to cover
saved engines 1 and 2.
