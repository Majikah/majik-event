import type { MajikKeyJSON } from "@majikah/majik-key";
import { isTicketDigest, parseTicketDigest } from "@majikah/majik-ticket";
import {
  EVENT_PROTOCOL_V1,
  parseEventProtocolDescriptor,
  type EventProtocolDescriptor,
} from "../types.js";
import { InvalidEventProtocolError } from "../errors.js";
import type { EventProtocolV1Document } from "./snapshot.js";

const MAX_EVENT_BYTES = 32 * 1024 * 1024;
const MAX_JSON_DEPTH = 64;
const MAX_JSON_NODES = 1_000_000;
const MAX_JSON_STRING_LENGTH = 8 * 1024 * 1024;
const WIRE_TAG = "$majikEvent";
const BASE64_ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function assertWellFormedString(value: string, field: string): void {
  if (/\uD800(?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])\uDC00/.test(value)) {
    throw new InvalidEventProtocolError(
      field + " contains an unpaired UTF-16 surrogate.",
    );
  }
}

function encodeBase64(bytes: Uint8Array): string {
  let result = "";
  for (let index = 0; index < bytes.length; index += 3) {
    const a = bytes[index]!;
    const hasB = index + 1 < bytes.length;
    const hasC = index + 2 < bytes.length;
    const b = hasB ? bytes[index + 1]! : 0;
    const c = hasC ? bytes[index + 2]! : 0;
    result += BASE64_ALPHABET[a >>> 2];
    result += BASE64_ALPHABET[((a & 3) << 4) | (b >>> 4)];
    result += hasB ? BASE64_ALPHABET[((b & 15) << 2) | (c >>> 6)] : "=";
    result += hasC ? BASE64_ALPHABET[c & 63] : "=";
  }
  return result;
}

