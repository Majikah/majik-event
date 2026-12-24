import { MajikMoney } from "@thezelijah/majik-money";
import type { TicketMetadata } from "@majikah/majik-ticket";
import type {
  EventMetadata,
  EventMetadataExtension,
  EventMetadataExtensionParser,
  EventTicketMetadata,
} from "./event-metadata.js";
import { parseEventMetadata } from "./event-metadata-parser.js";

/** Convert event display metadata to a detached MajikTicket outer-metadata snapshot. */
export function eventMetadataToTicketMetadata<
  TCustom extends EventMetadataExtension = Record<never, never>,
>(metadata: EventMetadata<TCustom>): EventTicketMetadata<TCustom> {
  const parsed = parseEventMetadata<TCustom>(metadata);
  // MajikTicket 1.0.0 validates event-shaped display metadata as name + startsAt.
  // MajikEvent drafts may omit startsAt, but those snapshots cannot be attached to a ticket yet.
  if (parsed.startsAt === undefined) {
    throw new TypeError(
      "MajikTicket event ticket metadata requires startsAt; an unscheduled draft cannot be projected onto a ticket.",
    );
  }
  return cloneValue(parsed) as EventTicketMetadata<TCustom>;
}

/** Parse the MajikTicket outer metadata into MajikEvent's display-only metadata type. */
export function eventMetadataFromTicketMetadata<
  TCustom extends EventMetadataExtension = Record<never, never>,
>(
  metadata: TicketMetadata | EventTicketMetadata<TCustom>,
  extensionParser?: EventMetadataExtensionParser<TCustom>,
): EventMetadata<TCustom> {
  return parseEventMetadata<TCustom>(metadata, extensionParser);
}

function cloneValue(value: unknown): unknown {
  if (value === null || typeof value !== "object") return value;
  if (value instanceof MajikMoney)
    return Object.freeze(MajikMoney.parseFromJSON(value.toJSON()));
  if (value instanceof Uint8Array) return Uint8Array.from(value);
  if (Array.isArray(value)) return Object.freeze(value.map(cloneValue));
  const result: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    Object.defineProperty(result, key, {
      value: cloneValue(item),
      enumerable: true,
      configurable: false,
      writable: false,
    });
  }
  return Object.freeze(result);
}
