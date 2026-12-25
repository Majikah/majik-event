import { describe, expect, it } from "vitest";
import { parseAuthorityId, parseSignerId } from "@majikah/majik-ticket";
import { createEventSchedule } from "../../src/core/services/event-schedule-service.js";
import {
  createInitialEventLifecycle,
  transitionEventLifecycle,
} from "../../src/core/services/event-lifecycle-service.js";
import { parseEventVenue } from "../../src/core/validation/event-venue.js";
import { createTestEvent } from "./event-fixtures.js";

const actor = {
  kind: "authority" as const,
  authorityId: parseAuthorityId("event-test-authority"),
  signerId: parseSignerId("event-test-signer"),
};

const initialSchedule = createEventSchedule({
  timeZone: "Asia/Manila",
  dates: [{
    dateId: "day-one",
    calendarDate: "2027-06-01",
    startsAt: "2027-06-01T01:00:00.000Z",
    endsAt: "2027-06-01T10:00:00.000Z",
  }],
});

function createScheduledEvent() {
  const lifecycle = transitionEventLifecycle(createInitialEventLifecycle(), {
    to: "scheduled",
    occurredAt: "2026-12-25T08:00:00.000Z",
    actor,
  }).lifecycle;
  return createTestEvent({
    lifecycle,
    schedule: initialSchedule,
    venue: parseEventVenue({
      type: "physical",
      venueId: "original-venue",
      name: "Original Hall",
      address: { city: "Manila", country: "Philippines" },
    }),
  });
}

function replaceSchedule(
  event: ReturnType<typeof createScheduledEvent>,
  expectedRevision = 1,
  occurredAt = "2026-12-25T08:30:00.000Z",
) {
  return event.amendSchedule({
    expectedRevision,
    occurredAt,
    reason: "Published replacement schedule",
    schedule: {
      timeZone: "Asia/Manila",
      dates: [{
        dateId: "replacement-day",
        calendarDate: "2027-06-02",
        startsAt: "2027-06-02T01:00:00.000Z",
        endsAt: "2027-06-02T10:00:00.000Z",
      }],
    },
  });
}

function replaceVenue(event: ReturnType<typeof createScheduledEvent>) {
  return event.amendVenue({
    type: "physical",
    venueId: "replacement-venue",
    name: "Replacement Hall",
    address: { city: "Quezon City", country: "Philippines" },
  });
}

describe("MajikEvent aggregate lifecycle acceptance", () => {
  it("binds schedule-only movement to the current replacement schedule revision", () => {
    const event = createScheduledEvent();
    replaceSchedule(event);

    expect(() => event.transitionLifecycle({
      to: "moved",
      occurredAt: "2026-12-25T08:31:00.000Z",
      actor,
      reason: "The event date changed.",
      move: { kind: "schedule", scheduleRevision: 1 },
    })).toThrow(/exact current replacement schedule revision/i);

    const transition = event.transitionLifecycle({
      to: "moved",
      occurredAt: "2026-12-25T08:32:00.000Z",
      actor,
      reason: "The event date changed.",
      move: { kind: "schedule", scheduleRevision: 2 },
    });
    expect(transition.move).toEqual({
      kind: "schedule",
      scheduleRevision: 2,
    });
    expect(event.lifecycle.pendingMove).toEqual(transition.move);
    expect(() => event.assertCanIssueTicket()).toThrow();
  });

  it("binds venue-only movement to the current replacement venue revision", () => {
    const event = createScheduledEvent();
    replaceVenue(event);

    expect(() => event.transitionLifecycle({
      to: "moved",
      occurredAt: "2026-12-25T08:31:00.000Z",
      actor,
      reason: "The venue changed.",
      move: { kind: "venue", venueRevision: 1 },
    })).toThrow(/exact current replacement venue revision/i);

    const transition = event.transitionLifecycle({
      to: "moved",
      occurredAt: "2026-12-25T08:32:00.000Z",
      actor,
      reason: "The venue changed.",
      move: { kind: "venue", venueRevision: 2 },
    });
    expect(transition.move?.venueRevision).toBe(2);
  });

  it("binds combined movement to both exact replacement revisions", () => {
    const event = createScheduledEvent();
    replaceSchedule(event);
    replaceVenue(event);

    const transition = event.transitionLifecycle({
      to: "moved",
      occurredAt: "2026-12-25T08:32:00.000Z",
      actor,
      reason: "The schedule and venue both changed.",
      move: {
        kind: "both",
        scheduleRevision: 2,
        venueRevision: 2,
      },
    });
    expect(transition.move).toMatchObject({
      kind: "both",
      scheduleRevision: 2,
      venueRevision: 2,
    });
  });

  it("rejects confirmation if a newer schedule revision replaced the pending move", () => {
    const event = createScheduledEvent();
    replaceSchedule(event);
    event.transitionLifecycle({
      to: "moved",
      occurredAt: "2026-12-25T08:32:00.000Z",
      actor,
      reason: "The event date changed.",
      move: { kind: "schedule", scheduleRevision: 2 },
    });

    replaceSchedule(event, 2, "2026-12-25T08:33:00.000Z");
    expect(() => event.transitionLifecycle({
      to: "scheduled",
      occurredAt: "2026-12-25T08:35:00.000Z",
      actor,
      move: {
        kind: "schedule",
        scheduleRevision: 2,
        confirmedAt: "2026-12-25T08:34:00.000Z",
        publishedAt: "2026-12-25T08:34:30.000Z",
      },
    })).toThrow(/exact current replacement schedule revision/i);
    expect(event.status).toBe("moved");
  });

  it("requires signed-context publication for cancellation and rolls back on publication failure", async () => {
    const event = createScheduledEvent();
    const cancellation = {
      occurredAt: "2026-12-25T08:31:00.000Z",
      actor,
      reason: "The event is cancelled.",
    };

    expect(() => event.transitionLifecycle({
      to: "cancelled",
      ...cancellation,
    })).toThrow(/cancelAndPublishContext/i);
    expect(event.status).toBe("scheduled");

    await expect(event.cancelAndPublishContext(cancellation)).rejects.toThrow(
      /Not configured in fixture/i,
    );
    expect(event.status).toBe("scheduled");
    expect(event.lifecycle.history).toHaveLength(1);
  });
});
