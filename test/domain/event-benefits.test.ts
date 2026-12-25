import { describe, expect, it } from "vitest";
import { parseEventBenefits } from "../../src/core/validation/event-benefits.js";
import { eventBenefitToTicketInclusion } from "../../src/core/domain/benefits/event-benefit.js";
const access = {
  mode: "dates" as const,
  timeZone: "Asia/Manila",
  dates: ["2027-04-01", "2027-04-02"],
};
describe("event benefits and V1 inclusion mapping", () => {
  it("maps included items, giveaways and paid add-ons to MajikTicket inclusions", () => {
    const benefits = parseEventBenefits(
      [
        {
          benefitId: "meal",
          name: "Meal kit",
          inclusion: {
            inclusionId: "meal",
            itemRef: "catalog:meal",
            quantity: 1,
            source: { mode: "included" },
            redemption: { mode: "per-date", dates: ["2027-04-01"] },
          },
        },
        {
          benefitId: "gift",
          name: "Sponsor gift",
          inclusion: {
            inclusionId: "gift",
            itemRef: "catalog:gift",
            quantity: 1,
            source: { mode: "giveaway", campaignRef: "summer" },
            redemption: { mode: "once" },
          },
        },
        {
          benefitId: "addon",
          name: "Workshop kit",
          inclusion: {
            inclusionId: "kit",
            itemRef: "catalog:kit",
            quantity: 1,
            source: { mode: "paid-addon", purchaseRef: "order-line-1" },
            redemption: { mode: "per-date", dates: ["2027-04-02"] },
          },
        },
      ],
      access,
    );
    expect(eventBenefitToTicketInclusion(benefits[1]!)).toEqual({
      inclusionId: "gift",
      itemRef: "catalog:gift",
      quantity: 1,
      source: { mode: "giveaway", campaignRef: "summer" },
      redemption: { mode: "once" },
    });
  });
  it("rejects inclusion scopes outside the event access allowlist", () => {
    expect(() =>
      parseEventBenefits(
        [
          {
            benefitId: "x",
            name: "x",
            inclusion: {
              inclusionId: "x",
              itemRef: "catalog:x",
              quantity: 1,
              source: { mode: "included" },
              redemption: { mode: "per-date", dates: ["2027-04-03"] },
            },
          },
        ],
        access,
      ),
    ).toThrow();
    expect(() =>
      parseEventBenefits(
        [
          {
            benefitId: "x",
            name: "x",
            inclusion: {
              inclusionId: "x",
              itemRef: "catalog:x",
              quantity: 1,
              source: { mode: "included" },
              redemption: { mode: "per-session", sessionIds: ["session-1"] },
            },
          },
        ],
        { mode: "dates", timeZone: "Asia/Manila", dates: ["2027-04-01"] },
      ),
    ).toThrow();
  });
  it("requires a matching event access allowlist for scoped benefits", () => {
    const dateScoped = {
      benefitId: "d",
      name: "Date gift",
      inclusion: {
        inclusionId: "d",
        itemRef: "catalog:d",
        quantity: 1,
        source: { mode: "included" },
        redemption: { mode: "per-date", dates: ["2027-04-01"] },
      },
    };
    const sessionScoped = {
      benefitId: "s",
      name: "Session gift",
      inclusion: {
        inclusionId: "s",
        itemRef: "catalog:s",
        quantity: 1,
        source: { mode: "included" },
        redemption: { mode: "per-session", sessionIds: ["session-1"] },
      },
    };
    expect(() => parseEventBenefits([dateScoped])).toThrow();
    expect(() => parseEventBenefits([sessionScoped])).toThrow();
  });
  it("rejects paid add-ons without a purchase reference and duplicate IDs", () => {
    expect(() =>
      parseEventBenefits([
        {
          benefitId: "x",
          name: "x",
          inclusion: {
            inclusionId: "x",
            itemRef: "x",
            quantity: 1,
            source: { mode: "paid-addon" },
            redemption: { mode: "once" },
          },
        },
      ]),
    ).toThrow();
    expect(() =>
      parseEventBenefits([
        {
          benefitId: "x",
          name: "x",
          inclusion: {
            inclusionId: "same",
            itemRef: "x",
            quantity: 1,
            source: { mode: "included" },
            redemption: { mode: "once" },
          },
        },
        {
          benefitId: "y",
          name: "y",
          inclusion: {
            inclusionId: "same",
            itemRef: "y",
            quantity: 1,
            source: { mode: "included" },
            redemption: { mode: "once" },
          },
        },
      ]),
    ).toThrow();
  });
  it("respects the event-entry@1 inclusion quantity bound", () => {
    expect(() =>
      parseEventBenefits([
        {
          benefitId: "x",
          name: "x",
          inclusion: {
            inclusionId: "x",
            itemRef: "x",
            quantity: 1000001,
            source: { mode: "included" },
            redemption: { mode: "once" },
          },
        },
      ]),
    ).toThrow();
  });
});
