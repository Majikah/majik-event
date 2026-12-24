import type { EventDate, EventSession } from "../domain/schedule/index.js";
import type { ParsedEventScheduleInput } from "../domain/schedule/event-schedule.js";
import type { ParsedEventScheduleAmendmentInput } from "../domain/schedule/schedule-amendment.js";
import {
  assertAllowedKeys,
  boundedString,
  calendarDate,
  isoTimestamp,
  isIanaTimeZone,
  optionalIsoTimestamp,
  optionalString,
  requireDataObject,
  requiredValue,
  optionalValue,
} from "./event-domain-common.js";

export function parseEventScheduleInput(
  value: unknown,
): ParsedEventScheduleInput {
  const s = requireDataObject(value, "Event schedule");
  assertAllowedKeys(s, ["timeZone", "dates", "sessions"], "Event schedule");
  const timeZone = requiredValue(s, "timeZone");
  if (!isIanaTimeZone(timeZone))
    throw new TypeError(
      "Schedule timeZone must be a valid named IANA time zone.",
    );
  const dateInput = requiredValue(s, "dates");
  if (
    !Array.isArray(dateInput) ||
    dateInput.length < 1 ||
    dateInput.length > 3660
  )
    throw new TypeError(
      "Schedule dates must contain between 1 and 3660 entries.",
    );
  const dates: EventDate[] = [];
  const ids = new Set<string>();
  const calendarDates = new Set<string>();
  for (const item of dateInput) {
    const d = requireDataObject(item, "Event date");
    assertAllowedKeys(
      d,
      ["dateId", "calendarDate", "title", "startsAt", "endsAt"],
      "Event date",
    );
    const dateId = boundedString(requiredValue(d, "dateId"), "dateId", 128);
    const day = calendarDate(requiredValue(d, "calendarDate"), "calendarDate");
    if (ids.has(dateId) || calendarDates.has(day))
      throw new TypeError(
        "Schedule date IDs and calendar dates must be unique.",
      );
    ids.add(dateId);
    calendarDates.add(day);
    const title = optionalString(d, "title", 256);
    const startsAt = optionalIsoTimestamp(d, "startsAt");
    const endsAt = optionalIsoTimestamp(d, "endsAt");
    if ((startsAt === undefined) !== (endsAt === undefined))
      throw new TypeError(
        "An event date must supply startsAt and endsAt together.",
      );
    if (
      startsAt !== undefined &&
      endsAt !== undefined &&
      Date.parse(endsAt) <= Date.parse(startsAt)
    )
      throw new TypeError("Event date endsAt must be later than startsAt.");
    dates.push(
      Object.freeze({
        dateId,
        calendarDate: day,
        ...(title === undefined ? {} : { title }),
        ...(startsAt === undefined ? {} : { startsAt }),
        ...(endsAt === undefined ? {} : { endsAt }),
      }),
    );
  }
  const sessionValue = optionalValue(s, "sessions");
  const sessionInput = sessionValue === undefined ? [] : sessionValue;
  if (!Array.isArray(sessionInput) || sessionInput.length > 4096)
    throw new TypeError(
      "Schedule sessions must be an array with at most 4096 entries.",
    );
  const sessions: EventSession[] = [];
  const sessionIds = new Set<string>();
  for (const item of sessionInput) {
    const x = requireDataObject(item, "Event session");
    assertAllowedKeys(
      x,
      ["sessionId", "dateId", "name", "startsAt", "endsAt", "track"],
      "Event session",
    );
    const sessionId = boundedString(
      requiredValue(x, "sessionId"),
      "sessionId",
      128,
    );
    const dateId = boundedString(requiredValue(x, "dateId"), "dateId", 128);
    const date = dates.find((entry) => entry.dateId === dateId);
    if (!date)
      throw new TypeError(
        "Event session must reference a date in this schedule.",
      );
    if (sessionIds.has(sessionId))
      throw new TypeError("Event session IDs must be unique.");
    sessionIds.add(sessionId);
    const name = boundedString(requiredValue(x, "name"), "name", 256);
    const startsAt = isoTimestamp(requiredValue(x, "startsAt"), "startsAt");
    const endsAt = isoTimestamp(requiredValue(x, "endsAt"), "endsAt");
    if (Date.parse(endsAt) <= Date.parse(startsAt))
      throw new TypeError("Event session endsAt must be later than startsAt.");
    if (
      date.startsAt !== undefined &&
      Date.parse(startsAt) < Date.parse(date.startsAt)
    )
      throw new TypeError("Event session cannot start before its event date.");
    if (
      date.endsAt !== undefined &&
      Date.parse(endsAt) > Date.parse(date.endsAt)
    )
      throw new TypeError("Event session cannot end after its event date.");
    const track = optionalString(x, "track", 128);
    sessions.push(
      Object.freeze({
        sessionId,
        dateId,
        name,
        startsAt,
        endsAt,
        ...(track === undefined ? {} : { track }),
      }),
    );
  }
  return Object.freeze({
    timeZone,
    dates: Object.freeze(dates),
    sessions: Object.freeze(sessions),
  });
}

export function parseEventScheduleAmendmentInput(
  value: unknown,
): ParsedEventScheduleAmendmentInput {
  const s = requireDataObject(value, "Schedule amendment");
  assertAllowedKeys(
    s,
    ["expectedRevision", "schedule", "occurredAt", "reason"],
    "Schedule amendment",
  );
  const expectedRevision = requiredValue(s, "expectedRevision");
  if (
    !Number.isSafeInteger(expectedRevision) ||
    (expectedRevision as number) < 0
  )
    throw new RangeError(
      "expectedRevision must be a non-negative safe integer.",
    );
  const schedule = parseEventScheduleInput(requiredValue(s, "schedule"));
  const occurredAt = isoTimestamp(requiredValue(s, "occurredAt"), "occurredAt");
  const reason = optionalString(s, "reason", 2048);
  return Object.freeze({
    expectedRevision: expectedRevision as number,
    schedule,
    occurredAt,
    ...(reason === undefined ? {} : { reason }),
  });
}
