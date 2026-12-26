# BET-007 design: Match ownership, UTC starts, and one-time manual closure

## Scope and approval basis

Implement [BET-007](BET-007.md), corresponding to roadmap Stage 6, not Stages 7–10.
The human confirmed: manual final-result submission only after four hours; no
result corrections or rescheduling; historical times are Bratislava; no special
DST feature; no persistent migration or deployment. BET-006 completion was
explicitly confirmed on 2026-12-26. The human approved this reviewed design and
ADR-022 through ADR-026 at Gate 1 on 2026-12-26.

After the first Critic review, the human explicitly approved the narrow exceptional-
input policy: reject nonexistent or ambiguous local times with a validation error,
without introducing any DST settings, selection controls or shifting behavior.
This clarification adds deterministic rejection tests, not a new DST workflow.

Project `predictle`, checkout `/home/matus/Projects/predictle`, branch
`refactor/sixth-phase`, uses repository artifact storage: BETs in `docs/bets/`,
ADRs in `docs/adr/`, and glossary in `CONTEXT.md`. Accepted decisions are
[ADR-022](../adr/ADR-022.md), [ADR-023](../adr/ADR-023.md),
[ADR-024](../adr/ADR-024.md), [ADR-025](../adr/ADR-025.md), and
[ADR-026](../adr/ADR-026.md). Relevant existing decisions include ADR-003/005/007
for guarded boundaries/test seams, ADR-008/009/010 for migration/configuration,
ADR-011/012 for slices/bridges, and ADR-014/020 for time presentation and feedback.
ADR-023 replaces ADR-006's temporary match wall-clock comparison, not ADR-014's
separate tournament presentation policy. Committed ADRs remain untouched.

## Inspection evidence and preservation boundary

- The working tree began clean. `backend/matches` owns current operations and
  persistence; match forms are already React Hook Form/Zod after BET-006.
- The management page lists unrecorded matches at least four hours old, but the
  result write checks only tournament identity and can overwrite an existing score.
- `db/schema/match.ts` requires an external ID, defaults scores to zero and stores
  date/time separately. Explicit manual inserts currently override scores to null.
- Legacy prediction submission imports the match repository and wall-clock helper.
  Scoring directly joins match scores and includes only rows with both scores set.
- The disabled SportsDB persistence adapter used `dateEventLocal`/`strTimeLocal`.
  No timezone can be proved from those field names. The human subsequently
  confirmed Europe/Bratislava for all historical match times.
- Authorized local read-only backup and restore on 2026-12-26 matched every source
  row and schema object. Integrity passed, no foreign-key violations were found,
  and source database/WAL hashes were unchanged. There are 18 linked matches,
  all with both scores null, 2 predictions, and 3 migration ledger entries.
  Private backup paths/rows are not repository fixtures or publication material.
- Production inspection/backup was not performed: Turso CLI requires login. It
  remains an explicit prerequisite to a future protected-target operation.
- An isolated in-memory libSQL feasibility probe confirmed that relaxing external
  ID nullability, removing score defaults, and adding a nullable start column with
  named CHECK constraints can preserve the existing table/index/foreign keys.
  Paired-result validation rejected a partial score without a table rebuild.

## Ownership and public interfaces

Own match schema, repository, operations, mapping, validation, time policy and
management/match-list UI in `src/features/matches/`. Define named types in owning
`*.types.ts` files. Keep pure rules independent of sessions, React and the database.
Resolve identity in server-only runtime/boundaries and pass explicit context.

Expose only small supported surfaces:

- `contracts/v2.ts` and `contracts/v2.types.ts`: client-safe creation/result inputs,
  action results, match read DTOs and prediction-board DTOs. Use an explicit
  `startsAtLocal` field for the Bratislava creation input and ISO UTC `startsAt`
  in output. New DTOs do not require or expose an external provider ID.
- `actions/v2.ts`: validated, authenticated Server Actions for creation and one-time
  result submission, with safe typed errors, field feedback and refresh warnings.
  Do not add HTTP routes or a client-side fetch layer.
- `server.ts`: versioned reads for pages and a minimal server integration read for
  prediction validation: match ID, tournament ID, canonical start and result state.
