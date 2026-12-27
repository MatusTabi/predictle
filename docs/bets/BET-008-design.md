# BET-008 design: Feature-owned, atomic predictions

## Scope and approval basis

Implement [BET-008](BET-008.md), roadmap Stage 7 only. The human confirmed the
scope in the conversation on 2026-12-27: prediction migration, RHF/Zod forms,
atomic prediction/count saves, canonical kickoff/privacy checks and viewer
isolation. They declined special cross-tab conflict handling and automatic page
updates. Scoring, unfinished side panels, dependencies, persistent databases and
deployment remain outside this increment. Stage 6 has explicit human acceptance.

Project `predictle`, checkout `/home/matus/Projects/predictle`, branch
`refactor/seventh-phase`, uses repository storage: `docs/bets/`, `docs/adr/`,
`CONTEXT.md`. Accepted decisions are [ADR-027](../adr/ADR-027.md),
[ADR-028](../adr/ADR-028.md) and [ADR-029](../adr/ADR-029.md). Applicable accepted
decisions include ADR-003/005/007 (guarded tests/access), ADR-010 (creation-time
default), ADR-011/012/013 (interfaces, bridges and forms), ADR-020 (feedback), and
ADR-022/023/024/025 (match boundary, UTC starts and preservation/closure).
Committed ADRs are immutable. The human explicitly approved this reviewed design,
the BET-008 scope and ADR-027/028/029 at Gate 1 on 2026-12-27.

## Inspection evidence

- `backend/predictions/operations.ts` checks participation and canonical kickoff,
  then separately inserts/updates the prediction and increments the count through
  the legacy leaderboard repository. A failed second write can leave partial state.
- The existing `predictions_user_match_unique` index prevents duplicate rows;
  this work needs no new schema, index, migration or data backfill.
- The active prediction page uses v1 match reads. Those omit a canonical-start
  preflight that v2 schedule reads perform, allowing an unavailable schedule to
  appear empty. The matches owner already guards other-users' disclosure.
- The active card stores initial match props in local state and uses unlabelled
  text fields rather than RHF. Same-ID refreshed props do not replace that state.
- Predictions have no TanStack read query: reads are server props, with a mutation
  and `router.refresh()`. Existing providers key the QueryClient/toasts by viewer
  and block client/server session mismatches behind an explicit reload screen.
- New `AGENTS.md` instructions restrict repository tests to server business rules,
  persistence, authorization and architecture. No new UI/client tests or regression
  probe suites are permitted. Preserve unrelated existing tests and user changes.

## Ownership and public interfaces

Move prediction rules, persistence, types, schema and active prediction UI into
`src/features/predictions/`. Keep business operations independent of React,
request state and live database discovery; pass explicit context/dependencies.
Named types live in owning `*.types.ts` files.

Expose these small surfaces:

- `contracts/v2.ts` and `contracts/v2.types.ts`: strict mutation input with explicit
  `tournamentId`, `matchId` and nonnegative integer scores; identity-bearing day
  reads and saved-prediction outcomes; safe failure codes, field errors and optional
  saved-with-refresh-warning metadata. No accepted input user ID.
- `actions/v2.ts`: authenticated Server Action submission, no HTTP endpoint.
  Resolve the session at the server boundary; authorize the tournament and verify
  the match relationship before saving. Invalid identity cannot be rescued by
  trusting client props or cache keys.
- `server.ts`: versioned prediction-day reads plus a minimal guarded legacy-submit
  integration adapter. Resolve viewer identity and participation before protected
  reads; use the matches public v2 day read and canonical-start preflight. Return
  only the viewer's own prediction for the prediction form, never the full board.
- `schema.ts`: the single connection-free prediction table; preserve its physical
  schema, default, unique index and foreign keys exactly. Keep
  `db/schema/prediction.ts` as a reexport for unmigrated consumers/schema aggregation.
- `ui.ts`: server-only page composition entry; isolate interactive forms/date
  controls in explicit client modules. `testing.ts` is an injected, connection-free
  test fixture surface, never a runtime application import.

