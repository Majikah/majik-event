import { describe, expect, it } from "vitest";
import { createTicketDigest, isTicketDigest } from "@majikah/majik-ticket";
import type { MajikKeyJSON } from "@majikah/majik-key";
import {
  EVENT_PROTOCOL_V1,
  InvalidEventProtocolError,
  UnsupportedEventProtocolVersionError,
} from "../../../src/core/protocol/index.js";
import type { EventProtocolV1Document } from "../../../src/core/protocol/v1/snapshot.js";
import {
  parseEventProtocolV1Document,
  parseSafeMajikKeyJSON,
  readEventProtocolDescriptor,
  serializeEventProtocolV1,
} from "../../../src/core/protocol/v1/serialization.js";

function createKeyJson(): MajikKeyJSON {
  return {
    id: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
    label: "V1 persistence test",
    publicKey: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
    fingerprint: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
    salt: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
    backup: "encrypted-mnemonic-verification-data",
    timestamp: "2026-12-24T00:00:00.000Z",
    keysVersion: 1,
    keys: [
      {
        id: "classic:x25519",
        publicKey: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
        encryptedSecretKey: "encrypted-x25519-secret",
        derivation: { scheme: "legacy-v1", version: 1 },
      },
    ],
  } as unknown as MajikKeyJSON;
}

function createDocument(snapshot: unknown): EventProtocolV1Document {
  return {
    descriptor: EVENT_PROTOCOL_V1,
    snapshot: snapshot as EventProtocolV1Document["snapshot"],
    key: createKeyJson(),
  };
}

describe("MajikEvent V1 serialization", () => {
  it("round-trips typed bytes and MajikTicket digests without losing their runtime types", () => {
    const digest = createTicketDigest("event-snapshot-digest");
    const snapshot = {
      payload: {
        publicKey: new Uint8Array([0, 1, 2, 127, 255]),
        digest,
      },
    };
    const bytes = serializeEventProtocolV1(createDocument(snapshot));
    const parsed = parseEventProtocolV1Document(bytes);
    const payload = (
      parsed.snapshot as unknown as {
        readonly payload: {
          readonly publicKey: Uint8Array;
          readonly digest: unknown;
        };
      }
    ).payload;

    expect(payload.publicKey).toEqual(new Uint8Array([0, 1, 2, 127, 255]));
    expect(payload.publicKey).toBeInstanceOf(Uint8Array);
    expect(isTicketDigest(payload.digest)).toBe(true);
    expect(
      isTicketDigest(payload.digest) && payload.digest.equals(digest),
    ).toBe(true);
  });

  it("encodes deterministically regardless of plain-object property insertion order", () => {
    const first = serializeEventProtocolV1(
      createDocument({
        details: { name: "Event", description: "Example" },
        nested: { zebra: 1, alpha: 2 },
      }),
    );
    const second = serializeEventProtocolV1(
      createDocument({
        nested: { alpha: 2, zebra: 1 },
        details: { description: "Example", name: "Event" },
      }),
    );

    expect(first).toEqual(second);
  });

  it("rejects duplicate JSON object members instead of silently accepting the last value", () => {
    const input = new TextEncoder().encode(
      '{"descriptor":{"format":"MAJIKEVENT","version":1},"snapshot":{},"key":{},"snapshot":{}}',
    );

    expect(() => parseEventProtocolV1Document(input)).toThrow(/duplicate/i);
  });

  it("rejects truncated and invalid UTF-8 envelopes", () => {
    expect(() =>
      parseEventProtocolV1Document(new TextEncoder().encode('{"descriptor":')),
    ).toThrow(InvalidEventProtocolError);
    expect(() =>
      readEventProtocolDescriptor(new Uint8Array([0xff, 0xfe, 0xfd])),
    ).toThrow(InvalidEventProtocolError);
  });

  it("rejects an unknown future version without falling back to V1", () => {
    const input = new TextEncoder().encode(
      '{"descriptor":{"format":"MAJIKEVENT","version":2},"snapshot":{},"key":{}}',
    );

    expect(() => readEventProtocolDescriptor(input)).toThrow(
      UnsupportedEventProtocolVersionError,
    );
  });

  it("rejects unsupported formats and unsafe nested object names", () => {
    const unsupported = new TextEncoder().encode(
      '{"descriptor":{"format":"MJKTIX","version":1},"snapshot":{},"key":{}}',
    );
    const unsafe = new TextEncoder().encode(
      '{"descriptor":{"format":"MAJIKEVENT","version":1},"snapshot":{"nested":{"__proto__":{}}},"key":{}}',
    );

    expect(() => readEventProtocolDescriptor(unsupported)).toThrow(
      InvalidEventProtocolError,
    );
    expect(() => parseEventProtocolV1Document(unsafe)).toThrow(/unsafe/i);
  });

  it("rejects raw private-key fields and wire byte tags inside persisted MajikKey JSON", () => {
    const key = {
      ...createKeyJson(),
      keys: [
        {
          id: "classic:x25519",
          publicKey: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
          encryptedSecretKey: "encrypted",
          privateKeyBase64: "raw-secret",
          derivation: { scheme: "legacy-v1", version: 1 },
        },
      ],
    };

    expect(() => parseSafeMajikKeyJSON(key)).toThrow(
      /raw private-key|unsafe property/i,
    );

    const wireTaggedKey = {
      ...createKeyJson(),
      keys: [
        {
          id: "classic:x25519",
          publicKey: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
          encryptedSecretKey: "encrypted",
          derivation: { scheme: "legacy-v1", version: 1 },
          extension: { $majikEvent: "bytes", data: "AQ==" },
        },
      ],
    };
    expect(() => parseSafeMajikKeyJSON(wireTaggedKey)).toThrow(
      /unsafe property/i,
    );
  });
});
