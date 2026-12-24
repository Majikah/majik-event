## Task 1: Package and protocol foundation

**Files**
- Modify: package.json
- Create: src/core/index.ts
- Create: src/core/protocol/types.ts
- Create: src/core/protocol/errors.ts
- Create: src/core/protocol/registry.ts
- Create: src/core/protocol/dispatcher.ts
- Create: src/core/protocol/index.ts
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
- EventMetadataExtension is a readonly custom-field record whose values conform to MajikTicket's exported TicketMetadataValue.
- EventMetadata<TCustom> is readonly composition of required fields, optional fields and caller-typed custom fields. Custom keys cannot shadow reserved built-in keys.
- Export eventMetadataToTicketMetadata(metadata), parseEventMetadata(input: unknown, extensionParser?), and eventMetadataFromTicketMetadata(metadata, extensionParser?). This task adds the static `MajikEvent.create()`, `MajikEvent.parseMetadata()`, `MajikEvent.fromTicketMetadata()`, instance `toTicketMetadata()`, `createMajikEvent()` and `createEvent` factory aliases once the aggregate root and domain inputs exist.

Steps:
1. Write failing tests for required name, unscheduled draft metadata without startsAt, optional fields, custom field round-tripping, reserved-key collision and TicketMetadata compatibility.
2. Run the tests and observe failure.
3. Implement explicit required/optional interfaces and the generic extension type. Use the public TicketMetadataValue and TicketMetadata types from MajikTicket; do not use MajikTicket's EventMetadata alias.
4. Implement safe parsing from unknown: validate plain objects, field formats, nested values, supported byte/money values where accepted, prototypes/accessors/cycles, secret-bearing property names and reserved-key collisions. Use an explicit extension parser when custom application fields need stronger validation.
5. Implement detached pure conversions. Preserve valid custom display fields without converting them into signed claims.
6. Wire the pure conversion/parser functions into `MajikEvent` and implement the typed create input/result and factory aliases. Ensure create, createMajikEvent and createEvent use one factory implementation; run runtime and type-level tests; commit.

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
- Put core domain, ports, protocol, services and validation under src/core; put shared pure helpers under src/utils.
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
- `src/core/identity/event-identifiers.ts` imports/re-exports the canonical MajikTicket identity types. It must not create replacement brands for EventId, AuthorityId, AuthorityKeyId, SignerId or IssuerId.
- `src/core/domain/authority/**` owns the safe EventAuthority boundary. The MajikKey instance is private to EventAuthority and never appears in a public snapshot.
- Cross-event key-fingerprint uniqueness is an application/repository responsibility. Do not create an unused port or claim that one in-memory MajikEvent instance can enforce uniqueness across independently persisted events.
- `src/core/protocol/**` owns only the MajikEvent snapshot format and strict version dispatch. It must not reuse MJKTIX serialization or fall back to V1 for an unknown version.
- `src/core/services/**` coordinates domain behavior; `src/core/validation/**` owns runtime validation from `unknown`.
- `src/adapters/majik-ticket/**` is the only location that translates event-domain objects into MajikTicket contracts. Import only MajikTicket's public package root.
- `src/utils/**` is the single home for shared pure helpers. Do not add `src/core/utils` or protocol-specific copies of these helpers.
- Public API tests import from the package root, never from internal paths. Internal unit tests may import a subsystem barrel or its implementation file.
- Node-only persistence or redemption implementations, if ever required, belong in a future explicit `./node` subpath. They are not part of this portable-core plan.

## Task 4: Generic EventMetadata, creation factory and pure TicketMetadata conversions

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
- EventMetadataExtension is a readonly custom-field record whose values conform to MajikTicket's exported TicketMetadataValue.
- EventMetadata<TCustom> is readonly composition of required fields, optional fields and caller-typed custom fields. Custom keys cannot shadow reserved built-in keys.
- Export eventMetadataToTicketMetadata(metadata), parseEventMetadata(input: unknown, extensionParser?), and eventMetadataFromTicketMetadata(metadata, extensionParser?). This task adds the static `MajikEvent.create()`, `MajikEvent.parseMetadata()`, `MajikEvent.fromTicketMetadata()`, instance `toTicketMetadata()`, `createMajikEvent()` and `createEvent` factory aliases once the aggregate root and domain inputs exist.

