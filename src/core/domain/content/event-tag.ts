export interface EventTag {
  readonly tagId: string;
  readonly value: string;
  readonly namespace?: string;
}
export type EventTagInput = EventTag;
