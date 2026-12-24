# Changelog

All notable changes to MajikEvent are documented here. This project follows semantic versioning once a public release is published.

## Unreleased

### Added

- Deliberate ESM package-root API through `@majikah/majik-event`.
- Stable `src/majik-event.ts` domain facade and root declaration entry point.
- Explicit Node filesystem adapter entry point through `@majikah/majik-event/node`.
- Generated public-export inventory and TypeScript API reference.
- End-to-end `EventTicketLifecycle`, `EventTicketVerifier`, and scanner-only `EventTicketAdmissionService` compositions over MajikTicket 1.0.0.
- Independent scanner EventId/date/session/gate context validation and a complete issuance/verification/redemption integration test.
- Security policy covering event key custody, dangerous import, trust provisioning, ticket boundaries, and filesystem persistence.
- Package verification command that imports both built entry points and inspects npm pack contents.

### Changed

- Package metadata now declares `exports`, `types`, `main`, package files, and supported Node runtime.
- `npm run check` includes build-artifact and package-content verification through `npm run test:package`.
- Public API tests import through the root source entry point instead of deep aggregate implementation paths.

### Fixed

- Align the Phase 6 lifecycle E2E clock with the signed issuer-delegation manifest timestamp before testing roster authorization.

### Security

- Node filesystem storage is no longer part of the package root import graph; it is an explicit Node-only subpath.
- Internal aggregate reconstruction helpers and validators are not re-exported from the root API.

### Not included

- No CommonJS build or browser-specific adapter is claimed.
- No database adapter is introduced without a consumer-defined transaction/durability contract.
- Phase 6 composes MajikTicket's coordinator/issuer, verifier, and redeemer without duplicating ticket protocol logic.
- No payment settlement, atomic seat inventory, distributed redemption coordination, or per-date/session/inclusion quota-consumption service is added.

### Fixed

- Define and export the scanner admission options contract and correctly type optional profile registries under strict exact-optional property checking.
- Narrow event-entry entitlement data before passing it to MajikTicket's in-person, online, and hybrid attendance helpers.
- Replace the lifecycle test's unsupported MajikTicket root import with a test-local Majik Signature-backed receipt signer using the declared public package API.
- Derive lifecycle end-to-end test timestamps, delegation windows, and event dates from the runtime clock so issuer manifest revisions remain monotonic and the expiry/retry case remains within the trust window.

### Integration note

- The Phase 6 end-to-end test currently exposes a MajikTicket 1.0.0 signer-trust forwarding defect. The upstream fix is tracked in [MajikTicket PR #52](https://github.com/Majikah/majik-ticket/pull/52); MajikEvent's dependency update and complete verification remain pending until a corrected release is available.
