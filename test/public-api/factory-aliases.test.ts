import { describe, expect, it } from "vitest";
import { MajikKey } from "@majikah/majik-key";
import { MajikEvent, createEvent, createMajikEvent } from "../../src/index.js";

describe("MajikEvent creation factory", () => {
  it("uses one factory implementation and returns generated recovery material exactly once", async () => {
    expect(createEvent).toBe(createMajikEvent);
    const result = await MajikEvent.create({
      keySource: {
        kind: "generate",
        vaultPassphrase: "test-passphrase-for-majik-event",
      },
      details: { name: "Factory Festival", description: "Created by the SDK" },
      category: "festival",
      schedule: {
        timeZone: "Asia/Manila",
        dates: [
          {
            dateId: "opening",
            calendarDate: "2027-06-01",
            startsAt: "2027-06-01T10:00:00+08:00",
            endsAt: "2027-06-01T18:00:00+08:00",
          },
        ],
      },
      venue: {
        type: "physical",
        venueId: "main-hall",
        name: "Main Hall",
        address: { city: "Manila", country: "Philippines", countryCode: "PH" },
      },
      content: {
        organizers: [{ organizerId: "org-1", name: "Community Org" }],
      },
      metadataExtensions: { festivalTrack: "Main" },
    });

    expect(result.recoveryPhrase).toBeDefined();
    if (result.recoveryPhrase === undefined)
      throw new Error("Generated creation must return its recovery phrase.");
    expect(result.recoveryPhrase.split(" ")).toHaveLength(24);
    expect(result.event.authority.state.lockState).toBe("unlocked");
    expect(result.event.metadata).toMatchObject({
      name: "Factory Festival",
      category: "festival",
      startsAt: "2027-06-01T02:00:00.000Z",
      endsAt: "2027-06-01T10:00:00.000Z",
      timeZone: "Asia/Manila",
      venue: { name: "Main Hall", city: "Manila", country: "Philippines" },
      organizer: { name: "Community Org" },
      festivalTrack: "Main",
    });
    expect(result.event.toTicketMetadata()).toMatchObject({
      name: "Factory Festival",
      startsAt: "2027-06-01T02:00:00.000Z",
      festivalTrack: "Main",
    });
    expect("recoveryPhrase" in result.event).toBe(false);
    expect("key" in result.event).toBe(false);
  }, 30_000);

  it("does not create a replacement key when an explicit key source is invalid", async () => {
    await expect(
      MajikEvent.create({
        keySource: { kind: "instance", key: {} as MajikKey },
        details: { name: "Invalid" },
      }),
    ).rejects.toThrow(/actual MajikKey/);
  });
});
