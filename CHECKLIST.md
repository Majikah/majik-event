# MajikEvent Development Checklist

**Status (2026-12-25):** PRs #4–#12 are merged. Phase 9 stabilization is on `main`. Phase 10 lifecycle, metadata, ticketing, and architecture acceptance closeout is in review on `feat/lifecycle-metadata-ticket-acceptance`. Implementation acceptance items are checked only where code and regression coverage are present; Windows, minimum-Node, and release verification remain unchecked until evidence is available.

Use this checklist as the acceptance gate for implementation PRs. A checked item must be backed by code, tests, or reviewed documentation—not by an intention or an unverified example.

## Progress snapshot

- [x] PR #4: TypeScript ESM package, strict TypeScript/Vitest/build configuration, pinned direct MajikTicket and MajikKey dependencies, protocol V1 descriptor/registry/dispatcher and shared utilities.
- [x] PR #5: Explicit lifecycle transition matrix, immutable lifecycle history, moved-state confirmation guard, issuance lifecycle guard, EventAuthority private key ownership and explicit key-source validation.
- [x] Task 3 follow-up: parsed schedule output requires a normalized `sessions` array; internal aggregate construction accepts partial `EventContentInput` and fills all collections.
- [x] Task 3 follow-up: remove the unused `EventScheduleAmendmentInput` import from schedule validation.
- [x] Task 3 follow-up: import `URL` from `node:url` so the Node-targeted build does not rely on DOM library globals.
- [x] Task 4: event metadata accepts unscheduled drafts; TicketMetadata projection enforces MajikTicket 1.0.0's `startsAt` requirement.
- [x] Task 4: generate, mnemonic, instance and explicitly dangerous-JSON key-source paths use distinct inputs; only the generate path returns a recovery phrase.
- [x] Task 4: extension fields are JSON-only, built-in `price` is `MajikMoney`, and embedded image sizes are capped at MajikTicket 1.0.0's 64 KiB per-image limit (without inventing an aggregate metadata-byte cap).
- [x] Task 4: session-only schedule timestamps contribute to event-level metadata; unsupported Ticket-reserved `metadataRefreshUrl` is rejected.
- [x] Task 3: Domain models, validators, aggregate operations and requested event scenario matrix merged in PR #6.
- [x] Task 4 implementation: generic EventMetadata, safe custom extensions, detached TicketMetadata conversions, derived metadata projection and MajikKey-backed factory are implemented in PR #7.
- [ ] Task 4 verification: local `npm run check` result after the generic, MajikMoney typing and Vitest dependency-inlining fixes has not been reported.
- [x] Task 5 implementation: event-entry@1 draft mapping, high-level `issueTicket()`, signed authority bootstrap/context, issuer delegation/revocation, dual-control key rotation, trust/roster/context adapters and fail-closed eligibility are implemented on the PR #8 branch.
- [x] Task 5 verification follow-up fixes: resolve the first reported mapper type/import errors, exact-optional context provider assignment, canonicalizer object indexing, incomplete lifecycle authority test double, and missing physical venue in mapper fixtures (PR #8 commit `2c910d1`).
- [x] Task 5 verification follow-up: capture and narrow optional holder/transfer/supersession policy values before constructing exact-optional draft fields; correct the access-boundary test fixture so its two-date request exceeds the one-date event allowlist.
- [x] Task 5 test-fixture follow-up: preserve the two-date shared event/inclusion fixture for inclusion projection coverage, and isolate the one-date access-boundary case in a separate event with a matching one-date benefit scope.
- [ ] Task 5 verification: rerun `npm run check` in the Windows development environment after the isolated restricted-access fixture correction; TypeScript/typecheck reached Vitest, but the previous run failed during mapper-suite fixture setup and the build step did not run.
- [x] Phase 7 implementation: strict MAJIKEVENT V1 envelope, deterministic serialization, key-free snapshots, replay-validated restore, registry-only encrypted MajikKey persistence, EventRepository contract, and Node filesystem repository adapter are implemented in consolidated PR #9.
- [x] Phase 6 implementation: coordinated issuance, current authenticated trust validation, independent scanner verification, explicit event/date/session/gate eligibility, and ticket-wide redemption composition are implemented in consolidated PR #11; the lockfile now resolves MajikTicket 1.0.1.
- [ ] Phase 6 verification: run the complete Windows `npm run check` against merged `main` after the MajikTicket 1.0.1 dependency correction; no Windows result has been reported.
- [ ] Phase 7 verification: the latest full Windows `npm run check` against merged `main` has not been reported.
- [x] Phase 8 implementation: deliberate root/facade exports, separate Node adapter subpath, package export map, package verification, API reference, security policy, changelog and release docs are implemented in consolidated PR #10.
- [ ] Phase 8 verification: no independent Windows `npm run check` result for the merged package/API state was recorded. Preserve the release gate until that result is confirmed.
- [ ] Browser/database adapters remain deferred until a consumer defines runtime, transaction, durability and concurrency requirements.

## Phase 7 — persistence and repository contract

- [x] MAJIKEVENT V1 uses exact format/version selection; unknown future versions never fall back.
- [x] V1 envelope parser rejects duplicate object members, invalid UTF-8, truncation, unsafe object keys, malformed typed-value tags, cycles, accessors and structural/size overflows.
- [x] Serialization is deterministic UTF-8 JSON and preserves supported `Uint8Array` and MajikTicket digest values.
- [x] Persisted MajikKey uses registry-only `MajikKey.toJSON({ legacy: false })`; raw private-key fields and wire tags are forbidden in the key subtree.
- [x] MajikEvent snapshots exclude live key objects, mnemonics, passphrases and raw private material.
- [x] Restore reparses domain values, replays lifecycle history, checks schedule revision continuity, validates authority snapshot references, and reconstructs the MajikKey locked.
- [x] EventRepository contract documents atomic uniqueness for EventId and authority-key fingerprint, detached byte arrays, and conflict handling.
- [x] NodeFileEventRepository validates serialized event identity before indexing, serializes operations with an exclusive cross-process lock, commits through an atomic canonical manifest, verifies SHA-256 payload integrity, and supports same-event key rotation.
- [x] Node repository recovery removes unreferenced payloads and interrupted manifest temporary files while holding the repository lock.
- [ ] Browser/database storage adapters: defer until a consumer defines transaction, durability and concurrency requirements.
- [ ] Local `npm run check` verification for the consolidated PR #9.

## Repository foundation

- [x] TypeScript ESM package metadata and supported runtime are established.
- [x] Root exports expose only the intended public API; internal aggregate reconstruction helpers and validators are not re-exported.
- [x] MajikTicket, MajikKey and MajikMoney are direct, version-pinned dependencies.
- [x] The Node filesystem adapter is isolated under the explicit `/node` entry point; browser-specific support is not claimed.
- [x] README, masterplan, design, roadmap, and this checklist stay synchronized.
- [x] No placeholder API is described as implemented.

## Event identity and aggregate

- [x] MajikEvent is the aggregate root for one event occurrence.
- [x] EventId reuses MajikTicket's UUIDv4 EventId type.
- [x] AuthorityId, MajikKey fingerprint, AuthorityKeyId, and SignerId remain distinct.
- [x] Event lifecycle, visibility, category, and details are validated value objects.
- [ ] EventId remains stable through schedule amendments and authority-key rotation.
- [ ] A distinct event occurrence receives a new EventId and dedicated key.

## Event-owned MajikKey

- [ ] Generate path uses MajikKey.generateMnemonic(256) and creates a 24-word phrase.
- [ ] Generated and supplied mnemonic paths use MajikKey.create with a required vault passphrase.
- [ ] Valid 12-word and 24-word BIP-39 phrases are accepted.
- [ ] Generated recovery phrase is returned once and never retained in the event aggregate.
- [x] Existing MajikKey instance path requires an actual MajikKey instance.
- [x] Existing instance must be unlocked and core-complete.
- [x] MajikKeyDangerousJSON is accepted only through an explicit dangerous input mode.
- [ ] Dangerous JSON reconstruction uses MajikKey.fromDangerousJSON.
- [ ] Dangerous JSON and raw private material are never logged or stored as normal event state.
- [ ] One MajikKey fingerprint cannot be assigned to more than one event authority.
- [ ] Locked key operations fail closed; no silent fallback key is allowed.
- [ ] Safe persistence uses the encrypted MajikKey JSON representation.
- [ ] Restored keys start locked and require explicit unlock.

## Schedule, venue, and content

- [x] Schedule has a canonical IANA time zone.
- [x] Dates and sessions have stable IDs and strict boundaries.
- [x] Schedule revisions are monotonic and append-only.
- [x] Every schedule amendment links to its exact predecessor revision; the signed authority-context update chain supplies tamper-evident published history. A second schedule-specific digest chain is intentionally not part of MAJIKEVENT V1.
- [ ] ScheduleRevision is not confused with MajikTicket AuthorityContextReference.revision.
- [x] Physical, online, and hybrid venue forms are represented explicitly.
- [ ] Join credentials are excluded by the eventual event-metadata and ticket-serialization boundaries.
- [x] Hosts, sponsors, tags, images, and social links are display/content data only.

## MajikTicket compatibility

- [x] MajikEvent depends directly on MajikTicket; MajikTicket does not depend on MajikEvent.
- [x] Integration code imports MajikTicket contracts through public package-root exports; no internal package paths or copied protocol schemas are used.
- [x] EventAuthority composes its private MajikKey with MajikTicket's MajikKeySigningProvider without exposing the raw event key handle.
- [ ] Public authority identity construction is consolidated through MajikTicket's `createTicketAuthorityIdentity` helper; current factory identity resolution uses the signing provider's public authority resolver.
- [x] Authority records use MajikTicket's MajikKeyAuthorityRecordCrypto and purpose-separated signed record helpers.
- [x] The authority signer roster is included in signed manifests and authenticated by MajikTicket's AuthorityTrustService.
- [x] Trust resolution is delegated to MajikTicket's AuthorityTrustService; presented ticket bytes do not supply the trust root.
- [x] Context and roster adapters preserve MajikTicket's typed resolution results by delegating to the public resolver interfaces.
- [x] TicketEligibilityEvaluator compares the signed eventId with independently resolved current event context and fails closed when context is missing or stale.
- [x] Existing event-entry@1 is used; no event-entry@2 profile is introduced.
- [x] Signed event claims and unsigned display metadata remain separate; online join credentials are excluded from the context projection.
- [x] Ticket validity is caller-supplied and is not extended by schedule/context publication.
- [x] Ticket supersession references are passed through to MajikTicket unchanged.
- [x] Bootstrap creates an out-of-band trust anchor, signed manifest, initial status record and event-entry context.
- [x] Issuer delegation binds the issuer principal to a distinct issuer-role signer and bounded `ticket.issue` scope; revocation appends a new signed manifest.
- [x] Key rotation uses old-key transition authorization plus new-key proof/activation, rejects key reuse, and locks the prior key.
- [x] Ticket mapping constrains party size, seat assignments, date/session access and inclusion redemption scopes.
- [x] Paid add-ons are not included without separately verified settlement; purchase references are not payment proof.
- [ ] Full issuance-coordinator integration against real issuer/authority providers and a complete finalized-ticket flow remain a later compatibility verification gate.
- [ ] Atomic seat/inclusion quotas and redemption remain application/MajikTicket responsibilities, not implemented by this mapper/evaluator.

## Security and adversarial tests

- [ ] Invalid checksum or unsupported mnemonic word count is rejected.
- [ ] Invalid mnemonic language is rejected.
- [ ] Missing or weak vault passphrase is rejected by MajikKey validation.
- [ ] Locked MajikKey instance is rejected as an event creation source.
- [ ] Incomplete/legacy MajikKey without required core keys is rejected.
- [ ] Malformed, oversized, or inconsistent dangerous JSON is rejected.
- [ ] Conflicting dangerous secret fields are rejected by MajikKey and never bypassed.
- [ ] Reuse of one MajikKey fingerprint across multiple events is rejected by the event repository/registry.
- [ ] External locking of the adopted key causes signing to fail closed.
- [ ] Wrong event, wrong date/session, stale context, missing context, and forked context never pass eligibility.
- [ ] No raw private key, mnemonic, vault passphrase, or dangerous JSON appears in serialized event output, errors, logs, or ticket data.
- [ ] Public identity descriptors contain public material only.

## Documentation and release

- [x] TypeScript API export-inventory generator is implemented for the package root and Node entry points through `npm run docs:api`.
- [ ] Run `npm run docs:api` and commit its complete export inventory before publishing the package.
- [x] Public entry points, aggregate methods, factory/key-source variants, authority methods, ticket inputs, persistence contracts and operational boundaries are documented in `API_REFERENCE.md`.
- [x] SECURITY.md documents key custody, dangerous JSON handling, trust provisioning, ticket/admission boundaries and repository operational limits.
- [x] Architecture documentation preserves the one-way MajikEvent → MajikTicket dependency direction.
- [ ] Compatibility tests run against the exact supported MajikTicket and MajikKey versions.
- [ ] npm run typecheck passes.
- [ ] npm test passes.
- [ ] npm run build passes.
- [ ] npm run test:package passes after the package build and package import/pack checks are run locally.
- [x] CHANGELOG.md states the current implementation scope and explicitly lists unsupported/deferred capabilities.


## Additional MajikTicket V1 compatibility gates

- [x] The event-owned MajikKey is configured only as the event authority signer; issuer bindings are separately supplied.
- [x] Every ticket issuer uses a separate issuer principal, signer ID, authority key ID, and MajikKey fingerprint/account.
- [x] Authority and issuer signer IDs and authority key IDs are distinct; no MajikKey fingerprint is reused across those roles.
- [x] The signed authority manifest explicitly delegates each issuer for the ticket-issuance scope and a bounded validity interval; lifecycle construction checks that delegation at the current clock time.
- [x] The authenticated roster includes the event authority and every configured issuer/staff/holder signer; configured descriptors must match the authenticated roster.
- [x] The root trust anchor is accepted as out-of-band input, independent from tickets and replaceable bundles.
- [x] The rollback checkpoint is required as a separate input from the replaceable trust bundle; persistence of that checkpoint remains a host-application responsibility.
- [x] The initial cumulative status snapshot and event-entry@1 authority-context snapshot are validated through the authenticated trust bundle.
- [x] AuthorityTrustService is used for local validation; MajikEvent/host application owns publication, storage, distribution, and scanner provisioning.
- [x] Issuance uses MajikTicketIssuanceCoordinator and MajikTicketIssuer for mandatory authority and issuer proof collection.
- [x] Verification uses MajikTicketVerificationService and MajikTicketVerifier with independent trust, roster, status, authority-context, and event eligibility resolvers.
- [x] A valid verification result is not treated as proof of unused redemption allowance or completed admission; redemption is an explicit subsequent operation.
- [x] Redemption uses MajikTicketRedeemer with an application-configured RedemptionStore and separate TicketRedemptionReceiptSigner; the same attempt is reused for exact retries in the end-to-end test.
- [x] In-person/online/hybrid issuance routes through MajikTicket's matching convenience helpers; tests prove each receives `profileData` without caller-supplied `attendanceMode`, while the generic event-entry mapper retains the full entitlement shape.
- [x] V1 date/session/inclusion quota limitations are documented; per-date, per-session, or per-inclusion usage is enforced only by an application-owned atomic transaction/store.
- [x] Paid-add-on purchaseRef is not treated as payment proof; settlement is verified by the host before granting an inclusion.
- [x] Node FileRedemptionStore is documented as same-host only, not global/distributed coordination.
- [x] Scanner verification requires independently configured expected EventId and actual date or session; configured gate restrictions require the scanned gate to match.


## Expanded event-use-case acceptance

- [x] One MajikEvent aggregate models seat-based events, concerts, online/hybrid events, multi-day events, freebies/giveaways, plus-one/two/more, theater, movie-house screenings, clubs, seminars and contests without per-category subclasses.
- [x] One event composes reserved seating, general admission, attendance mode, dates/sessions, party admission and benefits.
- [x] Seat assignments are consistent with partySize; seat claims do not imply inventory locks, booking or prevention of host-side double allocation.
- [x] Movie screenings, theater performances, club nights and seminar tracks use stable session IDs.
- [x] partySize includes the primary attendee; additionalGuests is mutually exclusive and normalizes to additionalGuests + 1.
- [x] Benefits/freebies map to existing MajikTicket signed inclusions and do not claim V1 per-inclusion atomic consumption.
- [ ] Contest admission/participant access is supported; contest submission, judging, scoring, voting and prize operations remain separate.

## Lifecycle acceptance

- [x] EventStatus is draft | scheduled | ongoing | postponed | moved | cancelled | completed.
- [x] Every transition is checked against the allowed transition matrix and appended to lifecycle history.
- [x] moved identifies schedule, venue or combined movement and links to the aggregate's exact current replacement revision; confirmation rejects stale replacements.
- [x] cancelled and completed are terminal in V1.
- [x] Local clock passage does not silently mutate status.
- [x] Draft, postponed, pending moved, cancelled and completed events reject new ticket issuance.
- [x] Cancellation is performed through cancelAndPublishContext(), which publishes the signed cancelled context and rolls lifecycle back if publication fails; ticket revocation remains a separate MajikTicket status update.

## EventMetadata acceptance

- [x] EventMetadata<TCustom> separates required/optional fields and supports caller-typed safe extensions.
- [x] name is required; startsAt and other schedule fields remain optional for unscheduled drafts.
- [x] eventMetadataToTicketMetadata, parseEventMetadata and eventMetadataFromTicketMetadata are pure and public.
- [x] event.toTicketMetadata(), MajikEvent.parseMetadata() and MajikEvent.fromTicketMetadata() are public.
- [x] Conversions return detached snapshots and preserve safe custom values.
- [x] Parsing rejects reserved-key collisions, unsafe prototypes/accessors/cycles, unsupported values, authority-bearing display fields, and secret-bearing property names including secret-looking *Id / *Ref fields.
- [x] Metadata never authorizes admission, payment, ownership, cancellation, schedule state or online access.

## Ticketing and manager boundary

- [x] MajikEvent has a direct @majikah/majik-ticket dependency and imports only its public root API.
- [x] event.issueTicket(ticketSdk, input) delegates to MajikTicket.issueEvent() and returns PendingTicket.
- [x] event.toTicketDraftInput(input) returns the exact TicketProfileDraftInput<"event-entry", EventTicketMetadata> public input type.
- [x] High-level and low-level paths produce equivalent event-entry@1 draft inputs.
- [x] Event-owned authority key and delegated issuer identity/key remain distinct.
- [x] Additional proofs and finalization remain MajikTicket responsibilities.
- [x] No MajikEventManager class or placeholder export is included in this scope.

## Protocol, layout and type-safety acceptance

- [x] Event-domain protocol is independent of MJKTIX and implements explicit V1 dispatch only.
- [x] Unknown versions and malformed descriptors fail without fallback parsing.
- [x] src/core owns domain, identity, ports, protocol, services and validation.
- [x] src/utils is the single home for shared pure helpers.
- [x] src/adapters/majik-ticket uses MajikTicket public root exports.
- [x] src/majik-event.ts exposes facade, factories and quick aliases; src/index.ts is the root public barrel.
- [x] strict TypeScript, noImplicitAny and exactOptionalPropertyTypes are enabled.
- [x] No explicit or inferred any is introduced; untrusted data is unknown until validated.
- [x] Type-level tests cover metadata extensions, mutually exclusive party inputs, ticket input compatibility and root imports.
- [x] Integration tests cover the required event-use-case matrix and combined capabilities.


### Task 4 local-check follow-up

- [x] Correct `EventLifecycleTransitionResult<TCustom>` to use the same `EventMetadataExtension` generic constraint as `MajikEvent<TCustom>`.
- [x] Pass `TCustom` explicitly through `toTicketMetadata()` to avoid TypeScript inference widening the metadata intersection.
- [x] Avoid `Object.freeze()`'s `Readonly<MajikMoney>` return type around MajikMoney's private-field value object.
- [x] Inline the published `@majikah/majik-ticket` adapter and its `@majikah/majik-key`, `@majikah/majik-signature`, and `@majikah/majik-contact` dependency graph in Vitest, while deduplicating MajikKey so the adapter and factory share one runtime constructor.
- [ ] Verify `npm run check` in the Windows development environment.

### PR #9 local-check follow-up — protocol typing and Node test resolution

- [x] Give V1 handler methods explicit input types under strict TypeScript.
- [x] Keep lifecycle snapshot input untrusted until the existing lifecycle parser validates it; remove the unsafe cast.
- [x] Correct Node adapter test imports to resolve from the repository root.
- [x] Complete the shared EventAuthority fixture with snapshot and persistence-key methods.
- [ ] Rerun the complete Windows `npm run check` against the updated PR head and record the result.

### Phase 8 consolidated release implementation — PR #10

- [x] Create a deliberate package root in `src/index.ts` and a stable domain facade in `src/majik-event.ts`.
- [x] Export the Node filesystem repository only through `@majikah/majik-event/node`; do not expose it from the root API.
- [x] Add ESM `exports`, `types`, `main`, and package `files` metadata.
- [x] Add root API runtime and generic-type tests; update existing public API tests to import through the root entry.
- [x] Add `npm run docs:api` to generate a complete export inventory from the package entry points.
- [ ] Run the generator and commit the generated export list in `API_REFERENCE.md`.
- [x] Add `npm run test:package` to build, import the real package self-reference, and verify the npm pack contents.
- [x] Add API, security, and changelog documentation.
- [ ] Run `npm run check` on Windows and resolve all type, test, build, and package verification failures.
- [ ] Confirm package tarball contents and dependency compatibility locally before any public release.

### PR #10 verification follow-up — static factory wrapper (2026-12-24)

- [x] Keep the direct alias identity assertion: `createEvent === createMajikEvent`.
- [x] Check `MajikEvent.create` as a callable static convenience wrapper, not as the same function object as the free factory.
- [x] Apply the same correction to the built-package verification script.
- [ ] Rerun `npm run check` on Windows after this assertion-only correction; the submitted run had 221 passing tests and one failing root-export assertion.


### PR #10 verification follow-up — npm 12 pack JSON output (2026-12-25)

- [x] Normalize `npm pack --dry-run --json` output from both npm 11-and-earlier arrays and npm 12 package-name keyed objects.
- [x] Require exactly one manifest for `@majikah/majik-event`, with a matching package name and a files array.
- [x] Add regression assertions for both supported npm output shapes.
- [ ] Rerun the complete Windows `npm run check`; the supplied run reached package verification and failed only because the verifier assumed the pre-npm-12 JSON shape. Phase 8 remains unverified until the updated full check succeeds.


### Phase 6 consolidated lifecycle implementation — PR #11

- [x] Add `EventTicketLifecycle` to compose MajikEvent mapping with MajikTicket coordinator, issuer, verifier, and redeemer.
- [x] Add independent `EventTicketVerifier` and scanner-only `EventTicketAdmissionService`; scanner construction accepts public trust, a host store, and receipt signer rather than the event or issuer private keys.
- [x] Validate the out-of-band trust anchor, independently supplied checkpoint, authenticated current manifest/roster/status/context, and exact configured signer descriptors before issuing.
- [x] Require an issuer signer distinct from the event authority and check the signed `ticket.issue` delegation at the injected current time.
- [x] Enforce receipt-signer signer ID, key ID, and key fingerprint separation from authority, issuer, staff, and holder identities.
- [x] Require independently supplied EventId plus actual date or session; enforce configured gate against scanner gate context.
- [x] Reject malformed, inherited, accessor-backed, symbol-bearing, or otherwise unsafe scanner context without invoking getters.
- [x] Exercise issuance, finalization, canonical serialization, scanner-side verification, two atomic ticket-wide redemptions, and exact retry replay against MajikTicket's Node FileRedemptionStore in an end-to-end test.
- [ ] Run `npm run check` on Windows against the PR #11 head and resolve every type, test, build, and package-verification failure.
- [ ] Run `npm run docs:api` and commit the regenerated public export inventory.

## PR #11 verification follow-up — first Windows run (2026-12-25)

The first reported Phase 6 Windows `npm run check` exposed exact-optional profile-field typing, the missing `EventTicketAdmissionOptions` interface, the event-entry attendance union mismatch, an import of a MajikTicket adapter not exported by MajikTicket 1.0.0, and a fixed bootstrap timestamp later than the system clock used by issuer delegation. The follow-up defines the exported options contract, uses an explicit optional union for private registry storage, validates and narrows the complete attendance entitlement shape, implements receipt signing in the test through the Majik Signature public API, and makes event/delegation/trust fixture times runtime-relative.

- [ ] Rerun the complete Windows `npm run check` against the updated PR #11 head.
- [ ] Run `npm run docs:api` and commit the generated public export inventory.

## PR #11 verification follow-up — roster timestamp alignment (2026-12-25)

The next reported Windows run passed TypeScript and 234 of 235 tests, then failed when lifecycle signer preflight requested the newly delegated roster at the injected test time. `EventAuthority.delegateIssuer()` timestamps its signed manifest using the system clock; the fixture's injected clock was still one second before that manifest. The test now advances its injected clock to one second after the exact signed delegation-manifest timestamp before constructing the lifecycle. The trust resolver and historical-roster authorization checks remain enabled.

- [ ] Rerun the complete Windows `npm run check` against the updated PR #11 head.

## Phase 6 upstream dependency correction — resolved (2026-12-25)

The signer-trust forwarding defect was corrected upstream in [MajikTicket PR #52](https://github.com/Majikah/majik-ticket/pull/52) and released as MajikTicket 1.0.1. The correction forwards the ticket-pinned roster version/digest, signer role/principal, issuer `ticket.issue` scope, and frozen `snapshot.issuedAt` to trust resolution.

- [x] Merge the upstream signer-trust correction.
- [x] Adopt the corrected MajikTicket 1.0.1 release and synchronize the dependency lockfile.
- [ ] Rerun the complete Windows `npm run check` and `npm run docs:api` against the current Phase 9 PR head.

## Phase 9 — stabilization and release readiness

- [x] Pin `@majikah/majik-ticket@1.0.1` exactly in package.json and package-lock.json.
- [x] Bound dangerous MajikKey JSON object imports by depth, node count, per-string length, and aggregate string content.
- [x] Reject proxy/reflection failures and accessor-backed JSON without invoking getters.
- [x] Restrict EventTicketVerifier, EventTicketAdmissionService, and EventTicketLifecycle construction to their internal factory token path.
- [x] Extract and regression-test attendance-helper routing without directly constructing the lifecycle service.
- [x] Add concurrent-save coverage for independent NodeFileEventRepository clients sharing one directory.
- [x] Correct EventRepository documentation to describe the shipped same-host Node adapter and its operational scope.
- [x] Reconcile active README, roadmap, checklist, masterplan, API reference, security policy, and changelog with the merged Phase 6–8 state.
- [x] Add root AGENTS.md guidance for architecture, security, dependency, and verification conventions.
- [ ] Run `npm ci` on the Windows development environment after this PR's lockfile changes.
- [ ] Run `npm run docs:api` and review/commit any generated export inventory change.
- [ ] Run the complete Windows `npm run check`; do not mark Phases 6–8 release-verified until it passes.
- [ ] Run the complete checks on Node.js 22.12.0 and the current development runtime.
- [ ] Review the package tarball and perform final release-readiness review before publishing.

### Phase 9 scope decisions

Schedule revisions use monotonically increasing revision numbers and exact predecessor revision links. Published tamper-evident event history is carried by MajikTicket's signed authority-context chain and its predecessor digests; MAJIKEVENT V1 does not introduce a second schedule-specific digest chain. Restored schedule revisions are structurally replay-validated and are not independently authenticated outside the signed context history.

Browser/database adapters, browser builds, distributed redemption, seat inventory, per-date/session/inclusion quota ledgers, payments, refunds, and benefit fulfillment remain deferred until a concrete application defines the required guarantees.

## Phase 10 — lifecycle, metadata, ticketing, and architecture acceptance

- [x] Aggregate move transitions are bound to current schedule/venue replacement revisions; stale move confirmation cannot re-open ticket issuance.
- [x] Aggregate cancellation requires successful signed authority-context publication; failed publication restores the prior lifecycle.
- [x] Metadata rejects authority-bearing display fields and closes the secret-name reference-suffix bypass.
- [x] Public root type tests assert caller extension typing, exact event-entry@1 draft input compatibility, PendingTicket return type, and mutually exclusive party-size inputs.
- [x] Integration coverage maps built-in event categories through the same MajikTicket event-entry@1 profile and tests plus-one/plus-two total party sizing.
- [ ] Windows verification: npm ci, npm run docs:api, and npm run check on the PR head.
- [ ] Minimum supported Node.js 22.12.0 verification and current runtime verification.
- [ ] Final package/tarball and release review; no publication is authorized by this implementation PR.


## Phase 11 — security hardening implementation

- [x] Enforce the MajikEvent 16–4096 character vault-passphrase policy and the pinned MajikKey mnemonic-language allowlist before key derivation.
- [x] Sanitize key-import failures; require the module-private aggregate construction token and freeze security-sensitive runtime prototypes.
- [x] Reject accessor-backed repository records without invoking getters and bound serialized payloads before decoding.
- [x] Add adversarial coverage for checksum-invalid mnemonics, dangerous secret conflicts, secret egress, externally locked signing keys, and stale/forked/missing contexts.
- [ ] Run `npm ci`, `npm run docs:api`, and the complete `npm run check` on the PR head; do not mark the acceptance checklist above complete until execution passes.
