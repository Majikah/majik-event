import type { EventOrganizer, EventOrganizerInput } from "./event-organizer.js";
import type { EventHost, EventHostInput } from "./event-host.js";
import type { EventSponsor, EventSponsorInput } from "./event-sponsor.js";
import type { EventTag, EventTagInput } from "./event-tag.js";
import type { EventImage } from "./event-image.js";
import type {
  EventSocialLink,
  EventSocialLinkInput,
} from "./event-social-link.js";
/** Public interface describing event content in the MajikEvent domain. */
export interface EventContent {
  readonly organizers: readonly EventOrganizer[];
  readonly hosts: readonly EventHost[];
  readonly sponsors: readonly EventSponsor[];
  readonly tags: readonly EventTag[];
  readonly images: readonly EventImage[];
  readonly socialLinks: readonly EventSocialLink[];
}
/** Validated input shape for event content operations. */
export interface EventContentInput {
  readonly organizers?: readonly EventOrganizerInput[];
  readonly hosts?: readonly EventHostInput[];
  readonly sponsors?: readonly EventSponsorInput[];
  readonly tags?: readonly EventTagInput[];
  readonly images?: readonly EventImage[];
  readonly socialLinks?: readonly EventSocialLinkInput[];
}
/** Public type describing event content update in the MajikEvent domain. */
export type EventContentUpdate = EventContentInput;
