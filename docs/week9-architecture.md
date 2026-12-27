# Week 9 — Did It Actually Work?

Week 9 requires its own unlock and all eight earlier completion facts.
The Practice Facility belongs to My Team. Its assignment ends with the
third saved session, a confirmed schedule and two posted student games.
Later plan changes preserve completion. The feature defaults to locked.

## Practice records

[Practice.gs](../backend/apps_script/Practice.gs) validates participants,
groups, conditions, saved observations and allocations. A private, versioned
Apps Script module supplies the staff proposals and practice model. Keep that
module in the private deployment bundle. Opening the facility is a pure
projection. The first session persists the archive alongside its outcomes.
The server accepts only the next session index and at most three sessions.
An experiment records both groups, the design and the actual attempts or
historical comparison. Playback, filtering and pooling read those records.

The Week 7 archive remains the source for the prior drill, when available.
An older review without that choice receives fresh proposals. No practice
observations enter official statistics. The schedule allocates 60 minutes
in five-minute increments. Each started fixture retains its own inputs.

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
Weeks 10–16 have no allocation and remain closed.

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
