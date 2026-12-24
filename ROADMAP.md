# MajikEvent Roadmap

**Current status (2026-12-24):** Package/protocol foundation (PR #4) and lifecycle/authority foundation (PR #5) are merged. The expanded event-domain implementation (Task 3) is under PR #6 (`feat/event-composable-domains`). Follow-up fixes cover normalized schedule output types, partial content construction, and removal of an unused schedule-amendment type import, and explicit Node URL imports for the DOM-free build; rerun `npm run check` to verify.

| Phase | Milestone | Status |
| --- | --- | --- |
| 0 | Repository initialization, domain design, masterplan, checklist, roadmap | Completed |
| 1 | TypeScript package foundation and shared identity contracts | Completed (PR #4) |
| 2 | MajikEvent aggregate and event lifecycle | In review (Task 3) |
| 3 | EventAuthority composed with a dedicated MajikKey | In progress (PR #5) |
| 4 | Schedule, sessions, venue, and event content | In review (Task 3) |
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

PR #5 established the explicit lifecycle state machine and aggregate shell. Task 3 adds validated details/category/visibility and the composable MajikEvent domain aggregate; this layer is awaiting local verification and PR review.

### Phase 3 — Event-owned key

PR #5 added EventAuthority's private MajikKey ownership boundary and strict explicit key-source parsing, including unlocked/core-complete instance validation and explicit dangerous-JSON handling. Actual create/generate/import flows, recovery-phrase handoff, exclusive key registry, and safe persistence remain open.

### Phase 4 — Event information domains

Task 3 adds stable event date/session IDs, named IANA time zones, optimistic schedule revisions, physical/online/hybrid venue values, reserved/GA/mixed seating, party admission, event-entry@1 benefits, and organizer/host/sponsor/tag/image/social-link content. Draft PR #6 also types validated schedule results with a required normalized sessions list and supports partial content input at the aggregate boundary. URL validation imports the WHATWG URL implementation from `node:url`, avoiding reliance on DOM library globals.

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

Progress record (2026-12-24): PR #4 and PR #5 are merged. Task 3 domain models, validators, aggregate operations, and tests are under Draft PR #6 (`feat/event-composable-domains`); local verification is not yet complete. Task 4 metadata/factory, Task 5 ticket issuance, Task 6 serialization, Task 7 public exports/integration, and Task 8 release hardening remain open. See docs/superpowers/plans/2026-12-24-majik-event-domain-expansion.md.
