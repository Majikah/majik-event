# MajikEvent API Reference

This reference describes the deliberately supported package entry points. For an event-owner walkthrough with copyable setup, issuance, and scanner examples, see [INSTALLATION_GUIDE.md](INSTALLATION_GUIDE.md). This SDK currently has no CLI; see [CLI_README.md](CLI_README.md). The generated export inventory below is derived from the TypeScript declarations in `src/index.ts` and `src/node.ts`; run `npm run docs:api` after changing public exports.

## Installation and module entry points

The package is ESM and targets Node.js `>=22.12.0`.

```ts
import {
  MajikEvent,
  createMajikEvent,
  createEvent,
} from "@majikah/majik-event";

import {
  NodeFileEventRepository,
} from "@majikah/majik-event/node";

import {
  buildEventPayload,
  createEventPayload,
  parseEventPayload,
  inspectEventPayload,
} from "@majikah/majik-event/utils";
```

The package root does not export or import the Node filesystem repository. Use the explicit `/node` entry only in Node.js applications. Internal source folders are not package subpaths. The supported direct MajikTicket version is pinned to 1.0.1; update the dependency and compatibility tests together rather than widening the range casually.

## Event creation

`createMajikEvent(input)` is the factory implementation. `createEvent` is a direct function alias, while `MajikEvent.create(input)` is a static convenience wrapper that delegates to the same implementation. The `keySource` discriminant is mandatory.

```ts
import { createMajikEvent } from "@majikah/majik-event";

const result = await createMajikEvent({
  keySource: {
    kind: "generate",
    vaultPassphrase: process.env.EVENT_VAULT_PASSPHRASE!,
  },
  details: {
    name: "Majik Festival",
  },
});

const event = result.event;
// For kind "generate", recoveryPhrase is returned once on the result.
// Store it through a separately secured recovery flow; it is not retained by event.
```

Supported key sources are `generate`, `mnemonic`, `instance`, and the explicitly dangerous `dangerous-json` migration path. For `generate` and `mnemonic`, `vaultPassphrase` is required and bounded to 16–4096 characters; this is a minimum-length policy, not an entropy estimator. Optional `mnemonicLanguage` must be one of the BIP-39 languages supported by the pinned MajikKey version, and mnemonic creation verifies the checksum before deriving keys. The event owns the adopted MajikKey lifecycle. Do not reuse one key fingerprint for unrelated event authorities.

## Aggregate and domain API

`MajikEvent` is the static SDK orchestrator and aggregate instance type. Its static API includes creation, restoration, `toTicketMetadata()`/`fromTicketMetadata()` conversion, payload build/parse/inspection, and ticket lifecycle/verifier/admission composition. Returned event objects retain the aggregate instance prototype and satisfy `instanceof MajikEvent`. Each returned event represents one occurrence and exposes canonical identity, authority, lifecycle, details, category, visibility, schedule, venue, seating, admission, benefits, content, metadata, and capability projections.

Principal methods:

- `updateDetails(input)` and `updateContent(input)` validate and update requested fields.
- `transitionLifecycle(input)` validates an explicit transition and appends immutable history. It does not infer transitions from a local clock.
- `amendSchedule(input)`, `amendVenue(input)`, and `amendAdmission(input)` validate domain changes and revisions.
- `toTicketMetadata()`, `parseMetadata(input, parser?)`, and `fromTicketMetadata(metadata, parser?)` provide detached display-metadata conversions.
- `toTicketDraftInput(input)` maps to MajikTicket's existing `event-entry@1` draft contract.
- `issueTicket(ticketSdk, input)` maps validated event state and starts MajikTicket issuance, returning a `PendingTicket`.
- `createEventTicketLifecycle(event, options)` composes coordinated issuance, proof collection/finalization, independent trust-backed verification, and ticket-wide redemption.
- `createEventTicketVerifier(options)` creates an independent verification-only service from public trust material.
- `createEventTicketAdmissionService(options)` creates scanner-side verification and atomic redemption without event or issuer private keys.

The ticket lifecycle, verifier, and admission service instances are constructed through their factory functions. Their constructors are not intended as consumer entry points because the factories perform trust, signer, and receipt-signer preflight.
- `toSnapshot()` returns a detached, key-free snapshot.
- `serialize()` writes the MAJIKEVENT V1 envelope with registry-form encrypted MajikKey JSON.
- `MajikEvent.restore(bytes, extensionParser?)` validates and reconstructs the event. The restored authority is locked and must be explicitly unlocked before signing.

EventId identifies the event occurrence and remains stable across schedule amendments and authority-key rotation. A new occurrence requires a new event identity and dedicated authority.

## Utility entry point and payload helpers

Import pure helpers from `@majikah/majik-event/utils`; this subpath does not expose internal domain implementation files.

