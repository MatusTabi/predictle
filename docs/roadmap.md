# Predictle refactoring roadmap

## Purpose and execution

Bring the existing application into alignment with [AGENTS.md](../AGENTS.md)
through small, working increments. That document owns the product and technical
rules; this roadmap defines the implementation order and completion criteria.

This is a plan, not evidence that any stage has been implemented. It includes
both structural refactoring and missing product behavior. Creating the roadmap
does not authorize dependency installation, database changes, or deployment.

- Execute one stage at a time, in the order below. Split a stage into smaller
  changes when needed; avoid a whole-application rewrite.
- Before starting a stage, recheck the code, clarify its open decisions with the
  human one question at a time, and agree on its scope.
- Follow the applicable development pipeline for substantial implementation:
  scope assessment, clarification, BET when warranted, design and ADR review,
  human approval, implementation, verification, review, and completion approval.
  Store any required BETs in `docs/bets/` and ADRs in `docs/adr/`. Keep review
  findings, command results, and approval evidence in the conversation.
- Obtain approval for each new dependency or third-party CI action separately,
  including its purpose and alternatives. A tool appearing here is not package
  installation approval.
- Preserve existing data and usable routes throughout the migration. Separate
  mechanical moves and formatting from behavioral changes where possible.
- Mark a stage complete only after its criteria are verified and the human
  accepts completion. Then stop before starting the next stage.

## Progress

**Stage 0** is complete with human acceptance. Baseline checks, source workflow
mapping, and the preservation plan were agreed there. Local database inspection
and restore rehearsal were subsequently verified in authorized Stage 3 preparation;
remote inspection/recovery remain deferred. Evidence remains in the conversation.
**Stages 1–3** are complete with human acceptance. Stage 3 was accepted on
2026-12-21 after implementation verification and final Critic approval, under
accepted ADR-008/009/010. The human confirmed Stage 4 completion before authorizing
Stage 5. Stage 5 is complete under BET-005 and accepted ADR-015/016/017/018.
Review findings, verification evidence, and human acceptance remain in the
conversation. Stage 6 is **Complete** under BET-007 and accepted ADR-022–026,
with independent implementation approval and explicit Human Gate 2 acceptance
on 2026-12-26. Persistent migration/backfill, deployment and live verification
still require separate authorization. Stage 7 is **In progress** under BET-008
and accepted ADR-027–029; implementation review and Human Gate 2 remain pending.
Stages 8–10 are **Not started**.

| Stage | Outcome                                                        | Status      |
| ----- | -------------------------------------------------------------- | ----------- |
| 0     | Known baseline and data-preservation plan                      | Complete    |
| 1     | Bun tooling and a minimal test safety net                      | Complete    |
| 2     | Critical server-side access and privacy rules                  | Complete    |
| 3     | Reproducible migrations and validated configuration            | Complete    |
| 4     | First complete vertical slice and versioned internal interface | Complete    |
| 5     | Tournament settings, open joining, and invite links            | Complete    |
| 6     | Manual match management and unambiguous time handling          | Complete    |
| 7     | Reliable prediction workflow                                   | In progress |
| 8     | Repeatable scoring and consistent leaderboards                 | Not started |
| 9     | Remaining UI and user-facing slice migration                   | Not started |
| 10    | Legacy cleanup and release verification                        | Not started |

## Initial inspection

These observations explain the order. Revalidate them before implementation;
they are a starting snapshot, not permanent descriptions of the application.

| Observation                                                                                       | Evidence                                                      |
| ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Tooling uses npm, ESLint, and Prettier; CI runs lint only; no test scripts are defined.           | `package.json`, `.github/workflows/ci.yml`                    |
| Migration output is ignored by Git, and no migration history was found in tracked files.          | `.gitignore`, `drizzle.config.ts`                             |
| Match mutation actions check sign-in but not tournament participation.                            | `backend/matches/action.ts`                                   |
| Reading all tournament predictions does not apply the match-start visibility rule.                | `backend/matches/service.ts`, `backend/matches/repository.ts` |
| Prediction submission uses a timezone-naive start date and separate prediction/statistics writes. | `backend/predictions/service.ts`                              |
| The cron authorization check is skipped when its secret is absent.                                | `app/api/cron/score/route.ts`                                 |
| Match storage has separate date/time fields and a required external ID despite manual entry.      | `db/schema/match.ts`                                          |

## Stage 0 — Baseline and preservation

**Depends on:** nothing. **Type:** discovery and verification.

### Scope

- [x] Run the existing lint, TypeScript check, and production build using the
      currently available tooling. Report existing failures and configuration gaps.
- [x] Map sign-in, tournament creation/joining, match management, prediction
      submission, result entry, and leaderboard display through their current callers.
