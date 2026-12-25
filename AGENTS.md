# Agent guidance

## Project purpose and boundaries

MajikEvent is an event-domain SDK with one dedicated MajikKey authority per event occurrence. MajikTicket owns ticket protocol and lifecycle primitives. MajikEvent composes them; it must not fork or duplicate MJKTIX protocol behavior.

- Preserve the one-way dependency direction: MajikEvent may depend on MajikKey and MajikTicket; neither dependency may import MajikEvent.
- Keep one composable event aggregate. Do not add category-specific event subclasses.
- Do not introduce a marketplace, payments, refunds, hosted event service, organizer identity platform, seat inventory, or distributed redemption into this SDK.
- Keep EventId, AuthorityId, signer IDs, key IDs, issuer IDs, and key fingerprints distinct.
- The event authority key is separate from issuer/staff/holder signers and the redemption receipt signer.

## Package and source layout

- TypeScript ESM package; supported Node.js floor is `>=22.12.0`.
- `src/index.ts` is the package root; `src/majik-event.ts` owns the static `MajikEvent` orchestrator and the aggregate instance type.
- `@majikah/majik-event/node` is the only supported Node filesystem-adapter entry. Do not import Node-only adapters from the portable root.
- `@majikah/majik-event/utils` is the supported pure-utility/payload-helper entry, implemented in `src/core/utils/index.ts`.
- Internal `core`, `validation`, `services`, and adapter implementation paths are not supported package subpaths, except the deliberate `./utils` entry mapped to `src/core/utils/index.ts`.
- Import MajikTicket contracts only from its public package root (except its documented `/node` entry in Node-only tests/adapters).
- Do not create local substitutes for MajikTicket IDs, ticket schemas, signature rules, trust records, or redemption receipts.
- Keep direct dependency versions deliberate and exact; update package.json and package-lock.json together.

## Security invariants

- Use an explicit MajikEvent key-source discriminant: `generate`, `mnemonic`, `instance`, or explicitly dangerous `dangerous-json`.
- Never retain, log, or serialize recovery phrases, vault passphrases, or raw private-key material.
- Persist only MajikKey's registry-form encrypted JSON. Restored event keys must begin locked.
- A trust anchor and monotonic rollback checkpoint must be provisioned independently from replaceable event documents and ticket bytes.
- Fail closed on missing, stale, forked, or unauthenticated authority context and signer-roster state.
- Factory functions for ticket lifecycle, verification, and admission perform trust/signer/receipt-signer preflight. Do not expose a constructor path that bypasses those checks.
- Scanner expected EventId/date/session/gate and holder identity are independent scanner facts, never values trusted from the presented ticket.
- A valid verification result is not a redemption receipt or inventory reservation. Reuse the exact attempt and verifier-issued result for retries.
- Bound recursive validation of all untrusted JSON-like input. Never evaluate getters while validating untrusted objects.

## Domain and persistence rules

- Event lifecycle and schedule revisions are explicit, immutable, and append-only.
- EventId remains stable across schedule amendments and authority-key rotation.
- Schedule revisions are structurally linked by predecessor revision. Tamper-evident published event-context history is provided by MajikTicket's signed authority-context chain; do not claim a separate schedule digest chain in MAJIKEVENT V1.
- MAJIKEVENT V1 must use exact format/version dispatch. Unknown versions must never fall back to V1.
- Keep snapshots key-free; serialize the encrypted key separately.
- EventRepository implementations must enforce EventId and authority-key-fingerprint uniqueness atomically and return detached byte arrays.
- NodeFileEventRepository is a same-host reference adapter, not distributed coordination or a power-loss durability guarantee.
- Browser/database persistence and distributed inventory/redemption require a concrete consumer contract before implementation.

## Code and test conventions

- Strict TypeScript, `noImplicitAny`, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, and no implicit `any`.
- Validate `unknown` at trust boundaries. Prefer own data descriptors and reject accessors, symbols, unsafe prototypes, cycles, and excessive structures.
- Use `luxon` for user-facing relative-time formatting if such UI is ever introduced; this SDK should not add UI dependencies.
- Add regression tests for every trust-boundary, parsing, serialization, concurrency, or lifecycle change.
- Public API tests must import from the package root. Internal tests may import implementation modules.
- Keep the generated export inventory in `API_REFERENCE.md` synchronized with `npm run docs:api`.
- Keep reusable pure functions in `src/core/utils`; domain-specific rules stay with their owning domain/service. Do not create duplicate validators, canonicalizers, or descriptor readers in adapters.
- `MajikEvent` is the static composition/orchestration surface. Preserve the event aggregate instance type, `instanceof MajikEvent`, and existing static factory/restore/metadata methods when expanding it.
- Utility payload inspection is not trust authentication, key unlocking, redemption, or migration. Do not add migration/upgrade placeholders without a real previous/next protocol version.

## Lifecycle and metadata invariants

- Never infer or mutate EventStatus from local wall-clock passage. Status changes only through explicit, matrix-validated transitions.
- A moved transition must identify schedule, venue, or both and reference the exact current replacement revision(s). Revalidate those references when confirming the move.
- Do not use the synchronous generic lifecycle transition method to cancel an aggregate. Use `cancelAndPublishContext()` so the cancelled event context is signed; restore lifecycle state if publication fails.
- Ticket revocation is a separate MajikTicket status update and must not be implied by event cancellation.
- EventMetadata is an unsigned, detached display projection. Reject authority-bearing claims and secret/reusable credential property names, including names suffixed with `Id`, `Ref`, `Reference`, or `Fingerprint`.
- Preserve caller-typed safe JSON extensions and pure detached metadata conversions; never use display metadata as admission, payment, ownership, lifecycle, schedule, or online-access authority.

## Verification

Run from a clean checkout using the lockfile:

```powershell
npm ci
npm run docs:api
npm run check
```

The release candidate must also be checked on Node.js 22.12.0 and the current development runtime. Do not claim any command passed unless it was actually executed and its result inspected.

Do not add CI workflows, publish npm packages, create GitHub releases, or merge pull requests unless explicitly requested.