- `policy.ts`: a client-safe pure instant-based start/deadline policy, used by all
  read disclosure and prediction submission adapters rather than copied rules.
- `schema.ts`: the single connection-free canonical match table; `ui.ts` exposes
  feature presentation; `testing.ts` supplies a connection-free injectable fixture
  seam. `maintenance.ts` exposes only an explicitly database-injected backfill
  factory, not a web action or automatic runtime operation.

Keep `db/schema/match.ts` as a documented reexport to the canonical table and move
its inferred named types to the owning types file. Retain the shared migration
history and existing schema aggregation. Match queries may use the explicitly
documented legacy prediction/auth schema bridges until their owners migrate; use
the tournament feature's public server/schema interfaces, not its private files.
Do not introduce a circular runtime feature import.

Existing `backend/matches` service/action/type paths become narrow compatibility
adapters to the same owner where still needed. Preserve existing v1 action input/
output shapes and redirect behavior, but enforce the same access, UTC deadline,
four-hour and no-overwrite rules. New management UI uses v2. Retained v1 read DTOs
keep their existing field shapes; when no historical external ID exists, a legacy
DTO may project the match's own ID as its compatibility identifier, never persist
a synthetic provider ID. Any obsolete unmigrated match-contract consumer is
explicitly identified before deleting its adapter.

Legacy prediction actions remain v1. Their server dependency changes from the
private match repository to the supported match read, and their rules call the
canonical instant policy. Adapt prediction dependency types minimally. Preserve
their response shape via the v1 match projection, not a second deadline policy.
Do not migrate prediction persistence/statistics, forms or query lifecycle here.
The prediction-owned match card stays outside the slice until Stage 7, with narrow
public-type/status/time adaptation only.

## Start representation and conversion

Add `starts_at` as integer UTC epoch milliseconds, exposed internally as
`startsAt: number | null` during the additive transition. New manual writes always
provide a valid integer instant. A null is an explicit unbackfilled/unavailable
state, never permission to parse the legacy columns at request time.

Creation accepts a strict valid calendar date and local time labeled
Europe/Bratislava. Convert with a dependency-free, timezone-explicit Intl-based
helper, validating an exact format/parse round trip and a single usable instant.
Do not rely on process/browser timezones or temporarily mutate `process.env.TZ`.
No special DST selector, shifting, or earlier/later disambiguation feature is added.
Check nonexistent and repeated local times separately: failure to round-trip
detects a nonexistent time, but does not prove uniqueness. Enumerate applicable
timezone-offset candidates and accept only one exact round-trip instant. Zero or
multiple matching instants produce ordinary field feedback; a backfill containing
such a row stops for separate reconciliation. The human explicitly approved both
rejections after review. Verify both paths deterministically without any special
DST UI. Full exceptional-time scheduling/disambiguation support remains unclaimed.

All active start checks compare canonical instants with one injected server-clock
snapshot. At `now >= startsAt`, prediction submission is locked and other users'
predictions become eligible for disclosure. An invalid clock/start locks writes
and hides others' predictions. Preserve the existing owner-visible prediction rule.
Never send hidden values to client props, action responses or caches.

Derive all active displayed match dates/times and Bratislava day filtering from the
canonical instant. Build date-query ranges from validated Bratislava calendar
boundaries, not machine-local midnight. If a day boundary cannot be represented,
fail safely rather than approximate it. The legacy `date`/`time` columns remain
preserved and are populated for new rows as compatibility projections, not active
deadline or filtering authority. Unbackfilled reads show an unavailable-time state.
Use calendar-string navigation/explicit formatting for the match list; adapt the
legacy prediction date controls only where needed to prevent timezone drift.
Do not alter tournament start storage or its ADR-014 behavior.

Read DTOs distinguish upcoming, started, closed and unavailable states. Elapsed
time never implies a confirmed final result. Replace any changed consumer's
misleading automatic Finished/LIVE claim with a truthful Started/closed state;
keep prediction interaction logic otherwise unchanged. Do not introduce countdown
timers, polling, effects, or packages.

## Additive schema and data backfill

Generate a new Drizzle migration and metadata using installed tooling. Review and,
before first application, narrow any generated rebuild/index churn to the proven
additive/libSQL ALTER operations, as ADR-018 did for its own unapplied migration.
Never change migrations 0000–0002 or the existing adoption ledger.