Steps:
1. Write failing tests for required name, unscheduled draft metadata without startsAt, optional fields, custom field round-tripping, reserved-key collision and TicketMetadata compatibility.
2. Run the tests and observe failure.
3. Implement explicit required/optional interfaces and the generic extension type. Use the public TicketMetadataValue and TicketMetadata types from MajikTicket; do not use MajikTicket's EventMetadata alias.
4. Implement safe parsing from unknown: validate plain objects, field formats, nested values, supported byte/money values where accepted, prototypes/accessors/cycles, secret-bearing property names and reserved-key collisions. Use an explicit extension parser when custom application fields need stronger validation.
5. Implement detached pure conversions. Preserve valid custom display fields without converting them into signed claims.
6. Wire the pure conversion/parser functions into `MajikEvent` and implement the typed create input/result and factory aliases. Ensure create, createMajikEvent and createEvent use one factory implementation; run runtime and type-level tests; commit.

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
- Put core domain, ports, protocol, services and validation under src/core; put shared pure helpers under src/utils.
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
- `src/core/identity/event-identifiers.ts` imports/re-exports the canonical MajikTicket identity types. It must not create replacement brands for EventId, AuthorityId, AuthorityKeyId, SignerId or IssuerId.
- `src/core/domain/authority/**` owns the safe EventAuthority boundary. The MajikKey instance is private to EventAuthority and never appears in a public snapshot.
- Cross-event key-fingerprint uniqueness is an application/repository responsibility. Do not create an unused port or claim that one in-memory MajikEvent instance can enforce uniqueness across independently persisted events.
- `src/core/protocol/**` owns only the MajikEvent snapshot format and strict version dispatch. It must not reuse MJKTIX serialization or fall back to V1 for an unknown version.
- `src/core/services/**` coordinates domain behavior; `src/core/validation/**` owns runtime validation from `unknown`.
- `src/adapters/majik-ticket/**` is the only location that translates event-domain objects into MajikTicket contracts. Import only MajikTicket's public package root.
- `src/utils/**` is the single home for shared pure helpers. Do not add `src/core/utils` or protocol-specific copies of these helpers.
- Public API tests import from the package root, never from internal paths. Internal unit tests may import a subsystem barrel or its implementation file.
- Node-only persistence or redemption implementations, if ever required, belong in a future explicit `./node` subpath. They are not part of this portable-core plan.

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
- Test: test/adapters/majik-ticket/event-ticket-issuer.test.ts
- Test: test/adapters/majik-ticket/issuance-parity.test.ts
- Test: test/adapters/majik-ticket/authority-adapter.test.ts
- Test: test/adapters/majik-ticket/trust-adapter.test.ts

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

## Task 6: Event-domain V1 protocol handler and exact version dispatch

**Files**
- Create: src/core/protocol/v1/index.ts
- Create: src/core/protocol/v1/handler.ts
- Create: src/core/protocol/v1/snapshot.ts
- Create: src/core/protocol/v1/serialization.ts
- Create: src/core/domain/event/event-snapshot.ts
- Modify: src/core/domain/event/majik-event.ts
- Modify: src/core/protocol/registry.ts
- Modify: src/core/protocol/dispatcher.ts
- Test: test/protocol/v1/serialization.test.ts
- Test: test/protocol/version-dispatch.test.ts
- Modify: test/public-api/majik-event-orchestrator.test.ts

Steps:
1. Write failing tests for V1 round-trip, explicit format/version tuple, unknown future version, malformed descriptor, truncated input, duplicate fields and unsafe nested data.
2. Run tests and observe failures.
3. Implement only the event protocol V1 handler and exact registry/dispatcher selection. Select an explicit stable event-domain format identifier; do not reuse MJKTIX.
4. Reject unknown/malformed versions without fallback or inference. Do not add V2 placeholder code.
5. Keep event protocol serialization independent from MajikTicket protocol serialization, schemas and profile validation. Add `MajikEvent.serialize()` and static `MajikEvent.restore()`; serialize only encrypted MajikKeyJSON and restore the authority locked. Run tests and commit.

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

