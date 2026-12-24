export interface EventDetails {
  readonly name: string;
  readonly description?: string;
  readonly summary?: string;
  readonly websiteUrl?: string;
  readonly displayReference?: string;
  readonly color?: string;
}
export type EventDetailsInput = EventDetails;
export type EventDetailsUpdate = Partial<EventDetails>;
