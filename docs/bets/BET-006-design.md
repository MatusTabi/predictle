# BET-006 design: Tournament controls and action feedback

## Scope and evidence

Project: Predictle. Artifact storage: repository mode at the active checkout
`/home/matus/Projects/predictle`; records live in `docs/bets` and `docs/adr`.
The outcome and acceptance criteria are in [BET-006](BET-006.md).

The human confirmed: no visible timezone suffix; a gear-only tournament dropdown
containing Edit matches and Settings; app-wide bottom-right action toasts; and a
read-only invitation input beside icon-only Copy and Reset controls. The human
also authorized removing server-side standalone revocation. Reset replaces the
link and starts another hour. Browser-history work is explicitly excluded.
The human subsequently waived new UI tests: do not add component, interaction,
visual or browser automation suites. Retain the existing tests, updating only
expectations/fixtures affected by the intentional UI changes.

Current tournament UI lives inside the tournament slice. Settings/invitations use
v2 structured results, while match forms currently submit redirecting unversioned
actions. Predictions already expose an awaited mutation. Existing `radix-ui`
exports DropdownMenu and Toast; no dependency installation is needed. The initial
working tree was clean. Stage 5 was accepted in the roadmap; this increment does
not replace an unfinished BET or advance Stage 6.

Applicable decisions: ADR-011/012 preserve explicit feature boundaries and legacy
bridges; ADR-014 defines tournament date interpretation; ADR-015/016 define equal
participant management and invitation privacy/lifetime; ADR-017 establishes v2
and safe retirement of older capabilities. This increment's decisions are in
[ADR-019](../adr/ADR-019.md), [ADR-020](../adr/ADR-020.md), and
[ADR-021](../adr/ADR-021.md). Accepted records remain immutable.

## Presentation

### Tournament dates and management

- Remove only the literal timezone suffix from `formatTournamentStart`. Preserve
  explicit-offset conversion, naive/date-only interpretation, invalid fallback,
  locale, and `Europe/Bratislava` semantics. This also cleans invitation expiry
  labels that use the same formatter. Do not change stored timestamps or deadlines.
- Keep `TournamentDetailView` server-rendered. Add a small tournament-owned client
  menu using the existing Radix DropdownMenu primitives and shared Button.
- Show Matches separately and an icon-only gear trigger for participants. Give the
  trigger an accessible Settings name, title, visible focus, and a 48px target.
  The menu contains ordinary links to existing Edit matches and Settings routes.
  Use Radix keyboard/focus behavior and portal collision handling. Remove the
  separate Joining settings and invitations link from the body.
- Rework the header layout so controls, category, and long titles do not overlap
  at mobile widths. Preserve the existing permission checks and page boundaries.

### Invitation input and controls

- Render a labeled read-only full URL input whenever an active invitation exists.
  Use a shrinking `min-w-0` input and two fixed-size icon buttons in one responsive
  row: Copy link and Reset invitation. Icons have accessible names and hover/focus
  descriptions; no visible button text. Input selection remains available by
  keyboard/touch, including when clipboard access fails.
- Derive the share URL from the browser's actual current-document HTTP(S) origin,
  not request Host/forwarded headers or a deployment-domain guess. Read this
  immutable browser value through React's hydration-safe `useSyncExternalStore`:
  a stable no-op subscription, empty server snapshot, and pure browser snapshot.
  Origin changes require a new document, so there is no listener or custom timer.
  React owns hydration reconciliation; there is no application effect or
  render-time side effect. During SSR/initial hydration, show a labeled read-only
  input with a Preparing invitation link placeholder and disable Copy until the
  browser snapshot provides the full URL. Do not display a misleading partial URL.
  This avoids a new trusted-header assumption or required environment setting.
  Never include private invitation data in logs, toast text, or URL query flags.
- Construct the initial and replaced URLs with the existing invitation path helper.
  Clipboard writes occur only in the Copy handler. Only a fulfilled write produces
  a copied toast. On failure, explain manual copying and keep/focus/select the same
  input; do not generate a second fallback input.
- Reset calls the existing atomic issuance operation, then updates the input and
  expiry from the confirmed response. Retain the old URL and values on failure.
  Disable conflicting invitation/settings actions while saving. There is no
  confirmation dialog: reset's accessible description explains old-link invalidation.
