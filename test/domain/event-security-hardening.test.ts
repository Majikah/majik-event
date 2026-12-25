import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Buffer } from "node:buffer";
import { MajikKey } from "@majikah/majik-key";
import { MajikEvent } from "../../src/core/domain/event/majik-event.js";
import { createEventSchedule } from "../../src/core/services/event-schedule-service.js";

const mnemonic =
  "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";
const invalidChecksumMnemonic = "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon";
const passphrase = "MajikEvent security boundary test passphrase";

let key: MajikKey;

beforeAll(async () => {
  key = await MajikKey.create(mnemonic, passphrase, "security-boundary-test");
}, 30000);

beforeEach(async () => {
  if (key.isLocked) await key.unlock(passphrase);
});

afterAll(() => {
  key?.lock();
});

describe("MajikEvent security boundaries", () => {
  it("rejects a checksum-invalid mnemonic and does not echo secrets in errors", async () => {
    let failure: unknown;
    try {
      await MajikEvent.create({
        keySource: {
          kind: "mnemonic",
          mnemonic: invalidChecksumMnemonic,
          vaultPassphrase: passphrase,
        },
        details: { name: "Invalid checksum attempt" },
      });
    } catch (error) {
      failure = error;
    }

    expect(failure).toBeInstanceOf(TypeError);
    expect(String(failure)).toMatch(/could not initialize the key source/i);
    expect(String(failure)).not.toContain(invalidChecksumMnemonic);
    expect(String(failure)).not.toContain(passphrase);
  });

  it("rejects conflicting raw dangerous-secret projections without a fallback path", async () => {
    const dangerous = key.toDangerousJSON();
    const conflicting = {
      ...dangerous,
      secretKeys: {
        ...(dangerous.secretKeys ?? {}),
        "classic:x25519": Buffer.alloc(32, 0xa5).toString("base64"),
      },
    };

    expect(() => MajikKey.fromDangerousJSON(conflicting)).toThrow(
      /conflicting dangerous secret fields/i,
    );

    let failure: unknown;
    try {
      await MajikEvent.create({
        keySource: {
          kind: "dangerous-json",
          json: JSON.stringify(conflicting),
        },
        details: { name: "Conflicting dangerous key import" },
      });
    } catch (error) {
      failure = error;
    }

    expect(failure).toBeInstanceOf(TypeError);
    expect(String(failure)).toMatch(/could not initialize the key source/i);
    expect(String(failure)).not.toContain(dangerous.privateKeyBase64);
    expect(String(failure)).not.toContain(passphrase);
  });

  it("rejects malformed dangerous JSON with a sanitized error and emits no secret-bearing logs", async () => {
    const malformed = "not-json-with-sensitive-import-marker";
    const spies = (["debug", "info", "log", "warn", "error"] as const).map(
      (method) => vi.spyOn(console, method).mockImplementation(() => undefined),
    );
    let failure: unknown;
    try {
      await MajikEvent.create({
        keySource: { kind: "dangerous-json", json: malformed },
        details: { name: "Malformed dangerous import" },
      });
    } catch (error) {
      failure = error;
    }

    try {
      expect(failure).toBeInstanceOf(TypeError);
      expect(String(failure)).toMatch(/could not initialize the key source/i);
      expect(String(failure)).not.toContain(malformed);
      const logOutput = spies
        .flatMap((spy) => spy.mock.calls.flat())
        .map((value) => String(value))
        .join("\n");
      expect(logOutput).not.toContain(malformed);
      expect(logOutput).not.toContain(passphrase);
      expect(logOutput).not.toContain(mnemonic);
    } finally {
      for (const spy of spies) spy.mockRestore();
    }
  });

  it("keeps mnemonics, passphrases, and raw private material out of event and ticket serialization", async () => {
    const dangerous = key.toDangerousJSON();
    const created = await MajikEvent.create({
      keySource: { kind: "instance", key },
      details: { name: "Secret egress boundary event" },
      schedule: createEventSchedule({
        timeZone: "Asia/Manila",
        dates: [
          {
            dateId: "security-test-date",
            calendarDate: "2027-04-01",
            startsAt: "2027-04-01T01:00:00.000Z",
            endsAt: "2027-04-01T10:00:00.000Z",
          },
        ],
        sessions: [],
      }),
    });
    const wire = new TextDecoder().decode(await created.event.serialize());
    const ticketMetadata = JSON.stringify(created.event.toTicketMetadata());
    const publicIdentity = JSON.stringify({
      signer: created.event.authority.identity.signer,
      publicIdentity: {
        authorityId: created.event.authority.identity.publicIdentity.authorityId,
        keyId: created.event.authority.identity.publicIdentity.keyId,
        publicKeyFingerprint:
          created.event.authority.identity.publicIdentity.publicKeyFingerprint,
        publicKey: Array.from(
          created.event.authority.identity.publicIdentity.publicKey,
        ),
        algorithmCapabilities:
          created.event.authority.identity.publicIdentity.algorithmCapabilities,
      },
    });
    const rawSecrets = [
      mnemonic,
      passphrase,
      dangerous.privateKeyBase64,
      dangerous.mlKemSecretKeyBase64,
      dangerous.edSecretKeyBase64,
      dangerous.mlDsaSecretKeyBase64,
      dangerous.btcSecretKeyBase64,
      ...Object.values(dangerous.secretKeys ?? {}),
    ].filter((secret): secret is string => typeof secret === "string");

    for (const secret of rawSecrets) {
      expect(wire).not.toContain(secret);
      expect(ticketMetadata).not.toContain(secret);
      expect(publicIdentity).not.toContain(secret);
    }
    for (const output of [wire, ticketMetadata, publicIdentity]) {
      expect(output).not.toMatch(
        /"privateKeyBase64"|"secretKeys"|"mnemonic"|"vaultPassphrase"/i,
      );
    }

    created.event.authority.lock();
  });

  it("freezes aggregate classes and rejects calls that bypass the validated constructor", async () => {
    const created = await MajikEvent.create({
      keySource: { kind: "instance", key },
      details: { name: "Frozen aggregate boundary" },
    });

    expect(Object.isFrozen(MajikEvent)).toBe(true);
    expect(Object.isFrozen(MajikEvent.prototype)).toBe(true);
    expect(Object.isFrozen(created.event)).toBe(true);
    expect(Object.isFrozen(Object.getPrototypeOf(created.event))).toBe(true);
    expect(Object.isFrozen(Object.getPrototypeOf(created.event.authority))).toBe(
      true,
    );

    const internalBridge = MajikEvent as unknown as {
      fromValidatedState(state: unknown, authority: unknown): unknown;
    };
    expect(() => internalBridge.fromValidatedState({}, {})).toThrow(
      /validated factory/i,
    );

    created.event.authority.lock();
  });

  it("rejects oversized serialized event input before JSON decoding", async () => {
    const oversized = new Uint8Array(32 * 1024 * 1024 + 1);
    await expect(MajikEvent.restore(oversized)).rejects.toThrow(/32 MiB/i);
  });
});
