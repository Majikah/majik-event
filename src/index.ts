/**
 * MajikEvent package root.
 *
 * The root exposes the domain facade, protocol contracts, and portable
 * repository port. Node filesystem storage is intentionally available only
 * from the explicit "@majikah/majik-event/node" entry point.
 */
export * from "./majik-event.js";

export {
  InvalidEventProtocolError,
  UnsupportedEventProtocolVersionError,
} from "./core/protocol/errors.js";
export { EventProtocolDispatcher } from "./core/protocol/dispatcher.js";
export { InMemoryEventProtocolRegistry } from "./core/protocol/registry.js";
export {
  EVENT_PROTOCOL_FORMAT,
  EVENT_PROTOCOL_V1,
  parseEventProtocolDescriptor,
} from "./core/protocol/types.js";
export type {
  EventProtocolDescriptor,
  EventProtocolHandler,
  EventProtocolParseResult,
  EventProtocolRegistry,
  RegisteredEventProtocolHandler,
} from "./core/protocol/types.js";
export type { EventProtocolV1Document } from "./core/protocol/v1/snapshot.js";

export { EventRepositoryConflictError } from "./core/ports/event-repository.js";
export type {
  EventRepository,
  EventRepositoryRecord,
} from "./core/ports/event-repository.js";
