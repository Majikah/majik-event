import { describe, expect, it } from "vitest";
import { BUILT_IN_EVENT_CATEGORIES } from "../../src/core/domain/event/event-category.js";
import {
  parseEventCategory,
  parseEventDetails,
  parseEventVisibility,
  updateEventDetails,
} from "../../src/core/validation/event-details.js";
describe("event details, category and visibility", () => {
  it("requires a non-empty name and normalizes display color", () => {
    expect(
      parseEventDetails({ name: "Community Concert", color: "#aabbcc" }),
    ).toEqual({ name: "Community Concert", color: "#AABBCC" });
    expect(() => parseEventDetails({ description: "missing name" })).toThrow();
    expect(() => parseEventDetails({ name: "  " })).toThrow();
  });
  it("supports bounded optional public-facing details", () => {
    expect(
      parseEventDetails({
        name: "Festival",
        summary: "A multi-day music festival",
        websiteUrl: "https://example.org",
      }),
    ).toMatchObject({
      summary: "A multi-day music festival",
      websiteUrl: "https://example.org/",
    });
    expect(() =>
      parseEventDetails({ name: "Bad", websiteUrl: "javascript:alert(1)" }),
    ).toThrow();
  });
  it("merges updates without deleting untouched fields", () => {
    const initial = parseEventDetails({
      name: "Original",
      description: "Keep me",
    });
    expect(updateEventDetails(initial, { name: "Updated" })).toEqual({
      name: "Updated",
      description: "Keep me",
    });
  });
  it("accepts each built-in category and valid namespaced custom categories", () => {
    for (const category of BUILT_IN_EVENT_CATEGORIES)
      expect(parseEventCategory(category)).toBe(category);
    expect(parseEventCategory("acme:community-gathering")).toBe(
      "acme:community-gathering",
    );
    expect(() => parseEventCategory("Community")).toThrow();
    expect(() => parseEventCategory("acme:Bad Name")).toThrow();
  });
  it("validates the visibility vocabulary", () => {
    expect(parseEventVisibility("unlisted")).toBe("unlisted");
    expect(() => parseEventVisibility("friends")).toThrow();
  });
  it("rejects accessor-backed untrusted values without invoking getters", () => {
    let invoked = false;
    const input = Object.defineProperty({ name: "Event" }, "description", {
      enumerable: true,
      get() {
        invoked = true;
        return "secret";
      },
    });
    expect(() => parseEventDetails(input)).toThrow();
    expect(invoked).toBe(false);
  });
});
