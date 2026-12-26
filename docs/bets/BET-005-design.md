# BET-005 design: Tournament access and expiring invitations

## Scope, storage, and approval basis

Implement [BET-005](BET-005.md), Stage 5 only, on `refactor/fifth-phase`.
Project `predictle` uses repository storage at `/home/matus/Projects/predictle`:
BETs/design companions in `docs/bets/`, ADRs in `docs/adr/`, glossary in `CONTEXT.md`.
The human confirmed the product scope on 2026-12-26. Accepted decisions are
[ADR-015](../adr/ADR-015.md), [ADR-016](../adr/ADR-016.md), and
[ADR-017](../adr/ADR-017.md). This design does not authorize applying migrations
to real databases. Review findings, verification evidence, and human approvals
remain in the conversation.

A migration-generation finding requires the additive SQL refinement in
[ADR-018](../adr/ADR-018.md). ADR-018 is Accepted. No real database has been
accessed or changed as part of this phase.

The human confirmed proceeding after correcting Stage 4's completion state.
Do not reopen its product scope or rewrite committed ADRs. ADR-015 explicitly
replaces only the interim joining/discovery/creator-enrollment clauses of
ADR-005/011. Preserve ADR-003/007 test isolation, ADR-008/009/010 migration and
configuration rules, ADR-011/012 boundaries, and ADR-013/014 form/time choices.

No new dependency, HTTP API, general tournament editing, participant removal,
match-time conversion, scoring/prediction redesign, provider removal, or deployment.
Do not read `.env`, `local.db`, remote data, or backups. Real migrations are
separate operations requiring fresh target-specific authorization and recovery.

## Confirmed product policy

- Every participant can change joining mode and create/copy/replace/revoke invites.
- Existing tournaments remain open; new tournaments default to invite-only but
  offer an explicit open choice. Creation atomically enrolls its authenticated creator.
- One active reusable invitation per tournament, expiring one hour after issuance.
  Replacement/revocation invalidates it immediately. Any actual joining-mode
  change invalidates it atomically; saving an unchanged mode does not rotate it.
- Invite-only tournaments are invisible to nonparticipants on ordinary paths.
  A valid link shows basic metadata only. It never grants protected-content access.
- Joining requires Google authentication and an explicit confirmation; validity
  is checked again on submission. Existing memberships are never revoked here.
- Links are issued only for invite-only mode; open tournaments share their ordinary
  URL. Link creation is explicit, not an automatic side effect of viewing a page.

## Domain and ownership

`CONTEXT.md` records only glossary terms. All rules, UI, persistence, versioned
contracts, and tests remain owned by tournaments. Extend its existing public
`schema.ts`, `server.ts`, `ui.ts`, `testing.ts`, and versioned action/contract surfaces.
Introduce invitation/rule/type files only where responsibility warrants them.
Keep all named types in owning `*.types.ts` files and tests under `tests/`.

Legacy match/prediction/scoring workflows remain in place. Their server-only
metadata helpers must use the same filtered domain read, and membership checks
remain authoritative. Update public imports, not private cross-feature access.

## Additive schema and migration

Add `joining_mode` to `tournament`, required with a database default of `open` and
allowed values `open` / `invite-only`. Existing records receive `open`; no existing
name/slug/date/ID or relationship is changed. New v2 creation explicitly supplies
the selected mode (its input default is invite-only), not the legacy DB default.

Add feature-owned `tournament_invite` with `tournament_id` as primary key and
cascading FK to tournament, unique required `token`, and required integer epoch-ms
`issued_at` / `expires_at`. Constrain expiration after issuance and valid modes
in the schema/migration. Tokens use 32 platform-random bytes encoded as 64 hex
characters; clocks/randomness are injected for deterministic tests.

One row means at most one active link; expiration is a read/write predicate, not
a cleanup job. Rotation replaces the token/times; revoke deletes the row. No
creator identity, historical ownership backfill, invitation history, or cron is needed.
Expose tables once through the canonical schema and connection-free `db/schema`
aggregation; preserve existing table instances and compatibility bridges.

