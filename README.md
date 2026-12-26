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

All tests live under `tests/`: feature-grouped unit tests in `tests/unit/`,
integration/tooling tests in `tests/integration/`, and fixtures/isolated probes in
`tests/support/`. Package scripts run each level explicitly; the integration suite
runs the action-adapter probe in a separate process to isolate its module mocks.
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
visibility, or migration safety. Stage 2 adds production-operation and adapter tests
for access, pre-serialization privacy, and ordinary Bratislava kickoff boundaries.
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
reject transitive client-to-server imports. Static UI markup and submission-workflow
tests supplement server/persistence checks; they are not browser interaction tests.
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

The legacy match and prediction owners expose narrow v1 feedback contracts/actions
for active UI callers, without moving those slices or changing business rules.
Match creation/result forms use React Hook Form/Zod. Old redirecting match actions
and the old prediction action retain their compatibility contracts. New UI/browser
tests were explicitly waived for this increment; existing probes remain, while
server-adapter tests cover guarded writes and post-commit failures with disposable data.

Temporary compatibility bridges retain one canonical implementation:

| Legacy surface                                   | Canonical owner                      | Remaining consumers / removal point                                                                     |
| ------------------------------------------------ | ------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| `db/schema/tournament*.ts`                       | `src/features/tournaments/schema.ts` | Legacy match/scoring/membership queries and shared schema aggregation; replace as their owners migrate. |
| `db/index.ts`, `db/database.types.ts`            | `src/shared/server/database*`        | Legacy backend and Auth.js; keep live imports server-only.                                              |
| `lib/server/*`                                   | `src/shared/server/config*`          | Legacy auth/cron and Drizzle CLI; pure parsing remains connection-free.                                 |
| `backend/access/validation.ts`                   | `src/shared/validation.ts`           | Unmigrated backend rules; migrate imports with each slice.                                              |
| `components/ui/button.tsx`, `lib/utils.ts`       | `src/shared/ui/`                     | Legacy UI; migrate consumers incrementally.                                                             |
| `backend/matches/start-time.ts` formatter export | `src/shared/time.ts`                 | Legacy match/prediction time presentation; match deadline behavior is unchanged.                        |

Remove these facades only after migrating callers and checking import/call graphs
in Stage 10. The obsolete unversioned tournament actions are removed; new callers
must use v2. `@/features/*` and `@/shared/*` point into `src`; `@/*` retains its root
meaning for legacy consumers. The complete root `app` tree is no longer active.

If an existing checkout has stale Next-generated types pointing at `app/`, preserve
or clear only generated `.next/types` and `.next/dev/types`, then regenerate them
through the normal Next tooling with deliberately selected safe configuration.
A clean checkout and the isolated production build do not have this stale cache.

## Migration workflow

Stage 5 adds `0002_tournament_invitations`. Its generated tournament rebuild was
replaced, before first application, with the reviewed additive column/check under
[ADR-018](docs/adr/ADR-018.md). It does not drop existing tables, disable foreign
keys, or replace existing indexes. Migration tests cover fresh installation and
legacy/0001 upgrades; the protected local/production databases are still at the
previous verified state until separately authorized migration. Do not apply 0002
merely because its code and isolated tests exist.

Invitation verification includes guarded SQL write ordering, exact expiry,
reset/retired-revoke rejection, membership/stat preservation, action/session boundaries,
fixed sign-in return paths, route precedence, static markup, and clipboard fallback.
Live Google sign-in return, browser end-to-end/accessibility/visual checks, remote
multi-connection behavior, and real deployment remain unverified; perform those
in a suitable private environment before release. Static markup is not a browser test.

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
