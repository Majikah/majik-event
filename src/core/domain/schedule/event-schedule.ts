import type {EventDate,EventDateInput} from "./event-date.js";
import type {EventSession,EventSessionInput} from "./event-session.js";
import type {ScheduleRevision} from "./schedule-revision.js";
export interface EventScheduleInput { readonly timeZone:string; readonly dates:readonly EventDateInput[]; readonly sessions?:readonly EventSessionInput[]; }
export interface EventSchedule { readonly timeZone:string; readonly dates:readonly EventDate[]; readonly sessions:readonly EventSession[]; readonly revision:number; readonly history:readonly ScheduleRevision[]; }
