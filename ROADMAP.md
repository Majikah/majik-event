# MajikEvent Roadmap

**Current status (2026-12-25):** All planned MajikEvent V1 implementation phases (0–11) are merged on `main` through PR #14. PR #13 closes lifecycle, metadata, ticketing, and architecture acceptance; PR #14 closes the security-hardening acceptance set. The SDK is feature-complete within the documented V1 scope. It is not yet release-verified: the Windows install/API-generation/full-check sequence, minimum Node.js verification, and final package review remain explicit pre-release gates.

| Phase | Milestone | Status |
| --- | --- | --- |
| 0 | Repository initialization, domain design, masterplan, checklist, roadmap | Completed |
| 1 | TypeScript package foundation and shared identity contracts | Completed (PR #4) |
| 2 | MajikEvent aggregate, lifecycle and metadata/factory | Implemented through Task 4 (PR #7); Task 5 ticket surfaces build on it |
| 3 | EventAuthority composed with a dedicated MajikKey | Completed (PRs #5, #7 and #8) |
| 4 | Schedule, sessions, venue, and event content | Completed (PR #6) |
| 5 | Signed authority context, schedule amendments, and key transitions | Completed (PR #8) |
| 6 | MajikTicket authority and event-entry@1 integration | Completed (PR #11; complete lifecycle integration coverage) |
| 7 | Safe serialization, persistence ports, and runtime adapters | Completed (PR #9) |
| 8 | Public API, package boundaries, package verification tooling, and release documentation | Completed (PR #10) |
| 9 | Stabilization, hostile-input bounds, factory integrity, concurrency coverage, and docs alignment | Completed (PR #12) |
| 10 | Lifecycle, metadata, ticketing, and architecture acceptance | Completed (PR #13) |
| 11 | Adversarial security hardening and secret-egress coverage | Completed (PR #14) |
| — | Pre-release verification and package sign-off | Open; see the final release gate below |

## Milestone details

### Phase 0 — Design foundation

Establish the project boundaries and document the event-owned-key model. The first repository PR is documentation-only; it does not establish a compiled package or claim that APIs already exist.

### Phase 1 — Package foundation

Completed in PR #4: TypeScript ESM package, test/build configuration, pinned direct MajikTicket/MajikKey dependencies, protocol foundation, and shared identity contracts. Deliberate public root exports remain for Task 7.

### Phase 2 — Event core

PR #5 established the explicit lifecycle state machine and aggregate shell. PR #6 completed validated details/category/visibility and the composable MajikEvent domain aggregate. PR #7 adds the metadata projection and the factory that creates a dedicated MajikKey-backed EventAuthority.

### Phase 3 — Event-owned key

PR #5 added EventAuthority's private MajikKey ownership boundary and strict explicit key-source parsing. PR #7 implements generate, mnemonic, instance and explicitly dangerous-JSON factory paths, derives authority identity through MajikTicket's public MajikKeySigningProvider, and returns a generated recovery phrase only once. PR #8 adds signed bootstrap, issuer delegation/revocation, context publication and dual-control rotation. Safe persistence is Phase 7.

### Phase 4 — Event information domains

Task 3 adds stable event date/session IDs, named IANA time zones, optimistic schedule revisions, physical/online/hybrid venue values, reserved/GA/mixed seating, party admission, event-entry@1 benefits, and organizer/host/sponsor/tag/image/social-link content. PR #6 also types validated schedule results with a required normalized sessions list and supports partial content input at the aggregate boundary. URL validation imports the WHATWG URL implementation from `node:url`, avoiding reliance on DOM library globals.

### Phase 5 — Authority context

Compose MajikTicket's existing authority record and trust lifecycle. Implement append-only signed context revisions, schedule amendments, cancellation state, and key rotation without changing EventId.

### Phase 6 — Ticket compatibility

PR #8 supplies the event authority, signer roster, trust, context, issue-mapping, and eligibility adapters for event-entry@1 without forking MajikTicket. PR #11 consolidates the remaining composition: MajikTicketIssuanceCoordinator/MajikTicketIssuer, independent MajikTicketVerificationService/MajikTicketVerifier, and MajikTicketRedeemer with an application-owned atomic RedemptionStore and separate receipt signer. It also requires independently configured scanner event/date/session/gate context and covers the lifecycle with a real provider/store integration test. The implementation and full issue/finalize/verify/redeem regression path are merged. Execution of the global pre-release checks is tracked once in the final release gate below.

### Phase 7 — Persistence and runtime adapters

Implement an independent MAJIKEVENT V1 envelope and exact version dispatch; deterministic UTF-8 serialization; strict duplicate-key, malformed UTF-8, depth/size, unsafe-key and typed-value handling; key-free event snapshots; lifecycle-history replay and domain revalidation on restore; locked MajikKey rehydration from registry-only encrypted JSON; and a host-owned EventRepository port documenting atomic EventId and authority-key-fingerprint uniqueness. Concrete database/filesystem/browser adapters remain consumer-specific and are not added without an explicit runtime contract. A clock port is not introduced speculatively where no clock-dependent persistence behavior requires it.

### Phase 8 — Release

Complete adversarial tests, package export checks, compatibility tests, security documentation, API reference, changelog, and release validation.

## Scope guard

New proposals should first be evaluated against the core purpose: representing one event with its own cryptographic authority and supplying the event context required by MajikTicket.

Payment processing, ticket storefronts, inventory/seat sales, booking checkout, refunds, marketing, event discovery, analytics, hosted synchronization, and organizer account management are not prerequisites for the event-domain SDK. Add them only as separately scoped projects when a concrete consumer requires them.


## MajikTicket V1 integration details

Phase 5 includes separate authority/issuer enrollment, authenticated signer-roster creation, an issuer delegation in the signed authority manifest, initial status/context records, out-of-band root provisioning, and independently stored rollback checkpoints.

Phase 6 includes MajikTicket's complete issuance, verification, eligibility, and redemption lifecycle. It must compose MajikTicketIssuanceCoordinator/MajikTicketIssuer, MajikTicketVerificationService/MajikTicketVerifier, and MajikTicketRedeemer through public exports. The event-owned MajikKey is authority-only; the issuer key is supplied separately by the application.

The event-entry@1 date/session allowlist and inclusion redemption schedule do not provide scoped consumption counters in MJKTIX V1. Application-owned atomic storage is required for per-date, per-session, or per-inclusion quotas. A successful verification is not a completed redemption/admission.


## Expanded domain and public API coverage (2026-12-24)

- **Phase 2 — Event core:** implement the explicit V1 lifecycle state machine and append-only transitions; add generic EventMetadata and pure TicketMetadata conversions.
- **Phase 4 — Event information domains:** support composable seat, general admission, online/hybrid, multi-day, stable session, party and benefit capabilities. Run the complete scenario matrix for concert, theater, movie-house, club, seminar, contest and the other requested formats.
- **Phase 6 — Ticket compatibility:** provide high-level event.issueTicket(ticketSdk, input) and low-level event.toTicketDraftInput(input), using MajikTicket's existing event-entry@1 public types.
- **Phase 7 — Persistence and runtime adapters:** implement an independent event-domain protocol registry/dispatcher with strict V1 selection; shared pure helpers live under src/core/utils, with a deliberate @majikah/majik-event/utils package subpath.
- **Phase 8 — Release:** expose src/majik-event.ts as the static MajikEvent orchestrator and src/index.ts as the package root; provide the separate ./node and ./utils subpaths; verify strict type-level compatibility and package exports.

Historical progress snapshot (2026-12-24): at that point PRs #4–#7 were merged and Tasks 5–8 were still in progress. Those tasks have since been completed and merged through PRs #8–#14 as summarized in the current phase table. The dated diagnostic notes below preserve the original implementation history; their contemporaneous verification reminders are superseded by the single current pre-release gate at the end of this roadmap. See docs/superpowers/plans/2026-12-24-majik-event-domain-expansion.md for the original plan.


## Task 4 compatibility note (2026-12-24)

MajikEvent draft metadata requires only a name and may omit `startsAt`. MajikTicket 1.0.0's event-shaped runtime metadata validator requires both `name` and `startsAt`. Parsing an unscheduled draft is supported, while projecting it to ticket metadata fails explicitly until a schedule start exists. The Task 5 ticket mapper must use scheduled event metadata and keep this boundary visible. MajikEvent metadata uses MajikTicket's public display-venue shape; online access URLs and credentials are not carried across. Custom extension values are JSON-only and the built-in price uses the actual MajikMoney class, matching MajikTicket 1.0.0's runtime validator; the SDK pins MajikMoney 2.2.0 directly. Embedded image byte payloads are capped at 64 KiB per image; MajikTicket does not define an aggregate metadata-byte cap, so Task 4 does not add one. Session timestamps also contribute to derived event-level start/end values. MajikTicket's reserved `metadataRefreshUrl` is rejected in this Task 4 contract rather than misclassified as a custom field.


## Task 4 verification follow-up (2026-12-24)

The first local `npm run check` run exposed three type mismatches and a Vitest runtime class-identity failure. PR #7 now constrains lifecycle result generics to `EventMetadataExtension`, preserves the aggregate's generic explicitly in the TicketMetadata conversion call, and returns the immutable MajikMoney value without wrapping it in TypeScript's `Readonly<T>` freeze overload. The first test-runner fix (key deduplication alone) was insufficient: Vitest externalized the published `@majikah/majik-ticket` package while transforming the direct MajikKey import, so the factory and Ticket adapter could evaluate separate runtime constructors. The configuration now inlines Ticket itself together with `@majikah/majik-key`, `@majikah/majik-signature`, and `@majikah/majik-contact`, while retaining MajikKey deduplication. This follows the dependency-inlining pattern used by MajikTicket's own test suite and keeps the adapter's strict `instanceof MajikKey` guard on the same runtime class as the factory. The corrections are merged. Final runtime verification is tracked once in the Phase 11 pre-release gate.


## Task 5 — MajikTicket V1 integration (2026-12-24)

The Task 5 branch implements MajikTicket 1.0.0 integration through its public package-root contracts only. `MajikEvent.toTicketDraftInput()` creates the typed `event-entry@1` draft; `MajikEvent.issueTicket()` delegates that draft to `MajikTicket.issueEvent()` and returns a `PendingTicket`. Ticket finalization, proof collection, verification orchestration and redemption remain MajikTicket/application responsibilities.

EventAuthority now bootstraps an out-of-band trust anchor, signed manifest, initial status update and signed event-entry context. Issuer enrollment appends an authenticated roster and bounded `ticket.issue` delegation; revocation appends a new manifest without mutating earlier bundle snapshots. Key rotation uses a new key's proof of possession, an old-key transition manifest and a new-key activation manifest, then locks the prior key. Context updates append signed revisions, and ticket mapping rejects issuance while the live event differs from its last signed context.

The mapper enforces event lifecycle, current context, event/schedule access bounds, party size, seat assignment count/identity, issuer-role and key separation, current roster pinning, signed delegation, and detached display metadata. Date/session inclusion redemption scopes are intersected with each ticket's access. Paid add-ons are not granted by a purchase reference: the host must independently verify settlement before any future paid-inclusion flow. The eligibility evaluator reads MajikTicket's authenticated context envelope and fails closed for stale/missing context, incompatible lifecycle/admission, out-of-scope access, seating or inclusions. It does not perform atomic quota consumption, seat locking or redemption.

`EventAuthority.createTicketSigningProvider()` composes the event's private authority key with separately supplied application signer bindings without returning the underlying event key. The host supplies the same provider to MajikTicket's signer and authority ports and independently provisions the trust anchor/bundle to its verifier/scanner side.

Regression coverage added for mapper/issue parity, paid add-on rejection, access narrowing, malformed context envelopes, signed bootstrap, issuer delegation/revocation and dual-control key rotation. Run `npm run check` locally before considering Task 5 verified; no CI/workflow changes are part of this task.


## Task 5 verification follow-up (2026-12-24)

The first reported Windows `npm run check` run found mapper metadata/type inference issues, exact-optional context-provider typing, JSON object-index narrowing in both canonicalizers, an incomplete EventAuthority test double, and four mapper-test failures caused by a fixture without a physical venue. The PR #8 follow-up commit `2c910d1` addresses those reported items: it imports the event-specific metadata type, derives the ticket attendance mode from the validated event admission after checking the caller value, uses an explicit function-or-undefined private field, narrows JSON objects to readonly string-keyed records before indexing, reuses the complete shared EventAuthority fixture, and supplies a parsed physical venue to mapper tests. These fixes are pushed, but the full Windows `npm run check` has not yet been rerun; keep Task 5 verification open until the fresh result is reported.


## Task 5 verification follow-up — exact optional fields and access boundary (2026-12-24)

The next Windows `npm run check` run reported an exact-optional-property mismatch while assembling optional ticket holder, transfer and supersession policies, plus a negative test that did not actually request broader access. The mapper now reads each optional value once, narrows away `undefined`, and only then includes the property in the MajikTicket draft. The mapper test now configures the event allowlist for April 1 only while retaining both dates in the event schedule; its April 1–2 ticket request therefore exercises a genuine access expansion and must be rejected. The fix is committed to PR #8, but the complete Windows check has not yet been rerun.


## Task 5 verification follow-up — isolated restricted-access fixture (2026-12-24)

The latest Windows run reached Vitest with 193 tests passing but the mapper test suite failed during module setup: the shared event fixture had been narrowed to April 1 while its included benefit still declared per-date redemption on April 1 and April 2. The domain correctly rejects benefits that exceed the event's own allowlist. The fixture has been corrected without weakening validation: the shared event again uses both scheduled dates so the inclusion-projection test retains its two-date-to-one-date narrowing case, while the access-expansion test now uses a separate one-date event whose included benefit is also limited to April 1. Its attempted two-date ticket request is genuinely outside that event's configured access. The test-fixture correction is merged. The final complete build/test run is tracked once in the Phase 11 pre-release gate.


## Phase 7 consolidated implementation (PR #9)

The single Phase 7 PR completes the persistence boundary: strict MAJIKEVENT V1 serialization and parsing, deterministic wire encoding, typed byte/digest preservation, key-free event snapshots, lifecycle/schedule history validation, safe encrypted MajikKey registry persistence, locked restore, an atomic-uniqueness repository interface, and a Node filesystem adapter with cross-process exclusive locking, an atomic manifest commit point, integrity-checked immutable payloads, and key-rotation-aware fingerprint indexes. Browser and database adapters remain host-specific because their transaction and concurrency guarantees depend on the consumer. A clock abstraction is deferred until a behavior actually needs an injected clock. Phase 7 implementation and regression fixes are merged; the current Windows check is tracked in the Phase 11 pre-release gate.

## PR #9 verification follow-up — TypeScript and Node adapter test fixes (2026-12-24)

The latest Windows `npm run check` reported seven TypeScript errors and one test-suite loading failure. The implementation corrections are:

- The V1 protocol handler now explicitly types its binary parse input and typed snapshot serialization input. This preserves the generic handler contract without relying on contextual parameter inference through `Object.freeze()`.
- Lifecycle history replay now passes the untrusted record to `transitionEventLifecycle()` as `unknown`; the existing `parseEventLifecycleTransitionInput()` remains the single runtime validation boundary. The unnecessary unsafe cast and import are removed.
- The Node repository test imports now traverse three parent directories from `test/adapters/node` to the repository-root `src` directory.
- The shared EventAuthority test double now implements the key-free `toSnapshot()` contract and a fail-closed `toPersistenceKeyJSON()` stub. Tests that need real encrypted key persistence continue to use real authorities.

The supplied run reached 212 passing assertions across 22 suites; the remaining suite failed during module loading because its source imports resolved under `test/src`. The source-import correction is merged; final runtime verification is tracked in the Phase 11 pre-release gate.

## Phase 8 consolidated implementation (PR #10)

The single Phase 8 PR establishes the supported ESM package surface: a curated root API in `src/index.ts`, a stable domain facade in `src/majik-event.ts`, and an explicit Node-only `@majikah/majik-event/node` entry for the filesystem adapter. The package export map and packed-file allowlist make those entry points deliberate and keep internal source paths out of the supported contract.

The same PR adds public-root type/runtime coverage, a package verification command that imports built entry points and checks `npm pack --dry-run`, generated API export inventory, `API_REFERENCE.md`, `SECURITY.md`, and `CHANGELOG.md`. It does not add a CommonJS build, claim browser-specific support, add database storage without a consumer contract, or fold the separate Phase 6 issuance-coordinator/redemption gate into this release phase.

Phase 8 package/API implementation is merged. Runtime verification is tracked in the Phase 11 pre-release gate; no CI workflows or GitHub Actions files are part of this work.

## PR #10 verification follow-up — static factory wrapper (2026-12-24)

The first reported Windows Phase 8 test run passed 221 assertions and failed one root-export test because it compared `MajikEvent.create` by reference to `createMajikEvent`. The static class method is a wrapper that delegates to the same async factory implementation; it is not the same JavaScript function object. The direct alias `createEvent` remains reference-identical to `createMajikEvent`. The root export test and package self-import verifier now assert that the static method is callable, while the existing factory test exercises its behavior. The corrected test contract is merged; final runtime verification is tracked in the Phase 11 pre-release gate.


## PR #10 verification follow-up — npm 12 pack JSON output (2026-12-25)

The supplied Node 26.15.1 run completed the test phase and package build, then failed when the package verifier assumed `npm pack --dry-run --json` always returned a one-element array. npm 12 changed this output to an object keyed by package name; npm 11 and earlier retain the array form.

The verifier now normalizes both formats, requires exactly one manifest matching `@majikah/majik-event`, validates the manifest's files array, and includes compatibility assertions for both shapes. The npm pack compatibility fix is merged; final runtime verification is tracked in the Phase 11 pre-release gate.


## Phase 6 consolidated implementation — PR #11

The consolidated Phase 6 change adds public issuer-side `EventTicketLifecycle`, scanner-only `EventTicketAdmissionService`, and lightweight `EventTicketVerifier` compositions over MajikTicket 1.0.0. It uses MajikTicket's existing coordinator, issuer, verifier, redeemer, receipt-signer port, and redemption-store contract rather than implementing a second ticket protocol.

Eligibility now requires the scanner's independently configured EventId and the actual date or session being admitted; a configured gate must also match. The verifier rejects missing, malformed, accessor-backed, inherited, or mismatched scan context. Issuer construction checks the authenticated manifest, signer roster, authority identity, and current bounded issuer delegation. Receipt signing uses a distinct identity from every authority/issuer/staff/holder signer.

The new end-to-end test exercises coordinated issuance/finalization, canonical ticket serialization, independent scanner verification, atomic ticket-wide redemption and exact attempt replay through MajikTicket's Node FileRedemptionStore. The store is same-host only; no distributed coordination, per-date/session/inclusion quota counter, seat inventory, or payment settlement service is added. The full Windows `npm run check` remains a required verification gate.

## PR #11 verification follow-up — 2026-12-25

The first reported Windows Phase 6 run exposed optional profile-storage typing, the undeclared admission-options interface, an attendance-entitlement union mismatch, a test import of a MajikTicket adapter that is not in the 1.0.0 root export surface, and a non-monotonic fixed-time test fixture. The branch now corrects those type boundaries, signs test receipts through the supported Majik Signature API, and derives event, issuer-delegation, trust, and retry timestamps from the runtime clock.

The implementation is merged; final Windows execution and generated API inventory review are tracked in the Phase 11 pre-release gate.

## PR #11 verification follow-up — authenticated roster time (2026-12-25)

The next Windows run passed type checking and reached the Phase 6 end-to-end test. The failure was a fixture-clock ordering mismatch: the issuer delegation manifest is timestamped using the system clock, while the injected lifecycle clock remained one second earlier. The fixture now reads the exact signed manifest `issuedAt` and advances the injected clock beyond it before lifecycle construction. This retains the exact ticket-pinned roster and delegation checks; it does not bypass trust resolution.

The implementation is merged; final runtime execution is tracked in the Phase 11 pre-release gate.

## Phase 9 — Stabilization and release readiness

Phase 9 closes the gap between merged implementation and a verifiable release candidate. It is a stabilization phase, not a new product-feature phase.

Completed and merged on `main` across the Phase 9 stabilization and security-hardening closeout:

- Pin `@majikah/majik-ticket@1.0.1` exactly and synchronize the package lockfile.
- Bound dangerous MajikKey JSON object traversal by depth, node count, per-string length, and aggregate string content; reject hostile reflection traps without evaluating getters.
- Restrict construction of `EventTicketVerifier`, `EventTicketAdmissionService`, and `EventTicketLifecycle` to the internal factory token path so callers cannot bypass the trust-preflight factories by invoking constructors directly.
- Add regression tests for bounded dangerous JSON, factory construction, and concurrent saves from independent Node repository clients.
- Correct the portable `EventRepository` documentation to acknowledge the existing same-host Node filesystem adapter.
- Reconcile active documentation and add root agent guidance.
- Keep `npm run docs:api`, the complete Windows `npm run check`, minimum-supported-Node verification, and release validation as explicit outstanding gates.

### Schedule revision and tamper-evidence boundary

Schedule revisions remain monotonically numbered and link to their exact predecessor revision. MajikEvent V1 does not add a second schedule-specific digest chain. The tamper-evident published history is the signed MajikTicket authority-context update chain, whose context updates link to predecessor digests. Restored schedule revisions are structurally replay-validated; they are not independently cryptographically authenticated outside the signed authority-context history. This avoids changing the existing MAJIKEVENT V1 wire format in a stabilization release.

### Explicitly deferred

Database/browser storage adapters, distributed redemption, atomic seat inventory, per-date/session/inclusion consumption ledgers, payment settlement, browser-specific package output, and benefit fulfillment remain out of scope until a concrete consumer defines those contracts.

## Phase 10 — Lifecycle, metadata, ticketing, and architecture acceptance

Consolidate the remaining public-contract acceptance matrix in one reviewable change. Bind moved-event references to exact replacement schedule/venue revisions at the aggregate boundary. Make cancellation an explicit asynchronous operation that signs the cancelled event context and rolls back local lifecycle state if publication fails; ticket revocation remains separate. Keep EventMetadata display-only by rejecting authority-bearing fields and close secret-name suffix bypasses. Strengthen public type tests for custom metadata, exclusive party-size input, exact event-entry@1 draft compatibility, and root imports; extend ticket mapping coverage across event categories and plus-one/plus-two semantics.

Implementation and regression coverage were merged in PR #13. Windows commands, minimum Node.js 22.12.0 verification, and release/package review remain part of the single final release gate below. No CI workflow or release publication is included.


## Phase 11 — Adversarial security hardening (PR #14)

The security-hardening milestone is merged. It closes the key-source, aggregate-construction, signing, repository-record, and scanner-eligibility acceptance set without changing the MAJIKEVENT V1 wire format or adding a new ticket protocol.

- Validate the supported BIP-39 word counts and pinned MajikKey mnemonic-language allowlist before derivation; enforce a bounded 16–4096 character vault-passphrase policy. The minimum length is a policy floor, not an entropy estimator.
- Bound dangerous MajikKey JSON by input length, depth, node count, per-string size, and total string content; reject proxy/reflection traps and accessor-backed input without invoking getters.
- Sanitize key-import failures; keep raw private keys, mnemonics, passphrases, and dangerous JSON out of event output, ticket metadata, public identity descriptors, and logs.
- Require the internal construction token for aggregate reconstruction and freeze security-sensitive runtime classes/prototypes.
- Reject hostile/accessor-backed repository save records, copy bounded serialized bytes before persistence, and fail closed when an adopted signing key is locked externally.
- Cover stale, forked, missing, and mismatched event-ticket context with adversarial tests.

## Pre-release verification and sign-off

Implementation completion is not the same as release verification. The following commands must be run against the final closeout PR head using the locked dependencies:

1. On Windows with Node.js 22.12.0 (the declared minimum): `npm ci`, `npm run docs:api`, and `npm run check`.
2. Repeat the complete check on the current development Node.js runtime.
3. Review and commit the exact generated export inventory in `API_REFERENCE.md`; inspect the built root and `/node` entry points and the npm pack file list produced by `npm run check`.
4. Review dependency/package contents and confirm no release version, tag, or publication is created until all gates pass.

No CI workflow, GitHub Release, version bump, or npm publication is part of this closeout. The package remains `0.1.0` / Unreleased until the release owner signs off the gates.

## V1 scope boundary (accepted deferrals)

The V1 implementation is feature-complete within its documented responsibilities. Database/browser persistence, browser-specific output, distributed scanner/redemption coordination, seat inventory transactions, per-date/session/inclusion consumption ledgers, payment settlement/refunds, benefit fulfillment, contest submissions/judging/scoring/voting, event hosting, marketplace/storefront, analytics, and the future `MajikEventManager` remain intentionally outside the SDK's V1 implementation. The host application and MajikTicket own the explicitly documented responsibilities; these are not open V1 release tasks.
