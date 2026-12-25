# MajikEvent Masterplan

**Status (2026-12-25):** Planned V1 implementation Phases 0–11 are merged on `main` through PR #14. PR #13 closes lifecycle/metadata/ticketing acceptance; PR #14 closes adversarial security hardening. The implementation is feature-complete within the V1 scope and explicit deferrals below. It remains an unreleased `0.1.0` candidate until Windows locked-install/API-generation/full checks, minimum Node.js 22.12.0 validation, current-runtime validation, and package sign-off are complete.

> Historical implementation and verification diary entries below preserve the state of the repository at the date of each incident. Earlier per-phase statements that a run was pending are not current release-status entries; all current outstanding gates are consolidated under Phase 11.

## 1. Vision

MajikEvent is a TypeScript domain SDK for representing an event as a durable domain object that owns a dedicated cryptographic identity through MajikKey. It provides the event-specific model and authority context that a higher-level application needs when composing MajikTicket.

The defining invariant is:

> One MajikEvent represents one event occurrence and owns one dedicated MajikKey authority account.

The event's key is not a generic application key that happens to sign an event. It is the event's own identity-bearing authority component. That authority can authenticate event context and authorize event-entry ticket issuance through MajikTicket.

## 2. Product goals

1. Model one event and its identity as a cohesive aggregate.
2. Compose each event with one dedicated MajikKey account.
3. Support generated 24-word recovery phrases, supplied 12/24-word mnemonics, unlocked MajikKey instances, and explicit MajikKeyDangerousJSON imports.
4. Preserve MajikKey's actual validation, derivation, lock, and import behavior.
5. Keep recovery material out of event state and ticket documents.
6. Model event details, lifecycle, schedule, venue, and content.
7. Publish event-specific authority context through MajikTicket's existing generic interfaces.
8. Map admission decisions into MajikTicket's existing event-entry@1 profile.
9. Keep the core library runtime-neutral where possible and keep platform-specific persistence/network behavior in adapters.
10. Make security boundaries explicit and testable.

## 3. Non-goals

The initial MajikEvent library is not:

- A ticket marketplace or consumer ticket storefront.
- A payment processor, checkout system, refund engine, or financial ledger.
- A ticket-file protocol or replacement for MJKTIX.
- An identity provider, certificate authority, root trust service, or trusted clock.
- A database schema, hosted event platform, or required cloud synchronization service.
- An organizer-account, team-membership, or permissions platform.
- An online meeting/streaming provider.
- A discovery, analytics, marketing, or notification platform.

Those capabilities may be built by applications or later adapters. They must not be smuggled into the event aggregate.

## 4. Dependency direction

~~~text
Application / Event Platform
            |
            v
        MajikEvent
        /       \
       v         v
   MajikKey   MajikTicket
                 |
                 v
       protocol, ticket services,
       validation, verification,
       authority and redemption ports
~~~

Rules:

- MajikEvent may depend on MajikKey and MajikTicket.
- MajikTicket must never depend on MajikEvent, even through type-only imports, aliases, generated files, or build-time references.
- MajikEvent must use MajikTicket's exported public API, not copy its protocol types or import its internal source paths.
- MajikEvent must not duplicate MajikTicket's authority records, signer transcripts, hash registry, ticket wire format, profile validator, or redemption receipt model.
- MajikEvent must not bypass MajikKey by reading raw private-key getters to implement signing. Use MajikTicket's MajikKey-backed adapters.

## 5. Domain model

~~~text
MajikEvent (aggregate root)
  ├── EventIdentity
  ├── EventDetails
  ├── EventLifecycle
  ├── EventSchedule
  │     ├── EventDate
  │     ├── EventSession
  │     └── ScheduleRevision
  ├── EventVenue
  ├── EventContent
  │     ├── EventHost
  │     ├── EventSponsor
  │     ├── EventTag
  │     ├── EventImage
  │     └── SocialLink
  └── EventAuthority
        ├── EventAuthorityIdentity
        ├── EventAuthorityContext
        ├── EventContextRevision
        ├── key lifecycle / transition state
        └── private MajikKey handle
~~~

### Event

The aggregate root represents one occurrence. It owns the stable EventId and coordinates event details, schedule, venue, content, lifecycle, and authority. Event type/category is descriptive domain data; concerts, conferences, workshops, festivals, and similar forms do not need separate ticket protocols.

