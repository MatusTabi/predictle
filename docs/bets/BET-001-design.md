# BET-001 design: Stage 1 tooling and test safety net

## Confirmed scope and approvals

Implement [BET-001](BET-001.md) and roadmap Stage 1 only. The human confirmed the
bounded scope, minimal behavior-preserving rule extractions, separate formatting,
and isolated fixtures. The subsequent human decision keeps ESLint and Prettier for
code linting and formatting, replacing the proposed Oxlint/Oxfmt migration, and adds
Knip for report-only unused-code/dependency analysis locally and in CI, outside the
fast hook. Knip, Husky, @types/bun, and a commit-pinned oven-sh/setup-bun@v2 action are
approved. No other dependency or action is approved. The revised design and all
four ADRs received Critic approval and explicit Human Gate 1 approval before
implementation on 2026-12-20; those ADRs are Accepted.

## Baseline and preservation

- Checkout: `/home/matus/Projects/predictle`; artifact storage: repository mode.
- Only pre-existing work is the Stage 0 progress/preservation edit in
  `docs/roadmap.md`; preserve it.
- Bun 1.5.0 is available. Existing ESLint passes with four warnings: three unused
  imports in `backend/leaderboard/repository.ts`, and React Compiler's
  incompatible-library warning for TanStack Table. TypeScript passes.
- Neither `.env` nor protected database contents have been read for Stage 1.
  No database access, migration, restore rehearsal, deployment, provider change,
  application-wide folder migration, or Stage 2 security fixes are authorized.

## Toolchain and staged checks

Follow [ADR-001](../adr/ADR-001.md). Pin the available Bun release and reviewed
exact tool versions; seed bun.lock from the npm lock graph before adding tools.
Review resolution differences and retain existing runtime versions. Delete
package-lock.json only after the Bun lock is verified. Frozen installation is the
normal contributor and CI path. Retain the existing Prettier version and preferences:
four-space indentation, semicolons, single quotes, trailing commas, and the existing
80-column default. Add no import/class reordering. Keep generated output and
protected/ignored files out of formatting and preserve the existing roadmap edits.
Perform formatting as a separate patch before any runtime rule extraction.

Expose format/check, lint, knip, typecheck, unit, integration, combined test, and check
commands; keep dev/build/start compatible with Next.js. Replace npx invocations
with installed binaries under Bun, without executing database scripts. Keep the
seed command's explicit environment-file behavior, not automatic loading in tests.

The human clarified that Bun is package management/script dispatch and the test
runner, not a forced runtime for every tool, and explicitly rejected custom tooling
wrappers. Use the standard CLIs directly in package.json: `knip --no-exit-code`,
`eslint`, `prettier`, and `next build`. Keep the staged-file commands directly in
the Husky hook. No scripts/ directory, Node launcher, or custom build wrapper is
part of this scope. CI builds its secret-free checkout with a disposable in-memory
URL and dummy auth settings; local build verification uses a disposable checkout.

The hook reads staged filenames with NUL delimiters and uses xargs -0,
skipping deletions and nonapplicable files. It checks Prettier formatting and ESLint
without writing files or staging anything. For partially staged
checked files, fail clearly before checks; never hide user changes in a stash.
Test empty stages, deletions, spaces in names, partial staging, failures, and index
preservation using disposable Git repositories. Exclude comprehensive type/tests
and builds from the fast hook; run those in CI.

## Lint coverage

Follow [ADR-002](../adr/ADR-002.md). Retain the existing ESLint presets and their
JavaScript/TypeScript, Next, React, hooks/compiler, accessibility, and import rules.
Preserve severity and important options such as Next Image alt text. Keep the
existing warning baseline accepted and visible; avoid broad rule disables or
unrelated policy changes. Scope generated artifacts appropriately without
excluding application sources. Verify the shared ESLint script and staged-file
checks propagate failures. No lint migration inventory or parity framework is
needed because no lint engine or existing rule is being replaced.

## Unused-code and dependency analysis

