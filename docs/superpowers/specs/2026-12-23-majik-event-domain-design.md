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