### Organizer

The event may record an organizer's public display information as event metadata. Full organizer accounts, teams, access control, and multi-event ownership are not part of the first domain foundation. A future Organizer domain must remain separate from the event's authority key: an organizer may operate an event, but the event owns its own cryptographic authority.

### Schedule

The schedule owns the event time zone, start/end boundaries, calendar dates, and stable session identifiers. Schedule changes produce append-only revisions/amendments with predecessor linkage and signed event-authority evidence. A schedule amendment does not mutate an issued ticket.

The event's scheduleRevisionAtIssue is an event-domain counter. MajikTicket's AuthorityContextReference.revision identifies a revision in the generic authority-context chain. Do not treat these as the same counter.

### Venue

Venue modeling supports physical, online, and hybrid attendance. Online join authorization is resolved only after a ticket is successfully verified and the application confirms the attendee's current entitlement. Reusable join URLs, passwords, tokens, and credentials must not be stored in ticket metadata or event-entry claims.

### Content

Hosts, sponsors, tags, images, and social links are event content. They support display and event description; they do not authorize admission or change a ticket entitlement.

### Authority

Every MajikEvent composes one EventAuthority. EventAuthority privately owns the event's MajikKey handle and exposes public identity and signing/context capabilities without exposing raw private keys.

The event key account must be unlocked to perform signing. A locked event key makes signing unavailable; the library must fail closed. A MajikKey fingerprint is unique to one event authority. Applications and repositories must enforce that one key fingerprint is not assigned to multiple events.

## 6. Event key creation contract

The target input is an explicit discriminated union:

~~~ts
export type MajikEventKeySource =
  | {
      readonly kind: "generate";
      readonly vaultPassphrase: string;
      readonly label?: string;
      readonly mnemonicLanguage?: MnemonicLanguage;
    }
  | {
      readonly kind: "mnemonic";
      readonly mnemonic: string;
      readonly vaultPassphrase: string;
      readonly label?: string;
      readonly mnemonicLanguage?: MnemonicLanguage;
    }
  | {
      readonly kind: "instance";
      readonly key: MajikKey;
    }
  | {
      readonly kind: "dangerous-json";
      readonly json: MajikKeyDangerousJSON | string;
    };
~~~

Creation behavior:

| Input | MajikKey operation | Requirements |
| --- | --- | --- |
| Generate | Generate with MajikKey.generateMnemonic(256), then MajikKey.create(...) | A vault passphrase is required. Return the 24-word recovery phrase once. |
| Mnemonic | MajikKey.create(mnemonic, vaultPassphrase, label, options) | Accept a valid BIP-39 12- or 24-word phrase; a vault passphrase is required. |
| Instance | Adopt the supplied instance | Must be an actual MajikKey instance, unlocked, and core-complete. |
| Dangerous JSON | MajikKey.fromDangerousJSON(json) | Explicit dangerous source only; imported key is unlocked and plaintext private material must remain transient. |

MajikKey's core key set includes X25519, Ed25519, ML-KEM-768, and ML-DSA-87. The signing adapter must use only signature algorithms available in both the MajikKey account and Majik Signature's supported algorithm registry.

Generated recovery phrases are a one-time creation output, never an Event property. Do not store mnemonics in the event object, safe serialization, context records, tickets, logs, analytics, or error messages.

For protected persistence, use MajikKey's normal encrypted JSON representation. It contains encrypted private-key material and must be protected as account data. Rehydration from safe JSON starts locked and requires the vault passphrase. MajikKeyDangerousJSON is not a persistence format and must never be accepted as ordinary stored event state.

## 7. Identity model

Keep the following identifiers separate:

| Identifier | Responsibility |
| --- | --- |
| EventId | Stable UUIDv4 identity of one event occurrence; reused from MajikTicket. |
| AuthorityId | Stable authority principal understood by MajikTicket. |
| MajikKey fingerprint | Cryptographic identity derived from the MajikKey X25519 public key. |
| AuthorityKeyId | Identifier of a specific authority key in the authority manifest/roster lifecycle. |
| SignerId | Identity of a signer within the authority's scope. |
| Schedule revision | Monotonic event schedule revision. |
| Authority-context revision | Monotonic revision in MajikTicket's generic signed context chain. |

