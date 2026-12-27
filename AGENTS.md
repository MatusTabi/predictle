# Predictle — agent instructions

## Product

Predictle is a sports prediction application for friendly competition within a
small group. Users create tournaments, join them, predict match scores, and
compare points in leaderboards. Build a clean, minimalist interface with
responsive desktop and mobile layouts, dark mode, and accessible interactions.

- Every signed-in user can create a tournament.
- Tournament settings determine whether joining is open or requires an invite
  link. Enforce the selected joining policy on the server.
- Every participant can manage joining settings and invitations. Creating a new
  tournament automatically enrolls its creator without exclusive privileges.
- Every tournament participant can manage its matches and enter results; these
  capabilities are not restricted to the tournament creator.
- Matches and results are entered manually. TheSportsDB is deprecated; do not
  extend or introduce dependencies on that integration. Discuss any future
  provider before implementing an integration.
- Final results can be submitted only at least four elapsed hours after kickoff.
  Submission closes the match once; result corrections and rescheduling are not
  currently supported. Enforce eligibility and no-overwrite behavior on the server.
- Award 3 points for an exact score; otherwise award 1 point for the correct
  winner or draw, and 0 points for an incorrect outcome. These awards do not stack.
- Predictions can be submitted or edited only before the match starts. Lock them
  exactly at the start instant, using server-side time.
- Participants may see other participants' predictions only once the match has
  started. Enforce this in server reads, not just by hiding values in the UI.

## Approved stack and dependency policy

- Next.js App Router, TypeScript, React, and React Server Components.
- Bun for package management, package-script dispatch, and the default unit-test
  runner. Use tools' standard CLIs directly in package scripts; do not add custom
  wrappers or force Node-based tools onto Bun's runtime.
- libSQL/Turso with Drizzle ORM and Drizzle Kit schema migrations.
- Auth.js with Google sign-in and database-backed sessions; Vercel for deployment.
- Zod for runtime validation; React Hook Form for interactive forms.
- TanStack Query for interactive client-side data and mutations where needed.
- Tailwind CSS, shadcn/ui, and Radix primitives for the interface.
- Prettier for formatting, ESLint for code linting, Knip for unused-code and
  dependency analysis, Husky for Git hooks, and GitHub Actions for CI.

These are architectural choices, not permission to install packages silently.
Ask before adding any dependency, including development dependencies and
dependencies introduced by generated shadcn components. Explain its purpose and
alternatives. When dependencies are installed or package management is migrated,
use Bun and commit its lockfile; avoid competing package-manager lockfiles.

## Architecture: vertical slices

Organize by feature, with explicit boundaries rather than application-wide
controller, service, and repository layers. Vertical slices are the required
organization; they do not prescribe a modular-monolith architecture.

```text
src/
  app/                 # Routing, layouts, and thin page composition
  features/
    tournaments/
    matches/
    predictions/
    leaderboard/
    scoring/
    users/
  shared/
    ui/                # Genuinely shared UI primitives and application shell
    server/            # Database connection and validated server configuration
tests/
  unit/                # Unit tests grouped by owning feature
  integration/         # Cross-feature and cross-boundary integration tests
  support/             # Shared fixtures and isolated test probes
```

- Each slice owns its UI, Server Actions, business rules, queries, persistence
  schema, and domain types. Keep all tests under `tests/`, with each slice's unit
  tests in `tests/unit/<feature>/`; retain this layout when moving application code
  into `src/features/`. Introduce internal folders only when the feature needs
  them. Keep generated migrations in a shared migration history.
- Keep business logic independent of React, Next.js request state, and database
  access so it can be tested directly. Resolve sessions at server boundaries and
  pass explicit user and tournament context into the relevant operations.
- Access another slice through a small, explicit public interface rather than
  importing its internal files. Avoid circular feature dependencies.
- Share infrastructure and genuinely reused primitives, not speculative
  abstractions. Compose features in pages and shared layouts.
- Mark database access, secrets, and upstream integrations as server-only. Keep
  server modules out of client import graphs except for supported Server Action
  references; client-safe contracts must not pull in server implementation code.

## Rendering, internal API, and forms

