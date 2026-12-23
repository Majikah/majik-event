# MajikEvent Domain and Event-Owned MajikKey Design

**Date:** 2026-12-23  
**Status:** Initial design baseline  
**Scope:** Repository initialization and first implementation foundation

## 1. Intent

MajikEvent is a TypeScript class domain for representing one event occurrence as a cohesive object. Each MajikEvent is composed with its own dedicated MajikKey account. That account provides the event's cryptographic identity and authority when MajikEvent integrates with MajikTicket.

The goal is not to build a complete event-management platform. The goal is to define a clean event aggregate and its own authority identity, then compose MajikTicket for portable event-entry credentials.

## 2. Goals

- Represent one event as a stable aggregate with an EventId.
- Ensure every event owns one dedicated MajikKey account.
- Support the four requested key inputs: generation, mnemonic, unlocked class instance, and dangerous JSON.
- Preserve MajikKey's actual validation, derivation, lock, and import behavior.
- Keep recovery material out of event state and ticket documents.
- Model event details, lifecycle, schedule, venue, and content.
- Publish event-specific authority context through MajikTicket's generic ports.
- Use MajikTicket's existing event-entry@1 profile and avoid a parallel ticket protocol.

## 3. Non-goals

This design does not include a ticket marketplace, commerce, payment settlement, refund or payout workflows, seat inventory sales, organizer membership/permissions, event discovery, analytics, hosted event APIs, cloud sync, or meeting/streaming infrastructure.

It does not modify MajikTicket's ticket wire format, signer transcript, authority record format, hash registry, profile descriptor, verifier, or redeemer.

## 4. Current dependency facts

The design follows the public repositories and exports inspected for this initialization:

- MajikEvent was empty when repository initialization began.
- MajikTicket's architecture states that MajikEvent is the higher-level integration and MajikTicket must not import MajikEvent.
- MajikTicket exports EventId as a canonical UUIDv4 identity for one event occurrence. Its AuthorityId, AuthorityKeyId, SignerId, and key fingerprint have separate meanings.
- MajikTicket exports TicketAuthorityProvider, SignerProvider, AuthoritySignerRosterResolver, TrustResolver, AuthorityContextResolver, and TicketEligibilityEvaluator.
- MajikTicket exports MajikKeySigningProvider, createTicketAuthorityIdentity(), and MajikKeyAuthorityRecordCrypto.
- MajikKey exports MajikKey, MajikKeyDangerousJSON, MajikKeyJSON, and the methods used by the key-source design.
- MajikKey's standard core key set is X25519, Ed25519, ML-KEM-768, and ML-DSA-87.
- MajikKey's generate API accepts strength 128 or 256; strength 256 produces a 24-word BIP-39 mnemonic.
- MajikKey.create accepts a mnemonic, a required vault passphrase, optional label, and options; it returns an unlocked account.
- MajikKey.fromDangerousJSON reconstructs an unlocked account from unencrypted private-key fields and is explicitly documented for controlled secret injection only.

The implementation must verify these contracts against the exact supported dependency versions when it begins. Package manifest versions alone do not prove that a dependency has been published to a registry.

## 5. Approaches considered

### A. Expose MajikKey as a public MajikEvent property

The simplest composition would expose a public event.key or event.majikKey property. This makes the relationship obvious, but it also gives every consumer direct access to the full mutable MajikKey API, including raw private-key getters while unlocked. It weakens the event's ability to enforce a focused authority boundary.

**Not selected:** composition should not require exposing the key handle as a general-purpose public property.

### B. Compose a private MajikKey inside EventAuthority

MajikEvent owns an EventAuthority component. EventAuthority privately owns the actual MajikKey instance and exposes the event's authority identity, fingerprint, lock state, lock/unlock operations, and configured MajikTicket signing/context adapters. The adapter uses the MajikKey-backed provider rather than extracting private bytes.

**Selected:** this preserves the requested event-owned MajikKey composition and keeps ordinary event consumers on the public identity/authority surface.

### C. Store only an external key reference

