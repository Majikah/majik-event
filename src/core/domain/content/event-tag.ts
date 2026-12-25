/** Public interface describing event tag in the MajikEvent domain. */
export interface EventTag {
  readonly tagId: string;
  readonly value: string;
  readonly namespace?: string;
}
/** Validated input shape for event tag operations. */
export type EventTagInput = EventTag;
