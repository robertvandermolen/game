# Instructor week reset architecture

Week resets are explicit authenticated instructor mutations on one anonymous
account. They clear the selected week and all later implemented work. The
existing Google-only dashboard, owner-executed Apps Script, restricted Sheet,
shared lock, revisions, verified backups and redo journal remain in use.

`WeekReset.gs` registers each week's progress detector and clear handler.
Cascades run newest to oldest and validate the final consistent state. Week 1
clears recruiting choices and activity, restores the computed budget, and marks
earlier cleared history unavailable. Week 2 clears lineup decisions and snapshots.
Week 3 clears season games, news, statistics, the first confirmed Playing Time
submission, the active plan and any newer draft. Week 4 clears
Board Meeting 1 and all its selections. Week 5 clears subsequent game
segments, ballots and editions, restoring the five-game state. Week 6 removes
the managed rounds, round 12 fixture draw, ranking work, predictions, automatic
editions and any historical second ballot or draft. It restores the saved
Week 5 checkpoint and its original ballot, including whether the student
already played the optional bye.
Week 7 clears the coached game and review and restores the Week 6 checkpoint.
Week 8 clears Board Meeting 2. Week 9 clears the practice archive and its
two games. Week 10 clears the two Game Plan fixtures and their tactical
evidence. [Week 11](week11-architecture.md) clears both ticket commitments,
their financial comparison and the two home fixtures. [Week 12](week12-architecture.md)
clears the third meeting's evidence, draft and confirmation. [Week 13](week13-architecture.md)
clears the Training Room, both games, recordings and report. [Week 14](week14-architecture.md) removes
the regular-season finish, the four regions, the full bracket, every prediction
version and the tournament results. The season returns to the second Training
Room final. Each reset removes
later rounds and their films while retaining all earlier recordings.
Resets after Week 3 retain Playing Time. The active plan applies to the next
unstarted game when the selected starter and reserve still hold those roles. Earlier
work, original players, generator versions, portraits, league identity and seed,
team identity, access code, account status and unrelated private fields survive.
Recreated games use the retained seed and lineup; an unchanged setup reproduces
the same results. Reads and instructor inspection never initialize a season.

Authenticated account detail supplies the reset catalog. The read-only
`admin.accounts.resetWeekPreview` validates account and game revisions and
returns affected work, preserved data and the exact confirmation phrase. It
performs no writes, backup or simulation. `admin.accounts.resetWeek` requires
that phrase and both revisions, rederives the plan under the lock, validates the
new state and obtains a verified private backup before mutation. All revisions
and receipts commit through the existing recoverable journal. Exact retries
replay; stale requests fail. Student save receipts are cleared so pre-reset
pending requests cannot restore erased choices.

Audit entries retain the selected week, affected weeks and backup reference.
Reset receipts and audit contain no plaintext code or raw student record.
Login counters, credentials, unlock settings and prior audit/backups remain.
View as Student never offers or invokes reset actions.

Every future implemented week must register `hasProgress` and `clear` in
`WeekResetCore.HANDLERS`, with tests for its own and cascading resets. Missing
reset behavior fails closed for that week and earlier resets depending on it.
Unimplemented weeks remain unavailable. Deploy the compatible backend first to
the same URL, then only `site/` through the existing Pages workflow. Private
instructor guides, acceptance tools and release records stay in `.local/docs/`.
