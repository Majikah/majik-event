/** Public interface describing event sponsor in the MajikEvent domain. */
export interface EventSponsor {
  readonly sponsorId: string;
  readonly name: string;
  readonly sponsorshipLevel?: string;
  readonly websiteUrl?: string;
}
/** Validated input shape for event sponsor operations. */
export type EventSponsorInput = EventSponsor;
