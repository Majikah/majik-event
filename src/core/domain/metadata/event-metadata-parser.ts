import { MajikMoney } from "@thezelijah/majik-money";
import type { EventImage } from "../content/event-image.js";
import type { SupportedEventImageMediaType } from "@majikah/majik-ticket";
import type {
  EventMetadata,
  EventMetadataExtension,
  EventMetadataExtensionParser,
  EventMetadataOptionalFields,
} from "./event-metadata.js";
import {
  assertHttpUrl,
  assertAllowedKeys,
  isIanaTimeZone,
  optionalValue,
  requireDataObject,
  requiredValue,
} from "../../validation/event-domain-common.js";

const NON_DISPLAY_AUTHORITY_KEYS = new Set([
  "status",
  "state",
  "lifecycle",
  "admission",
  "access",
  "payment",
  "paymentStatus",
  "ownership",
  "owner",
  "cancellation",
  "cancelled",
  "scheduleRevision",
  "onlineAccess",
  "joinUrl",
  "meetingUrl",
  "streamUrl",
]);
const RESERVED_KEYS = new Set([
  "name",
  "category",
  "startsAt",
  "endsAt",
  "timeZone",
  "color",
  "price",
  "venue",
  "image",
  "displayReference",
  "websiteUrl",
  "description",
  "organizer",
  "metadataRefreshUrl",
  "$majikEvent",
  ...NON_DISPLAY_AUTHORITY_KEYS,
]);
const MAX_ROOT_ENTRIES = 64;
const MAX_COLLECTION_ENTRIES = 256;
const MAX_DEPTH = 12;
const MAX_TEXT = 4096;
const MAX_IMAGE_BYTES = 65_536;
const RESERVED_TAGS = new Set([
  "MajikMoney",
  "MajikTicketBytes",
  "MajikEventWireValue",
]);
const SECRET_TOKENS = new Set([
  "seed",
  "seeds",
  "mnemonic",
  "mnemonics",
  "secret",
  "secrets",
  "passphrase",
  "passphrases",
  "password",
  "passwords",
  "passcode",
  "passcodes",
  "credential",
  "credentials",
  "token",
  "tokens",
]);
const SECRET_PAIRS = [
  ["private", "key"],
  ["secret", "key"],
  ["symmetric", "key"],
  ["encryption", "key"],
  ["decryption", "key"],
  ["signing", "key"],
  ["content", "key"],
  ["raw", "key"],
  ["shared", "secret"],
  ["derived", "secret"],
  ["recovery", "phrase"],
  ["recovery", "code"],
  ["api", "key"],
  ["api", "token"],
  ["client", "secret"],
  ["access", "token"],
  ["refresh", "token"],
  ["auth", "token"],
  ["bearer", "token"],
  ["session", "token"],
  ["device", "token"],
  ["verification", "token"],
  ["otp", "secret"],
  ["totp", "secret"],
];

function invalid(field: string, message: string): never {
  throw new TypeError(field + ": " + message);
}

function safeKey(key: string, field: string): void {
  const normalized = key
    .normalize("NFKC")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase();
  const tokens = normalized.split(/[^a-z0-9]+/).filter(Boolean);
  const suffix = tokens[tokens.length - 1];
  const referenceSuffix =
    suffix === "id" ||
    suffix === "ref" ||
    suffix === "reference" ||
    suffix === "fingerprint";
  const referenceTokens = referenceSuffix ? tokens.slice(0, -1) : tokens;
  const referencePair = SECRET_PAIRS.some(([first, second]) =>
    referenceTokens.some(
      (token, index) =>
        token === first && referenceTokens[index + 1] === second,
    ),
  );
  const referenceCompact = referenceTokens.join("");
  const referenceContainsSecret =
    referenceTokens.some((token) => SECRET_TOKENS.has(token)) ||
    referencePair ||
    [
      "privatekey",
      "secretkey",
      "keymaterial",
      "keybackup",
      "apikey",
      "apitoken",
    ].some((part) => referenceCompact.includes(part));
  if (referenceSuffix && !referenceContainsSecret) return;
  const pair = SECRET_PAIRS.some(([first, second]) =>
    tokens.some(
      (token, index) => token === first && tokens[index + 1] === second,
    ),
  );
  const compact = tokens.join("");
  if (
    tokens.some((token) => SECRET_TOKENS.has(token)) ||
    pair ||
    [
      "privatekey",
      "secretkey",
      "keymaterial",
      "keybackup",
      "apikey",
      "apitoken",
    ].some((part) => compact.includes(part))
  )
    invalid(
      field,
      "property names that indicate secret or reusable credentials are not permitted.",
    );
  if (
    key === "__proto__" ||
    key === "constructor" ||
    key === "prototype" ||
    key === "__type" ||
    key === "$majikEvent"
  ) {
    invalid(field, "reserved property names are not permitted.");
  }
}

