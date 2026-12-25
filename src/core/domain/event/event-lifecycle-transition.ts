import type { AuthorityId, IssuerId, SignerId } from "@majikah/majik-ticket";
import type { MajikEvent } from "./majik-event.js";
import type { EventStatus } from "./event-status.js";
import type { EventAuthorityContextReference } from "../authority/event-authority-state.js";
import type { EventAuthorityContextPublishResult } from "../authority/event-authority-bootstrap.js";
import type { EventMetadataExtension } from "../metadata/event-metadata.js";

/**
 * Audit reference for the principal or system that explicitly requested a
 * lifecycle transition. It is descriptive evidence, not a substitute for
 * authenticated authorization by the host application.
 */
export type EventActorReference =
  | {
      readonly kind: "authority";
      readonly authorityId: AuthorityId;
      readonly signerId: SignerId;
    }
  | {
      readonly kind: "issuer";
      readonly issuerId: IssuerId;
      readonly signerId: SignerId;
    }
  | {
      readonly kind: "staff";
      readonly staffId: string;
      readonly signerId: SignerId;
    }
  | {
      readonly kind: "system";
      readonly systemId: string;
    };

/** Public type describing event move kind in the MajikEvent domain. */
export type EventMoveKind = "schedule" | "venue" | "both";

/**
 * Identifies the replacement revisions created by a move. A transition out
 * of moved must repeat the same revision references and add both timestamps.
 */
export interface EventMoveReference {
  readonly kind: EventMoveKind;
  readonly scheduleRevision?: number;
  readonly venueRevision?: number;
  readonly confirmedAt?: string;
  readonly publishedAt?: string;
}

/** Validated input shape for event lifecycle transition operations. */
export interface EventLifecycleTransitionInput {
  readonly to: EventStatus;
  readonly occurredAt: string;
  readonly actor: EventActorReference;
  readonly reason?: string;
  readonly move?: EventMoveReference;
}

/** Input for the aggregate's signed cancellation operation. */
export type EventLifecycleCancellationInput = Omit<
  EventLifecycleTransitionInput,
  "to"
> & {
  readonly reason: string;
};

/** Immutable history record describing event lifecycle transition record. */
export interface EventLifecycleTransitionRecord {
  readonly revision: number;
  readonly from: EventStatus;
  readonly to: EventStatus;
  readonly occurredAt: string;
  readonly actor: EventActorReference;
  readonly reason?: string;
  readonly move?: EventMoveReference;
}

/** Result returned after event lifecycle transition result operations complete. */
export interface EventLifecycleTransitionResult<
  TCustom extends EventMetadataExtension = Record<never, never>,
> {
  readonly event: MajikEvent<TCustom>;
  readonly transition: EventLifecycleTransitionRecord;
  readonly authorityContext: EventAuthorityContextReference;
}

/** Result of recording cancellation and publishing its signed authority context. */
export interface EventLifecycleCancellationResult {
  readonly transition: EventLifecycleTransitionRecord;
  readonly publication: EventAuthorityContextPublishResult;
}