Use matches `server.ts`, `policy.ts`, `schema.ts` and client-safe contract types,
and tournaments `server.ts`/`schema.ts`, not private implementation files. Matches
may use the new prediction schema public surface instead of the legacy schema
aggregation. Do not introduce a runtime feature dependency cycle. The auth schema
is a bounded legacy persistence input until Stage 9.

Retain required legacy prediction action/service/type/schema paths as documented
thin adapters to the new guarded owner, not a parallel persistence implementation.
V1 continues accepting its old shape; its adapter derives the match tournament on
the server and delegates to the same operation. Preserve v1 response/throwing
behavior and post-commit refresh warnings. Retire active UI use of v1, but defer
wholesale compatibility removal to Stage 10. Update test fixture consumers through
the public fixture seam. Do not migrate leaderboard/scoring persistence here.

## Atomic write protocol

1. Strictly validate v2 input and resolve the authenticated participant. Read the
   minimal match metadata through the supported match interface. Reject missing,
   mismatched, closed or unusable-start matches without exposing private data.
2. Capture a fresh injected server-clock snapshot after asynchronous preflight,
   immediately before composing/executing persistence. Reject invalid clock/start
   values using the canonical matches policy. Equality at kickoff is locked.
3. Build one transactional Drizzle `db.batch`. Its first statement is an
   insert-from-guarded-select with upsert on the existing user/match unique key.
   SQL predicates repeat verified user participation, tournament/match identity,
   valid future canonical start and both final scores null. An edit changes only
   scores, retaining prediction ID and `createdAt`. A rejected guard returns no row.
4. In the same batch, update only this user/tournament participant's
   `totalPredictions` to the count of their persisted predictions joined to matches
   in this tournament. Gate it by the same eligibility/participation predicates so
   a rejected save cannot alter even a previously incorrect count. Preserve points,
   correct-score/winner statistics, membership identity and every other participant.
5. Await the batch before success. Database statement errors roll back both writes;
   do not catch errors between statements and independently continue. No returned
   prediction means a safe rejected save, not a newly created prediction.

This removes read-before-create branching and separate increments. The unique key
and transactional upsert/recount make repeated first submissions and edits count
once without adding an application conflict protocol. Concurrent server requests
may save in database order, but there is no special user-visible guarantee about
cross-tab edit ordering. No version field, conflict prompt, retry loop or special
multi-device workflow is introduced. Test integrity under overlapping requests,
not a new conflict-resolution product feature.

The count is the number of saved predictions by this participant on matches of
this tournament, not points or scored matches. Recompute only the saved
participant/tournament during a successful save; there is no global reconciliation
or persistent-data repair. The ordinary installed batch API avoids the known
interactive-transaction/in-memory schema loss. Remote multi-connection semantics
remain unclaimed until separately verified. A network error may hide a committed
batch; do not assert that nothing saved or automatically retry.

## Read, form and feedback behavior

Keep current prediction URLs, date selection and Bratislava presentation. Make
the route thin and compose through prediction UI/server exports. Use explicit
viewer/tournament/day identity in the server result and client props. Distinguish
unavailable canonical schedules, access failure, failed reads, navigation loading
and a genuinely empty selected date. Do not render hidden predictions in props,
read failures, action errors or caches. Preserve match-owned participant-only board
disclosure immediately before/at/after kickoff.

Use RHF with a Zod form schema that rejects blank, negative, decimal and nonnumeric
scores, then validates the numeric action contract again on the server. Provide
labels identifying both teams, field-level feedback, keyboard form submission,
visible focus and pending status. Freeze fields and submission while pending;
retain values on validation or rejected writes. Do not expand placeholder panels.

Use props for authoritative match status, not a one-time `currentMatch` copy.
Key the form by viewer, tournament, match and a deterministic semantic server
snapshot of kickoff/status/result/own prediction. Meaningful refreshed changes
remount the form; unchanged server snapshots retain local dirty input. An external
authoritative changed prediction can replace a draft without conflict dialogs.
Confirmed action values may update/reset the form in the submit callback while
the server refresh is pending or unavailable; a changed server key supersedes
that local confirmation. No render-time side effects or application effects.

