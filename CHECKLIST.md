# MajikEvent V1 Acceptance and Pre-release Checklist

**Status (2026-12-25):** Planned V1 implementation Phases 0–11 are merged on `main` through PR #14. PR #13 completed lifecycle, metadata, ticketing, and architecture acceptance; PR #14 completed adversarial security hardening. The V1 implementation is feature-complete within the explicitly accepted scope below. This is still an unreleased `0.1.0` candidate: execution-based verification and package sign-off remain open.

This checklist replaces duplicated historical PR follow-ups with one current acceptance record. A checked implementation item means the code, regression coverage, or documentation is present in the merged repository. It does **not** imply that tests have been executed successfully on the final closeout head. Execution gates are listed separately at the end.

## 1. Package, architecture, and public API

- [x] ESM TypeScript package with strict typing, `noImplicitAny`, and `exactOptionalPropertyTypes`; supported runtime is Node.js `>=22.12.0`.
- [x] Direct MajikKey, MajikTicket, and MajikMoney dependencies are version-pinned; current versions are `1.4.0`, `1.0.1`, and `2.2.0`.
- [x] MajikEvent depends on MajikTicket and MajikKey through their public package APIs; MajikTicket does not depend on MajikEvent.
- [x] A deliberate package root and `@majikah/majik-event/node` entry point are defined; filesystem imports are not pulled into the root entry.
- [x] Internal source modules, validators, and reconstruction helpers are not part of the supported package export map.
- [x] The API export-inventory generator and built-package/tarball verification script are implemented.
- [x] Root and Node subpath public API types, factory aliases, and package self-imports have regression coverage.
- [x] No speculative CommonJS or browser entry point is claimed; no placeholder `MajikEventManager` is exported.

## 2. Event identity and aggregate

- [x] One MajikEvent represents one event occurrence and has a stable UUIDv4 EventId distinct from AuthorityId, signer ID, authority-key ID, and the MajikKey fingerprint.
- [x] EventId remains unchanged through lifecycle transitions, schedule amendments, persistence/restore, and authority-key rotation.
- [x] Separate event creations receive distinct EventIds and dedicated authority-key fingerprints; the repository contract and Node adapter enforce atomic uniqueness of EventId and active key fingerprint.
- [x] Event details, category, visibility, lifecycle, schedule, venue, seating, admission, benefits, content, and typed metadata extensions are validated domain values.
- [x] Public snapshots and conversions are detached; mutating returned binary content does not mutate aggregate state.
- [x] Event categories share one composable aggregate rather than category-specific event subclasses.

## 3. Event-owned MajikKey lifecycle and identity

- [x] Generate mode uses `MajikKey.generateMnemonic(256)` and `MajikKey.create`; the returned recovery phrase contains 24 words and is returned once in the creation result only.
- [x] Supplied mnemonic mode supports valid 12- and 24-word BIP-39 phrases through `MajikKey.create`.
- [x] Mnemonic checksum validation is performed by MajikKey creation; unsupported word counts and unsupported pinned MajikKey mnemonic languages are rejected before derivation.
- [x] Generate/mnemonic modes require a 16–4096 character vault passphrase. The 16-character floor is a minimum-length policy, not a password entropy estimator.
- [x] Instance mode accepts only an actual unlocked, core-complete MajikKey and adopts that instance as the event-owned key.
- [x] Dangerous JSON is accepted only through the explicit `dangerous-json` source and reconstructed with `MajikKey.fromDangerousJSON`.
- [x] EventAuthority keeps the MajikKey handle private and exposes only validated public identity descriptors and signing operations.
- [x] Event identity resolution uses MajikTicket's public `MajikKeySigningProvider` signer/authority resolver; public signer and authority descriptors contain public material only.
- [x] Lock/unlock is explicit; signing fails closed when the event key is locked, including when it is locked externally after provider creation.
- [x] Key rotation requires a distinct new key, dual-control transition/activation, locks the previous key, preserves EventId, and returns recovery material only for a generated replacement.
- [x] Persisted key data uses the registry-only encrypted MajikKey JSON representation; restore requires an explicit unlock and restores the key locked.
- [x] Mnemonics, vault passphrases, raw private-key fields, and dangerous raw-secret projections are excluded from event snapshots, wire serialization, ticket metadata, public identity, and error/log output.