function decodeBase64(value: unknown): Uint8Array {
  if (
    typeof value !== "string" ||
    value.length % 4 !== 0 ||
    !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(
      value,
    )
  ) {
    throw new InvalidEventProtocolError(
      "Encoded byte strings must use canonical padded Base64.",
    );
  }
  const padding = value.endsWith("==") ? 2 : value.endsWith("=") ? 1 : 0;
  const lastIndex = value.length - (padding === 2 ? 3 : 2);
  const finalSextet =
    value.length === 0 ? 0 : BASE64_ALPHABET.indexOf(value[lastIndex]!);
  if (
    (padding === 2 && (finalSextet & 15) !== 0) ||
    (padding === 1 && (finalSextet & 3) !== 0)
  ) {
    throw new InvalidEventProtocolError(
      "Encoded byte strings have non-canonical Base64 padding bits.",
    );
  }
  const output = new Uint8Array((value.length / 4) * 3 - padding);
  let offset = 0;
  for (let index = 0; index < value.length; index += 4) {
    const a = BASE64_ALPHABET.indexOf(value[index]!);
    const b = BASE64_ALPHABET.indexOf(value[index + 1]!);
    const c =
      value[index + 2] === "=" ? 0 : BASE64_ALPHABET.indexOf(value[index + 2]!);
    const d =
      value[index + 3] === "=" ? 0 : BASE64_ALPHABET.indexOf(value[index + 3]!);
    const combined = (a << 18) | (b << 12) | (c << 6) | d;
    if (offset < output.length) output[offset++] = (combined >>> 16) & 255;
    if (offset < output.length) output[offset++] = (combined >>> 8) & 255;
    if (offset < output.length) output[offset++] = combined & 255;
  }
  return output;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function encodeWireValue(
  value: unknown,
  ancestors: Set<object>,
  depth: number,
  nodes: { count: number },
): unknown {
  nodes.count += 1;
  if (nodes.count > MAX_JSON_NODES || depth > MAX_JSON_DEPTH) {
    throw new InvalidEventProtocolError(
      "Event snapshot exceeds the V1 structural limits.",
    );
  }
  if (value === null || typeof value === "boolean") return value;
  if (typeof value === "string") {
    if (value.length > MAX_JSON_STRING_LENGTH)
      throw new InvalidEventProtocolError(
        "Event snapshot string is too large.",
      );
    assertWellFormedString(value, "Event snapshot string");
    return value;
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value))
      throw new InvalidEventProtocolError(
        "Event snapshot numbers must be finite.",
      );
    return value;
  }
  if (value instanceof Uint8Array) {
    return {
      [WIRE_TAG]: "bytes",
      data: encodeBase64(value),
    };
  }
  if (isTicketDigest(value)) {
    return {
      [WIRE_TAG]: "digest",
      data: value.toJSON(),
    };
  }
  if (typeof value !== "object" || value === undefined) {
    throw new InvalidEventProtocolError(
      "Event snapshot contains an unsupported value.",
    );
  }
  if (ancestors.has(value))
    throw new InvalidEventProtocolError(
      "Event snapshot cannot contain cycles.",
    );
  ancestors.add(value);
  try {
    if (Array.isArray(value)) {
      if (
        Object.getPrototypeOf(value) !== Array.prototype ||
        value.length > MAX_JSON_NODES
      ) {
        throw new InvalidEventProtocolError(
          "Event snapshot arrays must be ordinary bounded arrays.",
        );
      }
      const keys = Reflect.ownKeys(value);
      if (keys.length !== value.length + 1 || !keys.includes("length")) {
        throw new InvalidEventProtocolError(
          "Event snapshot arrays must be dense and cannot have extra properties.",
        );
      }
      const result: unknown[] = [];
      for (let index = 0; index < value.length; index += 1) {
        const descriptor = Object.getOwnPropertyDescriptor(
          value,
          String(index),
        );
        if (!descriptor || !("value" in descriptor) || !descriptor.enumerable) {
          throw new InvalidEventProtocolError(
            "Event snapshot array entries must be own data properties.",
          );
        }
        result.push(
          encodeWireValue(descriptor.value, ancestors, depth + 1, nodes),
        );
      }
      return result;
    }
    if (!isPlainRecord(value)) {
      throw new InvalidEventProtocolError(
        "Event snapshot objects must be plain data records.",
      );
    }
    const output: Record<string, unknown> = Object.create(null) as Record<
      string,
      unknown
    >;
    const keys = Reflect.ownKeys(value);
    if (keys.includes(WIRE_TAG)) {
      throw new InvalidEventProtocolError(
        "Event snapshot objects cannot use the reserved V1 wire-tag property.",
      );
    }
    for (const key of keys) {
      if (
        typeof key !== "string" ||
        key === "__proto__" ||
        key === "prototype" ||
        key === "constructor"
      ) {
        throw new InvalidEventProtocolError(
          "Event snapshot contains an unsafe object key.",
        );
      }
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (!descriptor || !("value" in descriptor) || !descriptor.enumerable) {
        throw new InvalidEventProtocolError(
          "Event snapshot object members must be own enumerable data properties.",
        );
      }
      assertWellFormedString(key, "Event snapshot object key");
      Object.defineProperty(output, key, {
        value: encodeWireValue(descriptor.value, ancestors, depth + 1, nodes),
        enumerable: true,
        configurable: true,
        writable: true,
      });
    }
    return output;
  } finally {
    ancestors.delete(value);
  }
}

function decodeWireValue(
  value: unknown,
  depth: number,
  nodes: { count: number },
): unknown {
  nodes.count += 1;
  if (nodes.count > MAX_JSON_NODES || depth > MAX_JSON_DEPTH) {
    throw new InvalidEventProtocolError(
      "Event snapshot exceeds the V1 structural limits.",
    );
  }
  if (
    value === null ||
    typeof value === "boolean" ||
    typeof value === "number" ||
    typeof value === "string"
  ) {
    return value;
  }
  if (Array.isArray(value))
    return Object.freeze(
      value.map((entry) => decodeWireValue(entry, depth + 1, nodes)),
    );
  if (!isPlainRecord(value))
    throw new InvalidEventProtocolError(
      "Decoded event data must contain plain records.",
    );
  if (Object.prototype.hasOwnProperty.call(value, WIRE_TAG)) {
    const tag = value[WIRE_TAG];
    const keys = Object.keys(value).sort();
    if (
      tag === "bytes" &&
      keys.join("|") === [WIRE_TAG, "data"].sort().join("|")
    ) {
      return decodeBase64(value.data);
    }
    if (
      tag === "digest" &&
      keys.join("|") === [WIRE_TAG, "data"].sort().join("|")
    ) {
      try {
        return parseTicketDigest(value.data);
      } catch {
        throw new InvalidEventProtocolError(
          "Event snapshot contains an invalid MajikTicket digest.",
        );
      }
    }
    throw new InvalidEventProtocolError(
      "Event snapshot contains an unknown or malformed typed value tag.",
    );
  }
  const output: Record<string, unknown> = Object.create(null) as Record<
    string,
    unknown
  >;
  for (const key of Object.keys(value)) {
    if (key === "__proto__" || key === "prototype" || key === "constructor") {
      throw new InvalidEventProtocolError(
        "Decoded event data contains an unsafe object key.",
      );
    }
    Object.defineProperty(output, key, {
      value: decodeWireValue(value[key], depth + 1, nodes),
      enumerable: true,
      configurable: false,
      writable: false,
    });
  }
  return Object.freeze(output);
}

