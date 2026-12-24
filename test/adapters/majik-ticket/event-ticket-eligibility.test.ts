import { describe, expect, it } from "vitest";
import {
  parseAuthorityId,
  parseEventId,
  type MajikTicketDocument,
  type TicketEligibilityContext,
} from "@majikah/majik-ticket";
import { EventTicketEligibilityEvaluator } from "../../../src/adapters/majik-ticket/event-ticket-eligibility.js";

const authorityId = parseAuthorityId("event-eligibility-authority");
const eventId = parseEventId("123e4567-e89b-42d3-a456-426614174000");
const reference = {
  authorityId,
  profile: { id: "event-entry" as const, version: 1 },
  revision: 1,
};

function createTicket(accessDates: readonly string[] = ["2027-04-01"]): MajikTicketDocument {
  return {
    ticketId: "123e4567-e89b-42d3-a456-426614174001",
    authorityId,
    issuerId: "box-office",
    profile: { id: "event-entry", version: 1 },
    profileData: {
      eventId,
      scheduleRevisionAtIssue: 1,
      attendanceMode: "in-person",
      access: { mode: "dates", timeZone: "Asia/Manila", dates: accessDates },
      partySize: 2,
    },
  } as unknown as MajikTicketDocument;
}

function createContext(status: string = "scheduled", allowedDates: readonly string[] = ["2027-04-01"]): TicketEligibilityContext {
  return {
    now: new Date("2027-03-01T00:00:00.000Z"),
    authorityContext: {
      reference,
      freshness: "current",
      issuedAt: "2027-03-01T00:00:00.000Z",
      effectiveAt: "2027-03-01T00:00:00.000Z",
      payload: {
        state: "active",
        value: {
          eventId,
          status,
          admission: {
            attendanceMode: "in-person",
            mode: "general-admission",
            minPartySize: 1,
            maxPartySize: 4,
            access: { mode: "dates", timeZone: "Asia/Manila", dates: allowedDates },
          },
          schedule: {
            timeZone: "Asia/Manila",
            dates: [{ calendarDate: "2027-04-01" }, { calendarDate: "2027-04-02" }],
            sessions: [],
          },
          inclusions: [],
        },
      },
    },
  };
}

describe("EventTicketEligibilityEvaluator", () => {
  it("reads the event data from MajikTicket's authenticated context envelope", async () => {
    const result = await new EventTicketEligibilityEvaluator().evaluate(
      createTicket(),
      createContext(),
    );

    expect(result.status).toBe("authorized");
  });

  it("returns indeterminate for malformed authenticated context envelopes", async () => {
    const evaluator = new EventTicketEligibilityEvaluator();
    const context = createContext();
    const malformed = {
      ...context,
      authorityContext: {
        ...context.authorityContext!,
        payload: { state: "active", value: null },
      },
    } as TicketEligibilityContext;

    await expect(evaluator.evaluate(createTicket(), malformed)).resolves.toMatchObject({
      status: "indeterminate",
    });
  });

  it("denies admission while the event is postponed or moved", async () => {
    const evaluator = new EventTicketEligibilityEvaluator();

    await expect(evaluator.evaluate(createTicket(), createContext("postponed"))).resolves.toMatchObject({
      status: "denied",
    });
    await expect(evaluator.evaluate(createTicket(), createContext("moved"))).resolves.toMatchObject({
      status: "denied",
    });
  });

  it("denies ticket access broader than the authenticated admission allowlist", async () => {
    const result = await new EventTicketEligibilityEvaluator().evaluate(
      createTicket(["2027-04-01", "2027-04-02"]),
      createContext("scheduled", ["2027-04-01"]),
    );

    expect(result.status).toBe("denied");
  });
});
