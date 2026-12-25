import type { EventId } from "@majikah/majik-ticket";
import type { MajikKeyFingerprint } from "@majikah/majik-key";

/**
 * Persistence record for one serialized MajikEvent. The byte payload contains
 * the MAJIKEVENT V1 envelope and encrypted MajikKeyJSON; it is protected
 * account data and must not be logged or exposed as ordinary metadata.
 */
export interface EventRepositoryRecord {
  readonly eventId: EventId;
  readonly authorityKeyFingerprint: MajikKeyFingerprint;
  readonly serializedEvent: Uint8Array;
}

/**
 * Host-owned persistence boundary. Implementations MUST enforce uniqueness of
 * both eventId and authorityKeyFingerprint atomically during save(). An
 * existing eventId may retain or replace its fingerprint during key rotation;
 * the new fingerprint must not be owned by another event, and the old
 * fingerprint is released in the same atomic update. Assigning an eventId or
 * fingerprint owned by a different event must fail without partial writes.
 *
 * Returned records and input byte arrays must be detached copies. The SDK ships
 * a same-host Node filesystem reference adapter through the explicit
 * @majikah/majik-event/node entry point. Database/browser adapters remain
 * consumer-specific until their transaction, concurrency, and durability
 * semantics are established.
 */
export interface EventRepository {
  get(eventId: EventId): Promise<EventRepositoryRecord | undefined>;
  getByAuthorityKeyFingerprint(
    fingerprint: MajikKeyFingerprint,
  ): Promise<EventRepositoryRecord | undefined>;
  save(record: EventRepositoryRecord): Promise<void>;
  delete(eventId: EventId): Promise<void>;
}

/** Stable conflict raised when a repository's atomic uniqueness constraint fails. */
export class EventRepositoryConflictError extends Error {
  readonly code = "ERR_EVENT_REPOSITORY_CONFLICT" as const;

  constructor(message: string) {
    super(message);
    this.name = "EventRepositoryConflictError";
  }
}