- `buildEventPayload(document)` serializes a validated MAJIKEVENT V1 protocol document.
- `createEventPayload(snapshot, encryptedKeyJson)` creates the V1 document around a key-free snapshot and registry-form encrypted MajikKey JSON.
- `parseEventPayload(bytes, extensionParser?)` validates the envelope and event snapshot without reconstructing or unlocking the key.
- `inspectEventPayload(bytes, extensionParser?)` returns validated non-secret metadata such as EventId, authority identity, lifecycle status, category, visibility, and revision numbers.
- `isJsonValue`, `cloneJsonValue`, `canonicalJsonStringify`, safe own-property readers, binary helpers, and timestamp/calendar-date functions are reusable pure utilities.

The same payload methods are available on the root `MajikEvent` orchestrator as `buildPayload`, `createPayload`, `parsePayload`, and `inspectPayload`. Inspection is not a trust decision or a substitute for `MajikEvent.restore()`. MAJIKEVENT currently supports only V1, so no artificial migration or upgrade operation is advertised.

## EventAuthority

`EventAuthority` is exposed as a read-only interface on `event.authority`; its concrete implementation and private MajikKey handle are not public.

- `createBootstrap(input)` establishes signed authority records and the initial event context.
- `delegateIssuer(input)` and `revokeIssuer(input)` append signed manifest revisions.
- `publishContext()` publishes a signed context revision for the current event state.
- `rotateKey(input)` performs the dual-control authority-key transition.
- `lock()` and `unlock(vaultPassphrase)` control access to signing operations.
- `createTicketSigningProvider(additionalSigners?)` composes the event authority signer with separate issuer/staff signers without returning the event key handle.
- `assertContextCurrent()` and `assertIssuerDelegated(issuerId, policy)` enforce fail-closed boundaries.

The trust anchor and monotonic rollback checkpoint must be provisioned and retained independently by the application.

## Ticket input and interoperability types

`EventTicketIssueInput<TCustom>` represents caller-supplied ticket claims. Event identity, configured admission, event schedule, inclusion scopes, and current signed context remain event-owned constraints. Ticket validity, signing policy, holder/transfer policies, and issuer identity are explicit caller inputs.

The package re-exports selected MajikTicket and MajikKey types used by public signatures. Their behavior and canonical definitions remain owned by those dependencies; this package does not fork their ticket or key protocols.

MajikTicket V1 date/session/inclusion scopes do not provide atomic consumption quotas. Seat allocation, payment settlement, quota consumption, and final admission remain application-owned or MajikTicket lifecycle responsibilities.

## End-to-end event ticket lifecycle

The root API composes MajikEvent with the pinned MajikTicket 1.0.1 public services; it does not implement a second ticket/signature protocol.

```ts
import { createEventTicketLifecycle } from "@majikah/majik-event";

const lifecycle = await createEventTicketLifecycle(event, {
  trustAnchor,       // provisioned out of band
  trustBundle,       // current authenticated authority records
  checkpoint,        // retained independently from the replaceable bundle
  signerBindings: [issuerBinding], // issuer key is distinct from event authority
  redemptionStore,   // application-owned atomic store
  receiptSigner,     // separate receipt-signing identity/key
  verifierId,
});

const pending = await lifecycle.issue(issueInput);
// Collect extra staff/holder proofs when the signing policy requires them.
const finalized = await lifecycle.finalize(pending);
const bytes = await lifecycle.serialize(finalized);

const verification = await lifecycle.verify(bytes, {
  expectedEventId: event.eventId, // from scanner configuration, not from the ticket
  calendarDate: "2027-04-01",     // required for date-based access
});
if (verification.status !== "valid" || !verification.eligible) {
  throw new Error("Ticket is not eligible for this scan.");
}

const attempt = lifecycle.createRedemptionAttempt();
// Keep the original verifier-issued result and exact attempt for retries.
const redemption = await lifecycle.redeem(finalized, verification, attempt);
```

Use `collectSignature(pending, signerId)` before finalization when explicit staff or bound-holder proofs remain outstanding. `createEventTicketLifecycle` validates the out-of-band root, current signed manifest/roster/context, configured signer descriptors, and bounded ticket-issuance delegation before returning the issuer-side composition.

For a scanner that must not hold event or issuer private keys, use `createEventTicketAdmissionService({ trustAnchor, trustBundle, checkpoint, verifierId, redemptionStore, receiptSigner, ... })`. Its public `EventTicketAdmissionOptions` interface extends `EventTicketVerificationOptions` with a required application-owned `RedemptionStore` and independent `TicketRedemptionReceiptSigner`. It exposes `parse`, `verify`, `createRedemptionAttempt`, and `redeem`:

```ts
const scanner = await createEventTicketAdmissionService(scannerOptions);
const parsed = await scanner.parse(bytes);
const scanContext = { expectedEventId, calendarDate: "2027-04-01" };
const verified = await scanner.verify(parsed, scanContext);
if (verified.status !== "valid") throw new Error("Ticket is not eligible.");
const attempt = scanner.createRedemptionAttempt();
await scanner.redeem(parsed, verified, attempt);
```

