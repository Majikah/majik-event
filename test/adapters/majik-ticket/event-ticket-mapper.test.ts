import { describe, expect, it, vi } from "vitest";
import {
  createTicketDigest,
  parseAuthorityKeyId,
  parseIssuerId,
  parseSignerId,
  type MajikTicket,
  type PendingTicket,
} from "@majikah/majik-ticket";
import { createEventSchedule } from "../../../src/core/services/event-schedule-service.js";
import {
  createInitialEventLifecycle,
  transitionEventLifecycle,
} from "../../../src/core/services/event-lifecycle-service.js";
import {
  parseEventAdmission,
  eventAccessFromSchedule,
  parseEventAccess,
} from "../../../src/core/validation/event-admission.js";
import { parseEventVenue } from "../../../src/core/validation/event-venue.js";
import type { EventPartySizeInput } from "../../../src/core/domain/admission/event-party-size.js";
import type {
  EventTicketDraftInput,
  EventTicketIssueInput,
} from "../../../src/core/domain/ticketing/event-ticket-issue-input.js";
import { toEventTicketDraftInput } from "../../../src/adapters/majik-ticket/event-ticket-mapper.js";
import { createTestEvent } from "../../domain/event-fixtures.js";

const schedule = createEventSchedule({
  timeZone: "Asia/Manila",
  dates: [
    {
      dateId: "day-one",
      calendarDate: "2027-04-01",
      startsAt: "2027-04-01T01:00:00.000Z",
      endsAt: "2027-04-01T13:00:00.000Z",
    },
    {
      dateId: "day-two",
      calendarDate: "2027-04-02",
      startsAt: "2027-04-02T01:00:00.000Z",
      endsAt: "2027-04-02T13:00:00.000Z",
    },
  ],
});
const configuredAccess = eventAccessFromSchedule(schedule, "dates");
const restrictedAccess = parseEventAccess({
  mode: "dates",
  timeZone: "Asia/Manila",
  dates: ["2027-04-01"],
});
const venue = parseEventVenue({
  type: "physical",
  venueId: "test-venue",
  name: "Test venue",
  address: { city: "Manila", country: "Philippines", countryCode: "PH" },
});
const admission = parseEventAdmission({
  attendanceMode: "in-person",
  mode: "general-admission",
  minPartySize: 1,
  maxPartySize: 10,
  access: configuredAccess,
});
const actor = {
  kind: "authority" as const,
  authorityId: createTestEvent().authorityId,
  signerId: createTestEvent().authority.identity.signerId,
};
const lifecycle = transitionEventLifecycle(createInitialEventLifecycle(), {
  to: "scheduled",
  occurredAt: "2026-12-24T09:00:00.000Z",
  actor,
}).lifecycle;

const includedBenefit = {
  benefitId: "welcome-kit",
  name: "Welcome kit",
  inclusion: {
    inclusionId: "welcome-kit-inclusion",
    itemRef: "catalogue/welcome-kit",
    quantity: 1,
    source: { mode: "included" as const },
    redemption: {
      mode: "per-date" as const,
      dates: ["2027-04-01", "2027-04-02"],
    },
  },
};
const paidBenefit = {
  benefitId: "premium-addon",
  name: "Premium add-on",
  inclusion: {
    inclusionId: "premium-addon-inclusion",
    itemRef: "catalogue/premium-addon",
    quantity: 1,
    source: { mode: "paid-addon" as const, purchaseRef: "purchase-123" },
    redemption: { mode: "once" as const },
  },
};

const event = createTestEvent({
  schedule,
  venue,
  admission,
  lifecycle,
  benefits: [includedBenefit, paidBenefit],
});

const restrictedAdmission = parseEventAdmission({
  attendanceMode: "in-person",
  mode: "general-admission",
  minPartySize: 1,
  maxPartySize: 10,
  access: restrictedAccess,
});
const restrictedIncludedBenefit = {
  ...includedBenefit,
  inclusion: {
    ...includedBenefit.inclusion,
    redemption: { mode: "per-date" as const, dates: ["2027-04-01"] },
  },
};
const restrictedEvent = createTestEvent({
  schedule,
  venue,
  admission: restrictedAdmission,
  lifecycle,
  benefits: [restrictedIncludedBenefit, paidBenefit],
});

