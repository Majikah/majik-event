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

function createTicket(
  accessDates: readonly string[] = ["2027-04-01"],
  gateId?: string,
): MajikTicketDocument {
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
      ...(gateId === undefined ? {} : { gateId }),
    },
  } as unknown as MajikTicketDocument;
}

function createContext(
  status: string = "scheduled",
  allowedDates: readonly string[] = ["2027-04-01"],
  configuredGateId?: string,
  scannerGateId?: string,
): TicketEligibilityContext {
  return {
    now: new Date("2027-03-01T00:00:00.000Z"),
    callerContext: {
      expectedEventId: eventId,
      calendarDate: "2027-04-01",
      ...(scannerGateId === undefined ? {} : { gateId: scannerGateId }),
    },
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
            access: {
              mode: "dates",
              timeZone: "Asia/Manila",
              dates: allowedDates,
            },
            ...(configuredGateId === undefined
              ? {}
              : { gateId: configuredGateId }),
          },
          schedule: {
            timeZone: "Asia/Manila",
            dates: [
              { calendarDate: "2027-04-01" },
              { calendarDate: "2027-04-02" },
            ],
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

    await expect(
      evaluator.evaluate(createTicket(), malformed),
    ).resolves.toMatchObject({
      status: "indeterminate",
    });
  });

  it("denies admission while the event is postponed or moved", async () => {
    const evaluator = new EventTicketEligibilityEvaluator();

    await expect(
      evaluator.evaluate(createTicket(), createContext("postponed")),
    ).resolves.toMatchObject({
      status: "denied",
    });
    await expect(
      evaluator.evaluate(createTicket(), createContext("moved")),
    ).resolves.toMatchObject({
      status: "denied",
    });
  });

  it("requires an independent scanner event identity", async () => {
    const context = { ...createContext(), callerContext: undefined };
    await expect(
      new EventTicketEligibilityEvaluator().evaluate(createTicket(), context),
    ).resolves.toMatchObject({ status: "indeterminate" });
  });

  it("denies a ticket for a different independently configured event occurrence", async () => {
    const otherEventId = parseEventId("123e4567-e89b-42d3-a456-426614174099");
    const context = {
      ...createContext(),
      callerContext: {
        expectedEventId: otherEventId,
        calendarDate: "2027-04-01",
      },
    };
    await expect(
      new EventTicketEligibilityEvaluator().evaluate(createTicket(), context),
    ).resolves.toMatchObject({ status: "denied" });
  });

  it("requires and enforces the actual visit date for date-based access", async () => {
    const evaluator = new EventTicketEligibilityEvaluator();
    const noDate = {
      ...createContext(),
      callerContext: { expectedEventId: eventId },
    };
    await expect(
      evaluator.evaluate(createTicket(), noDate),
    ).resolves.toMatchObject({
      status: "indeterminate",
    });

    const otherDate = {
      ...createContext(),
      callerContext: { expectedEventId: eventId, calendarDate: "2027-04-02" },
    };
    await expect(
      evaluator.evaluate(createTicket(), otherDate),
    ).resolves.toMatchObject({
      status: "denied",
    });
  });

  it("requires the configured gate to match the scanner location", async () => {
    const evaluator = new EventTicketEligibilityEvaluator();
    await expect(
      evaluator.evaluate(
        createTicket(["2027-04-01"], "gate-a"),
        createContext("scheduled", ["2027-04-01"], "gate-a"),
      ),
    ).resolves.toMatchObject({ status: "indeterminate" });
    await expect(
      evaluator.evaluate(
        createTicket(["2027-04-01"], "gate-a"),
        createContext("scheduled", ["2027-04-01"], "gate-a", "gate-b"),
      ),
    ).resolves.toMatchObject({ status: "denied" });
    await expect(
      evaluator.evaluate(
        createTicket(["2027-04-01"], "gate-a"),
        createContext("scheduled", ["2027-04-01"], "gate-a", "gate-a"),
      ),
    ).resolves.toMatchObject({ status: "authorized" });
  });

  it("requires and enforces the actual session for session-based access", async () => {
    const sessionTicket = {
      ...createTicket(),
      profileData: {
        eventId,
        scheduleRevisionAtIssue: 1,
        attendanceMode: "in-person",
        access: { mode: "sessions", sessionIds: ["session-a"] },
        partySize: 2,
      },
    } as unknown as MajikTicketDocument;
    const base = createContext();
    const sessionContext = {
      ...base,
      authorityContext: {
        ...base.authorityContext!,
        payload: {
          state: "active",
          value: {
            eventId,
            status: "scheduled",
            admission: {
              attendanceMode: "in-person",
              mode: "general-admission",
              minPartySize: 1,
              maxPartySize: 4,
              access: { mode: "sessions", sessionIds: ["session-a"] },
            },
            schedule: {
              timeZone: "Asia/Manila",
              dates: [{ calendarDate: "2027-04-01" }],
              sessions: [{ sessionId: "session-a" }],
            },
            inclusions: [],
          },
        },
      },
    } as TicketEligibilityContext;
    await expect(
      new EventTicketEligibilityEvaluator().evaluate(sessionTicket, {
        ...sessionContext,
        callerContext: { expectedEventId: eventId },
      }),
    ).resolves.toMatchObject({ status: "indeterminate" });
    await expect(
      new EventTicketEligibilityEvaluator().evaluate(sessionTicket, {
        ...sessionContext,
        callerContext: { expectedEventId: eventId, sessionId: "session-b" },
      }),
    ).resolves.toMatchObject({ status: "denied" });
    await expect(
      new EventTicketEligibilityEvaluator().evaluate(sessionTicket, {
        ...sessionContext,
        callerContext: { expectedEventId: eventId, sessionId: "session-a" },
      }),
    ).resolves.toMatchObject({ status: "authorized" });
  });

  it("rejects accessor-backed and custom-prototype scanner contexts without executing getters", async () => {
    const evaluator = new EventTicketEligibilityEvaluator();
    let getterCalled = false;
    const accessorContext = Object.defineProperty({}, "expectedEventId", {
      enumerable: true,
      get() {
        getterCalled = true;
        return eventId;
      },
    });
    const getterResult = await evaluator.evaluate(createTicket(), {
      ...createContext(),
      callerContext: accessorContext,
    } as TicketEligibilityContext);
    expect(getterResult.status).toBe("indeterminate");
    expect(getterCalled).toBe(false);

    const customPrototype = Object.assign(Object.create({ inherited: true }), {
      expectedEventId: eventId,
      calendarDate: "2027-04-01",
    });
    await expect(
      evaluator.evaluate(createTicket(), {
        ...createContext(),
        callerContext: customPrototype,
      } as TicketEligibilityContext),
    ).resolves.toMatchObject({ status: "indeterminate" });
  });

  it("rejects accessor-backed or custom-prototype scan context without evaluating getters", async () => {
    const evaluator = new EventTicketEligibilityEvaluator();
    let getterCalled = false;
    const accessorContext = Object.defineProperty({}, "expectedEventId", {
      enumerable: true,
      get() {
        getterCalled = true;
        return eventId;
      },
    });

    await expect(
      evaluator.evaluate(createTicket(), {
        ...createContext(),
        callerContext: accessorContext,
      } as TicketEligibilityContext),
    ).resolves.toMatchObject({ status: "indeterminate" });
    expect(getterCalled).toBe(false);

    const inheritedContext = Object.assign(Object.create({ inherited: true }), {
      expectedEventId: eventId,
      calendarDate: "2027-04-01",
    });
    await expect(
      evaluator.evaluate(createTicket(), {
        ...createContext(),
        callerContext: inheritedContext,
      } as TicketEligibilityContext),
    ).resolves.toMatchObject({ status: "indeterminate" });
  });

  it("denies ticket access broader than the authenticated admission allowlist", async () => {
    const result = await new EventTicketEligibilityEvaluator().evaluate(
      createTicket(["2027-04-01", "2027-04-02"]),
      createContext("scheduled", ["2027-04-01"]),
    );

    expect(result.status).toBe("denied");
  });

  it.each(["stale", "forked"] as const)(
    "never authorizes a %s authenticated context",
    async (freshness) => {
      const base = createContext();
      const context = {
        ...base,
        authorityContext: {
          ...base.authorityContext!,
          freshness,
        },
      } as unknown as TicketEligibilityContext;

      await expect(
        new EventTicketEligibilityEvaluator().evaluate(createTicket(), context),
      ).resolves.toMatchObject({ status: "indeterminate" });
    },
  );

  it("never authorizes when the authenticated event context is missing", async () => {
    const context: TicketEligibilityContext = {
      now: new Date("2027-03-01T00:00:00.000Z"),
    };
    await expect(
      new EventTicketEligibilityEvaluator().evaluate(createTicket(), context),
    ).resolves.toMatchObject({ status: "indeterminate" });
  });
});