## 4. Event-domain and format coverage

- [x] One aggregate supports reserved seating, general admission, mixed admission, party-size admission, event benefits, dates, sessions, and physical/online/hybrid attendance.
- [x] Regression cases cover seat-based events, concerts, online and hybrid events, multi-day events, freebies/giveaways, plus-one/two/larger parties, theater, movie-house screenings, clubs, seminars, and contests.
- [x] Contest admission/participant access is supported; submissions, judging, scoring, voting, and prize adjudication remain application-level contest capabilities.
- [x] Stable date/session IDs, IANA time zones, positive time windows, and unique schedule identifiers are validated.
- [x] Schedule revisions are monotonic and reference the exact predecessor; EventId is independent of schedule revision.
- [x] Physical, online, and hybrid venue representations are explicit; reusable online join credentials are excluded from public display metadata and signed event context.
- [x] Event content includes validated organizer, host, sponsor, tag, image, and social-link data.
- [x] Party-size input is explicit and mutually exclusive: `partySize` includes the primary attendee, while `additionalGuests` is normalized to the total party size.
- [x] Seat claims and benefit inclusions do not falsely claim inventory reservations, payment settlement, or per-date/session/inclusion atomic consumption.

## 5. Lifecycle, metadata, and ticketing

- [x] The V1 lifecycle is `draft`, `scheduled`, `ongoing`, `postponed`, `moved`, `cancelled`, and `completed`, with an explicit transition matrix and immutable append-only history.
- [x] Local clock passage never changes lifecycle status implicitly; terminal cancelled/completed states cannot transition.
- [x] Moved-event transitions and confirmations reference the exact current replacement schedule/venue revisions; stale replacements cannot be confirmed.
- [x] Cancellation publishes the signed cancelled event context and rolls the local lifecycle back if publication fails; ticket revocation is a separate MajikTicket operation.
- [x] Only scheduled/ongoing events without a pending move can issue tickets.
- [x] EventMetadata is a detached unsigned display projection; parser/type constraints reject reserved authority-bearing fields, secret-bearing property names, and identifier/reference suffix bypasses.
- [x] Metadata never grants admission, payment, ownership, cancellation, schedule-state authority, or online access.
- [x] High-level `issueTicket()` delegates to MajikTicket and returns a PendingTicket; low-level `toTicketDraftInput()` returns the exact public event-entry@1 draft contract.
- [x] Event authority and ticket issuer are distinct principals, signer IDs, authority-key IDs, and MajikKey accounts/fingerprints; the issuer is explicitly delegated for bounded `ticket.issue` scope.
- [x] Trust bootstrap uses an out-of-band root trust anchor, independent rollback checkpoint, signed manifest/roster, cumulative status snapshot, and initial event-entry@1 authority context.
- [x] Issuance composes MajikTicket's coordinator/issuer; verification composes its verifier/verification service; redemption composes its redeemer with an application-configured atomic store and separate receipt signer.
- [x] Scanner verification independently requires expected EventId and actual date/session/gate; wrong context is denied and missing/stale/forked/non-current authenticated context is indeterminate.
- [x] End-to-end regression coverage exercises issuance, finalization, canonical ticket serialization, independent scanner verification, atomic ticket-wide redemption, and exact retry replay.
- [x] MajikTicket V1 ticket-wide redemption limits and same-host-only FileRedemptionStore scope are documented without claiming distributed or scoped quota guarantees.

## 6. MAJIKEVENT V1 persistence and Node repository

- [x] MAJIKEVENT V1 uses exact format/version dispatch; unknown versions never fall back.
- [x] The parser rejects duplicate object members, invalid UTF-8, truncation, unsafe keys, malformed typed tags, cycles, accessors, and structural/size overflows.
- [x] Serialization is deterministic UTF-8 JSON and preserves supported binary and MajikTicket digest values.
- [x] Event snapshots exclude live MajikKey handles, mnemonics, passphrases, and raw private material.
- [x] Restore revalidates domain state, replays lifecycle history, checks schedule predecessor continuity and authority snapshot references, and reconstructs the MajikKey locked.
- [x] EventRepository requires detached bytes and atomic uniqueness for EventId and active authority-key fingerprint.
- [x] NodeFileEventRepository validates serialized identity before indexing, uses an exclusive same-host lock, atomically commits its canonical manifest, verifies payload SHA-256 integrity, recovers interrupted/unreferenced files, and supports same-event key rotation.
- [x] Concurrent save tests cover independent repository clients sharing a directory; hostile accessors are rejected without invoking getters and serialized payloads are bounded before decoding.
- [x] Filesystem limitations (same-host only, no distributed lock/coordinator, integrity is not authenticity, stale lock recovery is operator-managed) are documented.

