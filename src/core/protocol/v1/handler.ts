import { EVENT_PROTOCOL_V1, type EventProtocolHandler } from "../types.js";
import type { EventProtocolV1Document } from "./snapshot.js";
import {
  parseEventProtocolV1Document,
  serializeEventProtocolV1,
} from "./serialization.js";
import type { EventMetadataExtension } from "../../domain/metadata/event-metadata.js";

/** MajikEvent's independent V1 snapshot handler. It does not process MJKTIX tickets. */
export const eventProtocolV1Handler: EventProtocolHandler<
  EventProtocolV1Document<EventMetadataExtension>
> = Object.freeze({
  descriptor: EVENT_PROTOCOL_V1,
  async parse(input: Uint8Array | ArrayBuffer) {
    return parseEventProtocolV1Document<EventMetadataExtension>(input);
  },
  async serialize(snapshot: EventProtocolV1Document<EventMetadataExtension>) {
    return serializeEventProtocolV1(snapshot);
  },
});
