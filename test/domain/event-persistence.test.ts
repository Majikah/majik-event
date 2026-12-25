import { describe, expect, it } from "vitest";
import { MajikKey } from "@majikah/majik-key";
import { MajikEvent } from "../../src/core/domain/event/majik-event.js";

const PASSPHRASE = "MajikEvent persistence test passphrase";

async function createEvent(name = "Persistence test event") {
  const mnemonic = await MajikKey.generateMnemonic(128, "en");
  const key = await MajikKey.create(mnemonic, PASSPHRASE, name);
  const result = await MajikEvent.create({
    keySource: { kind: "instance", key },
    details: { name },
  });
  return { event: result.event, key };
}

function bootstrapInput() {
  const issuedAt = new Date().toISOString();
  const validUntil = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  return {
    issuedAt,
    validUntil,
    policy: {
      manifestMaxAgeMs: 24 * 60 * 60 * 1000,
      statusMaxAgeMs: 24 * 60 * 60 * 1000,
      contextMaxAgeMs: 24 * 60 * 60 * 1000,
      maxClockSkewMs: 5 * 60 * 1000,
      auditRetentionDays: 365,
      receiptRetentionDays: 365,
    },
    metadataOrigins: [],
  };
}

describe("MajikEvent V1 persistence", () => {
  it("restores unbootstrapped events with their key locked and without inventing trust records", async () => {
    const { event } = await createEvent("Unbootstrapped persistence event");

    const restored = await MajikEvent.restore(await event.serialize());

    expect(restored.eventId).toBe(event.eventId);
    expect(restored.authority.state.lockState).toBe("locked");
    expect(restored.authority.state.rotationRevision).toBe(0);
    expect(restored.authority.toSnapshot().trustAnchor).toBeUndefined();
    expect(restored.authority.toSnapshot().trustBundle).toBeUndefined();

    restored.authority.lock();
    event.authority.lock();
  });

  it("restores caller-typed metadata extensions through the supplied parser", async () => {
    type CustomMetadata = { readonly campaign: string };
    const mnemonic = await MajikKey.generateMnemonic(128, "en");
    const key = await MajikKey.create(mnemonic, PASSPHRASE, "Typed extension persistence event");
    const created = await MajikEvent.create<CustomMetadata>({
      keySource: { kind: "instance", key },
      details: { name: "Typed extension event" },
      metadataExtensions: { campaign: "winter-release" },
    });
    const restored = await MajikEvent.restore<CustomMetadata>(
      await created.event.serialize(),
      (value) => {
        if (typeof value !== "object" || value === null ||
            !("campaign" in value) || typeof value.campaign !== "string") {
          throw new TypeError("Custom campaign metadata is invalid.");
        }
        return { campaign: value.campaign };
      },
    );

    expect(restored.metadataExtensions.campaign).toBe("winter-release");
    restored.authority.lock();
    created.event.authority.lock();
  });

  it("returns detached binary content from the public event snapshot", async () => {
    const mnemonic = await MajikKey.generateMnemonic(128, "en");
    const key = await MajikKey.create(mnemonic, PASSPHRASE, "Detached snapshot event");
    const created = await MajikEvent.create({
      keySource: { kind: "instance", key },
      details: { name: "Detached snapshot event" },
      content: {
        images: [{
          type: "binary",
          mediaType: "image/png",
          data: new Uint8Array([1, 2, 3]),
        }],
      },
    });
    const snapshot = created.event.toSnapshot();
    const image = snapshot.content.images[0];
    if (image?.type !== "binary") throw new Error("Expected a binary event image.");
    image.data[0] = 255;

    const eventImage = created.event.content.images[0];
    if (eventImage?.type !== "binary") throw new Error("Expected a binary event image.");
    expect(eventImage.data).toEqual(new Uint8Array([1, 2, 3]));
    created.event.authority.lock();
  });

  it("round-trips event state and restores its dedicated MajikKey locked", async () => {
    const { event, key } = await createEvent();
    await event.authority.createBootstrap(bootstrapInput());

    const serialized = await event.serialize();
    const raw = new TextDecoder().decode(serialized);
    expect(raw).not.toContain("privateKeyBase64");
    expect(raw).not.toContain("mlKemSecretKeyBase64");
    expect(raw).not.toContain(PASSPHRASE);
    expect(key.isUnlocked).toBe(true);

    const restored = await MajikEvent.restore(serialized);
    expect(restored.eventId).toBe(event.eventId);
    expect(restored.authorityId).toBe(event.authorityId);
    expect(restored.details).toEqual(event.details);
    expect(restored.authority.identity).toEqual(event.authority.identity);
    expect(restored.authority.state.lockState).toBe("locked");
    expect(restored.authority.toSnapshot().trustBundle).toEqual(
      event.authority.toSnapshot().trustBundle,
    );
    expect(() => restored.authority.assertContextCurrent()).not.toThrow();

    await restored.authority.unlock(PASSPHRASE);
    expect(restored.authority.state.lockState).toBe("unlocked");
    expect(() => restored.authority.createTicketSigningProvider()).not.toThrow();

    restored.authority.lock();
    event.authority.lock();
  });

  it("restores rotated authorities against the replacement key and keeps the original trust anchor", async () => {
    const { event, key: previousKey } = await createEvent("Rotated persistence event");
    const originalEventId = event.eventId;
    const bootstrap = await event.authority.createBootstrap(bootstrapInput());
    const replacementMnemonic = await MajikKey.generateMnemonic(128, "en");
    const replacementKey = await MajikKey.create(
      replacementMnemonic,
      PASSPHRASE,
      "Replacement persistence authority",
    );
    await event.authority.rotateKey({
      nextKeySource: { kind: "instance", key: replacementKey },
      effectiveAt: new Date().toISOString(),
      reason: "Persistence round-trip key rotation",
    });
    expect(event.eventId).toBe(originalEventId);

    const restored = await MajikEvent.restore(await event.serialize());
    expect(restored.eventId).toBe(originalEventId);
    expect(restored.authority.state.rotationRevision).toBe(1);
    expect(restored.authority.identity.keyFingerprint).toBe(replacementKey.fingerprint);
    expect(restored.authority.toSnapshot().trustAnchor).toEqual(bootstrap.trustAnchor);
    expect(restored.authority.toSnapshot().trustBundle?.manifests).toHaveLength(
      event.authority.toSnapshot().trustBundle?.manifests.length ?? 0,
    );
    expect(restored.authority.state.lockState).toBe("locked");
    await restored.authority.unlock(PASSPHRASE);
    expect(() => restored.authority.assertContextCurrent()).not.toThrow();

    restored.authority.lock();
    event.authority.lock();
    previousKey.lock();
  });

  it("keeps EventId stable through schedule amendments", async () => {
    const { event } = await createEvent("Stable identity schedule amendment event");
    const originalEventId = event.eventId;

    event.amendSchedule({
      expectedRevision: 0,
      occurredAt: "2026-12-25T00:00:00.000Z",
      reason: "Publish the initial schedule",
      schedule: {
        timeZone: "Asia/Manila",
        dates: [{
          dateId: "main-date",
          calendarDate: "2027-04-01",
          startsAt: "2027-04-01T01:00:00.000Z",
          endsAt: "2027-04-01T10:00:00.000Z",
        }],
      },
    });
    event.amendSchedule({
      expectedRevision: 1,
      occurredAt: "2026-12-25T01:00:00.000Z",
      reason: "Adjust the opening time",
      schedule: {
        timeZone: "Asia/Manila",
        dates: [{
          dateId: "main-date",
          calendarDate: "2027-04-01",
          startsAt: "2027-04-01T02:00:00.000Z",
          endsAt: "2027-04-01T11:00:00.000Z",
        }],
      },
    });

    expect(event.schedule?.revision).toBe(2);
    expect(event.eventId).toBe(originalEventId);
    event.authority.lock();
  });

  it("rejects an event snapshot whose lifecycle summary diverges from its replayable history", async () => {
    const { event } = await createEvent("Tampered lifecycle persistence event");
    const serialized = await event.serialize();
    const envelope = JSON.parse(new TextDecoder().decode(serialized)) as {
      snapshot: { lifecycle: { status: string; history: unknown[] } };
    };
    envelope.snapshot.lifecycle.status = "completed";
    const tampered = new TextEncoder().encode(JSON.stringify(envelope));

    await expect(MajikEvent.restore(tampered)).rejects.toThrow(/lifecycle summary|transition history/i);
    event.authority.lock();
  });

  it("rejects a stored authority context fingerprint that no longer matches the signed context record", async () => {
    const { event } = await createEvent("Tampered context fingerprint event");
    await event.authority.createBootstrap(bootstrapInput());
    const serialized = await event.serialize();
    const envelope = JSON.parse(new TextDecoder().decode(serialized)) as {
      snapshot: { authority: { contextFingerprint: string } };
    };
    envelope.snapshot.authority.contextFingerprint = "tampered-context-fingerprint";
    const tampered = new TextEncoder().encode(JSON.stringify(envelope));

    await expect(MajikEvent.restore(tampered)).rejects.toThrow(/fingerprint/i);
    event.authority.lock();
  });

  it("sanitizes malformed persisted key records without echoing secret fields", async () => {
    const { event } = await createEvent("Malformed persisted key record event");
    const serialized = await event.serialize();
    const envelope = JSON.parse(new TextDecoder().decode(serialized)) as {
      key: unknown;
    };
    const secretMarker = "PERSISTED_KEY_SECRET_CANARY";
    envelope.key = { privateKeyBase64: secretMarker };

    const failure = await MajikEvent.restore(
      new TextEncoder().encode(JSON.stringify(envelope)),
    ).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(TypeError);
    expect((failure as Error).message).toBe(
      "Persisted MajikEvent authority key data is invalid or unsupported.",
    );
    expect((failure as Error).message).not.toContain(secretMarker);
    event.authority.lock();
  });

  it("preserves a stale signed-context boundary rather than blessing changed state during restore", async () => {
    const { event, key } = await createEvent("Stale context persistence event");
    await event.authority.createBootstrap(bootstrapInput());
    event.updateDetails({ name: "Changed after authority context publication" });

    const restored = await MajikEvent.restore(await event.serialize());

    expect(restored.details.name).toBe("Changed after authority context publication");
    expect(() => restored.authority.assertContextCurrent()).toThrow(/stale/i);
    restored.authority.lock();
    event.authority.lock();
    key.lock();
  });
});
