# Predictle

Sports predictions for friendly group competition, built with Next.js and libSQL.
See [AGENTS.md](AGENTS.md) for product rules and [the roadmap](docs/roadmap.md) for
the staged refactoring scope. Later-stage capabilities are not all implemented.

## Setup

Use Bun **1.5.0** (also pinned in `.bun-version` and `package.json`) and Node.js
**22.12 or newer**. Bun manages packages and runs tests. Package scripts call the
standard ESLint, Prettier, Knip, and Next.js CLIs directly, without custom wrappers.
`bun run` only dispatches those scripts; it does not change the tools' runtime.

```bash
bun install --frozen-lockfile
bun run dev
```

Installation sets up Husky's local Git hook. CI uses the same frozen lockfile.
Do not introduce a second package-manager lockfile. Bun's automatic environment
loading is disabled in `bunfig.toml`; Next.js loads its own development environment.
Obtain local configuration privately; never commit credentials. Production builds
need application configuration, but verification below needs no real credentials.
Do not run seed, push, or migration commands against existing data without the
roadmap's explicit database authorization and backup/restore preparation.

Use `.env.example` as guidance when creating a **new** private `.env`; do not
overwrite existing configuration. For a fresh development database, deliberately
select a new file (the example uses `file:development.db`) and then run
`bun run db:migrate`. This is not permission to migrate the protected `local.db`.
Production runtime requires a secure Turso URL and token. Google credentials and
`NEXTAUTH_SECRET` are required for sign-in; optional `NEXTAUTH_URL` must be HTTPS in
production. Missing/blank `CRON_SECRET` disables scoring with HTTP 503. Validation
errors name invalid variables without printing their values. SportsDB settings
are not required by the active configuration.

## Checks

```bash
bun run format:check
bun run lint
bun run knip
bun run typecheck
bun run test:unit
bun run test:integration
bun run build
```

`bun run check` runs the ordinary checks except the build. It deliberately excludes
the separate local migration suite. `bun run format` applies Prettier.
CI runs the listed commands. Knip reports unused code/dependencies without failing
for findings; configuration and execution errors still fail. Review findings before
any cleanup. Knip's Drizzle plugin is disabled to keep database configuration from
executing during analysis. ESLint keeps the existing Next.js/React checks and warning
policy. Knip, type checking, tests, and builds are outside the fast pre-commit hook.

The hook checks staged files with Prettier and ESLint without fixing or staging
anything. Fully stage or unstage partially staged checked files before committing:
the hook rejects them rather than checking different content or stashing changes.

## Test and build safety

