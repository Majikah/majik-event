/** Append-only revision metadata for schedule changes. */
export interface ScheduleRevision {
  readonly revision: number;
  readonly previousRevision?: number;
  readonly occurredAt?: string;
  readonly reason?: string;
}
