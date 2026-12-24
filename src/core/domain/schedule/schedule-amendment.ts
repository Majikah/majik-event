import type {EventSchedule,EventScheduleInput} from "./event-schedule.js";
import type {ScheduleRevision} from "./schedule-revision.js";
export interface EventScheduleAmendmentInput { readonly expectedRevision:number; readonly schedule:EventScheduleInput; readonly occurredAt:string; readonly reason?:string; }
export interface EventScheduleAmendmentResult { readonly schedule:EventSchedule; readonly revision:ScheduleRevision; }
