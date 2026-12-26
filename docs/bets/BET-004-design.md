# BET-004 design: Tournament vertical slice and interface v1

## Scope, storage, and approval basis

Implement [BET-004](BET-004.md) and Stage 4 only. Stages 0–3 have human acceptance
in the roadmap. The human approved both form dependencies, inclusion of existing
joining without a policy change, bounded tournament date/copy fixes, and the full
scope including UI ownership. After independent design approval without blocking
findings, the human explicitly approved this design and ADR-011/012/013/014 at
Human Gate 1 on 2026-12-22; their statuses are Accepted.

Project `predictle`, active checkout and repository artifact root:
`/home/matus/Projects/predictle`. BETs use `docs/bets/`; ADRs use `docs/adr/`.
No additional workflow documents or glossary are needed for unchanged domain terms.
The working tree began clean on `refactor/fourth-phase`.

Proposed decisions: [ADR-011](../adr/ADR-011.md),
[ADR-012](../adr/ADR-012.md), [ADR-013](../adr/ADR-013.md),
and [ADR-014](../adr/ADR-014.md). Follow accepted ADR-003/005/007/008/009/010;
their Stage-specific structural constraints do not forbid the planned later
slice migration. No committed ADR or migration is modified.

## Existing behavior and preservation

- `backend/tournament/operations.ts` owns creation, slug generation, public reads,
  membership checks, participant reads, and idempotent open joining. Creation does
  not enroll its creator. Preserve these rules under ADR-005.
- Tournament UI is split between `components/tournament` and the create/list/detail
  pages. Move the relevant UI, not match/prediction workflow components.
- Match and prediction services consume tournament access/metadata operations;
  legacy scoring/match/leaderboard persistence consumes tournament tables.
- Root `app` owns every route, both layouts, CSS, and favicon. `@/*` currently
  means the repository root. Providers already isolate query caches by session.
- Test fixtures import injectable repository/operation factories; adapters are
  probed in a subprocess. Guards reject live database/configuration imports and
  any file/network client. Preserve these independently of application config.
- Tournament start text may be date-only or offset-free date-time. Current mapping
  uses machine-default `Date` parsing; one card hardcodes `In 6 days`.

Do not open `.env`, `local.db`, remote databases, backups, or real user records.
No persistent writes, migrations, deployment, provider removal, or new routes.

## Feature ownership and public modules

Use the following focused layout; split internal files only when their size or
responsibility warrants it, not to scaffold every future slice:

```text
src/features/tournaments/
  contracts/v1.ts                 # Client-safe runtime input schemas/exports
  contracts/v1.types.ts           # Versioned serializable inputs and outputs
  actions/v1.ts                   # Next Server Actions; async exports only
  server.ts                      # Server-only reads and legacy integration API
  ui.ts                          # Public tournament presentation entry
  schema.ts                      # Connection-free table/type exports
  testing.ts                     # Connection-free supported fixture factory
  tournament.types.ts            # Unversioned operation/domain dependencies
  tournament.rules.ts            # Pure reusable validation/slug/status rules
  operations.ts                  # Explicit context, injectable persistence/clock
  repository.ts                  # Connection-free repository factory
  runtime.ts                     # Private server-only live wiring
  mapper.ts                      # Domain mapping, not action contract policy
  ui/                            # Tournament views, forms, cards, query hooks
```

`ui.ts` is a presentation entry for Server Component composition, not a universal
client barrel. Client components import client-safe contracts, primitives, and
supported Server Actions directly; they never import the presentation barrel if
it exports Server Components. No all-purpose barrel mixes live and client code.

The slice owns create/list/detail views, cards, empty/access states, joining UI,
and the prediction navigation callout (navigation only, not prediction workflow).
The detail view accepts composed leaderboard content from the page; the page
continues rendering the existing leaderboard table with authorized participant
data. Thus the pilot does not import leaderboard internals or take ownership of
its table/scoring. Existing match/prediction pages and their components move only
with the router; their business/UI owners remain legacy.

Move both tournament and tournament-participant table definitions unchanged into
the feature. `schema.ts` exposes the same table instances and inferred types.
Preserve table/column/index/default/foreign-key names and values. Auth's schema
remains legacy and is reached through the existing connection-free shared schema
surface; avoid importing a schema aggregator back into a file it reexports.

Other slices and routes may import only `server.ts`, `schema.ts`, `ui.ts`,
`contracts/v1`, or `actions/v1` as appropriate. Cross-feature membership/metadata
consumers use the small server integration API; legacy schema consumers use the
explicit schema bridge. `testing.ts` accepts a guarded database, explicit user
identity, and clock, exposing the same production operations through a supported
fixture interface without live imports. It is not a production feature API.
Feature unit tests may exercise their own pure internals; cross-feature fixtures
and integration tests use public/test interfaces rather than private imports.

## Explicit identity and unversioned business operations

