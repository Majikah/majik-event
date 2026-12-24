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
 * both eventId and authorityKeyFingerprint atomically during save(). Updating
 * an existing eventId may retain its current fingerprint; assigning a
 * fingerprint already owned by another event must fail without partial writes.
 *
 * Returned records and input byte arrays must be detached copies. The SDK does
 * not ship a filesystem/database adapter until a concrete runtime consumer
 * establishes the required concurrency and durability semantics.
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
