export const EVENT_STATUSES = Object.freeze([
  "draft",
  "scheduled",
  "ongoing",
  "postponed",
  "moved",
  "cancelled",
  "completed",
] as const);

export type EventStatus = (typeof EVENT_STATUSES)[number];
