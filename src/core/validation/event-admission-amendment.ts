import type { EventAdmissionAmendmentInput } from "../domain/admission/event-admission-amendment.js";
import type { EventSeatingPlanInput } from "../domain/seating/event-seating-plan.js";
import type { EventAdmissionInput } from "../domain/admission/event-admission.js";
import type { EventBenefitInput } from "../domain/benefits/event-benefit.js";
import {
  assertAllowedKeys,
  requireDataObject,
  optionalValue,
} from "./event-domain-common.js";
export function parseEventAdmissionAmendmentInput(
  value: unknown,
): EventAdmissionAmendmentInput {
  const s = requireDataObject(value, "Event admission amendment");
  assertAllowedKeys(
    s,
    ["admission", "seating", "benefits"],
    "Event admission amendment",
  );
  if (Reflect.ownKeys(s).length === 0)
    throw new TypeError(
      "Admission amendment must change admission, seating, or benefits.",
    );
  const admission = optionalValue(s, "admission"),
    seating = optionalValue(s, "seating"),
    benefits = optionalValue(s, "benefits");
  if (
    admission !== undefined &&
    (!admission || typeof admission !== "object" || Array.isArray(admission))
  )
    throw new TypeError("admission must be an object.");
  if (
    seating !== undefined &&
    seating !== null &&
    (!seating || typeof seating !== "object" || Array.isArray(seating))
  )
    throw new TypeError("seating must be a plan object or null.");
  if (benefits !== undefined && !Array.isArray(benefits))
    throw new TypeError("benefits must be an array.");
  return Object.freeze({
    ...(admission === undefined
      ? {}
      : { admission: admission as EventAdmissionInput }),
    ...(seating === undefined
      ? {}
      : {
          seating: seating === null ? null : (seating as EventSeatingPlanInput),
        }),
    ...(benefits === undefined
      ? {}
      : { benefits: benefits as readonly EventBenefitInput[] }),
  });
}