## 7. Adversarial security acceptance

- [x] Unsupported mnemonic word counts/languages and checksum-invalid phrases are rejected.
- [x] Missing, whitespace-only, weak-by-minimum-length-policy, and oversized vault passphrases are rejected at the MajikEvent source boundary.
- [x] Locked and incomplete/legacy MajikKey instances are rejected as event creation sources.
- [x] Malformed, oversized, depth/node-overflow, proxy-backed, revoked-proxy, and accessor-backed dangerous JSON inputs fail closed.
- [x] Conflicting dangerous secret fields are rejected by MajikKey; no alternate fallback import path is used.
- [x] Key import errors are sanitized without rethrowing raw dependency causes or echoing secret input.
- [x] Reusing one authority-key fingerprint across distinct stored events is rejected atomically by the repository.
- [x] External locking of an adopted key causes signing failure; no fallback signing key is created.
- [x] Wrong event/date/session/gate, missing context, stale context, and forked context cannot authorize ticket eligibility.
- [x] Serialized event output, ticket metadata, public identity descriptors, errors, and captured logs are tested for secret egress.
- [x] Security-sensitive aggregate, authority, repository, and eligibility runtime prototypes/constructors are guarded/frozen as documented.

## 8. Documentation and operational scope

- [x] README, masterplan, roadmap, checklist, API reference, security policy, changelog, and root AGENTS guidance describe the current merged V1 implementation and its boundaries.
- [x] API reference documents the root, Node, and pure-utility subpaths; the static MajikEvent orchestrator and aggregate instance type; metadata; ticket lifecycle; persistence; and compatibility surfaces.
- [x] Security policy documents key custody/recovery, trust provisioning, issuer separation, scanner context, repository limitations, and vulnerability reporting.
- [x] Deferred responsibilities are explicit and are not presented as implemented capabilities.

## 9. Explicitly accepted V1 deferrals (not release blockers)

- [x] Database/browser persistence adapters and browser-specific package output await a consumer-defined runtime, durability, transaction, and concurrency contract.
- [x] Distributed scanner/redemption synchronization and cross-host FileRedemptionStore coordination remain outside this Node-only reference adapter.
- [x] Atomic seat inventory, booking, payment settlement/refunds, scoped date/session/inclusion quota ledgers, and benefit fulfillment belong to the host application or future consumer-defined services.
- [x] Contest submission, judging, scoring, voting, and prize adjudication are not event-admission SDK responsibilities.
- [x] Event hosting/marketplace/storefront, discovery/analytics/marketing, organizer/team account management, and the future MajikEventManager remain out of V1 scope.
- [x] No CI/workflow or public release publication is added by the implementation closeout.

## 10. Pre-release execution gates — do not check until evidence exists

- [ ] On Windows with the declared minimum Node.js 22.12.0: run `npm ci`, `npm run docs:api`, and the complete `npm run check`; resolve every failure.
- [ ] Repeat `npm ci` and the complete `npm run check` on the current development Node.js runtime.
- [ ] Review and commit the exact generated `API_REFERENCE.md` export inventory; inspect package root and `/node` build artifacts and npm pack file list.
- [ ] Complete final dependency/security/package review and confirm the package tarball contains only intended dist files and required documentation before creating a release tag or publishing.

`npm run check` includes strict TypeScript compilation, package typechecking, the complete Vitest suite, the production build, real package self-import checks, and npm pack-content verification. The repository currently has no GitHub Actions workflow; these checks must be executed in the supported development environment. Do not bump `package.json` from `0.1.0`, create a GitHub Release, or publish to npm until all gates above have passed.
