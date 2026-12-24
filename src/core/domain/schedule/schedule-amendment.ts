import type {
  EventSchedule,
  EventScheduleInput,
  ParsedEventScheduleInput,
} from "./event-schedule.js";
import type { ScheduleRevision } from "./schedule-revision.js";

export interface EventScheduleAmendmentInput {
  readonly expectedRevision: number;
  readonly schedule: EventScheduleInput;
  readonly occurredAt: string;
  readonly reason?: string;
}

/** Parsed amendment with its schedule normalized to include sessions: []. */
export type ParsedEventScheduleAmendmentInput = Omit<
  EventScheduleAmendmentInput,
  "schedule"
> & {
  readonly schedule: ParsedEventScheduleInput;
};

export interface EventScheduleAmendmentResult {
  readonly schedule: EventSchedule;
  readonly revision: ScheduleRevision;
}
