# MajikEvent API Reference

This reference describes the deliberately supported package entry points. The generated export inventory below is derived from the TypeScript declarations in `src/index.ts` and `src/node.ts`; run `npm run docs:api` after changing public exports.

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
```

The package root does not export or import the Node filesystem repository. Use the explicit `/node` entry only in Node.js applications. Internal source folders are not package subpaths.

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

Supported key sources are `generate`, `mnemonic`, `instance`, and the explicitly dangerous `dangerous-json` migration path. The event owns the adopted MajikKey lifecycle. Do not reuse one key fingerprint for unrelated event authorities.

## Aggregate and domain API

`MajikEvent` represents one event occurrence. It exposes canonical identity, authority, lifecycle, details, category, visibility, schedule, venue, seating, admission, benefits, content, metadata, and capability projections.

Principal methods:

- `updateDetails(input)` and `updateContent(input)` validate and update requested fields.
- `transitionLifecycle(input)` validates an explicit transition and appends immutable history. It does not infer transitions from a local clock.
- `amendSchedule(input)`, `amendVenue(input)`, and `amendAdmission(input)` validate domain changes and revisions.
- `toTicketMetadata()`, `parseMetadata(input, parser?)`, and `fromTicketMetadata(metadata, parser?)` provide detached display-metadata conversions.
- `toTicketDraftInput(input)` maps to MajikTicket's existing `event-entry@1` draft contract.
- `issueTicket(ticketSdk, input)` delegates to MajikTicket and returns a `PendingTicket`; proof collection/finalization remain MajikTicket responsibilities.
- `toSnapshot()` returns a detached, key-free snapshot.
- `serialize()` writes the MAJIKEVENT V1 envelope with registry-form encrypted MajikKey JSON.
- `MajikEvent.restore(bytes, extensionParser?)` validates and reconstructs the event. The restored authority is locked and must be explicitly unlocked before signing.

EventId identifies the event occurrence and remains stable across schedule amendments and authority-key rotation. A new occurrence requires a new event identity and dedicated authority.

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

## Persistence and protocol

The root exports the portable `EventRepository` contract and `EventRepositoryConflictError`. The contract requires atomic uniqueness for EventId and the active authority-key fingerprint and detached byte-array semantics.

MAJIKEVENT V1 is separate from MJKTIX. Version selection is exact; unsupported versions are rejected rather than downgraded. Restore revalidates domain state and signed authority continuity; embedded historical trust records do not become an out-of-band trust decision.

The Node filesystem adapter is imported from `@majikah/majik-event/node`. It uses an exclusive lock, immutable payloads, an atomic manifest commit point, and SHA-256 payload integrity checks. SHA-256 is not a signature, authenticity proof, backup, or distributed transaction. A stale lock fails closed and requires operator confirmation before removal.

## Runtime and compatibility

- Package format: ESM only.
- Minimum runtime: Node.js 22.12.0.
- Direct dependencies are pinned: MajikTicket 1.0.0, MajikKey 1.4.0, and MajikMoney 2.2.0.
- The Node filesystem adapter is same-host storage, not distributed coordination.
- Full MajikTicket issuance-coordinator/verification/redemption integration remains a separate Phase 6 gate.
- No CommonJS or browser-specific distribution is claimed.

## Public export inventory

Run `npm run docs:api` to regenerate the inventory directly from the package entry-point declarations.

<!-- API-EXPORTS:START -->

### Package root — @majikah/majik-event

The generated inventory is maintained by `npm run docs:api`. Until that command has been run and its output committed, the supported surface is summarized below.

| Entry point | Public surface |
| --- | --- |
| `@majikah/majik-event` | MajikEvent aggregate and factories; authority interfaces and inputs; event details, lifecycle, schedule, venue, seating, admission, benefits, content and metadata types; event ticket input and metadata projection types; selected MajikTicket/MajikKey interoperability types; MAJIKEVENT protocol dispatcher, registry, errors and V1 descriptor; portable EventRepository contract and conflict error. |
| `@majikah/majik-event/node` | `NodeFileEventRepository`, `EventRepositoryBusyError`, and `NodeFileEventRepositoryOptions`. |

<!-- API-EXPORTS:END -->