function boundedText(value: unknown, field: string, max = MAX_TEXT): string {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.trim() !== value ||
    value.length > max ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value) ||
    /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(
      value,
    )
  )
    invalid(field, "must be a non-empty, well-formed bounded string.");
  return value;
}

function canonicalUtc(value: unknown, field: string): string {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)
  ) {
    invalid(
      field,
      "must be canonical UTC ISO 8601 with millisecond precision and trailing Z.",
    );
  }
  const timestamp = new Date(value);
  if (
    !Number.isFinite(timestamp.getTime()) ||
    timestamp.toISOString() !== value
  ) {
    invalid(field, "must be a valid canonical UTC timestamp.");
  }
  return value;
}

function parsePrice(value: unknown): MajikMoney {
  if (!(value instanceof MajikMoney))
    invalid("price", "must be a MajikMoney instance.");
  try {
    const data = value.toJSON();
    if (
      typeof data.amount !== "string" ||
      data.amount.length > MAX_TEXT ||
      !/^-?(?:0|[1-9]\d*)$/.test(data.amount) ||
      typeof data.currency !== "string" ||
      !/^[A-Z]{3}$/.test(data.currency)
    )
      invalid(
        "price",
        "must contain an exact minor-unit amount and ISO currency code.",
      );
    const copy = MajikMoney.parseFromJSON(data);
    const roundTrip = copy.toJSON();
    if (
      roundTrip.amount !== data.amount ||
      roundTrip.currency !== data.currency
    ) {
      invalid("price", "must round-trip exactly through MajikMoney JSON.");
    }
    // MajikMoney is an immutable value object with private state; freezing its
    // wrapper erases TypeScript's private-member compatibility in Readonly<T>.
    return copy;
  } catch (cause) {
    if (cause instanceof TypeError && cause.message.startsWith("price:"))
      throw cause;
    invalid("price", "contains an unsupported MajikMoney value.");
  }
}

function parseVenue(value: unknown): EventMetadataOptionalFields["venue"] {
  if (value === "online") return value;
  const source = requireDataObject(value, "metadata.venue");
  const allowed = [
    "name",
    "street",
    "area",
    "city",
    "state",
    "postalCode",
    "country",
    "countryCode",
    "latitude",
    "longitude",
  ];
  assertAllowedKeys(source, allowed, "metadata.venue");
  if (Object.keys(source).length === 0)
    invalid(
      "venue",
      "a physical venue must contain at least one address field.",
    );
  const output: Record<string, unknown> = {};
  for (const key of allowed) {
    const item = optionalValue(source, key);
    if (item === undefined) continue;
    if (key === "latitude" || key === "longitude") {
      const min = key === "latitude" ? -90 : -180;
      const max = key === "latitude" ? 90 : 180;
      if (
        typeof item !== "number" ||
        !Number.isFinite(item) ||
        item < min ||
        item > max ||
        Math.round(item * 10_000_000) / 10_000_000 !== item
      ) {
        invalid(
          "venue." + key,
          "must be a finite coordinate with at most seven decimal places.",
        );
      }
      output[key] = item;
      continue;
    }
    if (key === "countryCode") {
      const code = boundedText(item, "venue.countryCode", 2);
      if (!/^[A-Z]{2}$/.test(code))
        invalid(
          "venue.countryCode",
          "must be an uppercase ISO 3166-1 alpha-2 code.",
        );
      output[key] = code;
      continue;
    }
    output[key] = boundedText(item, "venue." + key, 512);
  }
  if ((output.latitude === undefined) !== (output.longitude === undefined)) {
    invalid("venue", "latitude and longitude must be supplied together.");
  }
  return Object.freeze(output) as EventMetadataOptionalFields["venue"];
}

