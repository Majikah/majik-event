import type {
  EventSchedule,
  EventScheduleInput,
  ParsedEventScheduleInput,
} from "./event-schedule.js";
import type { ScheduleRevision } from "./schedule-revision.js";

/** Validated input shape for event schedule amendment operations. */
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

/** Result returned after event schedule amendment result operations complete. */
export interface EventScheduleAmendmentResult {
  readonly schedule: EventSchedule;
  readonly revision: ScheduleRevision;
}
