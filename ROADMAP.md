# MajikEvent Roadmap

**Current status:** Documentation and architecture foundation is being proposed. No runtime implementation is claimed.

| Phase | Milestone | Status |
| --- | --- | --- |
| 0 | Repository initialization, domain design, masterplan, checklist, roadmap | In review |
| 1 | TypeScript package foundation and shared identity contracts | Planned |
| 2 | MajikEvent aggregate and event lifecycle | Planned |
| 3 | EventAuthority composed with a dedicated MajikKey | Planned |
| 4 | Schedule, sessions, venue, and event content | Planned |
| 5 | Signed authority context, schedule amendments, and key transitions | Planned |
| 6 | MajikTicket authority and event-entry@1 integration | Planned |
| 7 | Safe serialization, persistence ports, and runtime adapters | Planned |
| 8 | Security hardening, compatibility tests, documentation, and release | Planned |

## Milestone details

### Phase 0 — Design foundation

Establish the project boundaries and document the event-owned-key model. The first repository PR is documentation-only; it does not establish a compiled package or claim that APIs already exist.

### Phase 1 — Package foundation

Set up the TypeScript ESM package, tests, build, exports, runtime floor, and explicit MajikTicket/MajikKey dependency versions. Use the public MajikTicket API and its EventId type.

### Phase 2 — Event core

Implement the aggregate root and event-specific value objects for details, category, visibility, and lifecycle. Keep the core free of database and network assumptions.

### Phase 3 — Event-owned key

Implement all four supported key sources: generated 24-word mnemonic, supplied 12/24-word mnemonic, unlocked MajikKey instance, and explicit MajikKeyDangerousJSON. Enforce core-key completeness, lock behavior, exclusive event ownership, and safe persistence.

### Phase 4 — Event information domains

Add stable schedule/session identities, time-zone-aware date modeling, physical/online/hybrid venues, and content records for hosts, sponsors, tags, images, and social links.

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

See docs/superpowers/plans/2026-12-24-majik-event-domain-expansion.md. This is a planning update, not a claim that runtime code or the milestones have shipped.
