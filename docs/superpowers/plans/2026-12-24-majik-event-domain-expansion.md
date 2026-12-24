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

~~~text
src/
  index.ts
  majik-event.ts
  core/
    index.ts
    domain/
      event/
      authority/
      schedule/
      venue/
      seating/
      benefits/
      metadata/
      identity/
    ports/
    protocol/
      types.ts
      registry.ts
      dispatcher.ts
      v1/
    services/
    validation/
  adapters/
    majik-ticket/
  utils/
    index.ts
    json.ts
    objects.ts
    timestamps.ts
~~~

Keep platform-specific adapters outside the portable core. Do not create a duplicate src/core/utils tree: src/utils is the single home for shared pure helpers; protocol-specific codecs remain under src/core/protocol. Follow MajikTicket's subsystem-barrel pattern.

## Task 1: Public package foundation, protocol contracts and root facade

**Files**
- Modify: package.json
- Create: src/index.ts
- Create: src/majik-event.ts
- Create: src/core/index.ts
- Create: src/core/protocol/types.ts
- Create: src/core/protocol/registry.ts
- Create: src/core/protocol/dispatcher.ts
- Create: src/core/protocol/index.ts
- Create: src/utils/index.ts
- Test: test/public-api/root-exports.test.ts
- Test: test/protocol/dispatcher.test.ts

**Interfaces**
- Produces EventProtocolDescriptor, EventProtocolHandler, EventProtocolRegistry and EventProtocolDispatcher.
- Produces MajikEvent public facade, static create, createMajikEvent and createEvent quick alias.
- Event protocol descriptor identifies an explicit format and version. Select the final format identifier during implementation based on the event snapshot contract; do not reuse MJKTIX.

Steps:
1. Write failing tests for intended root imports and strict protocol dispatch. Unknown versions must return a typed unsupported-version result and must not be retried through V1.
2. Run the tests and observe failure.
3. Implement the facade, aliases and protocol contracts. createEvent and createMajikEvent must call the same factory implementation; aliases must not fork behavior.
4. Add only the initial V1 handler registration. Do not create a speculative V2 handler.
5. Verify package dependency and root/subpath export configuration against the actual MajikTicket version selected.
6. Run targeted tests and typecheck; commit the task.

## Task 2: Generic EventMetadata and pure TicketMetadata conversions

**Files**
- Create: src/core/domain/metadata/event-metadata.ts
- Create: src/core/domain/metadata/index.ts
- Create: src/core/domain/metadata/conversions.ts
- Create: src/core/validation/event-metadata.ts
- Test: test/domain/event-metadata.test.ts
- Test: test/domain/event-metadata-types.test.ts

**Interfaces**
- EventMetadataRequiredFields has required name.
- EventMetadataOptionalFields includes optional category, startsAt, endsAt, timeZone, color, price, venue, image, displayReference, websiteUrl, description and public organizer display fields.
- EventMetadataExtension is a readonly custom-field record whose values conform to MajikTicket's exported TicketMetadataValue.
- EventMetadata<TCustom> is readonly composition of required fields, optional fields and caller-typed custom fields. Custom keys cannot shadow reserved built-in keys.
- Export eventMetadataToTicketMetadata(metadata), parseEventMetadata(input: unknown, extensionParser?), and eventMetadataFromTicketMetadata(metadata, extensionParser?).

Steps:
1. Write failing tests for required name, unscheduled draft metadata without startsAt, optional fields, custom field round-tripping, reserved-key collision and TicketMetadata compatibility.
2. Run the tests and observe failure.
3. Implement explicit required/optional interfaces and the generic extension type. Use the public TicketMetadataValue and TicketMetadata types from MajikTicket; do not use MajikTicket's EventMetadata alias.
4. Implement safe parsing from unknown: validate plain objects, field formats, nested values, supported byte/money values where accepted, prototypes/accessors/cycles, secret-bearing property names and reserved-key collisions. Use an explicit extension parser when custom application fields need stronger validation.
5. Implement detached pure conversions. Preserve valid custom display fields without converting them into signed claims.
6. Add event instance toTicketMetadata() and static parseMetadata()/fromTicketMetadata() tests when the aggregate is available; run runtime and type-level tests; commit.

## Task 3: Explicit lifecycle state machine and append-only history

**Files**
- Create: src/core/domain/event/event-status.ts
- Create: src/core/domain/event/event-lifecycle.ts
- Create: src/core/domain/event/event-lifecycle-transition.ts
- Create: src/core/validation/event-lifecycle.ts
- Test: test/domain/event-lifecycle.test.ts

