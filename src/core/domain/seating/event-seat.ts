export interface EventSeat {
  readonly seatId: string;
  readonly label: string;
  readonly section?: string;
  readonly row?: string;
  readonly gateId?: string;
}
export type EventSeatInput = EventSeat;
