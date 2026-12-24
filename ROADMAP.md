# MajikEvent Roadmap

**Current status (2026-12-24):** PRs #4–#6 are merged. Task 3's composable event-domain foundation is complete. Task 4 (EventMetadata, safe metadata conversions and the MajikKey-backed creation factory) is under PR #7 (`feat/event-metadata-factory`); local verification is pending.

| Phase | Milestone | Status |
| --- | --- | --- |
| 0 | Repository initialization, domain design, masterplan, checklist, roadmap | Completed |
| 1 | TypeScript package foundation and shared identity contracts | Completed (PR #4) |
| 2 | MajikEvent aggregate, lifecycle and metadata/factory | In progress (Task 4, PR #7) |
| 3 | EventAuthority composed with a dedicated MajikKey | Foundation completed (PR #5); factory in Task 4 |
| 4 | Schedule, sessions, venue, and event content | Completed (PR #6) |
| 5 | Signed authority context, schedule amendments, and key transitions | Planned |
| 6 | MajikTicket authority and event-entry@1 integration | Planned |
| 7 | Safe serialization, persistence ports, and runtime adapters | Planned |
| 8 | Security hardening, compatibility tests, documentation, and release | Planned |

## Milestone details

### Phase 0 — Design foundation

Establish the project boundaries and document the event-owned-key model. The first repository PR is documentation-only; it does not establish a compiled package or claim that APIs already exist.

### Phase 1 — Package foundation

Completed in PR #4: TypeScript ESM package, test/build configuration, pinned direct MajikTicket/MajikKey dependencies, protocol foundation, and shared identity contracts. Deliberate public root exports remain for Task 7.

### Phase 2 — Event core

PR #5 established the explicit lifecycle state machine and aggregate shell. PR #6 completed validated details/category/visibility and the composable MajikEvent domain aggregate. PR #7 adds the metadata projection and the factory that creates a dedicated MajikKey-backed EventAuthority.

### Phase 3 — Event-owned key

PR #5 added EventAuthority's private MajikKey ownership boundary and strict explicit key-source parsing. PR #7 implements generate, mnemonic, instance and explicitly dangerous-JSON factory paths, derives authority identity through MajikTicket's public MajikKeySigningProvider, and returns a generated recovery phrase only once. Bootstrap/delegation/rotation and safe persistence remain later work.

### Phase 4 — Event information domains

Task 3 adds stable event date/session IDs, named IANA time zones, optimistic schedule revisions, physical/online/hybrid venue values, reserved/GA/mixed seating, party admission, event-entry@1 benefits, and organizer/host/sponsor/tag/image/social-link content. PR #6 also types validated schedule results with a required normalized sessions list and supports partial content input at the aggregate boundary. URL validation imports the WHATWG URL implementation from `node:url`, avoiding reliance on DOM library globals.

### Phase 5 — Authority context

Compose MajikTicket's existing authority record and trust lifecycle. Implement append-only signed context revisions, schedule amendments, cancellation state, and key rotation without changing EventId.

### Phase 6 — Ticket compatibility

Supply MajikTicket's generic authority, signer roster, trust, context, and eligibility ports. Map event admission decisions to event-entry@1. Do not fork or modify MajikTicket protocol code.

### Phase 7 — Persistence and runtime adapters

Introduce repository and clock ports only where needed by actual behavior. Define versioned event serialization, with only encrypted MajikKey JSON allowed as persisted key state. Keep Node-specific storage outside the browser-safe root.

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
- **Phase 7 — Persistence and runtime adapters:** implement an independent event-domain protocol registry/dispatcher with strict V1 selection; shared pure helpers live under src/utils.
- **Phase 8 — Release:** expose src/majik-event.ts and src/index.ts public entry points, factories and quick aliases; verify strict type-level compatibility and package exports.

Progress record (2026-12-24): PRs #4–#6 are merged. Task 3 domain models, validators, aggregate operations, and scenario coverage are complete in PR #6. Task 4 metadata/factory implementation is under PR #7 (`feat/event-metadata-factory`); local verification remains pending. Task 5 ticket issuance, Task 6 serialization, Task 7 public exports/integration, and Task 8 release hardening remain open. See docs/superpowers/plans/2026-12-24-majik-event-domain-expansion.md.


## Task 4 compatibility note (2026-12-24)

MajikEvent draft metadata requires only a name and may omit `startsAt`. MajikTicket 1.0.0's event-shaped runtime metadata validator requires both `name` and `startsAt`. Parsing an unscheduled draft is supported, while projecting it to ticket metadata fails explicitly until a schedule start exists. The Task 5 ticket mapper must use scheduled event metadata and keep this boundary visible. MajikEvent metadata uses MajikTicket's public display-venue shape; online access URLs and credentials are not carried across. Custom extension values are JSON-only and the built-in price uses the actual MajikMoney class, matching MajikTicket 1.0.0's runtime validator; the SDK pins MajikMoney 2.2.0 directly. Embedded image byte payloads are capped at 64 KiB per image; MajikTicket does not define an aggregate metadata-byte cap, so Task 4 does not add one. Session timestamps also contribute to derived event-level start/end values. MajikTicket's reserved `metadataRefreshUrl` is rejected in this Task 4 contract rather than misclassified as a custom field.


## Task 4 verification follow-up (2026-12-24)

The first local `npm run check` run exposed three type mismatches and a Vitest runtime class-identity failure. PR #7 now constrains lifecycle result generics to `EventMetadataExtension`, preserves the aggregate's generic explicitly in the TicketMetadata conversion call, and returns the immutable MajikMoney value without wrapping it in TypeScript's `Readonly<T>` freeze overload. The first test-runner fix (key deduplication alone) was insufficient: Vitest externalized the published `@majikah/majik-ticket` package while transforming the direct MajikKey import, so the factory and Ticket adapter could evaluate separate runtime constructors. The configuration now inlines Ticket itself together with `@majikah/majik-key`, `@majikah/majik-signature`, and `@majikah/majik-contact`, while retaining MajikKey deduplication. This follows the dependency-inlining pattern used by MajikTicket's own test suite and keeps the adapter's strict `instanceof MajikKey` guard on the same runtime class as the factory. Rerun `npm run check`; verification remains pending until the local result is reported.
