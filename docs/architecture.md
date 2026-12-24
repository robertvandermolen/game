# Persistent storage assessment

The [Week 5 storage extension](week5-architecture.md#persistence) covers
segmented saves and recovery for growing seasons. The initial assessment
below describes the earlier storage prototype.

Assessed 2026-12-19. **Viable for this classroom application.** The original
storage-only Pages browser gate passed in normal and Incognito Chrome.
Onboarding backend deployment version 2 now uses the same API URL; migration
followed a complete private Games backup and preserved all three issued codes
and record versions during migration. The published onboarding flow passed
login, draft persistence, final creation, independent Incognito retrieval,
unconfirmed-save retry, and instructor reset checks in native Chrome. Responsive
layouts were reviewed at desktop, laptop, and mobile viewports. Safari, Firefox,
a second physical device, and synchronized classroom load remain untested.

The selected architecture keeps the frontend on the existing public GitHub
Pages project site, a restricted Google Sheet as storage, and a Google Apps
Script web app executing as its owner. Local Python calls the same API with
separate instructor authorization. A free personal Gmail account is sufficient;
no paid Google plan, billing-enabled Cloud service, or additional hosting is
needed for this implementation. Keep the Sheet and script project restricted;
only the web app permits anonymous requests. Google's deployment identity is
separate from our access-code authorization. [Web app permissions](https://developers.google.com/apps-script/guides/web)

**Browser transport is an acceptance gate.** Requests use `POST` with JSON in a
`text/plain;charset=UTF-8` body, `mode: "cors"`, `credentials: "omit"`, and
`redirect: "follow"`. No custom authorization headers are sent. This avoids
preflight and reliance on Google login cookies. ContentService redirects to a
one-time `script.googleusercontent.com` response URL; clients must follow it
and keep using the stable `/exec` endpoint for subsequent requests. `/dev` is
for editors, not students. [ContentService redirects](https://developers.google.com/apps-script/guides/content)

Google does not document a configurable CORS contract for ContentService;
TextOutput has no custom-header method. Avoiding preflight does not guarantee
readable responses. Google authentication, platform errors, or browser policy
can still block a response. `no-cors` would make responses opaque and cannot
confirm saves; JSONP and public proxies are not used. `google.script.run` is
available only inside Apps Script HTML-service pages, not directly on Pages.
[TextOutput API](https://developers.google.com/apps-script/reference/content/text-output),
[browser CORS rules](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS/Errors),
[google.script.run](https://developers.google.com/apps-script/guides/html/reference/run)

The deployed Pages origin passed the recorded Chrome checks, including readable
JSON responses after Google's redirect without an observed OPTIONS preflight.
This is deployment-specific evidence, not a configurable Google CORS guarantee
or a claim about every browser. Recheck [live acceptance](verification.md) when
changing transport or deployment. Offline backend, transport, UI, and Python suites use
fixtures and mocks; they establish application behavior, not Google's CORS
behavior or persistence. Current onboarding checks and historical storage-only
results are distinguished in [verification.md](verification.md).

**Capacity and quotas.** Fifteen to thirty small records are modest storage;
this proof of concept caps records at 50. Consumer-account limits currently
include:

| Limit | Allowance |
| --- | --- |
| Execution time | 6 minutes per execution |
| Simultaneous executions | 30 per user; 1,000 per script |
| Properties reads/writes | 50,000 per day |
| Properties storage | 9 KB per value; 500 KB per store |

Owner-executed traffic shares the owner's limits, including other scripts.
Thirty students submitting together can exhaust concurrency; short locks,
explicit busy responses, and retries are necessary. No background polling is
implemented. SpreadsheetApp may also encounter service throttling. Do not
apply Sheets REST API quotas to this adapter, or mistake outbound UrlFetch
quotas for an inbound web-request allowance. Quotas can change and exceeding
them can stop requests. [Google quotas](https://developers.google.com/apps-script/guides/services/quotas)

**Authorization and privacy.** Python generates independent 32-byte random
bearer codes. Only their SHA-256 hashes enter the Sheet. Possessing a code
grants its game access; sharing or losing it has consequences, so distribute
codes privately. The server derives the student's row from that code and
accepts only supported fields and sports. Its explicit response projection
contains `gameId`, `sport`, `version`, `updatedAt`, `saveSchemaVersion`, `stage`,
`teamDraft`, and `organization`, never hashes, receipts, or hidden state. The
request API remains version 1; onboarding saves use schema version 2. Migration
adds defaults without replacing codes or changing record versions. Instructor
actions require a separate token whose hash is
`ADMIN_TOKEN_HASH` in Script Properties. Credentials, generated code lists,
and retry journals remain in ignored local files. Browser sessions use memory,
with no browser-storage fallback. No student identity or grading data belongs
in this system. Generic backend source may be public; secrets and future
hidden simulation data must remain private. Raw instructor backups are written
to private local files and are not returned through student actions. Once team
creation is confirmed, the server locks its sport and identity; only an explicit
versioned instructor reset can reopen onboarding. Private instructor documentation
is maintained under ignored `.local/docs/`.

**Concurrent writes and failures.** Record reads and writes use a script
lock. Saves require the expected record version, reject stale updates, and
write state plus a bounded request receipt together in one Sheet cell before
flushing and releasing the lock. Repeating the same pending request avoids
applying it twice; uncertain saves remain explicitly unconfirmed. This is
not an ACID database or an unlimited transaction log. Manual Sheet edits and
other script projects bypass this lock, so updates should use this API.
[LockService](https://developers.google.com/apps-script/reference/lock/lock-service)

The anonymous endpoint remains susceptible to quota exhaustion. Cache-based
throttling is best effort, not a denial-of-service guarantee. Retain private
exports and monitor execution failures before classroom use.

**Fallback, requiring a separate decision:** if the browser gate fails,
propose Workers Free plus D1 Free, retaining Pages. This provides explicit
CORS handling and private database access: 100,000 Worker requests/day,
10 ms CPU/request; D1 allows 5 million rows read and 100,000 written/day,
500 MB/database and 5 GB/account. Free limits stop service rather than
automatically upgrading. No card is required. No migration is implemented.
[Workers Free](https://www.cloudflare.com/products/workers/),
[D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/),
[D1 limits](https://developers.cloudflare.com/d1/platform/limits/),
[free-limit enforcement](https://developers.cloudflare.com/changelog/post/2026-09-01-d1-free-tier-limit-enforcement/)
