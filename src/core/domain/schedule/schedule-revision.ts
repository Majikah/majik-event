export interface ScheduleRevision {
  readonly revision: number;
  readonly previousRevision?: number;
  readonly occurredAt?: string;
  readonly reason?: string;
}
