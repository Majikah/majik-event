/** Public interface describing event social link in the MajikEvent domain. */
export interface EventSocialLink {
  readonly platform: string;
  readonly url: string;
  readonly label?: string;
}
/** Validated input shape for event social link operations. */
export type EventSocialLinkInput = EventSocialLink;