function decodeBase64(input: string): Uint8Array {
  const alphabet =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const outputLength =
    (input.length / 4) * 3 -
    (input.endsWith("==") ? 2 : input.endsWith("=") ? 1 : 0);
  const padding = input.endsWith("==") ? 2 : input.endsWith("=") ? 1 : 0;
  const finalSextet = alphabet.indexOf(
    input[input.length - (padding === 2 ? 3 : 2)]!,
  );
  if (
    (padding === 2 && (finalSextet & 0x0f) !== 0) ||
    (padding === 1 && (finalSextet & 0x03) !== 0)
  ) {
    invalid("image.data", "must use canonical Base64 padding bits.");
  }
  const output = new Uint8Array(outputLength);
  let offset = 0;
  for (let index = 0; index < input.length; index += 4) {
    const a = alphabet.indexOf(input[index]!);
    const b = alphabet.indexOf(input[index + 1]!);
    const c =
      input[index + 2] === "=" ? 0 : alphabet.indexOf(input[index + 2]!);
    const d =
      input[index + 3] === "=" ? 0 : alphabet.indexOf(input[index + 3]!);
    const combined = (a << 18) | (b << 12) | (c << 6) | d;
    if (offset < output.length) output[offset++] = (combined >>> 16) & 0xff;
    if (offset < output.length) output[offset++] = (combined >>> 8) & 0xff;
    if (offset < output.length) output[offset++] = combined & 0xff;
  }
  return output;
}

function assertImageSignature(bytes: Uint8Array, mediaType: string): void {
  const ascii = (start: number, end: number): string =>
    String.fromCharCode(...bytes.subarray(start, end));
  const valid =
    (mediaType === "image/jpeg" &&
      bytes.length >= 3 &&
      bytes[0] === 0xff &&
      bytes[1] === 0xd8 &&
      bytes[2] === 0xff) ||
    (mediaType === "image/png" &&
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      ascii(1, 4) === "PNG" &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a) ||
    (mediaType === "image/webp" &&
      bytes.length >= 12 &&
      ascii(0, 4) === "RIFF" &&
      ascii(8, 12) === "WEBP") ||
    (mediaType === "image/avif" &&
      bytes.length >= 12 &&
      ascii(4, 8) === "ftyp" &&
      (ascii(8, 12) === "avif" || ascii(8, 12) === "avis"));
  if (!valid)
    invalid(
      "image.data",
      "binary content does not match its declared media type.",
    );
}

function parseImage(value: unknown): EventImage {
  const source = requireDataObject(value, "metadata.image");
  const type = requiredValue(source, "type");
  if (type === "url") {
    assertAllowedKeys(source, ["type", "url"], "metadata.image");
    return Object.freeze({
      type,
      url: assertHttpUrl(requiredValue(source, "url"), "metadata.image.url"),
    });
  }
  if (type !== "binary" && type !== "base64")
    invalid("image.type", "must be url, binary, or base64.");
  assertAllowedKeys(source, ["type", "mediaType", "data"], "metadata.image");
  const mediaType = boundedText(
    requiredValue(source, "mediaType"),
    "metadata.image.mediaType",
    64,
  );
  if (
    !["image/jpeg", "image/png", "image/webp", "image/avif"].includes(mediaType)
  ) {
    invalid("image.mediaType", "is not a supported raster media type.");
  }
  const data = requiredValue(source, "data");
  let bytes: Uint8Array;
  if (type === "binary") {
    if (
      !(data instanceof Uint8Array) ||
      Object.getPrototypeOf(data) !== Uint8Array.prototype
    ) {
      invalid("image.data", "binary images must use a plain Uint8Array.");
    }
    if (data.byteLength === 0 || data.byteLength > MAX_IMAGE_BYTES) {
      invalid(
        "image.data",
        "embedded image exceeds MajikTicket's 64 KiB metadata limit.",
      );
    }
    bytes = Uint8Array.from(data);
  } else {
    if (
      typeof data !== "string" ||
      data.length === 0 ||
      data.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4 ||
      data.length % 4 !== 0 ||
      !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(
        data,
      )
    )
      invalid("image.data", "must be bounded canonical padded Base64.");
    bytes = decodeBase64(data);
  }
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_IMAGE_BYTES) {
    invalid(
      "image.data",
      "embedded image exceeds MajikTicket's 64 KiB metadata limit.",
    );
  }
  assertImageSignature(bytes, mediaType);
  return type === "binary"
    ? Object.freeze({
        type,
        mediaType: mediaType as SupportedEventImageMediaType,
        data: bytes,
      })
    : Object.freeze({
        type,
        mediaType: mediaType as SupportedEventImageMediaType,
        data: data as string,
      });
}

function parseOrganizer(
  value: unknown,
): EventMetadataOptionalFields["organizer"] {
  const source = requireDataObject(value, "metadata.organizer");
  assertAllowedKeys(source, ["name", "websiteUrl"], "metadata.organizer");
  const name = boundedText(
    requiredValue(source, "name"),
    "metadata.organizer.name",
    512,
  );
  const websiteUrl = optionalValue(source, "websiteUrl");
  return Object.freeze({
    name,
    ...(websiteUrl === undefined
      ? {}
      : {
          websiteUrl: assertHttpUrl(
            websiteUrl,
            "metadata.organizer.websiteUrl",
          ),
        }),
  });
}

