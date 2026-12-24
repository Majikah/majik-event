import type {
  EventLifecycleTransitionRecord,
  EventMoveReference,
} from "./event-lifecycle-transition.js";
import type { EventStatus } from "./event-status.js";

/** Canonical event lifecycle state. History is append-only and immutable. */
export interface EventLifecycle {
  readonly status: EventStatus;
  readonly history: readonly EventLifecycleTransitionRecord[];
  /** Present only while a move is awaiting explicit confirmation/publication. */
  readonly pendingMove?: EventMoveReference;
}

/** Detached, immutable lifecycle projection suitable for snapshots. */
export interface EventLifecycleSnapshot {
  readonly status: EventStatus;
  readonly history: readonly EventLifecycleTransitionRecord[];
  readonly pendingMove?: EventMoveReference;
}
