export interface EventDate {
  readonly dateId: string;
  readonly calendarDate: string;
  readonly title?: string;
  readonly startsAt?: string;
  readonly endsAt?: string;
}
export type EventDateInput = EventDate;
