# BET-003 design: Reusable Drizzle migrations and server configuration

## Scope and approval basis

Implement [BET-003](BET-003.md), not later roadmap stages. The human confirmed the
scope after clarification: reusable migrations, local migration verification only,
validated environment configuration, isolated verification builds, and insertion-time
UTC prediction creation defaults. No new dependency/action, scanner, CI migration
check, persistent migration, deployment, or remote inspection is authorized.

The repository is project `predictle`, checkout `/home/matus/Projects/predictle`,
repository artifact mode, with BETs in `docs/bets/` and ADRs in `docs/adr/`.
Accepted decisions are [ADR-008](../adr/ADR-008.md),
[ADR-009](../adr/ADR-009.md), and [ADR-010](../adr/ADR-010.md).
The human approved this reviewed design and all three ADRs at Gate 1 on 2026-12-21.

## Evidence and preservation boundary

- The working tree began clean on `refactor/third-phase`. Stages 0–2 are accepted.
- No tracked SQL/history was found; `drizzle/` is ignored and contains no files.
  Drizzle ORM 0.45.2 and Kit 0.31.10 are already installed. The installed pull CLI
  has no `--init`; current v1 documentation must not be mistaken for this version.
- Authorized private inspection found `.env` selects `file:local.db`, not a remote
  URL, and has no database token. No remote connection was attempted. The human
  accepted deferring Turso inventory/backup/restore until before its first migration.
- The local backup was restored into a disposable database: eight tables, matching
  schema/counts, integrity OK, zero foreign-key violations. The source file hash
  stayed unchanged. Counts: account 1, matches 18, predictions 2, session 7,
  tournament 3, tournament_participant 19, user 7, verificationToken 0.
- This inventory matches the checked-in table/index/relationship definitions,
  apart from the nondeterministic prediction default. Its stored default literal is
  `2026-06-11T18:28:45.867Z`. No match timestamp provenance is inferred from this.
- Backup credentials/records stay in the human-approved private backup location,
  outside Git, retained until explicit deletion instructions. No fixtures contain
  real rows. Protected originals remain untouched throughout implementation.

## Migration history

Keep the existing `db/schema/` and root layout. Commit `drizzle/` SQL, journal, and
snapshots; remove its ignore entries, not any user files. Use `dialect: 'turso'`
with the installed Drizzle tools for both local libSQL and future Turso targets.

Create an immutable initial migration representing the inspected legacy schema,
including its frozen literal prediction timestamp default. Create a second
migration for the stable UTC expression described below. The final source schema
matches the latest snapshot. Review generated SQL; do not substitute `IF NOT EXISTS`
for reconciliation or rewrite committed migrations after they have been applied.

Use direct standard CLI scripts, with no tooling wrappers:

- `db:generate`: Drizzle Kit generate using a credential-free generation config.
- `db:check`: Drizzle Kit check for migration metadata consistency; this alone is
  not proof that source schema and history agree.
- `db:migrate`: Drizzle Kit migrate using explicitly configured target credentials.
- `test:migrations`: Bun dispatch of the separate isolated migration suite.

Remove `db:push` and misleading `*-local` script names. Generation imports neither
environment files nor the live singleton. The migration config uses Node's built-in
environment-file support, tolerating only a missing `.env`, respecting supplied
environment values, then validates database settings without importing server-only
Next.js code. No `dotenv` dependency or version upgrade is introduced.

The normal migration command can initialize a deliberately selected new database
or apply pending migrations to an adopted one. It must not be run on protected
originals during this task. A populated database without history is not automatically
adopted; its initial create migration should fail rather than silently stamp it.

## One-time adoption of existing databases

Document a repeatable operational procedure in README, not a bespoke migration
runner. With the installed version, existing tables need an explicitly reviewed
baseline ledger record before ordinary migration commands can upgrade them.

Before each legacy target: identify it, quiesce writes for the real operation,
take a current backup, restore it, compare all tables/columns/defaults, indexes,
foreign keys, views/triggers, and migration-ledger state with the immutable baseline.
Check counts, integrity, relationships, and applicability of pending migrations.
Do not treat matching table names or a claimed equal schema as sufficient evidence.

Rehearse on the restored copy: after proving it matches the baseline, create the
installed migrator's ledger and record the exact initial SQL hash and journal
timestamp, then run standard migrations. Include the frozen ledger metadata and
reviewable SQL instructions in README once generated. A different schema or unknown
ledger requires reconciliation and approval, not automatic stamping. This procedure
does not recreate populated tables or skip pending migrations.

Test this known-baseline adoption/upgrade using synthetic records, independently
of the private backup. A future real target requires explicit human approval after
its own rehearsal; neither original receives ledger writes in Stage 3. Persistent
table rebuilds or destructive operations need separate explicit authorization.

## Stable prediction timestamp default

Replace the schema-load-time `new Date().toISOString()` SQL default with SQLite's
stable expression `strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`, wrapped appropriately for
a default expression. Keep ISO UTC text with milliseconds; preserve every existing
`createdAt` value and all prediction keys, constraints, and relationships.