A reschedule does not create a new EventId. A key rotation does not create a new EventId or AuthorityId. A genuinely distinct event occurrence receives a new EventId and a distinct event-owned key.

## 8. MajikTicket integration contract

MajikEvent composes the public types and adapters already exported by MajikTicket:

- MajikKeySigningProvider is the signer and authority-provider adapter for MajikKey-backed signing.
- createTicketAuthorityIdentity() derives the public X25519 identity from the event MajikKey and matching authority-role signer descriptor.
- MajikKeyAuthorityRecordCrypto signs authority manifests, key transitions, status snapshots, and authority-context updates with the event key.
- AuthoritySignerRosterResolver returns only independently authenticated signer-roster snapshots.
- TrustResolver resolves authority and signer trust from provisioned trust state, never from presented ticket bytes.
- AuthorityContextResolver returns the explicit current/stale/missing/incomplete/forked/invalid state of the event context chain.
- TicketEligibilityEvaluator evaluates the event's status, target EventId, date/session, gate, venue, attendance mode, and other trusted application context.

The concrete integration must follow the exact public contracts in the linked MajikTicket release/commit at implementation time. It must not introduce a MajikEvent import into MajikTicket.

### Event ticket mapping

Use the existing event-entry@1 profile. MajikEvent supplies event-specific values for:

- eventId
- scheduleRevisionAtIssue
- attendanceMode
- access as an explicit date/time-zone allowlist or stable session allowlist
- partySize
- optional admissionClass, section, gateId, and seatAssignments
- optional signed inclusions with source and redemption scope

MajikEvent decides whether the booking/holder is entitled to those claims. MajikTicket validates, signs, serializes, verifies, and redeems them. The profile descriptor remains version 1; this project does not create or require an event-entry@2 profile.

EventMetadata on a MajikTicket remains display-only and unsigned. It must not be used as proof of event identity, admission class, schedule authorization, payment settlement, or online access.

## 9. Key and event lifecycle

1. **Create:** allocate a new EventId, an independent AuthorityId, and a new EventAuthority containing a dedicated MajikKey.
2. **Backup:** when generated, present the recovery phrase once and require the application to guide the owner through a safe backup/confirmation flow.
3. **Persist:** store the event's non-secret domain state and the MajikKey safe encrypted JSON representation through an application-provided repository.
4. **Lock:** purge unlocked private-key material through MajikKey's lock operation; event operations that need signing fail while locked.
5. **Unlock:** explicitly unlock the stored MajikKey with the vault passphrase.
6. **Authorize:** derive public identity and signer descriptors; publish/retain signed authority manifests and signer rosters through application storage.
7. **Update:** append signed authority-context records for event changes; keep prior revisions and predecessor digests.
8. **Rotate:** use MajikTicket's authority key-transition protocol; retain the same EventId and AuthorityId.
9. **Retire:** mark the event complete/cancelled through event state and signed context/status, without rewriting historical tickets.

## 10. Implementation phases

### Phase 0 — Repository and design foundation

Establish README, design, masterplan, checklist, roadmap, and first implementation plan. No runtime package APIs are claimed as implemented.

### Phase 1 — Package foundation and identity contracts

Create the TypeScript ESM package, public exports, build/test configuration, and direct package dependencies. Reuse MajikTicket's EventId and authority identifier types rather than declaring competing types.

### Phase 2 — Event core

Implement the MajikEvent aggregate, EventDetails, EventStatus, EventVisibility, EventCategory, and validation. Keep metadata descriptive and avoid infrastructure dependencies.

### Phase 3 — EventAuthority and MajikKey composition

Implement the four key-source paths, key validation, exclusive ownership invariant, lock/unlock lifecycle, safe persistence boundary, and one-time recovery phrase result. Add security tests before expanding the domain.

### Phase 4 — Schedule, venue, and content

Implement schedule dates/sessions/time zones/revisions, physical/online/hybrid venues, and event content entities. Add canonical validation and stable identifiers for sessions.

### Phase 5 — Signed authority context

Compose MajikTicket's authority-record signer and trust lifecycle. Implement event-context payload projection, append-only revision checks, schedule amendments, cancellation semantics, and key-rotation integration.

