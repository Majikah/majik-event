import {
  InvalidEventProtocolError,
  UnsupportedEventProtocolVersionError,
} from "./errors.js";
import { getOwnDataProperty, isPlainObject } from "../../utils/objects.js";

export const EVENT_PROTOCOL_FORMAT = "MAJIKEVENT" as const;

export interface EventProtocolDescriptor {
  readonly format: typeof EVENT_PROTOCOL_FORMAT;
  readonly version: 1;
}

export const EVENT_PROTOCOL_V1: EventProtocolDescriptor = Object.freeze({
  format: EVENT_PROTOCOL_FORMAT,
  version: 1,
});

export interface EventProtocolHandler<TSnapshot> {
  readonly descriptor: EventProtocolDescriptor;
  parse(input: Uint8Array | ArrayBuffer): Promise<TSnapshot>;
  serialize(snapshot: TSnapshot): Promise<Uint8Array>;
}

export interface EventProtocolParseResult<TSnapshot = unknown> {
  readonly descriptor: EventProtocolDescriptor;
  readonly snapshot: TSnapshot;
}

export interface RegisteredEventProtocolHandler {
  readonly descriptor: EventProtocolDescriptor;
  parse(input: Uint8Array | ArrayBuffer): Promise<unknown>;
  serialize(snapshot: unknown): Promise<Uint8Array>;
}

export interface EventProtocolRegistry {
  register<TSnapshot>(handler: EventProtocolHandler<TSnapshot>): void;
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