The new source schema and migration must agree on:

- nullable `starts_at` integer with a named valid-instant CHECK;
- both scores nullable, without zero defaults;
- a named CHECK accepting either two nulls or two nonnegative integer scores;
- optional unique historical external ID, preserving every existing value;
- unchanged IDs, tournament and prediction foreign keys, legacy date/time fields,
  group fields, and existing indexes except strictly necessary reviewed changes.

Attach equivalent named CHECK constraints through the additive column where that
avoids rebuilding the referenced table. Test constraint behavior in both source-
generated fixture schemas and migrated databases, not just snapshot equality.
Malformed existing score pairs cause migration/preflight failure, never coercion.
Both existing scores present, including 0:0, are preserved as recorded results;
do not infer a different historical result from elapsed time or external-ID shape.
Protected-target preparation must flag uncertain defaults/results for human review
instead of silently reclassifying them. No original data is changed in this task.

Keep data conversion explicit, separate from the standard Drizzle schema migrator:

1. A maintenance factory receives an explicit libSQL client. Preview uses a read
   batch for one consistent snapshot of legacy source fields and existing starts,
   validates conversion under the confirmed provenance, and returns a reviewable
   plan containing expected source values and converted instants.
2. Apply uses a single `client.batch(statements, 'write')`, not an interactive
   JavaScript/Drizzle transaction: the installed interactive API detaches an
   in-memory connection and loses its schema. Build the batch before execution;
   never perform a JavaScript check after commit and call it a rollback guarantee.
3. Within that batch, create uniquely named temporary plan/reference tables and
   a temporary assertion table with `CHECK (ok = 1)`. Insert bound plan values;
   SQL assertions compare full expected source sets/counts against current rows
   before updating anything. Reject changed/missing/new unresolved rows and
   conflicting non-null starts; already matching rows remain idempotent.
4. Update only `starts_at`. Before commit, SQL assertions verify every canonical
   value against the prevalidated plan and complete coverage, and compare unchanged
   match fields and predictions with the transaction's temporary reference copies
   using counts and bidirectional EXCEPT checks. Check foreign keys and integrity
   through the supported PRAGMA table-valued functions. Assertion failure inserts
   zero into the CHECK-constrained table, causing the whole write batch to fail
   and roll back. Drop temporary tables only after assertions pass.

An in-memory feasibility probe verified this mechanism: a trigger deliberately
corrupting a prediction during backfill caused the preservation assertion to fail,
rolling back both the new start and the prediction change; temporary tables did
not survive. A stale-source assertion also rejected the batch, and a valid batch
committed the intended start while retaining the prediction. Production code must
formalize these as deterministic tests, including faults after earlier row updates.
Remote batch/PRAGMA behavior remains unverified until target-specific rehearsal;
unsupported functionality must fail the operation, not weaken its assertions.
The additive schema may remain installed with unavailable starts after data-step
failure; this is not permission to serve a partially converted target.

This factory does not discover credentials, open a default target, rewrite a
ledger, replace Drizzle, or run during reads, builds or application startup. Do not
add a bespoke migration runner or an automatically executed operational CLI.
The supported maintenance seam enables a later separately reviewed target-specific
operation; its preview/apply behavior is exercised on synthetic disposable data.

Before a future real operation: pause writes, take fresh target-specific backups,
verify restoration/schema/ledger and result/time preflight, rehearse schema upgrade
and data backfill on a restored copy, obtain explicit approval, then apply only the
approved operation. Do not start the new runtime on that target until every match
has a validated canonical start. Column removal and NOT NULL tightening wait for
separately approved cleanup; nullable transition states fail closed meanwhile.

## Result entry and scoring compatibility

The four-hour delay is elapsed duration: eligibility begins exactly at
`startsAt + 4 * 60 * 60 * 1000`, not a wall-clock subtraction. Use the same pure
rule for management reads and mutation checks. A valid clock, participation,
tournament-match relationship and two valid scores are required.

Perform a conditional update scoped by match ID, tournament ID, participant
identity, `starts_at <= snapshot - fourHours` and both scores still null. The first
successful write stores both final scores atomically; later or concurrent writers
receive a safe already-closed/conflict outcome and cannot change the result. Do not
provide a correction/reopen/delete/reschedule action. Even a repeat with identical
scores is not reported as a new successful write.