Repository tests cover server/business logic and architectural boundaries, not
client/UI behavior; see [AGENTS.md](AGENTS.md#tests-and-verification) for the agreed
verification policy. Feature-grouped unit tests live in `tests/unit/`,
integration/tooling tests in `tests/integration/`, and fixtures in `tests/support/`.
Package scripts run each level explicitly.
Tests preload guards against persistent/network libSQL URLs and imports
of the application database, seed, or migration configuration. Every database fixture
owns a new in-memory libSQL client and closes it. Ordinary integration tests use
source-schema DDL; the separate local migration suite executes committed history.
All fixture records are synthetic. Never use application credentials or databases
in tests. Live configuration imports are also blocked by the test preload.

The initial rollback test uses a real Drizzle transactional batch. The installed
libSQL driver's interactive transaction API detaches its connection, so ordinary
`:memory:` clients do not retain their schema across that API. File-backed
interactive transactions remain for later roadmap stages.
The initial pure scoring/deadline tests alone are not proof of action authorization,
visibility, or migration safety. The server suite checks production operations for
access, pre-serialization privacy, and ordinary Bratislava kickoff boundaries.
Stage 3's separate suite covers empty installation, legacy adoption/upgrades,
preserved timestamps/relationships, constraints, repeat application, and schema/data
rollback on failed migrations. Live OAuth/browser transitions, DST disambiguation,
and file/remote migration behavior remain outside this coverage.

CI builds its secret-free checkout with an in-memory database URL and dummy auth
settings. Ordinary local `bun run build` also works with a valid `file:` database
URL in `.env`: during Next's production-build phase only, database configuration
maps that target to isolated memory before client creation. The file is not opened,
no records are copied, and `.env` is unchanged. Other configuration validation,
including auth requirements, still applies. Agent verification uses a disposable
checkout with synthetic configuration, never the application's private environment
or databases. The build needs network access for the existing Google fonts.
No deployment occurs.

Memory database configuration is allowed only during Next's production-build phase,
whether selected explicitly or derived from a validated local file URL. Malformed
URLs and local database tokens are still rejected before isolation. `bun run dev`
continues using the configured local file. Production runtime (`bun run start`)
still rejects file/memory targets and needs a secure `libsql:`/HTTPS URL and token;
remote build targets are not silently replaced.

## Tournament pilot and compatibility boundaries

Stage 4 moves the entire App Router to `src/app` and tournament creation, listing,
detail, and existing joining (including their UI) to `src/features/tournaments`.
Other workflows remain legacy; routing composes them without changing their URLs.
See [BET-004](docs/bets/BET-004.md) and its
[approved design](docs/bets/BET-004-design.md) for the scope.

The tournament feature has deliberately separate public surfaces:

- `contracts/v2` exports active client-safe schemas/types; `actions/v2` exports
  versioned creation/joining actions. Settings and invitation management use the
  narrow `contracts/v3` and `actions/v3` boundary without a revoke capability.
  Results distinguish safe failures from confirmed writes; optional refresh-warning
  metadata preserves success when post-commit revalidation fails.
- `server.ts` is server-only and exposes versioned page reads plus participation/metadata
  integration helpers. Sessions are resolved at this boundary, never from input IDs.
- `ui.ts` is a server-only presentation entry for thin route composition. The
  creation form uses React Hook Form/Zod; successful submission refreshes the
  viewer-scoped list and navigates to detail. Failed submissions retain values.
- `schema.ts` exposes connection-free tournament/membership/invitation tables and types.
  `testing.ts` is a test-only fixture seam for real guarded in-memory persistence.

Only feature-owned unit tests may import tournament internals. Integration tests
verify outside consumers use the public surfaces, follow aliases/reexports, and
reject transitive client-to-server imports. These are architectural checks, not
client rendering or interaction tests.
Query keys include `v2` and viewer identity; provider session isolation is retained.

Stage 5 adds joining settings and invitations; see [BET-005](docs/bets/BET-005.md)
and its [approved design](docs/bets/BET-005-design.md). Existing tournaments remain
open after migration. New tournaments default to invite-only (with an open choice),
and creation atomically enrolls the creator. Every participant can change joining
mode and create/copy/reset invitations in `/tournament/[slug]/settings`.
There is one reusable link per tournament, valid for one hour. Resetting it or
changing joining mode invalidates it without removing existing participants.
Standalone revocation is retired under [ADR-021](docs/adr/ADR-021.md): old v2 revoke
requests return a safe refresh-required failure without database access or writes.

Invite-only tournaments are absent from nonparticipant lists and ordinary detail
reads. `/invite/[token]` exposes only basic preview metadata for a valid link.
Google sign-in returns there without enrolling the visitor; joining requires an
explicit confirmation and a fresh server-side validity check. Links expire exactly
at their deadline. Open admission is separate: an invalidated invite cannot fall
back to open admission after a mode change. The URL namespace preserves the legal
tournament slug `invite` and all its subpages.

The recoverable bearer token is stored server-side so participants can copy an
existing link. Protect database/backup access and review hosting URL-log retention
before deployment. The app does not log tokens; invitation pages are dynamic,
noindex/nofollow and no-referrer. Expiry labels are snapshots, never admission authority.

Deprecated v1 reads/direct joining retain their old wire shapes but enforce the
current visibility/admission rules. V1 creation returns a safe refresh-required
failure and never writes; active callers use v2. These compatibility adapters are
for Stage 10 removal, not permission to deploy old application code against the
new schema. No HTTP API or dependency was added.

Tournament dates display in `Europe/Bratislava`:
local text remains local wall-clock text, date-only values mean local midnight,
and explicit offsets are honored. Invalid text has an unavailable state. This
presentation policy does not convert stored values or resolve naive DST times.
Upcoming/Started labels are read-time snapshots, not live-match guarantees.

### Compact controls and action feedback

[BET-006](docs/bets/BET-006.md) adds a participant-only gear menu for Edit matches
and Settings, while Matches remains separate. Dates retain Bratislava semantics
without the visible timezone suffix. Active invitations use a selectable read-only
URL input with icon-only Copy and Reset controls. The full URL comes from the actual
browser origin after hydration; until then the input shows a preparing-link state
and Copy is disabled. Clipboard failure keeps that same input available for manual copy.

A session-scoped Radix toast boundary reports existing user mutations/copy at the
bottom right and survives client navigation. Successes dismiss after five seconds;
errors/warnings after eight, with manual dismissal and library-managed pause.
Field errors and page read/loading/stale states stay inline. Notification text
never includes invitation tokens/URLs or prediction values. Committed writes with
observed refresh failures produce a warning, not a failed-write retry prompt;
unknown transport outcomes require refreshing before retrying.

BET-006 initially introduced narrow v1 match/prediction feedback adapters and
React Hook Form/Zod match forms without migrating those slices. Stage 6 now moves
active match management to v2 below; old redirecting/feedback match actions and the
prediction action remain guarded compatibility contracts. Repository verification
follows the server-side test policy above.

Temporary compatibility bridges retain one canonical implementation:

| Legacy surface                                   | Canonical owner                      | Remaining consumers / removal point                                                                     |
| ------------------------------------------------ | ------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| `db/schema/tournament*.ts`                       | `src/features/tournaments/schema.ts` | Legacy match/scoring/membership queries and shared schema aggregation; replace as their owners migrate. |
| `db/index.ts`, `db/database.types.ts`            | `src/shared/server/database*`        | Legacy backend and Auth.js; keep live imports server-only.                                              |
| `lib/server/*`                                   | `src/shared/server/config*`          | Legacy auth/cron and Drizzle CLI; pure parsing remains connection-free.                                 |
| `backend/access/validation.ts`                   | `src/shared/validation.ts`           | Unmigrated backend rules; migrate imports with each slice.                                              |
| `db/schema/match.ts`                             | `src/features/matches/schema.ts`     | Legacy prediction/scoring and schema aggregation; preserves one table instance.                         |
| `db/schema/prediction.ts`                        | `src/features/predictions/schema.ts` | Legacy scoring and schema aggregation; preserves one table instance.                                    |
| `backend/predictions/service.ts`, actions/types  | `src/features/predictions/`          | Guarded v1 compatibility using the same atomic write; active prediction UI uses v2.                     |
| `backend/matches/service.ts`, contracts/types    | `src/features/matches/`              | V1 prediction/read/feedback compatibility; UTC and result rules are not duplicated.                     |
| `components/ui/button.tsx`, `lib/utils.ts`       | `src/shared/ui/`                     | Legacy UI; migrate consumers incrementally.                                                             |
| `backend/matches/start-time.ts` formatter export | `src/shared/time.ts`                 | Formatting-only legacy facade; deadline policy is now `features/matches/policy`.                        |

Remove these facades only after migrating callers and checking import/call graphs
in Stage 10. The obsolete unversioned tournament actions are removed; new callers
must use v2. `@/features/*` and `@/shared/*` point into `src`; `@/*` retains its root
meaning for legacy consumers. The complete root `app` tree is no longer active.

If an existing checkout has stale Next-generated types pointing at `app/`, preserve
or clear only generated `.next/types` and `.next/dev/types`, then regenerate them
through the normal Next tooling with deliberately selected safe configuration.
A clean checkout and the isolated production build do not have this stale cache.

## Match feature boundaries and time

[BET-007](docs/bets/BET-007.md) and its [approved design](docs/bets/BET-007-design.md)
implement Stage 6 under ADR-022–026. The matches slice owns schema, rules,
persistence, management forms and the match-list presentation. Its public surfaces
are client-safe `contracts/v2`, `actions/v2`, server-only `server.ts`, pure
`policy.ts`, connection-free `schema.ts`, `ui.ts`, test-only `testing.ts`, and the
explicitly libSQL-client-injected operational `maintenance.ts`. Outside consumers must
not import private repositories/rules; client graphs cannot reach maintenance or
server implementations. Legacy prediction/auth schema bridges are bounded inputs
to match queries until their owners migrate. No internal HTTP API is introduced.

New creation accepts a labeled Europe/Bratislava local date/time and stores an
integer UTC epoch-millisecond `starts_at`. Nonexistent or ambiguous inputs are
rejected rather than shifted or guessed; no DST selection controls are added.
V2 reads expose ISO UTC plus Bratislava display fields, not external provider IDs.
All active filtering, locking and disclosure use canonical instants; the legacy
date/time fields are preserved source/projection values, not fallback authority.
At exact kickoff predictions lock and others' predictions become visible only to
authorized participants. Invalid/unbackfilled starts lock writes and hide other
predictions; v2 schedules report unavailable rather than a misleading empty state.
The active prediction card is owned by Stage 7's prediction slice below and displays
Started, never a provider-confirmed LIVE or an automatically inferred final result.

Every participant can enter both nonnegative integer final scores exactly from
four elapsed hours after kickoff. The conditional server write accepts the first
result only; repeated/concurrent requests cannot overwrite it. Two null scores
mean unrecorded; a recorded 0:0 is closed and eligible for the existing scorer.
Time alone never closes a match. Result correction and rescheduling are excluded.
The existing scoring query/awards/triggers remain in their owner; only a small
query seam verifies eligibility. Prediction/scoring slice migrations remain later.

SportsDB client, response schemas, persistence adapter and sync exports are
removed. Historical matches/external IDs survive; new manual matches leave the
optional external ID null, without manufacturing provider identifiers. Provider
code/configuration is not required and no replacement integration is introduced.

## Prediction feature boundaries and saves

[BET-008](docs/bets/BET-008.md) and its [approved design](docs/bets/BET-008-design.md)
implement Stage 7 under ADR-027–029. `src/features/predictions/` owns active
prediction forms, rules, persistence and page composition. Public surfaces are
client-safe `contracts/v2`, `actions/v2`, server-only `server.ts`/`ui.ts`,
connection-free `schema.ts`, and the test-only injected `testing.ts` seam.
The existing prediction URL is unchanged. Required legacy v1 actions and schema
imports remain guarded bridges; obsolete separate prediction/count repositories
are no longer used for submission. Inactive root-level prediction cards/content
and their legacy mutation remain for Stage 10 caller-checked cleanup, not new use.

Submissions validate the session, participation, tournament/match relationship,
nonnegative integer scores and canonical future kickoff. A transactional guarded
upsert and scoped participant recount commit or roll back together. Edits preserve
prediction IDs and creation timestamps; repeated saves cannot increase counts.
Only the saving user's tournament count is recomputed; other participant/scoring
statistics are unchanged. This is not a global historical-statistics repair.

Prediction reads use canonical schedule preflight and distinguish unavailable data
from an empty day. Only the viewer's own prediction enters form props. The existing
match board continues filtering other participants' predictions before serialization
until kickoff. Invalid/unbackfilled starts fail closed.

React Hook Form/Zod fields retain values after rejected saves and become read-only
while pending. Meaningful refreshed identity/status/saved-value changes replace
the form; unchanged snapshots retain drafts. Pages explicitly remain snapshots with
manual Refresh, without polling, timers, effects or special cross-tab conflicts.
The server rejects late saves even when a stale page still looks editable.
Mutations are keyed by version/viewer/tournament/match and never automatically
retried; RSC refresh and viewer-scoped tournament invalidation update affected reads.
Existing session-keyed QueryClient/toast providers and mismatch guards are retained.
Saved-with-refresh-warning remains a successful write, not a failed-save retry.

Server tests cover guarded writes, scoped counts, rollback, access, kickoff and
privacy boundaries. No new UI/client/regression-probe test suites are introduced;
browser/session transitions, visual/accessibility and remote multi-connection
behavior remain unverified. No schema migration, persistent database operation,
new dependency or deployment is part of Stage 7.

## Migration workflow

Stage 5 adds `0002_tournament_invitations`. Its generated tournament rebuild was
replaced, before first application, with the reviewed additive column/check under
[ADR-018](docs/adr/ADR-018.md). It does not drop existing tables, disable foreign
keys, or replace existing indexes. Migration tests cover fresh installation and
legacy/0001 upgrades. Authorized read-only preparation on 2026-12-26 found the local
ledger already through 0002. Production's current state was not checked because
Turso CLI requires login; its last verified adoption state is documented below.
Neither target received Stage 6 writes. Do not infer target state or permission
to apply migrations from the checked-in code or isolated tests.

Stage 6 adds `0003_match_start_instants`, reviewed before first application under
[ADR-024](docs/adr/ADR-024.md). It uses additive/libSQL ALTER operations, not a
referenced-table rebuild, FK disable, index replacement or data deletion. It adds
nullable canonical starts, removes zero score defaults, relaxes external-ID
nullability and checks paired nonnegative integer results/valid instants. Invalid
legacy score pairs abort the migration rather than being coerced. Preserve and
review uncertain historical default results; do not silently reclassify 0:0.

**Do not run the new runtime on a target after schema migration alone.** All
matches require an explicit successful data backfill before that target is served:

1. Pause writes, take fresh target-specific backups, verify restoration and reconcile
   schema/ledger, timestamp provenance and result states. The human confirmed legacy
   match times are Bratislava, but unsupported rows still require reconciliation.
2. On a disposable restored copy, use the standard Drizzle migration command, then
   the `createMatchStartBackfill(explicitClient)` factory from
   `src/features/matches/maintenance.ts`. Its `preview()` returns the full source/
   conversion plan; review it privately before calling `apply(plan)`.
3. Apply runs one libSQL write batch with pre-commit SQL assertions, preserving
   match source fields/scores and predictions. Stale/conflicting/incomplete plans,
   unsupported times or assertion/write faults fail without a partial backfill.
   Already matching starts are idempotent. Verify complete coverage, exact converted
   instants/Bratislava round trips, row relationships, foreign keys and integrity.
4. Present rehearsal/recovery evidence and obtain separate approval before doing
   the same selected operation on the original. Unsupported remote batch/PRAGMA
   behavior must stop the operation, never weaken validation. Resume serving only
   after successful complete validation; retain backups and legacy columns.

A transport failure can leave an unknown outcome even when the server committed.
Inspect the target and preview again before retrying; do not assume that an error
means no data changed. SQL assertion/write failures are verified to roll back the
whole batch in the isolated local tests; that is not a network-delivery guarantee.

The maintenance factory does not discover credentials, open a default target,
modify a ledger or run from application startup/reads/actions. The manual
`db:backfill` command below wraps this factory; it never replaces the standard
migration runner or runs automatically. Synthetic local-only tests cover fresh and
legacy/current upgrades, constraint behavior, idempotency, stale plans, DST rejection
and rollback after late writes/collateral trigger faults. Live remote behavior,
real-target rehearsal/backfill and deployment remain separate.

### Manual match-start backfill

`bun run db:backfill --help` describes the explicit operational interface. It does
not load `.env`, use application database settings, create a database, run schema
migrations, take backups, pause writes or grant approval to operate on an original.
Use the target-specific backup/restore, rehearsal and approval sequence above first.
Apply migration `0003` using the standard Drizzle command with its target explicitly
selected; a missing migration is a stop condition, not something backfill repairs.

For example, on an **existing disposable restored copy**, after migration:

```bash
# Create a private directory outside the repository before writing plans.
install -d -m 700 "$HOME/.local/share/predictle/backfill-plans"

# Preview only: no database-row changes. Pick a NEW filename for each preview.
bun run db:backfill preview \
  --database file:/absolute/private/path/restored-copy.db \
  --plan "$HOME/.local/share/predictle/backfill-plans/rehearsal.json"

# Review the JSON privately, then confirm the exact same explicit target.
bun run db:backfill apply \
  --database file:/absolute/private/path/restored-copy.db \
  --plan "$HOME/.local/share/predictle/backfill-plans/rehearsal.json" \
  --confirm-database file:/absolute/private/path/restored-copy.db
```

Plans contain original match fields, their existing canonical starts and proposed
UTC epoch-millisecond starts, together with a version, creation time and canonical
target URL. They are private application data, **not database backups**. They are
created exclusively with permissions `0600`; existing files are never overwritten.
Do not commit, publish or paste plans into logs. Apply rejects a wrong target,
invalid document or non-private file, and the factory rechecks source rows and full
coverage inside the write batch. Reviewing a restored copy's plan does not authorize
or permit applying that file to the original: generate and review a new target-bound
plan after the original's separately approved migration. A repeat apply is idempotent
only while its original source fields still match; a changed source needs a new review.

For Turso, use the same commands with an explicit `libsql://YOUR-DATABASE.turso.io`
or HTTPS database URL, without embedded credentials, query parameters or paths.
Supply `BACKFILL_DATABASE_AUTH_TOKEN` privately through the environment only; do not
place tokens in CLI arguments, plans, committed files or shell history. The command
ignores `DATABASE_URL` and `DATABASE_AUTH_TOKEN`. Verify remote write-batch,
temporary-table and PRAGMA behavior on an authorized disposable remote target before
the production operation. Unsupported behavior must stop the procedure. After any
apply error, verify the target and preview again before retrying: transport failure
can leave a committed operation with an unknown client-visible outcome.

On 2026-12-27, the local `local.db` was verified to already have migration `0003`
but to lack canonical starts for all 18 matches. A fresh private backup was restored
and compared with the source, then the backfill was rehearsed on that copy. After
separate human approval, the original received all 18 canonical starts. Exact UTC/
Bratislava conversions, unchanged legacy match fields, all other table rows
(including both predictions), the unchanged migration ledger, foreign keys and
integrity were verified. Production was not read or changed: Turso CLI login was
unavailable, so its target-specific preparation and approval remain outstanding.

Invitation verification includes guarded SQL write ordering, exact expiry,
reset/retired-revoke rejection, membership/stat preservation, authorization, and
route precedence.
Live Google sign-in return, browser end-to-end/accessibility/visual checks, remote
multi-connection behavior, and real deployment remain unverified; perform those
in a suitable private environment outside the repository before release.

SQL migrations, journal, and snapshots live in `drizzle/` and are versioned together.
Use the existing Drizzle CLI, not schema push or a custom runner:

```bash
# After changing canonical schemas, generate and review the SQL and metadata.
bun run db:generate --name=describe_the_change
bun run db:check
bun run test:migrations

# Only for an intentionally selected new database or an already adopted target.
bun run db:migrate
```

Generation and `db:check` use `drizzle.generate.config.ts`: they do not load
application environment files, require credentials, or connect to a database.
`db:check` checks metadata consistency; the local migration suite also checks source
schema agreement, clean installation, and representative upgrades. Applied SQL,
journal timestamps, and snapshots are immutable; add a new migration for later
changes instead of editing history.

Migration uses `drizzle.config.ts`, loads an optional private `.env` through Node's
built-in loader, respects already supplied environment values, and validates the
explicit database URL/token. There is no implicit default target. **Always verify
the selected target first.** A command name does not authorize persistent changes.

By explicit human choice, `test:migrations` is **local only**: it is excluded from
ordinary `test:integration`, `test`, `check`, CI, and pre-commit. Automated secret
scanning is not adopted. Existing formatting/lint/type/test/build CI checks remain.
Do not use bare `bun test` when intending this separation: it discovers all suites.

The old destructive `db/seed.ts` is unsupported legacy code, not a migration or
fixture tool. Its package shortcut and the schema-push shortcut were removed;
do not run it against existing application data.

### Existing databases: one-time baseline adoption

**Do not run the migration command on a populated, unadopted database.** Initial
table creation will fail, and the standard migrator may create an empty ledger.
It does not automatically verify or adopt existing schemas. Kit 0.31.10 has no
`pull --init`; newer-version instructions do not apply to this installed version.

Before each target's first migration:

1. Identify the target privately and obtain explicit preparation authorization.
   For the real operation, pause application writes until post-migration checks
   pass; otherwise recovery could lose writes made after the backup.
2. Take a current backup and restore it into a disposable database. For Turso,
   verify backup freshness; a plain export can lag. Keep backups private and verify
   the supported recovery procedure before any original is changed.
3. Compare the restored schema with **`0000_baseline.sql`**, not the latest source:
   every table/column/type/nullability/default/primary key, unique index, foreign key
   and cascade policy, view, trigger, and ledger state. Verify counts, integrity,
   relationships, duplicates/orphans, and pending migration applicability. The
   prediction default at this baseline is the fixed literal
   `2026-06-11T18:28:45.867Z`, not the later UTC expression. Unknown differences or
   an existing/unknown ledger require reconciliation and approval, never stamping.
4. **Only after proving this exact baseline and absence of an existing ledger**,
   rehearse the following ledger SQL on the disposable copy using an approved
   SQLite/libSQL SQL client in one connection. Stop on any error and roll back;
   do not continue a partially failed script. This is not general schema repair.

```sql
BEGIN IMMEDIATE;
CREATE TABLE __drizzle_migrations (
    id SERIAL PRIMARY KEY,
    hash text NOT NULL,
    created_at numeric
);
INSERT INTO __drizzle_migrations (hash, created_at)
VALUES (
    '79b3a2232e82316d9f47261de38b6d4356f26712e2f651aa6fd54722c81fcc7e',
    1797887746808
);
COMMIT;
```

5. On that copy, run standard migrations and verify counts, exact existing values,
   constraints, relationships, and application compatibility. The default correction
   uses libSQL's `ALTER COLUMN`; any generated index replacement is transactional.
   A different future migration may rebuild tables and needs its own review.
6. Present the rehearsal and recovery evidence for **separate human approval**
   before adopting/migrating the original. Recheck the target and current backup,
   repeat only the approved operation, verify it, and then resume writes. Do not
   blindly restore over later writes if recovery becomes necessary.

The baseline hash/timestamp above are frozen and tested against the committed
initial migration. Never calculate an arbitrary replacement to force adoption.
On 2026-12-22, the existing local and production Turso databases were adopted and
migrated through `0001_prediction_created_at` after target-specific backup/restore,
rehearsal, and human approval. Production reconciliation added the missing match
tournament foreign key and unique participant/slug indexes and aligned the legacy
prediction default before adoption. All existing values were preserved; integrity,
schema equivalence, and migration ledgers were verified before writes resumed.
Recovery backups are stored privately outside the repository. Other existing,
unadopted targets still require the procedure above. Application deployment is a
separate operation.
