# Changelog

All notable changes to MajikEvent are documented here. This project follows semantic versioning once a public release is published.

## Unreleased

### Added

- Static root `MajikEvent` orchestrator for event creation/restoration, payload build/parse/inspection, and ticket lifecycle/verifier/admission composition.
- Supported `@majikah/majik-event/utils` entry point with bounded JSON cloning, safe property inspection, canonical JSON, binary/date/timestamp helpers, and MAJIKEVENT V1 payload utilities.
- Deliberate ESM package-root API through `@majikah/majik-event`.
- Stable `src/majik-event.ts` domain facade and root declaration entry point.
- Explicit Node filesystem adapter entry point through `@majikah/majik-event/node`.
- Generated public-export inventory and TypeScript API reference.
- End-to-end `EventTicketLifecycle`, `EventTicketVerifier`, and scanner-only `EventTicketAdmissionService` compositions over MajikTicket 1.0.1.
- Independent scanner EventId/date/session/gate context validation and a complete issuance/verification/redemption integration test.
- Security policy covering event key custody, dangerous import, trust provisioning, ticket boundaries, and filesystem persistence.
- Package verification command that imports both built entry points and inspects npm pack contents.

### Changed

- Consolidate pure helpers under `src/core/utils`, replace duplicate canonical JSON/date/byte/timestamp/object helpers, and share scanner ticket-verification and MajikTicket verification-service setup.
- Move the domain aggregate type behind the root static orchestrator while retaining aggregate instances and `instanceof MajikEvent` behavior.
- Package metadata now declares `exports`, `types`, `main`, package files, and supported Node runtime.
- `npm run check` includes build-artifact and package-content verification through `npm run test:package`.
- Public API tests import through the root source entry point instead of deep aggregate implementation paths.

### Fixed

- Align the Phase 6 lifecycle E2E clock with the signed issuer-delegation manifest timestamp before testing roster authorization.

### Security

- Node filesystem storage is no longer part of the package root import graph; it is an explicit Node-only subpath.
- Internal aggregate reconstruction helpers and validators are not re-exported from the root API.
- Enforce a bounded vault-passphrase policy and explicit mnemonic-language allowlist; sanitize dangerous key import errors.
- Guard aggregate construction with a module-private token and freeze security-sensitive runtime prototypes.
- Reject accessor-backed repository save records and snapshot bounded serialized payload bytes before persistence.
- Add regression coverage for mnemonic checksum failures, conflicting raw-secret projections, secret-free outputs, fail-closed key locking, and stale/forked/missing eligibility contexts.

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

### Phase 6 compatibility correction

- The signer-trust forwarding defect was corrected upstream in MajikTicket PR #52 and released as MajikTicket 1.0.1. MajikEvent now pins 1.0.1 exactly. The full local Windows verification remains pending.

### Phase 9 stabilization

- Bound dangerous MajikKey JSON object inputs with depth, node-count, per-string, and aggregate-string limits, and reject hostile reflection traps safely.
- Restrict event ticket lifecycle, verifier, and admission service construction to the internal factory path so public callers cannot bypass factory preflight.
- Add regression coverage for hostile/oversized dangerous JSON, factory construction guards, and concurrent repository writes through independent clients.
- Pin MajikTicket 1.0.1 exactly in both package manifests and correct the portable EventRepository contract documentation.
- Reconcile current README, roadmap, checklist, masterplan, API reference, security policy, changelog, and root agent guidance.

### Verification status

- The complete Windows `npm ci`, `npm run docs:api`, and `npm run check` must still be run against this PR's head.
- Minimum-supported Node.js 22.12.0 verification and final package/release review remain outstanding.
- No CI workflows, GitHub release, or npm publication are included in this PR.

### Public ticket metadata type correction
- Keep `EventOrganizerMetadata` structurally equivalent while declaring it as an object type alias, allowing nested organizer values to satisfy MajikTicket's recursive metadata value contract under `exactOptionalPropertyTypes`; add an organizer-bearing assignment regression fixture.

- Make `EventTicketMetadata<TCustom>` explicitly satisfy MajikTicket's record-shaped `TicketMetadata` constraint, including nested venue, image, and organizer values, without widening the domain-facing `EventMetadata<TCustom>` contract.
- Reuse the canonical event ticket metadata projection for `EventTicketMetadataValue` and add a root-level type regression test for MajikTicket compatibility.

### V1 pre-release implementation closeout

- Consolidate the implementation acceptance record after PRs #13 and #14; Phases 0–11 are implemented within the explicit V1 scope.
- Add direct regression assertions for 12- and 24-word mnemonic imports, recovery-phrase exclusion from persisted event data, distinct event/key identities, and EventId stability through authority-key rotation and schedule amendments.
- Replace superseded historical open checklist entries with one current pre-release gate; distinguish completed implementation from environment execution and publication approval.
- Sanitize failed replacement-key imports during authority rotation and malformed persisted authority-key reconstruction during restore so dependency errors cannot echo input.
- Keep the package at `0.1.0` / Unreleased. Do not publish or create a release until locked-install, generated API inventory, minimum/current Node checks, and package sign-off pass.

### Phase 10 acceptance closeout

- Bind moved-event transitions and their confirmations to the aggregate's exact current replacement schedule/venue revisions.
- Add an asynchronous signed-context cancellation operation with lifecycle rollback when publication fails; keep ticket revocation separate.
- Reject authority-bearing EventMetadata fields and secret-bearing extension names with identifier/reference suffixes.
- Expand aggregate lifecycle, clock-independence, metadata security, public type-contract, and event-category ticket-mapping regression coverage.
- Keep Windows, minimum-Node, and release/package verification gates pending until verified on the PR head.


### Public documentation cleanup

- Replace the internal roadmap/checklist links in the README with a public documentation index.
- Add an event-owner installation guide with seat-based, online, and multi-day examples, issuer delegation, and scanner verification.
- Add contributor and CLI status guides; clarify that MajikEvent is an SDK without a command-line executable.
- Refresh AI agent guidance and expand JSDoc across public facade, authority, adapter, and event-domain contracts.
- Document current multi-staff signer-enrollment and host-owned inventory/ownership limitations without advertising unsupported APIs.
