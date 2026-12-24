export interface EventHost {
  readonly hostId: string;
  readonly name: string;
  readonly role?: string;
  readonly websiteUrl?: string;
}
export type EventHostInput = EventHost;
