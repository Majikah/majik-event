export type OwnDataPropertyResult =
  | { readonly kind: "missing" }
  | { readonly kind: "accessor" }
  | {
      readonly kind: "data";
      readonly value: unknown;
      readonly enumerable: boolean;
    };

export function hasOwn(value: object, key: PropertyKey): boolean {
  return Object.prototype.hasOwnProperty.call(value, key);
}

export function isPlainObject(
  value: unknown,
): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  try {
    const prototype = Object.getPrototypeOf(value);
    return prototype === Object.prototype || prototype === null;
  } catch {
    return false;
  }
}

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

  if (!descriptor) {
    return { kind: "missing" };
  }

  if (!Object.prototype.hasOwnProperty.call(descriptor, "value")) {
    return { kind: "accessor" };
  }

  return {
    kind: "data",
    value: descriptor.value,
    enumerable: descriptor.enumerable === true,
  };
}
