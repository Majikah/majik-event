import type {
  EventSchedule,
  EventScheduleInput,
} from "../domain/schedule/event-schedule.js";
import type {
  EventScheduleAmendmentInput,
  EventScheduleAmendmentResult,
} from "../domain/schedule/schedule-amendment.js";
import type { ScheduleRevision } from "../domain/schedule/schedule-revision.js";
import {
  parseEventScheduleInput,
  parseEventScheduleAmendmentInput,
} from "../validation/event-schedule.js";
import {
  isoTimestamp,
  boundedString,
  positiveInteger,
} from "../validation/event-domain-common.js";
export function createEventSchedule(
  input: EventScheduleInput,
  occurredAt?: string,
  reason?: string,
): EventSchedule {
  const parsed = parseEventScheduleInput(input),
    initial: ScheduleRevision = Object.freeze({
      revision: 1,
      ...(occurredAt === undefined
        ? {}
        : { occurredAt: isoTimestamp(occurredAt, "occurredAt") }),
      ...(reason === undefined
        ? {}
        : { reason: boundedString(reason, "reason", 2048) }),
    });
  return Object.freeze({
    ...parsed,
    revision: 1,
    history: Object.freeze([initial]),
  });
}
export function amendEventSchedule(
  current: EventSchedule,
  input: EventScheduleAmendmentInput,
): EventScheduleAmendmentResult {
  const parsedInput = parseEventScheduleAmendmentInput(input),
    expected = positiveInteger(
      parsedInput.expectedRevision,
      "expectedRevision",
    );
  if (expected !== current.revision)
    throw new Error(
      "Schedule amendment revision conflict: expectedRevision does not match the current schedule.",
    );
  const revision: ScheduleRevision = Object.freeze({
    revision: current.revision + 1,
    previousRevision: current.revision,
    occurredAt: parsedInput.occurredAt,
    ...(parsedInput.reason === undefined ? {} : { reason: parsedInput.reason }),
  });
  const schedule: EventSchedule = Object.freeze({
    ...parsedInput.schedule,
    revision: revision.revision,
    history: Object.freeze([...current.history, revision]),
  });
  return Object.freeze({ schedule, revision });
}
