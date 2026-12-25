import { beforeAll, describe, expect, it } from "vitest";
import { MajikKey } from "@majikah/majik-key";
import { parseMajikEventKeySource } from "../../src/core/validation/event-authority.js";

const mnemonic = "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";
const passphrase = "MajikEvent test passphrase 2026";
let key: MajikKey;

beforeAll(async () => {
  key = await MajikKey.create(mnemonic, passphrase, "event-key-source-test");
}, 30000);

describe("MajikEventKeySource validation", () => {
  it("accepts the explicit generate source", () => {
    expect(parseMajikEventKeySource({
      kind: "generate",
      vaultPassphrase: passphrase
    })).toMatchObject({ kind: "generate", vaultPassphrase: passphrase });
  });

  it("accepts the explicit mnemonic source without inferring the source kind", () => {
    expect(parseMajikEventKeySource({
      kind: "mnemonic",
      mnemonic,
      vaultPassphrase: passphrase
    })).toMatchObject({ kind: "mnemonic", mnemonic, vaultPassphrase: passphrase });
  });

  it("accepts only an unlocked, core-complete MajikKey instance", () => {
    expect(parseMajikEventKeySource({ kind: "instance", key })).toMatchObject({
      kind: "instance"
    });

    key.lock();
    expect(() => parseMajikEventKeySource({ kind: "instance", key })).toThrow();
  });

  it("accepts dangerous JSON only through the explicit dangerous-json mode", () => {
    expect(parseMajikEventKeySource({
      kind: "dangerous-json",
      json: "{\"privateKeyBase64\":\"transient\"}"
    })).toMatchObject({ kind: "dangerous-json" });
  });

  it.each([
    null,
    undefined,
    {},
    { kind: "unknown" },
    { kind: "generate" },
    { kind: "generate", vaultPassphrase: "" },
    { kind: "mnemonic", mnemonic: "", vaultPassphrase: passphrase },
    { kind: "instance", key: {} },
    { kind: "dangerous-json", json: 42 }
  ])("rejects malformed or implicit key sources: %j", (source) => {
    expect(() => parseMajikEventKeySource(source)).toThrow();
  });

  it("rejects dangerous JSON objects that exceed the configured nesting depth", () => {
    const deeplyNested: Record<string, unknown> = {};
    let cursor = deeplyNested;
    for (let index = 0; index < 66; index += 1) {
      const next: Record<string, unknown> = {};
      cursor.child = next;
      cursor = next;
    }
    expect(() => parseMajikEventKeySource({ kind: "dangerous-json", json: deeplyNested }))
      .toThrow(/bounded|depth/i);
  });

  it("rejects dangerous JSON objects that exceed the node budget", () => {
    const tooManyValues = Array.from({ length: 100_001 }, () => null);
    expect(() => parseMajikEventKeySource({ kind: "dangerous-json", json: { values: tooManyValues } }))
      .toThrow(/bounded|depth/i);
  });

  it("rejects hostile proxy-backed JSON without leaking reflection errors", () => {
    const hostile = new Proxy({}, { ownKeys() { throw new Error("hostile ownKeys trap"); } });
    expect(() => parseMajikEventKeySource({ kind: "dangerous-json", json: hostile }))
      .toThrow(/bounded|plain JSON-safe/i);
  });

  it("rejects accessor-backed fields without invoking their getters", () => {
    let getterCalled = false;
    const source = Object.defineProperties({}, {
      kind: { value: "generate", enumerable: true },
      vaultPassphrase: {
        enumerable: true,
        get() {
          getterCalled = true;
          return passphrase;
        }
      }
    });

    expect(() => parseMajikEventKeySource(source)).toThrow();
    expect(getterCalled).toBe(false);
  });
});
