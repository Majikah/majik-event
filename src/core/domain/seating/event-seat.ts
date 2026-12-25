/** Public interface describing event seat in the seating and venue domain. */
export interface EventSeat {
  readonly seatId: string;
  readonly label: string;
  readonly section?: string;
  readonly row?: string;
  readonly gateId?: string;
}
/** Validated input shape for event seat operations. */
export type EventSeatInput = EventSeat;
