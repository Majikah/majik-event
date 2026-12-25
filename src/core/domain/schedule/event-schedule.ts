import type { EventDate, EventDateInput } from "./event-date.js";
import type { EventSession, EventSessionInput } from "./event-session.js";
import type { ScheduleRevision } from "./schedule-revision.js";

/** Caller-facing schedule input; sessions may be omitted and default to an empty list. */
export interface EventScheduleInput {
  readonly timeZone: string;
  readonly dates: readonly EventDateInput[];
  readonly sessions?: readonly EventSessionInput[];
}

/** Canonical, validated schedule input. Normalized schedules always contain a sessions array. */
/** Normalized schedule input with validated dates and a concrete sessions array. */
export type ParsedEventScheduleInput = Omit<
  EventScheduleInput,
  "dates" | "sessions"
> & {
  readonly dates: readonly EventDate[];
  readonly sessions: readonly EventSession[];
};

/** Immutable, revisioned schedule snapshot owned by one event occurrence. */
export interface EventSchedule {
  readonly timeZone: string;
  readonly dates: readonly EventDate[];
  readonly sessions: readonly EventSession[];
  readonly revision: number;
  readonly history: readonly ScheduleRevision[];
}
