# BET-002 design: Critical server-side rules in the existing structure

## Scope and approval basis

Implement [BET-002](BET-002.md) and roadmap Stage 2 only. The human confirmed:
existing match date/time fields use Europe/Bratislava temporarily; public metadata
but participant-only matches/participants/leaderboards/predictions; no automatic
creator enrollment; disable SportsDB sync; defer DST-special handling/tests and
physical UTC timestamp storage to Stage 6. Nothing is deployed until all stages.
No protected database access, migrations, new dependencies, invitation behavior,
feature-folder migration, or transactional/scoring redesign is authorized.

The design follows [ADR-005](../adr/ADR-005.md),
[ADR-006](../adr/ADR-006.md), and [ADR-007](../adr/ADR-007.md).
These are proposed until Human Gate 1; scope confirmation is not design approval.

## Current evidence and boundaries

- `backend/matches/action.ts` checks sign-in only; `syncMatches` is unguarded.
- `backend/matches/service.ts` returns all predictions without access or time
  filtering. `app/(content)/tournament/[slug]/matches/page.tsx` passes them to a
  client component that only hides their display using the browser clock.
- `backend/tournament/service.ts` returns participants without identity checks,
  and its repository permits an omitted tournament filter.
- `backend/predictions/action.ts` derives identity correctly, but its service does
  not check participation, permits tournament-less matches, and parses local time
  using the server's default timezone. Invalid timestamps do not close the deadline.
- `backend/leaderboard/repository.ts` permits a missing tournament filter on count
  increments. The prediction service can therefore update unrelated participation.
- `app/api/cron/score/route.ts` skips authorization without a secret and returns
  raw failure details. Existing tournament query keys are not user-scoped.
- Tests block imports of the live database/auth dependency graph and allow only
  independent in-memory libSQL clients. These protections must not be weakened.

## Access and validation

Keep the existing root-level folders and URLs. Thin Next.js adapters resolve the
session, delegate to testable boundary operations, and perform redirect/revalidation
only after success. No submitted user ID is trusted. Existing client action
payload/result shapes remain compatible; broad v1 slice migration remains Stage 4.

Use Zod schemas for create/join tournament, add/end match, and prediction payloads,
including bound slugs and read IDs/dates. Reject files where strings are expected,
missing/blank scores, negative/fractional/non-finite scores, malformed dates/times,
and invalid IDs before writes. Do not coerce missing score fields into zero.
Permit existing identifier shapes instead of assuming every historical ID is UUID.
Return stable actionable messages, not database errors or raw Zod input dumps.

Introduce one small session-context/participation policy seam. Repositories check
membership using both user and tournament IDs. After resolving a match, require a
non-null tournament and membership; for operations with an explicit tournament,
also verify that the match belongs to it. Scope result updates and prediction
lookup/update/count writes to the verified records. Make the count helper require
a tournament ID; do not make prediction and count writes transactional in this
stage. Preserve participant-level permissions, not creator-only privileges.

All server-facing match reads, including broad legacy list/detail helpers, must
apply participation, rather than relying only on page gates. Broad queries filter
to the viewer's tournaments; explicit inaccessible reads return a safe denial or
empty/not-found result without private fields. Remove the optional tournament
filter from participant reads. Only include predictions owned by current members
of the same tournament. Persistence helpers stay behind the guarded operations.

Public metadata includes title, category, start date, slug/ID, and aggregate player
count, not participant identities or statistics. Public detail remains usable but
does not fetch/render the leaderboard or match-management controls for a
nonparticipant. Show the existing open-join path for signed-in nonparticipants
and a sign-in path otherwise; joining validates that the tournament exists.
Creation still redirects to detail without auto-enrollment. Match and edit pages
gate access before fetching protected content; direct server reads enforce the
same policy independently. Do not introduce invitation policy or tighten the
existing four-hour result-list rule into a new mutation eligibility requirement.

## Interim time and prediction visibility

Create one pure match-start policy receiving stored date/time and an explicit
`now` instant. Validate calendar/time components, normalize them, and project now
to Europe/Bratislava using Intl with an explicit zone and 24-hour formatting.
Compare normalized local date/time components; never parse a timezone-naive string
with `new Date`, read APP_TIME_ZONE as an override, or use the browser clock for
authorization. Equality means started: submissions/edits are rejected and others'
predictions become readable. Take one clock snapshot per operation/read.

Use the same policy for prediction writes, server DTO state, and disclosure.
Malformed stored date/time closes submission and hides others' predictions;
callers handle this without turning a private read into an internal-error dump.
Before kickoff a participant can still read their own prediction. Filter prediction
objects and associated owner identities before assembling action responses or
Server Component/client props. Do not merely add a hidden flag to private data.
Align the existing client display decision with server-provided state, avoiding a
second browser-time interpretation. Automatic reveal polling is not added here.

