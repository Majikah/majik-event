import type { EventCategory } from "../domain/event/event-category.js";
import type {
  EventDetails,
  EventDetailsInput,
  EventDetailsUpdate,
} from "../domain/event/event-details.js";
import type { EventVisibility } from "../domain/event/event-visibility.js";
import { BUILT_IN_EVENT_CATEGORIES } from "../domain/event/event-category.js";
import { EVENT_VISIBILITIES } from "../domain/event/event-visibility.js";
import {
  assertHttpUrl,
  assertAllowedKeys,
  boundedString,
  optionalString,
  optionalValue,
  requireDataObject,
  requiredValue,
} from "./event-domain-common.js";
const DETAIL_KEYS = [
  "name",
  "description",
  "summary",
  "websiteUrl",
  "displayReference",
  "color",
] as const;
export function parseEventDetails(input: unknown): EventDetails {
  const s = requireDataObject(input, "Event details");
  assertAllowedKeys(s, DETAIL_KEYS, "Event details");
  const name = boundedString(requiredValue(s, "name"), "name", 256),
    description = optionalString(s, "description", 10000),
    summary = optionalString(s, "summary", 1000);
  const websiteValue = optionalValue(s, "websiteUrl"),
    websiteUrl =
      websiteValue === undefined
        ? undefined
        : assertHttpUrl(websiteValue, "websiteUrl");
  const displayReference = optionalString(s, "displayReference", 256),
    colorValue = optionalValue(s, "color");
  if (
    colorValue !== undefined &&
    (typeof colorValue !== "string" || !/^#[0-9a-fA-F]{6}$/.test(colorValue))
  )
    throw new TypeError("color must be a six-digit hexadecimal color.");
  return Object.freeze({
    name,
    ...(description === undefined ? {} : { description }),
    ...(summary === undefined ? {} : { summary }),
    ...(websiteUrl === undefined ? {} : { websiteUrl }),
    ...(displayReference === undefined ? {} : { displayReference }),
    ...(colorValue === undefined ? {} : { color: colorValue.toUpperCase() }),
  });
}
export function updateEventDetails(
  current: EventDetails,
  update: EventDetailsUpdate,
): EventDetails {
  const s = requireDataObject(update, "Event details update");
  assertAllowedKeys(s, DETAIL_KEYS, "Event details update");
  const patch: Record<string, unknown> = {};
  for (const key of DETAIL_KEYS) {
    const value = optionalValue(s, key);
    if (value !== undefined) patch[key] = value;
  }
  return parseEventDetails({ ...current, ...patch });
}
export function parseEventCategory(value: unknown): EventCategory {
  if (typeof value !== "string")
    throw new TypeError("Event category must be a string.");
  if ((BUILT_IN_EVENT_CATEGORIES as readonly string[]).includes(value))
    return value as EventCategory;
  if (!/^[a-z][a-z0-9-]{0,62}:[a-z][a-z0-9-]{0,62}$/.test(value))
    throw new TypeError(
      "Custom event category must use a namespaced lowercase identifier.",
    );
  return value as EventCategory;
}
export function parseEventVisibility(value: unknown): EventVisibility {
  if (
    typeof value !== "string" ||
    !(EVENT_VISIBILITIES as readonly string[]).includes(value)
  )
    throw new TypeError(
      "Event visibility must be public, private, or unlisted.",
    );
  return value as EventVisibility;
}
export function parseEventDetailsInput(input: EventDetailsInput): EventDetails {
  return parseEventDetails(input);
}
