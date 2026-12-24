export interface EventSponsor {
  readonly sponsorId: string;
  readonly name: string;
  readonly sponsorshipLevel?: string;
  readonly websiteUrl?: string;
}
export type EventSponsorInput = EventSponsor;
