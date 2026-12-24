import type {
  EventContent,
  EventContentInput,
} from "../domain/content/event-content.js";
import type { EventImage } from "../domain/content/event-image.js";
import type { EventOrganizer } from "../domain/content/event-organizer.js";
import type { EventHost } from "../domain/content/event-host.js";
import type { EventSponsor } from "../domain/content/event-sponsor.js";
import type { EventTag } from "../domain/content/event-tag.js";
import type { EventSocialLink } from "../domain/content/event-social-link.js";
import {
  assertAllowedKeys,
  assertHttpUrl,
  boundedString,
  optionalString,
  optionalValue,
  requireDataObject,
  requiredValue,
} from "./event-domain-common.js";
function parseImage(value: unknown): EventImage {
  const s = requireDataObject(value, "Event image"),
    type = requiredValue(s, "type");
  if (type === "url") {
    assertAllowedKeys(s, ["type", "url"], "URL image");
    return Object.freeze({
      type,
      url: assertHttpUrl(requiredValue(s, "url"), "image url"),
    });
  }
  if (type === "binary" || type === "base64") {
    assertAllowedKeys(s, ["type", "mediaType", "data"], "Embedded image");
    const mediaType = requiredValue(s, "mediaType");
    if (
      mediaType !== "image/jpeg" &&
      mediaType !== "image/png" &&
      mediaType !== "image/webp" &&
      mediaType !== "image/avif"
    )
      throw new TypeError("Image mediaType is unsupported.");
    const data = requiredValue(s, "data");
    if (type === "binary") {
      if (
        !(data instanceof Uint8Array) ||
        data.byteLength === 0 ||
        data.byteLength > 8 * 1024 * 1024
      )
        throw new TypeError("Binary event images must be 1 byte to 8 MiB.");
      return Object.freeze({ type, mediaType, data: data.slice() });
    }
    if (
      typeof data !== "string" ||
      data.length === 0 ||
      data.length > 12 * 1024 * 1024 ||
      !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(
        data,
      )
    )
      throw new TypeError("Base64 event image data is invalid or too large.");
    return Object.freeze({ type, mediaType, data });
  }
  throw new TypeError("Event image type must be url, binary, or base64.");
}
function parseArray<T>(
  value: unknown,
  label: string,
  max: number,
  parser: (entry: unknown) => T,
): readonly T[] {
  if (!Array.isArray(value) || value.length > max)
    throw new TypeError(
      label + " must be an array with at most " + max + " entries.",
    );
  return Object.freeze(value.map(parser));
}
function parseOrganizer(value: unknown): EventOrganizer {
  const s = requireDataObject(value, "Organizer");
  assertAllowedKeys(s, ["organizerId", "name", "websiteUrl"], "Organizer");
  const organizerId = boundedString(
      requiredValue(s, "organizerId"),
      "organizerId",
      128,
    ),
    name = boundedString(requiredValue(s, "name"), "name", 256),
    u = optionalString(s, "websiteUrl", 2048);
  return Object.freeze({
    organizerId,
    name,
    ...(u === undefined ? {} : { websiteUrl: assertHttpUrl(u, "websiteUrl") }),
  });
}
function parseHost(value: unknown): EventHost {
  const s = requireDataObject(value, "Host");
  assertAllowedKeys(s, ["hostId", "name", "role", "websiteUrl"], "Host");
  const hostId = boundedString(requiredValue(s, "hostId"), "hostId", 128),
    name = boundedString(requiredValue(s, "name"), "name", 256),
    role = optionalString(s, "role", 128),
    u = optionalString(s, "websiteUrl", 2048);
  return Object.freeze({
    hostId,
    name,
    ...(role === undefined ? {} : { role }),
    ...(u === undefined ? {} : { websiteUrl: assertHttpUrl(u, "websiteUrl") }),
  });
}
function parseSponsor(value: unknown): EventSponsor {
  const s = requireDataObject(value, "Sponsor");
  assertAllowedKeys(
    s,
    ["sponsorId", "name", "sponsorshipLevel", "websiteUrl"],
    "Sponsor",
  );
  const sponsorId = boundedString(
      requiredValue(s, "sponsorId"),
      "sponsorId",
      128,
    ),
    name = boundedString(requiredValue(s, "name"), "name", 256),
    level = optionalString(s, "sponsorshipLevel", 128),
    u = optionalString(s, "websiteUrl", 2048);
  return Object.freeze({
    sponsorId,
    name,
    ...(level === undefined ? {} : { sponsorshipLevel: level }),
    ...(u === undefined ? {} : { websiteUrl: assertHttpUrl(u, "websiteUrl") }),
  });
}
function parseTag(value: unknown): EventTag {
  const s = requireDataObject(value, "Event tag");
  assertAllowedKeys(s, ["tagId", "value", "namespace"], "Event tag");
  const tagId = boundedString(requiredValue(s, "tagId"), "tagId", 128),
    tagValue = boundedString(requiredValue(s, "value"), "value", 128),
    namespace = optionalString(s, "namespace", 128);
  return Object.freeze({
    tagId,
    value: tagValue,
    ...(namespace === undefined ? {} : { namespace }),
  });
}
function parseSocialLink(value: unknown): EventSocialLink {
  const s = requireDataObject(value, "Social link");
  assertAllowedKeys(s, ["platform", "url", "label"], "Social link");
  const platform = boundedString(requiredValue(s, "platform"), "platform", 64),
    url = assertHttpUrl(requiredValue(s, "url"), "social link url"),
    label = optionalString(s, "label", 128);
  return Object.freeze({
    platform,
    url,
    ...(label === undefined ? {} : { label }),
  });
}
export function parseEventContent(value: unknown): EventContent {
  const s = requireDataObject(value, "Event content");
  assertAllowedKeys(
    s,
    ["organizers", "hosts", "sponsors", "tags", "images", "socialLinks"],
    "Event content",
  );
  const arr = (key: string): unknown => {
    const value = optionalValue(s, key);
    return value === undefined ? [] : value;
  };
  const organizers = parseArray<EventOrganizer>(
      arr("organizers"),
      "organizers",
      64,
      parseOrganizer,
    ),
    hosts = parseArray<EventHost>(arr("hosts"), "hosts", 128, parseHost),
    sponsors = parseArray<EventSponsor>(
      arr("sponsors"),
      "sponsors",
      128,
      parseSponsor,
    ),
    tags = parseArray<EventTag>(arr("tags"), "tags", 256, parseTag),
    images = parseArray<EventImage>(arr("images"), "images", 32, parseImage),
    socialLinks = parseArray<EventSocialLink>(
      arr("socialLinks"),
      "social links",
      64,
      parseSocialLink,
    );
  const unique = <T extends object, K extends keyof T>(
    items: readonly T[],
    key: K,
    label: string,
  ): void => {
    const values = items.map((item) => item[key]);
    if (new Set(values).size !== values.length)
      throw new TypeError(label + " IDs must be unique.");
  };
  unique(organizers, "organizerId", "Organizer");
  unique(hosts, "hostId", "Host");
  unique(sponsors, "sponsorId", "Sponsor");
  unique(tags, "tagId", "Tag");
  return Object.freeze({
    organizers,
    hosts,
    sponsors,
    tags,
    images,
    socialLinks,
  });
}
export function mergeEventContent(
  current: EventContent,
  update: EventContentInput,
): EventContent {
  const s = requireDataObject(update, "Event content update");
  assertAllowedKeys(
    s,
    ["organizers", "hosts", "sponsors", "tags", "images", "socialLinks"],
    "Event content update",
  );
  const candidate: Record<string, unknown> = {};
  for (const key of [
    "organizers",
    "hosts",
    "sponsors",
    "tags",
    "images",
    "socialLinks",
  ] as const) {
    const value = optionalValue(s, key);
    candidate[key] = value === undefined ? current[key] : value;
  }
  return parseEventContent(candidate);
}
