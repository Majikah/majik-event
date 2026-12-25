import {
  EVENT_PROTOCOL_FORMAT,
  EVENT_PROTOCOL_V1,
  parseEventProtocolDescriptor,
  type EventProtocolHandler,
  type EventProtocolRegistry,
  type RegisteredEventProtocolHandler,
} from "./types.js";
import { InvalidEventProtocolError } from "./errors.js";

function descriptorKey(format: string, version: number): string {
  return format + ":" + String(version);
}

/**
 * In-memory registry for the handlers supported by this MajikEvent instance.
 * The registry stores erased snapshot handlers behind an explicit unknown
 * boundary; individual handlers retain their concrete snapshot type.
 */
export class InMemoryEventProtocolRegistry implements EventProtocolRegistry {
  readonly #handlers = new Map<string, RegisteredEventProtocolHandler>();

  /** Register a unique MAJIKEVENT V1 handler after validating its descriptor and methods. */
  register<TSnapshot>(handler: EventProtocolHandler<TSnapshot>): void {
    if (typeof handler !== "object" || handler === null) {
      throw new InvalidEventProtocolError(
        "Protocol handler must be an object.",
      );
    }

    const descriptor = parseEventProtocolDescriptor(handler.descriptor);
    if (
      descriptor.format !== EVENT_PROTOCOL_FORMAT ||
      descriptor.version !== EVENT_PROTOCOL_V1.version
    ) {
      throw new InvalidEventProtocolError(
        "Only the exact MAJIKEVENT V1 descriptor can be registered.",
      );
    }

    if (
      typeof handler.parse !== "function" ||
      typeof handler.serialize !== "function"
    ) {
      throw new InvalidEventProtocolError(
        "Protocol handler must implement parse() and serialize().",
      );
    }

    const key = descriptorKey(descriptor.format, descriptor.version);
    if (this.#handlers.has(key)) {
      throw new InvalidEventProtocolError(
        "A handler is already registered for " + key + ".",
      );
    }

    const registered: RegisteredEventProtocolHandler = Object.freeze({
      descriptor,
      parse: (input: Uint8Array | ArrayBuffer) => handler.parse(input),
      serialize: (snapshot: unknown) =>
        handler.serialize(snapshot as TSnapshot),
    });

    this.#handlers.set(key, registered);
  }

  /** Return the exact registered handler for a canonical descriptor, if present. */
  resolve(
    descriptor: Parameters<EventProtocolRegistry["resolve"]>[0],
  ): RegisteredEventProtocolHandler | undefined {
    return this.#handlers.get(
      descriptorKey(descriptor.format, descriptor.version),
    );
  }
}