Resolve Auth.js sessions at server boundaries. Operations accept explicit user
context (`userId: string | null`) and a clock, not a hidden session lookup or Next
request state. Auth remains Google with database-backed sessions. The public
server integration API derives the current user at its boundary and provides
`requireParticipant`, slug lookup, and scoped participant reads to legacy callers.
Calls cannot accept a browser-provided user ID as authority.

Keep input validation, slug normalization/collision handling, authorization,
membership, and repository queries independent of React, Next, and API versions.
Pure rules do not import persistence. Domain operations may coordinate an injected
repository. Contract adapters translate between domain results and v1 DTOs;
business rules never import `contracts/v1`. Unexpected persistence failures return
safe errors without raw database details. No scoring/statistics redesign.

## Versioned client-server contract

`contracts/v1.types.ts` defines explicit serializable list/detail/participant DTOs,
create input `{ name, category, startDate }`, join input `{ tournamentId }`, and
typed action results. Named types live only in `*.types.ts` files.
Contract runtime schemas may reuse pure unversioned validation without exposing
live server imports. Future breaking wire changes require v2 and caller migration.

`actions/v1.ts` exports `getTournamentsV1`, `createTournamentV1`, and
`joinTournamentV1`. Server-read methods exposed to page composition also identify
their v1 DTO contract; server-to-server participation helpers are not wire APIs.
All entry points validate untrusted input, derive identity from the server session,
and enforce existing access rules before reading/writing/serializing data.

Actions return a discriminated result: success includes explicitly typed data;
failure includes a bounded code, safe message, and optional create-field errors.
Codes cover invalid input, unauthenticated, forbidden, not found, and persistence
failure as applicable. Never serialize Zod issues, raw errors, tokens, or arbitrary
input. Typed field names are restricted to `name`, `category`, and `startDate`.
Queries turn failures into safe query errors, and join failures do not trigger
success callbacks. Errors never invalidate caches or navigate as if a write worked.

Creation returns the new tournament's v1 DTO; the client navigates to its detail
URL after success. This replaces the old action's redirect wire behavior only
after migrating its callers. Joining remains idempotent and open, and creation
does not enroll the creator. List actions remain authenticated; public RSC reads
continue offering metadata and a sign-in/join path to anonymous visitors.

Server writes revalidate the existing affected tournament paths after success.
Client mutations invalidate the current viewer's tournament query and refresh
server reads; creation performs invalidation before navigation. Query keys include
v1 and viewer identity, SSR initial data is accepted only for its owner, and
existing provider session isolation is retained. Other feature caches/versions
are not redesigned; no browser-visible predictions are added to tournament DTOs.

## Controlled router/shared migration and bridges

Move the entire root `app` tree, including CSS/favicon and both layouts, into
`src/app` as one mechanical change. Never leave simultaneous active trees. Preserve
`/`, `/profile`, `/tournament`, `/tournament/create`, tournament detail/matches/
match-edit/predictions URLs, `/api/auth/[...nextauth]`, and `/api/cron/score`.
Update root-route probe imports and shadcn CSS configuration to the new paths.
Keep Google callbacks, server session plumbing, and cron authorization unchanged.

Use specific aliases `@/features/*` and `@/shared/*` pointing under `src`, while
retaining `@/*` for legacy root imports. Avoid ambiguous src/root fallback aliases.
Next discovers `src/app` without a bespoke loader. Verify Tailwind still discovers
both migrated and legacy templates; adjust source discovery only if necessary.

Move only pilot-used shared primitives (initially Button and its shared utility)
to `src/shared/ui`, with old imports reexporting their canonical implementations.
Move live database wiring/types and validated configuration modules into
`src/shared/server`; preserve root `db` and `lib/server` compatibility facades.
Keep generation-safe pure configuration parsers separate from server-only live
accessors. Schema aggregation remains connection-free. Do not move auth, global
providers, navigation, or unrelated primitives solely to eliminate root folders.
If the generic Bratislava wall-clock helper is reused, extract it to a genuinely
shared pure module and retain the match API as a bridge without behavior changes.

Temporary bridges are explicit file-level reexports/adapters, not a second
implementation: old tournament schema paths and database/config/UI paths only as
required by remaining consumers. Update active tournament callers to v1/public
entries. Do not retain an independently callable obsolete unversioned tournament
action path; remove it after verifying callers, or adapt it through the same new
boundary if a demonstrated compatibility consumer requires it. Record retained
bridges in README with ownership/removal guidance for Stage 10, not a new tracker.

Keep `db/schema/index.ts` a connection-free compatibility schema aggregator.
Generation must resolve each table exactly once through supported exports. Update
Drizzle schema discovery/config and Knip entries if required by the relocation;
verify no schema delta rather than generating a new migration to hide drift.

## Form behavior and bounded presentation corrections

