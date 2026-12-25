import { describe, expect, it } from "vitest";
import { normalizeEventPartySize } from "../../src/core/domain/admission/event-party-size.js";
import {
  parseEventAdmission,
  assertEventAdmissionCompatible,
  eventAccessFromSchedule,
} from "../../src/core/validation/event-admission.js";
import { parseEventSeatingPlan } from "../../src/core/validation/event-seating.js";
import { createEventSchedule } from "../../src/core/services/event-schedule-service.js";
const schedule = createEventSchedule({
  timeZone: "Asia/Manila",
  dates: [{ dateId: "day", calendarDate: "2027-05-01" }],
  sessions: [
    {
      sessionId: "track-a",
      dateId: "day",
      name: "Track A",
      startsAt: "2027-05-01T01:00:00.000Z",
      endsAt: "2027-05-01T02:00:00.000Z",
    },
  ],
});
describe("admission and party size", () => {
  it("normalizes plus-one, plus-two and larger parties to totals including the primary", () => {
    expect(normalizeEventPartySize({ partySize: 1 })).toBe(1);
    expect(normalizeEventPartySize({ additionalGuests: 1 })).toBe(2);
    expect(normalizeEventPartySize({ additionalGuests: 2 })).toBe(3);
    expect(normalizeEventPartySize({ additionalGuests: 9 })).toBe(10);
  });
  it("rejects ambiguous, fractional, negative, zero and over-limit inputs", () => {
    expect(() =>
      normalizeEventPartySize({ partySize: 2, additionalGuests: 1 } as never),
    ).toThrow();
    expect(() => normalizeEventPartySize({ partySize: 0 })).toThrow();
    expect(() => normalizeEventPartySize({ additionalGuests: -1 })).toThrow();
    expect(() => normalizeEventPartySize({ partySize: 1.5 })).toThrow();
    expect(() =>
      normalizeEventPartySize({ additionalGuests: 10000 }),
    ).toThrow();
  });
  it("validates access against the current schedule", () => {
    const admission = parseEventAdmission({
      attendanceMode: "online",
      access: eventAccessFromSchedule(schedule, "sessions"),
      maxPartySize: 5,
    });
    expect(() =>
      assertEventAdmissionCompatible(admission, { schedule }),
    ).not.toThrow();
    expect(() =>
      assertEventAdmissionCompatible(
        parseEventAdmission({
          access: {
            mode: "dates",
            timeZone: "Asia/Manila",
            dates: ["2027-05-02"],
          },
        }),
        { schedule },
      ),
    ).toThrow();
  });
  it("requires a matching seating plan for reserved and mixed admission", () => {
    expect(() =>
      assertEventAdmissionCompatible(
        parseEventAdmission({ mode: "reserved" }),
        {},
      ),
    ).toThrow();
    expect(() =>
      assertEventAdmissionCompatible(parseEventAdmission({ mode: "mixed" }), {
        seating: parseEventSeatingPlan({
          mode: "reserved",
          seats: [{ seatId: "a", label: "A" }],
        }),
      }),
    ).toThrow();
    expect(() =>
      assertEventAdmissionCompatible(
        parseEventAdmission({ mode: "reserved" }),
        {
          seating: parseEventSeatingPlan({
            mode: "mixed",
            seats: [{ seatId: "a", label: "A" }],
          }),
        },
      ),
    ).not.toThrow();
  });
  it("uses explicit attendance modes without category coupling", () => {
    expect(
      parseEventAdmission({ attendanceMode: "online" }).attendanceMode,
    ).toBe("online");
    expect(
      parseEventAdmission({ attendanceMode: "hybrid" }).attendanceMode,
    ).toBe("hybrid");
    expect(
      parseEventAdmission({ attendanceMode: "in-person" }).attendanceMode,
    ).toBe("in-person");
  });
  it("enforces configured party ranges and max 10000", () => {
    expect(() =>
      parseEventAdmission({ minPartySize: 5, maxPartySize: 2 }),
    ).toThrow();
    expect(() => parseEventAdmission({ maxPartySize: 10001 })).toThrow();
  });
});