The redemption method accepts only the original valid result object issued by an `EventTicketVerifier` or `EventTicketAdmissionService` in this package. It does not accept caller-constructed verification objects. The adapter keeps that result immutable and tied to a MajikTicket digest; MajikTicket checks the digest against the ticket being redeemed. Reuse the same result object and exact attempt for retries so MajikTicket's store can return the original receipt even after the ticket's validity window has elapsed. A verification-only deployment can use `createEventTicketVerifier({ trustAnchor, trustBundle, checkpoint, verifierId, ... })`.

`EventTicketVerificationContext` requires an independently configured `expectedEventId`. Date-access tickets require the actual `calendarDate`; session-access tickets require the actual `sessionId`; an event configured with a gate requires the actual `gateId`. Missing context is indeterminate; mismatched event/date/session/gate context is denied. The optional holder-key fingerprint must come from the authenticated presenter, not the ticket.

Parsing is not verification. Verification is not redemption. A successful ticket-wide redemption is not proof that host-owned seat inventory, payment settlement, or item fulfilment succeeded. Persist/reuse the same verifier-issued result object and redemption attempt; MajikTicket's atomic store returns the original receipt for an exact retry.

## Persistence and protocol

The root exports the portable `EventRepository` contract and `EventRepositoryConflictError`. The contract requires atomic uniqueness for EventId and the active authority-key fingerprint and detached byte-array semantics.

MAJIKEVENT V1 is separate from MJKTIX. Version selection is exact; unsupported versions are rejected rather than downgraded. Restore revalidates domain state and signed authority continuity; embedded historical trust records do not become an out-of-band trust decision.

The Node filesystem adapter is imported from `@majikah/majik-event/node`. It uses an exclusive lock, immutable payloads, an atomic manifest commit point, and SHA-256 payload integrity checks. SHA-256 is not a signature, authenticity proof, backup, or distributed transaction. A stale lock fails closed and requires operator confirmation before removal.

## Runtime and compatibility

- Package format: ESM only.
- Minimum runtime: Node.js 22.12.0.
- Direct dependencies are pinned: MajikTicket 1.0.1, MajikKey 1.4.0, and MajikMoney 2.2.0.
- The Node filesystem adapter is same-host storage, not distributed coordination.
- Phase 6 issuer, independent verifier, and scanner admission compositions are exposed through the public event-ticket lifecycle API.
- No CommonJS or browser-specific distribution is claimed.

## Lifecycle transitions and cancellation

`event.transitionLifecycle(input)` applies one explicit V1 transition through the lifecycle matrix and appends its immutable history record. It does not derive status from the local clock. `cancelled` and `completed` are terminal.

A transition to `moved` must state whether the schedule, venue, or both changed. The aggregate requires each supplied revision to equal the current replacement revision and to be later than the initial revision. Confirming a pending move must repeat those exact current revision references and the confirmation/publication timestamps; a newer amendment makes the old move reference stale.

Cancellation is intentionally not available through the synchronous generic transition method. Use:

```ts
const result = await event.cancelAndPublishContext({
  occurredAt: new Date().toISOString(),
  actor,
  reason: "The event was cancelled by its authority.",
});
```

`cancelAndPublishContext()` records the terminal lifecycle transition and publishes the new cancelled event context through the event's signed MajikTicket authority-context chain. If publication fails, the aggregate restores its prior lifecycle. This operation does not revoke tickets; ticket revocation is a separate MajikTicket ticket-status update.

## Event metadata boundary

`EventMetadata<TCustom>` requires `name`; schedule and presentation fields remain optional for drafts. The pure `parseEventMetadata()`, `eventMetadataToTicketMetadata()`, and `eventMetadataFromTicketMetadata()` functions, along with the aggregate/static convenience methods, return detached display snapshots. Extension keys cannot collide with reserved fields, carry secret/reusable credentials, or introduce authority-bearing status, admission, payment, ownership, cancellation, schedule-state, or online-access fields. Event metadata never grants those capabilities.

## Public export inventory

Run `npm run docs:api` to regenerate the inventory directly from the package entry-point declarations.

<!-- API-EXPORTS:START -->

### Package root — @majikah/majik-event

The generated inventory is maintained by `npm run docs:api`. Until that command has been run and its output committed, the supported surface is summarized below.

| Entry point | Public surface |
| --- | --- |
| `@majikah/majik-event` | MajikEvent aggregate and factories; event-ticket issuer/verifier/admission lifecycle and options; authority interfaces; event details, lifecycle, schedule, venue, seating, admission, benefits, content and metadata types; ticket input/verification/redemption interoperability types; selected MajikTicket/MajikKey types; MAJIKEVENT protocol contracts; portable EventRepository contract. |
| `@majikah/majik-event/node` | `NodeFileEventRepository`, `EventRepositoryBusyError`, and `NodeFileEventRepositoryOptions`. |
| `@majikah/majik-event/utils` | Bounded JSON, safe object descriptors, canonical JSON, binary/timestamp helpers, and event-payload build/parse/inspect functions. |

<!-- API-EXPORTS:END -->