- With no active invitation, retain an explicit Create invitation button. Copy and
  Reset apply only when there is a current link. Preserve the open-mode sharing
  explanation and one-hour server authority; no countdown or admission policy change.

## Standalone revocation retirement and versioning

- Introduce only a v3 **settings/invitation-management** boundary: client-safe
  contracts, participant-only settings reads, update-settings and create/reset
  Server Actions. Reuse unchanged validation, DTO structures, business rules and
  persistence; do not move or duplicate the whole tournament feature. No revoke
  operation exists in v3. Listing/detail/create/join/preview/admission stay on v2.
- Explicitly migrate the settings page/form and applicable tests to this boundary.
  Existing v2 non-revoke operations may remain guarded compatibility adapters.
  Preserve their shapes; do not silently change unrelated v2 behavior.
- Remove standalone revoke operations and repository deletion methods after
  checking callers, including test-only callers and indirect object dispatch.
  Retain only a deprecated fail-closed v2 revoke tombstone with its existing result
  shape: always an actionable safe failure, with no business-operation/persistence
  call, token disclosure, success response, or revalidation. This is not a remaining
  revocation capability; it prevents older open clients from invoking a removed
  mutation. No SQL or token/storage redesign is needed.
- Keep deletion/invalidation inside an actual joining-mode change, atomic reset,
  and strict expiry checks. Existing membership and statistics are untouched.
  Update current README, agent guidance and glossary statements as applicable,
  referencing the new decision rather than modifying committed ADRs/old BETs.

## Shared toast boundary

- Add one client-only shared ToastProvider using existing Radix Toast primitives
  and event-driven React context/state. Expose a small typed notification function
  through `useToast`; named types live in owning `*.types.ts` files. No module-level
  private queue, application `useEffect`, custom timer, dependency, or HTTP API.
- Mount it inside the existing viewer-keyed session/query scope, above page content,
  so client navigation/refresh retains notifications but a session change unmounts
  them. Do not alter session/query-cache isolation or the session mismatch guard.
- Use a bounded stack of at most three notifications, stable per-event IDs, and
  explicit success/error/warning variants. Auto-dismiss successes after five
  seconds and failures/warnings after eight; Radix handles timers, pause and
  interaction cleanup. Include an accessible Close button and keyboard-accessible
  viewport. Bottom-right placement respects mobile width and safe-area insets.
  Use existing design tokens, contrast, focus styles, and reduced-motion variants.
- Notifications contain generic action outcomes, never bearer URLs/tokens, raw
  exceptions, server details, prediction values, or unnecessary personal data.
  Emit from event handlers/mutation callbacks only, never during rendering.
- Keep field validation inline. Avoid duplicate live announcements: transient
  action status uses toasts; persistent field errors/manual-copy instructions
  remain where actionable. Existing page read/loading/stale/error boundaries stay
  inline, not toast-on-render. No toast for ordinary navigation, date filters,
  theme toggles, opening menus, or unfinished profile/TBA cards.

## Action integrations and truthful outcomes

| Existing functional workflow          | Notification event                                                                                           |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Tournament creation                   | Confirmed creation, safe action/transport failure, or created-but-refresh-warning before navigation          |
| Open joining and invitation admission | Confirmed admission; safe failure; admission succeeded but refresh failed is only a warning                  |
| Joining settings                      | Confirmed save or safe failure; retain field errors and values                                               |
| Invitation create/reset               | Confirmed issuance/replacement or safe failure; no Revoke notification                                       |
| Invitation copy                       | Fulfilled clipboard write or manual-copy failure guidance                                                    |
| Add match / enter final result        | Confirmed persistence or safe failure; preserve pending state and values on failure                          |
| Prediction submit/edit                | Existing mutation's confirmed save or safe failure, emitted once per submission                              |
| Initiating Google sign-in             | Only actionable initiation failure if the call exposes one; redirect itself is not a successful sign-in/join |

Do not treat cache invalidation or read refresh as part of the write transaction.
Separate the commit and post-commit phases in the actual active server adapters:

- Tournament v2/v3 mutation success may add optional `refreshWarning: true` metadata
  if post-commit revalidation throws. Catch that failure after a confirmed operation
  result and return the committed result; do not throw away success. This is an
  additive, backwards-compatible success-envelope field, not a breaking v2 change.