Unrecorded means both scores null; closed means both are recorded, including 0:0.
Management reads exclude closed/unavailable/too-early rows. The final-result form
keeps explicit manual submission, pending/read-only states, inline validation,
and the shared action toasts. Refresh affected server reads after writes, retaining
saved-with-refresh-warning and unknown-transport handling from ADR-020.

Keep scoring in its existing owner and use the schema bridge. Verify its existing
both-scores-present eligibility excludes unrecorded matches and includes recorded
0:0. Make only the minimum compatibility change if required; do not change awards,
cron triggers, ranking, recalculation schedule or migrate scoring. Stage 8's future
corrected-result workflow remains out of scope, not preemptively implemented.

## SportsDB retirement

Trace imports and reverse callers for sync action/service, adapter persistence,
response schemas, fetch client and configuration. Remove unused provider-only
modules and active environment requirements, without fetching provider data or
installing/replacing a provider. Preserve existing historical external IDs, all
matches and their links. New manual rows leave external ID null rather than
generating pretend provider identifiers. If a retained old callable sync boundary
has callers, keep only a dependency-free failure adapter until those callers are
migrated; no retired boundary may regain mutation or network access.

Remove obsolete disabled-sync tests only when replacing them with retirement/
boundary assertions. Do not treat Knip/AFT dead-code output alone as removal proof.
Document bounded remaining compatibility surfaces in README and the current-state
section of AGENTS.md; update roadmap scope/progress without claiming human Gate 2.

## Verification and implementation order

1. Add unit coverage for conversion, canonical start state, exact kickoff, four-hour
   eligibility, invalid inputs/clocks, recorded 0:0 and closed-result rejection.
   Cover ordinary winter/summer, host timezone independence, and deterministic
   rejection of nonexistent spring and repeated autumn local inputs (including
   backfill refusal/rollback). No special DST UI or selection workflow is in scope.
2. Move the owning schema/rules/repository behind the feature surfaces, adding the
   reviewed migration/backfill and synthetic fixtures without touching originals.
3. Add integration coverage through actual operations and v2/legacy adapters:
   signed-out/nonparticipant/cross-tournament access, exact time boundaries,
   pre-serialization privacy, stale/concurrent/duplicate result submission,
   write failures/rollback and post-commit refresh warnings. Use isolated libSQL.
4. Move management/match-list UI and pages to the supported v2 interfaces; retain
   narrow prediction compatibility and add static UI/form/status smoke checks
   using existing tools. Extend import/client-graph checks to the matches slice,
   supported legacy bridges, maintenance/test-only surfaces and v2 contracts.
5. Trace/remove SportsDB, then run the separately invoked local migration suite:
   empty installation, legacy/current upgrades, backfill, repeat application,
   invalid/stale/conflicting inputs, pre-commit SQL assertion failures and injected
   late-write/trigger faults with whole-batch rollback, defaults/nullability/CHECK behavior,
   canonical/source schema agreement, exact historical values and relationship
   preservation. Keep it outside ordinary tests/CI/pre-commit.
6. Run formatting, lint, report-only Knip, TypeScript, unit and non-migration
   integration suites, AFT diagnostics, `db:check`, and a disposable production
   build with dummy authentication and an in-memory database. Review the diff for
   exposed secrets without adding automated scanners.

No browser-test dependency is approved. Real browser/Google OAuth, visual/mobile/
assistive-technology auditing, remote multi-connection behavior and live E2E are
not established by server probes/static markup; report them as not run unless
actual evidence becomes available. Do not reuse BET-006's task-specific new-UI-
test waiver as a Stage 6 waiver. Preserve existing tests and add relevant static
and server coverage with installed tools. Record all commands, results, review
findings and approvals in the conversation, not separate reports.

## Gates

Submit this design and every proposed ADR to independent Critic review. Print
the complete review to the human and revise/re-review substantive findings before
requesting Gate 1 approval for this version and ADR-022 through ADR-026.
After explicit approval, change only those ADR statuses to Accepted and implement.
If scope changes, return to design review and Gate 1. After implementation checks
and independent approval, request Human Gate 2 and stop before Stage 7.
