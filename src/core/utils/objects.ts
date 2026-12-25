export type OwnDataPropertyResult =
  | { readonly kind: "missing" }
  | { readonly kind: "accessor" }
  | {
      readonly kind: "data";
      readonly value: unknown;
      readonly enumerable: boolean;
    };

/** Return whether an object owns a property without consulting its prototype. */
export function hasOwn(value: object, key: PropertyKey): boolean {
  return Object.prototype.hasOwnProperty.call(value, key);
}

/** Accept ordinary records, including null-prototype records, but no instances. */
export function isPlainObject(
  value: unknown,
): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  try {
    if (Array.isArray(value)) return false;
    const prototype = Object.getPrototypeOf(value);
    return prototype === Object.prototype || prototype === null;
  } catch {
    return false;
  }
}

/** Read an own data descriptor without executing getters or setters. */
export function getOwnDataProperty(
  value: object,
  key: PropertyKey,
): OwnDataPropertyResult {
  let descriptor: PropertyDescriptor | undefined;
  try {
    descriptor = Object.getOwnPropertyDescriptor(value, key);
  } catch {
    return { kind: "accessor" };
  }

  if (!descriptor) return { kind: "missing" };
  if (!Object.prototype.hasOwnProperty.call(descriptor, "value")) {
    return { kind: "accessor" };
  }

  return {
    kind: "data",
    value: descriptor.value,
    enumerable: descriptor.enumerable === true,
  };
}

/**
 * Check a plain record's own keys and descriptors without invoking accessors.
 * When allowedKeys is supplied, unknown and symbol properties are rejected.
 */
export function isPlainDataObject(
  value: unknown,
  allowedKeys?: readonly string[],
): value is Record<string, unknown> {
  if (!isPlainObject(value)) return false;

  try {
    const allowed = allowedKeys === undefined ? undefined : new Set(allowedKeys);
    return Reflect.ownKeys(value).every((key) => {
      if (typeof key !== "string" || (allowed && !allowed.has(key))) {
        return false;
      }
      return getOwnDataProperty(value, key).kind === "data";
    });
  } catch {
    return false;
  }
}

/** Read a required own data property without evaluating user-controlled code. */
export function readRequiredDataProperty(
  record: Record<string, unknown>,
  key: string,
  label = key,
): unknown {
  const property = getOwnDataProperty(record, key);
  if (property.kind !== "data") {
    throw new TypeError(label + " must be an own data property.");
  }
  return property.value;
}

/** Read an optional own data property; accessors are rejected. */
export function readOptionalDataProperty(
  record: Record<string, unknown>,
  key: string,
  label = key,
): unknown {
  const property = getOwnDataProperty(record, key);
  if (property.kind === "missing") return undefined;
  if (property.kind !== "data") {
    throw new TypeError(label + " must be an own data property when supplied.");
  }
  return property.value;
}