MajikEvent could store a string identifier and resolve the key from an application key manager on every operation. This makes persistence and multi-process hosting straightforward, but the event would no longer own or compose the MajikKey instance that the user explicitly wants as part of event creation.

**Not selected for the foundation:** a future host-managed key resolver may be an adapter, but the core event authority remains composed with a MajikKey handle.

## 6. Aggregate composition

~~~text
MajikEvent
  ├── eventId: EventId
  ├── details: EventDetails
  ├── lifecycle: EventLifecycle
  ├── schedule: EventSchedule
  ├── venue: EventVenue
  ├── content: EventContent
  └── authority: EventAuthority
        ├── authorityId: AuthorityId
        ├── signerId: SignerId
        ├── authorityKeyId: AuthorityKeyId
        ├── keyFingerprint: MajikKeyFingerprint
        ├── lock/unlock lifecycle
        ├── MajikTicket signer/provider adapters
        └── private #majikKey: MajikKey
~~~

The aggregate holds one EventAuthority. The authority holds one MajikKey. The key handle is not directly exposed as a public mutable property. MajikEvent and its adapter layer can perform authorized signing through the MajikTicket integration without exporting private key bytes.

The supplied unlocked MajikKey instance is adopted, not cloned. Callers must treat it as transferred to this event and must not attach the same key identity to another event. The event repository/registry must enforce uniqueness of key fingerprints across persisted events.

## 7. Key-source API

The intended source type is:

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

### Generate

1. Call MajikKey.generateMnemonic(256, language) to generate a random 24-word phrase.
2. Call MajikKey.create(mnemonic, vaultPassphrase, label, options).
3. Validate that the account is unlocked and has the complete core key set.
4. Construct EventAuthority with that account.
5. Return the event and the generated recovery phrase as a one-time creation result.

The phrase must not be retained on MajikEvent or any persisted event snapshot. The application is responsible for presenting it securely and collecting any backup confirmation it requires.

### Mnemonic

Call MajikKey.create() with the supplied valid 12- or 24-word phrase, the required vault passphrase, and the selected mnemonic language. The vault passphrase protects the MajikKey account; it is not the recovery phrase and must never be embedded in event data.

### Existing instance

Accept only an actual MajikKey instance. Require isUnlocked === true and isCoreComplete === true. MajikKey's core keys include X25519 identity, Ed25519 signing, ML-KEM-768, and ML-DSA-87 signing. This gives MajikTicket's signer adapter the standard hybrid signing capabilities available from the installed Majik Signature registry.

Do not silently unlock a locked instance, because the event factory does not have the caller's vault passphrase. Do not silently create a replacement account if validation fails.

### Dangerous JSON

Accept MajikKeyDangerousJSON only through the explicit dangerous-json source discriminator and reconstruct it through MajikKey.fromDangerousJSON(). This import contains raw, unencrypted private keys and returns an unlocked MajikKey without a KDF. Do not auto-detect dangerous JSON based on its fields.

The dangerous input may come from a protected secret manager or other explicitly controlled secret-injection channel. It must not be logged, persisted to ordinary application storage, transmitted to an ordinary API, placed in an event object, or included in a ticket.

## 8. Creation result and persistence boundary

The generated path needs to return the recovery phrase without storing it in the aggregate. The intended result is a discriminated creation result:

~~~ts
export type MajikEventCreationResult =
  | {
      readonly event: MajikEvent;
      readonly recoveryPhrase: string;
    }
  | {
      readonly event: MajikEvent;
      readonly recoveryPhrase?: never;
    };
~~~

Only the generate source returns recoveryPhrase. The mnemonic source does not return a copy of the caller's existing phrase. Instance and dangerous JSON paths do not return recovery material.

For persisted state, use MajikKey's normal MajikKeyJSON representation, which contains passphrase-encrypted private-key material. Treat it as protected account data even though it is not raw private-key JSON. Rehydrate with MajikKey.fromJSON(); the resulting key is locked until explicit unlock. Never use MajikKeyDangerousJSON as normal serialization.

The domain must not serialize:

- the original mnemonic or generated recovery phrase;
- the vault passphrase;
- any raw private-key bytes;
- MajikKeyDangerousJSON;
- transient signer/provider references.

