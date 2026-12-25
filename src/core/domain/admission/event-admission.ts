import type { EventAccess } from "./event-access.js";
import type { EventAttendanceMode } from "./event-attendance-mode.js";
/** Admission styles supported by an event: assigned seats, open entry, or a mix. */
export type EventAdmissionMode = "reserved" | "general-admission" | "mixed";
/** Validated event admission settings shared with event-entry ticket claims. */
export interface EventAdmission {
  readonly attendanceMode: EventAttendanceMode;
  readonly mode: EventAdmissionMode;
  readonly minPartySize: number;
  readonly maxPartySize: number;
  readonly access?: EventAccess;
  readonly admissionClass?: string;
  readonly section?: string;
  readonly gateId?: string;
}
/** Partial admission settings accepted when creating or amending an event. */
export type EventAdmissionInput = Partial<EventAdmission>;
