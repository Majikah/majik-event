import {
  InvalidEventProtocolError,
  UnsupportedEventProtocolVersionError,
} from "./errors.js";
import { getOwnDataProperty, isPlainObject } from "../utils/objects.js";

/** Canonical format identifier used by the MajikEvent event envelope. */
export const EVENT_PROTOCOL_FORMAT = "MAJIKEVENT" as const;

/** Versioned descriptor identifying event protocol. */
export interface EventProtocolDescriptor {
  /** Canonical MAJIKEVENT format discriminator. */
  readonly format: typeof EVENT_PROTOCOL_FORMAT;
  /** Exact supported protocol version. */
  readonly version: 1;
}

/** Supported MAJIKEVENT V1 descriptor; unknown versions fail closed. */
export const EVENT_PROTOCOL_V1: EventProtocolDescriptor = Object.freeze({
  format: EVENT_PROTOCOL_FORMAT,
  version: 1,
});

/** Public interface describing event protocol handler in the MajikEvent SDK. */
export interface EventProtocolHandler<TSnapshot> {
  readonly descriptor: EventProtocolDescriptor;
  /** Decode bytes for this exact descriptor into the handler's snapshot type. */
  parse(input: Uint8Array | ArrayBuffer): Promise<TSnapshot>;
  /** Encode a snapshot using this exact protocol descriptor. */
  serialize(snapshot: TSnapshot): Promise<Uint8Array>;
}

/** Public interface describing event protocol parse result in the MajikEvent SDK. */
export interface EventProtocolParseResult<TSnapshot = unknown> {
  readonly descriptor: EventProtocolDescriptor;
  readonly snapshot: TSnapshot;
}

/** Public interface describing registered event protocol handler in the MajikEvent SDK. */
export interface RegisteredEventProtocolHandler {
  readonly descriptor: EventProtocolDescriptor;
  /** Parse a validated byte payload through the registered handler. */
  /** Parse bytes with the registered protocol implementation. */
  parse(input: Uint8Array | ArrayBuffer): Promise<unknown>;
  /** Serialize a snapshot after the registry boundary has selected this handler. */
  /** Serialize a protocol snapshot to its canonical byte representation. */
  serialize(snapshot: unknown): Promise<Uint8Array>;
}

/** Public interface describing event protocol registry in the MajikEvent SDK. */
export interface EventProtocolRegistry {
  /** Register one exact supported format/version handler; duplicate descriptors are rejected. */
  register<TSnapshot>(handler: EventProtocolHandler<TSnapshot>): void;
  /** Find the registered handler for this exact format and version. */
  resolve(
    descriptor: EventProtocolDescriptor,
  ): RegisteredEventProtocolHandler | undefined;
}

/**
 * Validates untrusted protocol descriptor input and returns the canonical V1
 * descriptor. Unknown MAJIKEVENT versions are rejected instead of downgraded.
 */
export function parseEventProtocolDescriptor(
  value: unknown,
): EventProtocolDescriptor {
  if (!isPlainObject(value)) {
    throw new InvalidEventProtocolError(
      "Protocol descriptor must be a plain object.",
    );
  }

  let keys: PropertyKey[];
  try {
    keys = Reflect.ownKeys(value);
  } catch {
    throw new InvalidEventProtocolError(
      "Protocol descriptor could not be inspected safely.",
    );
  }

  if (
    keys.length !== 2 ||
    !keys.includes("format") ||
    !keys.includes("version")
  ) {
    throw new InvalidEventProtocolError(
      "Protocol descriptor must contain only format and version.",
    );
  }

  const formatProperty = getOwnDataProperty(value, "format");
  const versionProperty = getOwnDataProperty(value, "version");

  if (
    formatProperty.kind !== "data" ||
    versionProperty.kind !== "data" ||
    !formatProperty.enumerable ||
    !versionProperty.enumerable
  ) {
    throw new InvalidEventProtocolError(
      "Protocol descriptor properties must be own enumerable data properties.",
    );
  }

  if (formatProperty.value !== EVENT_PROTOCOL_FORMAT) {
    throw new InvalidEventProtocolError(
      "Protocol descriptor format is not MAJIKEVENT.",
    );
  }

  const version = versionProperty.value;
  if (
    typeof version !== "number" ||
    !Number.isSafeInteger(version) ||
    version < 1
  ) {
    throw new InvalidEventProtocolError(
      "Protocol descriptor version must be a positive safe integer.",
    );
  }

  if (version !== EVENT_PROTOCOL_V1.version) {
    throw new UnsupportedEventProtocolVersionError(
      EVENT_PROTOCOL_FORMAT,
      version,
    );
  }

  return EVENT_PROTOCOL_V1;
}
