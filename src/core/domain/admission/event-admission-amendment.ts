import type { EventAdmissionInput } from "./event-admission.js";
import type { EventSeatingPlanInput } from "../seating/event-seating-plan.js";
import type { EventBenefitInput } from "../benefits/event-benefit.js";
/** Validated input shape for event admission amendment operations in MajikEvent. */
export interface EventAdmissionAmendmentInput {
  readonly admission?: EventAdmissionInput;
  readonly seating?: EventSeatingPlanInput | null;
  readonly benefits?: readonly EventBenefitInput[];
}
