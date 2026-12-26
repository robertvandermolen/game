# Week 3 — Boom or Bust?

The existing GitHub Pages `/game/` site, restricted Sheet and owner-executed
Apps Script deployment remain the only game. API version 1, save schema 3 and
league generator versions 1 through 3 are preserved alongside version 4. Existing
leagues acquire no season data until an eligible student explicitly advances.

## Access and completion

`SportsStorage.weekRules()` registers `currentSeason`, `performanceAnalysis`
and `playingTime` under Week 3. All three default false. Configured class access
and anonymous league overrides remain independent. Student access requires the
Week 3 unlock, full recruiting and saved Week 2 lineup confirmation. Earlier
locks do not erase earlier completion facts. Week 4 adds [Board Meeting 1](week4-architecture.md).
Week 5 adds the [Coaches Poll](week5-architecture.md), followed by
[Game Day](week6-architecture.md) and [the coached game](week7-architecture.md).
Week 8 adds [Board Meeting 2](week8-architecture.md). Weeks 9–16 remain unavailable.

`LeagueCore.completion()` reads Week 3 completion only from a confirmed saved
season decision. Home retains one assignment card for the earliest unfinished
unlocked week, and any configured later unlock drives the same catch-up notice.
The notice is rendered independently of the assignment card for every current
and future week, including an unfinished Week 2 when Week 3 is open.
An ineligible student payload contains no season, news, game logs or assignment
snapshots, including when an instructor opens Week 3 ahead of the student.

`student.get`, login, administrative detail and View as Student do not simulate.
The **Simulate First 5 Games** button requests
`student.league.seasonAdvance` with the current record version and
`confirmed: true`. Cached clients that send the old automatic advancement
request cannot start the season. Read-only preview
has no advancement method. A completed season marker makes subsequent requests
idempotent even after an old request receipt expires. Locks also protect all
playing-time saves on the backend.

`SeasonCore.preview` uses the same calendar and poll checkpoints as the
advancement actions. The gated `league.simulation` projection includes only
the upcoming fixtures, team identities and applicable management information.
Opening the season plays 14 league games in seven rounds. The student has
two byes and five games. Reviewing a lineup never advances the schedule.

## Opening Five

A successful student start opens `#/opening-five`. The controller arms the
reveal only for that response. It shows the five saved finals in round order
and updates the cumulative record over 3.5 seconds. Skip or reduced motion
opens the summary immediately. Returning, reloading, and read-only inspection
show the summary directly. Navigation and disposal cancel pending timers.

The summary reads the opening season projection directly, including its box
scores, player logs and ASPN edition. It never uses the extended calendar for
its record, totals or stories. Game Day and Team Home link back to this
summary. **Adjust Playing Time** opens the existing comparison and decision.
The performance table uses the server's eligible total statistics and
observed workload by role. An absent player has zero appearances and no
production observation. The profile log separately identifies later games.

The season data contract retains historical standings for compatibility.
The student dashboard displays formal standings only with the Week 5 poll
segment. Opening coverage excludes league position stories. Rankings and
later results remain outside the Opening Five summary.

## Domain boundaries

| Module | Responsibility |
| --- | --- |
| `League.gs` | Retained generation, recruiting, historical data, completion facts and domain orchestration |
| `Week2.gs` | Authoritative rate formulas, position eligibility and lineup rules |
| `Season.gs` | Versioned schedule, sport adapters, participation, box scores, analysis, comparisons and decision snapshots |
| `site/assets/performance-options.js` | Shared rules for selecting useful player comparisons from recorded game observations |
| `News.gs` | Event detection, newsworthiness, coverage selection, outlet/template selection and persisted factual stories |
| `Core.gs` | Strict requests, weekly gating, revision checks, receipts and student projection |
| `InstructorAdapter.gs` | Existing shared lock and durable verified redo journal |
| `season.js` / `season.css` | Current-season dashboard, news, results, game logs, dot plots and coaching assignment |

The opening season freezes the confirmed Week 2 assignments and derives its own
persistent private seed from the league's independent seed. Each completed game
uses a separate deterministic stream. Existing recruiting profiles, names,
statistics, reports, budgets and portraits remain unchanged. Student projections
exclude private seeds, profiles and future outcomes.

The five-team league uses a rotating schedule with byes. The opening view
shows the first ten rounds of the same calendar used later by Coaches Poll,
including the student's round 10 bye. Complete rounds run only through the
student's fifth played game. Other teams can have a
different played count because of byes. Standings derive entirely from recorded
results. Upcoming fixtures contain identities and dates, with no outcomes.
Scores and player lines are permanent historical events, independent of later
lineup edits. Only the Week 5 entry checkpoint plays games 6 and 7.

Each sport family has its own participation and scoring adapter: basketball
minutes and overtime, soccer positions/minutes and one-way substitutions,
volleyball sets and role-based participation, football snaps/carries/attempts,
and baseball/softball plate appearances, pitching outs, changes and permanent
late batting replacements. Gender variants retain their own roster profiles.
These are statistical simulations of completed competitions; no possession or
rally playback controls are exposed.

### Reserve opportunities in new leagues