## 9. Identity invariants

The following values are never interchangeable:

- EventId identifies the event occurrence.
- AuthorityId identifies the MajikTicket authority principal.
- MajikKey fingerprint identifies the cryptographic account.
- AuthorityKeyId identifies a specific authority key in the roster/manifest lifecycle.
- SignerId identifies an authorized signer in the authority's scope.
- ScheduleRevision identifies the event schedule state at issue.
- AuthorityContextReference.revision identifies a revision in the generic MajikTicket context chain.

The event authority identity is bound to the public X25519 key and to the signer descriptor whose fingerprint matches the MajikKey account. A key rotation updates authority key/roster records while preserving EventId and AuthorityId.

## 10. MajikTicket integration

MajikEvent integrates with MajikTicket through its exported public API.

- MajikKeySigningProvider is the signer and authority-provider adapter for MajikKey-backed ticket signing.
- createTicketAuthorityIdentity(authorityId, key, signer) projects the authority's public X25519 identity and validates that the authority-role signer fingerprint matches the MajikKey.
- MajikKeyAuthorityRecordCrypto signs authority manifests, key transitions, status updates, and authority-context records.
- AuthoritySignerRosterResolver supplies only authenticated signer-roster state.
- TrustResolver supplies authority and signer trust independently of ticket bytes.
- AuthorityContextResolver supplies event context freshness and chain status.
- TicketEligibilityEvaluator maps authenticated event state and independently supplied gate/session context into ticket authorization results.

The event-entry profile stays event-entry@1. Its signed claims include the event identity and explicit admission entitlements, including schedule revision at issue and any configured date/session access, party size, seats, and inclusions. MajikEvent decides which claims to issue; MajikTicket validates and signs them.

MajikTicket's outer event metadata remains display-only. Online access details are resolved after successful ticket verification and event eligibility evaluation. A ticket's signed expiry is not extended by a schedule amendment; when the new schedule lies beyond ticket expiry, the application must use MajikTicket's replacement/supersession flow.

## 11. Event domains

The foundation includes:

- **Event:** identity, descriptive details, event type/category, status, visibility, and lifecycle.
- **Schedule:** time zone, date range, stable sessions, schedule revision, and amendment records.
- **Venue:** physical address, online venue descriptor, or hybrid attendance.
- **Content:** host, sponsor, tag, image, and social-link records.
- **Authority:** event-owned MajikKey, public identity, signer roster, trust/context adapter, and key lifecycle.

The domain deliberately excludes full organizer accounts, inventory, booking/order state, payment settlement, refunds, ticket sales, catalogue management, event discovery, and analytics.

## 12. Security and failure behavior

- Missing, locked, incomplete, or mismatched event keys cause explicit errors.
- A signing request never falls back to an application-wide or organizer-wide key.
- Invalid key input must fail before event creation is reported successful.
- Duplicate key fingerprints across events are rejected by the event registry/repository boundary.
- A stale or missing authority-context chain is never treated as current.
- A forked or invalid revision chain fails closed.
- A schedule amendment is append-only and must be signed by the event authority authorized at that revision.
- A ticket's eventId is compared against independently trusted expected event context; it is never accepted merely because it came from the presented ticket.
- Ticket expiry, event cancellation, ticket revocation, and redemption remain distinct states.
- No private key, mnemonic, passphrase, or online credential is written to ticket claims or display metadata.

## 13. Validation strategy

Tests must cover all key sources and rejection cases; valid 12/24-word mnemonic handling; random 24-word generation; core-key completeness; lock/unlock behavior; safe serialization; dangerous JSON parsing boundaries; duplicate event-key fingerprints; stable EventId through schedule changes and key rotation; exact MajikTicket port implementations; event-entry@1 mapping; current/stale/missing/incomplete/forked/invalid context results; target-event mismatches; expiry boundaries; and absence of MajikTicket-to-MajikEvent dependencies.

The initial repository PR contains documentation only. These tests become gates in the implementation PRs and must not be claimed as already passing.


## 14. MajikTicket V1 compatibility addendum