function createIssueInput(
  party: EventPartySizeInput = { partySize: 2 },
  access: EventTicketIssueInput["access"] = configuredAccess,
  targetEvent: typeof event = event,
): EventTicketIssueInput {
  return {
    ...party,
    issuerId: parseIssuerId("box-office"),
    attendanceMode: "in-person",
    access,
    validity: { expiresAt: "2027-04-01T13:00:00.000Z" },
    usage: { mode: "single" },
    signingPolicy: {
      authoritySignerId: targetEvent.authority.identity.signerId,
      issuerSignerId: parseSignerId("box-office-signer"),
      authorityKeyId: targetEvent.authority.identity.authorityKeyId,
      issuerKeyId: parseAuthorityKeyId("box-office-key"),
      requiredAlgorithms: [],
      roster: { version: "1", digest: createTicketDigest("test-roster") },
      staff: { mode: "none" },
    },
  };
}

describe("MajikTicket event-entry mapper", () => {
  it("normalizes party size and defaults only guaranteed included benefits", () => {
    const ticketAccess = {
      mode: "dates" as const,
      timeZone: "Asia/Manila",
      dates: ["2027-04-01"],
    };
    const input = createIssueInput({ additionalGuests: 2 }, ticketAccess);
    const draft = toEventTicketDraftInput(event, input);

    expect(draft.profileData).toMatchObject({
      eventId: event.eventId,
      scheduleRevisionAtIssue: 1,
      attendanceMode: "in-person",
      access: ticketAccess,
      partySize: 3,
    });
    expect(draft.profileData.inclusions).toEqual([
      {
        ...includedBenefit.inclusion,
        redemption: { mode: "per-date", dates: ["2027-04-01"] },
      },
    ]);
    expect(draft.metadata).toMatchObject({
      name: "Test event",
      startsAt: "2027-04-01T01:00:00.000Z",
      endsAt: "2027-04-02T13:00:00.000Z",
    });
  });

  it("rejects ticket access broader than the event's configured allowlist", () => {
    const broaderAccess = eventAccessFromSchedule(schedule, "dates");
    expect(() =>
      toEventTicketDraftInput(
        restrictedEvent,
        createIssueInput({ partySize: 2 }, broaderAccess, restrictedEvent),
      ),
    ).toThrow(/subset|configured access/i);
  });

  it("does not treat a paid-add-on purchase reference as proof of settlement", () => {
    expect(() =>
      toEventTicketDraftInput(event, {
        ...createIssueInput(),
        inclusions: [paidBenefit.inclusion],
      }),
    ).toThrow(/settlement|payment proof/i);
  });

  it.each([
    { additionalGuests: 1, expectedPartySize: 2 },
    { additionalGuests: 2, expectedPartySize: 3 },
  ])(
    "counts the primary attendee plus $additionalGuests additional guests",
    ({ additionalGuests, expectedPartySize }) => {
      const draft = toEventTicketDraftInput(
        event,
        createIssueInput({ additionalGuests }),
      );
      expect(draft.profileData.partySize).toBe(expectedPartySize);
    },
  );

  it.each([
    "concert",
    "theater",
    "movie-house",
    "club",
    "seminar",
    "contest",
    "conference",
    "festival",
    "workshop",
    "meetup",
    "other",
  ] as const)(
    "maps the %s event category through the same event-entry@1 ticket profile",
    (category) => {
      const categorizedEvent = createTestEvent({
        category,
        schedule,
        venue,
        admission,
        lifecycle,
        benefits: [includedBenefit],
      });
      const draft = toEventTicketDraftInput(
        categorizedEvent,
        createIssueInput({ partySize: 1 }, configuredAccess, categorizedEvent),
      );
      expect(draft.profileData).toMatchObject({
        eventId: categorizedEvent.eventId,
        scheduleRevisionAtIssue: 1,
        attendanceMode: "in-person",
        partySize: 1,
      });
      expect(draft.metadata).toMatchObject({
        name: "Test event",
        category,
      });
    },
  );

  it("delegates the validated high-level issue request to MajikTicket.issueEvent", async () => {
    const input = createIssueInput();
    const expectedDraft = event.toTicketDraftInput(input);
    const pending = { ticketId: "pending-ticket" } as unknown as PendingTicket;
    const issueEvent = vi.fn(async (_input: EventTicketDraftInput) => pending);
    const ticket = { issueEvent } as unknown as MajikTicket;

    await expect(event.issueTicket(ticket, input)).resolves.toBe(pending);
    expect(issueEvent).toHaveBeenCalledOnce();
    expect(issueEvent.mock.calls[0]?.[0]).toEqual(expectedDraft);
    expect(issueEvent.mock.calls[0]?.[0]).toMatchObject({
      authorityId: event.authorityId,
      issuerId: "box-office",
      profileData: { eventId: event.eventId, partySize: 2 },
    });
  });
});
