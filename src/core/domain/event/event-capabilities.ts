import type { EventAdmission } from "../admission/event-admission.js";
import type { EventBenefit } from "../benefits/event-benefit.js";
import type { EventSchedule } from "../schedule/event-schedule.js";
import type { EventSeatingPlan } from "../seating/event-seating-plan.js";
export const EVENT_CAPABILITIES = Object.freeze([
  "reserved-seating",
  "general-admission",
  "online-attendance",
  "hybrid-attendance",
  "multi-day",
  "sessions",
  "party-admission",
  "benefits",
] as const);
/** Capability flags derived from the event's configured features. */
export type EventCapability = (typeof EVENT_CAPABILITIES)[number];
/** Capabilities are derived from domain state, never enabled or excluded by category. */
export function deriveEventCapabilities(input: {
  readonly schedule?: EventSchedule;
  readonly seating?: EventSeatingPlan;
  readonly admission: EventAdmission;
  readonly benefits: readonly EventBenefit[];
}): readonly EventCapability[] {
  const values = new Set<EventCapability>();
  if (
    input.admission.mode === "reserved" ||
    input.admission.mode === "mixed" ||
    input.seating?.mode === "reserved" ||
    input.seating?.mode === "mixed"
  )
    values.add("reserved-seating");
  if (
    input.admission.mode === "general-admission" ||
    input.admission.mode === "mixed"
  )
    values.add("general-admission");
  if (input.admission.attendanceMode === "online")
    values.add("online-attendance");
  if (input.admission.attendanceMode === "hybrid")
    values.add("hybrid-attendance");
  if ((input.schedule?.dates.length ?? 0) > 1) values.add("multi-day");
  if ((input.schedule?.sessions.length ?? 0) > 0) values.add("sessions");
  if (input.admission.maxPartySize > 1) values.add("party-admission");
  if (input.benefits.length > 0) values.add("benefits");
  return Object.freeze([...values]);
}
