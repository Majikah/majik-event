import { describe, expect, it, vi } from "vitest";
import { parseAuthorityId, parseSignerId } from "@majikah/majik-ticket";
import { createEventSchedule } from "../../src/core/services/event-schedule-service.js";
import {
  createInitialEventLifecycle,
  transitionEventLifecycle,
} from "../../src/core/services/event-lifecycle-service.js";
import { createTestEvent } from "./event-fixtures.js";

describe("MajikEvent clock-independent lifecycle", () => {
  it("does not silently derive status from local clock passage", async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2040-01-01T00:00:00.000Z"));
      const actor = {
        kind: "authority" as const,
        authorityId: parseAuthorityId("event-test-authority"),
        signerId: parseSignerId("event-test-signer"),
      };
      const schedule = createEventSchedule({
        timeZone: "UTC",
        dates: [{
          dateId: "past-date",
          calendarDate: "2020-01-01",
          startsAt: "2020-01-01T01:00:00.000Z",
          endsAt: "2020-01-01T02:00:00.000Z",
        }],
      });
      const lifecycle = transitionEventLifecycle(
        createInitialEventLifecycle(),
        {
          to: "scheduled",
          occurredAt: "2019-12-01T00:00:00.000Z",
          actor,
        },
      ).lifecycle;
      const event = createTestEvent({ schedule, lifecycle });

      expect(event.status).toBe("scheduled");
      await vi.advanceTimersByTimeAsync(24 * 60 * 60 * 1_000);
      expect(event.status).toBe("scheduled");
      expect(event.lifecycle.history).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
