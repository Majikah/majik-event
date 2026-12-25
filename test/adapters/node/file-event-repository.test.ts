import { afterEach, describe, expect, it } from "vitest";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MajikKey } from "@majikah/majik-key";
import { MajikEvent } from "../../../src/core/domain/event/majik-event.js";
import { EventRepositoryConflictError } from "../../../src/core/ports/event-repository.js";
import {
  EventRepositoryBusyError,
  NodeFileEventRepository,
} from "../../../src/adapters/node/file-event-repository.js";

const PASSPHRASE = "MajikEvent Node repository test passphrase";
const directories: string[] = [];

async function createRepository() {
  const directory = await mkdtemp(join(tmpdir(), "majik-event-repository-"));
  directories.push(directory);
  return {
    directory,
    repository: await NodeFileEventRepository.open({
      directory,
      lockTimeoutMs: 500,
      lockRetryIntervalMs: 5,
    }),
  };
}

async function createEvent(name: string, key?: MajikKey) {
  const eventKey =
    key ??
    (await MajikKey.create(
      await MajikKey.generateMnemonic(128, "en"),
      PASSPHRASE,
      name,
    ));
  const created = await MajikEvent.create({
    keySource: { kind: "instance", key: eventKey },
    details: { name },
  });
  return {
    event: created.event,
    key: eventKey,
    serialized: await created.event.serialize(),
  };
}

afterEach(async () => {
  await Promise.all(
    directories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true })),
  );
});