- [x] Identify the databases to protect without exposing credentials or modifying
      their data: `local.db` and the human's remote Turso database. Stage 3 corrected
      the initial assumption about `.env`: it currently selects the local file.
- [x] Agree on backup/restore verification and explicitly defer protected schema
      inspection and stored-row timestamp provenance checks to migration preparation.

### Agreed preservation plan

- Leave `local.db` and the remote database untouched until migration work is
  explicitly authorized. Stage 0 does not authorize further access to either.
- Before migrating a target database, back it up and restore the backup into a
  disposable database. Verify schema, record counts, integrity, and relationships
  on the restored copy before changing persistent data.
- During authorized migration preparation, compare the target schema with the
  checked-in schema and resolve differences. Confirm imported versus manually
  entered match timestamp provenance and timezone semantics before planning
  conversion; external-ID shapes alone are not sufficient evidence.
- The deployed schema, actual stored-row timestamp provenance, and restore
  rehearsal remain unverified. These are migration prerequisites, not completed
  Stage 0 checks or permission to access the remote database.

**Complete when:** current behavior and failures are understood, data-preservation
requirements are confirmed, and later stages have a usable regression baseline.
Keep the evidence in the conversation; do not generate a separate audit report.

## Stage 1 — Tooling and the test safety net

**Depends on:** Stage 0. **Type:** infrastructure refactoring.

### Scope

- [x] Migrate package management and package-script dispatch to Bun with a single
      Bun lockfile; preserve tools' standard CLIs and runtimes.
- [x] Keep Prettier and ESLint and introduce fast Husky checks. Preserve the existing
      Next.js/React lint coverage and align formatting checks locally and in CI.
- [x] Add Knip for report-only unused-code/dependency analysis locally and in CI,
      outside the fast pre-commit hook. Review findings without broad legacy cleanup.
- [x] Establish Bun unit-test discovery and an isolated disposable libSQL
      integration-test setup with deterministic fixtures and a controllable clock.
- [x] Add initial tests for the agreed scoring rules and prediction time rules.
      Distinguish intended behavior tests from characterization of legacy behavior.
- [x] Align CI with the available formatting, lint, type, unit-test, integration,
      and build commands. Add later migration checks as Stage 3 makes them possible.

**Complete when:** another checkout can reproduce installation and the available
checks, CI runs the same commands, and tests cannot touch the persistent database.
Keep bulk formatting separate from behavioral edits. This stage is a minimal
safety net, not a prerequisite to exhaustively test every legacy file.

## Stage 2 — Critical server-side rules

**Depends on:** Stage 1. **Type:** correctness and defensive fixes.

### Scope

- [x] Validate action inputs with Zod and derive identity from the server session.
- [x] Require tournament participation for match management, result entry,
      prediction submission, and participant-only data. Check that referenced
      records belong to the requested tournament.
- [x] Enforce prediction visibility before serialization, including Server
      Component props, action responses, and any client cache input.
- [x] Enforce the start-time cutoff using an explicit clock and a deliberate
      interpretation of legacy timestamps. Resolve ambiguity rather than relying on
      the server machine's default zone; the storage migration belongs to Stage 6.
- [x] Make deployed cron authorization fail closed and return non-sensitive errors.
- [x] Disable or protect the deprecated SportsDB sync entry point until its
      removal; it must not remain an unguarded mutation path.

The interim policy interprets existing date/time values as Europe/Bratislava; this
does not verify historical timestamp provenance. Specialized DST handling and
single-instant UTC storage remain in Stage 6 and must precede deployment.

**Complete when:** tests cover signed-out users, signed-in nonparticipants,
cross-tournament IDs, invalid inputs, hidden predictions before kickoff, and the
exact kickoff boundary. Apply these fixes in the current structure rather than
waiting for folder migration. Do not invent invite behavior before Stage 5.

## Stage 3 — Migration history and server configuration

**Depends on:** Stage 2 and explicit authorization for migration preparation under
the Stage 0 preservation plan. **Type:** infrastructure refactoring and
data-integrity work. See [BET-003](bets/BET-003.md) and its
[approved design](bets/BET-003-design.md) for the confirmed scope.

The human authorized local backup/restore verification and then deferred Turso
inspection/recovery until before its first real migration. The inspected `.env`
selects `local.db`, not a remote target. Local backup and isolated restore succeeded;
neither original receives migrations or ledger adoption in this stage. Claimed
remote schema equality is not verified evidence. Migration checks are local only,
outside CI and ordinary test/check scripts; the human declined automated secret
checks. These are explicit exceptions to the original roadmap scope.

### Scope

- [x] Complete authorized local schema inventory and backup/restore verification.
      Turso preparation is explicitly deferred until before its first persistent
      migration, following the Stage 0 preservation plan.
- [x] Establish a reviewed, version-controlled baseline matching the verified local
      schema. Require target-specific reconciliation before future remote adoption;
      never blindly create populated tables or stamp an unknown schema.
