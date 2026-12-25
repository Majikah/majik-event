export const EVENT_VISIBILITIES = Object.freeze([
  "public",
  "private",
  "unlisted",
] as const);
/** Supported publication visibility values for a MajikEvent. */
export type EventVisibility = (typeof EVENT_VISIBILITIES)[number];
