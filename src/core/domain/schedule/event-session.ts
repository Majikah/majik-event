export interface EventSession {
  readonly sessionId: string;
  readonly dateId: string;
  readonly name: string;
  readonly startsAt: string;
  readonly endsAt: string;
  readonly track?: string;
}
export type EventSessionInput = EventSession;