The private season profile version is set at league creation. Version 1
uses one of the five soccer substitutions for a goalkeeper in three of the
opening matches. Shots on target are assigned to a keeper according to minutes,
and that keeper's own record enters the chance of making the save. Only a
full appearance provides a clean-sheet observation. Field substitutions
rotate through defenders, midfielders and forwards.

Volleyball uses one libero per set and changes the reserve rotation between
sets. When a team has two kickers or punters, each actual kick or punt goes
to one specialist. The reserve share starts at 35% per opportunity. More
and less playing time change that chance to 65% and 10% respectively.
An unused specialist gets no appearance. The diamond sports rotate late
defensive replacements through catcher, infield and outfield, plus regular
relief work. Each substitution changes the actual recorded events. A
defensive appearance without a trip to the plate supplies no batting
observation. Softball relievers can bat in the pitcher's lineup slot.

The version stays with the league through resets. Leagues without the
marker keep the earlier adapters and observation rules. The changes never
add an event to a finished game or guarantee every reserve a sample.

## Persistence and recovery

`league.season` has its own schema and engine versions. Losslessly packed numeric box-score
vectors reference stable roster order; expanded API views restore named columns
and player identities without duplicating saved rosters. Published articles use a
lossless packed archive; projection restores the exact stored wording and outlet
snapshots, and older uncompressed archives remain readable. Stored records include
completed results, opening roles, published stories, decision snapshots and a
confirmed future usage adjustment.

Advancement computes one bounded opening segment under the shared script lock,
then commits state, version, request receipt and activity with the existing
verified journal. Before the journal is written, an interruption leaves the old
record untouched; retrying its private seed gives identical results. After the
journal is durable, normal recovery finishes the same complete image before
reading or writing anything else. No partial season or duplicate event is
accepted. A stale competing decision receives a conflict. The [segmented storage adapter](week5-architecture.md#persistence)
handles growing records under the same journal.
 Preserve all existing
game events and engine versions. Future controls should feed coaching/usage
inputs to adapters, leaving event storage, statistical analysis and news
publication separate. Additional advances need their own durable segment
markers and must never reuse the Week 3 opening mutation to reroll history.

## Statistics and assignment

Each player has one observation per applicable completed game. A participant
with zero production records zero; a nonparticipant records an unavailable
observation. Undefined denominators remain unavailable. Average, extrema, range
and sample standard deviation use applicable observations only; sample SD uses
`n-1` and is unavailable with fewer than two. Per-game rate observations are
calculated from that game's raw numerators/opportunities, with aggregate rates
calculated from summed raw data rather than sums of rates.

The comparison uses one shared horizontal scale and stacked repeated values.
Targets count observed performances at or above a threshold, or at or below for
lower-preferred statistics. These are historical counts, not future probability
guarantees. Student text uses “Average.”

SeasonCore checks the sport and position against its own statistic catalog.
The shared selector requires at least two observations per player. Both
denominators must be positive for a game to count toward an OPS distribution.
The selector omits identical flat series, duplicate per-game copies of a
total, and per-minute copies of the same soccer per-90 measure. One player's
all-zero history remains eligible when the other has recorded production.

The server returns up to six `primaryStatisticIds` per pair, preferring
three or more observations on both sides, then role-specific subjects.
`statisticIds` includes the other comparisons available through **More
statistics**. A two-observation comparison has a visible sample warning.
A saved choice excluded by current filtering remains available for its
exact pair under `savedStatisticIds`. A retired definition can still be
read from the saved evidence. Archived comparisons retain their source
logs and calculation. Board Meeting 1 uses the original confirmed Week 3
pair and measure when creating a new bank. Existing banks stay frozen.

The backend supplies viable same-position starter/reserve pairs and valid
statistics from recorded appearances. The assignment saves one choice of more,
unchanged or less reserve participation. The server derives both players' roles,
game histories, statistical comparison and the selected statistic snapshot;
clients cannot supply those facts. The first confirmation completes Week 3
and retains the full evidence in `season.decision` on the server. For a legacy
league, the saved confirmation is the earliest surviving evidence. A later
`currentPlan` or `planDraft` stores only a validated selection and timestamp.
The student editor reads the latest edit in its projected `decision`, the
effective confirmation in `activeDecision` and the assignment evidence in
`originalDecision`. Drafts never displace a confirmed plan or reopen Week 3.
Instructor access still controls editing. Each new simulation captures the
confirmed lineup and applicable plan. An in-progress coached game and recorded
results keep their own inputs. There are no
written explanations, grades, ratings, recommendations or answer keys.

## News and inspection

News dates follow simulated Season Days. Published articles retain their exact
headlines, previews, outlets, paragraphs and event links. Detectors use only
completed games and the standings as they existed at the event's round. Coverage
selection bounds articles per round and repeated player/event coverage. Four
original outlets provide results, local coverage, broader league news and
statistical commentary. Future event types and templates extend the registry;
contracts, trades, injuries and finances are not implemented.

Authenticated instructor detail includes the saved season and decision even
when relocked. Student preview uses the normal gated projection. Both views are
strictly read-only and never create a league, simulate a game, count a login or
change a draft. Private instructor operating documentation remains under
ignored `.local/docs/`.

Publish the compatible backend first at the existing deployment URL, then only
`site/` through the existing Pages workflow. No local playable environment or
additional game website is part of this workflow.
