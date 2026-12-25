import type {
  EventLifecycleTransitionInput,
  EventLifecycleTransitionRecord,
  EventMoveReference,
} from "../domain/event/event-lifecycle-transition.js";
import type { EventLifecycle } from "../domain/event/event-lifecycle.js";
import {
  EVENT_STATUSES,
  type EventStatus,
} from "../domain/event/event-status.js";
import { parseEventLifecycleTransitionInput } from "../validation/event-lifecycle.js";
import { parseIsoTimestamp } from "../../core/utils/timestamps.js";

const ALLOWED_TRANSITIONS: Readonly<
  Record<EventStatus, readonly EventStatus[]>
> = Object.freeze({
  draft: Object.freeze(["scheduled", "cancelled"] as const),
  scheduled: Object.freeze([
    "ongoing",
    "postponed",
    "moved",
    "cancelled",
  ] as const),
  ongoing: Object.freeze([
    "postponed",
    "moved",
    "completed",
    "cancelled",
  ] as const),
  postponed: Object.freeze(["moved", "scheduled", "cancelled"] as const),
  moved: Object.freeze(["scheduled", "ongoing", "cancelled"] as const),
  cancelled: Object.freeze([] as const),
  completed: Object.freeze([] as const),
});

export interface EventLifecycleTransitionApplication {
  readonly lifecycle: EventLifecycle;
  readonly transition: EventLifecycleTransitionRecord;
}

export function createInitialEventLifecycle(): EventLifecycle {
  return Object.freeze({
    status: "draft",
    history: Object.freeze([]),
  });
}

export function transitionEventLifecycle(
  current: EventLifecycle,
  input: EventLifecycleTransitionInput | unknown,
): EventLifecycleTransitionApplication {
  validateCurrentLifecycle(current);
  const transitionInput = parseEventLifecycleTransitionInput(input);
  const from = current.status;
  const to = transitionInput.to;

  if (!ALLOWED_TRANSITIONS[from].includes(to)) {
    throw new Error(
      "Event lifecycle transition " + from + " -> " + to + " is not allowed.",
    );
  }

  if (
    (to === "postponed" || to === "moved" || to === "cancelled") &&
    transitionInput.reason === undefined
  ) {
    throw new Error(
      "A reason is required when postponing, moving, or cancelling an event.",
    );
  }

  let pendingMove: EventMoveReference | undefined;
  if (to === "moved") {
    if (!transitionInput.move) {
      throw new Error(
        "A moved transition must reference its replacement revision.",
      );
    }
    if (transitionInput.move.confirmedAt !== undefined) {
      throw new Error(
        "A newly moved event must remain pending until confirmation and publication.",
      );
    }
    pendingMove = transitionInput.move;
  } else if (from === "moved" && (to === "scheduled" || to === "ongoing")) {
    if (!current.pendingMove) {
      throw new Error(
        "Moved lifecycle state is missing its pending move reference.",
      );
    }
    if (
      !transitionInput.move ||
      !isConfirmedMatch(current.pendingMove, transitionInput.move)
    ) {
      throw new Error(
        "The exact pending move must be confirmed and published before resuming.",
      );
    }
    const publishedAt = parseIsoTimestamp(transitionInput.move.publishedAt);
    const occurredAt = parseIsoTimestamp(transitionInput.occurredAt);
    if (
      publishedAt === null ||
      occurredAt === null ||
      occurredAt < publishedAt
    ) {
      throw new Error(
        "A moved event cannot resume before its replacement revision is published.",
      );
    }
  } else if (transitionInput.move !== undefined) {
    throw new Error(
      "Move references are valid only when entering or confirming the moved state.",
    );
  }

  const record: EventLifecycleTransitionRecord = Object.freeze({
    revision: current.history.length + 1,
    from,
    to,
    occurredAt: transitionInput.occurredAt,
    actor: transitionInput.actor,
    ...(transitionInput.reason === undefined
      ? {}
      : { reason: transitionInput.reason }),
    ...(transitionInput.move === undefined
      ? {}
      : { move: transitionInput.move }),
  });

  const history = Object.freeze([...current.history, record]);
  const lifecycle: EventLifecycle = Object.freeze({
    status: to,
    history,
    ...(pendingMove === undefined ? {} : { pendingMove }),
  });

  return Object.freeze({ lifecycle, transition: record });
}

export function assertEventCanIssueTicket(lifecycle: EventLifecycle): void {
  validateCurrentLifecycle(lifecycle);
  if (lifecycle.status !== "scheduled" && lifecycle.status !== "ongoing") {
    throw new Error(
      "New ticket issuance is allowed only while an event is scheduled or ongoing.",
    );
  }
  if (lifecycle.pendingMove !== undefined) {
    throw new Error(
      "New ticket issuance is blocked while an event move is pending.",
    );
  }
}

export function canIssueNewEventTicket(lifecycle: EventLifecycle): boolean {
  try {
    assertEventCanIssueTicket(lifecycle);
    return true;
  } catch {
    return false;
  }
}

function isConfirmedMatch(
  pending: EventMoveReference,
  confirmation: EventMoveReference,
): boolean {
  return (
    pending.kind === confirmation.kind &&
    pending.scheduleRevision === confirmation.scheduleRevision &&
    pending.venueRevision === confirmation.venueRevision &&
    confirmation.confirmedAt !== undefined &&
    confirmation.publishedAt !== undefined
  );
}

function validateCurrentLifecycle(lifecycle: EventLifecycle): void {
  if (
    typeof lifecycle !== "object" ||
    lifecycle === null ||
    !EVENT_STATUSES.includes(lifecycle.status) ||
    !Array.isArray(lifecycle.history)
  ) {
    throw new TypeError("Current event lifecycle state is malformed.");
  }

  if (lifecycle.status === "moved" && lifecycle.pendingMove === undefined) {
    throw new TypeError(
      "Moved event lifecycle state requires a pending move reference.",
    );
  }

  if (lifecycle.status !== "moved" && lifecycle.pendingMove !== undefined) {
    throw new TypeError(
      "Only a moved event may carry a pending move reference.",
    );
  }
}