### Phase 6 — MajikTicket event-entry integration

Compose the event-owned authority with MajikTicket's issuance coordinator/issuer, verification service/verifier, and redeemer. Require separate authority, issuer, and receipt-signer identities; authenticate current trust, roster, status, and event context; require independent scanner EventId/date/session/gate context; and use an application-owned atomic RedemptionStore for ticket-wide use. Keep seat inventory, payment settlement, and per-date/session/inclusion counters in the host application.

### Phase 7 — Serialization and runtime adapters

Define versioned safe event serialization and repository ports. Keep dangerous JSON and recovery phrases out of persisted objects. Add optional Node/browser storage adapters only when a real consumer exists.

### Phase 8 — Hardening and release

Run typecheck, tests, build, package-export checks, security review, and compatibility tests against the exact MajikTicket and MajikKey versions. Publish only after the public contract is verified.

## 11. Acceptance principles

- Every event owns one unique MajikKey fingerprint.
- Every event's stable EventId survives schedule changes and key rotation.
- No event operation signs when its key is locked.
- No secret recovery material enters ordinary event or ticket data.
- MajikTicket remains independent of MajikEvent.
- Event-entry@1 remains the ticket profile boundary.
- Schedule, authority-context, and ticket validity revisions remain distinct.
- Event display metadata never authorizes access.
- Platform and commerce capabilities remain outside the core domain.


## 12. Current MajikTicket V1 integration invariants

This section refines the earlier integration overview using the current MajikTicket AGENTS.md, MAJIK_EVENT_README.md, API_REFERENCE.md, MJKTIX_SPEC.md, INSTALLATION_GUIDE.md, and SECURITY.md. These requirements are binding for implementation.

### Authority and issuer are distinct

Each event owns one MajikKey for its event authority identity. This key is configured only for the authority signer role. MJKTIX V1 requires separate authority and issuer signatures, distinct signer IDs and authority key IDs, and distinct signer identities/fingerprints. Do not reuse one MajikKey fingerprint for multiple signer IDs or roles. The host application or issuer service supplies a separate issuer MajikKey. The event authority enrolls that issuer in the authenticated roster and delegates the ticket-issuance scope through a signed manifest with a bounded effective interval.

### Trust bootstrap is an application-owned lifecycle

Before issuance or scanner verification, the event integration must establish and distribute:

1. An authority root identity and trust anchor provisioned out of band, independently from tickets and replaceable trust bundles.
2. An authenticated public signer roster containing the event authority and every authorized issuer/staff/holder signer.
3. An authority-signed manifest containing the active authority identity, roster, issuer delegations, and freshness policy.
4. An initial cumulative ticket-status snapshot.
5. An initial event-entry@1 authority-context snapshot containing current event state and schedule context.
6. A rollback checkpoint stored independently from the replaceable trust bundle.

MajikTicket supplies public record types, signing helpers, AuthorityTrustService, and verification contracts. It does not provide hosted publication, network fetching, scanner fleet distribution, root provisioning, or application persistence. MajikEvent or its host owns those operations. Missing, stale, incomplete, forked, invalid, or rolled-back trust must fail closed.

### MajikEvent lifecycle composition

The supported MajikEvent root API provides `createEventTicketLifecycle(event, options)`, `createEventTicketVerifier(options)`, and `createEventTicketAdmissionService(options)`. The issuer-side lifecycle validates that the current authenticated trust bundle and signer roster match the event's active authority, checks bounded issuer delegation, and composes the pinned MajikTicket issuance coordinator, verifier, and redeemer. The scanner-side admission service receives only independently provisioned public trust, the host's atomic redemption store, and an independent receipt signer; it never needs the event authority or issuer private key.

A scanner must supply the expected EventId from its own configuration and the actual visit date or session. If the event's admission policy includes a gate, the scanner must also supply and match that gate. The verifier does not infer these facts from the presented ticket. Parsing is not verification; verification is not redemption; redemption success is not proof that host-owned seat allocation, payment, or item fulfilment succeeded.

### Current public service composition

Use MajikTicket's public exports and preserve its stages:

