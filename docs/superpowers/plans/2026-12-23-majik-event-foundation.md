# MajikEvent Core Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Build the initial TypeScript MajikEvent domain with one event-owned MajikKey authority and a clean integration boundary to MajikTicket.

**Architecture:** MajikEvent is the aggregate root. Its EventAuthority privately owns one MajikKey handle and exposes the event's public authority identity and MajikTicket adapters. MajikTicket remains an upstream dependency and never imports MajikEvent.

**Tech Stack:** TypeScript ESM, MajikKey, MajikTicket, Majik Signature through MajikTicket's adapters, Vitest, Node.js 22.12.0 or newer.

**Spec:** docs/superpowers/specs/2026-12-23-majik-event-domain-design.md

## Global Constraints

- Reuse MajikTicket's EventId, AuthorityId, AuthorityKeyId, SignerId, and public port contracts; do not define competing protocol identities.
- Use MajikKey.generateMnemonic(256) for generated 24-word recovery phrases.
- Use MajikKey.create(mnemonic, vaultPassphrase, label, options) for generated and supplied mnemonic paths.
- Existing MajikKey instances must be unlocked and core-complete before adoption.
- Dangerous JSON must be explicitly selected and imported only through MajikKey.fromDangerousJSON().
- Never persist or log mnemonics, vault passphrases, raw private-key bytes, or MajikKeyDangerousJSON.
- One MajikKey fingerprint may be assigned to only one event authority.
- The event-entry profile remains version 1.
- EventId, AuthorityId, key fingerprint, AuthorityKeyId, SignerId, schedule revision, and authority-context revision remain distinct.
- MajikTicket must never import MajikEvent.
- Use MajikTicket's public exports; do not import its internal source modules.

## Review Focus

- Invalid BIP-39 phrases, unsupported word counts, and language mismatch must fail before event creation.
- Locked or incomplete MajikKey instances must be rejected without implicit unlock or account replacement.
- Malformed or conflicting MajikKeyDangerousJSON must fail through MajikKey's validator.
- Reusing one MajikKey fingerprint for multiple event IDs must be rejected by the event registry/repository.
- Missing, stale, incomplete, forked, or invalid authority context must never produce a successful eligibility result.

---

### Task 1: Package foundation and dependency boundary

**Files:**
- Create: package.json
- Create: tsconfig.json
- Create: tsconfig.build.json
- Create: vitest.config.ts
- Create: .gitignore
- Create: src/index.ts
- Test: test/package-exports.test.ts

**Interfaces:**
- Consumes: none.
- Produces: an ESM package root with a browser-safe public entry and test/build scripts.

- [ ] **Step 1: Write the package-export smoke test**

Test that the built root entry exports the initial public namespace and does not expose internal implementation modules.

- [ ] **Step 2: Run the test to verify it fails**

Run: npm test -- --run test/package-exports.test.ts  
Expected: FAIL because the package and public entry do not exist.

- [ ] **Step 3: Create the TypeScript ESM package**

Set Node.js engine to >=22.12.0, define typecheck/test/build/package-export scripts, and add direct MajikKey and MajikTicket dependencies. Pin MajikTicket to the exact supported release or repository commit available to the build; do not assume registry publication without verification.

- [ ] **Step 4: Run typecheck and package tests**

Run: npm run typecheck && npm test && npm run build  
Expected: PASS with the initial root entry compiling.

- [ ] **Step 5: Commit**

~~~sh
git add package.json tsconfig.json tsconfig.build.json vitest.config.ts .gitignore src/index.ts test/package-exports.test.ts
git commit -m "chore: initialize MajikEvent TypeScript package"
~~~

### Task 2: Shared identity and event value objects

**Files:**
- Create: src/core/domain/event/event-details.ts
- Create: src/core/domain/event/event-status.ts
- Create: src/core/domain/event/event-visibility.ts
- Create: src/core/domain/event/event-category.ts
- Create: src/core/domain/event/index.ts
- Create: src/core/domain/index.ts
- Test: test/domain/event-details.test.ts
- Test: test/domain/event-identities.test.ts

**Interfaces:**
- Consumes: the public EventId and opaque identity parsers exported by MajikTicket.
- Produces: validated event details and a stable event identity contract.

- [ ] **Step 1: Write tests for the event value objects**

Cover required event name, bounded text/URL fields, status transitions, visibility values, category values, and EventId validation.

- [ ] **Step 2: Run tests to verify they fail**

Run: npm test -- --run test/domain/event-details.test.ts test/domain/event-identities.test.ts  
Expected: FAIL because the domain files do not exist.

- [ ] **Step 3: Implement the value objects**

Reuse MajikTicket's EventId type and UUIDv4 validation; do not create a second EventId brand. Keep organizer display data descriptive rather than implementing organizer accounts.

- [ ] **Step 4: Run the domain tests**

Run: npm test -- --run test/domain/event-details.test.ts test/domain/event-identities.test.ts  
Expected: PASS.

- [ ] **Step 5: Commit**

~~~sh
git add src/core/domain test/domain
git commit -m "feat: add MajikEvent identity and event value objects"
~~~

### Task 3: EventAuthority and MajikKey composition

