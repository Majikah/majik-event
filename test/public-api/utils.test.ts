import { describe, expect, it } from "vitest";
import {
  canonicalJsonStringify,
  cloneJsonValue,
  getOwnDataProperty,
  isCalendarDate,
  isCanonicalUtcTimestamp,
  isJsonValue,
  isPlainDataObject,
} from "../../src/core/utils/index.js";

describe("core public utilities", () => {
  it("reads own data descriptors without invoking getters", () => {
    let getterCalls = 0;
    const input = Object.defineProperty(
      { safe: "value" },
      "secret",
      {
        enumerable: true,
        get() {
          getterCalls += 1;
          return "should not run";
        },
      },
    );

    expect(isPlainDataObject(input)).toBe(false);
    expect(getOwnDataProperty(input, "secret").kind).toBe("accessor");
    expect(getterCalls).toBe(0);
  });

  it("serializes plain JSON records with deterministic key ordering", () => {
    expect(
      canonicalJsonStringify({
        z: 1,
        nested: { d: true, b: null },
        a: "first",
      }),
    ).toBe('{"a":"first","nested":{"b":null,"d":true},"z":1}');
  });

  it("rejects cyclic or accessor-backed canonical JSON values", () => {
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    expect(() => canonicalJsonStringify(cyclic)).toThrow(/cycles/i);

    let invoked = false;
    const accessor = Object.defineProperty({}, "value", {
      enumerable: true,
      get() {
        invoked = true;
        return "unsafe";
      },
    });
    expect(() => canonicalJsonStringify(accessor)).toThrow(/data properties/i);
    expect(invoked).toBe(false);
  });

  it("deeply clones and freezes bounded JSON values", () => {
    const source = { name: "event", nested: { count: 2, tags: ["one"] } };
    const cloned = cloneJsonValue(source);

    expect(cloned).toEqual(source);
    expect(cloned).not.toBe(source);
    expect(cloned.nested).not.toBe(source.nested);
    expect(Object.isFrozen(cloned)).toBe(true);
    expect(Object.isFrozen(cloned.nested)).toBe(true);
    expect(Object.isFrozen(cloned.nested.tags)).toBe(true);
  });

  it("bounds JSON-compatible values and rejects unsupported structures", () => {
    expect(isJsonValue({ nested: [1, "two", true, null] })).toBe(true);
    expect(isJsonValue({ amount: Number.NaN })).toBe(false);
    expect(isJsonValue({ nested: new Date() })).toBe(false);
    expect(isJsonValue({ text: "too long" }, { maxStringLength: 3 })).toBe(false);
  });

  it("validates Gregorian dates and canonical UTC timestamps", () => {
    expect(isCalendarDate("2000-02-29")).toBe(true);
    expect(isCalendarDate("1900-02-29")).toBe(false);
    expect(isCalendarDate("2026-02-30")).toBe(false);
    expect(isCalendarDate("2026-12-25")).toBe(true);

    expect(isCanonicalUtcTimestamp("2026-12-25T00:00:00.000Z")).toBe(true);
    expect(isCanonicalUtcTimestamp("2026-12-25T00:00:00Z")).toBe(false);
    expect(isCanonicalUtcTimestamp("2026-12-25T08:00:00+08:00")).toBe(false);
  });
});