This temporary wall-clock comparison does not resolve DST gaps/overlaps or promise
monotonic decisions across repeated local times. No special rejection UI or bespoke
DST conversion/tests are added. This is the human-approved deferral, acceptable
only because deployment waits until the later UTC-storage work; Stage 6 must
replace it before release. Ordinary winter/summer dates and exact boundaries are
tested across machine timezone settings. The existing instant comparison helper
may remain for its existing pure tests; it is not a second legacy-time policy.

## Client data and refresh

Preserve server-first reads and existing actions. Revalidate affected tournament,
match, and leaderboard paths after successful mutations. Scope existing personalized
tournament query keys by session user ID; never use a client-supplied ID as server
authority. Isolate QueryClient state on identity changes using a keyed provider
subtree under SessionProvider, not an effect, timer, or render-time cache mutation.
Tag server-provided personalized initial data with its owning viewer identity and
only seed/display it for that identity. While identity is unresolved or mismatched,
show loading/public data rather than another viewer's active-tournament state.
Keep genuinely public metadata available anonymously through its server read path.
Do not implement speculative prediction caches or a general cache framework.

## External mutation paths

The cron boundary must reject missing/blank CRON_SECRET before invoking scoring
(configuration failure), and missing/incorrect bearer authorization with 401.
Retain the existing route/schedule and scoring implementation. Return a generic
500/configuration-unavailable response for internal/configuration failures without
echoing tokens, database messages, or stack traces. Log only a fixed safe failure
message if logging is needed. No new cron route or secret dependency is introduced.

Keep the old SportsDB action name only as a disabled boundary returning a stable
unavailable error. Also disable its service entry point so no reachable adapter
can contact the provider or mutate matches. Do not remove historical matches,
provider configuration, or the remaining adapter code in this stage.

## Test seams and coverage

All tests live under `tests/`, as explicitly requested by the human during Stage 2
completion review. Keep feature-grouped unit tests in `tests/unit/<feature>/`,
integration tests in `tests/integration/`, and fixture/probe helpers in
`tests/support/`. Application code and dependency-injection seams remain in their
current backend owners; later source migration does not relocate tests into src.

Use small factory/operation seams beside existing backend files, not a new
application-wide controller/service framework. Separate connection-free repository
construction from live-singleton binding. Production adapters use the existing
database; tests instantiate the exact same query implementations with the guarded
fixture database. Pass explicit session lookup, clock, and framework side effects
to boundary handlers as needed. Auth.js/Next wiring remains thin and uses the real
production handlers; tests must not be limited to a parallel test-only policy.
Keep server-only bindings out of client graphs, without installing a package.
New named types live in owning `*.types.ts` files and never use `any`.

Unit tests cover input validation, access decisions, ordinary Bratislava winter/
summer interpretation, malformed timestamp fail-closed behavior, and immediately
before/exactly at/after kickoff using the existing controllable clock. Cron tests
prove rejected requests never call scoring; sync tests prove the provider/store
are never invoked. No sleeps, live OAuth, provider requests, or persistent clients.

Integration tests run production boundary operations plus the real injected
repositories against independent in-memory libSQL fixtures. Cover signed-out,
nonparticipant, authorized participant, two users/tournaments, cross-tournament
IDs, null-tournament matches, create/edit predictions, participant reads, and
result updates. Inspect serialized DTOs for absence of hidden scores/identities
before kickoff and presence at kickoff. Check unauthorized/invalid writes leave
predictions, results, and scoped participant counts unchanged. Verify public
metadata and creation without auto-enrollment. Assert current-member ownership
filtering and own-prediction visibility. Add focused initial-data/key isolation
tests without introducing a browser-test dependency.

Preserve ADR-003 database guards and the known memory interactive-transaction
limitation. Do not import the live database, auth configuration, seed, or migration
config into tests. Existing scoring transactions are not exercised/reworked here.

## Verification and completion

Run the existing standard CLI scripts: format:check, lint, report-only knip,
typecheck, test:unit, and test:integration. Inspect diagnostics with aft_inspect.
Build in a secret-free disposable source copy with dummy OAuth/session settings
and disposable data; copy neither .env nor protected databases and override
inherited database configuration. Do not execute migration commands or db:push.
Inspect the diff for credentials and unrelated changes. Point the existing
`test:unit` script at `tests/unit/`; preserve the integration command and existing
CI dispatch through package scripts. No dependency or CI workflow change is needed.

Report command outcomes and test counts in the conversation. No browser/OAuth
end-to-end run is claimed: no browser harness is installed, no live credentials
are used, and this stage has no deployment. Unit/integration boundary evidence
and production build are required; explicitly report browser/session/UI scenarios
not exercised automatically. Report DST deferral and remaining transaction/scoring
limitations instead of claiming later stages complete. Obtain Critic approval,
then Human Gate 2; only explicit completion approval changes roadmap status, and
work stops before Stage 3.