**Files:**
- Create: src/core/domain/authority/event-authority.ts
- Create: src/core/domain/authority/event-key-source.ts
- Create: src/core/domain/authority/index.ts
- Create: src/core/services/event-creation-service.ts
- Create: src/core/domain/event/majik-event.ts
- Test: test/authority/event-key-source.test.ts
- Test: test/authority/event-authority.test.ts
- Test: test/event-creation.test.ts

**Interfaces:**
- Consumes: MajikKey's MajikKey, MajikKeyDangerousJSON, MajikKey.generateMnemonic, MajikKey.create, and MajikKey.fromDangerousJSON.
- Produces:

~~~ts
export type MajikEventKeySource =
  | { readonly kind: "generate"; readonly vaultPassphrase: string; readonly label?: string; readonly mnemonicLanguage?: MnemonicLanguage }
  | { readonly kind: "mnemonic"; readonly mnemonic: string; readonly vaultPassphrase: string; readonly label?: string; readonly mnemonicLanguage?: MnemonicLanguage }
  | { readonly kind: "instance"; readonly key: MajikKey }
  | { readonly kind: "dangerous-json"; readonly json: MajikKeyDangerousJSON | string };

export interface MajikEventCreateInput {
  readonly details: EventDetailsInput;
  readonly key: MajikEventKeySource;
}

export type MajikEventCreationResult =
  | { readonly event: MajikEvent; readonly recoveryPhrase: string }
  | { readonly event: MajikEvent; readonly recoveryPhrase?: never };

export class MajikEvent {
  static create(input: MajikEventCreateInput): Promise<MajikEventCreationResult>;
}
~~~

- [ ] **Step 1: Write tests for each key source**

Cover 24-word generation; supplied 12- and 24-word mnemonic; valid unlocked MajikKey adoption; valid dangerous JSON; locked instance rejection; incomplete key rejection; invalid mnemonic rejection; and one-time recovery phrase output.

- [ ] **Step 2: Run tests to verify they fail**

Run: npm test -- --run test/authority test/event-creation.test.ts  
Expected: FAIL because EventAuthority and MajikEvent creation are not implemented.

- [ ] **Step 3: Implement the key-source factory**

Use MajikKey.generateMnemonic(256) followed by MajikKey.create() for generation. Use MajikKey.create() for supplied mnemonics. Adopt unlocked core-complete instances without cloning. Use MajikKey.fromDangerousJSON() only for the explicit dangerous-json source. Keep the MajikKey handle private inside EventAuthority.

- [ ] **Step 4: Implement lock, unlock, and safe serialization boundaries**

Expose public fingerprint/lock state and controlled lifecycle operations. Do not expose raw private-key getters or serialize recovery material. Use MajikKeyJSON for protected persistence; dangerous JSON is never an event serialization format.

- [ ] **Step 5: Run the key lifecycle tests**

Run: npm test -- --run test/authority test/event-creation.test.ts  
Expected: PASS, including all rejection cases.

- [ ] **Step 6: Commit**

~~~sh
git add src/core/domain/authority src/core/domain/event/majik-event.ts src/core/services/event-creation-service.ts test/authority test/event-creation.test.ts
git commit -m "feat: compose each MajikEvent with its own MajikKey"
~~~

### Task 4: Schedule, venue, and event content

**Files:**
- Create: src/core/domain/schedule/event-schedule.ts
- Create: src/core/domain/schedule/event-session.ts
- Create: src/core/domain/schedule/schedule-revision.ts
- Create: src/core/domain/venue/event-venue.ts
- Create: src/core/domain/content/event-content.ts
- Create: src/core/domain/content/event-host.ts
- Create: src/core/domain/content/event-sponsor.ts
- Create: src/core/domain/content/event-tag.ts
- Create: src/core/domain/content/event-image.ts
- Create: src/core/domain/content/social-link.ts
- Test: test/domain/schedule.test.ts
- Test: test/domain/venue.test.ts
- Test: test/domain/content.test.ts

**Interfaces:**
- Consumes: MajikEvent and EventAuthority from Tasks 2–3.
- Produces: stable session identifiers, explicit attendance modes, append-only schedule state, and event content values.

- [ ] **Step 1: Write failing tests for schedule, venue, and content**
- [ ] **Step 2: Run tests and confirm they fail**
- [ ] **Step 3: Implement schedule/time-zone/session validation and monotonic revisions**
- [ ] **Step 4: Implement physical, online, and hybrid venue forms without join secrets**
- [ ] **Step 5: Implement host/sponsor/tag/image/social-link content values**
- [ ] **Step 6: Run the domain test set**

Run: npm test -- --run test/domain  
Expected: PASS. Schedule changes must not mutate existing signed ticket data.

- [ ] **Step 7: Commit**

~~~sh
git add src/core/domain/schedule src/core/domain/venue src/core/domain/content test/domain
git commit -m "feat: add MajikEvent schedule venue and content domains"
~~~

### Task 5: MajikTicket authority integration

