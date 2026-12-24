import type { EventAccess } from "./event-access.js";
import type { EventAttendanceMode } from "./event-attendance-mode.js";
export type EventAdmissionMode = "reserved" | "general-admission" | "mixed";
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
export type EventAdmissionInput = Partial<EventAdmission>;
