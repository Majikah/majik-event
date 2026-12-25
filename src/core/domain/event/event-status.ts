export const EVENT_STATUSES = Object.freeze([
  "draft",
  "scheduled",
  "ongoing",
  "postponed",
  "moved",
  "cancelled",
  "completed",
] as const);

/** Supported lifecycle status values for a MajikEvent occurrence. */
export type EventStatus = (typeof EVENT_STATUSES)[number];
