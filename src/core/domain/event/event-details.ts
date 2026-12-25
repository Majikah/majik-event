/** Public interface describing event details in the MajikEvent domain. */
export interface EventDetails {
  readonly name: string;
  readonly description?: string;
  readonly summary?: string;
  readonly websiteUrl?: string;
  readonly displayReference?: string;
  readonly color?: string;
}
/** Validated input shape for event details operations. */
export type EventDetailsInput = EventDetails;
/** Partial update input for event details. */
export type EventDetailsUpdate = Partial<EventDetails>;