- MajikKeySigningProvider: signer, authority-provider, and holder-signer adapter; configure independent authority and issuer MajikKey bindings.
- createTicketAuthorityIdentity: public X25519 authority identity derived from the event-owned key and matching authority-role signer.
- MajikKeyAuthorityRecordCrypto and MajikSignatureAuthorityRecordVerifier: authority-record signing and public verification.
- AuthorityTrustService: trust, signer roster, status, and authority-context validation.
- MajikTicketIssuanceCoordinator and MajikTicketIssuer: mandatory authority and issuer signatures plus any configured staff/holder proofs.
- MajikTicketVerificationService and MajikTicketVerifier: cryptographic verification, independently provisioned trust/status, context resolution, and eligibility evaluation.
- MajikTicketRedeemer: separate stateful redemption requiring an application-configured RedemptionStore and TicketRedemptionReceiptSigner.

### Event-entry@1 and V1 redemption limits

Keep the existing event-entry@1 profile. MajikTicket's in-person/online/hybrid issue helpers set attendanceMode themselves, so caller profileData omits that property. Generic event-entry drafting with the entitlement shape requires attendanceMode, access, and partySize. The profile's exact field limits, ordering, and canonical encoding remain MajikTicket-owned.

The V1 redemption store and receipt enforce only a ticket-wide total-use allowance. They do not maintain per-date, per-session, or per-inclusion consumption counters. A date/session allowlist is an eligibility predicate, not a use ledger. Any one-use-per-date/session or item-fulfilment quota must be enforced by the host application's own atomic transaction/store. A purchaseRef is not proof of payment. FileRedemptionStore is Node-only and same-host; it does not provide cross-device global redemption.

A valid verification result does not imply the ticket is unused and is not, by itself, a successful admission. Admission UI must wait for redemption and any required application transaction to succeed. Persist and reuse the exact redemption attempt after an uncertain response.

### Signed event context and immutable tickets

Event schedule amendments remain an append-only event-domain record signed by the event authority. The schedule revision is distinct from MajikTicket's AuthorityContextReference revision. Cancellation is represented in signed event context; ticket revocation is represented by ticket-status updates. Neither rewrites ticket bytes. A schedule or context update cannot extend signed expiresAt. If the rescheduled event falls outside the ticket's validity window, issue a replacement ticket with a new ticket ID and authenticated supersession relationship.


## 13. Expanded event-format coverage

One MajikEvent aggregate represents one event occurrence. Category is descriptive classification, not a subtype or ticket protocol. Built-in categories are concert, theater, movie-house, club, seminar, contest, conference, festival, workshop, meetup and other; custom categories use a validated namespaced value.

The same event supports reserved seating/general admission, online/hybrid attendance, multi-day dates and stable sessions, party admission, and optional giveaways/freebies. Contest events support admission/participant access; submissions, judging, scoring, voting and prize adjudication are separate application domains. No category-specific subclasses or ticket profiles.

MajikEvent may model seat maps and validate seat assignments but does not own seat inventory, bookings, holds, sales or double-allocation prevention. MajikTicket partySize counts every admitted person including the primary attendee; an additionalGuests input is normalized by adding one. Benefits map to event-entry@1 inclusions; V1 has no scoped redemption counters or fulfillment engine, so the host application owns atomic quotas and fulfillment.

## 14. Event lifecycle

V1 status values are draft, scheduled, ongoing, postponed, moved, cancelled and completed. Transitions are explicit, validated and append-only. cancelled and completed are terminal; only scheduled and ongoing events may issue new tickets. moved records whether schedule, venue or both changed and references the new revision; issuance resumes only after the revision is confirmed. Local clock passage does not mutate status. Cancellation is represented by signed event context; ticket revocation remains a separate ticket-status update.

## 15. EventMetadata and TicketMetadata projection

MajikEvent defines a generic EventMetadata<TCustom> with required and optional field interfaces and caller-typed custom extensions using MajikTicket's public TicketMetadataValue. name is required; schedule/display fields remain optional so unscheduled drafts are representable. Export pure eventMetadataToTicketMetadata, parseEventMetadata and eventMetadataFromTicketMetadata functions plus event.toTicketMetadata(), MajikEvent.parseMetadata() and MajikEvent.fromTicketMetadata(). Conversions produce detached display-only metadata and never authorize admission, payment, cancellation or online access.