- Default to Server Components and read data directly through server-side feature
  functions. Add client boundaries only for interactions, forms, theme controls,
  and client-side data updates.
- Use Server Actions for application mutations. TanStack Query may call them for
  interactive client workflows; it does not require HTTP endpoints.
- Version the internal client-server API explicitly as `v1`, `v2`, and so on,
  including Server Actions and their input/output contracts. Keep versioned
  contracts at the feature boundary, separate from reusable business rules and
  persistence implementation. A breaking contract change requires a new version
  and explicit migration of affected callers.
- The internal server API serves this application's client only. Do not create
  HTTP routes or internal HTTP calls to expose the same functionality. Route
  Handlers are reserved for external protocols such as the Auth.js callback and
  the existing Vercel scoring cron. Discuss new exceptions first.
- Validate environment configuration, action inputs, and any future external
  responses with Zod. Treat Server Actions as untrusted entry points: derive user
  identity from the session, check tournament participation and joining policy,
  and verify referenced match and prediction relationships server-side.
- Use React Hook Form for interactive form state and field feedback; server-side
  validation remains authoritative. Return actionable, non-sensitive errors.
- Invalidate or refresh affected reads after mutations, including relevant
  TanStack Query caches. Scope user-specific reads and caches by explicit user
  and tournament IDs. Clear or isolate cached private data when sessions change.
- Do not use `useEffect` in application code or conceal it in custom hooks.
  Prefer Server Components, event handlers, derived state, and approved
  library-provided lifecycle, timer, or polling hooks. Libraries may use effects
  internally. Ask before adding a library; do not substitute render-time side
  effects or uncleaned timers.

## Authentication and access

- Preserve Google sign-in through Auth.js and database-backed sessions.
- Authenticate mutations and enforce their authorization on the server. An
  authenticated user is not automatically a participant in every tournament.
- Validate invite links server-side and enforce invite-only joining independently
  of what navigation or client controls display. Follow ADR-015/016/021 and README's
  invitation policy when changing expiry, reset, invalidation, visibility, or joining.
- Apply prediction visibility rules before serializing server responses or
  rendering client props. Do not send hidden predictions to the browser.
- Keep session handling, OAuth credentials, database tokens, and cron
  authorization server-side. Require valid authorization for deployed cron
  execution; missing configuration must not silently permit unauthenticated runs.

## Persistence and secrets

- Keep schema changes in version-controlled migrations generated and reviewed
  alongside the feature. Test applying migrations to an empty database and
  upgrading an existing schema when applicable. Do not substitute `db:push` for
  migration history on persistent databases.
- Use database constraints for integrity and transactions for related writes,
  including predictions and participant statistics. Keep scoring repeatable
  without double-counting, including when a result is corrected.
- Ask before destructive migrations; preserve existing users, tournaments,
  matches, predictions, and results.
- Validate required environment variables with Zod before their configuration is
  used. Fail clearly when required values are missing or invalid, without
  printing secret values.
- Never put secrets in `NEXT_PUBLIC_*`, client bundles, logs, fixtures, or
  committed environment files. Keep local secret files ignored and maintain a
  secret-free `.env.example` with required variable names and guidance.
- Review staged diffs for exposed credentials and report accidental exposure
  without repeating the value. The human declined automated secret checks;
  do not add a scanner or secret-checking hook/CI step without new approval.

## Time and user experience

- Store instants unambiguously and display application times using
  `Europe/Bratislava`, including daylight-saving changes. Do not depend on the
  browser or server machine's default time zone when interpreting match starts.
- Test prediction deadlines, visibility, and scoring with a controllable clock,
  including the exact start boundary. Treat client countdowns as presentation,
  never as the authority for accepting a prediction.
- Distinguish loading, empty, stale, and failed states. Label sample data and
  unfinished features clearly rather than presenting them as confirmed results.
- Preserve readable contrast, touch-friendly controls, keyboard navigation,
  visible focus, and accessible form labels. Honor reduced-motion preferences.

## TypeScript and code style

