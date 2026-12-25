import { describe, expect, it } from "vitest";
import { MajikEvent } from "../../src/index.js";

describe("MajikEvent metadata conveniences", () => {
  it("exposes static parsers for raw and MajikTicket metadata", () => {
    const raw = MajikEvent.parseMetadata({ name: "Draft Event" });
    expect(raw).toEqual({ name: "Draft Event" });
    const fromTicket = MajikEvent.fromTicketMetadata({
      name: "Scheduled Event",
      startsAt: "2027-06-01T02:00:00.000Z",
      timeZone: "Asia/Manila",
    });
    expect(fromTicket).toMatchObject({
      name: "Scheduled Event",
      startsAt: "2027-06-01T02:00:00.000Z",
    });
  });

  it("applies custom extension parsers before preserving TicketMetadata values", () => {
    type Custom = { readonly track: string };
    const parsed = MajikEvent.parseMetadata<Custom>(
      { name: "Festival", track: "Main" },
      (fields) => {
        if (typeof fields.track !== "string" || fields.track.length === 0)
          throw new TypeError("track required");
        return { track: fields.track };
      },
    );
    expect(parsed.track).toBe("Main");
    expect(() =>
      MajikEvent.parseMetadata<Custom>(
        { name: "Festival", track: 1 },
        (fields) => {
          if (typeof fields.track !== "string")
            throw new TypeError("track must be a string");
          return { track: fields.track };
        },
      ),
    ).toThrow(/track must be a string/);
  });
});
