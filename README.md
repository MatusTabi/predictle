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

`bun run check` runs all checks except the build. `bun run format` applies Prettier.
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
owns a new in-memory libSQL client, uses source-schema DDL and deterministic rows,
and closes the client. Never use application credentials or databases in tests.

The initial rollback test uses a real Drizzle transactional batch. The installed
libSQL driver's interactive transaction API detaches its connection, so ordinary
`:memory:` clients do not retain their schema across that API. File-backed
interactive transactions and migration upgrades remain for later roadmap stages.
The initial pure scoring/deadline tests alone are not proof of action authorization,
visibility, or migration safety. Stage 2 adds production-operation and adapter tests
for access, pre-serialization privacy, and ordinary Bratislava kickoff boundaries.
Live OAuth/browser transitions, DST disambiguation, and migration safety remain
outside this test coverage.

CI builds its secret-free checkout with an in-memory database URL and dummy auth
settings. For local verification, use a disposable checkout without local environment
files or databases, and the same dummy settings from CI. Do not run verification
against the protected application configuration. The build needs network access for
the existing Google fonts. No deployment occurs.
