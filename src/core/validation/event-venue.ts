import type { EventPhysicalAddress } from "../domain/venue/physical-venue.js";
import type {
  EventVenue,
  EventVenueInput,
} from "../domain/venue/event-venue.js";
import {
  assertAllowedKeys,
  assertHttpUrl,
  boundedString,
  optionalString,
  positiveInteger,
  requireDataObject,
  requiredValue,
} from "./event-domain-common.js";

function parseAddress(value: unknown): EventPhysicalAddress {
  const s = requireDataObject(value, "Physical venue address");
  assertAllowedKeys(
    s,
    [
      "street",
      "area",
      "city",
      "region",
      "postalCode",
      "country",
      "countryCode",
      "latitude",
      "longitude",
    ],
    "Physical venue address",
  );
  const city = boundedString(requiredValue(s, "city"), "city", 256);
  const country = boundedString(requiredValue(s, "country"), "country", 128);
  const street = optionalString(s, "street", 256),
    area = optionalString(s, "area", 256),
    region = optionalString(s, "region", 256),
    postalCode = optionalString(s, "postalCode", 32);
  const countryCode = optionalString(s, "countryCode", 2);
  if (countryCode !== undefined && !/^[A-Z]{2}$/.test(countryCode))
    throw new TypeError(
      "countryCode must be an uppercase ISO 3166-1 alpha-2 code.",
    );
  const lat = s.latitude,
    lon = s.longitude;
  if (
    lat !== undefined &&
    (typeof lat !== "number" || !Number.isFinite(lat) || lat < -90 || lat > 90)
  )
    throw new TypeError("latitude must be between -90 and 90.");
  if (
    lon !== undefined &&
    (typeof lon !== "number" ||
      !Number.isFinite(lon) ||
      lon < -180 ||
      lon > 180)
  )
    throw new TypeError("longitude must be between -180 and 180.");
  if ((lat === undefined) !== (lon === undefined))
    throw new TypeError("latitude and longitude must be supplied together.");
  return Object.freeze({
    ...(street === undefined ? {} : { street }),
    ...(area === undefined ? {} : { area }),
    city,
    ...(region === undefined ? {} : { region }),
    ...(postalCode === undefined ? {} : { postalCode }),
    country,
    ...(countryCode === undefined ? {} : { countryCode }),
    ...(lat === undefined
      ? {}
      : { latitude: lat as number, longitude: lon as number }),
  });
}
export function parseEventVenue(value: unknown, revision = 1): EventVenue {
  const s = requireDataObject(value, "Event venue");
  const type = requiredValue(s, "type");
  const common = ["type", "venueId", "name"];
  const venueId = boundedString(requiredValue(s, "venueId"), "venueId", 128);
  const name = boundedString(requiredValue(s, "name"), "name", 256);
  if (type === "physical") {
    assertAllowedKeys(s, [...common, "address"], "Physical venue");
    return Object.freeze({
      type,
      venueId,
      name,
      address: parseAddress(requiredValue(s, "address")),
      revision: positiveInteger(revision, "venue revision"),
    });
  }
  if (type === "online") {
    assertAllowedKeys(
      s,
      [...common, "platform", "publicInfoUrl"],
      "Online venue",
    );
    const platform = boundedString(
      requiredValue(s, "platform"),
      "platform",
      128,
    );
    const publicInfoUrl =
      s.publicInfoUrl === undefined
        ? undefined
        : assertHttpUrl(s.publicInfoUrl, "publicInfoUrl");
    return Object.freeze({
      type,
      venueId,
      name,
      platform,
      ...(publicInfoUrl === undefined ? {} : { publicInfoUrl }),
      revision: positiveInteger(revision, "venue revision"),
    });
  }
  if (type === "hybrid") {
    assertAllowedKeys(
      s,
      [...common, "physical", "platform", "publicInfoUrl"],
      "Hybrid venue",
    );
    const physical = parseAddress(requiredValue(s, "physical"));
    const platform = boundedString(
      requiredValue(s, "platform"),
      "platform",
      128,
    );
    const publicInfoUrl =
      s.publicInfoUrl === undefined
        ? undefined
        : assertHttpUrl(s.publicInfoUrl, "publicInfoUrl");
    return Object.freeze({
      type,
      venueId,
      name,
      physical,
      platform,
      ...(publicInfoUrl === undefined ? {} : { publicInfoUrl }),
      revision: positiveInteger(revision, "venue revision"),
    });
  }
  throw new TypeError("Venue type must be physical, online, or hybrid.");
}
export function nextEventVenue(
  current: EventVenue | undefined,
  input: EventVenueInput,
): EventVenue {
  const revision = (current?.revision ?? 0) + 1;
  return parseEventVenue(input, revision);
}