Generate a new migration with existing Drizzle Kit and inspect SQL/snapshots.
Never edit 0000/0001 or their ledger metadata. The first generation of 0002 emitted
a tournament rebuild, including an invalid SELECT of joining_mode before that
column exists. It has not been applied. Replace only this new, unapplied file's
rebuild segment with `ALTER TABLE tournament ADD COLUMN joining_mode text DEFAULT
'open' NOT NULL CONSTRAINT tournament_joining_mode_valid CHECK (joining_mode IN
('open', 'invite-only'))`; retain the generated invitation-table/index DDL and
generated target snapshot/journal. This column constraint has the same required
mode semantics as the source table check, without dropping tables, disabling
foreign keys, copying existing rows, or rebuilding their indexes. The preceding
finding stopped implementation for review of this refinement under ADR-018.
Test clean installation and upgrade
from both the legacy baseline and current 0001 history. Adapt snapshot/fixture
comparisons to allow only the added mode field, retaining exact old values.

## Authorization, disclosure, and concurrency

Resolve identity from Auth.js at each server boundary; operations receive explicit
user/tournament context, a clock, and repository dependencies. Never accept a
user ID, authority flag, token expiry, or joining mode from the browser as truth.
Validate bounded identifiers, mode, and token syntax with Zod.

Apply discovery predicates before producing DTOs: an ordinary read includes a
tournament only if it is open or the viewer is a participant. This covers public
lists, authenticated list actions, detail pages, legacy helpers, and v1 adapters.
For a hidden tournament, ordinary detail/join failures look like an unknown one;
do not leak names, mode, participant counts, or existence through error differences.
Protected participant/match/prediction reads keep their current participation gates.

Invitation preview resolves an exact valid token only when its tournament is
currently invite-only and `serverNow < expiresAt`. Return explicit basic fields
(ID, slug, name/title, category, start date/status, participant count), never full
database rows, membership identities, predictions, or the management response.
Malformed, unknown, expired, revoked, or replaced tokens share an unavailable
result without disclosing which tournament they refer to.

Management reads require participation before selecting/serializing a token.
Return the existing active token and expiration to participants only; expired
rows produce no shareable active invitation. Store the recoverable bearer token
to support copying later; a digest alone cannot meet that requirement. Do not log
tokens, full invitation URLs, raw validation input, or driver errors in the app.
No token appears in tournament list/detail DTOs or public metadata.

Use atomic, authorization-guarded SQL (or Drizzle equivalents) and libSQL batches:

1. Creation generates IDs first and batches tournament + creator membership
   insertion. A failed membership insert rolls back the entire tournament. Keep
   slug collision behavior; handle a concurrent unique-slug failure safely.
2. Invitation issuance is a single guarded insert/upsert, conditioned on current
   participation and invite-only mode. The primary key replaces the old link and
   returns the committed token. Revocation is a guarded delete; no prior read alone
   authorizes either write. Repeated revoke is harmless for an authorized participant.
3. Mode change atomically deletes the invite only for an authorized actual change
   and updates mode in the same transactional batch. An unauthorized/no-op request
   cannot revoke a link. Issue/revoke/change follow committed write order.
4. Admission uses distinct insert-from-select predicates for direct and invitation
   joining. Direct joins require current open mode. Invitation joins require
   current invite-only mode AND the exact matching, unexpired token for that
   tournament; they never fall back to open joining if the mode changed. Obtain
   server time at the write boundary. A preview or preflight check cannot authorize
   the later insert. Normal direct joins carry no token and cannot enter invite-only
   tournaments; a token for another tournament never authorizes admission.
5. Keep the existing unique user/tournament constraint and zeroed initial stats.
   Use conflict-safe insertion/upsert that returns success for an authorized retry
   without overwriting existing ID/stats. An invite submission still requires a
   valid link even if membership already exists; existing members can always use
   ordinary participant navigation independently of an invalid invite.