function validateAndCloneJson(
  value: unknown,
  field: string,
  depth: number,
  ancestors: Set<object>,
): unknown {
  if (depth > MAX_DEPTH) invalid(field, "exceeds the metadata nesting limit.");
  if (value === null || typeof value === "boolean") return value;
  if (typeof value === "string") return boundedText(value, field);
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) invalid(field, "must be a safe integer.");
    return value;
  }
  if (typeof value !== "object" || value === null)
    invalid(field, "must be JSON-compatible.");
  if (ancestors.has(value)) invalid(field, "must not contain cycles.");
  ancestors.add(value);
  try {
    if (Array.isArray(value)) {
      if (
        Object.getPrototypeOf(value) !== Array.prototype ||
        value.length > MAX_COLLECTION_ENTRIES
      ) {
        invalid(field, "must be an ordinary bounded array.");
      }
      const ownKeys = Reflect.ownKeys(value);
      if (ownKeys.length !== value.length + 1 || !ownKeys.includes("length")) {
        invalid(field, "array must be dense and cannot have extra properties.");
      }
      const result: unknown[] = [];
      for (let index = 0; index < value.length; index += 1) {
        const descriptor = Object.getOwnPropertyDescriptor(
          value,
          String(index),
        );
        if (!descriptor || !("value" in descriptor) || !descriptor.enumerable) {
          invalid(
            field,
            "array entries must be own enumerable data properties.",
          );
        }
        result.push(
          validateAndCloneJson(
            descriptor.value,
            field + "[" + index + "]",
            depth + 1,
            ancestors,
          ),
        );
      }
      return Object.freeze(result);
    }
    const source = requireDataObject(value, field);
    const keys = Reflect.ownKeys(source);
    if (keys.length > MAX_COLLECTION_ENTRIES)
      invalid(field, "contains too many object entries.");
    const output: Record<string, unknown> = {};
    for (const property of keys) {
      if (typeof property !== "string")
        invalid(field, "cannot contain symbol keys.");
      const key = boundedText(property, field + " key", 128);
      safeKey(key, field + "." + key);
      output[key] = validateAndCloneJson(
        requiredValue(source, key),
        field + "." + key,
        depth + 1,
        ancestors,
      );
    }
    if (typeof output.__type === "string" && RESERVED_TAGS.has(output.__type)) {
      invalid(field, "uses a reserved metadata serialization tag.");
    }
    return Object.freeze(output);
  } finally {
    ancestors.delete(value);
  }
}

function parseCustomFields<TCustom extends EventMetadataExtension>(
  value: unknown,
  extensionParser?: EventMetadataExtensionParser<TCustom>,
): TCustom {
  const source = requireDataObject(value, "metadata extensions");
  const custom: Record<string, unknown> = {};
  for (const property of Reflect.ownKeys(source)) {
    if (typeof property !== "string")
      invalid("metadata extensions", "cannot contain symbol keys.");
    if (RESERVED_KEYS.has(property))
      invalid(
        property,
        "custom metadata cannot shadow a built-in event field.",
      );
    safeKey(property, "metadata." + property);
    custom[property] = validateAndCloneJson(
      requiredValue(source, property),
      "metadata." + property,
      0,
      new Set(),
    );
  }
  if (Object.keys(custom).length > MAX_ROOT_ENTRIES)
    invalid("metadata extensions", "contains too many custom fields.");
  const frozen = Object.freeze(custom);
  const parsed =
    extensionParser === undefined ? frozen : extensionParser(frozen);
  const normalized: Record<string, unknown> = {};
  const parsedSource = requireDataObject(parsed, "parsed metadata extensions");
  for (const property of Reflect.ownKeys(parsedSource)) {
    if (typeof property !== "string" || RESERVED_KEYS.has(property)) {
      invalid(
        "metadata extensions",
        "extension parser returned a reserved or invalid field.",
      );
    }
    safeKey(property, "metadata." + property);
    normalized[property] = validateAndCloneJson(
      requiredValue(parsedSource, property),
      "metadata." + property,
      0,
      new Set(),
    );
  }
  if (Object.keys(normalized).length > MAX_ROOT_ENTRIES) {
    invalid("metadata extensions", "contains too many custom fields.");
  }
  return Object.freeze(normalized) as TCustom;
}

/** Parse and freeze custom event extensions without allowing built-in key collisions. */
export function parseEventMetadataExtensions<
  TCustom extends EventMetadataExtension,