Follow [ADR-004](../adr/ADR-004.md). Add only the approved Knip development dependency,
not an initializer package, MCP server, or editor extension. Use a static JSON
configuration with Next.js/Bun entry coverage, schema exports,
tests, and intentional standalone seed/migration tooling accounted for. Keep
generated output and dependencies out of project scans. Avoid blanket ignore rules
or marking every source file as an entry merely to suppress unused-code findings.

Run the same report-only Knip command locally and in CI using `--no-exit-code`:
unused-code/dependency findings are visible and non-blocking, but invalid
configuration/internal failures must retain a nonzero exit. Do not mask failures
with `|| true` or blanket continue-on-error. Verify the pinned version's exit
behavior with disposable fixtures. Keep Knip out of the fast pre-commit hook.
No --fix, deletion, or dependency removal is authorized by a finding alone.

Knip plugins can evaluate configuration. Disable its Drizzle plugin and account
for schema/tooling entry paths statically, so it cannot load drizzle.config.ts and
its dotenv side effect. Audit all enabled plugins and their config-loading paths
before running. Node's standard Knip CLI does not auto-load environment files;
do not add a credential-sanitization wrapper. Never execute application
modules, seed scripts, migration commands, or root database configuration. Verify
the command in a secret-free disposable checkout and test that forbidden config
execution fails a sentinel check. Report unresolved analysis limitations honestly.

## Test seams and persistence

Follow [ADR-003](../adr/ADR-003.md). Place pure rule helpers and colocated unit tests
under `backend/scoring/` and `backend/predictions/`, without introducing the future
src layout. Use \*.types.ts for new named types. Adapt the scoring loop to the same
award calculation and preserve exact-score versus correct-outcome statistics.
Keep prediction service timestamp construction unchanged; inject an explicit now
value into the comparison helper, preserving the existing <= rejection boundary.
Do not claim these helper tests exercise authenticated Server Actions.

Place fixture helpers and a controllable clock under `tests/support/`, with actual
driver/ORM/schema tests under `tests/integration/`. Disable Bun automatic dotenv
loading before scripts/test preloads execute. Preload guards reject all client
URLs except the fixed in-memory URL and block imports of the application database
singleton. The fixture API accepts no database URL or auth token. Verify rejection
under hostile inherited environment settings without attempting to open a target.

Generate empty-to-current schema SQL in memory through existing Drizzle Kit APIs
using `db/schema` exports only, not the environment-loading root configuration.
Use deterministic row fixtures and explicit timestamps, avoiding random defaults.
Each fixture owns and closes its client, even if initialization or a test fails.
Assert foreign keys, uniqueness, rollback, and isolation between independent
clients. Schema defaults that currently evaluate wall time are legacy behavior;
do not change them or treat this harness as reproducible migration history.

Unit coverage includes home/away wins, draws, exact scores including 0:0, correct
outcomes with different scores, wrong outcomes, non-stacking points/statistics,
and immediately before/at/after kickoff with explicit offsets. Exercise controlled
clock advancement without sleeping. Keep intended policy assertions separate from
characterization of unchanged legacy behavior.

## CI and verification

Keep existing checkout/Node actions and use the separately approved setup-bun
action at a reviewed commit. Pin Bun consistently. CI runs frozen installation,
Prettier formatting, ESLint, report-only Knip, strict type checking, discovered unit tests,
discovered integration/tooling tests, and a production build. Later migration and
secret-scanner gates remain for Stage 3 and subsequent work; do not imply they exist.

Verify a fresh secret-free disposable checkout with no copied `.env` or databases,
and inspect install lifecycle effects. Build using dummy OAuth/session settings
and disposable data only; never let the inherited environment select a database.
If the build needs network fonts, report network restrictions without changing
the product's typography. Preserve the deployed Node runtime and existing routes.

Report commands, discovered test counts, baseline warnings, install/lock review,
preserved lint coverage, visible Knip findings, formatting versus semantic diffs, and any failures in
the conversation. No browser framework is added: browser/auth end-to-end testing
is deferred because this stage changes tooling and pure seams rather than user
workflows. Unit and integration verification remain required. Independent Critic
review precedes Human Gate 2; only explicit completion approval marks the roadmap
stage complete, after which work stops before Stage 2.
