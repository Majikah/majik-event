import type {
  EventVenue as TicketEventVenue,
  TicketMetadata,
  TicketMetadataValue,
  TicketJsonValue,
} from "@majikah/majik-ticket";
import type { EventCategory } from "../event/event-category.js";
import type { EventImage } from "../content/event-image.js";
import type { MajikMoney } from "@thezelijah/majik-money";
import type { EventOrganizerMetadata } from "../content/event-organizer.js";

/** Required display information. A draft event does not need a schedule yet. */
export interface EventMetadataRequiredFields {
  readonly name: string;
}

/** Optional, unsigned, public-facing event display information. */
export interface EventMetadataOptionalFields {
  readonly category?: EventCategory;
  readonly startsAt?: string;
  readonly endsAt?: string;
  readonly timeZone?: string;
  readonly color?: string;
  readonly price?: MajikMoney;
  /** MajikTicket-compatible display venue; online is represented as the literal "online". */
  readonly venue?: TicketEventVenue;
  readonly image?: EventImage;
  readonly displayReference?: string;
  readonly websiteUrl?: string;
  readonly description?: string;
  readonly organizer?: EventOrganizerMetadata;
}

/** Application extension fields use MajikTicket's JSON-only event extension contract. */
export interface EventMetadataExtension {
  readonly [key: string]: TicketJsonValue;
}

/**
 * Fields owned by lifecycle, admission, payment, identity, and access-control
 * domains are not valid display metadata or custom extension keys.
 */
export type ReservedEventMetadataKey =
  | keyof EventMetadataRequiredFields
  | keyof EventMetadataOptionalFields
  | "metadataRefreshUrl"
  | "status"
  | "state"
  | "lifecycle"
  | "admission"
  | "access"
  | "payment"
  | "paymentStatus"
  | "ownership"
  | "owner"
  | "cancellation"
  | "cancelled"
  | "scheduleRevision"
  | "onlineAccess"
  | "joinUrl"
  | "meetingUrl"
  | "streamUrl";

/** A custom extension cannot shadow a built-in field. */
export type EventMetadataCustomFields<TCustom extends EventMetadataExtension> =
  Extract<keyof TCustom, ReservedEventMetadataKey> extends never
    ? TCustom
    : never;

export type EventMetadata<
  TCustom extends EventMetadataExtension = Record<never, never>,
> = Readonly<
  EventMetadataRequiredFields &
    Partial<EventMetadataOptionalFields> &
    EventMetadataCustomFields<TCustom>
>;

/**
 * Adds the index signatures required by MajikTicket's outer metadata contract
 * without widening the stricter domain-facing EventMetadata object.
 */
type TicketMetadataCompatibleObject<T extends object> = Readonly<
  T & Record<string, TicketMetadataValue>
>;

type TicketMetadataCompatibleValue<T> = T extends object
  ? TicketMetadataCompatibleObject<T>
  : T;

/**
 * The ticket projection is metadata-compatible at every object level.
 * Domain-facing organizer, venue, and image values retain their own types.
 */
type EventTicketMetadataFields<
  TCustom extends EventMetadataExtension,
> = Readonly<Record<string, TicketMetadataValue>> &
  Omit<EventMetadata<TCustom>, "venue" | "image" | "organizer"> & {
    readonly venue?: TicketMetadataCompatibleValue<
      NonNullable<EventMetadataOptionalFields["venue"]>
    >;
    readonly image?: TicketMetadataCompatibleValue<
      NonNullable<EventMetadataOptionalFields["image"]>
    >;
    readonly organizer?: TicketMetadataCompatibleObject<
      NonNullable<EventMetadataOptionalFields["organizer"]>
    >;
  };

export type EventTicketMetadata<
  TCustom extends EventMetadataExtension = Record<never, never>,
> = TicketMetadata<EventTicketMetadataFields<TCustom>>;

export type EventMetadataExtensionParser<
  TCustom extends EventMetadataExtension,
> = (customFields: Readonly<Record<string, unknown>>) => TCustom;
