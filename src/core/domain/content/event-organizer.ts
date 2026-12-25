/** Public interface describing event organizer in the MajikEvent domain. */
export interface EventOrganizer {
  readonly organizerId: string;
  readonly name: string;
  readonly websiteUrl?: string;
}
/** Validated input shape for event organizer operations. */
export type EventOrganizerInput = EventOrganizer;

/** Public organizer fields projected into unsigned event display metadata. */
export type EventOrganizerMetadata = {
  readonly name: string;
  readonly websiteUrl?: string;
};
