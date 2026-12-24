import type {
  EventAdmission,
  EventAdmissionInput,
} from "../domain/admission/event-admission.js";
import type { EventPartySizeInput } from "../domain/admission/event-party-size.js";
import type { EventSchedule } from "../domain/schedule/event-schedule.js";
import type { EventSeatingPlan } from "../domain/seating/event-seating-plan.js";
import type { EventVenue } from "../domain/venue/event-venue.js";
import type { EventSeatAssignment } from "../domain/seating/seat-assignment.js";
import { normalizeEventPartySize } from "../domain/admission/event-party-size.js";
import {
  parseEventAdmission,
  assertEventAdmissionCompatible,
} from "../validation/event-admission.js";
import { validateSeatAssignments } from "../validation/event-seating.js";
export function createEventAdmission(
  input: EventAdmissionInput = {},
): EventAdmission {
  return parseEventAdmission(input);
}
export function validateEventAdmission(
  admission: EventAdmission,
  options: {
    readonly schedule?: EventSchedule;
    readonly seating?: EventSeatingPlan;
    readonly venue?: EventVenue;
  },
): void {
  if (admission.access === undefined)
    throw new TypeError(
      "Ticket issuance requires an explicit event access allowlist.",
    );
  assertEventAdmissionCompatible(admission, options);
  const venue = options.venue;
  if (venue === undefined)
    throw new TypeError(
      "Ticket issuance requires an explicit physical, online, or hybrid venue.",
    );
  if (admission.attendanceMode === "in-person" && venue.type === "online")
    throw new TypeError(
      "In-person admission requires a physical or hybrid venue.",
    );
  if (admission.attendanceMode === "online" && venue.type === "physical")
    throw new TypeError("Online admission requires an online or hybrid venue.");
  if (admission.attendanceMode === "hybrid" && venue.type !== "hybrid")
    throw new TypeError("Hybrid admission requires a hybrid venue.");
}
export function validateEventParty(
  admission: EventAdmission,
  input: EventPartySizeInput,
  seating?: EventSeatingPlan,
  assignments?: readonly EventSeatAssignment[],
): {
  readonly partySize: number;
  readonly seatAssignments?: readonly EventSeatAssignment[];
} {
  const partySize = normalizeEventPartySize(input);
  if (partySize < admission.minPartySize || partySize > admission.maxPartySize)
    throw new RangeError(
      "Party size is outside the event's configured admission range.",
    );
  if (assignments !== undefined) {
    if (seating === undefined)
      throw new TypeError("Seat assignments require an event seating plan.");
    return Object.freeze({
      partySize,
      seatAssignments: validateSeatAssignments(assignments, seating, partySize),
    });
  }
  return Object.freeze({ partySize });
}