Install only approved `react-hook-form` and `@hookform/resolvers` using Bun and
update `bun.lock`. No other direct package or third-party action is authorized.
Use `useForm` and `zodResolver`, accessible labels/descriptions/errors, sensible
length constraints, pending disablement, retained values on failure, and safe
server field/root errors. Use the existing visual layout and Tailwind primitives;
do not introduce generated shadcn dependencies, custom effects, or timers.

The server validates independently of browser checks. The submit event handler
calls the v1 create action, maps returned errors, refreshes the current user's
list after success, and navigates to detail. Transport failures show a retryable
root error. Signed-out submissions fail safely without a write. Joining remains
a button mutation, not a contrived field-based RHF form.

For tournament start presentation only, interpret valid offset-free values as
Bratislava wall-clock text, date-only values as local midnight, and explicitly
offset/UTC values as instants displayed in Bratislava. Compare offset-free values
against the injected current Bratislava wall clock, not machine-default `Date`
parsing. This is presentation/start-status logic, never a prediction deadline or
a backfill. Do not invent a DST disambiguation/UTC conversion for naive values.
Invalid historical text yields a neutral unavailable label, not a crash or a
claim of live status. Future writes retain validated local date-time text and the
form labels its timezone. Stored rows are never rewritten.

Replace `In 6 days` with truthful Upcoming/Started wording based on that policy;
avoid asserting a tournament is currently live with no end-state evidence. Label
sample/unsupported claims clearly, preserve layout, and respect reduced motion.
Keep pending/loading, empty, stale refresh failure, and initial failure states
distinct. Test keyboard-accessible feedback/markup to the extent existing tooling
allows; do not claim browser interaction coverage from static rendering alone.

## Verification and implementation order

1. Establish current ordinary checks and document any baseline failures. Keep
   mechanical router/schema moves separate from behavioral edits where possible.
2. Introduce canonical shared paths/bridges and a single `src/app` tree; preserve
   URL/route-handler behavior and server-only/test import protection.
3. Move feature schema/repository/rules/UI; introduce public/testing boundaries,
   explicit identity, v1 contracts/actions, and migrate all active callers.
4. Add approved form dependencies and form feedback; apply bounded date/copy fixes.
5. Run checks, inspect diagnostics, verify schema equivalence and isolated build,
   update documentation, then request independent implementation review/Gate 2.

Tests remain under `tests/`. Unit coverage under `tests/unit/tournaments` covers
pure input/slug/date/status rules, result/field-error mapping, and v1 viewer-scoped
query identity. Time tests inject the clock, cover exact start, date-only/invalid
values, explicit offsets, winter/summer, and different process timezones.

Integration tests use `testing.ts` plus independent guarded memory databases and
real queries/writes: create validation, slug collision fallback, no enrollment,
anonymous/public lists/detail, authenticated list actions, open/idempotent joining,
nonparticipant isolation, participant reads, and cross-tournament rejection.
Keep existing match/privacy tests. Extend the isolated action adapter probes to
the production v1 boundary, injecting only auth/live infrastructure/framework
callbacks: prove identity is server-derived, field-safe errors and no writes on
failure, invalidation only on successful writes, and auth/cron route wiring.

Add automated import-boundary checks using the existing TypeScript tooling to
resolve imports (including reexports and aliases): outside the feature, reject
private imports except explicitly feature-owned unit tests. Allow `testing.ts`
only under tests; constrain schema bridges to schema exports. Check transitive
client-safe contracts for forbidden server/live imports while treating supported
Server Action references as boundaries. Prove a deliberately invalid import is
rejected so the check is not vacuous. Preserve database guards for old and new
live paths; verify they reject imports even with hostile environment values.

Run `bun run check` (format, lint, report-only Knip, types, ordinary tests),
`bun run db:check`, and separately `bun run test:migrations`. The latter remains
local only, not in CI/check/pre-commit. Its schema/history comparison must prove
the move has zero SQL delta and preserve upgrades/constraints/UTC defaults.
No migration history changes and no persistent database accesses are needed.

Build in a disposable secret-free source copy under `/tmp/opencode` with dummy
auth and `DATABASE_URL=file::memory:`. Exclude real env files, databases, backups,
and `.git`. Validate the resulting route manifest against all preserved routes
and inspect client import/bundle boundaries. Existing CI uses the same ordinary
checks/build and receives no migration/scanner step or new action.

No browser runner is currently approved. Live Google OAuth, browser end-to-end
flows, desktop/mobile visual verification, and real deployment are not claimed
by unit/integration/build success. Report any manual checks separately, request
human verification where necessary, and disclose omissions at Gate 2. If a browser
environment/tool is available without new dependencies, use it only without
production data or credential changes.

Update README with slice interfaces/bridges and AGENTS current-state wording only
as implemented; load writing-for-agents before editing AGENTS. Roadmap completion
requires explicit human acceptance after approved implementation review. Stop
before Stage 5. Any substantive scope/design change returns to review and Gate 1.