export type EventMetadata<TCustom extends EventMetadataExtension = Record<never, never>> =
  Readonly<
    EventMetadataRequiredFields
    & Partial<EventMetadataOptionalFields>
    & (Extract<keyof TCustom, ReservedEventMetadataKey> extends never ? TCustom : never)
  >;

export type EventTicketMetadata<TCustom extends EventMetadataExtension = Record<never, never>> =
  TicketMetadata<EventMetadata<TCustom>>;

export type EventMetadataExtensionParser<TCustom extends EventMetadataExtension> =
  (customFields: Readonly<Record<string, unknown>>) => TCustom;

export function eventMetadataToTicketMetadata<
  TCustom extends EventMetadataExtension,
>(
  metadata: EventMetadata<TCustom>,
): EventTicketMetadata<TCustom>;

export function parseEventMetadata<
  TCustom extends EventMetadataExtension = Record<never, never>,
>(
  input: unknown,
  extensionParser?: EventMetadataExtensionParser<TCustom>,
): EventMetadata<TCustom>;

export function eventMetadataFromTicketMetadata<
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
  readonly metadata?: EventMetadata<TCustom>;
};

export type EventTicketDraftInput<
  TCustom extends EventMetadataExtension = Record<never, never>,
> = TicketProfileDraftInput<"event-entry", EventTicketMetadata<TCustom>>;
~~~

The event itself supplies authorityId, eventId, scheduleRevisionAtIssue, current authorityContext reference and the event's primary metadata. The caller supplies the delegated issuerId, validity, usage, signing policy and ticket-specific attendance/access/party/seat/inclusion policy. When an optional metadata override is allowed, merge it only through a validated display-metadata operation; it must not override event identity, schedule claims or admission entitlements.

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

export const createEvent: typeof createMajikEvent;
~~~

createEvent is a quick alias of createMajikEvent, and both call MajikEvent.create. They are not separate creation implementations.


## Locked aggregate-root and authority public API

This section is authoritative for the public orchestration surface. It expands and supersedes the abbreviated `MajikEvent` facade sketch above; it does not introduce a second facade or a MajikEventManager.

### Aggregate-root responsibilities

`MajikEvent` represents exactly one event occurrence. It exposes immutable/read-only state, coordinates event-domain mutations, delegates authority operations to its safe `EventAuthority` component, and adapts the event into MajikTicket's existing `event-entry@1` profile.

The root must not expose `MajikKey`, `key`, `majikKey`, raw private-key accessors, a recovery phrase, a vault passphrase, or `MajikKeyDangerousJSON`. The `authority` property is the public `EventAuthority` component described below; that component privately owns the adopted MajikKey and exposes only the safe operations in this contract.

### Exact root class contract

~~~ts
export class MajikEvent<
  TCustom extends EventMetadataExtension = Record<never, never>,
