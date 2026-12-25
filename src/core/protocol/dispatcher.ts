import { InvalidEventProtocolError } from "./errors.js";
import {
  parseEventProtocolDescriptor,
  type EventProtocolParseResult,
  type EventProtocolRegistry,
} from "./types.js";

/**
 * Selects one exact event-domain protocol handler. It never falls back to a
 * different version or to the unrelated MJKTIX ticket protocol.
 */
export class EventProtocolDispatcher {
  /** Create a dispatcher backed by the host's event-protocol registry. */
  constructor(private readonly registry: EventProtocolRegistry) {}

  /** Validate the descriptor and parse bytes with its exact registered handler. */
  async parse(
    descriptorInput: unknown,
    input: Uint8Array | ArrayBuffer,
  ): Promise<EventProtocolParseResult> {
    const descriptor = parseEventProtocolDescriptor(descriptorInput);
    const handler = this.registry.resolve(descriptor);

    if (!handler) {
      throw new InvalidEventProtocolError(
        "No handler is registered for " +
          descriptor.format +
          " V" +
          descriptor.version +
          ".",
      );
    }

    const snapshot = await handler.parse(input);
    return Object.freeze({ descriptor, snapshot });
  }

  /** Validate the descriptor and serialize with its exact registered handler. */
  async serialize<TSnapshot>(
    descriptorInput: unknown,
    snapshot: TSnapshot,
  ): Promise<Uint8Array> {
    const descriptor = parseEventProtocolDescriptor(descriptorInput);
    const handler = this.registry.resolve(descriptor);

    if (!handler) {
      throw new InvalidEventProtocolError(
        "No handler is registered for " +
          descriptor.format +
          " V" +
          descriptor.version +
          ".",
      );
    }

    return handler.serialize(snapshot);
  }
}