describe("NodeFileEventRepository", () => {
  it("persists validated event documents and returns detached payload bytes", async () => {
    const { repository } = await createRepository();
    const { event, serialized } = await createEvent("Node repository event");

    await repository.save({
      eventId: event.eventId,
      authorityKeyFingerprint: event.authority.identity.keyFingerprint,
      serializedEvent: serialized,
    });

    const byId = await repository.get(event.eventId);
    const byFingerprint = await repository.getByAuthorityKeyFingerprint(
      event.authority.identity.keyFingerprint,
    );
    expect(byId?.serializedEvent).toEqual(serialized);
    expect(byFingerprint?.eventId).toBe(event.eventId);

    byId!.serializedEvent[0] = byId!.serializedEvent[0]! ^ 0xff;
    expect(await repository.get(event.eventId)).toMatchObject({
      eventId: event.eventId,
      serializedEvent: serialized,
    });
    event.authority.lock();
  });

  it("rejects repository indexes that disagree with the serialized event", async () => {
    const { repository } = await createRepository();
    const { event, serialized } = await createEvent(
      "Repository identity mismatch",
    );

    await expect(
      repository.save({
        eventId: event.eventId,
        authorityKeyFingerprint:
          "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=" as typeof event.authority.identity.keyFingerprint,
        serializedEvent: serialized,
      }),
    ).rejects.toThrow(/fingerprint does not match/i);

    expect(await repository.get(event.eventId)).toBeUndefined();
    event.authority.lock();
  });

  it("atomically rejects duplicate authority-key fingerprints across distinct events", async () => {
    const { repository } = await createRepository();
    const { event: first, key } = await createEvent(
      "Repository uniqueness first",
    );
    const { event: second, serialized } = await createEvent(
      "Repository uniqueness second",
      key,
    );

    await repository.save({
      eventId: first.eventId,
      authorityKeyFingerprint: first.authority.identity.keyFingerprint,
      serializedEvent: await first.serialize(),
    });

    await expect(
      repository.save({
        eventId: second.eventId,
        authorityKeyFingerprint: second.authority.identity.keyFingerprint,
        serializedEvent: serialized,
      }),
    ).rejects.toBeInstanceOf(EventRepositoryConflictError);

    expect(await repository.get(second.eventId)).toBeUndefined();
    first.authority.lock();
    second.authority.lock();
  });

  it("supports same-event authority key rotation as one index replacement", async () => {
    const { repository } = await createRepository();
    const { event } = await createEvent("Repository rotation");
    const previousFingerprint = event.authority.identity.keyFingerprint;
    await event.authority.createBootstrap({
      issuedAt: new Date().toISOString(),
      validUntil: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      policy: {
        manifestMaxAgeMs: 24 * 60 * 60 * 1000,
        statusMaxAgeMs: 24 * 60 * 60 * 1000,
        contextMaxAgeMs: 24 * 60 * 60 * 1000,
        maxClockSkewMs: 5 * 60 * 1000,
        auditRetentionDays: 365,
        receiptRetentionDays: 365,
      },
      metadataOrigins: [],
    });
    await repository.save({
      eventId: event.eventId,
      authorityKeyFingerprint: previousFingerprint,
      serializedEvent: await event.serialize(),
    });

    const replacement = await MajikKey.create(
      await MajikKey.generateMnemonic(128, "en"),
      PASSPHRASE,
      "Repository rotation replacement",
    );
    await event.authority.rotateKey({
      nextKeySource: { kind: "instance", key: replacement },
      effectiveAt: new Date().toISOString(),
      reason: "Node repository rotation test",
    });
    const nextFingerprint = event.authority.identity.keyFingerprint;
    await repository.save({
      eventId: event.eventId,
      authorityKeyFingerprint: nextFingerprint,
      serializedEvent: await event.serialize(),
    });

    expect(
      await repository.getByAuthorityKeyFingerprint(previousFingerprint),
    ).toBeUndefined();
    expect(
      (await repository.getByAuthorityKeyFingerprint(nextFingerprint))?.eventId,
    ).toBe(event.eventId);
    event.authority.lock();
  });

  it("deletes an event and releases both repository indexes", async () => {
    const { repository } = await createRepository();
    const { event, serialized } = await createEvent("Repository delete test");
    const fingerprint = event.authority.identity.keyFingerprint;
    await repository.save({
      eventId: event.eventId,
      authorityKeyFingerprint: fingerprint,
      serializedEvent: serialized,
    });

    await repository.delete(event.eventId);

    expect(await repository.get(event.eventId)).toBeUndefined();
    expect(
      await repository.getByAuthorityKeyFingerprint(fingerprint),
    ).toBeUndefined();
    event.authority.lock();
  });

  it("detects payload tampering through the manifest digest", async () => {
    const { repository, directory } = await createRepository();
    const { event, serialized } = await createEvent("Repository tamper test");
    await repository.save({
      eventId: event.eventId,
      authorityKeyFingerprint: event.authority.identity.keyFingerprint,
      serializedEvent: serialized,
    });
    const manifest = JSON.parse(
      await readFile(join(directory, "manifest.json"), "utf8"),
    ) as {
      events: Array<{ filename: string }>;
    };
    const payloadPath = join(directory, "events", manifest.events[0]!.filename);
    const tampered = await readFile(payloadPath);
    tampered[0] = tampered[0]! ^ 0xff;
    await writeFile(payloadPath, tampered);

    await expect(repository.get(event.eventId)).rejects.toThrow(
      /integrity check/i,
    );
    event.authority.lock();
  });

  it("serializes concurrent saves from independent repository clients", async () => {
    const { repository, directory } = await createRepository();
    const secondRepository = await NodeFileEventRepository.open({
      directory,
      lockTimeoutMs: 5_000,
      lockRetryIntervalMs: 5,
    });
    const [first, second] = await Promise.all([
      createEvent("Concurrent repository writer one"),
      createEvent("Concurrent repository writer two"),
    ]);

    await Promise.all([
      repository.save({
        eventId: first.event.eventId,
        authorityKeyFingerprint: first.event.authority.identity.keyFingerprint,
        serializedEvent: first.serialized,
      }),
      secondRepository.save({
        eventId: second.event.eventId,
        authorityKeyFingerprint: second.event.authority.identity.keyFingerprint,
        serializedEvent: second.serialized,
      }),
    ]);

    expect(await repository.get(first.event.eventId)).toMatchObject({
      eventId: first.event.eventId,
    });
    expect(await secondRepository.get(second.event.eventId)).toMatchObject({
      eventId: second.event.eventId,
    });
    first.event.authority.lock();
    second.event.authority.lock();
  });

  it("fails closed when another process leaves the exclusive lock present", async () => {
    const { repository, directory } = await createRepository();
    await writeFile(join(directory, "repository.lock"), "held");
    await expect(
      repository.getByAuthorityKeyFingerprint(
        "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=" as never,
      ),
    ).rejects.toBeInstanceOf(EventRepositoryBusyError);
  });

  it("rejects accessor-backed save records without invoking getters", async () => {
    const { repository } = await createRepository();
    const { event, serialized } = await createEvent("Accessor record rejection");
    let getterCalled = false;
    const record = Object.defineProperties(
      {},
      {
        eventId: { enumerable: true, value: event.eventId },
        authorityKeyFingerprint: {
          enumerable: true,
          value: event.authority.identity.keyFingerprint,
        },
        serializedEvent: {
          enumerable: true,
          get() {
            getterCalled = true;
            return serialized;
          },
        },
      },
    );

    await expect(repository.save(record as never)).rejects.toThrow(
      /plain data record/i,
    );
    expect(getterCalled).toBe(false);
    expect(await repository.get(event.eventId)).toBeUndefined();
    event.authority.lock();
  });

  it("rejects oversized serialized event payloads before decoding", async () => {
    const { repository } = await createRepository();
    const oversized = new Uint8Array(32 * 1024 * 1024 + 1);

    await expect(
      repository.save({
        eventId: "123e4567-e89b-42d3-a456-426614174000" as never,
        authorityKeyFingerprint:
          "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=" as never,
        serializedEvent: oversized,
      }),
    ).rejects.toThrow(/bounded 1-byte-to-32-MiB/i);
  });
});