This addendum is based on the current MajikTicket AGENTS.md, MAJIK_EVENT_README.md, API_REFERENCE.md, MJKTIX_SPEC.md, INSTALLATION_GUIDE.md, and SECURITY.md. It supersedes any earlier wording in this design that could be read as using the event-owned key for issuer signing or as attributing scoped redemption counters to MajikTicket V1.

### Event authority key is not the issuer key

The MajikEvent-owned MajikKey is bound only to the authority signer role. MJKTIX V1 requires separate authority and issuer proofs, distinct signer IDs and authority key IDs, and distinct signer identities/fingerprints. The same MajikKey fingerprint must not be reused for different signer IDs or roles. Ticket issuance therefore requires a separate issuer principal, signer ID, authority key ID, and MajikKey account provided by the host application or issuer service. The event authority explicitly delegates this issuer for the ticket-issuance scope through a signed authority manifest with bounded effective dates. An issuer's presence in the roster alone is not sufficient authorization.

### Authority trust bootstrap

The host integration must create an authenticated signer roster, an authority-signed manifest with the active authority identity and issuer delegations, an initial cumulative ticket-status snapshot, and an initial event-entry@1 context snapshot. The root trust anchor must be provisioned out of band, not discovered from a ticket or accepted from the same replaceable bundle it authenticates. The rollback checkpoint is persisted separately from the trust bundle. MajikTicket's AuthorityTrustService validates those records locally; it does not publish, distribute, fetch, or persist the bundle for the application. The application/MajikEvent owns this lifecycle and fails closed on missing, stale, incomplete, forked, invalid, or rolled-back state.

### Services and public API boundary

Configure MajikTicket through its root public exports. MajikKeySigningProvider implements SignerProvider, TicketAuthorityProvider, and HolderSignerResolver. Use createTicketAuthorityIdentity for the public X25519 event-authority identity. Use MajikKeyAuthorityRecordCrypto to sign records and MajikSignatureAuthorityRecordVerifier to verify records using public descriptors. Use AuthorityTrustService for trust, roster, status, and context resolution. Use MajikTicketIssuanceCoordinator/MajikTicketIssuer for issuance; both authority and issuer proofs are mandatory. Use MajikTicketVerificationService/MajikTicketVerifier for verification. Use MajikTicketRedeemer for the separate stateful redemption stage with an application-provided RedemptionStore and TicketRedemptionReceiptSigner. Node-only FileRedemptionStore is imported from the documented /node subpath and offers same-host coordination only.

Do not import MajikTicket internal source paths, duplicate its records/transcripts/canonicalization/profile validator, or introduce a MajikEvent dependency into MajikTicket.

### event-entry@1 authoring and quota semantics

Keep the existing event-entry@1 profile. The convenience issue methods issueInPersonEvent, issueOnlineEvent, and issueHybridEvent set attendanceMode; their profileData must omit it. Generic event-entry drafting with the full entitlement shape requires attendanceMode, access, and partySize. MajikTicket owns schema validation, bounds, canonical encoding, and profile version selection.

MajikTicket V1 redemption tracks the ticket-wide usage allowance only. Signed date/session allowlists and inclusion redemption schedules constrain which claims may be eligible; they do not create per-date, per-session, or per-inclusion consumed counters. The application must enforce any such quota or item fulfilment in its own atomic transaction/store. A paid-addon purchaseRef links to a host order line but is not evidence that payment settled; the host verifies settlement before granting the inclusion. A valid verification result is not proof of unused quota or successful admission.

### Event updates, verification, and admission

Use current authenticated context to evaluate event state, event identity, attendance mode, date/session, gate, and other admission rules. Expected EventId and scanner settings come from authenticated scanner/application configuration, never the presented ticket. A valid verification result is separate from redemption. Report admission success only after redemption and any required application transaction succeeds. Cancellation uses signed event context; ticket revocation uses ticket-status updates. Schedule amendments are append-only, keep EventId/AuthorityId stable, and cannot extend a ticket's signed expiry. A new schedule beyond expiresAt requires a replacement ticket and signed supersession reference.
