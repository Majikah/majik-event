import { URL } from "node:url";
import { getOwnDataProperty, isPlainObject } from "../../utils/objects.js";
import { parseIsoTimestamp } from "../../utils/timestamps.js";

export function requireDataObject(
  value: unknown,
  label: string,
): Record<string, unknown> {
  if (!isPlainObject(value))
    throw new TypeError(label + " must be a plain object.");
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== "string")
      throw new TypeError(label + " cannot contain symbol properties.");
    const property = getOwnDataProperty(value, key);
    if (property.kind !== "data" || !property.enumerable)
      throw new TypeError(
        label + " properties must be own enumerable data properties.",
      );
  }
  return value;
}
export function assertAllowedKeys(
  source: Record<string, unknown>,
  allowed: readonly string[],
  label: string,
): void {
  for (const key of Reflect.ownKeys(source))
    if (typeof key !== "string" || !allowed.includes(key))
      throw new TypeError(
        label + " contains unsupported field " + String(key) + ".",
      );
}
export function requiredValue(
  source: Record<string, unknown>,
  key: string,
): unknown {
  const p = getOwnDataProperty(source, key);
  if (p.kind !== "data" || !p.enumerable || p.value === undefined)
    throw new TypeError(key + " must be an own enumerable data property.");
  return p.value;
}
export function optionalValue(
  source: Record<string, unknown>,
  key: string,
): unknown {
  const p = getOwnDataProperty(source, key);
  if (p.kind === "missing") return undefined;
  if (p.kind !== "data" || !p.enumerable || p.value === undefined)
    throw new TypeError(
      key + " must be an own enumerable data property when supplied.",
    );
  return p.value;
}
export function boundedString(
  value: unknown,
  field: string,
  maxLength = 512,
): string {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.trim() !== value ||
    value.length > maxLength ||
    /[\u0000-\u001f\u007f]/.test(value)
  )
    throw new TypeError(
      field +
        " must be a non-empty string of at most " +
        maxLength +
        " characters.",
    );
  return value;
}
export function optionalString(
  source: Record<string, unknown>,
  key: string,
  maxLength = 512,
): string | undefined {
  const value = optionalValue(source, key);
  return value === undefined ? undefined : boundedString(value, key, maxLength);
}
export function positiveInteger(
  value: unknown,
  field: string,
  maximum = Number.MAX_SAFE_INTEGER,
): number {
  if (
    !Number.isSafeInteger(value) ||
    (value as number) < 1 ||
    (value as number) > maximum
  )
    throw new RangeError(
      field +
        " must be a positive safe integer no greater than " +
        maximum +
        ".",
    );
  return value as number;
}
export function optionalPositiveInteger(
  source: Record<string, unknown>,
  key: string,
  maximum = Number.MAX_SAFE_INTEGER,
): number | undefined {
  const value = optionalValue(source, key);
  return value === undefined ? undefined : positiveInteger(value, key, maximum);
}
export function isoTimestamp(value: unknown, field: string): string {
  if (typeof value !== "string" || parseIsoTimestamp(value) === null)
    throw new TypeError(
      field + " must be a valid offset-aware ISO 8601 timestamp.",
    );
  return value;
}
export function optionalIsoTimestamp(
  source: Record<string, unknown>,
  key: string,
): string | undefined {
  const value = optionalValue(source, key);
  return value === undefined ? undefined : isoTimestamp(value, key);
}
export function assertHttpUrl(value: unknown, field: string): string {
  const raw = boundedString(value, field, 2048);
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new TypeError(field + " must be an absolute HTTP(S) URL.");
  }
  if (
    (url.protocol !== "https:" && url.protocol !== "http:") ||
    url.username ||
    url.password
  )
    throw new TypeError(
      field + " must be an HTTP(S) URL without embedded credentials.",
    );
  return url.toString();
}
export function isIanaTimeZone(value: unknown): value is string {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    /^[+-]\d{2}:?\d{2}$/.test(value)
  )
    return false;
  try {
    return (
      new Intl.DateTimeFormat("en-US", { timeZone: value }).resolvedOptions()
        .timeZone.length > 0
    );
  } catch {
    return false;
  }
}
export function calendarDate(value: unknown, field: string): string {
  if (typeof value !== "string")
    throw new TypeError(field + " must use YYYY-MM-DD form.");
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) throw new TypeError(field + " must use YYYY-MM-DD form.");
  const y = Number(m[1]),
    mo = Number(m[2]),
    d = Number(m[3]);
  const leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (y < 1 || mo < 1 || mo > 12 || d < 1 || d > days[mo - 1]!)
    throw new TypeError(field + " is not a valid Gregorian calendar date.");
  return value;
}
export function freezeArray<T>(values: readonly T[]): readonly T[] {
  return Object.freeze([...values]);
}
export function parseStringArray(
  value: unknown,
  field: string,
  maximum: number,
  itemLength = 256,
): readonly string[] {
  if (!Array.isArray(value) || value.length > maximum)
    throw new TypeError(
      field + " must be an array with at most " + maximum + " entries.",
    );
  const result: string[] = [];
  const seen = new Set<string>();
  for (const [i, item] of value.entries()) {
    const v = boundedString(item, field + "[" + i + "]", itemLength);
    if (seen.has(v)) throw new TypeError(field + " entries must be unique.");
    seen.add(v);
    result.push(v);
  }
  return freezeArray(result);
}
