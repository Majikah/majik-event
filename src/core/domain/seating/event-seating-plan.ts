import type { EventSeat, EventSeatInput } from "./event-seat.js";
/** Supported event seating mode values. */
export type EventSeatingMode = "reserved" | "general-admission" | "mixed";
/** Public interface describing event seating plan in the seating and venue domain. */
export interface EventSeatingPlan {
  readonly mode: EventSeatingMode;
  readonly seats: readonly EventSeat[];
  readonly revision: number;
}
/** Validated input shape for event seating plan operations. */
export interface EventSeatingPlanInput {
  readonly mode: EventSeatingMode;
  readonly seats?: readonly EventSeatInput[];
}
