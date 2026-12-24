# MajikEvent Domain Expansion and Direct Ticketing Implementation Plan

> For agentic workers: use Superpowers subagent-driven development or executing-plans to implement this plan task by task. Follow test-first development and verification-before-completion.

**Goal:** Complete the MajikEvent domain model so one event aggregate supports the required event formats, typed lifecycle, extensible metadata projection, versioned V1 event protocol, and high-level and low-level MajikTicket issuance.

**Architecture:** Keep one composable MajikEvent aggregate rather than category-specific subclasses. MajikEvent directly depends on MajikTicket's public root API for high-level issuance and exposes an exact typed event-entry@1 input projection for low-level callers. MajikEventManager remains a separate future orchestration layer that may compose both SDKs.

**Tech Stack:** TypeScript ESM, @majikah/majik-key, @majikah/majik-ticket, Vitest, strict TypeScript. Verify the exact compatible published MajikTicket version when implementation begins; a repository manifest alone does not prove registry availability.

**Spec:** docs/superpowers/specs/2026-12-23-majik-event-domain-design.md §15 and MASTERPLAN.md §§13–17.

## Global Constraints

- Reuse MajikTicket's public EventId, AuthorityId, IssuerId, signer, policy, event-entry@1, TicketMetadata and protocol contracts where applicable.
- MajikEvent directly depends on @majikah/majik-ticket; MajikTicket must never import MajikEvent.
- The event-owned MajikKey is authority-only. Issuer principal, signer ID, key ID and MajikKey account/fingerprint are separate and explicitly delegated.
- Keep one aggregate for all categories; do not add category-specific event subclasses or event-specific ticket profiles.
- Preserve MajikTicket's event-entry@1 schema and canonicalization. Do not copy protocol types, validators, records, transcripts or wire formats.
- partySize is the total attendee count, including the primary attendee. additionalGuests is normalized by adding one.
- MajikTicket V1 redemption is ticket-wide. Date/session/inclusion quota guarantees require application-owned atomic storage.
- Event metadata and ticket outer metadata are display-only and unsigned.
- Event lifecycle changes are explicit, validated and append-only. Never mutate state merely because a local clock crosses a boundary.
- cancelled and completed are terminal in V1. New ticket issuance is allowed only for scheduled or ongoing events.
- The event-domain protocol is independent from MJKTIX. Implement explicit V1 dispatch only; reject unknown versions and never guess or fallback parse.
- Put domain, protocol, services and validation under src/core; keep shared pure helpers under src/utils. Do not add a ports layer unless a genuine host boundary is introduced by the implementation.
- Expose the public facade from src/majik-event.ts and the root barrel from src/index.ts.
- Use strict TypeScript, noImplicitAny and exactOptionalPropertyTypes. No explicit or inferred any; validate unknown before narrowing.
- Do not implement MajikEventManager in this scope.

## Review Focus

- Unscheduled draft metadata is accepted without inventing a start date; conversion to TicketMetadata remains display-only.
- partySize and additionalGuests cannot both be supplied; fractional, negative, unsafe and out-of-profile values fail.
- Seat-assignment count is checked against party size and does not create a seat-inventory guarantee.
- A moved, postponed or cancelled transition cannot accidentally leave an event eligible for new ticket issuance.
- Equivalent high-level and low-level issue paths produce equivalent event-entry@1 inputs and do not merge authority and issuer roles.
- Unknown event protocol versions fail directly without V1 fallback; MajikTicket protocol dispatch remains untouched.
- Custom metadata cannot shadow built-in fields or carry unsupported/secret-bearing values.
- Ticket metadata parsing cannot convert display fields into trusted admission, payment or cancellation facts.

---

## Implementation progress (2026-12-24)