> {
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
| `create(input)` | Allocate a new EventId and AuthorityId, create/adopt the requested dedicated MajikKey source, build the aggregate and return the generated recovery phrase exactly once only for `kind: "generate"`. No event is returned on partial/failed key creation. |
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

The root's `authority` property exposes this safe component, not the MajikKey instance:

~~~ts
export class EventAuthority {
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

These results are composed from MajikTicket's exported authority-record contracts; MajikEvent must not fork their schemas, signature transcripts, digests or canonical encoding. Bootstrap returns a trust anchor for out-of-band provisioning plus the signed trust bundle/checkpoint; it does not itself distribute or persist them. Delegation/revocation and rotation append a new signed manifest revision. A revoked delegation is removed from the next manifest; prior manifests remain immutable and available for historical ticket verification. All signing operations fail closed while locked. An issuer uses a separate signer identity, AuthorityKeyId and MajikKey account, and the authority manifest must carry a bounded explicit issuance delegation.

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
  readonly metadata?: EventMetadata<TCustom>;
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

export function createMajikEvent<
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
| `domain/event/event-snapshot.ts` | `MajikEventSnapshot<TCustom>`. It excludes all key material and adapter instances. |
| `domain/authority/majik-event-key-source.ts` | `MajikEventKeySource` (generate, mnemonic, instance, dangerous-json). |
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
| `domain/metadata/event-metadata.ts` | `EventMetadataRequiredFields`, `EventMetadataOptionalFields`, `EventMetadataExtension`, `ReservedEventMetadataKey`, `EventMetadata<TCustom>`, `EventMetadataExtensionParser<TCustom>`, `EventTicketMetadata<TCustom>`. |
| `domain/ticketing/event-ticket-issue-input.ts` | `EventTicketIssueInput<TCustom>`, `EventTicketDraftInput<TCustom>`. It imports and intersects the single `EventPartySizeInput` declaration from admission; do not redeclare it. |
| `domain/ticketing/event-ticket-metadata.ts` | Event-entry metadata projection aliases only; do not duplicate MajikTicket's profile schema. |
| `protocol/types.ts` | `EventProtocolDescriptor`, `EventProtocolHandler<TSnapshot>`, `EventProtocolRegistry`, `EventProtocolDispatcher`, `EventProtocolParseResult`. |
| `protocol/errors.ts` | `EventProtocolError`, `UnsupportedEventProtocolVersionError`, `InvalidEventProtocolError`. |
| `protocol/v1/snapshot.ts` | `EventProtocolSnapshotV1`, `MajikEventSerializedState`. Persisted state contains only encrypted MajikKeyJSON, never dangerous JSON. |
| `services/**` | Internal service classes and result helpers only; export only when a consumer-facing API is explicitly listed above. |
| `validation/**` | Internal parser/validator types remain private unless they are explicitly listed above. |

### Required external type imports (do not redeclare)

From `@majikah/majik-key`: `MajikKey`, `MajikKeyDangerousJSON`, `MajikKeyJSON`, `MnemonicLanguage` and the canonical `MajikKeyFingerprint` type.

From `@majikah/majik-ticket`: `MajikTicket`, `EventId`, `AuthorityId`, `AuthorityKeyId`, `SignerId`, `IssuerId`, `PendingTicket`, `TicketMetadata`, `TicketMetadataValue`, `TicketProfileDraftInput`, `EventTicketInclusion`, `EventAttendanceMode`, `EventAccess`, `EventImage`, `TicketValidityRequest`, `TicketUsagePolicy`, `TicketSigningPolicy`, `TicketHolderPolicy`, `TicketTransferPolicy`, `TicketSupersessionReference`, `AuthorityContextReference`, `AuthorityManifestPolicy`, `AuthorityIssuerDelegation`, `AuthorityKeyTransition`, `AuthorityTrustAnchor`, `AuthorityTrustBundle`, `AuthorityManifestCheckpoint`, `AuthoritySignerRosterSnapshot`, `SignedAuthorityManifest`, `SignedTicketStatusUpdate`, `SignedAuthorityContextUpdate`, `TicketAuthorityIdentity`, `TicketSignerIdentity`, `TicketTrustReference`, `AuthorityContextSnapshot`, `AuthorityContextResolution`, `AuthoritySignerRosterResolver`, `TicketStatusResolver`, `TrustResolver` and the documented eligibility/authority-record contracts.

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
- Task 4 defines EventMetadata, pure parsers/conversions, creation input/result, `MajikEvent.create()`, metadata conveniences and factory aliases.
- Task 5 defines ticketing input types, the two issuance surfaces, and EventAuthority bootstrap/delegation/revocation/key-rotation operations using MajikTicket public exports.
- Task 6 defines the V1 snapshot envelope, `serialize()` and `restore()`, with exact format/version selection and safe encrypted key persistence.
- Task 7 creates the public facade/root barrels, verifies every root method/type, generic type preservation, package-root imports and the whole event-use-case matrix.