/** Strict recursive-descent JSON reader that rejects duplicate object keys. */
class StrictJsonReader {
  #offset = 0;
  #nodes = 0;

  constructor(private readonly source: string) {}

  parse(): unknown {
    const result = this.#readValue(0);
    this.#skipWhitespace();
    if (this.#offset !== this.source.length)
      this.#fail("Unexpected trailing data.");
    return result;
  }

  #readValue(depth: number): unknown {
    this.#nodes += 1;
    if (this.#nodes > MAX_JSON_NODES || depth > MAX_JSON_DEPTH)
      this.#fail("JSON exceeds V1 structural limits.");
    this.#skipWhitespace();
    const token = this.source[this.#offset];
    if (token === "{") return this.#readObject(depth);
    if (token === "[") return this.#readArray(depth);
    if (token === '"') return this.#readString();
    if (
      token === "t" &&
      this.source.slice(this.#offset, this.#offset + 4) === "true"
    ) {
      this.#offset += 4;
      return true;
    }
    if (
      token === "f" &&
      this.source.slice(this.#offset, this.#offset + 5) === "false"
    ) {
      this.#offset += 5;
      return false;
    }
    if (
      token === "n" &&
      this.source.slice(this.#offset, this.#offset + 4) === "null"
    ) {
      this.#offset += 4;
      return null;
    }
    return this.#readNumber();
  }

  #readObject(depth: number): Record<string, unknown> {
    this.#offset += 1;
    this.#skipWhitespace();
    const result: Record<string, unknown> = Object.create(null) as Record<
      string,
      unknown
    >;
    const seen = new Set<string>();
    if (this.source[this.#offset] === "}") {
      this.#offset += 1;
      return result;
    }
    while (true) {
      this.#skipWhitespace();
      if (this.source[this.#offset] !== '"')
        this.#fail("Object member names must be JSON strings.");
      const key = this.#readString();
      if (seen.has(key))
        this.#fail("Duplicate JSON object member: " + key + ".");
      if (key === "__proto__" || key === "prototype" || key === "constructor") {
        this.#fail("Unsafe JSON object member: " + key + ".");
      }
      seen.add(key);
      this.#skipWhitespace();
      if (this.source[this.#offset] !== ":")
        this.#fail("Expected colon after object member name.");
      this.#offset += 1;
      const entry = this.#readValue(depth + 1);
      Object.defineProperty(result, key, {
        value: entry,
        enumerable: true,
        configurable: true,
        writable: true,
      });
      this.#skipWhitespace();
      const separator = this.source[this.#offset];
      if (separator === "}") {
        this.#offset += 1;
        return result;
      }
      if (separator !== ",")
        this.#fail("Expected comma or closing brace in object.");
      this.#offset += 1;
    }
  }

  #readArray(depth: number): unknown[] {
    this.#offset += 1;
    this.#skipWhitespace();
    const result: unknown[] = [];
    if (this.source[this.#offset] === "]") {
      this.#offset += 1;
      return result;
    }
    while (true) {
      result.push(this.#readValue(depth + 1));
      this.#skipWhitespace();
      const separator = this.source[this.#offset];
      if (separator === "]") {
        this.#offset += 1;
        return result;
      }
      if (separator !== ",")
        this.#fail("Expected comma or closing bracket in array.");
      this.#offset += 1;
    }
  }

  #readString(): string {
    const start = this.#offset;
    this.#offset += 1;
    while (this.#offset < this.source.length) {
      const character = this.source.charCodeAt(this.#offset);
      if (character === 34) {
        this.#offset += 1;
        let parsed: unknown;
        try {
          parsed = JSON.parse(this.source.slice(start, this.#offset));
        } catch {
          this.#fail("String literal is malformed.");
        }
        if (
          typeof parsed !== "string" ||
          parsed.length > MAX_JSON_STRING_LENGTH
        ) {
          this.#fail("String literal exceeds the V1 string limit.");
        }
        assertWellFormedString(parsed, "JSON string");
        return parsed;
      }
      if (character < 32)
        this.#fail("String literal contains an unescaped control character.");
      if (character === 92) {
        this.#offset += 1;
        if (this.#offset >= this.source.length)
          this.#fail("String escape is truncated.");
      }
      this.#offset += 1;
    }
    this.#fail("String literal is truncated.");
  }

  #readNumber(): number {
    const remaining = this.source.slice(this.#offset);
    const match = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(
      remaining,
    );
    if (!match) this.#fail("Expected a JSON value.");
    this.#offset += match[0].length;
    const value = Number(match[0]);
    if (!Number.isFinite(value)) this.#fail("JSON numbers must be finite.");
    return value;
  }

  #skipWhitespace(): void {
    while (
      this.#offset < this.source.length &&
      /[\u0020\u0009\u000a\u000d]/.test(this.source[this.#offset]!)
    ) {
      this.#offset += 1;
    }
  }

  #fail(message: string): never {
    throw new InvalidEventProtocolError(
      message + " Offset: " + this.#offset + ".",
    );
  }
}

function decodeInput(input: Uint8Array | ArrayBuffer): string {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_EVENT_BYTES) {
    throw new InvalidEventProtocolError(
      "Serialized MajikEvent must be between 1 byte and 32 MiB.",
    );
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new InvalidEventProtocolError(
      "Serialized MajikEvent is not valid UTF-8.",
    );
  }
}

function parseEnvelope(
  input: Uint8Array | ArrayBuffer,
): Record<string, unknown> {
  const text = decodeInput(input);
  const raw = new StrictJsonReader(text).parse();
  if (!isPlainRecord(raw))
    throw new InvalidEventProtocolError(
      "MajikEvent envelope must be a JSON object.",
    );
  const keys = Object.keys(raw).sort();
  if (keys.join("|") !== ["descriptor", "key", "snapshot"].sort().join("|")) {
    throw new InvalidEventProtocolError(
      "MajikEvent V1 envelope must contain only descriptor, snapshot, and key.",
    );
  }
  return raw;
}

/** Read and validate the wire descriptor before protocol handler selection. */
export function readEventProtocolDescriptor(
  input: Uint8Array | ArrayBuffer,
): EventProtocolDescriptor {
  const envelope = parseEnvelope(input);
  return parseEventProtocolDescriptor(envelope.descriptor);
}

/** Validate the registry-only, encrypted-at-rest MajikKey JSON representation. */
function assertPlainKeyJson(
  value: unknown,
  depth = 0,
  state = { count: 0 },
): void {
  state.count += 1;
  if (state.count > 100_000 || depth > 32) {
    throw new InvalidEventProtocolError(
      "Persisted MajikKey exceeds the V1 JSON structure limits.",
    );
  }
  if (value === null || typeof value === "boolean") return;
  if (typeof value === "string") {
    if (value.length > MAX_JSON_STRING_LENGTH) {
      throw new InvalidEventProtocolError(
        "Persisted MajikKey string is too large.",
      );
    }
    assertWellFormedString(value, "Persisted MajikKey string");
    return;
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value))
      throw new InvalidEventProtocolError(
        "Persisted MajikKey numbers must be finite.",
      );
    return;
  }
  if (Array.isArray(value)) {
    if (Object.getPrototypeOf(value) !== Array.prototype) {
      throw new InvalidEventProtocolError(
        "Persisted MajikKey arrays must be ordinary arrays.",
      );
    }
    const keys = Reflect.ownKeys(value);
    if (keys.length !== value.length + 1 || !keys.includes("length")) {
      throw new InvalidEventProtocolError(
        "Persisted MajikKey arrays cannot contain holes or extra properties.",
      );
    }
    for (let index = 0; index < value.length; index += 1) {
      const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
      if (!descriptor || !("value" in descriptor) || !descriptor.enumerable) {
        throw new InvalidEventProtocolError(
          "Persisted MajikKey arrays must be dense data arrays.",
        );
      }
      assertPlainKeyJson(descriptor.value, depth + 1, state);
    }
    return;
  }
  if (!isPlainRecord(value)) {
    throw new InvalidEventProtocolError(
      "Persisted MajikKey must contain JSON values only.",
    );
  }
  for (const key of Reflect.ownKeys(value)) {
    if (
      typeof key !== "string" ||
      key === WIRE_TAG ||
      key === "__proto__" ||
      key === "prototype" ||
      key === "constructor"
    ) {
      throw new InvalidEventProtocolError(
        "Persisted MajikKey contains an unsafe property name.",
      );
    }
    if (key.length > MAX_JSON_STRING_LENGTH) {
      throw new InvalidEventProtocolError(
        "Persisted MajikKey property name is too large.",
      );
    }
    assertWellFormedString(key, "Persisted MajikKey property name");
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !("value" in descriptor) || !descriptor.enumerable) {
      throw new InvalidEventProtocolError(
        "Persisted MajikKey properties must be own enumerable data values.",
      );
    }
    assertPlainKeyJson(descriptor.value, depth + 1, state);
  }
}

/** Validate the registry-only, encrypted-at-rest MajikKey JSON representation. */
export function parseSafeMajikKeyJSON(value: unknown): MajikKeyJSON {
  assertPlainKeyJson(value);
  if (!isPlainRecord(value))
    throw new InvalidEventProtocolError(
      "Persisted MajikKey must be a plain JSON object.",
    );
  const allowed = [
    "id",
    "label",
    "publicKey",
    "fingerprint",
    "salt",
    "backup",
    "timestamp",
    "kdfVersion",
    "mnemonicLanguage",
    "keysVersion",
    "keys",
  ];
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) {
      throw new InvalidEventProtocolError(
        "Persisted MajikKey contains an unsupported or dangerous field: " +
          key +
          ".",
      );
    }
  }
  for (const required of [
    "id",
    "label",
    "publicKey",
    "fingerprint",
    "salt",
    "backup",
    "timestamp",
    "keysVersion",
    "keys",
  ]) {
    if (!Object.prototype.hasOwnProperty.call(value, required)) {
      throw new InvalidEventProtocolError(
        "Persisted MajikKey is missing " + required + ".",
      );
    }
  }
  if (
    typeof value.id !== "string" ||
    typeof value.label !== "string" ||
    typeof value.publicKey !== "string" ||
    typeof value.fingerprint !== "string" ||
    typeof value.salt !== "string" ||
    typeof value.backup !== "string" ||
    typeof value.timestamp !== "string" ||
    value.keysVersion !== 1 ||
    !Array.isArray(value.keys)
  ) {
    throw new InvalidEventProtocolError(
      "Persisted MajikKey registry metadata is malformed.",
    );
  }
  if (
    value.kdfVersion !== undefined &&
    value.kdfVersion !== 1 &&
    value.kdfVersion !== 2
  ) {
    throw new InvalidEventProtocolError(
      "Persisted MajikKey KDF version is unsupported.",
    );
  }
  if (
    value.mnemonicLanguage !== undefined &&
    typeof value.mnemonicLanguage !== "string"
  ) {
    throw new InvalidEventProtocolError(
      "Persisted MajikKey mnemonic language is malformed.",
    );
  }

  // MajikKey's registry-only form stores encryptedSecretKey values under each
  // entry. Reject raw-secret field names even in forward-compatible entries.
  const inspect = (entry: unknown, depth: number): void => {
    if (depth > 16 || entry === null || typeof entry !== "object") return;
    if (Array.isArray(entry)) {
      for (const item of entry) inspect(item, depth + 1);
      return;
    }
    for (const [key, item] of Object.entries(entry)) {
      const normalized = key.toLowerCase().replace(/[-_]/g, "");
      if (
        [
          "privatekey",
          "privatekeybase64",
          "secretkey",
          "secretkeybase64",
          "secretkeys",
          "secretkeysbase64",
          "mlkemsecretkey",
          "mlkemsecretkeybase64",
          "edsecretkey",
          "edsecretkeybase64",
          "mldsasecretkey",
          "mldsasecretkeybase64",
          "btcsecretkey",
          "btcsecretkeybase64",
        ].includes(normalized)
      ) {
        throw new InvalidEventProtocolError(
          "Persisted MajikKey contains raw private-key material.",
        );
      }
      inspect(item, depth + 1);
    }
  };
  inspect(value, 0);
  return value as unknown as MajikKeyJSON;
}

/** Parse the exact MAJIKEVENT V1 envelope and revive only registered typed-value tags. */
export function parseEventProtocolV1Document<
  TCustom extends
    import("../../domain/metadata/event-metadata.js").EventMetadataExtension =
    Record<never, never>,
>(input: Uint8Array | ArrayBuffer): EventProtocolV1Document<TCustom> {
  const envelope = parseEnvelope(input);
  const descriptor = parseEventProtocolDescriptor(envelope.descriptor);
  if (
    descriptor.version !== EVENT_PROTOCOL_V1.version ||
    descriptor.format !== EVENT_PROTOCOL_V1.format
  ) {
    throw new InvalidEventProtocolError(
      "Event protocol handler received a descriptor it does not implement.",
    );
  }
  const nodes = { count: 0 };
  const snapshot = decodeWireValue(envelope.snapshot, 0, nodes);
  // MajikKey JSON is already plain JSON; typed wire values are forbidden in
  // this subtree so private-key persistence remains encrypted-string-only.
  let safeKey: MajikKeyJSON;
  try {
    safeKey = parseSafeMajikKeyJSON(envelope.key);
  } catch {
    throw new InvalidEventProtocolError(
      "Persisted MajikEvent authority key data is invalid or unsupported.",
    );
  }
  if (!isPlainRecord(snapshot))
    throw new InvalidEventProtocolError(
      "Event snapshot payload must be a JSON object.",
    );
  return Object.freeze({
    descriptor,
    snapshot:
      snapshot as unknown as EventProtocolV1Document<TCustom>["snapshot"],
    key: safeKey,
  });
}

function sortForJson(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortForJson);
  if (isPlainRecord(value)) {
    const result: Record<string, unknown> = Object.create(null) as Record<
      string,
      unknown
    >;
    for (const key of Object.keys(value).sort()) {
      Object.defineProperty(result, key, {
        value: sortForJson(value[key]),
        enumerable: true,
        configurable: true,
        writable: true,
      });
    }
    return result;
  }
  return value;
}

function parseSerializationDocument<
  TCustom extends
    import("../../domain/metadata/event-metadata.js").EventMetadataExtension,
>(value: unknown): EventProtocolV1Document<TCustom> {
  if (!isPlainRecord(value)) {
    throw new InvalidEventProtocolError(
      "V1 serialization input must be a plain data object.",
    );
  }
  const expected = ["descriptor", "key", "snapshot"];
  const keys = Reflect.ownKeys(value);
  const stringKeys = keys.filter(
    (key): key is string => typeof key === "string",
  );
  if (
    stringKeys.length !== keys.length ||
    stringKeys.sort().join("|") !== expected.join("|")
  ) {
    throw new InvalidEventProtocolError(
      "V1 serialization input must contain only descriptor, snapshot, and key.",
    );
  }
  for (const key of expected) {
    const property = Object.getOwnPropertyDescriptor(value, key);
    if (!property || !("value" in property) || !property.enumerable) {
      throw new InvalidEventProtocolError(
        "V1 serialization input members must be own enumerable data properties.",
      );
    }
  }
  return value as unknown as EventProtocolV1Document<TCustom>;
}

/** Deterministic UTF-8 JSON encoding independent of property insertion order. */
export function serializeEventProtocolV1<
  TCustom extends
    import("../../domain/metadata/event-metadata.js").EventMetadataExtension,
>(document: EventProtocolV1Document<TCustom>): Uint8Array {
  const source = parseSerializationDocument<TCustom>(document);
  const descriptor = parseEventProtocolDescriptor(source.descriptor);
  if (
    descriptor.format !== EVENT_PROTOCOL_V1.format ||
    descriptor.version !== EVENT_PROTOCOL_V1.version
  ) {
    throw new InvalidEventProtocolError(
      "Only the exact MAJIKEVENT V1 descriptor can be serialized.",
    );
  }
  const safeKey = parseSafeMajikKeyJSON(source.key);
  const wire = {
    descriptor: EVENT_PROTOCOL_V1,
    snapshot: encodeWireValue(source.snapshot, new Set(), 0, { count: 0 }),
    key: encodeWireValue(safeKey, new Set(), 0, { count: 0 }),
  };
  const serialized = JSON.stringify(sortForJson(wire));
  const bytes = new TextEncoder().encode(serialized);
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_EVENT_BYTES) {
    throw new InvalidEventProtocolError(
      "Serialized MajikEvent exceeds the 32 MiB V1 envelope limit.",
    );
  }
  return bytes;
}
