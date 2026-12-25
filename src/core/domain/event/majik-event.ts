import { MajikKey } from "@majikah/majik-key";
import type { MajikEventSnapshot } from "./event-snapshot.js";
import { restoreEventAuthority } from "../authority/event-authority.js";
import { createEventAuthorityContext } from "../../services/event-context-service.js";
import {
  createEventProtocolV1Dispatcher,
  readEventProtocolDescriptor,
  parseSafeMajikKeyJSON,
} from "../../protocol/v1/index.js";
import { EVENT_PROTOCOL_V1 } from "../../protocol/types.js";
import type { EventProtocolV1Document } from "../../protocol/v1/snapshot.js";
import { parseMajikEventSnapshot } from "../../protocol/v1/state-parser.js";
import {
  CryptoIdentifierProvider,
  MajikKeySigningProvider,
  UUIDv4Generator,
  parseAuthorityId,
  parseAuthorityKeyId,
  parseEventId,
  parseSignerId,
} from "@majikah/majik-ticket";
import type {
  MajikTicket,
  PendingTicket,
  TicketMetadata,
} from "@majikah/majik-ticket";
import type { AuthorityId, EventId } from "@majikah/majik-ticket";
import type {
  EventMetadata,
  EventMetadataExtension,
  EventMetadataExtensionParser,
  EventMetadataCustomFields,
  EventTicketMetadata,
} from "../metadata/event-metadata.js";
import type {
  EventTicketDraftInput,
  EventTicketIssueInput,
} from "../ticketing/event-ticket-issue-input.js";
import { toEventTicketDraftInput } from "../../../adapters/majik-ticket/event-ticket-mapper.js";
import { issueEventTicket } from "../../../adapters/majik-ticket/event-ticket-issuer.js";

import {
  eventMetadataFromTicketMetadata,
  eventMetadataToTicketMetadata,
} from "../metadata/event-metadata-conversions.js";
import { parseEventMetadata } from "../metadata/event-metadata-parser.js";
import type { MajikEventKeySource } from "../authority/majik-event-key-source.js";
import { createEventAuthority } from "../authority/event-authority.js";
import { parseMajikEventKeySource } from "../../validation/event-authority.js";
import { createInitialEventLifecycle } from "../../services/event-lifecycle-service.js";
import type { EventDetailsInput } from "./event-details.js";
import type { EventScheduleInput } from "../schedule/event-schedule.js";
import type { EventSeatingPlanInput } from "../seating/event-seating-plan.js";
import type { EventAdmissionInput } from "../admission/event-admission.js";
import type { EventBenefitInput } from "../benefits/event-benefit.js";
import type { EventAuthority } from "../authority/event-authority.js";
import type { EventLifecycle } from "./event-lifecycle.js";
import type {
  EventLifecycleCancellationInput,
  EventLifecycleCancellationResult,
  EventLifecycleTransitionInput,
  EventLifecycleTransitionRecord,
  EventMoveReference,
} from "./event-lifecycle-transition.js";
import type { EventDetails, EventDetailsUpdate } from "./event-details.js";
import type { EventCategory } from "./event-category.js";
import type { EventVisibility } from "./event-visibility.js";
import type { EventSchedule } from "../schedule/event-schedule.js";
import type {
  EventScheduleAmendmentInput,
  EventScheduleAmendmentResult,
} from "../schedule/schedule-amendment.js";
import type { EventVenue, EventVenueInput } from "../venue/event-venue.js";
import type { EventSeatingPlan } from "../seating/event-seating-plan.js";
import type { EventAdmission } from "../admission/event-admission.js";
import type { EventAdmissionAmendmentInput } from "../admission/event-admission-amendment.js";
import type { EventBenefit } from "../benefits/event-benefit.js";
import type {
  EventContent,
  EventContentInput,
  EventContentUpdate,
} from "../content/event-content.js";
import type { EventCapability } from "./event-capabilities.js";
import {
  parseEventDetails,
  updateEventDetails,
  parseEventCategory,
  parseEventVisibility,
} from "../../validation/event-details.js";
import { parseEventMetadataExtensions as parseMetadataExtensions } from "../metadata/event-metadata-parser.js";
import {
  requireDataObject,
  assertAllowedKeys,
  requiredValue,
  optionalValue,
} from "../../validation/event-domain-common.js";
import {
  parseEventVenue,
  nextEventVenue,
} from "../../validation/event-venue.js";
import { parseEventSeatingPlan } from "../../validation/event-seating.js";
import {
  parseEventAdmission,
  assertEventAdmissionCompatible,
} from "../../validation/event-admission.js";
import { parseEventBenefits } from "../../validation/event-benefits.js";
import {
  parseEventContent,
  mergeEventContent,
} from "../../validation/event-content.js";
import { parseEventAdmissionAmendmentInput } from "../../validation/event-admission-amendment.js";
import { parseEventScheduleAmendmentInput } from "../../validation/event-schedule.js";
import {
  createEventSchedule,
  amendEventSchedule,
} from "../../services/event-schedule-service.js";
import { validateEventAdmission } from "../../services/event-admission-service.js";
import { deriveEventCapabilities } from "./event-capabilities.js";
import {
  assertEventCanIssueTicket,
  transitionEventLifecycle,
} from "../../services/event-lifecycle-service.js";
/** @internal */
export interface MajikEventInternalState<
  TCustom extends EventMetadataExtension = Record<never, never>,
