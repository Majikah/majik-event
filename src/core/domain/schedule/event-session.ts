/** Public interface describing event session for event schedules and display metadata. */
export interface EventSession {
  readonly sessionId: string;
  readonly dateId: string;
  readonly name: string;
  readonly startsAt: string;
  readonly endsAt: string;
  readonly track?: string;
}
/** Validated input shape for event session operations. */
export type EventSessionInput = EventSession;
