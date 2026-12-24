import type { EventSeat, EventSeatInput } from "./event-seat.js";
export type EventSeatingMode = "reserved" | "general-admission" | "mixed";
export interface EventSeatingPlan {
  readonly mode: EventSeatingMode;
  readonly seats: readonly EventSeat[];
  readonly revision: number;
}
export interface EventSeatingPlanInput {
  readonly mode: EventSeatingMode;
  readonly seats?: readonly EventSeatInput[];
}
