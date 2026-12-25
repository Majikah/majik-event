import type { MajikKeyJSON } from "@majikah/majik-key";
import type { AuthorityId, EventId } from "@majikah/majik-ticket";
import { EVENT_PROTOCOL_V1 } from "../protocol/types.js";
import {
  parseEventProtocolV1Document,
  serializeEventProtocolV1,
} from "../protocol/v1/serialization.js";
import type { EventProtocolV1Document } from "../protocol/v1/snapshot.js";
import { parseMajikEventSnapshot } from "../protocol/v1/state-parser.js";
import type {
  EventMetadataExtension,
  EventMetadataExtensionParser,
} from "../domain/metadata/event-metadata.js";
import type { EventCategory } from "../domain/event/event-category.js";
import type { EventStatus } from "../domain/event/event-status.js";
import type { EventVisibility } from "../domain/event/event-visibility.js";
import type { MajikEventSnapshot } from "../domain/event/event-snapshot.js";

/** Serialize a complete V1 protocol document into deterministic wire bytes. */
export function buildEventPayload<
  TCustom extends EventMetadataExtension,
>(document: EventProtocolV1Document<TCustom>): Uint8Array {
  return serializeEventProtocolV1(document);
}

/** Build a complete V1 envelope from a key-free event snapshot and encrypted MajikKey JSON. */
export function createEventPayload<
  TCustom extends EventMetadataExtension,
>(
  snapshot: MajikEventSnapshot<TCustom>,
  key: MajikKeyJSON,
): Uint8Array {
  return buildEventPayload({
    descriptor: EVENT_PROTOCOL_V1,
    snapshot,
    key,
  });
}

/**
 * Parse the V1 envelope and validate its key-free event snapshot. This does not
 * reconstruct or unlock a MajikKey and does not establish trust in authority
 * records embedded in the payload.
 */
function parseValidatedEventPayload<
  TCustom extends EventMetadataExtension = Record<never, never>,
>(
  input: Uint8Array | ArrayBuffer,
  extensionParser?: EventMetadataExtensionParser<TCustom>,
) {
  const document = parseEventProtocolV1Document<TCustom>(input);
  const parsed = parseMajikEventSnapshot<TCustom>(
    document.snapshot,
    extensionParser,
  );
  return { document, parsed };
}

/**
 * Parse and validate the V1 envelope and key-free event snapshot. This does not
 * reconstruct or unlock a MajikKey or establish trust in embedded authority records.
 */
export function parseEventPayload<
  TCustom extends EventMetadataExtension = Record<never, never>,
>(
  input: Uint8Array | ArrayBuffer,
  extensionParser?: EventMetadataExtensionParser<TCustom>,
): EventProtocolV1Document<TCustom> {
  return parseValidatedEventPayload(input, extensionParser).document;
}

export interface EventPayloadInspection {
  readonly format: "MAJIKEVENT";
  readonly version: 1;
  readonly byteLength: number;
  readonly eventId: EventId;
  readonly authorityId: AuthorityId;
  readonly authorityKeyFingerprint: string;
  readonly status: EventStatus;
  readonly category: EventCategory;
  readonly visibility: EventVisibility;
  readonly scheduleRevision?: number;
  readonly venueRevision?: number;
  readonly seatingRevision?: number;
}

/** Read validated, non-secret event identity and revision metadata from a payload. */
export function inspectEventPayload<
  TCustom extends EventMetadataExtension = Record<never, never>,
>(
  input: Uint8Array | ArrayBuffer,
  extensionParser?: EventMetadataExtensionParser<TCustom>,
): EventPayloadInspection {
  const { document, parsed } = parseValidatedEventPayload(
    input,
    extensionParser,
  );
  const { state, authority } = parsed;
  return Object.freeze({
    format: document.descriptor.format,
    version: document.descriptor.version,
    byteLength: input.byteLength,
    eventId: state.eventId,
    authorityId: state.authorityId,
    authorityKeyFingerprint: authority.identity.keyFingerprint,
    status: state.lifecycle.status,
    category: state.category ?? "other",
    visibility: state.visibility ?? "public",
    ...(state.schedule === undefined
      ? {}
      : { scheduleRevision: state.schedule.revision }),
    ...(state.venue === undefined ? {} : { venueRevision: state.venue.revision }),
    ...(state.seating === undefined
      ? {}
      : { seatingRevision: state.seating.revision }),
  });
}
