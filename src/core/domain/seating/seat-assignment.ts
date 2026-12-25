/** Seat assignment binding a ticket holder to a specific event seat. */
export interface EventSeatAssignment {
  readonly seatId: string;
  readonly label?: string;
}
/** Validated input shape for event seat assignment operations. */
export type EventSeatAssignmentInput = EventSeatAssignment;
