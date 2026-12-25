import { getOwnDataProperty, isPlainObject } from "./objects.js";

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue =
  | JsonPrimitive
  | readonly JsonValue[]
  | { readonly [key: string]: JsonValue };

/** Explicit traversal and size limits for untrusted JSON-shaped input. */
export interface JsonValueValidationLimits {
  readonly maxDepth?: number;
  readonly maxNodes?: number;
  readonly maxStringLength?: number;
  readonly maxTotalStringLength?: number;
}

/**
 * Checks whether a value is composed only of bounded JSON values. It rejects
 * cycles, accessors, sparse arrays, symbols, non-finite numbers, unsupported
 * object instances, oversized structures, and proxy traps that throw.
 *
 * The traversal reads own property descriptors rather than evaluating getters.
 */
export function isJsonValue(
  value: unknown,
  limits: JsonValueValidationLimits = {},
): value is JsonValue {
  const maxDepth = limits.maxDepth ?? 64;
  const maxNodes = limits.maxNodes ?? 100_000;
  const maxStringLength = limits.maxStringLength ?? 8 * 1024 * 1024;
  const maxTotalStringLength =
    limits.maxTotalStringLength ?? 16 * 1024 * 1024;

  if (
    !Number.isSafeInteger(maxDepth) || maxDepth < 0 ||
    !Number.isSafeInteger(maxNodes) || maxNodes < 1 ||
    !Number.isSafeInteger(maxStringLength) || maxStringLength < 0 ||
    !Number.isSafeInteger(maxTotalStringLength) || maxTotalStringLength < 0
  ) {
    return false;
  }

  const ancestors = new WeakSet<object>();
  let nodes = 0;
  let totalStringLength = 0;

  function accountForString(candidate: string): boolean {
    if (candidate.length > maxStringLength) return false;
    totalStringLength += candidate.length;
    return totalStringLength <= maxTotalStringLength;
  }

  function visit(candidate: unknown, depth: number): boolean {
    nodes += 1;
    if (nodes > maxNodes || depth > maxDepth) return false;

    if (candidate === null || typeof candidate === "boolean") return true;
    if (typeof candidate === "string") return accountForString(candidate);
    if (typeof candidate === "number") return Number.isFinite(candidate);
    if (typeof candidate !== "object") return false;
    if (ancestors.has(candidate)) return false;

    ancestors.add(candidate);
    try {
      if (Array.isArray(candidate)) {
        if (Object.getPrototypeOf(candidate) !== Array.prototype) return false;
        const lengthProperty = getOwnDataProperty(candidate, "length");
        if (
          lengthProperty.kind !== "data" ||
          !Number.isSafeInteger(lengthProperty.value) ||
          (lengthProperty.value as number) < 0
        ) {
          return false;
        }
        const length = lengthProperty.value as number;
        const keys = Reflect.ownKeys(candidate);
        if (
          keys.length !== length + 1 ||
          !keys.includes("length") ||
          length > maxNodes - nodes
        ) {
          return false;
        }

        for (let index = 0; index < length; index += 1) {
          const property = getOwnDataProperty(candidate, String(index));
          if (
            property.kind !== "data" ||
            !property.enumerable ||
            !visit(property.value, depth + 1)
          ) {
            return false;
          }
        }
        return true;
      }

      if (!isPlainObject(candidate)) return false;
      const keys = Reflect.ownKeys(candidate);
      if (keys.length > maxNodes - nodes) return false;

      for (const key of keys) {
        if (typeof key !== "string" || !accountForString(key)) return false;
        const property = getOwnDataProperty(candidate, key);
        if (
          property.kind !== "data" ||
          !property.enumerable ||
          !visit(property.value, depth + 1)
        ) {
          return false;
        }
      }
      return true;
    } finally {
      ancestors.delete(candidate);
    }
  }

  try {
    return visit(value, 0);
  } catch {
    // Revoked or hostile proxies can throw from reflection traps.
    return false;
  }
}

/** Create a detached, deeply frozen copy of an already validated JSON value. */
export function cloneJsonValue<T extends JsonValue>(value: T): T {
  if (!isJsonValue(value)) {
    throw new TypeError("Value must be a safe JSON-compatible structure.");
  }

  function clone(candidate: JsonValue): JsonValue {
    if (candidate === null || typeof candidate !== "object") return candidate;
    if (Array.isArray(candidate)) {
      const result: JsonValue[] = [];
      for (let index = 0; index < candidate.length; index += 1) {
        const property = getOwnDataProperty(candidate, String(index));
        if (property.kind !== "data" || !property.enumerable) {
          throw new TypeError("JSON array entries must be own data properties.");
        }
        result.push(clone(property.value as JsonValue));
      }
      return Object.freeze(result);
    }
    const output: Record<string, JsonValue> = Object.create(null) as Record<
      string,
      JsonValue
    >;
    for (const key of Object.keys(candidate).sort()) {
      const property = getOwnDataProperty(candidate, key);
      if (property.kind !== "data") {
        throw new TypeError("JSON object members must be own data properties.");
      }
      Object.defineProperty(output, key, {
        value: clone(property.value as JsonValue),
        enumerable: true,
        configurable: false,
        writable: false,
      });
    }
    return Object.freeze(output);
  }

  return clone(value) as T;
}
