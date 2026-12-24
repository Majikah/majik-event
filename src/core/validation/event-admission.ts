import type { EventAccess } from "../domain/admission/event-access.js";
import type { EventAdmission } from "../domain/admission/event-admission.js";
import type { EventSchedule } from "../domain/schedule/event-schedule.js";
import type { EventSeatingPlan } from "../domain/seating/event-seating-plan.js";
import {
  assertAllowedKeys,
  boundedString,
  isIanaTimeZone,
  parseStringArray,
  positiveInteger,
  requireDataObject,
  requiredValue,
  optionalValue,
} from "./event-domain-common.js";
export function parseEventAccess(value: unknown): EventAccess {
  const s = requireDataObject(value, "Event access"),
    mode = requiredValue(s, "mode");
  if (mode === "dates") {
    assertAllowedKeys(s, ["mode", "timeZone", "dates"], "Date access");
    const timeZone = requiredValue(s, "timeZone");
    if (!isIanaTimeZone(timeZone))
      throw new TypeError("Date access requires a named IANA time zone.");
    const dates = parseStringArray(
      requiredValue(s, "dates"),
      "dates",
      3660,
      10,
    );
    if (dates.length === 0)
      throw new TypeError("Date access must allow at least one date.");
    for (const date of dates) {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
      if (!m)
        throw new TypeError("Date access values must use YYYY-MM-DD form.");
      const y = Number(m[1]),
        mo = Number(m[2]),
        d = Number(m[3]),
        leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0),
        days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
      if (y < 1 || mo < 1 || mo > 12 || d < 1 || d > days[mo - 1]!)
        throw new TypeError(
          "Date access contains an invalid Gregorian calendar date.",
        );
    }
    const sorted = [...dates].sort();
    if (sorted.some((date, i) => date !== dates[i]))
      throw new TypeError("Date access values must be sorted.");
    return Object.freeze({ mode, timeZone, dates });
  }
  if (mode === "sessions") {
    assertAllowedKeys(s, ["mode", "sessionIds"], "Session access");
    const ids = parseStringArray(
      requiredValue(s, "sessionIds"),
      "sessionIds",
      4096,
      128,
    );
    if (ids.length === 0)
      throw new TypeError("Session access must allow at least one session.");
    const sorted = [...ids].sort();
    if (sorted.some((id, i) => id !== ids[i]))
      throw new TypeError("Session access values must be sorted.");
    return Object.freeze({ mode, sessionIds: ids });
  }
  throw new TypeError("Event access mode must be dates or sessions.");
}
export function parseEventAdmission(value: unknown): EventAdmission {
  const s = requireDataObject(value, "Event admission");
  assertAllowedKeys(
    s,
    [
      "attendanceMode",
      "mode",
      "minPartySize",
      "maxPartySize",
      "access",
      "admissionClass",
      "section",
      "gateId",
    ],
    "Event admission",
  );
  const attendanceValue = optionalValue(s, "attendanceMode"),
    attendance = attendanceValue === undefined ? "in-person" : attendanceValue;
  if (
    attendance !== "in-person" &&
    attendance !== "online" &&
    attendance !== "hybrid"
  )
    throw new TypeError(
      "Attendance mode must be in-person, online, or hybrid.",
    );
  const modeValue = optionalValue(s, "mode"),
    mode = modeValue === undefined ? "general-admission" : modeValue;
  if (mode !== "reserved" && mode !== "general-admission" && mode !== "mixed")
    throw new TypeError(
      "Admission mode must be reserved, general-admission, or mixed.",
    );
  const minValue = optionalValue(s, "minPartySize"),
    maxValue = optionalValue(s, "maxPartySize"),
    min =
      minValue === undefined
        ? 1
        : positiveInteger(minValue, "minPartySize", 10000),
    max =
      maxValue === undefined
        ? 10000
        : positiveInteger(maxValue, "maxPartySize", 10000);
  if (min > max)
    throw new RangeError("minPartySize cannot exceed maxPartySize.");
  const accessValue = optionalValue(s, "access"),
    admissionClass = optionalValue(s, "admissionClass"),
    section = optionalValue(s, "section"),
    gateId = optionalValue(s, "gateId");
  const parsedAdmissionClass =
      admissionClass === undefined
        ? undefined
        : boundedString(admissionClass, "admissionClass", 256),
    parsedSection =
      section === undefined
        ? undefined
        : boundedString(section, "section", 256),
    parsedGate =
      gateId === undefined ? undefined : boundedString(gateId, "gateId", 256);
  return Object.freeze({
    attendanceMode: attendance,
    mode,
    minPartySize: min,
    maxPartySize: max,
    ...(accessValue === undefined
      ? {}
      : { access: parseEventAccess(accessValue) }),
    ...(parsedAdmissionClass === undefined
      ? {}
      : { admissionClass: parsedAdmissionClass }),
    ...(parsedSection === undefined ? {} : { section: parsedSection }),
    ...(parsedGate === undefined ? {} : { gateId: parsedGate }),
  });
}
/** Access and seating are validated against the current schedule at issuance or commit boundaries. */
export function assertEventAdmissionCompatible(
  admission: EventAdmission,
  options: {
    readonly schedule?: EventSchedule;
    readonly seating?: EventSeatingPlan;
  },
): void {
  const seating = options.seating;
  if (
    admission.mode === "reserved" &&
    (seating === undefined ||
      (seating.mode !== "reserved" && seating.mode !== "mixed"))
  )
    throw new TypeError(
      "Reserved admission requires a reserved or mixed seating plan.",
    );
  if (admission.mode === "general-admission" && seating?.mode === "reserved")
    throw new TypeError(
      "General admission cannot use a reserved-only seating plan.",
    );
  if (admission.mode === "mixed" && seating?.mode !== "mixed")
    throw new TypeError("Mixed admission requires a mixed seating plan.");
  const access = admission.access;
  if (access === undefined) return;
  const schedule = options.schedule;
  if (schedule === undefined)
    throw new TypeError("Event access cannot be validated without a schedule.");
  if (access.mode === "dates") {
    if (access.timeZone !== schedule.timeZone)
      throw new TypeError(
        "Event access time zone must match the event schedule.",
      );
    const allowed = new Set(schedule.dates.map((d) => d.calendarDate));
    if (access.dates.some((date) => !allowed.has(date)))
      throw new TypeError(
        "Event access dates must exist in the event schedule.",
      );
  } else {
    const allowed = new Set(schedule.sessions.map((s) => s.sessionId));
    if (access.sessionIds.some((id) => !allowed.has(id)))
      throw new TypeError(
        "Event access session IDs must exist in the event schedule.",
      );
  }
}
export function eventAccessFromSchedule(
  schedule: EventSchedule,
  mode: "dates" | "sessions",
): EventAccess {
  if (mode === "dates")
    return Object.freeze({
      mode,
      timeZone: schedule.timeZone,
      dates: Object.freeze(schedule.dates.map((d) => d.calendarDate).sort()),
    });
  const sessionIds = schedule.sessions.map((s) => s.sessionId).sort();
  if (sessionIds.length === 0)
    throw new TypeError(
      "A session access allowlist requires at least one scheduled session.",
    );
  return Object.freeze({ mode, sessionIds: Object.freeze(sessionIds) });
}