- Give active prediction submissions narrow versioned v1 feedback actions/contracts
  under the existing predictions owner, over the same guarded submission/read
  services. After confirmed persistence, separately attempt the authorized match
  read and revalidation. A failed read yields a null match plus refresh warning;
  the existing local-score fallback remains presentation only. Post-commit failures
  never become write failures. Migrate the active mutation hook to v1 while keeping
  the old action and its wire shape as a compatibility surface.
- Match feedback v1 actions likewise return explicit committed outcomes with
  optional refresh warnings if revalidation fails. Do not change their business
  operations, authorization, privacy, scoring or persistence algorithms.
- Explicitly request `throwOnError: true` for awaited TanStack invalidation/refetch
  operations used as observable refresh steps. Combine server metadata and observed
  query errors into one warning instead of contradictory success/error toasts.
- `router.refresh()` returns void: invoke it, but never await it or claim its later
  rendering/network work succeeded. Existing loading/stale/error boundaries handle
  those failures. Only actually observed failures generate refresh-warning toasts.
- An action/transport rejection without a confirmed commit has an unknown outcome:
  say the change could not be confirmed and ask the user to refresh before retrying.
  Preserve input, do not assert that nothing was saved, and do not auto-retry writes.
  Known pre-write validation/access failures retain actionable safe messages.

Inject post-commit read/revalidation failures into these actual server adapters in
unit/integration probes; assert that persistence occurred once, success survives,
warning metadata is returned and no sensitive exception escapes. Pure client-mock
refresh tests alone are insufficient evidence. No new UI tests are required.

Match forms need a narrow prerequisite: add versioned v1 feedback Server Actions
and separate client-safe input/result contracts under the existing legacy matches
owner. Reuse the current guarded operations, Zod constraints and authorization;
factor shared input schemas without changing business rules. Validate at the
server boundary and map only known safe failures; generic exceptions stay generic.
Return explicit write outcomes and refresh warnings rather than redirecting before
the client can observe success. Retain the existing redirecting actions as
compatibility surfaces. Move only their two forms into focused client components
using the installed React Hook Form/Zod; route composition/reads stay server-side.
Refresh affected server reads after confirmed writes; reset creation inputs only
after success. Do not invent edit/delete/result-correction or eligibility changes.

Prediction business rules, scoring, visibility and persistence are unchanged.
The narrow v1 feedback adapter and mutation integration do not migrate that slice
or change its legacy action contract in this increment.

## Verification and implementation order

1. Add targeted tests for date formatting, v3 management contracts and v2 revoke
   retirement; implement the narrow policy retirement without changing schema.
2. Implement the shared toast boundary, gear menu, hydration-safe browser-origin
   snapshot and invitation controls. Minimally update existing static UI/action
   probe fixtures and feature-boundary tests where required.
3. Integrate tournament, invitation and prediction feedback. Review confirmed-write
   versus refresh/clipboard failure handling; do not add new UI workflow tests.
4. Introduce/test v1 match/prediction feedback server adapters and tournament
   post-commit warning metadata using actual-adapter fault injection. Implement
   match client forms, preserving authorization and cross-tournament relationships.
5. Run Prettier, ESLint, Knip (report-only), TypeScript, unit and non-migration
   integration suites, diagnostics inspection, and a disposable synthetic-config
   production build. No migration suite is necessary without SQL/schema changes.
6. Do not add or run new automated UI/browser checks for this increment, by explicit
   human choice. Report the resulting lack of browser/visual/accessibility evidence
   at completion. Existing UI probes remain in the ordinary suite; do not delete
   them or expand their scope into a new UI-testing project.

Earlier navigation diagnostic scripts live only under `/tmp/opencode`; they did
not change tracked application code or establish a browser-history defect. This
task neither fixes that report nor changes Next/Bun versions.

Record exact verification outcomes and any unrun checks in the conversation.
New UI/browser tests were waived; live Google OAuth, real databases, remote
multi-connection tests, deployment and assistive-technology auditing are unverified.
Submit implementation and evidence to Critic, then request Human Gate 2 acceptance.

## Gates

Implementation requires independent design approval, explicit Human Gate 1 approval
of this design and accepted ADR-019/020/021.
Substantive changes return to review; accepted ADRs are then immutable.
