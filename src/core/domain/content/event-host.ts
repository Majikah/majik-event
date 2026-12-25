/** Public interface describing event host in the MajikEvent domain. */
export interface EventHost {
  readonly hostId: string;
  readonly name: string;
  readonly role?: string;
  readonly websiteUrl?: string;
}
/** Validated input shape for event host operations. */
export type EventHostInput = EventHost;