Compute expiry as issuance plus 3,600,000 ms; reject exactly at expiry and later.
Tests control the clock and force write-order races, including a preview followed
by revocation/rotation/mode change. No interactive transactions are introduced:
the existing in-memory libSQL limitation remains. Verify actual generated SQL and
trigger-induced rollback with real guarded persistence, not repository-only mocks.

## Versioned boundary and compatibility

Add `contracts/v2.ts`, `contracts/v2.types.ts`, and `actions/v2.ts`; keep pure
business logic unversioned. Explicit v2 DTOs add joining mode to tournament
metadata; management DTOs separately expose active invitation data only after
authorization. Never spread a row into an outgoing DTO.

V2 operations cover list/detail, create `{ name, category, startDate, joiningMode }`
(mode defaults to invite-only), direct open join `{ tournamentId }`, settings read/
update `{ tournamentId, joiningMode }`, invitation create/revoke `{ tournamentId }`,
preview `{ token }`, and invitation join `{ tournamentId, token }`. Purely server
page reads are server-only functions; browser mutations are Server Actions, not
new HTTP endpoints. Only supported async exports live in action modules.

Return typed serializable success/failure results. Preserve actionable field
errors and safe unauthenticated/forbidden/not-found/persistence failures; v2 adds
a generic invitation-unavailable outcome where useful, never raw token/DB detail.
Invalid management input and cross-tournament token substitution cannot write.

Migrate active tournament UI, route composition, submission workflows, query keys,
and action probes to v2, including legacy pages composing tournament metadata.
Preserve the server-only `requireParticipant` / `canAccessTournament` helpers.
Their metadata compatibility alias uses the same visibility-filtered operation.
Extend the feature/import checker to accept v2 public modules, not arbitrary
private imports; keep negative checks and transitive server-only protections.

Keep v1 schemas/DTOs unchanged for the small deprecated read/direct-join adapters.
They use current filtered reads and the same guarded direct-join operation; unknown
input fields cannot smuggle an invitation or bypass policy. Retire v1 creation
with an existing-shape safe failure asking the user to refresh, after authenticating
as appropriate, and never write. This deliberately does not run changed creation
semantics through v1. Document retirement and compatibility removal in Stage 10.
No promise is made that an old independently deployed application can safely share
the migrated database; deploying compatible code/migrations requires a separate plan.

## Routes, forms, and sharing

Preserve existing URLs; add participant-only `/tournament/[slug]/settings` and
invitation landing `/invite/[token]` as thin pages using feature UI.
Keep invitation routes outside `/tournament` so legal existing slugs such as
`invite` retain their detail/matches/predictions/settings routes. Do not rename or
reserve existing tournament slugs to accommodate routing.
The settings link is visible to participants only. The settings form edits only
joining mode, using existing RHF/Zod patterns. The creation form adds a labeled
mode choice with invite-only default and explains creator enrollment.

Settings show the active relative invitation link and absolute Bratislava expiry,
with copy, create/replace, and revoke controls. Construct an absolute copied URL
from the current browser origin in the copy event, not an untrusted redirect/base
URL. Clipboard errors produce readable/selectable fallback text. Explain that
replacement invalidates previously shared links; show pending/failure/success
feedback and do not optimistically claim a failed write succeeded.

Invite landing is a dynamic uncached server read. For a valid token, show basic
preview and sign-in or an explicit Join button. The Google sign-in Server Action
constructs its `/invite/[token]` return path from a validated token and fixed route;
never accept arbitrary return URLs. It creates no membership. After sign-in,
reload the preview and require explicit Join; on success navigate to normal
detail. Invalid links show a generic unavailable state and a public navigation
option without protected tournament metadata. Existing participants can navigate
to their tournament; a valid-link retry remains harmless.

Set invitation metadata to noindex/nofollow and no-referrer, with no token/title
in generated page titles or third-party metadata. Keep session/preview/management
reads uncached and avoid cross-user persisted caches. Application token logging
is prohibited; hosting/access-log handling is a deployment concern to document.
Revocation prevents future reads/joins but cannot erase data already seen by a
previously authorized browser. Never pretend that a client-side expiry label grants access.

