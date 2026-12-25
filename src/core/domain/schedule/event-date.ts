/** Public interface describing event date for event schedules and display metadata. */
export interface EventDate {
  readonly dateId: string;
  readonly calendarDate: string;
  readonly title?: string;
  readonly startsAt?: string;
  readonly endsAt?: string;
}
/** Validated input shape for event date operations. */
export type EventDateInput = EventDate;