- [x] Track migration files and metadata; remove persistent `db:push` workflows
      from the normal development/deployment path.
- [x] Add isolated local-only checks for empty-database installation and upgrades with
      representative existing records. Test constraints and rollback on write failure.
- [x] Centralize Zod-validated server configuration and server-only database access.
      Support the agreed local test setup without weakening deployed configuration.
- [x] Add a secret-free `.env.example`, allowing that specific file through the
      existing environment-file ignore rule. Automated secret checks are excluded
      by the human's explicit decision.

**Complete when:** migration history reproduces the schema, upgrades preserve
fixtures, invalid configuration fails safely, and no test needs production
credentials. Stop for explicit approval before any destructive migration.

## Stage 4 — First vertical slice and internal interface v1

**Depends on:** Stage 3. **Type:** structural refactoring.
See [BET-004](bets/BET-004.md) and its
[approved design](bets/BET-004-design.md). The implementation includes existing
open/idempotent joining without creator enrollment, not Stage 5 policy changes.

### Scope

- [x] Use core tournament creation/list/detail behavior as the pilot slice under
      `src/features/tournaments/`, moving its UI, rules, persistence, and types.
      Keep its unit tests in `tests/unit/tournaments/` and update their imports
      alongside the source migration. Do not add invite behavior in the same change.
- [x] Define a small feature interface and explicitly version client-server
      contracts and Server Actions as `v1`. Keep business rules and storage code
      independent of contract versions; do not create HTTP endpoints.
- [x] Separate client-safe contracts from server implementation. Replace direct
      cross-feature internal imports with explicit feature interfaces.
- [x] Move routing/layout composition to `src/app` in a controlled change,
      preserving URLs and Auth.js/cron routes. Avoid simultaneous active root and
      `src` App Router trees. Update aliases and build configuration as necessary.
- [x] Introduce only the shared UI and server infrastructure needed by the pilot.
      Keep remaining legacy code working through temporary, explicit bridges.
- [x] Convert the pilot's interactive forms to React Hook Form and Zod after
      dependency approval; use this as the pattern for subsequent slices.

**Complete when:** the pilot works through its versioned interface, routes and
Google sign-in still work, and tests exercise the slice without importing its
private internals from other features. No speculative framework or blanket folder
scaffolding is required. Later breaking contracts require a new version and
migration of their callers, not versioning every internal helper.

## Stage 5 — Tournament access and invitations

**Depends on:** Stage 4. **Type:** missing product behavior.

See [BET-005](bets/BET-005.md) and its [approved design](bets/BET-005-design.md).
The human confirmed equal participant management, existing-open/new-invite-only
defaults, creator enrollment, one reusable one-hour link, revocation/rotation and
mode-change invalidation, private discovery, and explicit authenticated joining.
Code/migrations are prepared; real database changes and deployment are separate.

### Scope

- [x] Add tournament joining settings and invite persistence through migrations.
- [x] Implement open joining and server-validated invite-link joining, preserving
      existing participation and preventing duplicate participant records.
- [x] Add settings, invite sharing, and joining UI using the versioned contracts.
- [x] Apply the selected policy to every joining path, including legacy callers.

Implementation is complete. Live browser/Google OAuth, visual/accessibility, and
remote multi-connection
verification remain unclaimed; isolated production-code tests are not those checks.

**Complete when:** both joining modes work end to end; invalid or revoked links
are rejected according to the agreed policy; changing modes cannot be bypassed
through an older action. Existing participants and tournament records survive
the upgrade.

## Stage 6 — Matches and time

**Depends on:** Stage 5. **Type:** slice migration and data-model correction.

See [BET-007](bets/BET-007.md) and its [approved design](bets/BET-007-design.md).
The human confirmed Bratislava timestamp provenance, a server-enforced four-hour
delay followed by one-time manual final-result submission, no result corrections
or rescheduling, and rejection of nonexistent/ambiguous inputs without special DST
controls. Schema/data changes are verified only on synthetic disposable targets;
real database migration/backfill and deployment require separate authorization.

### Scope

- [x] Move manual match creation, reads, result entry, forms, and persistence into
      `src/features/matches/` with versioned client-server contracts.
- [x] Replace ambiguous date/time interpretation with unambiguous start instants
      and consistent `Europe/Bratislava` presentation. Reuse the server policy
      established in Stage 2 rather than adding a second deadline implementation.
- [x] Confirm timestamp provenance under the Stage 0 preservation plan before
      planning conversion, including daylight saving gaps/overlaps. Prefer additive
      migration, backfill, and validation before removing legacy fields; seek approval
      for destructive steps.
- [x] Clearly distinguish an unrecorded result from a valid `0:0` result in the
      schema, queries, UI, and scoring eligibility.
