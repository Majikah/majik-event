/** Error raised when an event protocol descriptor or handler is malformed. */
export class InvalidEventProtocolError extends TypeError {
  readonly code = "ERR_INVALID_EVENT_PROTOCOL" as const;

  /** Create a protocol validation error with a safe diagnostic message. */
  constructor(message: string) {
    super(message);
    this.name = "InvalidEventProtocolError";
  }
}

/** Error raised when a recognized event format uses an unsupported protocol version. */
export class UnsupportedEventProtocolVersionError extends Error {
  readonly code = "ERR_UNSUPPORTED_EVENT_PROTOCOL_VERSION" as const;

  /** Identify the unsupported format/version pair. */
  constructor(
    readonly format: "MAJIKEVENT",
    readonly version: number,
  ) {
    super("Unsupported " + format + " protocol version: " + version + ".");
    this.name = "UnsupportedEventProtocolVersionError";
  }
}
