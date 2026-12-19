# Onboarding storage

Onboarding uses the existing Pages frontend, restricted Sheet, Apps Script
project, and instructor tools, with no new service, billing requirement, or Google
scope. Record completed live checks separately in [verification.md](verification.md).

**Request contract.** Keep `apiVersion: 1`. Send JSON in a
`text/plain;charset=UTF-8` POST body to the existing `/exec` URL. Every request
includes `action` and a UUID `requestId`; credentials never belong in URLs.
The server rejects unsupported fields, including nested branding fields.

| Action | Additional fields | Behavior |
| --- | --- | --- |
| `student.draft` | `accessCode`, `sport`, `expectedVersion`, `branding` | Saves a complete draft; advances to `team-creation`. |
| `student.createTeam` | Same fields as `student.draft` | Atomically creates one organization; advances to `team-home`. |
| `admin.resetTeam` | `adminToken`, `gameId`, `expectedVersion` | Clears the selected sport and created organization, restores draft defaults, and returns to `sport-selection`. |
| `admin.backup` | `adminToken` | Returns a private raw snapshot; never available with student credentials. |

Backup data is `snapshot: {saveSchemaVersion: 2, exportedAt, rows}`, with each
row containing `gameId`, `codeHash`, `enabled`, and the unchanged raw `state`.

Existing `health`, `student.get`, `student.save`, `admin.initialize`,
`admin.list`, and `admin.save` remain supported. Sport-only saves now advance
to `team-creation` and preserve the draft. Student requests cannot choose a
`gameId`; the server resolves it from the access-code hash. Successful mutations
return `data: {record, replayed}`.

**Save schema 2.** Public records retain `gameId`, `sport`, `version`, and
`updatedAt`, and add:

| Field | Value |
| --- | --- |
| `saveSchemaVersion` | `2`; separate from the API version and each record's mutation version. |
| `stage` | `sport-selection`, `team-creation`, or `team-home`. |
| `teamDraft` | `homeCity`, `nickname`, `primaryColor`, `secondaryColor`, and `logoId`. |
| `organization` | `null`, or a finalized object containing `organizationId`, `sport`, the five branding fields, `creationStatus: "created"`, and `createdAt`. |

Draft defaults are empty names, primary `#0D2C6C`, secondary `#61AEE1`, and logo
`mustangs`. Names use NFKC, trimming, and collapsed whitespace. Allowed characters
are Unicode letters, marks, numbers, spaces, apostrophes, hyphens, periods, and
`&`; city and nickname limits are 48 and 32 characters. Draft names may be empty;
creation requires both. Colors must be six-digit hex and are stored uppercase.

Sports are `basketball`, `soccer`, `volleyball`, `baseball`, `softball`, and
`football`. Logo IDs are lowercase forms of the twelve logo names in the
[deployed asset catalog](../site/assets/catalog.js).

Legacy states receive defaults in their response without being rewritten by a
read. An existing sport leads to `team-creation`; a null sport leads to
`sport-selection`. Migration preserves record versions, timestamps, receipts,
access hashes, enabled flags, and unrelated private fields. Public projections
exclude hashes, mutation receipts, and server-only attributes.

**Finalization and retries.** Creation locks sport and branding. A new duplicate
creation returns `ALREADY_CREATED`; other attempts to change a finalized team,
including legacy sport-only saves, return `FINALIZED`. Only instructor reset
reopens onboarding. Each mutation requires the current `expectedVersion` and
increments it once. For editable records, stale versions return `CONFLICT`.

Retry an uncertain save with the exact same request ID, version, and payload.
The last 16 receipts share the state cell under the script lock. An identical
retry returns the current record with `replayed: true`; changed payloads are
rejected. Existing sport-only fingerprints remain compatible. Reset clears old
receipts but retains its own, so retrying it after a later draft does not clear
that draft again. Versions never return to zero; older unrecognized retries are
rejected instead of reapplied. Unreadable responses remain unconfirmed, with no
browser-storage fallback.

**Upgrade the existing Google deployment.** Pause onboarding activity first.

1. Open the existing restricted Sheet and choose **Extensions → Apps Script**.
   Use this same project so editor operations share the API's script lock.
2. Update the source from `backend/apps_script/Core.gs` and `Code.gs`, following
   [the file-layout instructions](google-setup.md#updating-and-revoking-access)
   if modules are combined. Preserve Script Properties and issued codes.
3. Save the source and run `backupAndMigrateOnboarding` in the editor before
   deployment. It copies the complete Games tab to a private
   `Games_backup_<timestamp>_<suffix>` tab and flushes it first. It validates all
   states before writing only the JSON column, then verifies unchanged record
   versions and identity. Extra data remains intact. Stop on errors; keep the backup.
4. Check that the execution completed and the private backup tab exists. Choose
   **Deploy → Manage deployments → Edit (pencil) → Version: New version → Deploy**
   for the existing deployment. Source edits alone do not update the live app.
   Keep its URL, owner execution identity, anonymous access, and restricted Sheet.
5. Archive any **other** active web-app deployments with old code. An older
   handler at another URL could bypass finalized-team checks. Keep the configured
   frontend/Python deployment active.
6. Verify readable browser responses, cross-session draft persistence, one-time
   creation, finalized-write rejection, and instructor reset on a designated
   fictional record. Record results using [the checklist](verification.md);
   offline tests do not establish live Google behavior.

After the upgraded backend is deployed, `python3 tools/instructor.py backup`
writes the raw snapshot to a new permission-600 file under ignored
`.local/backups/`. The snapshot includes hashes and full stored state, so keep
it private. For a reset, run `python3 tools/instructor.py list` for the version,
then `python3 tools/instructor.py reset-team --prompt-code --expected-version <current-version>`.
The tool resolves the code privately from the local CSV. Issued codes and enabled
flags remain unchanged. Never commit snapshots, credentials, or code lists.