The page is an explicitly labeled snapshot with a manual refresh control. No
timer, countdown, auto-refresh or polling is added. The server still rejects a
stale-looking editable form at or after kickoff; display a safe deadline failure
with refresh guidance instead of inventing a live match state.

Use TanStack Query only for the existing interactive mutation. Key mutations by
`predictions`, `v2`, viewer ID, tournament ID and match ID; disable automatic
retries. Do not create a duplicate prediction read query. Keep existing viewer-keyed
QueryClient/toast providers and the session mismatch guard. Any related tournament
query invalidation is limited to the submitting viewer; RSC refresh/revalidation
covers prediction and participant/leaderboard pages after writes.

V2 confirmed success contains the viewer/tournament/match identity and saved own
scores. It does not depend on a second match read to establish the write outcome.
Sanitize known validation/access/deadline/unavailable failures; unknown persistence
or transport outcomes direct the human to refresh before retrying. Post-commit
revalidation/invalidation failure emits a saved-with-warning toast, never a failed
save. Toasts contain no prediction values, private identities or raw database
errors. Inline read/field states do not generate action notifications.

## Verification and implementation order

1. Add/update pure server-rule/validation unit tests under
   `tests/unit/predictions/`: strict input, canonical immediately-before/exact/after
   kickoff, closed/unavailable match, invalid clock and unchanged legacy behavior.
2. Move schema/operations/persistence with compatibility bridges and the injected
   fixture interface. Extend existing server integration suites or add focused
   ordinary server tests, not new regression probe processes/suites.
3. Verify first save/edit/repeated request, isolated participant/tournament counts,
   two overlapping first requests, nullable/pre-existing counts, retained prediction
   identity/timestamp, and whole rollback when the count statement fails after a
   new prediction or edit. Rejected guards must leave a full snapshot unchanged.
   Test membership/match state changes between preflight and persistence and clock
   advancement during preflight so an earlier successful check cannot authorize a
   later ineligible save. Use synthetic disposable libSQL only.
4. Verify production operations/versioned boundaries and retained v1 adapters:
   signed-out, spoofed user, nonparticipant, cross-tournament/orphan IDs, strict
   field validation, scoped day reads, unavailable-versus-empty, pre-serialization
   privacy at kickoff and safe refresh-warning outcomes. Preserve applicable
   existing server tests; do not add client/UI/workflow regression suites.
5. Move active forms/presentation and thin routing to v2. Extend architectural
   checks for public prediction surfaces, schema bridge identity, transitive
   client-to-server imports, test-only seams and no application `useEffect`.
   Update README, roadmap progress and the narrow AGENTS current-state description
   without rewriting existing testing policy or claiming completion prematurely.
6. Run formatting, lint, report-only Knip, TypeScript, unit and non-migration
   integration suites, AFT diagnostics and a disposable production build with
   synthetic configuration. Existing migration history is unchanged; run the
   separate local migration suite only if persistence schema agreement warrants
   it, never ordinary application migration commands or protected database reads.
   Review the diff for secrets without adding a scanner.

Repository testing excludes new static markup, component, client-workflow and
browser/E2E tests and new regression probe suites, per the updated AGENTS policy.
No fresh external browser automation is planned; browser/OAuth, visual, keyboard,
mobile and assistive-technology behavior remain unverified and must be reported
honestly. Existing unrelated tests are not deleted under this task. If one-off
browser checks are later requested, their scripts/fixtures/output must remain
outside the repository and must not use a protected application target implicitly.

All verification evidence and Critic/human approvals stay in the conversation.
Submit this design and ADR-027/028/029 for independent review, then explicit Gate 1
approval before implementation. At completion obtain implementation review and
Human Gate 2; stop before Stage 8. Scope changes require design review/Gate 1 again.
