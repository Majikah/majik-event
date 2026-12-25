# MajikEvent

**An event-domain SDK composed with a dedicated MajikKey identity and designed to integrate with MajikTicket.**

MajikEvent is the domain model for representing one event as a durable, independently identifiable object with its own cryptographic authority. Every MajikEvent owns one dedicated MajikKey account. That account supplies the event's cryptographic identity and signing authority when the event is integrated with MajikTicket.

MajikEvent is not a ticket marketplace, event-hosting SaaS, payment processor, identity provider, or replacement for MajikTicket. It models the event and its authority; MajikTicket remains the protocol and SDK for portable ticket documents, issuance, verification, and redemption.

> **Project status (2026-12-25):** The MajikEvent V1 implementation roadmap (Phases 0–11) is merged through PR #14, including lifecycle/metadata/ticketing closeout (PR #13) and adversarial security hardening (PR #14). The planned V1 feature scope is complete within the boundaries below. The package remains an unreleased `0.1.0` pre-release candidate: locked-dependency installation, generated API inventory, complete runtime checks, and final package review must pass before publication.


The package currently targets Node.js >=22.12.0 and exposes the filesystem repository only from `@majikah/majik-event/node`. Browser-specific support is not claimed. The dependency on MajikTicket is pinned to 1.0.1; see the changelog and release checklist for the remaining verification gates.

## Core idea

~~~text
MajikEvent
  ├── Event identity
  ├── Event details and lifecycle
  ├── Schedule and sessions
  ├── Venue and attendance mode
  ├── Event content
  └── EventAuthority
        └── one dedicated MajikKey handle
              ├── X25519 identity
              ├── Ed25519 signing
              ├── ML-KEM-768
              └── ML-DSA-87 signing
                    |
                    v
              MajikTicket adapters
                    |
                    v
              event-entry@1 tickets
~~~

The event ID, authority ID, and MajikKey fingerprint are different identities with different jobs:

- **EventId** identifies the event occurrence. MajikEvent reuses MajikTicket's UUIDv4 EventId contract.
- **AuthorityId** identifies the event's authority principal in MajikTicket.
- **MajikKey fingerprint** identifies the cryptographic account behind that authority.

Rotating the event's operational key must not change its EventId.

## Event-owned key creation

MajikEvent accepts four explicit key sources:

| Source | Input | Behavior |
| --- | --- | --- |
| Generate | Vault passphrase | Generate a fresh 24-word BIP-39 mnemonic and create a new MajikKey. |
| Mnemonic | 12- or 24-word mnemonic and vault passphrase | Create a MajikKey from the supplied mnemonic. |
| Existing instance | Unlocked MajikKey instance | Adopt the supplied account as this event's dedicated key. |
| Dangerous JSON | MajikKeyDangerousJSON object or JSON string | Reconstruct the unlocked account through MajikKey's explicit dangerous import API. |

The generated path uses **MajikKey.generateMnemonic(256)** for 24 words and **MajikKey.create(mnemonic, passphrase, label)** to derive the account. MajikKey requires a vault passphrase when creating an account from a mnemonic. The generated recovery phrase is returned once in the creation result so the application can present a backup flow. It is not retained in the event object.

Existing instances must be unlocked and contain MajikKey's complete core key set. MajikEvent adopts the supplied instance rather than copying private material. One MajikKey fingerprint must belong to only one event authority; do not reuse an event key for another event.

**MajikKeyDangerousJSON** contains unencrypted private-key material. It is supported only through an explicitly named dangerous input path. It must never be logged, persisted as ordinary event data, written into tickets, or sent to an ordinary service.

## Creation API

Create an event through the stable package entry point. The key-source discriminator is required.

~~~ts
import { createMajikEvent } from "@majikah/majik-event";

const created = await createMajikEvent({
  details: {
    name: "Majikah Developer Conference",
    description: "A gathering for builders.",
  },
  keySource: {
    kind: "generate",
    vaultPassphrase: process.env.EVENT_KEY_PASSPHRASE!,
  },
});