## 16. High- and low-level ticket issuance

MajikEvent directly depends on @majikah/majik-ticket and uses its public root exports. event.issueTicket(ticketSdk, input) maps the event state and delegates to MajikTicket.issueEvent(), returning PendingTicket. event.toTicketDraftInput(input) returns the public TicketProfileDraftInput<"event-entry", EventTicketMetadata> so the caller can directly use MajikTicket.createEventDraft() or issueEvent(). Both paths must map equivalent claims. The event authority key is authority-only; a separate issuer identity/key/account is explicitly delegated. Proof collection and finalization remain MajikTicket responsibilities.

## 17. Separate future MajikEventManager

MajikEventManager is a future orchestration/ownership layer that may coordinate both MajikEvent and MajikTicket instances or collections. It is not part of MajikEvent's aggregate and is not implemented or exported in this SDK foundation. MajikEvent may call MajikTicket for its own ticket issuance; MajikTicket never imports MajikEvent. A future manager may compose both without a circular dependency.

## 18. Versioning, source layout and strict types

Use a versioned event-domain protocol independent of MJKTIX, with exact V1 dispatch only and no fallback or speculative V2. Put domain, identity, ports, protocol, services and validation under src/core; shared pure helpers under src/core/utils (exported through @majikah/majik-event/utils); MajikTicket integration under src/adapters/majik-ticket; the static MajikEvent orchestrator and aggregate instance type under src/majik-event.ts; root public barrel under src/index.ts. Enable strict TypeScript, noImplicitAny and exactOptionalPropertyTypes; prohibit explicit and inferred any.


## Phase 7 implementation boundary

The consolidated persistence phase introduces the versioned MAJIKEVENT V1 document, validated event snapshots, strict deterministic encoding/decoding, and locked restoration from MajikKey registry-only encrypted JSON. The portable SDK exposes an EventRepository contract requiring atomic uniqueness of EventId and authority-key fingerprint, plus a Node filesystem adapter with an exclusive lock file, atomic manifest commit point and SHA-256 payload integrity checks. Browser and database adapters remain consumer-specific and must be designed around real transaction, durability and concurrency requirements.

## Phase 7 verification correction — PR #9 (2026-12-24)

The V1 handler explicitly annotates binary parse and typed snapshot serialization parameters. Lifecycle replay passes decoded records into the lifecycle transition service through its `unknown` input boundary so the dedicated transition parser remains responsible for validation; no cast is needed. Node adapter tests import source from the repository root using the correct three-level relative path. Shared test authorities implement the newly required key-free snapshot and encrypted persistence-key interface methods, with persistence-key access intentionally failing when a fixture without a real MajikKey is used. Full Windows verification remains pending.

## Phase 8 consolidated release contract

Phase 8 publishes one deliberate ESM package surface rather than exposing implementation folders:

- `@majikah/majik-event` is the root API for MajikEvent, its supported domain/types, the protocol contract, and portable EventRepository port.
- `src/majik-event.ts` is the stable domain facade; `src/index.ts` is the package root.
- `@majikah/majik-event/node` is the only supported Node filesystem-adapter subpath. The root entry does not re-export the filesystem adapter.
- Internal `core`, `validation`, `services`, and adapter implementation paths are not supported package subpaths.
- The package remains ESM-only and supports Node.js `>=22.12.0`; no CommonJS or browser-specific distribution is claimed.
- Package metadata defines `exports`, declaration entry points, and an explicit npm file allowlist.
- `npm run test:package` builds the package, resolves both package self-reference imports, and verifies the dry-run tarball includes the runtime/declaration/documentation files without source, test, or development scripts.
- Public API reference generation, security policy, changelog, and release validation are maintained with the implementation.

The full MajikTicket issuance-coordinator, verification, and redemption flow is implemented and covered by the Phase 6 end-to-end integration tests. Only execution of the consolidated pre-release checks remains outstanding. Database/browser adapters and atomic event inventory/quota systems are not invented without a concrete consumer's requirements.


## Phase 6 consolidated lifecycle completion contract

MajikEvent's ticket lifecycle adapter is an orchestration boundary, not a second MJKTIX implementation. Ticket parsing, proof collection/finalization, cryptographic verification, ticket-wide redemption limits, receipt creation and receipt semantics remain MajikTicket-owned. MajikEvent validates event-specific authority, maps its signed event context into eligibility decisions, and exposes issuer/scanner-side compositions using those existing public services.

