export interface EventOrganizer {
  readonly organizerId: string;
  readonly name: string;
  readonly websiteUrl?: string;
}
export type EventOrganizerInput = EventOrganizer;

/** Public organizer fields projected into unsigned event display metadata. */
export interface EventOrganizerMetadata {
  readonly name: string;
  readonly websiteUrl?: string;
}
