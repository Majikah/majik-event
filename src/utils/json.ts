import { getOwnDataProperty, isPlainObject } from "./objects.js";

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue =
  | JsonPrimitive
  | readonly JsonValue[]
  | { readonly [key: string]: JsonValue };

/**
 * Checks whether a value is composed only of JSON values. It rejects cycles,
 * accessors, sparse arrays, non-finite numbers and non-plain object instances.
 */
export function isJsonValue(value: unknown): value is JsonValue {
  const ancestors = new WeakSet<object>();

  function visit(candidate: unknown): boolean {
    if (
      candidate === null ||
      typeof candidate === "string" ||
      typeof candidate === "boolean"
    ) {
      return true;
    }

    if (typeof candidate === "number") {
      return Number.isFinite(candidate);
    }

    if (typeof candidate !== "object") {
      return false;
    }

    if (ancestors.has(candidate)) {
      return false;
    }

    ancestors.add(candidate);
    try {
      if (Array.isArray(candidate)) {
        let keys: PropertyKey[];
        try {
          keys = Reflect.ownKeys(candidate);
        } catch {
          return false;
        }

        if (keys.length !== candidate.length + 1 || !keys.includes("length")) {
          return false;
        }

        for (let index = 0; index < candidate.length; index += 1) {
          const property = getOwnDataProperty(candidate, String(index));
          if (
            property.kind !== "data" ||
            !property.enumerable ||
            !visit(property.value)
          ) {
            return false;
          }
        }

        return true;
      }

      if (!isPlainObject(candidate)) {
        return false;
      }

      let keys: PropertyKey[];
      try {
        keys = Reflect.ownKeys(candidate);
      } catch {
        return false;
      }

      for (const key of keys) {
        if (typeof key !== "string") {
          return false;
        }

        const property = getOwnDataProperty(candidate, key);
        if (
          property.kind !== "data" ||
          !property.enumerable ||
          !visit(property.value)
        ) {
          return false;
        }
      }

      return true;
    } finally {
      ancestors.delete(candidate);
    }
  }

  return visit(value);
}