The issuer composition requires an unlocked event authority and a separate issuer signer whose current descriptor and ticket-issuance delegation match the authenticated signer roster. The scanner composition uses out-of-band trust and a host-provided atomic store/receipt signer without private event/issuer keys. Scanner input must independently identify the expected event and actual date/session/gate. The application must persist the monotonic authority checkpoint and exact redemption attempt as required by its deployment.

MajikTicket V1 provides a ticket-wide usage counter only. Seat inventory, per-date/session/inclusion counts, paid add-on settlement, and fulfilment remain host-application transactions. The reference FileRedemptionStore is a same-host Node adapter, not distributed coordination.

## Phase 6 verification follow-up — Windows report (2026-12-25)

The first reported Windows `npm run check` identified exact-optional profile-field typing, a missing exported `EventTicketAdmissionOptions` contract, the required event-entry attendance entitlement shape, a test import of a non-exported MajikTicket 1.0.0 adapter, and a bootstrap timestamp later than the system clock used by `delegateIssuer()`. The follow-up fixes those type boundaries, uses Majik Signature's public signing API for the test receipt signer, and derives event/delegation/trust timestamps from the runtime clock.

This commit does not constitute verification. The complete Windows `npm run check` and generated API inventory remain outstanding until independently rerun.

## Phase 6 follow-up — ticket-pinned roster fixture clock (2026-12-25)

The next Windows run passed type checking and failed during lifecycle signer preflight because the fake clock preceded the real-time issuer-delegation manifest. MajikTicket correctly selects a ticket-pinned roster only when that roster's manifest was issued no later than the authorization time. The E2E fixture now advances its clock to one second after the exact signed delegation-manifest `issuedAt`. Authorization and historical roster verification remain strict.

The complete Windows `npm run check` is part of the consolidated Phase 11 pre-release gate.

## Phase 6 dependency correction — resolved upstream (2026-12-25)

MajikTicket PR #52 corrected the issuance coordinator so it forwards the exact ticket-pinned roster, signer role/principal, required issuer scope, and frozen `snapshot.issuedAt` to signer trust resolution. The correction is reflected in MajikTicket 1.0.1, which MajikEvent now pins exactly in package.json and package-lock.json.

This resolves the upstream dependency defect; it does not establish that the full MajikEvent Windows check has passed. That verification remains an explicit Phase 9 release gate.

## Phase 9 — Stabilization and release readiness

Phase 9 is the closeout milestone for the existing V1 implementation. It does not add a new event format, ticket protocol, payment system, inventory manager, or hosting service.

### Required implementation

- Pin MajikTicket 1.0.1 exactly and keep package.json/package-lock.json synchronized.
- Bound the dangerous-JSON object import path with explicit depth, node-count, per-string, and aggregate-string limits. Reject proxy/reflection failures and never evaluate getters.
- Enforce factory-only creation of event ticket lifecycle, verification, and admission service instances. Factory preflight remains the trusted construction path.
- Exercise concurrent writes through separate NodeFileEventRepository instances sharing one directory.
- Keep public repository contracts and operational documentation aligned with the existing Node-only reference adapter.
- Keep active README, roadmap, checklist, masterplan, API reference, security policy, and changelog synchronized.
- Add repository-level agent guidance so future changes preserve package, security, and testing constraints.

### Verification and release gates

- Run `npm ci`, `npm run docs:api`, and `npm run check` in the supported Windows development environment.
- Run the complete checks on the declared minimum Node.js version, 22.12.0, as well as the current development runtime.
- Review the built root and `/node` entry points and the npm tarball contents.
- Review dependency and security posture before publishing. A merged PR or passing test suite alone does not authorize publication.

### Schedule revision integrity decision

ScheduleRevision remains a monotonic structural history with exact predecessor revision numbers. The SDK intentionally does not add an independent schedule-specific digest chain to MAJIKEVENT V1. The published, tamper-evident event-context history is provided by MajikTicket's signed authority-context updates and their predecessor digest chain. Snapshot restore validates schedule-history continuity and the authority snapshot validates the signed context chain references. A schedule history taken out of that signed context chain is not independently authenticated. This boundary is explicit to avoid overstating V1 guarantees or introducing an unnecessary second signature/digest protocol.