SQLite may require rebuilding `predictions` to change this default. Review the
generated copy/rebuild SQL and foreign-key behavior; prove data preservation on
isolated databases, including related users/matches and existing timestamp strings.
No such rebuild is run on protected databases. Match date/time conversion, DST,
result representation, and historical provenance remain Stage 6.

## Configuration and live boundaries

Introduce connection-free Zod parsers and named types under the current
`lib/server/` area, plus a server-only accessor module. This is focused shared
infrastructure, not the Stage 4 source-folder migration. The parsers accept explicit
environment/context input and never connect, read files, or mutate environment.

Validate at the relevant capability boundary rather than requiring every setting
for generation or a database-only operation:

- Database: require an explicit URL. Development accepts a nonempty local `file:`
  target without a token, or a secure remote target with a token. Production runtime
  requires `libsql:`/HTTPS, with no insecure TLS override, URL-embedded credentials,
  or missing token. Reject unsupported schemes and memory runtime targets.
- Verification build: permit only the explicit memory URL used by the secret-free
  CI/disposable build, during Next's production-build phase, with no database token.
  This exception is not available during production runtime; arbitrary local files
  are not accepted as production build verification databases.
- Auth: validate nonblank Google client credentials and a nonblank session secret
  before configuring Auth.js. Validate optional `NEXTAUTH_URL` when supplied.
  Keep the existing Google provider, adapter, and database session strategy.
- Cron: centrally validate the optional secret when requested, preserving Stage 2's
  fail-closed missing/blank behavior and safe 503 response. Missing cron credentials
  must never permit scoring; they need not block unrelated generation/build work.
- Do not require deprecated SportsDB settings or change provider behavior now.

Errors identify invalid variable names only; never stringify Zod issues containing
inputs, URLs, credentials, or raw downstream errors. Add explicit server-only
markers to live auth/scoring/user adapters where needed, while retaining pure
repository factories and operations required by ADR-007. Correct a live-barrel type
import if needed; avoid unrelated refactoring. The dangerous seed file is not run
or redesigned; remove its package shortcut that depends on undeclared `tsx`, and
document it as unsupported legacy code requiring separate safety work.

Use `.env.example` and a narrow ignore exception for it. Explain local file versus
remote URL/token settings, auth, optional URL, cron, and secret-free verification.
Do not modify the real `.env` or supply production configuration to CI.

## Tests and CI exclusion

Retain ADR-003's existing independent in-memory guards, import bans, and ordinary
source-schema fixtures. They must not be converted to migration-backed fixtures:
that would indirectly execute migrations in CI against the human's instruction.

Place the new suite in `tests/integration/migrations/`. Add an explicit supported
Bun `--path-ignore-patterns` exclusion to the ordinary integration script, and a
separate `test:migrations` command selecting that directory without that exclusion.
Do not add it to `test`, `check`, CI, or pre-commit. Demonstrate both discovery paths.
Keep test helpers/probes under `tests/support/` and unit tests under
`tests/unit/`; named types remain in their owning `*.types.ts` files.

The migration suite uses real committed SQL via Drizzle's migrator and existing
guarded `:memory:` clients. Prove:

- Full empty installation and schema/index/default/relationship equivalence.
- Initial legacy baseline with representative synthetic auth, users, tournaments,
  participants, matches, predictions, and sessions, followed by the remaining history.
- Known-baseline ledger adoption with the immutable initial hash/timestamp and
  preservation of counts, identities, foreign keys, and existing timestamp values.
- Rerunning migrations does not repeat changes or duplicate ledger rows.
- New prediction insertion uses the current UTC default; fixed historical values
  survive the upgrade. Bound clock assertions around database execution rather than
  expecting a hardcoded wall-clock value or changing production clock behavior.
- Unique/foreign-key rejection and real transactional-batch rollback on failed
  related writes. Do not claim coverage of file/remote interactive transactions.
- Latest source schema has no SQL delta from the committed latest snapshot, and
  repeated source snapshot generation is deterministic.

Unit tests exercise configuration successes/failures, deployment/build separation,
irrelevant optional settings, and safe error messages using dummy values. Extend
guard/import checks as necessary without permitting file/network test connections.
If the real migrator cannot work safely with the guarded memory client, stop and
return to design instead of silently weakening the harness or using protected files.

## Verification, documentation, and completion

Run formatting, lint, report-only Knip, types, ordinary unit/integration tests,
`db:check`, and the separately invoked local migration suite. Inspect diagnostics.
Run a build in a secret-free disposable source copy using dummy auth and memory
configuration. Do not copy `.env`, `local.db`, backups, or `.git` into it. CI retains
its existing non-migration checks; no migration/secret check or new action is added.

Update README with future migration workflow, one-time adoption limitations, commands,
configuration, and safety requirements. Update roadmap/AGENTS current-state and
verification wording to record the explicit human exceptions: migration verification
is local only and secret scanning is not adopted. Do not modify accepted ADRs.
Keep findings, verification, omissions, and approvals in the conversation.

Browser/live OAuth, remote/file-backed migration behavior, remote backup/recovery,
and production deployment are not verified here. No new browser tooling is approved.
Obtain independent implementation review and Human Gate 2 before marking completion,
then stop without starting Stage 4. Substantive changes require renewed design review
and Gate 1 approval.
