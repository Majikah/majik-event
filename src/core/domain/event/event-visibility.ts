export const EVENT_VISIBILITIES = Object.freeze([
  "public",
  "private",
  "unlisted",
] as const);
export type EventVisibility = (typeof EVENT_VISIBILITIES)[number];
