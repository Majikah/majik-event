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
    expect(result.event).toBeInstanceOf(MajikEvent);
    const serializedBytes = await result.event.serialize();
    const parsedPayload = MajikEvent.parsePayload(serializedBytes);
    const inspection = MajikEvent.inspectPayload(serializedBytes);
    expect(parsedPayload.snapshot.eventId).toBe(result.event.eventId);
    expect(inspection).toMatchObject({
      eventId: result.event.eventId,
      authorityId: result.event.authorityId,
      status: result.event.status,
      category: result.event.category,
    });
    const rebuiltPayload = MajikEvent.createPayload(
      result.event.toSnapshot(),
      result.event.authority.toPersistenceKeyJSON(),
    );
    expect(rebuiltPayload).toBeInstanceOf(Uint8Array);
    const serialized = new TextDecoder().decode(serializedBytes);
    expect(serialized).not.toContain(result.recoveryPhrase);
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
    expect(
      MajikEvent.toTicketMetadata<{ readonly festivalTrack: string }>(
        result.event.metadata,
      ),
    ).toMatchObject({
      name: "Factory Festival",
      startsAt: "2027-06-01T02:00:00.000Z",
      festivalTrack: "Main",
    });
    expect(result.event.toTicketMetadata()).toMatchObject({
      name: "Factory Festival",
      startsAt: "2027-06-01T02:00:00.000Z",
      festivalTrack: "Main",
    });
    expect("recoveryPhrase" in result.event).toBe(false);
    expect("key" in result.event).toBe(false);
    result.event.authority.lock();
  }, 30_000);

  it("imports valid 12- and 24-word mnemonics without retaining recovery material", async () => {
    const twelveWordMnemonic =
      "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";
    const twentyFourWordMnemonic = await MajikKey.generateMnemonic(256, "en");
    const passphrase = "MajikEvent imported mnemonic regression passphrase";
    const twelveWord = await MajikEvent.create({
      keySource: {
        kind: "mnemonic",
        mnemonic: twelveWordMnemonic,
        vaultPassphrase: passphrase,
      },
      details: { name: "Twelve-word import" },
    });
    const twentyFourWord = await MajikEvent.create({
      keySource: {
        kind: "mnemonic",
        mnemonic: twentyFourWordMnemonic,
        vaultPassphrase: passphrase,
      },
      details: { name: "Twenty-four-word import" },
    });

    expect("recoveryPhrase" in twelveWord).toBe(false);
    expect("recoveryPhrase" in twentyFourWord).toBe(false);
    expect(twelveWord.event.eventId).not.toBe(twentyFourWord.event.eventId);
    expect(twelveWord.event.authority.identity.keyFingerprint).not.toBe(
      twentyFourWord.event.authority.identity.keyFingerprint,
    );

    for (const [created, mnemonic] of [
      [twelveWord, twelveWordMnemonic],
      [twentyFourWord, twentyFourWordMnemonic],
    ] as const) {
      expect(new TextDecoder().decode(await created.event.serialize())).not.toContain(
        mnemonic,
      );
      created.event.authority.lock();
    }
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