> {
  readonly eventId: EventId;
  readonly authorityId: AuthorityId;
  readonly lifecycle: EventLifecycle;
  readonly details: EventDetails;
  readonly category?: EventCategory;
  readonly visibility?: EventVisibility;
  readonly schedule?: EventSchedule;
  readonly venue?: EventVenue;
  readonly seating?: EventSeatingPlan;
  readonly admission?: EventAdmission;
  readonly benefits?: readonly EventBenefit[];
  readonly content?: EventContentInput;
  readonly metadataExtensions?: TCustom;
}
const MAJIKEVENT_CONSTRUCTION_TOKEN = Symbol("MajikEvent construction");

/** One event occurrence with composable schedule, venue, admission and content capabilities. */
export class MajikEvent<
  TCustom extends EventMetadataExtension = Record<never, never>,
> {
  readonly #eventId: EventId;
  readonly #authorityId: AuthorityId;
  readonly #authority: EventAuthority;
  #lifecycle: EventLifecycle;
  #details: EventDetails;
  #category: EventCategory;
  #visibility: EventVisibility;
  #schedule: EventSchedule | undefined;
  #venue: EventVenue | undefined;
  #seating: EventSeatingPlan | undefined;
  #admission: EventAdmission;
  #benefits: readonly EventBenefit[];
  #content: EventContent;
  readonly #metadataExtensions: TCustom;
  private constructor(
    state: MajikEventInternalState<TCustom>,
    authority: EventAuthority,
    constructionToken: typeof MAJIKEVENT_CONSTRUCTION_TOKEN,
  ) {
    if (constructionToken !== MAJIKEVENT_CONSTRUCTION_TOKEN) {
      throw new TypeError("MajikEvent instances must be created through the validated factory.");
    }
    this.#eventId = parseEventId(state.eventId);
    this.#authorityId = parseAuthorityId(state.authorityId);
    if (authority.authorityId !== this.#authorityId)
      throw new TypeError(
        "EventAuthority authorityId must match the event aggregate.",
      );
    this.#authority = authority;
    this.#lifecycle = cloneLifecycle(state.lifecycle);
    this.#details = parseEventDetails(state.details);
    this.#category = parseEventCategory(state.category ?? "other");
    this.#visibility = parseEventVisibility(state.visibility ?? "public");
    this.#schedule =
      state.schedule === undefined ? undefined : cloneSchedule(state.schedule);
    this.#venue =
      state.venue === undefined ? undefined : cloneVenue(state.venue);
    this.#seating =
      state.seating === undefined ? undefined : cloneSeating(state.seating);
    this.#admission = parseEventAdmission(state.admission ?? {});
    this.#benefits = parseEventBenefits(
      state.benefits ?? [],
      this.#admission.access,
    );
    this.#content = parseEventContent(state.content ?? {});
    this.#metadataExtensions = parseMetadataExtensions<TCustom>(
      state.metadataExtensions === undefined ? {} : state.metadataExtensions,
    );
    assertEventAdmissionCompatible(this.#admission, {
      ...(this.#schedule === undefined ? {} : { schedule: this.#schedule }),
      ...(this.#seating === undefined ? {} : { seating: this.#seating }),
    });
    Object.freeze(this);
  }
  /** Stable UUIDv4 identity of this event occurrence; it does not change on schedule or key rotation. */
  get eventId(): EventId {
    return this.#eventId;
  }
  /** Identifier of the cryptographic authority assigned to this event. */
  get authorityId(): AuthorityId {
    return this.#authorityId;
  }
  /** Event-owned authority used for signing, issuer delegation, and context publication. */
  get authority(): EventAuthority {
    return this.#authority;
  }
  /** Current lifecycle status, such as `draft`, `scheduled`, or `ongoing`. */
  get status() {
    return this.#lifecycle.status;
  }
  /** Detached lifecycle state and immutable transition history. */
  get lifecycle(): Readonly<EventLifecycle> {
    return cloneLifecycle(this.#lifecycle);
  }
  /** Validated event name and presentation details. */
  get details(): Readonly<EventDetails> {
    return this.#details;
  }
  /** Built-in or application-defined event category. */
  get category(): EventCategory {
    return this.#category;
  }
  /** Publication visibility configured for the event. */
  get visibility(): EventVisibility {
    return this.#visibility;
  }
  /** Detached schedule with its dates, sessions, and revision history, when configured. */
  get schedule(): Readonly<EventSchedule> | undefined {
    return this.#schedule === undefined
      ? undefined
      : cloneSchedule(this.#schedule);
  }
  /** Detached physical, online, or hybrid venue details, when configured. */
  get venue(): Readonly<EventVenue> | undefined {
    return this.#venue === undefined ? undefined : cloneVenue(this.#venue);
  }
  /** Detached seating plan and seat definitions, when configured. */
  get seating(): Readonly<EventSeatingPlan> | undefined {
    return this.#seating === undefined
      ? undefined
      : cloneSeating(this.#seating);
  }
  /** Admission rules, including attendance mode, party-size bounds, and access limits. */
  get admission(): Readonly<EventAdmission> {
    return cloneAdmission(this.#admission);
  }
  /** Validated inclusion entitlements configured for the event. */
  get benefits(): readonly EventBenefit[] {
    return parseEventBenefits(this.#benefits, this.#admission.access);
  }
  /** Public content such as organizers, hosts, sponsors, images, and links. */
  get content(): Readonly<EventContent> {
    return parseEventContent(this.#content);
  }
  /** Validated application-defined display metadata that does not grant authority. */
  get metadataExtensions(): Readonly<TCustom> {
    return parseMetadataExtensions<TCustom>(this.#metadataExtensions);
  }
  /** Detached, unsigned display metadata projected from the event's domain state. */
  get metadata(): Readonly<EventMetadata<TCustom>> {
    const base: Record<string, unknown> = {
      name: this.#details.name,
      category: this.#category,
      ...(this.#details.color === undefined
        ? {}
        : { color: this.#details.color }),
      ...(this.#details.displayReference === undefined
        ? {}
        : { displayReference: this.#details.displayReference }),
      ...(this.#details.websiteUrl === undefined
        ? {}
        : { websiteUrl: this.#details.websiteUrl }),
      ...(this.#details.description !== undefined &&
      this.#details.description.length <= 4096
        ? { description: this.#details.description }
        : this.#details.summary === undefined
          ? {}
          : { description: this.#details.summary }),
    };
    if (this.#schedule !== undefined) {
      const starts = [
        ...this.#schedule.dates.map((d) => d.startsAt),
        ...this.#schedule.sessions.map((session) => session.startsAt),
      ]
        .filter((v): v is string => v !== undefined)
        .map((v) => new Date(v).toISOString())
        .sort();
      const ends = [
        ...this.#schedule.dates.map((d) => d.endsAt),
        ...this.#schedule.sessions.map((session) => session.endsAt),
      ]
        .filter((v): v is string => v !== undefined)
        .map((v) => new Date(v).toISOString())
        .sort();
      base.timeZone = this.#schedule.timeZone;
      if (starts.length > 0) base.startsAt = starts[0];
      if (ends.length > 0) base.endsAt = ends[ends.length - 1];
    }
    const ticketVenue = projectTicketVenue(this.#venue);
    if (ticketVenue !== undefined) base.venue = ticketVenue;
    const image = this.#content.images.find(
      (item) => projectTicketImage(item) !== undefined,
    );
    if (image !== undefined) base.image = projectTicketImage(image);
    const organizer = this.#content.organizers[0];
    if (organizer !== undefined)
      base.organizer = {
        name: organizer.name,
        ...(organizer.websiteUrl === undefined
          ? {}
          : { websiteUrl: organizer.websiteUrl }),
      };
    const combined: Record<string, unknown> = {
      ...this.#metadataExtensions,
      ...base,
    };
    return parseEventMetadata<TCustom>(combined);
  }
  /** Convert the current display snapshot into detached MajikTicket metadata. */
  toTicketMetadata(): EventTicketMetadata<TCustom> {
    return eventMetadataToTicketMetadata<TCustom>(this.metadata);
  }
  /** Map caller ticket claims onto event-owned identity, schedule, and admission constraints. */
  toTicketDraftInput(
    input: EventTicketIssueInput<TCustom>,
  ): EventTicketDraftInput<TCustom> {
    return toEventTicketDraftInput(this, input);
  }
  /** Ask MajikTicket to begin issuance from this event's validated event-entry@1 draft. */
  issueTicket(
    ticket: MajikTicket,
    input: EventTicketIssueInput<TCustom>,
  ): Promise<PendingTicket> {
    return issueEventTicket(this, ticket, input);
  }
  /** Return a detached, key-free persistence snapshot of the complete event aggregate. */
  toSnapshot(): MajikEventSnapshot<TCustom> {
    return Object.freeze({
      eventId: this.#eventId,
      authorityId: this.#authorityId,
      lifecycle: this.lifecycle,
      details: this.details,
      category: this.#category,
      visibility: this.#visibility,
      ...(this.#schedule === undefined ? {} : { schedule: this.schedule! }),
      ...(this.#venue === undefined ? {} : { venue: this.venue! }),
      ...(this.#seating === undefined ? {} : { seating: this.seating! }),
      admission: this.admission,
      benefits: this.benefits,
      content: parseEventContent(this.content),
      metadataExtensions: parseMetadataExtensions<TCustom>(
        this.metadataExtensions,
      ),
      authority: this.#authority.toSnapshot(),
    });
  }
  /** Serialize the event and encrypted authority key into the MAJIKEVENT V1 envelope. */
  async serialize(): Promise<Uint8Array> {
    const document: EventProtocolV1Document<TCustom> = {
      descriptor: EVENT_PROTOCOL_V1,
      snapshot: this.toSnapshot(),
      key: this.#authority.toPersistenceKeyJSON(),
    };
    return createEventProtocolV1Dispatcher().serialize(
      EVENT_PROTOCOL_V1,
      document,
    );
  }
  /** Restore and validate a MAJIKEVENT envelope; the rehydrated authority is locked. */
  static async restore<
    TCustom extends EventMetadataExtension = Record<never, never>,
  >(
    serialized: Uint8Array | ArrayBuffer,
    extensionParser?: EventMetadataExtensionParser<TCustom>,
  ): Promise<MajikEvent<TCustom>> {
    const descriptor = readEventProtocolDescriptor(serialized);
    const parsed = await createEventProtocolV1Dispatcher().parse(
      descriptor,
      serialized,
    );
    const document = parsed.snapshot as EventProtocolV1Document<TCustom>;
    const restored = parseMajikEventSnapshot<TCustom>(
      document.snapshot,
      extensionParser,
    );
    let key: MajikKey;
    try {
      const safeKeyJson = parseSafeMajikKeyJSON(document.key);
      key = MajikKey.fromJSON(safeKeyJson);
    } catch {
      throw new TypeError(
        "Persisted MajikEvent authority key data is invalid or unsupported.",
      );
    }
    try {
      if (!key.isCoreComplete)
        throw new TypeError(
          "Persisted event authority key is missing required core keys.",
        );
      if (!key.isLocked) key.lock();
      if (!key.isLocked)
        throw new TypeError("Restored event authority key must be locked.");
      if (restored.authority.identity.keyFingerprint !== key.fingerprint) {
        throw new TypeError(
          "Persisted MajikKey fingerprint does not match the EventAuthority identity.",
        );
      }
      let eventRef: MajikEvent<TCustom> | undefined;
      const authority = restoreEventAuthority({
        key,
        snapshot: restored.authority,
        contextProvider: () => {
          if (eventRef === undefined)
            throw new Error(
              "MajikEvent is not initialized for restored authority context projection.",
            );
          return createEventAuthorityContext(eventRef);
        },
      });
      const event = MajikEvent.fromValidatedState(
        restored.state,
        authority,
        MAJIKEVENT_CONSTRUCTION_TOKEN,
      );
      eventRef = event;
      void event.metadata;
      return event;
    } catch (error) {
      key.lock();
      throw error;
    }
  }
  /** Derive supported event capabilities from the currently configured domain data. */
  get capabilities(): readonly EventCapability[] {
    return deriveEventCapabilities({
      ...(this.#schedule === undefined ? {} : { schedule: this.#schedule }),
      ...(this.#seating === undefined ? {} : { seating: this.#seating }),
      admission: this.#admission,
      benefits: this.#benefits,
    });
  }
  /** @internal Module-private factory bridge; callers must hold the construction token. */
  static fromValidatedState<TCustom extends EventMetadataExtension>(
    state: MajikEventInternalState<TCustom>,
    authority: EventAuthority,
    constructionToken: typeof MAJIKEVENT_CONSTRUCTION_TOKEN,
  ): MajikEvent<TCustom> {
    return new MajikEvent(state, authority, constructionToken);
  }
  /** Static convenience factory; equivalent to `createMajikEvent(input)`. */
  static create<TCustom extends EventMetadataExtension = Record<never, never>>(
    input: MajikEventCreateInput<TCustom>,
  ): Promise<MajikEventCreationResult<TCustom>> {
    return createMajikEvent(input);
  }
  /** Validate display metadata and any explicitly supported custom extensions. */
  static parseMetadata<
    TCustom extends EventMetadataExtension = Record<never, never>,
  >(
    input: unknown,
    extensionParser?: EventMetadataExtensionParser<TCustom>,
  ): EventMetadata<TCustom> {
    return parseEventMetadata<TCustom>(input, extensionParser);
  }
  /** Convert ticket metadata into a validated, detached event metadata value. */
  static fromTicketMetadata<
    TCustom extends EventMetadataExtension = Record<never, never>,
  >(
    metadata: TicketMetadata | EventTicketMetadata<TCustom>,
    extensionParser?: EventMetadataExtensionParser<TCustom>,
  ): EventMetadata<TCustom> {
    return eventMetadataFromTicketMetadata<TCustom>(metadata, extensionParser);
  }
  /** Apply a validated partial update to event name and presentation details. */
  updateDetails(input: EventDetailsUpdate): Readonly<EventDetails> {
    this.#details = updateEventDetails(this.#details, input);
    return this.#details;
  }
  /** Merge and validate public event content such as hosts, sponsors, and links. */
  updateContent(input: EventContentUpdate): Readonly<EventContent> {
    this.#content = mergeEventContent(this.#content, input);
    return this.content;
  }
  /**
   * Cancel this event and publish its cancelled state in the signed
   * MajikTicket authority-context chain. Ticket revocation is independent.
   *
   * The lifecycle is rolled back if context publication fails, so the
   * aggregate cannot expose a cancellation that was not successfully signed.
   */
  async cancelAndPublishContext(
    input: EventLifecycleCancellationInput,
  ): Promise<EventLifecycleCancellationResult> {
    const previousLifecycle = this.#lifecycle;
    const result = transitionEventLifecycle(previousLifecycle, {
      ...input,
      to: "cancelled",
    });
    this.#lifecycle = result.lifecycle;
    try {
      const publication = await this.#authority.publishContext();
      return Object.freeze({
        transition: result.transition,
        publication,
      });
    } catch (error) {
      this.#lifecycle = previousLifecycle;
      throw error;
    }
  }

  #assertMoveReferencesCurrentRevisions(
    move: EventMoveReference | undefined,
  ): void {
    if (move === undefined) return;
    if (move.kind === "schedule" || move.kind === "both") {
      if (
        this.#schedule === undefined ||
        move.scheduleRevision !== this.#schedule.revision ||
        this.#schedule.revision <= 1
      ) {
        throw new TypeError(
          "A moved event must reference the exact current replacement schedule revision.",
        );
      }
    }
    if (move.kind === "venue" || move.kind === "both") {
      if (
        this.#venue === undefined ||
        move.venueRevision !== this.#venue.revision ||
        this.#venue.revision <= 1
      ) {
        throw new TypeError(
          "A moved event must reference the exact current replacement venue revision.",
        );
      }
    }
  }

  /** Apply one allowed lifecycle transition and append its immutable history record. */
  transitionLifecycle(
    input: EventLifecycleTransitionInput,
  ): EventLifecycleTransitionRecord {
    const result = transitionEventLifecycle(this.#lifecycle, input);
    if (result.transition.to === "cancelled") {
      throw new TypeError(
        "Use cancelAndPublishContext() so cancellation is recorded in signed event authority context.",
      );
    }
    this.#assertMoveReferencesCurrentRevisions(result.transition.move);
    this.#lifecycle = result.lifecycle;
    return result.transition;
  }
  /** @internal Backward-compatible lifecycle transition name from Task 2. */
  applyLifecycleTransition(
    input: EventLifecycleTransitionInput,
  ): EventLifecycleTransitionRecord {
    return this.transitionLifecycle(input);
  }
  /** Replace or revise the schedule using optimistic `expectedRevision` checking. */
  amendSchedule(
    input: EventScheduleAmendmentInput,
  ): EventScheduleAmendmentResult {
    const parsed = parseEventScheduleAmendmentInput(input);
    let result: EventScheduleAmendmentResult;
    if (this.#schedule === undefined) {
      if (parsed.expectedRevision !== 0)
        throw new Error("The initial schedule must use expectedRevision 0.");
      const schedule = createEventSchedule(
        parsed.schedule,
        parsed.occurredAt,
        parsed.reason,
      );
      result = Object.freeze({ schedule, revision: schedule.history[0]! });
    } else result = amendEventSchedule(this.#schedule, parsed);
    this.#schedule = result.schedule;
    return Object.freeze({
      schedule: this.schedule!,
      revision: result.revision,
    });
  }
  /** Replace or revise venue details and return the detached new venue value. */
  amendVenue(input: EventVenueInput): Readonly<EventVenue> {
    this.#venue = nextEventVenue(this.#venue, input);
    return this.venue!;
  }
  /** Update admission, seating, and benefits as one compatibility-checked operation. */
  amendAdmission(input: EventAdmissionAmendmentInput): void {
    const parsed = parseEventAdmissionAmendmentInput(input),
      admission =
        parsed.admission === undefined
          ? this.#admission
          : parseEventAdmission(parsed.admission);
    const seating =
      parsed.seating === undefined
        ? this.#seating
        : parsed.seating === null
          ? undefined
          : parseEventSeatingPlan(
              parsed.seating,
              (this.#seating?.revision ?? 0) + 1,
            );
    const benefits = parseEventBenefits(
      parsed.benefits ?? this.#benefits,
      admission.access,
    );
    assertEventAdmissionCompatible(admission, {
      ...(this.#schedule === undefined ? {} : { schedule: this.#schedule }),
      ...(seating === undefined ? {} : { seating }),
    });
    this.#admission = admission;
    this.#seating = seating;
    this.#benefits = benefits;
  }
  /** @internal Ticket issuance guard shared by later issuance surfaces. */
  assertCanIssueTicket(): void {
    assertEventCanIssueTicket(this.#lifecycle);
    validateEventAdmission(this.#admission, {
      ...(this.#schedule === undefined ? {} : { schedule: this.#schedule }),
      ...(this.#seating === undefined ? {} : { seating: this.#seating }),
      ...(this.#venue === undefined ? {} : { venue: this.#venue }),
    });
  }
}
/** @internal
 * Test fixture bridge for constructing arbitrary validated domain state.
 * Excluded from generated declarations and package entry points.
 */
export function createMajikEventShell<
  TCustom extends EventMetadataExtension = Record<never, never>,
>(
  state: MajikEventInternalState<TCustom>,
  authority: EventAuthority,
): MajikEvent<TCustom> {
  return MajikEvent.fromValidatedState(
    state,
    authority,
    MAJIKEVENT_CONSTRUCTION_TOKEN,
  );
}

Object.freeze(MajikEvent.prototype);
Object.freeze(MajikEvent);

function cloneLifecycle(l: EventLifecycle): EventLifecycle {
  const history = Object.freeze(
    l.history.map((e) =>
      Object.freeze({
        ...e,
        actor: Object.freeze({ ...e.actor }),
        ...(e.move === undefined ? {} : { move: Object.freeze({ ...e.move }) }),
      }),
    ),
  );
  return Object.freeze({
    status: l.status,
    history,
    ...(l.pendingMove === undefined
      ? {}
      : { pendingMove: Object.freeze({ ...l.pendingMove }) }),
  });
}
function cloneSchedule(s: EventSchedule): EventSchedule {
  return Object.freeze({
    ...s,
    dates: Object.freeze(s.dates.map((d) => Object.freeze({ ...d }))),
    sessions: Object.freeze(s.sessions.map((x) => Object.freeze({ ...x }))),
    history: Object.freeze(s.history.map((r) => Object.freeze({ ...r }))),
  });
}
function cloneVenue(v: EventVenue): EventVenue {
  const { revision, ...input } = v;
  return parseEventVenue(input, revision);
}
function cloneSeating(s: EventSeatingPlan): EventSeatingPlan {
  return parseEventSeatingPlan(
    { mode: s.mode, seats: s.seats.map((x) => ({ ...x })) },
    s.revision,
  );
}
function cloneAdmission(a: EventAdmission): EventAdmission {
  return parseEventAdmission(a);
}

/** Complete event creation options, including the required dedicated key source and event details. */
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

/** Created aggregate plus a one-time recovery phrase when a new key was generated. */
export type MajikEventCreationResult<
  TCustom extends EventMetadataExtension = Record<never, never>,
> =
  | { readonly event: MajikEvent<TCustom>; readonly recoveryPhrase: string }
  | { readonly event: MajikEvent<TCustom>; readonly recoveryPhrase?: never };

/** Construct an event and its dedicated MajikKey-backed authority as one operation. */
export async function createMajikEvent<
  TCustom extends EventMetadataExtension = Record<never, never>,
>(
  input: MajikEventCreateInput<TCustom>,
): Promise<MajikEventCreationResult<TCustom>> {
  const source = requireDataObject(input, "MajikEvent create input");
  assertAllowedKeys(
    source,
    [
      "keySource",
      "details",
      "category",
      "visibility",
      "schedule",
      "venue",
      "seating",
      "admission",
      "benefits",
      "content",
      "metadataExtensions",
    ],
    "MajikEvent create input",
  );
  const keySource = parseMajikEventKeySource(
    requiredValue(source, "keySource"),
  );
  const details = parseEventDetails(requiredValue(source, "details"));
  const categoryValue = optionalValue(source, "category");
  const category = parseEventCategory(
    categoryValue === undefined ? "other" : categoryValue,
  );
  const visibilityValue = optionalValue(source, "visibility");
  const visibility = parseEventVisibility(
    visibilityValue === undefined ? "public" : visibilityValue,
  );
  const scheduleInput = optionalValue(source, "schedule");
  const schedule =
    scheduleInput === undefined
      ? undefined
      : createEventSchedule(scheduleInput as EventScheduleInput);
  const venueInput = optionalValue(source, "venue");
  const venue =
    venueInput === undefined ? undefined : parseEventVenue(venueInput);
  const seatingInput = optionalValue(source, "seating");
  const seating =
    seatingInput === undefined
      ? undefined
      : parseEventSeatingPlan(seatingInput);
  const admissionInput = optionalValue(source, "admission");
  const admission = parseEventAdmission(
    admissionInput === undefined ? {} : admissionInput,
  );
  const benefitInput = optionalValue(source, "benefits");
  const benefits = parseEventBenefits(
    benefitInput === undefined ? [] : benefitInput,
    admission.access,
  );
  const contentInput = optionalValue(source, "content");
  const content = parseEventContent(
    contentInput === undefined ? {} : contentInput,
  );
  const extensionInput = optionalValue(source, "metadataExtensions");
  const metadataExtensions = parseMetadataExtensions<TCustom>(
    extensionInput === undefined ? {} : extensionInput,
  );
  assertEventAdmissionCompatible(admission, {
    ...(schedule === undefined ? {} : { schedule }),
    ...(seating === undefined ? {} : { seating }),
  });

  let key: MajikKey | undefined;
  let recoveryPhrase: string | undefined;
  try {
    try {
      switch (keySource.kind) {
        case "generate": {
          recoveryPhrase = await MajikKey.generateMnemonic(
            256,
            keySource.mnemonicLanguage ?? "en",
          );
          key = await MajikKey.create(
            recoveryPhrase,
            keySource.vaultPassphrase,
            keySource.label,
            { mnemonicLanguage: keySource.mnemonicLanguage ?? "en" },
          );
          break;
        }
        case "mnemonic": {
          key = await MajikKey.create(
            keySource.mnemonic,
            keySource.vaultPassphrase,
            keySource.label,
            { mnemonicLanguage: keySource.mnemonicLanguage ?? "en" },
          );
          break;
        }
        case "instance":
          key = keySource.key;
          break;
        case "dangerous-json":
          key = MajikKey.fromDangerousJSON(keySource.json);
          break;
      }
    } catch {
      // Never rethrow dependency errors that could include imported key material.
      throw new TypeError(
        "MajikEvent could not initialize the key source. Verify the mnemonic checksum, supported language, vault passphrase policy, or dangerous key data.",
      );
    }
    if (!(key instanceof MajikKey) || !key.isUnlocked || !key.isCoreComplete) {
      throw new TypeError(
        "MajikEvent creation requires an unlocked, core-complete MajikKey.",
      );
    }
    const identifiers = new UUIDv4Generator();
    const eventId = new CryptoIdentifierProvider().createEventId();
    const authorityId = parseAuthorityId(identifiers.generate());
    const signerId = parseSignerId(identifiers.generate());
    const authorityKeyId = parseAuthorityKeyId(identifiers.generate());
    const signerProvider = new MajikKeySigningProvider({
      signers: [
        {
          signerId,
          keyId: authorityKeyId,
          role: "authority",
          key,
          principalId: authorityId,
        },
      ],
      authorities: [{ authorityId, signerId }],
    });
    const signer = await signerProvider.resolveSigner(signerId);
    const publicIdentity = await signerProvider.resolveAuthority(authorityId);
    if (signer === undefined || publicIdentity === undefined)
      throw new Error("MajikKey authority identity could not be resolved.");
    let eventRef: MajikEvent<TCustom> | undefined;
    const authority = createEventAuthority({
      key,
      identity: {
        authorityId,
        signerId,
        authorityKeyId,
        keyFingerprint: key.fingerprint,
        signer,
        publicIdentity,
      },
      contextProvider: () => {
        if (eventRef === undefined)
          throw new Error(
            "MajikEvent is not initialized for authority context projection.",
          );
        return createEventAuthorityContext(eventRef);
      },
    });
    const event = MajikEvent.fromValidatedState<TCustom>(
      {
        eventId,
        authorityId,
        lifecycle: createInitialEventLifecycle(),
        details,
        category,
        visibility,
        ...(schedule === undefined ? {} : { schedule }),
        ...(venue === undefined ? {} : { venue }),
        ...(seating === undefined ? {} : { seating }),
        admission,
        benefits,
        content,
        metadataExtensions,
      },
      authority,
      MAJIKEVENT_CONSTRUCTION_TOKEN,
    );
    eventRef = event;
    // Validate the complete public projection before returning an aggregate or its recovery phrase.
    void event.metadata;
    return recoveryPhrase === undefined
      ? Object.freeze({ event })
      : Object.freeze({ event, recoveryPhrase });
  } catch (error) {
    key?.lock();
    throw error;
  }
}

/** Convenience alias; exactly the same factory implementation. */
export const createEvent: typeof createMajikEvent = createMajikEvent;

function projectTicketVenue(
  venue: EventVenue | undefined,
): "online" | Readonly<Record<string, unknown>> | undefined {
  if (venue === undefined) return undefined;
  if (venue.type === "online") return "online";
  const address = venue.type === "physical" ? venue.address : venue.physical;
  return Object.freeze({
    name: venue.name,
    ...(address.street === undefined ? {} : { street: address.street }),
    ...(address.area === undefined ? {} : { area: address.area }),
    city: address.city,
    ...(address.region === undefined ? {} : { state: address.region }),
    ...(address.postalCode === undefined
      ? {}
      : { postalCode: address.postalCode }),
    country: address.country,
    ...(address.countryCode === undefined
      ? {}
      : { countryCode: address.countryCode }),
    ...(address.latitude === undefined
      ? {}
      : { latitude: address.latitude, longitude: address.longitude }),
  });
}

function projectTicketImage(
  image: import("../content/event-image.js").EventImage,
): import("../content/event-image.js").EventImage | undefined {
  try {
    return parseEventMetadata({ name: "Event image projection", image }).image;
  } catch {
    return undefined;
  }
}