const event = created.event;

// Present created.recoveryPhrase through a protected backup flow.
// Do not log or persist the phrase in the event aggregate.
~~~

The other supported sources use the same `keySource` property:

~~~ts
keySource: {
  kind: "mnemonic",
  mnemonic: suppliedTwelveOrTwentyFourWordPhrase,
  vaultPassphrase: eventVaultPassphrase,
}
~~~

~~~ts
keySource: {
  kind: "instance",
  key: unlockedMajikKey,
}
~~~

~~~ts
keySource: {
  kind: "dangerous-json",
  json: dangerousMajikKeyJson,
}
~~~

The exact input/result types and validation behavior are documented in the [API reference](API_REFERENCE.md).
 
## Compatibility with MajikTicket

MajikEvent is the higher-level event domain. MajikTicket remains independent and must never import MajikEvent.

MajikEvent composes the existing MajikTicket contracts and adapters, including:

- **MajikKeySigningProvider** for authority signing and signer-provider integration.
- The public authority identity resolver exposed by **MajikKeySigningProvider**; the current factory derives the authority descriptor through that provider. The separate `createTicketAuthorityIdentity()` helper is not used by the current factory.
- **MajikKeyAuthorityRecordCrypto** for signed authority records and event-context updates.
- **TicketAuthorityProvider**, **AuthoritySignerRosterResolver**, **TrustResolver**, **AuthorityContextResolver**, and **TicketEligibilityEvaluator** for the event-specific integration boundary.

For event tickets, MajikEvent maps its event identity and admission decisions into MajikTicket's existing **event-entry@1** profile. It does not create another ticket format, identity system, signer protocol, or event-entry profile version.

The event-entry profile's signed data can carry the event ID, schedule revision at issue, attendance mode, an explicit date or session allowlist, party size, optional admission class/section/gate/seat assignments, and inclusion entitlements. MajikEvent's public `EventTicketLifecycle` composes MajikTicket's existing issuance coordinator/issuer, verifier/verification service, and redeemer for an event-specific workflow. MajikTicket remains the owner of ticket parsing/serialization, proof validation, signature cryptography, verification semantics, redemption counters, and signed receipts.

A schedule revision and MajikTicket's generic authority-context revision are separate counters. They may advance together when the implementation chooses to do so, but they must not be conflated.



### Complete event-ticket workflow

Use `createEventTicketLifecycle(event, options)` on the issuer side to validate the current authenticated authority/roster/context, start coordinated issuance, collect any additional required proofs, finalize and serialize the ticket, verify it against independently supplied scanner context, and redeem a ticket-wide use through the supplied atomic store.

A scanner deployment can use `createEventTicketAdmissionService()` with out-of-band trust material, an application-provided `RedemptionStore`, and a separate receipt signer. The scanner does not need the event authority or issuer private keys.

Scanner context is independent of ticket content: supply the expected EventId from the scanner configuration and the actual calendar date or session. If a gate is configured, supply the actual gate ID. Missing scan facts fail indeterminate; mismatches are denied. The scanner must pass its original valid result from `verify()` to `redeem()`; caller-constructed results are rejected and the result's payload digest is checked against the ticket. Reuse the same result object and exact redemption attempt after an uncertain response so the store can replay the original receipt even after expiry.

The event authority key, issuer key, and receipt signer key must all be separate. MajikTicket V1's usage counter is ticket-wide; seat inventory, payment settlement, and per-date/session/inclusion quotas remain host-application responsibilities. The Node FileRedemptionStore is a same-host reference adapter, not distributed coordination.

## Domain boundaries

The initial domain is intentionally focused:

- **Event:** identity, event details, lifecycle status, and visibility.
- **Schedule:** time zone, dates, sessions, and append-only schedule revisions.
- **Venue:** physical, online, and hybrid venue details; no reusable online-access secrets.
- **Content:** hosts, sponsors, tags, images, and social links.
- **Authority:** one event-owned MajikKey, public authority identity, key lifecycle, and signed context updates.
- **MajikTicket integration:** event-entry@1 mapping plus issuer-side lifecycle and scanner-side admission compositions over MajikTicket's existing public services.

