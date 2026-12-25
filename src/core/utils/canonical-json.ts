import { getOwnDataProperty, isPlainObject } from "./objects.js";

/**
 * Produce deterministic JSON for safe JSON-like records by sorting object keys.
 * Accessors, cycles, symbols, unsupported prototypes, and non-finite numbers
 * are rejected instead of being evaluated or silently normalized.
 */
export function canonicalJsonStringify(value: unknown): string {
  const ancestors = new WeakSet<object>();

  function serialize(candidate: unknown): string {
    if (candidate === null) return "null";
    if (typeof candidate === "string" || typeof candidate === "boolean") {
      const encoded = JSON.stringify(candidate);
      if (encoded === undefined) throw new TypeError("Value is not JSON-compatible.");
      return encoded;
    }
    if (typeof candidate === "number") {
      if (!Number.isFinite(candidate)) {
        throw new TypeError("Canonical JSON numbers must be finite.");
      }
      const encoded = JSON.stringify(candidate);
      if (encoded === undefined) {
        throw new TypeError("Canonical JSON numbers must be finite.");
      }
      return encoded;
    }
    if (candidate === undefined) return "null";
    if (typeof candidate !== "object") {
      throw new TypeError("Value is not JSON-compatible.");
    }
    if (ancestors.has(candidate)) {
      throw new TypeError("Canonical JSON cannot contain cycles.");
    }

    ancestors.add(candidate);
    try {
      if (Array.isArray(candidate)) {
        if (Object.getPrototypeOf(candidate) !== Array.prototype) {
          throw new TypeError("Canonical JSON arrays must be ordinary arrays.");
        }
        const keys = Reflect.ownKeys(candidate);
        if (keys.length !== candidate.length + 1 || !keys.includes("length")) {
          throw new TypeError("Canonical JSON arrays must be dense.");
        }
        const entries: string[] = [];
        for (let index = 0; index < candidate.length; index += 1) {
          const property = getOwnDataProperty(candidate, String(index));
          if (property.kind !== "data" || !property.enumerable) {
            throw new TypeError("Canonical JSON array entries must be data properties.");
          }
          entries.push(serialize(property.value));
        }
        return "[" + entries.join(",") + "]";
      }

      if (!isPlainObject(candidate)) {
        throw new TypeError("Canonical JSON objects must be plain records.");
      }
      const keys = Reflect.ownKeys(candidate);
      if (keys.some((key) => typeof key !== "string")) {
        throw new TypeError("Canonical JSON objects cannot contain symbol keys.");
      }
      const entries: string[] = [];
      for (const key of (keys as string[]).sort()) {
        const property = getOwnDataProperty(candidate, key);
        if (property.kind !== "data" || !property.enumerable) {
          throw new TypeError("Canonical JSON object members must be data properties.");
        }
        entries.push(JSON.stringify(key) + ":" + serialize(property.value));
      }
      return "{" + entries.join(",") + "}";
    } finally {
      ancestors.delete(candidate);
    }
  }

  return serialize(value);
}

/** Compare strings by their UTF-8 byte sequence for canonical ordering. */
export function compareUtf8(left: string, right: string): number {
  const encoder = new TextEncoder();
  const a = encoder.encode(left);
  const b = encoder.encode(right);
  const length = Math.min(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    if (a[index] !== b[index]) return a[index]! - b[index]!;
  }
  return a.length - b.length;
}