| Task | Scope | Progress |
| --- | --- | --- |
| 1 | Package/protocol foundation | Completed and merged in PR #4 |
| 2 | Lifecycle, EventAuthority and key-source foundation | Completed and merged in PR #5 |
| 3 | Composable event-domain models, validation, aggregate operations and scenario tests | Merged (PR #6) |
| 4 | EventMetadata, conversions and public factory | Implemented and merged in PR #7; local verification result unreported |
| 5 | MajikTicket ticket issuance and authority operations | Implemented on `feat/event-ticket-issuance` for PR #8; local verification pending |
| 6 | Event-domain V1 snapshot and serialization | Not started |
| 7 | Root exports, public facade, examples and integration matrix | Not started |

---

## Target file structure

This is the committed target layout for the implementation. File names are stable implementation targets; a file may be omitted only when its responsibility is genuinely unnecessary and the plan is amended before implementation. Do not create empty placeholder files or duplicate a responsibility under another directory.

~~~text
src/
  index.ts                         # Deliberate package-root exports only.
  majik-event.ts                   # Public re-export facade; no domain implementation.

  core/
    index.ts                       # Internal core barrel; not a package entry point.
    domain/
      index.ts
      event/
        index.ts
        majik-event.ts             # Aggregate root and orchestration of domain services.
        event-details.ts           # Required name and descriptive event fields.
        event-category.ts          # Built-in/custom category values.
        event-visibility.ts        # Public/private/unlisted visibility.
        event-status.ts            # V1 status union.
        event-lifecycle.ts         # Current lifecycle state and immutable history.
        event-lifecycle-transition.ts
        event-capabilities.ts
        event-snapshot.ts          # Safe, key-free event snapshot model.
      identity/
        index.ts
        event-identifiers.ts       # Type-only imports/re-exports; no competing ID brands.
      authority/
        index.ts
        event-authority.ts         # Safe authority component; privately owns MajikKey.
        event-authority-identity.ts
        event-authority-state.ts
        majik-event-key-source.ts  # generate | mnemonic | instance | dangerous-json.
        event-authority-bootstrap.ts
        event-issuer-delegation.ts
        event-authority-key-rotation.ts
      schedule/
        index.ts
        event-schedule.ts
        event-date.ts
        event-session.ts
        schedule-revision.ts
        schedule-amendment.ts
      venue/
        index.ts
        event-venue.ts             # Physical | online | hybrid discriminated union.
        physical-venue.ts
        online-venue.ts
        hybrid-venue.ts
      seating/
        index.ts
        event-seating-plan.ts
        event-seat.ts
        seat-assignment.ts
      admission/
        index.ts
        event-admission.ts
        event-attendance-mode.ts
        event-party-size.ts
        event-access.ts
      benefits/
        index.ts
        event-benefit.ts           # Event benefit to MajikTicket inclusion projection.
      content/
        index.ts
        event-content.ts
        event-organizer.ts
        event-host.ts
        event-sponsor.ts
        event-tag.ts
        event-image.ts               # Type alias to MajikTicket's public EventImage shape.
        event-social-link.ts
      metadata/
        index.ts
        event-metadata.ts
        event-metadata-parser.ts
        event-metadata-conversions.ts
      ticketing/
        index.ts
        event-ticket-issue-input.ts
        event-ticket-metadata.ts
    protocol/
      index.ts
      types.ts                     # Descriptor, handler, registry and dispatcher contracts.
      errors.ts
      registry.ts
      dispatcher.ts
      v1/
        index.ts
        handler.ts
        snapshot.ts
        serialization.ts
    services/
      index.ts
      event-lifecycle-service.ts
      event-schedule-service.ts
      event-admission-service.ts
      event-authority-service.ts
      event-context-service.ts
    validation/
      index.ts
      event-details.ts
      event-lifecycle.ts
      event-schedule.ts
      event-venue.ts
      event-seating.ts
      event-admission.ts
      event-benefits.ts
      event-metadata.ts
      event-authority.ts

  adapters/
    majik-ticket/
      index.ts
      event-ticket-mapper.ts       # MajikEvent -> event-entry@1 projection.
      event-ticket-issuer.ts       # Validated delegation to MajikTicket.issueEvent().
      event-ticket-authority.ts    # MajikKey-backed public authority adapters.
      event-ticket-trust.ts        # Trust/roster composition using public contracts.
      event-ticket-context.ts      # Authenticated event context composition.
      event-ticket-eligibility.ts  # Event eligibility adapter.
      event-ticket-roster.ts       # Authenticated signer-roster adapter.

  utils/
    index.ts
    json.ts                        # Safe plain-object and JSON-value helpers.
    objects.ts                     # Shared object/prototype/accessor helpers.
    timestamps.ts                  # Pure timestamp and time-zone helpers.

test/
  public-api/
    root-exports.test.ts
    majik-event-orchestrator.test.ts
    metadata-conversions.test.ts
    factory-aliases.test.ts
    ticket-input-compatibility.test.ts
  domain/
    event-details.test.ts
    event-formats.test.ts
    event-lifecycle.test.ts
    event-schedule.test.ts
    event-venue.test.ts
    event-seating.test.ts
    event-admission.test.ts
    event-benefits.test.ts
    event-content.test.ts
    event-metadata.test.ts
    event-metadata-types.test.ts
    event-authority.test.ts
    event-key-source.test.ts
  adapters/
    majik-ticket/
      event-ticket-mapper.test.ts
      event-ticket-issuer.test.ts
      issuance-parity.test.ts
      authority-adapter.test.ts
      trust-adapter.test.ts
  protocol/
    dispatcher.test.ts
    version-dispatch.test.ts
    v1/
      serialization.test.ts
  integration/
    event-use-case-matrix.test.ts
    authority-ticket-lifecycle.test.ts
~~~

### Folder ownership rules

- `src/index.ts` is the only package-root barrel. It explicitly re-exports the approved public facade, factories and public types; it does not use wildcard exports from internal implementation folders.
- `src/core/domain/event/majik-event.ts` owns the aggregate-root implementation. `src/majik-event.ts` only re-exports the stable public facade, factories and public types; it contains no domain logic.
- `src/core/domain/**` contains event-owned concepts and their value types. It must not import Node APIs, storage SDKs, network clients or MajikTicket internal paths.
- `src/core/domain/identity/event-identifiers.ts` imports/re-exports the canonical MajikTicket identity types. It must not create replacement brands for EventId, AuthorityId, AuthorityKeyId, SignerId or IssuerId.
- `src/core/domain/authority/**` owns the safe EventAuthority boundary. The MajikKey instance is private to EventAuthority and never appears in a public snapshot.
- Cross-event key-fingerprint uniqueness must be enforced by the application's event repository/registry when events are persisted or attached. Do not create an unused SDK port or claim that one in-memory MajikEvent instance can enforce uniqueness across independently persisted events.
- `src/core/protocol/**` owns only the MajikEvent snapshot format and strict version dispatch. It must not reuse MJKTIX serialization or fall back to V1 for an unknown version.
- `src/core/services/**` coordinates domain behavior; `src/core/validation/**` owns runtime validation from `unknown`.
- `src/adapters/majik-ticket/**` is the only location that translates event-domain objects into MajikTicket contracts. Import only MajikTicket's public package root.
- `src/utils/**` is the single home for shared pure helpers. Do not add `src/core/utils` or protocol-specific copies of these helpers.
- Public API tests import from the package root, never from internal paths. Internal unit tests may import a subsystem barrel or its implementation file.
- Node-only persistence or redemption implementations, if ever required, belong in a future explicit `./node` subpath. They are not part of this portable-core plan.

## Task 1: Package and protocol foundation

**Files**
- Modify: package.json
- Create: src/core/index.ts
- Create: src/core/protocol/types.ts
- Create: src/core/protocol/errors.ts
- Create: src/core/protocol/registry.ts
- Create: src/core/protocol/dispatcher.ts
- Create: src/core/protocol/index.ts
- Create: src/utils/index.ts
- Create: src/utils/json.ts
- Create: src/utils/objects.ts
- Create: src/utils/timestamps.ts
- Test: test/protocol/dispatcher.test.ts

**Interfaces**
- Produces EventProtocolDescriptor, EventProtocolHandler, EventProtocolRegistry, EventProtocolDispatcher and EventProtocolParseResult.
- Produces the typed unsupported-version and invalid-protocol errors.
- The exact V1 descriptor is `{ readonly format: "MAJIKEVENT"; readonly version: 1 }`; it is never reused for MJKTIX.
- The root facade and `MajikEvent` factory are exposed only after their domain contracts exist; Task 7 owns package-root exports.

Steps:
1. Write failing tests for exact format/version registration, unknown format, unknown version and malformed descriptor.
2. Run the tests and observe failure.
3. Implement protocol contracts, registry and dispatcher. Unknown versions return the typed unsupported-version result and are never retried through V1.
4. Create only the initial V1 registration contract. Do not create a speculative V2 handler.
5. Verify the package dependency and ESM/build conventions against the current repository requirements and exact MajikTicket version selected for implementation.
6. Run targeted tests and typecheck; commit the task.

## Task 2: Explicit lifecycle state machine and append-only history

**Files**
- Create: src/core/domain/event/majik-event.ts
- Create: src/core/domain/event/event-status.ts
- Create: src/core/domain/event/event-lifecycle.ts
- Create: src/core/domain/event/event-lifecycle-transition.ts
- Create: src/core/domain/authority/event-authority.ts
- Create: src/core/domain/authority/event-authority-identity.ts
- Create: src/core/domain/authority/event-authority-state.ts
- Create: src/core/domain/authority/majik-event-key-source.ts
- Create: src/core/validation/event-lifecycle.ts
- Create: src/core/validation/event-authority.ts
- Create: src/core/services/event-lifecycle-service.ts
- Test: test/domain/event-lifecycle.test.ts
- Test: test/domain/event-authority.test.ts
- Test: test/domain/event-key-source.test.ts

**Interfaces**
- EventStatus is exactly draft | scheduled | ongoing | postponed | moved | cancelled | completed.
- Produces the `MajikEvent` aggregate-root shell and the safe `EventAuthority` component with private MajikKey custody, public identity/state, `lock()` and `unlock(vaultPassphrase)`.
- Produces the `MajikEventKeySource` discriminated union (generate, mnemonic, instance, dangerous-json). The factory is completed in Task 4 after all create-input domain types exist.

**Transition matrix**
- draft -> scheduled or cancelled
- scheduled -> ongoing, postponed, moved or cancelled
- postponed -> moved, scheduled or cancelled
- moved -> scheduled, ongoing or cancelled
- ongoing -> postponed, moved, completed or cancelled
- cancelled and completed are terminal in V1

Steps:
1. Write failing tests for every allowed/rejected transition, terminal states, move kind (schedule, venue or both), actor/time/reason fields, append-only history and stable EventId.
2. Run tests and observe failures.
3. Implement discriminated transition inputs and immutable lifecycle records with prior/next status, timestamp, actor/reference, reason where applicable, and schedule/venue revision links.
4. A moved event returns to scheduled only after the new schedule/venue revision is confirmed. Keep the pending-move confirmation explicit.
5. Integrate the issuance guard: only scheduled or ongoing may issue a new ticket. Draft, postponed, pending moved, cancelled and completed reject.
6. Do not infer lifecycle from the local clock. Cancellation is written to signed event context; ticket revocation remains a separate MajikTicket status update. Test and commit.

## Task 3: Event categories and composable schedule, seating, party and benefit capabilities

**Files**
- Create: src/core/domain/event/event-details.ts
- Create: src/core/domain/event/event-category.ts
- Create: src/core/domain/event/event-visibility.ts
- Create: src/core/domain/event/event-capabilities.ts
- Create: src/core/domain/schedule/index.ts
- Create: src/core/domain/schedule/event-schedule.ts
- Create: src/core/domain/schedule/event-date.ts
- Create: src/core/domain/schedule/event-session.ts
- Create: src/core/domain/schedule/schedule-revision.ts
- Create: src/core/domain/schedule/schedule-amendment.ts
- Create: src/core/domain/venue/index.ts
- Create: src/core/domain/venue/event-venue.ts
- Create: src/core/domain/venue/physical-venue.ts
- Create: src/core/domain/venue/online-venue.ts
- Create: src/core/domain/venue/hybrid-venue.ts
- Create: src/core/domain/seating/index.ts
- Create: src/core/domain/seating/event-seating-plan.ts
- Create: src/core/domain/seating/event-seat.ts
- Create: src/core/domain/seating/seat-assignment.ts
- Create: src/core/domain/admission/index.ts
- Create: src/core/domain/admission/event-admission.ts
- Create: src/core/domain/admission/event-attendance-mode.ts
- Create: src/core/domain/admission/event-access.ts
- Create: src/core/domain/admission/event-party-size.ts
- Create: src/core/domain/benefits/index.ts
- Create: src/core/domain/benefits/event-benefit.ts
- Create: src/core/domain/content/index.ts
- Create: src/core/domain/content/event-content.ts
- Create: src/core/domain/content/event-organizer.ts
- Create: src/core/domain/content/event-host.ts
- Create: src/core/domain/content/event-sponsor.ts
- Create: src/core/domain/content/event-tag.ts
- Create: src/core/domain/content/event-image.ts
- Create: src/core/domain/content/event-social-link.ts
- Create: src/core/validation/event-details.ts
- Create: src/core/validation/event-schedule.ts
- Create: src/core/validation/event-venue.ts
- Create: src/core/validation/event-seating.ts
- Create: src/core/validation/event-admission.ts
- Create: src/core/validation/event-benefits.ts
- Create: src/core/services/event-schedule-service.ts
- Create: src/core/services/event-admission-service.ts
- Modify: src/core/domain/event/majik-event.ts
- Test: test/domain/event-details.test.ts
- Test: test/domain/event-formats.test.ts
- Test: test/domain/event-schedule.test.ts
- Test: test/domain/event-venue.test.ts
- Test: test/domain/event-seating.test.ts
- Test: test/domain/event-admission.test.ts
- Test: test/domain/event-benefits.test.ts
- Test: test/domain/event-content.test.ts
- Test: test/public-api/majik-event-orchestrator.test.ts

**Interfaces**
- Built-in EventCategory values: concert, theater, movie-house, club, seminar, contest, conference, festival, workshop, meetup and other. Custom categories use a validated namespaced identifier.
- EventPartySizeInput is a discriminated union accepting either total partySize or additionalGuests, never both.
- EventSeatAssignment is a stable event-owned seat reference; it does not reserve inventory.
- EventBenefit is a typed benefit/inclusion definition that can be projected to MajikTicket's public EventTicketInclusion.
- Event capabilities are composable and are not selected or excluded by the category.
- Completes the aggregate's read-only domain state and the root `updateDetails()`, `updateContent()`, `transitionLifecycle()`, `amendSchedule()`, `amendVenue()` and `amendAdmission()` methods. The create factory and metadata convenience methods are added in Task 4.

Steps:
1. Write use-case matrix tests exercising every requested format through the same event shape and mapper.
2. Run tests and observe failures.
3. Implement descriptive categories and independently composable capabilities: reserved seating, general admission, online/hybrid attendance, multi-day schedule, sessions/tracks, party admission and benefits.
4. Implement stable event dates and sessions. Map multi-day access to the existing MajikTicket date allowlist; map screening/showtime, performance, seminar-track and club-night access to stable session IDs.
5. Normalize party size: { partySize } is total including the primary attendee; { additionalGuests } becomes additionalGuests + 1. Reject both together, missing count, zero/negative, fractional, unsafe and MajikTicket profile-out-of-range counts.
6. Validate supplied seat assignment count against partySize and map seat labels to event-entry@1 seatAssignments. Do not claim booking, locking, inventory management or double-allocation prevention.
7. Map freebies/giveaways and other optional benefits to the existing signed inclusions with source and redemption schedule. Do not claim V1 scoped counters or completed fulfillment. Run tests and commit.

## Required scenario matrix

| Scenario | Required coverage |
| --- | --- |
| Seat-based event | Reserved seat, section/row references, party size and assignment-count validation |
| Concert | Venue, stage/section, reserved or general admission, schedule/session |
| Online event | Online attendance and post-verification join-secret resolution boundary |
| Multi-day event | Several event dates and/or stable sessions; date/session access projection |
| Freebies/giveaway | Optional benefit, giveaway source, quantity and redemption scope mapping |
| Plus-one/two/more | Total-party and additional-guest inputs normalize correctly |
| Theater | Performance sessions, optional section and seat assignments |
| Movie house | Each screening/showtime has a stable session identifier |
| Club | Event nights, admission class and gate references |
| Seminar | Tracks, dates and selectable sessions |
| Contest | Event/participant admission; contest operations remain outside this aggregate |

Tests must include combinations, not only isolated rows; for example a multi-day concert with reserved seats for one session and a giveaway inclusion.

## Task 4: Generic EventMetadata, creation factory and pure TicketMetadata conversions

**Implementation status (2026-12-24):** Implemented in PR #7 (`feat/event-metadata-factory`); first local check feedback has been addressed in a follow-up commit; rerun `npm run check` to verify. MajikTicket 1.0.0 requires `startsAt` whenever event `name` is present in runtime metadata, so event-to-ticket conversion explicitly rejects unscheduled drafts while the event metadata parser continues to support them. Event-level timestamps derive from both date and session values. The MajikTicket-reserved `metadataRefreshUrl` is intentionally excluded from Task 4's metadata contract and rejected during parsing. MajikTicket's 64 KiB limit applies to embedded image byte payloads, not to an aggregate serialized metadata byte count; the event parser enforces the per-image bound without inventing a stricter aggregate limit.

**Files**
- Create: src/core/domain/metadata/index.ts
- Create: src/core/domain/metadata/event-metadata.ts
- Create: src/core/domain/metadata/event-metadata-parser.ts
- Create: src/core/domain/metadata/event-metadata-conversions.ts
- Create: src/core/validation/event-metadata.ts
- Modify: src/core/domain/event/majik-event.ts
- Test: test/domain/event-metadata.test.ts
- Test: test/domain/event-metadata-types.test.ts
- Modify: test/public-api/majik-event-orchestrator.test.ts
- Create: test/public-api/factory-aliases.test.ts
- Create: test/public-api/metadata-conversions.test.ts

**Interfaces**
- EventMetadataRequiredFields has required name.
- EventMetadataOptionalFields includes optional category, startsAt, endsAt, timeZone, color, price, venue, image, displayReference, websiteUrl, description and public organizer display fields.
- EventMetadataExtension is a readonly custom-field record whose values conform to MajikTicket's JSON-only `TicketJsonValue` contract. Its built-in `price` accepts `MajikMoney`; this matches MajikTicket 1.0.0's event-specific runtime validator rather than the broader general-purpose `TicketMetadataValue` union.
- EventMetadata<TCustom> is readonly composition of required fields, optional fields and caller-typed custom fields. Custom keys cannot shadow reserved built-in keys.
- Export eventMetadataToTicketMetadata(metadata), parseEventMetadata(input: unknown, extensionParser?), and eventMetadataFromTicketMetadata(metadata, extensionParser?). This task adds the static `MajikEvent.create()`, `MajikEvent.parseMetadata()`, `MajikEvent.fromTicketMetadata()`, instance `toTicketMetadata()`, `createMajikEvent()` and `createEvent` factory aliases once the aggregate root and domain inputs exist.

Steps:
1. Write failing tests for required name, unscheduled draft metadata without startsAt, optional fields, custom field round-tripping, reserved-key collision and TicketMetadata compatibility.
2. Run the tests and observe failure.
3. Implement explicit required/optional interfaces and the generic extension type. Use the public TicketJsonValue and TicketMetadata types from MajikTicket; do not use MajikTicket's EventMetadata alias. Use MajikMoney for the built-in price field.
4. Implement safe parsing from unknown: validate plain objects, field formats, nested values, supported byte/money values where accepted, prototypes/accessors/cycles, secret-bearing property names and reserved-key collisions. Use an explicit extension parser when custom application fields need stronger validation.
5. Implement detached pure conversions. Preserve valid custom display fields without converting them into signed claims.
6. Wire the pure conversion/parser functions into `MajikEvent` and implement the typed create input/result and factory aliases. Ensure create, createMajikEvent and createEvent use one factory implementation; run runtime and type-level tests; commit.

## Task 5: MajikTicket mapper and both high-level/low-level issuance surfaces

**Files**
- Create: src/adapters/majik-ticket/index.ts
- Create: src/adapters/majik-ticket/event-ticket-mapper.ts
- Create: src/adapters/majik-ticket/event-ticket-issuer.ts
- Create: src/adapters/majik-ticket/event-ticket-authority.ts
- Create: src/adapters/majik-ticket/event-ticket-trust.ts
- Create: src/adapters/majik-ticket/event-ticket-context.ts
- Create: src/adapters/majik-ticket/event-ticket-eligibility.ts
- Create: src/adapters/majik-ticket/event-ticket-roster.ts
- Create: src/core/domain/ticketing/event-ticket-issue-input.ts
- Create: src/core/domain/ticketing/event-ticket-metadata.ts
- Create: src/core/domain/authority/event-authority-bootstrap.ts
- Create: src/core/domain/authority/event-issuer-delegation.ts
- Create: src/core/domain/authority/event-authority-key-rotation.ts
- Create: src/core/services/event-authority-service.ts
- Create: src/core/services/event-context-service.ts
- Modify: src/core/domain/event/majik-event.ts
- Test: test/adapters/majik-ticket/event-ticket-mapper.test.ts
- Test: test/adapters/majik-ticket/event-ticket-eligibility.test.ts
- Test: test/domain/event-authority-bootstrap.test.ts
- Test: test/domain/event-fixtures.ts

**Interfaces**
- EventTicketIssueInput<TCustom> is the event-specific request type.
- Produces EventAuthority bootstrap, issuer delegation/revocation and key-rotation contracts using MajikTicket's exported record types.
- MajikEvent.toTicketDraftInput(input) returns the exact public TicketProfileDraftInput<"event-entry", EventTicketMetadata> accepted by MajikTicket.createEventDraft() and issueEvent().
- MajikEvent.issueTicket(ticket: MajikTicket, input: EventTicketIssueInput) returns Promise<PendingTicket>.

Steps:
1. Write failing mapping tests for EventId, scheduleRevisionAtIssue, attendanceMode, date/session access, partySize, optional seat assignments, inclusions, authority context and display metadata.
2. Run tests and observe failures.
3. Implement toTicketDraftInput(). It supplies event-owned EventId, schedule revision, authority/context reference and metadata. The caller supplies the distinct delegated issuerId, validity, usage, signing policy, attendance mode, access, party input and optional seat/inclusion/holder/transfer/supersession policies.
4. Make partySize/additionalGuests mutually exclusive and map to total profile partySize. When seats are supplied, assignment count must be consistent with party size; preserve MajikTicket's own final profile validation.
5. Implement issueTicket(ticket, input) as an event-side validated wrapper that delegates to ticket.issueEvent(mappedInput). Return PendingTicket, not a finalized ticket/document. Proof collection and finalization remain MajikTicket responsibilities.
6. Add parity tests: compare the mapped draft created through issueTicket's high-level route with the draft created by passing toTicketDraftInput() directly into MajikTicket.createEventDraft(). Also test the low-level MajikTicket.issueEvent() path.
7. Add negative cases for invalid lifecycle, dates/sessions, missing/stale context, missing or expired issuer delegation, authority/issuer key reuse, invalid party count and seat mismatch. Run tests and commit.

**Role and trust constraints**
- EventAuthority's MajikKey is the authority signer only.
- Issuer principal, issuer signer, AuthorityKeyId and issuer MajikKey are separate.
- The signed authority manifest must explicitly delegate issuer for ticket-issuance scope and bounded effective time.
- A signer merely present in the roster is not sufficient.
- A pending issue result is not a finalized ticket. Do not hide MajikTicket's proof/finalization lifecycle inside an event boolean.

**Current implementation record (2026-12-24; PR #8 branch)**

- Signed bootstrap creates the initial authority anchor, manifest, empty revoked-ticket status update, authenticated signer roster, and event-entry@1 authority context through MajikTicket's public signed-record helpers.
- Issuer enrollment requires a public issuer-role signer descriptor matching the issuer principal and signer IDs. The delegation must include `ticket.issue`, and its validity interval must fit any signer-declared active interval. Revocation appends a new manifest revision; prior trust-bundle snapshots remain immutable.
- Key rotation is dual-control: the replacement key proves possession, the previous key signs the transition manifest, and the new key signs activation/context records. The old private key is locked after successful activation; the event's AuthorityId and EventId remain stable.
- `EventAuthority.createTicketSigningProvider(additionalSigners)` returns MajikTicket's signer/authority adapter while keeping the event's private key inside EventAuthority/provider state.
- `event.toTicketDraftInput()` and `event.issueTicket()` share one mapper. The latter returns MajikTicket's PendingTicket. Access and inclusion redemption are narrowed to the ticket's selected dates/sessions; paid add-ons remain blocked until a host independently verifies settlement.
- The context/roster adapters delegate to MajikTicket's AuthorityTrustService contract. The eligibility evaluator checks the authenticated context envelope, event identity/lifecycle, attendance mode, party-size bounds, access subset, seats and inclusions. It does not redeem tickets, lock seats, or enforce atomic quotas.
- Regression tests cover mapping/issue parity, paid add-on and access-boundary failures, malformed context envelopes, signed bootstrap/context publication, issuer authorization/revocation, and dual-control key rotation. These tests have not been run in the local Windows environment; run `npm run check` before marking Task 5 verified.

- First Windows `npm run check` feedback was addressed in follow-up commit `2c910d1`: restore the event-specific `EventTicketMetadata` import and drop unused `TicketMetadata`, narrow attendance mode only after comparing against parsed event admission, type the private context provider as an explicit function-or-undefined union, cast validated JSON records before key indexing in both canonicalizers, reuse the complete shared `EventAuthority` test fixture, and provide the physical venue required by the mapper test's issuance guard. This is a code-fix record only; the latest local test run is still pending.

## Task 6: Event-domain V1 protocol handler and exact version dispatch

**Files**
- Create: src/core/protocol/v1/index.ts
- Create: src/core/protocol/v1/handler.ts
- Create: src/core/protocol/v1/snapshot.ts (wire document)
- Create: src/core/protocol/v1/state-parser.ts (validated domain-state parser)
- Create: src/core/domain/authority/event-authority-snapshot.ts
- Create: src/core/ports/event-repository.ts
- Create: src/core/protocol/v1/serialization.ts
- Create: src/core/domain/event/event-snapshot.ts
- Modify: src/core/domain/event/majik-event.ts
- Modify: src/core/protocol/registry.ts
- Modify: src/core/protocol/dispatcher.ts
- Test: test/protocol/v1/serialization.test.ts
- Test: test/domain/event-persistence.test.ts
- Test: test/protocol/version-dispatch.test.ts
- Modify: test/public-api/majik-event-orchestrator.test.ts

Steps:
1. Write failing tests for V1 round-trip, explicit format/version tuple, unknown future version, malformed descriptor, truncated input, duplicate fields and unsafe nested data.
2. Run tests and observe failures.
3. Implement only the event protocol V1 handler and exact registry/dispatcher selection. Select an explicit stable event-domain format identifier; do not reuse MJKTIX.
4. Reject unknown/malformed versions without fallback or inference. Do not add V2 placeholder code.
5. Keep event protocol serialization independent from MajikTicket protocol serialization, schemas and profile validation. Add `MajikEvent.toSnapshot()`, `serialize()` and static `restore()`; serialize only registry-only encrypted MajikKeyJSON and restore the authority locked.
6. Revalidate lifecycle transitions by replay, schedule revision continuity, all event domain values, authority identity, trust-anchor/manifest root consistency, context references and the saved context fingerprint before returning a restored aggregate.
7. Add the portable `EventRepository` port with EventId and authority-key-fingerprint lookups and an explicit atomic uniqueness contract. Include a Node filesystem adapter with cross-process exclusive locking, atomic manifest commit, immutable payload files and SHA-256 integrity checks. Keep browser and database adapters consumer-specific.
8. Record the exact verification result; local Windows verification remains pending until the developer reports the complete check.

## Task 7: Public API, package exports, examples and cross-boundary verification

**Files**
- Create: src/index.ts
- Create: src/majik-event.ts
- Create: src/core/domain/index.ts
- Create: src/core/domain/event/index.ts
- Create: src/core/domain/identity/index.ts
- Create: src/core/domain/identity/event-identifiers.ts
- Create: src/core/domain/authority/index.ts
- Create: src/core/services/index.ts
- Create: src/core/validation/index.ts
- Create: src/core/domain/ticketing/index.ts
- Modify: package.json
- Modify: README.md
- Create: API_REFERENCE.md
- Test: test/public-api/root-exports.test.ts
- Modify: test/public-api/majik-event-orchestrator.test.ts
- Test: test/public-api/metadata-conversions.test.ts
- Test: test/public-api/factory-aliases.test.ts
- Test: test/public-api/ticket-input-compatibility.test.ts
- Test: test/integration/event-use-case-matrix.test.ts
- Test: test/integration/authority-ticket-lifecycle.test.ts

Steps:
1. Write failing root-import and type-level tests for MajikEvent, createMajikEvent, createEvent, EventMetadata, conversion functions, protocol types and typed ticket projection.
2. Run tests and observe missing/incorrect exports.
3. Expose deliberate public APIs via src/majik-event.ts and src/index.ts. Ensure all root methods/types from the locked contract are present, static create, createMajikEvent and createEvent share one implementation, and subsystem barrels are internal only. Do not export internal implementation helpers accidentally.
4. Verify the full root orchestrator method list: create, restore, parseMetadata, fromTicketMetadata, updateDetails, updateContent, transitionLifecycle, amendSchedule, amendVenue, amendAdmission, toTicketMetadata, toTicketDraftInput, issueTicket, toSnapshot and serialize. Verify the safe EventAuthority API and key boundary.
5. Document both issuance surfaces and all event scenario examples; distinguish PendingTicket from finalization.
6. Verify that MajikEvent imports only MajikTicket root public exports and that MajikTicket contains no MajikEvent dependency.
7. Run npm run typecheck, npm test, npm run build and npm run test:package. Run npm run test:integration for cross-package integration. Record exact command results; do not claim unrun checks.
8. Review strict TS options including noImplicitAny and exactOptionalPropertyTypes, then commit.

## Completion gate

Implementation is complete only when all tasks have test evidence, the complete event-use-case matrix passes, lifecycle transitions fail closed, metadata conversions are detached and type/runtime validated, high-level/low-level ticket issuance parity is proven against the exact supported MajikTicket version, V1 event protocol dispatch rejects unknown versions, public root imports work from the packed package, and all required verification commands pass.

No tests are implied by this plan. MajikEventManager remains a separate future project.


## API contract details (locked for implementation)

The following signatures are the target public contract. Implementation may refine internal helpers, but changing these public inputs/outputs requires an explicit design update and corresponding type tests.

### Event metadata types

~~~ts
import type {
  TicketMetadata,
  TicketMetadataValue,
} from "@majikah/majik-ticket";

export interface EventMetadataRequiredFields {
  readonly name: string;
}

export interface EventMetadataOptionalFields {
  readonly category?: EventCategory;
  readonly startsAt?: string;
  readonly endsAt?: string;
  readonly timeZone?: string;
  readonly color?: string;
  readonly price?: TicketMetadataValue;
  readonly venue?: EventVenue;
  readonly image?: EventImage;
  readonly displayReference?: string;
  readonly websiteUrl?: string;
  readonly description?: string;
  readonly organizer?: EventOrganizerMetadata;
}

export interface EventMetadataExtension {
  readonly [key: string]: TicketMetadataValue;
}

export type ReservedEventMetadataKey =
  | keyof EventMetadataRequiredFields
  | keyof EventMetadataOptionalFields;

export type EventMetadataCustomFields<TCustom extends EventMetadataExtension> =
  Extract<keyof TCustom, ReservedEventMetadataKey> extends never ? TCustom : never;

export type EventMetadata<TCustom extends EventMetadataExtension = Record<never, never>> =
  Readonly<
    EventMetadataRequiredFields
    & Partial<EventMetadataOptionalFields>
    & EventMetadataCustomFields<TCustom>
  >;

export type EventTicketMetadata<TCustom extends EventMetadataExtension = Record<never, never>> =
  TicketMetadata<EventMetadata<TCustom>>;

export type EventMetadataExtensionParser<TCustom extends EventMetadataExtension> =
  (customFields: Readonly<Record<string, unknown>>) => TCustom;

export declare function eventMetadataToTicketMetadata<
  TCustom extends EventMetadataExtension,
>(
  metadata: EventMetadata<TCustom>,
): EventTicketMetadata<TCustom>;

export declare function parseEventMetadata<
  TCustom extends EventMetadataExtension = Record<never, never>,
>(
  input: unknown,
  extensionParser?: EventMetadataExtensionParser<TCustom>,
): EventMetadata<TCustom>;

export declare function eventMetadataFromTicketMetadata<
  TCustom extends EventMetadataExtension = Record<never, never>,
>(
  metadata: TicketMetadata,
  extensionParser?: EventMetadataExtensionParser<TCustom>,
): EventMetadata<TCustom>;
~~~

Required name is the only required display field. startsAt is optional so a draft with an unscheduled date can still be represented. Metadata custom values are constrained to MajikTicket's public TicketMetadataValue contract. Reserved-key collisions are rejected both by the generic type and by runtime validation. The parser receives unknown and must not use a type assertion as validation.

### Event party and ticket input types

~~~ts
export type EventPartySizeInput =
  | {
      readonly partySize: number;
      readonly additionalGuests?: never;
    }
  | {
      readonly additionalGuests: number;
      readonly partySize?: never;
    };

export type EventTicketMetadataOverride<
  TCustom extends EventMetadataExtension = Record<never, never>,
> = Partial<Pick<
  EventMetadata<TCustom>,
  "color" | "price" | "image" | "displayReference" | "websiteUrl" | "description" | "organizer"
>> & Partial<EventMetadataCustomFields<TCustom>>;

export type EventTicketIssueInput<
  TCustom extends EventMetadataExtension = Record<never, never>,
> = EventPartySizeInput & {
  readonly issuerId: IssuerId;
  readonly attendanceMode: EventAttendanceMode;
  readonly access: EventAccess;
  readonly validity: TicketValidityRequest;
  readonly usage: TicketUsagePolicy;
  readonly signingPolicy: TicketSigningPolicy;
  readonly admissionClass?: string;
  readonly section?: string;
  readonly gateId?: string;
  readonly seatAssignments?: readonly string[];
  readonly inclusions?: readonly EventTicketInclusion[];
  readonly holderPolicy?: TicketHolderPolicy;
  readonly transferPolicy?: TicketTransferPolicy;
  readonly supersedes?: TicketSupersessionReference;
  readonly metadata?: EventTicketMetadataOverride<TCustom>;
};

export type EventTicketDraftInput<
  TCustom extends EventMetadataExtension = Record<never, never>,
> = TicketProfileDraftInput<"event-entry", EventTicketMetadata<TCustom>>;
~~~

The event itself supplies authorityId, eventId, scheduleRevisionAtIssue, current authorityContext reference and the primary display metadata projected from its canonical details, schedule, venue, admission and content state. The caller supplies the delegated issuerId, validity, usage, signing policy and ticket-specific attendance/access/party/seat/inclusion policy. An optional EventTicketMetadataOverride may change only non-authoritative display fields and custom display extensions; it cannot override the event name, identity, category, schedule claims, venue, attendance mode or admission entitlements.

The public methods are:

~~~ts
toTicketDraftInput<TCustom extends EventMetadataExtension>(
  input: EventTicketIssueInput<TCustom>,
): EventTicketDraftInput<TCustom>;

issueTicket<TCustom extends EventMetadataExtension>(
  ticket: MajikTicket,
  input: EventTicketIssueInput<TCustom>,
): Promise<PendingTicket>;
~~~

toTicketDraftInput produces a complete event-entry@1 draft input accepted by MajikTicket.createEventDraft() or issueEvent(). issueTicket performs the same mapping and calls ticket.issueEvent(). The two paths must be tested for equivalent draft state. The event's MajikKey remains authority-only; the separate issuer must be authenticated and actively delegated at issuance time.

### Event protocol contract

~~~ts
export interface EventProtocolDescriptor {
  readonly format: "MAJIKEVENT";
  readonly version: 1;
}

export interface EventProtocolHandler<TSnapshot> {
  readonly descriptor: EventProtocolDescriptor;
  parse(input: Uint8Array | ArrayBuffer): Promise<TSnapshot>;
  serialize(snapshot: TSnapshot): Promise<Uint8Array>;
}
~~~

The V1 snapshot is a versioned event-domain representation, not a ticket and not an MJKTIX document. Registry selection uses the exact format/version descriptor. Unknown format/version pairs are rejected without retry. Persisted key material uses only MajikKey's safe encrypted JSON representation; recovery phrases, passphrases, raw private keys and dangerous JSON are never serialized. A restored key remains locked until explicitly unlocked.

### Public facade contract

~~~ts
export class MajikEvent {
  static create(input: MajikEventCreateInput): Promise<MajikEventCreationResult>;
  static parseMetadata<TCustom extends EventMetadataExtension>(
    input: unknown,
    extensionParser?: EventMetadataExtensionParser<TCustom>,
  ): EventMetadata<TCustom>;
  static fromTicketMetadata<TCustom extends EventMetadataExtension>(
    metadata: TicketMetadata,
    extensionParser?: EventMetadataExtensionParser<TCustom>,
  ): EventMetadata<TCustom>;

  toTicketMetadata(): EventTicketMetadata;
}

export function createMajikEvent(
  input: MajikEventCreateInput,
): Promise<MajikEventCreationResult>;

export declare const createEvent: typeof createMajikEvent;
~~~

createEvent is a quick alias of createMajikEvent, and both call MajikEvent.create. They are not separate creation implementations.


## Locked aggregate-root and authority public API

This section is authoritative for the public orchestration surface. It expands and supersedes the abbreviated `MajikEvent` facade sketch above; it does not introduce a second facade or a MajikEventManager.

### Aggregate-root responsibilities

`MajikEvent` represents exactly one event occurrence. It exposes immutable/read-only state, coordinates event-domain mutations, delegates authority operations to its safe `EventAuthority` component, and adapts the event into MajikTicket's existing `event-entry@1` profile.

The root must not expose `MajikKey`, `key`, `majikKey`, raw private-key accessors, a recovery phrase, a vault passphrase, or `MajikKeyDangerousJSON`. The `authority` property is the public `EventAuthority` component described below; that component privately owns the adopted MajikKey and exposes only the safe operations in this contract. `metadata` is a read-only derived projection of canonical event details, category, schedule, venue, admission and content; custom extension fields are stored separately as `metadataExtensions`. There is no independently mutable copy of built-in display fields.

### Exact root class contract

~~~ts
export declare class MajikEvent<
  TCustom extends EventMetadataExtension = Record<never, never>,
> {
  private constructor(
    state: MajikEventInternalState<TCustom>,
    authority: EventAuthority,
  );

  static create<
    TCustom extends EventMetadataExtension = Record<never, never>,
  >(
    input: MajikEventCreateInput<TCustom>,
  ): Promise<MajikEventCreationResult<TCustom>>;

  static restore<
    TCustom extends EventMetadataExtension = Record<never, never>,
  >(
    serialized: Uint8Array,
    extensionParser?: EventMetadataExtensionParser<TCustom>,
  ): Promise<MajikEvent<TCustom>>;

  static parseMetadata<
    TCustom extends EventMetadataExtension = Record<never, never>,
  >(
    input: unknown,
    extensionParser?: EventMetadataExtensionParser<TCustom>,
  ): EventMetadata<TCustom>;

  static fromTicketMetadata<
    TCustom extends EventMetadataExtension = Record<never, never>,
  >(
    metadata: TicketMetadata,
    extensionParser?: EventMetadataExtensionParser<TCustom>,
  ): EventMetadata<TCustom>;

  readonly eventId: EventId;
  readonly authorityId: AuthorityId;
  readonly details: Readonly<EventDetails>;
  readonly metadata: Readonly<EventMetadata<TCustom>>;
  readonly category: EventCategory;
  readonly visibility: EventVisibility;
  readonly status: EventStatus;
  readonly lifecycle: Readonly<EventLifecycle>;
  readonly schedule: Readonly<EventSchedule>;
  readonly venue: Readonly<EventVenue> | undefined;
  readonly seating: Readonly<EventSeatingPlan> | undefined;
  readonly admission: Readonly<EventAdmission>;
  readonly benefits: readonly EventBenefit[];
  readonly content: Readonly<EventContent>;
  readonly authority: EventAuthority;

  updateDetails(input: EventDetailsUpdate): void;
  updateContent(input: EventContentUpdate): void;

  transitionLifecycle(
    input: EventLifecycleTransitionInput,
  ): Promise<EventLifecycleTransitionResult<TCustom>>;

  amendSchedule(
    input: EventScheduleAmendmentInput,
  ): Promise<EventScheduleAmendmentResult>;

  amendVenue(
    input: EventVenueAmendmentInput,
  ): Promise<EventVenueAmendmentResult>;

  amendAdmission(
    input: EventAdmissionAmendmentInput,
  ): Promise<EventAdmissionAmendmentResult>;

  toTicketMetadata(): EventTicketMetadata<TCustom>;

  toTicketDraftInput(
    input: EventTicketIssueInput<TCustom>,
  ): EventTicketDraftInput<TCustom>;

  issueTicket(
    ticket: MajikTicket,
    input: EventTicketIssueInput<TCustom>,
  ): Promise<PendingTicket>;

  toSnapshot(): MajikEventSnapshot<TCustom>;
  serialize(): Promise<Uint8Array>;
}
~~~

### Root method behavior

| Member | Contract |
| --- | --- |
| `create(input)` | Allocate a new EventId with MajikTicket's `CryptoIdentifierProvider.createEventId()` and a new UUIDv4-backed AuthorityId by generating with MajikTicket's `UUIDv4Generator` and validating with `parseAuthorityId()`. Create/adopt the requested dedicated MajikKey source, build the aggregate and return the generated recovery phrase exactly once only for `kind: "generate"`. No event is returned on partial/failed key creation. |
| `restore(serialized)` | Strictly dispatch and parse the exact MajikEvent V1 envelope, validate it, restore the encrypted MajikKeyJSON through MajikKey's safe import path, and return the authority locked. Unknown versions fail without fallback. |
| Read-only properties | Return detached or immutable values. Mutating a returned object must not mutate aggregate state. `status` is a convenience projection of `lifecycle.status`. |
| `updateDetails` / `updateContent` | Update descriptive/display data only. They do not establish signed admission, payment, schedule or authority facts. |
| `transitionLifecycle` | Validate the exact V1 transition matrix, append the transition, and produce the authority-signed context update. It never derives a transition from the local clock. |
| `amendSchedule` | Append a schedule revision with predecessor linkage and event-authority evidence. Preserve EventId; do not extend ticket expiry. |
| `amendVenue` | Append a venue revision and signed context update. A hybrid venue remains one venue value, not two event aggregates. |
| `amendAdmission` | Atomically replace the event's attendance/access, party, seating and benefit policy snapshot and append the corresponding signed context update. This does not reserve seats or create scoped redemption counters. |
| `toTicketMetadata` | Return a detached display-only TicketMetadata projection. It never authorizes admission or access. |
| `toTicketDraftInput` | Return the exact MajikTicket public `TicketProfileDraftInput<"event-entry", EventTicketMetadata<TCustom>>` shape, without copying profile validation/canonicalization into MajikEvent. |
| `issueTicket` | Validate local event state/delegation requirements, map through the same mapper as `toTicketDraftInput`, call `ticket.issueEvent()`, and return `PendingTicket`. It does not finalize proofs or claim admission. |
| `toSnapshot` | Return the public, key-free event snapshot. The snapshot never contains encrypted or plaintext key material. |
| `serialize` | Encode the V1 persisted envelope with the event snapshot plus MajikKey's encrypted `MajikKeyJSON`. Recovery phrases, passphrases, raw keys, dangerous JSON and transient adapters are excluded. Treat the output as protected account data. |

### Exact `EventAuthority` component contract

The root's `authority` property exposes this safe interface, not the MajikKey instance. The concrete `EventAuthorityImpl` and its `#majikKey` field remain module-private:

~~~ts
export interface EventAuthority {
  readonly authorityId: AuthorityId;
  readonly identity: Readonly<EventAuthorityIdentity>;
  readonly state: Readonly<EventAuthorityState>;

  lock(): void;
  unlock(vaultPassphrase: string): Promise<void>;

  createBootstrap(
    input: EventAuthorityBootstrapInput,
  ): Promise<EventAuthorityBootstrapResult>;

  delegateIssuer(
    input: EventIssuerDelegationInput,
  ): Promise<EventIssuerDelegationResult>;

  revokeIssuer(
    input: EventIssuerRevocationInput,
  ): Promise<EventIssuerRevocationResult>;

  rotateKey(
    input: EventAuthorityKeyRotationInput,
  ): Promise<EventAuthorityKeyRotationResult>;
}
~~~

Exact public authority identity/state types:

~~~ts
export interface EventAuthorityIdentity {
  readonly authorityId: AuthorityId;
  readonly signerId: SignerId;
  readonly authorityKeyId: AuthorityKeyId;
  readonly keyFingerprint: MajikKeyFingerprint;
  readonly signer: TicketSignerIdentity;
  readonly publicIdentity: TicketAuthorityIdentity;
}

export interface EventAuthorityState {
  readonly lockState: "locked" | "unlocked";
  readonly activeAuthorityKeyId: AuthorityKeyId;
  readonly rotationRevision: number;
}
~~~

`EventAuthorityIdentity.publicIdentity` is MajikTicket's public X25519 identity descriptor. `keyFingerprint` must match that descriptor's `publicKeyFingerprint`; `authorityKeyId` must match its `keyId`; `signer` must have role `authority` and match `signerId`, `authorityKeyId` and `keyFingerprint`. The MajikKey handle itself never appears in either interface. `EventAuthorityState` is a read-only state projection, not an authority key API.

Exact authority-operation inputs/results:

~~~ts
export interface EventAuthorityBootstrapInput {
  readonly issuedAt: string;
  readonly validUntil: string;
  readonly policy: AuthorityManifestPolicy;
  readonly metadataOrigins: readonly string[];
  readonly issuerDelegations: readonly EventIssuerDelegationInput[];
}

export interface EventAuthorityBootstrapResult {
  readonly trustAnchor: AuthorityTrustAnchor;
  readonly trustBundle: AuthorityTrustBundle;
  readonly checkpoint: AuthorityManifestCheckpoint;
}

export type EventIssuerDelegationInput = AuthorityIssuerDelegation;

export interface EventIssuerDelegationResult {
  readonly delegation: AuthorityIssuerDelegation;
  readonly manifest: SignedAuthorityManifest;
  readonly trustBundle: AuthorityTrustBundle;
  readonly checkpoint: AuthorityManifestCheckpoint;
}

export interface EventIssuerRevocationInput {
  readonly issuerId: IssuerId;
  readonly signerId: SignerId;
  readonly revokedAt: string;
  readonly reason: string;
}

export interface EventIssuerRevocationResult {
  readonly issuerId: IssuerId;
  readonly manifest: SignedAuthorityManifest;
  readonly trustBundle: AuthorityTrustBundle;
  readonly checkpoint: AuthorityManifestCheckpoint;
}

export interface EventAuthorityKeyRotationInput {
  readonly nextKeySource: MajikEventKeySource;
  readonly effectiveAt: string;
  readonly reason: string;
}

export interface EventAuthorityKeyRotationResult {
  readonly transition: AuthorityKeyTransition;
  readonly manifest: SignedAuthorityManifest;
  readonly trustBundle: AuthorityTrustBundle;
  readonly checkpoint: AuthorityManifestCheckpoint;
}
~~~

These results are composed from MajikTicket's exported authority-record contracts; MajikEvent must not fork their schemas, signature transcripts, digests or canonical encoding. Bootstrap returns a trust anchor for out-of-band provisioning plus the signed trust bundle/checkpoint; it does not itself distribute or persist them. Delegation/revocation and rotation append a new signed manifest revision. A revoked delegation is removed from the next manifest; prior manifests remain immutable and available for historical ticket verification. Rotation must prove possession of a genuinely distinct new key and reject the current authority fingerprint; key reuse is not rotation. The caller may supply a distinct unlocked `MajikKey` through the `instance` key source, but the operation fails when its fingerprint equals the current authority key. All signing operations fail closed while locked. An issuer uses a separate signer identity, AuthorityKeyId and MajikKey account, and the authority manifest must carry a bounded explicit issuance delegation.

### Exact event-owned key-source type

The discriminant is mandatory; no input auto-detection is allowed:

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

- `generate` creates a new 24-word recovery phrase, returns it once in `MajikEventCreationResult`, and never stores it in the aggregate or snapshot.
- `mnemonic` imports the caller-supplied phrase and never returns a copy of it.
- `instance` adopts an actual unlocked, core-complete MajikKey; it is not cloned and the caller transfers ownership to this event.
- `dangerous-json` is an explicit migration/secret-injection path only. It must call `MajikKey.fromDangerousJSON()`; never auto-detect or persist this input.
- All paths validate the core key set and derive the authority's public identity from the adopted key. A failed creation returns no partially initialized event.

### Exact factory and creation input types

~~~ts
export interface MajikEventCreateInput<
  TCustom extends EventMetadataExtension = Record<never, never>,
> {
  readonly keySource: MajikEventKeySource;
  readonly details: EventDetailsInput;
  readonly category?: EventCategory;
  readonly visibility?: EventVisibility;
  readonly schedule?: EventScheduleInput;
  readonly venue?: EventVenueInput;
  readonly seating?: EventSeatingPlanInput;
  readonly admission?: EventAdmissionInput;
  readonly benefits?: readonly EventBenefitInput[];
  readonly content?: EventContentInput;
  readonly metadataExtensions?: EventMetadataCustomFields<TCustom>;
}

export type MajikEventCreationResult<
  TCustom extends EventMetadataExtension = Record<never, never>,
> =
  | {
      readonly event: MajikEvent<TCustom>;
      readonly recoveryPhrase: string;
    }
  | {
      readonly event: MajikEvent<TCustom>;
      readonly recoveryPhrase?: never;
    };

export declare function createMajikEvent<
  TCustom extends EventMetadataExtension = Record<never, never>,
>(
  input: MajikEventCreateInput<TCustom>,
): Promise<MajikEventCreationResult<TCustom>>;

export const createEvent: typeof createMajikEvent;
~~~

`MajikEvent.create`, `createMajikEvent` and `createEvent` call one internal factory implementation. The `keySource` discriminator is mandatory. The `instance` source adopts the provided unlocked/core-complete MajikKey; the `dangerous-json` source is never auto-detected. The factory does not silently unlock a key, generate a replacement for an invalid key, or return an event after a failed authority initialization.

### Exact lifecycle, revision and admission result types

The following SDK-owned discriminated contracts are required; their fields are readonly and each parser/constructor validates untrusted data before narrowing:

~~~ts
export interface EventLifecycleTransitionInput {
  readonly to: EventStatus;
  readonly occurredAt: string;
  readonly actor: EventActorReference;
  readonly reason?: string;
  readonly move?: EventMoveReference;
}

export interface EventLifecycleTransitionResult<
  TCustom extends EventMetadataExtension = Record<never, never>,
> {
  readonly event: MajikEvent<TCustom>;
  readonly transition: EventLifecycleTransitionRecord;
  readonly authorityContext: EventAuthorityContextReference;
}

export interface EventScheduleAmendmentInput {
  readonly schedule: EventScheduleInput;
  readonly occurredAt: string;
  readonly actor: EventActorReference;
  readonly reason: string;
}

export interface EventScheduleAmendmentResult {
  readonly schedule: EventSchedule;
  readonly revision: EventScheduleRevision;
  readonly authorityContext: EventAuthorityContextReference;
}

export interface EventVenueAmendmentInput {
  readonly venue: EventVenueInput;
  readonly occurredAt: string;
  readonly actor: EventActorReference;
  readonly reason: string;
}

export interface EventVenueAmendmentResult {
  readonly venue: EventVenue;
  readonly revision: EventVenueRevision;
  readonly authorityContext: EventAuthorityContextReference;
}

export interface EventAdmissionAmendmentInput {
  readonly admission: EventAdmissionInput;
  readonly seating?: EventSeatingPlanInput;
  readonly benefits?: readonly EventBenefitInput[];
  readonly occurredAt: string;
  readonly actor: EventActorReference;
  readonly reason: string;
}

export interface EventAdmissionAmendmentResult {
  readonly admission: EventAdmission;
  readonly seating?: EventSeatingPlan;
  readonly benefits: readonly EventBenefit[];
  readonly revision: EventAdmissionRevision;
  readonly authorityContext: EventAuthorityContextReference;
}
~~~

`EventActorReference`, `EventMoveReference`, `EventVenueRevision`, `EventAdmissionRevision` and `EventAuthorityContextReference` are also explicit types in the inventory below. `EventAuthorityContextReference` is a type alias to MajikTicket's public `AuthorityContextReference`; do not define a competing context-chain revision format.

### Complete SDK-owned type and interface inventory

This is the required type inventory. A public type must be exported from its subsystem barrel and deliberately selected by `src/index.ts`; implementation-only classes, validators and helpers stay internal.

| Area / file | SDK-owned public types |
| --- | --- |
| `domain/identity/event-identifiers.ts` | Type-only re-exports for `EventId`, `AuthorityId`, `AuthorityKeyId`, `SignerId` and `IssuerId` from MajikTicket; `MajikKeyFingerprint` from MajikKey. Do not create new branded equivalents. |
| `domain/event/majik-event.ts` | `MajikEvent<TCustom>`, `MajikEventCreateInput<TCustom>`, `MajikEventCreationResult<TCustom>`, `createMajikEvent<TCustom>()`, `createEvent`. |
| `domain/event/event-details.ts` | `EventDetails`, `EventDetailsInput`, `EventDetailsUpdate`. |
| `domain/event/event-category.ts` | `EventCategory`, `BuiltInEventCategory`, `CustomEventCategory`. Built-ins: concert, theater, movie-house, club, seminar, contest, conference, festival, workshop, meetup and other. |
| `domain/event/event-visibility.ts` | `EventVisibility`. |
| `domain/event/event-status.ts` | `EventStatus`. |
| `domain/event/event-lifecycle-transition.ts` | `EventActorReference`, `EventMoveKind`, `EventMoveReference`, `EventLifecycleTransitionInput`, `EventLifecycleTransitionRecord`, `EventLifecycleTransitionResult<TCustom>`. |
| `domain/event/event-lifecycle.ts` | `EventLifecycle`, `EventLifecycleSnapshot`. |
| `domain/event/event-snapshot.ts` | `MajikEventSnapshot<TCustom>`. It contains canonical event state and `metadataExtensions`; it excludes derived metadata duplication, all key material and adapter instances. |
| `domain/authority/majik-event-key-source.ts` | `MajikEventKeySource` (generate, mnemonic, instance, dangerous-json). |
| `domain/authority/event-authority.ts` | Public `EventAuthority` interface. The concrete `EventAuthorityImpl`, its constructor and `#majikKey` field are private; consumers obtain the component only through `MajikEvent.create()` or `MajikEvent.restore()`. |
| `domain/authority/event-authority-identity.ts` | `EventAuthorityIdentity`. |
| `domain/authority/event-authority-state.ts` | `EventAuthorityState`, `EventAuthorityKeyState`, `EventAuthorityContextReference` (type alias to MajikTicket's `AuthorityContextReference`). |
| `domain/authority/event-authority-bootstrap.ts` | `EventAuthorityBootstrapInput`, `EventAuthorityBootstrapResult`. Artifact members use MajikTicket's exported public types. |
| `domain/authority/event-issuer-delegation.ts` | `EventIssuerDelegationInput`, `EventIssuerDelegation`, `EventIssuerDelegationResult`, `EventIssuerRevocationInput`, `EventIssuerRevocationResult`. |
| `domain/authority/event-authority-key-rotation.ts` | `EventAuthorityKeyRotationInput`, `EventAuthorityKeyRotationResult`. |
| `domain/schedule/event-date.ts` | `EventDate`, `EventDateId`. |
| `domain/schedule/event-session.ts` | `EventSession`, `EventSessionId`, `EventSessionInput`. |
| `domain/schedule/event-schedule.ts` | `EventSchedule`, `EventScheduleInput`. |
| `domain/schedule/schedule-revision.ts` | `EventScheduleRevision`. |
| `domain/schedule/schedule-amendment.ts` | `EventScheduleAmendmentInput`, `EventScheduleAmendmentResult`. |
| `domain/venue/physical-venue.ts` | `PhysicalVenue`, `EventAddress`. |
| `domain/venue/online-venue.ts` | `OnlineVenue`, `EventOnlineAccessDescriptor`. No join secret is stored in the event or ticket metadata. |
| `domain/venue/hybrid-venue.ts` | `HybridVenue`. |
| `domain/venue/event-venue.ts` | `EventVenue`, `EventVenueInput`, `EventVenueAmendmentInput`, `EventVenueAmendmentResult`, `EventVenueRevision`. |
| `domain/seating/event-seat.ts` | `EventSeat`, `EventSeatId`. |
| `domain/seating/event-seating-plan.ts` | `EventSeatingPlan`, `EventSeatingPlanInput`. |
| `domain/seating/seat-assignment.ts` | `EventSeatAssignment`. It is a claim/reference, never an inventory lock. |
| `domain/admission/event-attendance-mode.ts` | `EventAttendanceMode` (type-only alias to MajikTicket's `EventAttendanceMode`; no duplicate union). |
| `domain/admission/event-access.ts` | `EventAccess` (type-only alias to MajikTicket's `EventAccess`; no duplicate union). |
| `domain/admission/event-party-size.ts` | `EventPartySizeInput`, `EventPartySize`. partySize includes the primary holder; additionalGuests is mutually exclusive and normalizes by +1. |
| `domain/admission/event-admission.ts` | `EventAdmission`, `EventAdmissionInput`, `EventAdmissionAmendmentInput`, `EventAdmissionAmendmentResult`, `EventAdmissionRevision`. |
| `domain/benefits/event-benefit.ts` | `EventBenefit`, `EventBenefitInput`, `EventBenefitSource`; maps to MajikTicket's public `EventTicketInclusion`. |
| `domain/content/event-content.ts` | `EventContent`, `EventContentInput`, `EventContentUpdate`. |
| `domain/content/event-organizer.ts` | `EventOrganizerMetadata`. |
| `domain/content/event-host.ts` | `EventHost`. |
| `domain/content/event-sponsor.ts` | `EventSponsor`. |
| `domain/content/event-tag.ts` | `EventTag`. |
| `domain/content/event-image.ts` | `EventImage` (type-only alias to MajikTicket's public `EventImage`; do not create a second image wire shape). |
| `domain/content/event-social-link.ts` | `EventSocialLink`. |
| `domain/metadata/event-metadata.ts` | `EventMetadataRequiredFields`, `EventMetadataOptionalFields`, `EventMetadataExtension`, `ReservedEventMetadataKey`, `EventMetadataCustomFields<TCustom>`, `EventMetadata<TCustom>`, `EventMetadataExtensionParser<TCustom>`, `EventTicketMetadata<TCustom>`. |
| `domain/ticketing/event-ticket-issue-input.ts` | `EventTicketIssueInput<TCustom>`, `EventTicketDraftInput<TCustom>`, `EventTicketMetadataOverride<TCustom>`. It imports and intersects the single `EventPartySizeInput` declaration from admission; do not redeclare it. |
| `domain/ticketing/event-ticket-metadata.ts` | `EventTicketMetadataOverride<TCustom>` and event-entry metadata projection aliases only; do not duplicate MajikTicket's profile schema. |
| `protocol/types.ts` | `EventProtocolDescriptor`, `EventProtocolHandler<TSnapshot>`, `EventProtocolRegistry`, `EventProtocolDispatcher`, `EventProtocolParseResult`. |
| `protocol/errors.ts` | `EventProtocolError`, `UnsupportedEventProtocolVersionError`, `InvalidEventProtocolError`. |
| `protocol/v1/snapshot.ts` | `EventProtocolSnapshotV1`, `MajikEventSerializedState`. Persisted state contains only encrypted MajikKeyJSON, never dangerous JSON. |
| `services/**` | Internal service classes and result helpers only; export only when a consumer-facing API is explicitly listed above. |
| `validation/**` | Internal parser/validator types remain private unless they are explicitly listed above. |

### Required external public imports (do not redeclare)

From `@majikah/majik-key`: `MajikKey`, `MajikKeyDangerousJSON`, `MajikKeyJSON`, `MnemonicLanguage` and the canonical `MajikKeyFingerprint` type.

Runtime values from `@majikah/majik-ticket`: `MajikTicket`, `CryptoIdentifierProvider`, `UUIDv4Generator`, `parseAuthorityId`.

Types from `@majikah/majik-ticket`: `EventId`, `AuthorityId`, `AuthorityKeyId`, `SignerId`, `IssuerId`, `PendingTicket`, `TicketMetadata`, `TicketMetadataValue`, `TicketProfileDraftInput`, `EventTicketInclusion`, `EventInclusionSource`, `EventInclusionRedemption`, `EventAttendanceMode`, `EventAccess`, `EventImage`, `TicketValidityRequest`, `TicketUsagePolicy`, `TicketSigningPolicy`, `TicketHolderPolicy`, `TicketTransferPolicy`, `TicketSupersessionReference`, `AuthorityContextReference`, `AuthorityManifestPolicy`, `AuthorityIssuerDelegation`, `AuthorityKeyTransition`, `AuthorityTrustAnchor`, `AuthorityTrustBundle`, `AuthorityManifestCheckpoint`, `AuthoritySignerRosterSnapshot`, `SignedAuthorityManifest`, `SignedTicketStatusUpdate`, `SignedAuthorityContextUpdate`, `TicketAuthorityIdentity`, `TicketSignerIdentity`, `TicketTrustReference`, `AuthorityContextSnapshot`, `AuthorityContextResolution`, `AuthoritySignerRosterResolver`, `TicketStatusResolver`, `TrustResolver` and the documented eligibility/authority-record contracts.

The exact public package version must be checked when implementation starts. If a listed imported type has a different current exported name, stop and amend this contract based on the actual public root exports; never import an internal path or silently create a local substitute.

### Export and compatibility rules

- `src/index.ts` exports `MajikEvent`, `createMajikEvent`, `createEvent`, `EventAuthority`, the SDK-owned public types above, and only the explicitly selected MajikTicket/MajikKey type re-exports. Where a type is reused from MajikTicket (for example `EventAttendanceMode`, `EventAccess`, `EventImage`, and `EventTicketInclusion`), re-export it as a type alias rather than redefining its structure.
- `src/majik-event.ts` is the stable facade module. Subsystem barrels are internal organization, not package subpath exports unless a separate design change approves them.
- `MajikEvent` generic metadata extensions must preserve `TCustom` through create, restore (with an optional extension parser), snapshots, metadata projection and ticket draft input.
- `createEvent` is exactly `typeof createMajikEvent`; it is not a second overload family or separate implementation.
- `MajikEvent.restore()` returns a locked authority. Unlock is always explicit.
- No `MajikEventManager`, category-specific event subclasses, event-entry@2 profile, or MajikTicket protocol fork is part of this API.

### Implementation task ownership

- Task 1 defines the package/ESM foundation and event-protocol descriptor, registry and dispatcher contracts.
- Task 2 creates the aggregate shell and defines lifecycle types/transitions plus the safe EventAuthority/key-source skeleton.
- Task 3 defines event details, category, venue, schedule, seating, admission, benefits and content models, plus root state/update/amend methods.
- Task 4 defines EventMetadata, pure parsers/conversions, the derived metadata view, metadata extension input, creation input/result, `MajikEvent.create()`, metadata conveniences and factory aliases.
- Task 5 defines ticketing input types, the two issuance surfaces, and EventAuthority bootstrap/delegation/revocation/key-rotation operations using MajikTicket public exports.
- Task 6 defines the V1 snapshot envelope, `serialize()` and `restore()`, with exact format/version selection and safe encrypted key persistence.
- Task 7 creates the public facade/root barrels, verifies every root method/type, generic type preservation, package-root imports and the whole event-use-case matrix.



### Task 5 verification retry — optional ticket policies and access-boundary fixture (2026-12-24)

The latest local check reported that optional policy properties were read twice from untrusted input, so TypeScript could not prove the second read was defined under `exactOptionalPropertyTypes`. The mapper now captures each of `holderPolicy`, `transferPolicy` and `supersedes` once using the precise draft property type, and conditional spreads include only narrowed, defined values.

The access-boundary regression test previously built its configured allowlist from every date in the schedule, then requested exactly those same dates. The fixture now configures only April 1 as ticketable while the schedule still contains April 1 and April 2; the two-date request is genuinely broader and must fail. The local Windows `npm run check` remains pending after this follow-up.


### Task 5 verification retry — restricted event fixture consistency (2026-12-24)

The restricted-access negative case must not narrow the shared event fixture used by unrelated mapper coverage. Doing so also narrowed the shared included benefit's event-level per-date redemption scope, causing the domain validator to reject event construction before the tests could run.

The test fixture now retains the main event's full two-date access allowlist and two-date included benefit. The access-expansion test uses a dedicated event configured for April 1 only, with its included benefit also scoped to April 1; the test then requests access to both scheduled dates and expects the mapper to reject the expansion. This keeps the domain invariant intact and preserves the independent test of ticket-level inclusion narrowing. The local test/build verification remains pending.


## Phase 7 consolidated PR — portable persistence boundary

The Phase 7 consolidation is one cohesive change set: exact MAJIKEVENT V1 protocol dispatch; deterministic strict JSON envelope encoding/decoding; preservation of byte strings and MajikTicket digest values; bounded parsing with duplicate-member, malformed UTF-8, accessors, unsafe-key, cycle and structural-limit rejection; key-free event snapshots; lifecycle history replay and schedule revision continuity checks; registry-only encrypted MajikKey JSON; locked restore; authority root/checkpoint/context continuity checks; a host-owned EventRepository interface documenting atomic EventId and authority-key-fingerprint uniqueness; and a Node filesystem adapter with process locking, an atomic manifest commit point, integrity-checked immutable payloads, and same-event key rotation.

The Node filesystem adapter is included as the Phase 7 runtime reference implementation. Browser and database adapters remain consumer-specific because their durability, transaction and concurrency guarantees depend on the host environment. No clock abstraction is added until behavior requires it. Public package root/facade exports and release hardening remain Task 7 / Phase 8.

## PR #9 verification retry — protocol typing and repository adapter imports (2026-12-24)

The first Windows run for the Phase 7 consolidation exposed four categories of follow-up:

1. Explicitly annotate the V1 handler's `parse(input: Uint8Array | ArrayBuffer)` and `serialize(snapshot: EventProtocolV1Document<EventMetadataExtension>)` parameters so strict inference does not leave implicit `any` parameters inside the frozen handler object.
2. Remove the cast from the lifecycle history parser. `transitionEventLifecycle()` intentionally accepts unknown input and delegates to `parseEventLifecycleTransitionInput()`, which validates transition fields before constructing trusted state.
3. Resolve the Node adapter test's three source imports from the repository root (`../../../src`, not `../../src`).
4. Implement `EventAuthority.toSnapshot()` and `toPersistenceKeyJSON()` on the shared test double. The fixture can provide a key-free identity/revision snapshot; encrypted key serialization deliberately throws because this fixture has no real MajikKey.

The supplied result showed 212 passing assertions, with the Node repository test suite unable to load due to its incorrect relative imports. The full Windows `npm run check` must be rerun after this commit; the earlier run did not establish a successful build.

## Phase 8 consolidated release — PR #10 (2026-12-24)

### Public package surface

Create `src/majik-event.ts` as the stable domain facade and `src/index.ts` as the package root. Export only the supported MajikEvent factory/aggregate, domain inputs/results, EventAuthority interface and state contracts, metadata conversions, ticket interoperability types, protocol contracts, and portable EventRepository port. Do not leak `MajikEventInternalState`, `createMajikEventShell`, validators, restore reconstruction hooks, service implementations, or internal adapter paths.

The Node filesystem repository has a dedicated `src/node.ts` entry and the `@majikah/majik-event/node` package subpath. It is not re-exported from the package root. Domain source currently imports the Node WHATWG URL implementation; therefore this release must not claim a browser-specific build merely because the filesystem adapter is isolated.

### Package metadata and validation

- Declare ESM `exports` for the package root and Node adapter only, plus explicit declaration paths, `main`, and an npm `files` allowlist.
- Keep the exact supported direct dependency versions: MajikTicket 1.0.0, MajikKey 1.4.0, MajikMoney 2.2.0.
- Add root API tests for factory identity, protocol/repository exports, internal-helper exclusion, and generic metadata preservation.
- Change public API tests to import through `src/index.ts`, not deep aggregate paths.
- Add `npm run test:package`: build, import the root and Node package self-reference, verify their separation, and inspect `npm pack --dry-run --json` contents.
- Add `npm run docs:api` using the TypeScript compiler API to regenerate the exported-symbol inventory in API_REFERENCE.md.

### Documentation and release boundaries

Add API_REFERENCE.md, SECURITY.md, and CHANGELOG.md; update README, roadmap, checklist, and masterplan. Document the one-way MajikEvent → MajikTicket dependency, key/recovery custody, explicit dangerous JSON migration, out-of-band trust root/checkpoint, ticket/seat/quota/payment limits, Node filesystem locking/integrity boundaries, and the separate Phase 6 issuance/redemption gate.

The package is ESM-only for Node.js >=22.12.0. No CommonJS output, browser-specific bundle, database adapter, publishing action, or CI/workflow change is part of this PR. A public release remains gated on the full Windows `npm run check`, package/tarball verification, and compatibility review.

### Verification status

The implementation and tests are committed for review. No claim is made that Windows typecheck, tests, build, or package verification have passed until the user runs `npm run check` on the PR head.

### PR #10 verification retry — static factory wrapper assertion (2026-12-24)

The first reported Phase 8 test run reported 221 passing assertions and one failure: `MajikEvent.create` was compared by reference with `createMajikEvent`. This was an invalid test assumption. `MajikEvent.create` is a static convenience wrapper whose body delegates to `createMajikEvent`; `createEvent` is the direct function alias and remains reference-identical. The root-export test and package verification script now check the static method's callability, and the existing public factory test invokes it to verify behavior. Re-run the complete Windows `npm run check`; no pass is claimed for the updated head.


### PR #10 verification retry — npm 12 pack JSON output (2026-12-25)

The Windows run on Node 26.15.1 reached `scripts/verify-package.mjs` and failed because the verifier expected `npm pack --dry-run --json` to return a one-element array. npm 12 changed the JSON shape to an object keyed by package name, while npm 11 and earlier use an array.

The verifier now accepts both documented CLI shapes, requires exactly one package manifest matching the local package name, validates the file list, and runs synthetic compatibility assertions for both shapes. Re-run the full Windows `npm run check`; no successful result is claimed for this updated commit.


## Phase 6 consolidated lifecycle implementation — PR #11 (2026-12-25)

### Public composition

Add `EventTicketLifecycle<TCustom>`, `EventTicketVerifier`, and `EventTicketAdmissionService` under the existing MajikTicket adapter boundary and export them through the deliberate package facade/root. `createEventTicketLifecycle(event, options)` composes the event-owned authority with MajikTicket 1.0.0's `MajikTicketIssuanceCoordinator`, `MajikTicketIssuer`, `MajikTicketVerificationService`, `MajikTicketVerifier`, and `MajikTicketRedeemer`. MajikTicket remains responsible for MJKTIX ticket encoding, proof collection, signature verification, ticket-wide usage, and signed receipt creation.

The issuer-side factory requires the event authority to be unlocked, the out-of-band anchor and current authenticated trust bundle to match the event authority, the in-memory authority manifest/roster to match the authenticated roster, and every configured issuer/staff/holder signer descriptor to be enrolled and currently authorized. At least one separate signer with the bounded `ticket.issue` delegation is mandatory. The receipt signer must use a signer ID, key ID, and fingerprint distinct from the event authority and all signers in the authenticated roster.

### Scanner-side boundaries

`createEventTicketVerifier()` builds a verification-only scanner service from public trust material. `createEventTicketAdmissionService()` additionally receives an application-owned `RedemptionStore` and separate receipt signer, but no event or issuer private key. Both require a verifier identity and use MajikTicket's independent trust, roster, status, context, and eligibility resolution.

Every scan requires an independently configured `expectedEventId`; date-based admission requires the actual `calendarDate`, session-based admission requires the actual `sessionId`, and a gate-restricted policy requires the actual matching `gateId`. Scan input is constrained to a plain own-data object; getters, inherited properties, unknown keys, symbols, and malformed values are rejected without evaluating untrusted getters. The optional holder-key fingerprint must come from the authenticated presenter.

### Redemption and operational limits

A verification result is not admission. Call redemption as a separate step only after current trust and event eligibility validate. The adapter accepts only the original valid result object returned by its verifier/admission service, freezes it, and binds it to the MajikTicket payload digest; it rejects caller-constructed/copied verification objects. Reconstruct the parsed proof bundle as a finalized ticket only after this verification gate. Create one stable redemption attempt before the operation, persist it in the host workflow, and reuse that exact attempt together with the same verifier-issued result after uncertain responses. MajikTicket's `RedemptionStore` must atomically check the ticket-wide usage policy, allocate the ordinal, sign and persist the receipt in the same commit, and replay the receipt for exact retries. This preserves MajikTicket's intended replay ordering when a retry arrives after the original ticket time window has elapsed.

The integration test uses real MajikKeys for authority, issuer, and receipt signer, a signed authority bootstrap/delegation, the Node `FileRedemptionStore`, the issuer-side lifecycle, a verification-only scanner, and an independent scanner-side admission service. It verifies ticket finalization, serialization, scanner validation, sequential ticket-wide uses, exact retry replay, and rejection of receipt-key reuse.

This phase does not add distributed scanner synchronization, global atomicity, per-date/session/inclusion quotas, seat inventory, booking, payment settlement, refunds, or benefit fulfilment. The MajikTicket file store is same-host Node storage. Those broader controls remain host-application responsibilities.

### Verification gate

The source, tests, public API docs, README, security policy, roadmap, checklist, and masterplan are included in one consolidated Phase 6 PR. The complete Windows `npm run check` and `npm run docs:api` generation/commit remain pending until run and reported against the final PR head. No CI/workflow files are part of the change.
