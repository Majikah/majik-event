import type { TicketMetadata } from "@majikah/majik-ticket";
import type {
  EventMetadata,
  EventMetadataCustomFields,
  EventMetadataExtension,
} from "../metadata/event-metadata.js";

/** Display-only metadata overrides accepted when creating one event ticket. */
export type EventTicketMetadataOverride<
  TCustom extends EventMetadataExtension = Record<never, never>,
> = Partial<Pick<
  EventMetadata<TCustom>,
  "color" | "price" | "image" | "displayReference" | "websiteUrl" | "description" | "organizer"
>> & Partial<EventMetadataCustomFields<TCustom>>;

/** Exact outer metadata shape accepted by MajikTicket for event-entry@1. */
export type EventTicketMetadataValue<
  TCustom extends EventMetadataExtension = Record<never, never>,
> = TicketMetadata<EventMetadata<TCustom>>;
