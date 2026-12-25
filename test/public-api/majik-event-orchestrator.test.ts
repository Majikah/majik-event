import { describe, expect, it } from "vitest";
import {
  createInitialEventLifecycle,
  transitionEventLifecycle,
} from "../../src/core/services/event-lifecycle-service.js";
import { parseAuthorityId, parseSignerId } from "@majikah/majik-ticket";
import { createEventSchedule } from "../../src/core/services/event-schedule-service.js";
import {
  parseEventAdmission,
  eventAccessFromSchedule,
} from "../../src/core/validation/event-admission.js";
import { parseEventVenue } from "../../src/core/validation/event-venue.js";
import { createTestEvent } from "../domain/event-fixtures.js";

const actor = {
  kind: "authority" as const,
  authorityId: parseAuthorityId("event-test-authority"),
  signerId: parseSignerId("event-test-signer"),
};
const firstSchedule = createEventSchedule({
  timeZone: "Asia/Manila",
  dates: [{ dateId: "old", calendarDate: "2027-06-01" }],
});
const scheduled = transitionEventLifecycle(createInitialEventLifecycle(), {
  to: "scheduled",
  occurredAt: "2026-12-24T01:00:00.000Z",
  actor,
}).lifecycle;
describe("MajikEvent domain orchestration", () => {
  it("updates details and content without replacing untouched values", () => {
    const event = createTestEvent({
      details: { name: "Original", description: "Keep" },
      content: { hosts: [{ hostId: "h1", name: "Host" }] },
    });
    event.updateDetails({ name: "Updated" });
    event.updateContent({ tags: [{ tagId: "t1", value: "music" }] });
    expect(event.details).toEqual({ name: "Updated", description: "Keep" });
    expect(event.content.hosts).toHaveLength(1);
    expect(event.content.tags).toHaveLength(1);
    expect(event.content.organizers).toEqual([]);
    expect(event.content.sponsors).toEqual([]);
    expect(event.content.images).toEqual([]);
    expect(event.content.socialLinks).toEqual([]);
  });
  it("stages a schedule change and blocks issuance until the admission allowlist is updated", () => {
    const event = createTestEvent({
      lifecycle: scheduled,
      schedule: firstSchedule,
      venue: parseEventVenue({
        type: "physical",
        venueId: "hall",
        name: "Test Hall",
        address: { city: "Manila", country: "Philippines" },
      }),
      admission: parseEventAdmission({
        access: eventAccessFromSchedule(firstSchedule, "dates"),
      }),
    });
    const next = event.amendSchedule({
      expectedRevision: 1,
      occurredAt: "2026-05-01T00:00:00.000Z",
      schedule: {
        timeZone: "Asia/Manila",
        dates: [{ dateId: "new", calendarDate: "2027-06-02" }],
      },
    });
    expect(next.revision.revision).toBe(2);
    expect(() => event.assertCanIssueTicket()).toThrow();
    event.amendAdmission({
      admission: { access: eventAccessFromSchedule(next.schedule, "dates") },
    });
    expect(() => event.assertCanIssueTicket()).not.toThrow();
  });
  it("blocks issuance until explicit access and a matching venue are configured", () => {
    const event = createTestEvent({
      lifecycle: scheduled,
      schedule: firstSchedule,
    });
    expect(() => event.assertCanIssueTicket()).toThrow();
    event.amendAdmission({
      admission: { access: eventAccessFromSchedule(firstSchedule, "dates") },
    });
    expect(() => event.assertCanIssueTicket()).toThrow();
    event.amendVenue({
      type: "physical",
      venueId: "hall",
      name: "Test Hall",
      address: { city: "Manila", country: "Philippines" },
    });
    expect(() => event.assertCanIssueTicket()).not.toThrow();
  });
  it("amends venue and admission state while preserving the event identity", () => {
    const event = createTestEvent({
      schedule: firstSchedule,
      lifecycle: scheduled,
    });
    const before = event.eventId;
    expect(
      event.amendVenue({
        type: "online",
        venueId: "web",
        name: "Online venue",
        platform: "Web",
      }).revision,
    ).toBe(1);
    event.amendAdmission({
      admission: {
        attendanceMode: "online",
        access: eventAccessFromSchedule(firstSchedule, "dates"),
      },
      benefits: [],
    });
    expect(event.eventId).toBe(before);
    expect(event.venue?.type).toBe("online");
  });
  it("appends explicit lifecycle transitions without clock-driven changes", () => {
    const event = createTestEvent({ lifecycle: scheduled });
    event.transitionLifecycle({
      to: "ongoing",
      occurredAt: "2026-12-24T02:00:00.000Z",
      actor,
    });
    expect(event.status).toBe("ongoing");
    expect(event.lifecycle.history).toHaveLength(2);
  });
  it("derives display metadata from canonical state without including lifecycle or admission claims", () => {
    const schedule = createEventSchedule({
      timeZone: "Asia/Manila",
      dates: [
        {
          dateId: "opening",
          calendarDate: "2027-06-01",
          startsAt: "2027-06-01T10:00:00+08:00",
          endsAt: "2027-06-01T18:00:00+08:00",
        },
      ],
    });
    const event = createTestEvent({
      details: {
        name: "Metadata Festival",
        description: "Public description",
        websiteUrl: "https://example.org",
        color: "#AABBCC",
      },
      category: "festival",
      schedule,
      venue: parseEventVenue({
        type: "physical",
        venueId: "hall",
        name: "Main Hall",
        address: { city: "Manila", country: "Philippines" },
      }),
      content: {
        organizers: [{ organizerId: "org-1", name: "Community Org" }],
      },
    });
    expect(event.metadata).toMatchObject({
      name: "Metadata Festival",
      category: "festival",
      startsAt: "2027-06-01T02:00:00.000Z",
      endsAt: "2027-06-01T10:00:00.000Z",
      timeZone: "Asia/Manila",
      color: "#AABBCC",
      venue: { name: "Main Hall", city: "Manila", country: "Philippines" },
      organizer: { name: "Community Org" },
    });
    expect(event.metadata).not.toHaveProperty("status");
    expect(event.metadata).not.toHaveProperty("access");
    expect(event.metadata).not.toHaveProperty("gateId");
  });
  it("uses session timestamps when date-level timestamps are absent", () => {
    const schedule = createEventSchedule({
      timeZone: "Asia/Manila",
      dates: [{ dateId: "day-1", calendarDate: "2027-06-01" }],
      sessions: [
        {
          sessionId: "opening",
          dateId: "day-1",
          name: "Opening session",
          startsAt: "2027-06-01T10:00:00+08:00",
          endsAt: "2027-06-01T12:00:00+08:00",
        },
      ],
    });
    const event = createTestEvent({
      details: { name: "Session-only schedule" },
      schedule,
    });
    expect(event.metadata.startsAt).toBe("2027-06-01T02:00:00.000Z");
    expect(event.metadata.endsAt).toBe("2027-06-01T04:00:00.000Z");
  });
  it("returns immutable domain projections", () => {
    const event = createTestEvent();
    expect(Object.isFrozen(event.details)).toBe(true);
    expect(Object.isFrozen(event.content.tags)).toBe(true);
  });
});