- Follow the [Google TypeScript Style Guide](https://google.github.io/styleguide/tsguide.html)
  and keep strict type checking enabled.
- Never use `any`, including explicit annotations, generic arguments, or casts.
  Use specific types or narrow `unknown` with validation and type guards.
- Define domain and other named types in the owning `*.types.ts` files, such as
  `prediction.types.ts`. Keep types within their feature unless genuinely shared.
- Use braces for all control-flow bodies, including single statements.
- Separate logical sections, declarations, and methods with blank lines.
- Format with Prettier and lint with ESLint. Handle justified exceptions narrowly
  rather than disabling checks broadly.

## Tests and verification

- Keep repository tests focused on server-side business rules, persistence,
  authorization, and architectural boundaries. Do not add client/UI tests,
  including static markup, component, browser/E2E, or client-workflow tests, or
  regression probe test suites. One-off browser checks are allowed only outside
  the repository; keep their scripts, fixtures, and generated artifacts there.
- Write deterministic Bun unit tests for business rules, scoring, validation,
  prediction deadlines, and visibility rules. Control clocks and external
  responses; never depend on production credentials or live providers.
- Write integration tests for actions through persistence, authentication and
  tournament access, invite-only and open joining, prediction visibility,
  participant isolation, scoring, and migrations. Use isolated disposable libSQL
  databases, never the application's persistent database.
- Use Husky for fast pre-commit checks. GitHub Actions runs formatting, lint,
  type checking, unit and non-migration integration tests, and a disposable
  production build. By explicit human choice, migration verification is a
  separately invoked local check, outside CI and the ordinary test/check scripts;
  automated secret checks are not adopted. Keep the remaining CI/local commands
  aligned.
- Run Knip locally and in CI as report-only initially, outside the fast pre-commit
  hook. Keep findings visible; configuration or execution errors must still fail.
  Verify findings before removing code or dependencies, and keep cleanup within
  the agreed scope. Configure analysis without loading secrets or opening databases.
- Run relevant checks after changes and report failures or checks not run. For
  documentation-only changes, check the diff and document consistency;
  application tests are not required.

## Current state and scope

This document defines the agreed target, not a claim that every tool, layout, or
feature is already implemented. The router lives in `src/app`; tournaments,
matches and predictions own their vertical slices in `src/features/`. Shared
modules live in
`src/shared`; other workflows remain in root-level `components/`, `backend/`,
`db/`, and `lib/` behind explicit compatibility bridges. Read README's feature
boundaries and migration sections before changing bridges or operating on a
database. Stages 1–3 established Bun tooling, guarded
access/privacy tests, tracked Drizzle history, local-only migration verification,
and validated server configuration. Stage 5 adds settings, one-hour invitations,
private discovery, and atomic creator enrollment; check the roadmap for review
and human acceptance. V1 reads/joining remain guarded compatibility adapters;
v1 tournament creation is retired.
The existing local and production Turso databases were adopted and migrated on
2026-12-22; see README's migration workflow for the verified state. For any other
existing, unadopted target, follow its target-specific backup/restore and baseline
adoption procedure before the first migration. BET-006 adds v3 settings/invitation
management without standalone revocation; old v2 revoke requests fail without
database access. Shared session-scoped Radix toasts report user actions. Narrow
legacy match/prediction adapters retain v1; active match management uses v2 and
React Hook Form/Zod under BET-007 and ADR-022–026. Match deadlines and presentation
use canonical UTC starts; unbackfilled rows fail closed. SportsDB is retired;
historical IDs/columns remain preserved. The additive 0003 migration and explicit
match-start backfill require separate target-specific rehearsal/approval before
the new runtime serves a persistent target. Stage 6 is complete with human
acceptance on 2026-12-26. Stage 7 is implemented under BET-008 and ADR-027–029,
pending implementation review and human completion approval: active predictions
use v2, atomic guarded upsert/count batches and manual-refresh snapshots. Legacy
v1 actions/schema bridges remain; no persistent schema change or deployment is
included. Stages 8–10 remain outside this work. UI verification
follows the policy in Tests and verification above; live browser/OAuth verification
remains outstanding.

Inspect the repository and available scripts before choosing commands. Migrate
tools, folders, and existing interfaces only within explicitly agreed work; adding
this document does not authorize a broad refactor, dependency installation,
provider removal, or deployment change. Ask before changing an architectural
choice and resolve unspecified product rules when the relevant work begins.
