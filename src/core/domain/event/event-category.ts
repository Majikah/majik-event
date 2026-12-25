export const BUILT_IN_EVENT_CATEGORIES = Object.freeze([
  "concert",
  "theater",
  "movie-house",
  "club",
  "seminar",
  "contest",
  "conference",
  "festival",
  "workshop",
  "meetup",
  "other",
] as const);
/** Public type describing built in event category in the MajikEvent domain. */
export type BuiltInEventCategory = (typeof BUILT_IN_EVENT_CATEGORIES)[number];
declare const customEventCategoryBrand: unique symbol;
/** Public type describing custom event category in the MajikEvent domain. */
export type CustomEventCategory = string & {
  readonly [customEventCategoryBrand]: true;
};
/** A custom category is a validated namespaced identifier such as "acme:community-gathering". */
export type EventCategory = BuiltInEventCategory | CustomEventCategory;