>(
  value: unknown,
  extensionParser?: EventMetadataExtensionParser<TCustom>,
): TCustom {
  return parseCustomFields<TCustom>(value, extensionParser);
}

/** Validate untrusted display metadata and return a detached immutable value. */
export function parseEventMetadata<
  TCustom extends EventMetadataExtension = Record<never, never>,
>(
  input: unknown,
  extensionParser?: EventMetadataExtensionParser<TCustom>,
): EventMetadata<TCustom> {
  const source = requireDataObject(input, "Event metadata");
  const keys = Reflect.ownKeys(source);
  if (keys.length > MAX_ROOT_ENTRIES)
    invalid("metadata", "contains too many root entries.");
  const customInput = Object.create(null) as Record<string, unknown>;
  for (const property of keys) {
    if (typeof property !== "string")
      invalid("metadata", "cannot contain symbol keys.");
    if (NON_DISPLAY_AUTHORITY_KEYS.has(property)) {
      invalid(
        "metadata." + property,
        "is authority-bearing and is not permitted in display-only event metadata.",
      );
    }
    if (!RESERVED_KEYS.has(property)) {
      customInput[property] = requiredValue(source, property);
    }
  }
  const custom = parseCustomFields<TCustom>(customInput, extensionParser);
  const name = boundedText(requiredValue(source, "name"), "metadata.name", 512);
  const output: Record<string, unknown> = { name };
  const category = optionalValue(source, "category");
  if (category !== undefined) {
    if (typeof category !== "string") invalid("category", "must be a string.");
    if (
      !/^[a-z][a-z0-9-]{0,62}:[a-z][a-z0-9-]{0,62}$/.test(category) &&
      ![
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
      ].includes(category)
    ) {
      invalid("category", "must be a built-in or namespaced event category.");
    }
    output.category = category;
  }
  if (Object.prototype.hasOwnProperty.call(source, "metadataRefreshUrl")) {
    invalid(
      "metadataRefreshUrl",
      "is reserved by MajikTicket and is not part of MajikEvent EventMetadata V1.",
    );
  }
  const startsAt = optionalValue(source, "startsAt");
  if (startsAt !== undefined)
    output.startsAt = canonicalUtc(startsAt, "metadata.startsAt");
  const endsAt = optionalValue(source, "endsAt");
  if (endsAt !== undefined) {
    output.endsAt = canonicalUtc(endsAt, "metadata.endsAt");
    if (
      output.startsAt !== undefined &&
      Date.parse(output.endsAt as string) <=
        Date.parse(output.startsAt as string)
    ) {
      invalid("endsAt", "must be later than startsAt.");
    }
  }
  const timeZone = optionalValue(source, "timeZone");
  if (timeZone !== undefined) {
    boundedText(timeZone, "metadata.timeZone", 128);
    if (!isIanaTimeZone(timeZone))
      invalid("timeZone", "must be a recognized IANA time-zone identifier.");
    output.timeZone = timeZone;
  }
  const color = optionalValue(source, "color");
  if (color !== undefined) {
    if (typeof color !== "string" || !/^#[0-9a-fA-F]{6}$/.test(color))
      invalid("color", "must be a six-digit hexadecimal color.");
    output.color = color.toUpperCase();
  }
  const price = optionalValue(source, "price");
  if (price !== undefined) output.price = parsePrice(price);
  const venue = optionalValue(source, "venue");
  if (venue !== undefined) output.venue = parseVenue(venue);
  const image = optionalValue(source, "image");
  if (image !== undefined) output.image = parseImage(image);
  const displayReference = optionalValue(source, "displayReference");
  if (displayReference !== undefined)
    output.displayReference = boundedText(
      displayReference,
      "metadata.displayReference",
      256,
    );
  const websiteUrl = optionalValue(source, "websiteUrl");
  if (websiteUrl !== undefined)
    output.websiteUrl = assertHttpUrl(websiteUrl, "metadata.websiteUrl");
  const description = optionalValue(source, "description");
  if (description !== undefined)
    output.description = boundedText(
      description,
      "metadata.description",
      MAX_TEXT,
    );
  const organizer = optionalValue(source, "organizer");
  if (organizer !== undefined) output.organizer = parseOrganizer(organizer);
  for (const [key, value] of Object.entries(custom)) {
    Object.defineProperty(output, key, {
      value,
      enumerable: true,
      configurable: false,
      writable: false,
    });
  }
  if (Object.keys(output).length > MAX_ROOT_ENTRIES) {
    invalid("metadata", "contains too many root entries.");
  }
  return Object.freeze(output) as EventMetadata<TCustom>;
}