### Deferred capabilities

Database/browser persistence, browser-specific distribution, distributed scanner synchronization, seat inventory transactions, date/session/inclusion consumption ledgers, payment settlement, refunds, and benefit fulfillment remain application-level or future consumer-defined concerns.

## Phase 10 — Lifecycle, metadata, ticketing, and architecture acceptance

Phase 10 closes the remaining public acceptance matrix without introducing a new event wire format or ticket protocol. The aggregate now binds moved-event transition references to the exact current replacement schedule and/or venue revision, and re-checks those references when a pending move is confirmed. Local time is not a lifecycle authority.

Cancellation is an explicit asynchronous aggregate operation: `cancelAndPublishContext()` records cancellation and publishes the cancelled state in the signed authority-context chain. The aggregate restores its previous lifecycle if publication fails. Existing tickets are not implicitly revoked; ticket revocation remains a distinct MajikTicket status update.

EventMetadata remains a detached, unsigned display projection. Authority-bearing fields (including status, admission, payment, ownership, cancellation, schedule revision and online access) are rejected, and secret-looking identifier/reference property names do not bypass the extension key filter. Pure conversions and the aggregate/static conveniences remain public.

The public type suite covers custom metadata extensions, reserved authority-key collisions, mutually exclusive party-size inputs, the exact event-entry@1 ticket draft input, the PendingTicket issue result, and root exports. Ticket mapping coverage exercises built-in event categories and plus-one/plus-two party totals. Existing suites retain lifecycle matrix, issuance gate, protocol V1 dispatch, multi-day/seat/session/benefit capability, attendance-mode, and MajikTicket issue/finalize/verify/redeem integration coverage.

Current Windows install/API-generation/full-check, minimum-runtime, and package review requirements are consolidated under Phase 11. This phase does not add CI, publish a package, or create a GitHub Release.


## Phase 11 — Adversarial security hardening and V1 implementation closeout

PR #14 completes the V1 security implementation acceptance matrix. Key-source validation checks supported mnemonic word counts/languages and the bounded vault-passphrase policy before derivation. Dangerous MajikKey JSON is bounded across string and object inputs; hostile reflection/accessor behavior fails closed. Key-import errors are sanitized, the aggregate reconstruction path requires a module-private token, and security-sensitive runtime classes/prototypes are frozen. Repository save records are validated through own data descriptors and serialized byte payloads are copied within explicit size limits. Regression coverage includes invalid mnemonic checksums, unsupported languages/word counts, weak/missing/oversized passphrases, locked/incomplete key instances, malformed/conflicting dangerous secrets, secret egress, externally locked signing, hostile repository records, and stale/forked/missing authority contexts.

### V1 pre-release acceptance

The planned V1 feature and architecture acceptance set is complete: package/API boundaries, event identity, event-owned key lifecycle, domain model and supported event formats, schedule/venue/content, signed authority context, MAJIKEVENT V1 persistence, Node repository, event-entry@1 ticket mapping, delegated issuer, independent scanner verification, redemption composition, lifecycle constraints, detached display metadata, and adversarial security boundaries are implemented and covered by regression tests.

The remaining work is execution-based release sign-off, not a missing V1 feature:
- Run `npm ci`, `npm run docs:api`, and `npm run check` on Windows under Node.js 22.12.0.
- Repeat the full checks on the current development runtime.
- Review/commit the generated `API_REFERENCE.md` export inventory and inspect the package tarball/entry points.
- Review dependency and package contents before creating any release tag or publishing.

No CI/workflow addition, release version bump, GitHub Release, or npm publication is included. The exact release gates are maintained in `CHECKLIST.md`.

### Accepted V1 exclusions

Database/browser adapters and browser distribution, distributed redemption/scanner synchronization, atomic seat inventory, scoped date/session/inclusion usage ledgers, payment settlement/refunds, benefit fulfillment, contest operation workflows, hosted event/marketplace features, and `MajikEventManager` remain intentionally deferred. Their ownership boundaries are documented in the README, API reference, and security policy; they are not blockers for the scoped MajikEvent V1 implementation.