Bookings, ticket inventory, checkout, payment settlement, refunds, catalogue commerce, marketing automation, event discovery, and organizer-account management are outside the first foundation.

## Security principles

- Never put mnemonics, vault passphrases, raw private keys, or dangerous JSON into event metadata, ticket metadata, event-entry profile data, or logs.
- Use MajikKey's safe encrypted JSON representation for protected persistence; rehydrated keys remain locked until explicitly unlocked.
- Treat a locked event key as unavailable for signing. Do not silently downgrade or substitute another event's key.
- Keep public key descriptors separate from private signing material.
- Keep event identity stable across key rotations.
- Treat outer ticket metadata as display-only. Admission and access rights belong in signed MajikTicket claims and authenticated event context.
- Never embed online join tokens, passwords, bearer URLs, or reusable access credentials in a ticket.

## Persistence and restoration

MajikEvent's independent `MAJIKEVENT` V1 envelope stores a key-free event snapshot alongside MajikKey's registry-only encrypted JSON. It does not serialize a mnemonic, vault passphrase, raw private key, or a live key object. Restoring an event rebuilds and validates the domain state and returns its dedicated MajikKey locked; an application must explicitly unlock it before signing.

The portable `EventRepository` contract supports lookup by EventId and authority-key fingerprint and requires implementations to enforce both identities atomically on save. A same-event key rotation may replace its fingerprint in the same atomic write, releasing the previous fingerprint; a fingerprint already owned by another event must be rejected. The Node adapter is available from `@majikah/majik-event/node` and uses an exclusive lock file plus an atomic manifest commit point. Browser and database adapters remain host-specific so their transaction and concurrency semantics can match the application that uses them.

The trust anchor and rollback checkpoint preserved in an event snapshot are historical continuity data, not a self-authenticating root of trust. Verifiers must provision their trusted anchor and monotonic checkpoint independently and validate the signed MajikTicket trust bundle with MajikTicket's trust services; restoring an event must never promote embedded trust data into an out-of-band trust decision. The filesystem adapter's SHA-256 digest detects payload corruption; it is not an authenticity or backup mechanism. After an unclean process termination, an operator must confirm no writer remains and remove a stale `repository.lock` before reuse.

## Documentation

| Document | Purpose |
| --- | --- |
| [Masterplan](MASTERPLAN.md) | Product boundaries, domain model, architectural invariants, and implementation phases. |
| [Checklist](CHECKLIST.md) | Acceptance, security, compatibility, testing, and release gates. |
| [Roadmap](ROADMAP.md) | Milestones and current project status. |
| [API reference](API_REFERENCE.md) | Supported package entry points, aggregate methods, public types, and generated export inventory. |
| [Security policy](SECURITY.md) | Key custody, trust provisioning, persistence guarantees, and operational limits. |
| [Changelog](CHANGELOG.md) | Implemented changes and explicitly deferred capabilities. |
| [Domain design](docs/superpowers/specs/2026-12-23-majik-event-domain-design.md) | Detailed design and decisions for event-owned MajikKey composition. |
| [Foundation implementation plan](docs/superpowers/plans/2026-12-23-majik-event-foundation.md) | Task-by-task plan for the first implementation stages. |
| [Domain expansion implementation plan](docs/superpowers/plans/2026-12-24-majik-event-domain-expansion.md) | Implementation contract, task ownership, and phase-by-phase acceptance gates. |

## Related projects

