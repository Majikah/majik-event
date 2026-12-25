# Agent guidance

These instructions apply to coding agents working in this repository.

## Project purpose

MajikEvent is an event-domain SDK with one dedicated MajikKey authority per event occurrence. It composes MajikTicket for ticket issuance, verification, and redemption. It must not create a parallel ticket format or signature protocol.

## Package facts

- Package: **@majikah/majik-event**.
- TypeScript, ESM-only.
- Minimum runtime: Node.js 22.12.0.
- Public root: **src/index.ts**.
- Stable facade: **src/majik-event.ts**.
- Node filesystem adapter: **src/node.ts**, exposed as **@majikah/majik-event/node**.
- Pure utilities: **src/core/utils/index.ts**, exposed as **@majikah/majik-event/utils**.
- There is no **bin** entry and no MajikEvent CLI in this package.
- The package is still version 0.1.0 / unreleased unless the release owner updates that status.

Do not use deep internal source paths in consumer documentation or examples. The supported public imports are the three package entry points above.

## Architecture boundaries

- MajikEvent may depend on MajikKey and MajikTicket; neither dependency may import MajikEvent.
- Keep one composable event aggregate. Do not create event-category subclasses.
- Keep EventId, AuthorityId, issuer IDs, signer IDs, key IDs, and key fingerprints distinct.
- EventId remains stable across schedule changes and authority-key rotation.
- The event authority key, issuer/staff/holder keys, and receipt-signer key must be distinct.
- MajikTicket owns ticket formats, ticket signatures, proof validation, verification semantics, redemption counters, and signed receipts.
- Do not introduce payments, refunds, seat inventory, guest accounts, marketplace logic, online meeting credentials, or distributed redemption into this SDK.
- A seat assignment is a ticket claim, not an inventory reservation.
- The current public EventAuthority API can bootstrap authority trust and delegate/revoke issuers; it does not expose general staff/holder roster enrollment. Do not invent such methods or document a runnable multi-staff flow.
- MajikEventManager is a future concept only. Do not import it, export it, or describe it as an existing class.

## Security invariants

- Keep an explicit key-source discriminator: generate, mnemonic, instance, or dangerous-json.
- Never log, persist in ordinary event data, or serialize recovery phrases, vault passphrases, raw private keys, or dangerous JSON.
- Persist only MajikKey's registry-form encrypted JSON through the event envelope. Restored keys must start locked.
- Provision trust anchors and monotonic rollback checkpoints independently from replaceable event documents, bundles, and tickets.
- Fail closed on missing, stale, forked, unauthenticated, or rolled-back authority state.
- Scanner expected EventId/date/session/gate and presenter identity are independent scan facts, not ticket-supplied facts.
- Parse, verify, authorize, and redeem are separate operations.
- A redemption retry must reuse the original verifier-issued result object and exact redemption attempt.
- Never use display metadata as an authorization or payment source.
- Do not place online join credentials in event venue data, metadata, or public content.

## Source and documentation conventions

- Add JSDoc to every exported class, interface, type alias, enum/value contract, public method, and factory function.
- Explain the purpose of non-obvious properties and parameters, accepted modes, and relevant validation constraints.
- Avoid comments that merely restate a symbol name.
- Keep examples copyable and tied to the current public API. Label host-application placeholders clearly.
- Do not claim browser support, database adapters, distributed coordination, or CLI behavior without a shipped implementation and package entry.
- Update README.md, INSTALLATION_GUIDE.md, API_REFERENCE.md, SECURITY.md, and CHANGELOG.md when the public contract or user workflow changes.
- Preserve the API export markers in API_REFERENCE.md. Run the API generator after changing exports.
- Keep developer-only implementation plans and temporary checklists out of the public documentation set.

## Development and verification

Install the locked dependencies:

~~~bash
npm ci
~~~

Available repository scripts:

~~~bash
npm run build
npm run typecheck
npm test
npm run docs:api
npm run test:package
npm run check
~~~

Run npm run docs:api after public export changes. Run npm run check before proposing a change when the environment permits. Include unrun or failed checks honestly; do not claim they passed.

## Pull request scope

- Keep changes focused and reviewable.
- Add or update tests for behavior changes.
- Update public documentation for API changes.
- Do not add CI workflows, publish packages, tag releases, or change repository visibility unless specifically requested.
- Do not remove tests, build configuration, package verification scripts, or source files as part of a documentation cleanup.
