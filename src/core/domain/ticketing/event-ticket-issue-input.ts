import type {
  EventAccess,
  EventAttendanceMode,
  EventTicketInclusion,
  IssuerId,
  TicketHolderPolicy,
  TicketSigningPolicy,
  TicketSupersessionReference,
  TicketTransferPolicy,
  TicketUsagePolicy,
  TicketValidityRequest,
  TicketProfileDraftInput,
} from "@majikah/majik-ticket";
import type { EventMetadataCustomFields, EventMetadataExtension } from "../metadata/event-metadata.js";
import type { EventPartySizeInput } from "../admission/event-party-size.js";
import type { EventTicketMetadata } from "../metadata/event-metadata.js";
import type { EventTicketMetadataOverride } from "./event-ticket-metadata.js";

/** Caller-controlled, signed ticket claims; event identity and schedule revision are event-owned. */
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

/** Exact low-level input accepted by MajikTicket.createEventDraft() and issueEvent(). */
export type EventTicketDraftInput<
  TCustom extends EventMetadataExtension = Record<never, never>,
> = TicketProfileDraftInput<"event-entry", EventTicketMetadata<TCustom>>;

/** Keep the custom display extension boundary visible to TypeScript callers. */
export type EventTicketMetadataExtensions<TCustom extends EventMetadataExtension> =
  EventMetadataCustomFields<TCustom>;
