# Week 9 — Did It Actually Work?

Week 9 requires its own unlock and all eight earlier completion facts.
The Practice Facility belongs to My Team. Its assignment ends with the
second posted student game following a confirmed 60-minute schedule.
Later plan changes preserve completion. The feature defaults to locked.

## Practice records

[Practice.gs](../backend/apps_script/Practice.gs) validates the archive
and schedule. The restricted Apps Script module in the private deployment
bundle supplies the staff proposals, recorded observations and game inputs.
Opening the facility projects the same three proposals without writing.
The student can inspect any proposal and change filters without leaving
the local allocation draft. A new draft starts with 60 minutes of general
practice. The first confirmation stores the proposals and schedule together.
Only a four-part allocation in five-minute steps totaling 60 can be saved.
The server rejects obsolete practice actions. No evidence view is required.

New records use version 2. The public projection of either version contains
the proposals, plan and original plan. A version 1 archive retains its
historical records privately, including incomplete work. It can proceed
directly to confirmation. Archived evidence and original claims stay intact.
The display expresses each request as a total within the daily budget.

The Week 7 archive remains the source for the prior drill, when available.
An older review without that choice receives fresh proposals. No practice
observations enter official statistics. Both game modes use the same private
adjustments for a given plan, roster and matchup. They use the archived
athletes and their historical attendance without generating more observations.
A started fixture retains its minutes and form through resumption and replay.
The schedule can change between games or after both finals. The report opens
automatically and preserves both game-specific schedules and official results.

## Scheduled games

[Fixtures.gs](../backend/apps_script/Fixtures.gs) owns the official rounds
after the coached checkpoint. Each eligible student matchup opens with
a fresh choice. The interactive path reuses the continuous game with
delegation available from the start. Quick simulation resolves the scheduled
game with the same sport adapters. Both paths share the fixture identity,
venue, lineup, playing time, practice inputs, schedule advancement, forecasts,
standings and poll pipeline. Earlier season segments remain intact.
Games on a bye advance with the next student matchup.

Only the server extends the cumulative allowance when a future assignment
authorizes more fixtures. Keep the first two finals and their historical
comparison frozen. Never use an allowance supplied by the client.
The [Week 10 Game Plan](week10-architecture.md) adds two fixtures. The
[Week 11 Ticket Office](week11-architecture.md) adds two home dates.
Week 12 has no fixture. The [Week 13 Training Room](week13-architecture.md)
adds two fixtures after the third report. Weeks 14–16 have no allocation.

## Storage and recovery

One active game is kept on the account. Completed interactive recordings
are compressed in bounded chunks in the restricted Sheet. Each reference
has a range and an integrity check bound to its account and fixture.
Ordinary reads use the compact record. Authenticated replay, complete
backups and recovery can load the original recording. Film changes and
game updates use the same shared lock and verified transaction journal.

Relocking withholds access and preserves progress. Week 9 reset removes
the extension, references and associated film after backup. Earlier resets
cascade through this rule. The original Coaching Review and both board
reports remain independent of the extension.

Nonplayable coverage includes the practice, fixture, facility UI,
Week 9 projection and instructor adapter tests. Full generator checks
require the private deployment module. Private review materials are
maintained under ignored `.local/docs/`.