**Interface**
EventStatus is exactly draft | scheduled | ongoing | postponed | moved | cancelled | completed.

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

## Task 4: Event categories and composable schedule, seating, party and benefit capabilities

**Files**
- Modify: src/core/domain/event/event-category.ts
- Create: src/core/domain/event/event-capabilities.ts
- Modify: src/core/domain/schedule/event-schedule.ts
- Modify: src/core/domain/schedule/event-session.ts
- Create: src/core/domain/seating/event-seating-plan.ts
- Create: src/core/domain/seating/seat-assignment.ts
- Create: src/core/domain/benefits/event-benefit.ts
- Create: src/core/validation/event-entitlements.ts
- Test: test/domain/event-formats.test.ts
- Test: test/domain/event-seating.test.ts
- Test: test/domain/event-benefits.test.ts

**Interfaces**
- Built-in EventCategory values: concert, theater, movie-house, club, seminar, contest, conference, festival, workshop, meetup and other. Custom categories use a validated namespaced identifier.
- EventPartySizeInput is a discriminated union accepting either total partySize or additionalGuests, never both.
- EventSeatAssignment is a stable event-owned seat reference; it does not reserve inventory.
- EventBenefit is a typed benefit/inclusion definition that can be projected to MajikTicket's public EventTicketInclusion.
- Event capabilities are composable and are not selected or excluded by the category.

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

## Task 5: MajikTicket mapper and both high-level/low-level issuance surfaces

**Files**
- Create: src/adapters/majik-ticket/event-ticket-mapper.ts
- Create: src/adapters/majik-ticket/event-ticket-issuer.ts
- Create: src/adapters/majik-ticket/index.ts
- Modify: src/core/domain/event/majik-event.ts
- Modify: src/majik-event.ts
- Test: test/adapters/majik-ticket/event-ticket-mapper.test.ts
- Test: test/adapters/majik-ticket/event-ticket-issuer.test.ts
- Test: test/adapters/majik-ticket/issuance-parity.test.ts

**Interfaces**
- EventTicketIssueInput<TCustom> is the event-specific request type.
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
- Create: src/core/protocol/v1/handler.ts
- Create: src/core/protocol/v1/serialization.ts
- Create: src/core/protocol/v1/index.ts
- Modify: src/core/protocol/registry.ts
- Modify: src/core/protocol/dispatcher.ts
- Test: test/protocol/v1/serialization.test.ts
- Test: test/protocol/version-dispatch.test.ts

Steps:
1. Write failing tests for V1 round-trip, explicit format/version tuple, unknown future version, malformed descriptor, truncated input, duplicate fields and unsafe nested data.
2. Run tests and observe failures.
3. Implement only the event protocol V1 handler and exact registry/dispatcher selection. Select an explicit stable event-domain format identifier; do not reuse MJKTIX.
4. Reject unknown/malformed versions without fallback or inference. Do not add V2 placeholder code.
5. Keep event protocol serialization independent from MajikTicket protocol serialization, schemas and profile validation. Run tests and commit.

## Task 7: Public API, package exports, examples and cross-boundary verification

**Files**
- Modify: src/index.ts
- Modify: src/majik-event.ts
- Modify: package.json
- Modify: README.md
- Create: API_REFERENCE.md
- Test: test/public-api/root-exports.test.ts
- Test: test/public-api/metadata-conversions.test.ts
- Test: test/public-api/factory-aliases.test.ts
- Test: test/public-api/ticket-input-compatibility.test.ts
- Test: test/integration/event-use-case-matrix.test.ts

Steps:
1. Write failing root-import and type-level tests for MajikEvent, createMajikEvent, createEvent, EventMetadata, conversion functions, protocol types and typed ticket projection.
2. Run tests and observe missing/incorrect exports.
3. Expose deliberate public APIs via src/majik-event.ts and src/index.ts. Ensure static create, createMajikEvent and createEvent share one implementation. Do not export internal implementation helpers accidentally.
4. Document both issuance surfaces and all event scenario examples; distinguish PendingTicket from finalization.
5. Verify that MajikEvent imports only MajikTicket root public exports and that MajikTicket contains no MajikEvent dependency.
6. Run npm run typecheck, npm test, npm run build and npm run test:package. Run npm run test:integration for cross-package integration. Record exact command results; do not claim unrun checks.
7. Review strict TS options including noImplicitAny and exactOptionalPropertyTypes, then commit.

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

export interface EventTicketIssueInput<
  TCustom extends EventMetadataExtension = Record<never, never>,
> extends EventPartySizeInput {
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
}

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