- [x] Trace and remove SportsDB callers, adapter code, configuration requirements,
      and obsolete external-ID requirements without dropping historical matches.

**Complete when:** authorized participants can manage matches manually, displayed
times and server deadlines agree across machine time zones, and tested upgrades
preserve match/prediction relationships. Resolve result-entry eligibility and
match-rescheduling rules before implementing behavior not covered by AGENTS.md.

## Stage 7 — Predictions

**Depends on:** Stage 6. **Type:** slice migration and transactional correctness.

See [BET-008](bets/BET-008.md) and its [approved design](bets/BET-008-design.md).
The human confirmed manual refresh, no special cross-tab conflict handling, no
new dependencies or persistent database work, and the current server-only testing
policy. Scoring and unfinished side panels remain outside this increment.

### Scope

- [ ] Move prediction UI, forms, versioned actions, rules, and persistence into
      `src/features/predictions/`.
- [ ] Use React Hook Form with Zod field feedback and authoritative server checks.
- [ ] Make prediction writes and associated participant statistics atomic. Handle
      concurrent first submissions, retries, and edits without duplicate predictions
      or inflated counts.
- [ ] Recheck deadlines and visibility against the new timestamp representation;
      test immediately before, exactly at, and after kickoff.
- [ ] Scope TanStack Query keys by user and tournament, refresh affected reads,
      and ensure session changes cannot reuse another user's private cached data.

**Complete when:** prediction creation and editing work before kickoff, are
rejected at/after kickoff, and preserve consistent counts under retries and
concurrency. Client updates respect the no-`useEffect` rule; any timer library
requires separate approval.

## Stage 8 — Scoring and leaderboards

**Depends on:** Stage 7. **Type:** slice migration and consistency work.

### Scope

- [ ] Extract pure scoring calculations and migrate scoring and leaderboard
      behavior into their owning slices with explicit interfaces.
- [ ] Preserve the agreed non-stacking 3/1/0 awards and test wins, losses, draws,
      exact scores, unrecorded results, and participants without predictions.
- [ ] Make recalculation repeatable and safe after corrected results and repeated
      or concurrent triggers. Update derived statistics consistently.
- [ ] Agree on when recalculation runs after result entry and the remaining role
      of the Vercel cron. Resolve leaderboard tie behavior before changing ranking.
- [ ] Refresh affected leaderboard reads without leaking data between tournaments.

**Complete when:** leaderboards match source predictions/results, rerunning
scoring does not add points twice, corrected results produce corrected standings,
and the protected cron uses the same scoring implementation.

## Stage 9 — Remaining UI and user-facing slices

**Depends on:** Stage 8. **Type:** structural and UX refactoring.

### Scope

- [ ] Move remaining profile/user behavior into its owning slice while preserving
      Auth.js account and session relationships.
- [ ] Finish relocating feature UI and genuinely shared shell/primitives. Keep
      pages thin and default to Server Components; retain TanStack Query only where
      interactive client data justifies it.
- [ ] Complete form migration and loading, empty, failed, and stale states. Replace
      misleading placeholder content with real data or a clearly labeled empty state.
- [ ] Verify keyboard use, focus, form labels, mobile layout, contrast, dark mode,
      and reduced-motion behavior across the principal workflows.

**Complete when:** active UI uses the intended feature interfaces and shared
primitives, remaining client boundaries are justified, and critical user journeys
work on desktop and mobile without custom `useEffect` usage.

## Stage 10 — Cleanup and release verification

**Depends on:** Stage 9. **Type:** cleanup and operational verification.

### Scope

- [ ] Remove temporary bridges and obsolete root-level application folders only
      after verifying that active callers have migrated. Preserve unrelated work and
      use call/import analysis rather than treating dead-code flags as proof.
- [ ] Remove superseded contracts only after migrating their callers; finish
      `*.types.ts` naming and verify that imports respect feature interfaces.
- [ ] Complete CI coverage for formatting, lint, types, non-migration
      unit/integration tests, and production build. Keep empty/upgrade migration
      verification local only and omit automated secret checks, per the human's
      Stage 3 decision, unless separately reauthorized.
- [ ] Update README setup/deployment guidance and AGENTS.md's current-state section
      to reflect the actual implementation rather than the original snapshot.
- [ ] Verify clean installation and the full journey: Google sign-in, tournament
      creation, open/invite joining, manual match creation, prediction, kickoff
      visibility, result entry/correction, and leaderboard recalculation.
- [ ] Rehearse migration and restore against disposable data before approving any
      real deployment. State which browser journeys were manual versus automated;
      request approval before adding browser-test dependencies.

**Complete when:** all required checks pass, migration and restore verification is
documented in the conversation, legacy paths are no longer used, and the human
approves the release scope. Do not deploy merely because this stage is checked.
