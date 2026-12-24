import type { AuthorityId, EventId } from "@majikah/majik-ticket";
import type { EventAuthoritySnapshot } from "../authority/event-authority-snapshot.js";
import type { EventAdmission } from "../admission/event-admission.js";
import type { EventBenefit } from "../benefits/event-benefit.js";
import type { EventContent } from "../content/event-content.js";
import type { EventCategory } from "./event-category.js";
import type { EventDetails } from "./event-details.js";
import type { EventLifecycle } from "./event-lifecycle.js";
import type { EventMetadataExtension } from "../metadata/event-metadata.js";
import type { EventSchedule } from "../schedule/event-schedule.js";
import type { EventSeatingPlan } from "../seating/event-seating-plan.js";
import type { EventVenue } from "../venue/event-venue.js";
import type { EventVisibility } from "./event-visibility.js";

/**
 * Detached, key-free snapshot of one MajikEvent occurrence. It contains public
 * identity and signed authority records, but never key material or recovery data.
 */
export interface MajikEventSnapshot<
  TCustom extends EventMetadataExtension = Record<never, never>,
> {
  readonly eventId: EventId;
  readonly authorityId: AuthorityId;
  readonly lifecycle: EventLifecycle;
  readonly details: EventDetails;
  readonly category: EventCategory;
  readonly visibility: EventVisibility;
  readonly schedule?: EventSchedule;
  readonly venue?: EventVenue;
  readonly seating?: EventSeatingPlan;
  readonly admission: EventAdmission;
  readonly benefits: readonly EventBenefit[];
  readonly content: EventContent;
  readonly metadataExtensions: Readonly<TCustom>;
  readonly authority: EventAuthoritySnapshot;
}
