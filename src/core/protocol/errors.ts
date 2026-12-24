export class InvalidEventProtocolError extends TypeError {
  readonly code = "ERR_INVALID_EVENT_PROTOCOL" as const;

  constructor(message: string) {
    super(message);
    this.name = "InvalidEventProtocolError";
  }
}

export class UnsupportedEventProtocolVersionError extends Error {
  readonly code = "ERR_UNSUPPORTED_EVENT_PROTOCOL_VERSION" as const;

  constructor(
    readonly format: "MAJIKEVENT",
    readonly version: number,
  ) {
    super("Unsupported " + format + " protocol version: " + version + ".");
    this.name = "UnsupportedEventProtocolVersionError";
  }
}