- [MajikTicket](https://github.com/Majikah/majik-ticket) — ticket-document protocol and SDK.
- [MajikKey](https://github.com/Majikah/majik-key) — deterministic multi-algorithm cryptographic identity and key management.


## Latest MajikTicket V1 integration requirements

The event-owned MajikKey is the event authority signer only. MajikTicket requires separate, mandatory authority and issuer signatures. Ticket issuance therefore uses a distinct issuer principal, signer ID, authority key ID, and MajikKey account/fingerprint supplied by the host application or issuer service. The event authority must explicitly delegate the issuer for the ticket-issuance scope in a signed, time-bounded authority manifest. Do not reuse the event authority key or fingerprint as the issuer, staff, holder, or receipt-signer key.

The complete trust bootstrap includes an authority-signed signer roster and manifest, an explicit issuer delegation, an initial cumulative ticket-status snapshot, and an initial event-entry@1 authority-context snapshot. Provision the root trust anchor out of band and persist the rollback checkpoint separately from the replaceable trust bundle. Use MajikTicket's AuthorityTrustService and public record helpers; it validates trust material but does not publish or distribute it. MajikEvent or the host application owns that storage and distribution.

MajikEvent's `EventTicketLifecycle` composes MajikTicket's public services as separate stages: MajikTicketIssuanceCoordinator and MajikTicketIssuer for issuance; MajikTicketVerificationService and MajikTicketVerifier for verification; and MajikTicketRedeemer for stateful redemption. A scanner can instead use `EventTicketAdmissionService` with public trust material and an application-owned store, without event/issuer private keys. Parsing, verification, eligibility, and redemption are not interchangeable. Never report admission success until required redemption and application-owned atomic consumption have succeeded. Scanner calls must independently supply expected EventId plus actual date/session and any configured gate.

For in-person, online, and hybrid convenience issue helpers, MajikTicket supplies attendanceMode; omit that field from profileData passed to those helpers. When creating a generic event-entry draft, the full entitlement shape requires attendanceMode, access, and partySize. Delegate profile validation and canonical encoding to MajikTicket.

**Important V1 limit:** the generic MajikTicket V1 redemption counter is ticket-wide. Signed date/session allowlists and inclusion redemption schedules do not create separate per-date, per-session, or per-inclusion usage counters. Any such quotas or item fulfilment guarantees belong to an application-owned atomic transaction/store. A paid-add-on purchaseRef is only a linkage reference; verify payment settlement in the host system before issuing the inclusion. The Node-only FileRedemptionStore is same-host only and does not coordinate disconnected scanners.


## Supported event formats

A single MajikEvent aggregate is designed to represent seat-based events, concerts, online/hybrid events, multi-day events, freebies/giveaways, plus-one/two/larger parties, theater performances, movie-house screenings, clubs, seminars and contests. Categories do not create separate event classes or ticket protocols; seating, attendance, dates/sessions, party size and benefits are composable capabilities.

MajikTicket event-entry@1 already carries attendance mode, date/session access, total party size, optional seat assignments and optional inclusions. partySize includes the primary attendee: plus-one is two people, plus-two is three. A seat claim does not reserve inventory. The host application owns seat inventory, booking, payment and benefit fulfillment.

Contest events can issue admission or participant-access tickets. Submissions, judging, scoring, voting and prize adjudication remain separate contest/application capabilities.

## Event lifecycle and metadata

The V1 lifecycle is draft, scheduled, ongoing, postponed, moved, cancelled and completed. Every requested transition is checked against the V1 matrix and appended to immutable history; cancelled/completed are terminal and local clock passage never mutates status. A moved transition identifies schedule, venue or combined movement and must reference the aggregate's exact current replacement revision(s), including when the move is confirmed. Only scheduled/ongoing events without a pending move can issue new tickets. Cancellation uses `event.cancelAndPublishContext()`: it publishes the cancelled state in the signed authority-context chain and rolls back the lifecycle if publication fails. Ticket revocation is a separate MajikTicket status update.

EventMetadata<TCustom> has required and optional fields plus caller-typed, safe JSON extensions. name is required, while schedule/presentation fields are optional so unscheduled drafts can exist. The public pure conversions/parsers produce detached snapshots; parsing rejects reserved-key collisions, unsafe objects, unsupported values, secret-bearing property names, and authority-bearing fields such as status, admission, payment, ownership, cancellation, schedule revision and online access. Metadata remains display-only and never grants admission, payment, ownership, lifecycle or online access.

## Two ticket issuance paths

The high-level event.issueTicket(ticketSdk, input) method maps event state and delegates to MajikTicket.issueEvent(), returning PendingTicket. The low-level event.toTicketDraftInput(input) returns the exact typed event-entry@1 input for direct use with MajikTicket.createEventDraft() or issueEvent(). The event authority key is not the issuer key; the issuer remains separate and explicitly delegated.

## Separate future manager

MajikEventManager is a future orchestration/ownership layer for applications that need to coordinate both MajikEvent and MajikTicket instances or collections. It is not part of the event aggregate or this initial implementation. MajikEvent may directly depend on MajikTicket; MajikTicket must never depend on MajikEvent.

## Protocol, source layout and type safety

MajikEvent has its own versioned event-domain protocol, independent of MJKTIX, with exact V1 dispatch and no fallback parsing. Core domain/protocol/services/validation live under src/core; shared pure helpers and payload utilities under src/core/utils; MajikTicket adapters under src/adapters/majik-ticket; public facade/factories/aliases under src/majik-event.ts; root public barrel under src/index.ts. Strict TypeScript, noImplicitAny and exactOptionalPropertyTypes are required; no explicit or inferred any is permitted.


---

## License

[Apache-2.0](LICENSE) — free for personal and commercial use.

---

## Author

Developed by **Josef Elijah Fabian (Zelijah)** | [Majikah Solutions OPC](https://majikah.solutions/about)

**Developer**: [Josef Elijah Fabian](https://github.com/jedlsf)

**GitHub**: [https://github.com/Majikah](https://github.com/Majikah)

**Project Repository**: [https://github.com/Majikah/majik-event](https://github.com/Majikah/majik-event)

---

## Contact

- **Business Email**: [business@majikah.solutions](mailto:business@majikah.solutions)
- **Official Website**: [https://www.thezelijah.world](https://www.thezelijah.world)
- **Majikah Ecosystem**: [https://majikah.solutions](https://majikah.solutions)

## Package entry points

The package is ESM and targets Node.js `>=22.12.0`.

Use the package root for the event aggregate, domain types, protocol contracts, and portable repository interface:

```ts
import {
  MajikEvent,
  createMajikEvent,
  createEvent,
} from "@majikah/majik-event";
import type { EventRepository } from "@majikah/majik-event";

// Optional pure payload, parsing, inspection, and JSON utilities:
import {
  buildEventPayload,
  createEventPayload,
  parseEventPayload,
  inspectEventPayload,
} from "@majikah/majik-event/utils";
```

The root `MajikEvent` value is the static SDK orchestrator. Alongside `create` and `restore`, it exposes `toTicketMetadata`, `fromTicketMetadata`, `buildPayload`, `createPayload`, `parsePayload`, `inspectPayload`, and ticket composition factories such as `createTicketLifecycle`. Returned values remain aggregate instances and satisfy `instanceof MajikEvent`.

The `@majikah/majik-event/utils` subpath is a portable, pure-helper entry point. It includes bounded JSON validation/cloning, safe own-property inspection, canonical JSON, date/timestamp helpers, binary helpers, and event-payload construction/parsing/inspection. Payload inspection validates the event state but does not unlock keys or authenticate a trust bundle. MAJIKEVENT currently has only V1, so no no-op migration or upgrade helper is exposed; version-to-version migration will be added only when a later protocol version exists.

The Node filesystem reference adapter is a separate entry point and is not loaded by the root API:

```ts
import {
  NodeFileEventRepository,
} from "@majikah/majik-event/node";
```

Do not import internal `src/core` or `src/adapters` paths from consumers. The supported export map is documented in [API_REFERENCE.md](API_REFERENCE.md). Security and operational limits are documented in [SECURITY.md](SECURITY.md). The package has not been published as a public release merely because the release files exist in the repository.