Successful mutations revalidate affected list/detail/settings paths and refresh
server reads; invalidate viewer-scoped v2 list/query data as applicable. Query
keys include contract version and user ID, plus tournament ID for settings. Keep
provider session isolation and owner-checked SSR initial data. No custom effects,
uncleaned timers, render-time side effects, new polling package, or live countdown;
show a truthful absolute expiry with server-authoritative submission validation.

Use existing UI/Tailwind primitives, accessible labels/errors/live feedback,
visible focus, touch-sized controls, mobile layouts, and dark-mode contrast.
Action buttons need not invent field-based RHF forms where there are no fields.

## Verification and delivery order

1. Establish ordinary-check baseline without touching application configuration.
2. Add pure rules/types and schema; generate/review additive migration and update
   isolated source-schema fixtures and latest-snapshot comparisons.
3. Implement guarded persistence/operations and v2 boundaries plus v1 hardening.
4. Add settings/invitation pages, form flows, sign-in return, and cache refresh.
5. Run checks, inspect diagnostics, verify migration preservation and isolated build,
   update documentation, then request implementation Critic review and Gate 2.

Unit tests in `tests/unit/tournaments` cover mode/token validation, one-hour/exact
expiry boundaries, safe error/DTO mapping, query identity, creation/mode forms,
submission/clipboard failures, and deterministic timezone formatting. Test before,
at, and after expiry without sleep. Tokens in fixtures are synthetic only.

Integration tests execute production boundary/operation/query code via `testing.ts`
against independent guarded memory databases: defaults and atomic creator enrollment,
open/idempotent joins, participant management versus signed-out/nonparticipant,
hidden list/detail/legacy reads, valid-link basic preview, no private serialization,
reusable and cross-tournament links, revoked/replaced/expired links, no-op/changed
modes (including rejection of an invalidated invite after switching to open),
existing participants/stat preservation, concurrent issuance/joining, and
write ordering around revocation/mode changes. Trigger-induced failures must roll
back creation and mode-change invalidation. Retain all match/prediction privacy tests.

Extend subprocess action probes to prove session-derived identity, safe results,
no writes on rejected requests, correct fixed sign-in return path with no join,
refresh only on success, and closure of v1 bypasses. Extend static UI/submission
tests for accessible settings/preview states and explicit join controls. These
are not live OAuth or browser end-to-end coverage.

Run `bun run check`, `bun run db:check`, and separately `bun run test:migrations`.
The migration suite verifies empty installation, legacy/current upgrades preserving
old records and statistics, mode defaults, new constraints/FKs, repeat application,
latest-source equivalence, and transaction rollback. It remains local-only, outside
ordinary checks/CI/pre-commit. Add no secret scanner or CI action.
Also assert that 0002 has no DROP TABLE, foreign-key disabling, table-copy, or
replacement-index operations; test the mode CHECK directly after both fresh
installation and upgrade, since structural PRAGMAs alone do not prove checks.

Build in a disposable secret-free source copy under `/tmp/opencode`, excluding
private env files, databases/backups, and `.git`, with the existing CI dummy auth
values and `DATABASE_URL=file::memory:`. Verify route manifests, client/server
boundaries, and existing auth/cron routes. Add route-resolution regression coverage
for a synthetic tournament with slug `invite`: its detail/matches/predictions/
settings routes must resolve separately from `/invite/[token]`. No deployment or
real OAuth credentials.

No browser runner/dependency is approved. Report unrun live Google sign-in return,
browser end-to-end, visual desktop/mobile/keyboard, and remote multi-connection
checks explicitly; request human verification in a suitable private environment.
Do not label static rendering, memory concurrency, or a build as those checks.

Update README with v2 interfaces, invitation flow, compatibility retirements,
migration expectations, and omissions. Update roadmap only with verified Stage 5
progress; completion requires Critic approval then explicit human Gate 2 approval.
If AGENTS current-state text needs changing, load writing-for-agents first.
Substantive design changes return to independent review and Gate 1. Stop before Stage 6.