**Files:**
- Create: src/adapters/majik-ticket/event-authority-adapter.ts
- Create: src/adapters/majik-ticket/event-context-resolver.ts
- Create: src/adapters/majik-ticket/event-eligibility-evaluator.ts
- Create: src/adapters/majik-ticket/event-ticket-mapper.ts
- Create: src/adapters/majik-ticket/index.ts
- Test: test/adapters/majik-ticket/event-authority-adapter.test.ts
- Test: test/adapters/majik-ticket/event-context-resolver.test.ts
- Test: test/adapters/majik-ticket/event-eligibility-evaluator.test.ts
- Test: test/adapters/majik-ticket/event-ticket-mapper.test.ts

**Interfaces:**
- Consumes: EventAuthority, EventSchedule, EventVenue, and MajikTicket's public authority, context, roster, trust, eligibility, and event-entry@1 APIs.
- Produces: configured provider/resolver/evaluator adapters for one event authority.

- [ ] **Step 1: Write tests for public MajikTicket interface compatibility**
- [ ] **Step 2: Run tests to verify they fail**
- [ ] **Step 3: Compose MajikKeySigningProvider and MajikKeyAuthorityRecordCrypto**
- [ ] **Step 4: Implement authenticated authority-context projection and eligibility checks**
- [ ] **Step 5: Map event admission decisions to the existing event-entry@1 profile**
- [ ] **Step 6: Verify MajikTicket still has no MajikEvent dependency**

Run: npm run typecheck && npm test && npm run build && npm run test:package  
Expected: PASS. No MajikTicket source or protocol file is modified.

- [ ] **Step 7: Commit**

~~~sh
git add src/adapters/majik-ticket test/adapters/majik-ticket
git commit -m "feat: integrate MajikEvent with MajikTicket authority ports"
~~~

## Completion gate

The event-core/key-composition milestone is complete only when Tasks 1–3 pass and the key ownership, creation, lock, recovery, persistence, and duplicate-fingerprint invariants have test evidence. The MajikTicket V1 compatibility milestone is not complete until the Task 5 integration work and every requirement in the MajikTicket V1 execution amendments below pass. A release must not claim full MajikTicket compatibility while issuer separation, authenticated trust bootstrap, verification, and separate redemption remain unimplemented.


## MajikTicket V1 execution amendments

These requirements extend the MajikTicket integration work in this plan and are mandatory. They are derived from the current upstream AGENTS.md and MAJIK_EVENT_README.md.

### Authority/issuer separation

The event-owned MajikKey is configured only as the authority signer. The ticket issuer must be a separate principal and MajikKey account with distinct signer ID, authority key ID, and public fingerprint. Do not reuse the authority key for issuer, staff, holder, or receipt signing. The authority-signed manifest must explicitly delegate the issuer for the ticket-issuance scope with a bounded effective interval.

### Trust bootstrap

The MajikTicket integration work must create and test the signed signer roster, authority manifest, issuer delegation, initial cumulative status snapshot, and initial event-entry@1 authority-context snapshot. Provision the root trust anchor out of band. Persist the rollback checkpoint separately from the replaceable trust bundle. Use AuthorityTrustService and MajikSignatureAuthorityRecordVerifier through MajikTicket's public API. Do not assume AuthorityTrustService publishes or persists trust data; storage, distribution, scanner provisioning, and freshness policy belong to MajikEvent/host infrastructure. Missing status/context or a non-authenticated trust result fails closed.

### Ticket lifecycle integration

Compose three separate stages:

- MajikTicketIssuanceCoordinator and MajikTicketIssuer, with mandatory authority and issuer proofs plus any required staff/holder proofs.
- MajikTicketVerificationService and MajikTicketVerifier, with independent trust, roster, status, context, and event eligibility inputs.
- MajikTicketRedeemer with an application-configured RedemptionStore and TicketRedemptionReceiptSigner.

For issueInPersonEvent, issueOnlineEvent, and issueHybridEvent, omit attendanceMode from profileData because the helpers provide it. Generic event-entry@1 authoring with the entitlement shape requires attendanceMode, access, and partySize. Let MajikTicket own exact schema bounds and canonical encoding.

MJKTIX V1 redemption is ticket-wide only. Do not claim per-date, per-session, or per-inclusion counters are implemented by MajikTicket. Any such quota or item fulfilment guarantee requires an application-owned atomic transaction/store. A purchaseRef is not payment evidence; the host verifies settlement before granting paid-add-on inclusions. Persist and reuse exact redemption attempts on uncertain responses. FileRedemptionStore is available from the /node subpath and only coordinates on one host.


## Scope extension: complete event coverage and direct ticketing

The original foundation tasks establish the event aggregate, event-owned MajikKey and first MajikTicket trust boundary. The expanded event-format matrix, lifecycle state machine, extensible EventMetadata conversions, high-/low-level ticketing surface, separate future MajikEventManager boundary, event-domain V1 protocol, source layout and root facade are specified in:

- docs/superpowers/specs/2026-12-23-majik-event-domain-design.md, Section 15
- docs/superpowers/plans/2026-12-24-majik-event-domain-expansion.md

Do not interpret the original foundation plan as covering these additional behaviors by implication. Execute the expansion plan after its foundation dependencies exist. MajikEventManager is explicitly excluded.
