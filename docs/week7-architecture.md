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
a position editor. Football uses offense, defense and special teams tabs. Changes must use distinct
players eligible for the original slots. The latest confirmed playing-time
plan applies when its starter and reserve retain their respective roles.
The start action records that plan with the lineup. Later edits affect only
unstarted games. Every call, resumed broadcast, posted box score and replay
uses the plan captured at the start. Older games without an explicit plan
use their original Week 3 confirmation.

## Saved transitions

`student.league.coach` uses the existing expected version, request ID,
durable receipts, shared script lock and recoverable transaction journal.
The server validates the current stage and accepts only fields for that step.
Neither page entry nor a projection advances the contest.

| Stage | Step | Committed change |
| --- | --- | --- |
| `pregame` | `draft` | Save the game lineup and pregame forecast without playing. |
| `pregame` | `start` | Record the starters, playing-time plan and events through the first unresolved call. |
| `call` | `choose` | Check the call index and option ID, resolve that play once, then record events to the next call or final. |
| `call` | `continue` | After the eighth personal call, enable the chosen nonzero share and close-game preference. |
| `call` | `simulate` | At or after eight personal calls, hand off at 0%. The server can still return control if enabled. |
| `finish` | `finish` | Post the recorded result, other scheduled games and the new poll and ranking history. |
| `review` | `review` | Save two distinct call indices, one to defend and one to reconsider. |
| `complete` | Read only | Retain the game and review for replay and Board Meeting 2. |

New starts use coaching record 3, game engine 2 and coached statistics
version 3. Legacy coaching records 1 and 2 with a saved game retain engine
1 and its original three personal calls. The absence of a game still
allows a new start. No read, deploy or reset upgrades a recorded result.

The first eight personal decisions are spread across regulation. Target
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

The student can play the returned decision, adjust the share or hand it
back. Turning off returns and simulating takes the game to `finish` in
one batch. Refreshing an unanswered decision never runs this operation.
The saved `finish` stage holds the result until the student posts it.
Once posted, the result appears alongside the updated record and the pregame
win estimate above the review. Only a saved review completes Week 7. There is no win requirement, written
response, rating of the student's choices or automatic Week 8 access.

## Event history and forecasts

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

The versioned archive stores formations once and packs player statistic
changes by roster index and statistic key. The public projection includes
recorded events, resolved calls and the next unanswered call. It omits the
private cursor and seed. Team index zero always represents the student.
The home index controls venue branding and conversion to home and away
order for the season. Volleyball event scores show points within a set,
while the match score counts sets won.

## Broadcast and replay

`site/assets/coach-broadcast.js` advances an in-memory playback position
over the confirmed events. Opening or resuming goes directly to the next
unresolved play or saved final. Committing a play shows the selected
animation with skip and reduced-motion paths. A short recap of recorded
events replaces playback of intervening action. Full playback, single-call
replay, statistics and the transcript remain available on demand.
The timeline defaults to personal calls in order. Filters, sorting and
keyboard-accessible graph markers retain the original call index. Review
selections are distinct indices into that list. Week 8 preserves those
indices, the pre-call forecasts, the selected option and the observed
result, even when either selection comes after the eighth call.

`coach-surface.js` paints the home markings, textures and tactical surface.
`coach-routes.js` maps the active lineup and play to motion paths.
`coach-motion.js` draws the players, ball and shadows from above. The
864 × 838 field uses the approved 1600 × 960 layout. A selection redraws
the route preview. After confirmation, a 0.45-second wipe changes the
surface beneath the stationary formation. Reduced motion keeps the text
and results available. Reference animations and stills remain outside
the publication artifact.

## Season integrity and resets

`SeasonCore.playSegment` inserts the recorded box score for the selected
fixture and simulates only the other fixtures in the interval. The coached
segment stores its fixture ID and format version. Validation compares the
posted vector with the archived event totals. Coached diamond vectors add
steals and sacrifice hits without changing the length of older vectors.
Football scoring includes successful two-point tries. `PollCore` publishes
an automatic edition with the previous ballot. This is normally the original
Week 5 vote. Older leagues that submitted a second vote retain that vote.
The separate round history
preserves the original forecast, final scores and updated ranking snapshot.
Standings, logs and news use the same season results.

Relocking Week 7 projects earlier checkpoints without deleting progress.
Earlier feature gates still control the full season logs, news and poll
views. A Week 7 reset restores the Week 6 poll and removes the coached game
and review. Earlier resets clear dependent weeks first.

## Saving and recovering long games

Calls can request a compact response using the configured weeks and feature
flags of their current projection. The server always authorizes the save
and checks the revision and receipt first. If permissions still match, the
response carries the fixture identity, previous event and call counts,
append-only observations and the new checkpoint. The browser validates
those offsets and the merged projection. Changed permissions and replays
receive full projections. Short lock retries reuse the request ID.

Under the shared lock, a coaching write reads the account index and the
target archive. Journal version 2 records that row and activity metadata,
checks its identity before redo and verifies the committed state before
marking the journal complete. Other transactions retain their existing
full-image or metadata journal. Adjacent formulas and private columns
survive both paths.

Unsegmented records and v1 manifests remain readable. New engine saves
use a v2 manifest and gzip with web-safe base64. The row-bound checksum
covers the encoded data and the reader also checks the original length.
Each segment carries up to 40,000 characters. The old twelve-segment
limit is unchanged for v1. The new format permits 80 segments and up to
16 million uncompressed UTF-16 units. The engine limits events to 2,400.
Exceeding a bound stops the transaction before replacing the saved game.
