import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { MajikKey } from "@majikah/majik-key";
import {
  parseAuthorityId,
  parseAuthorityKeyId,
  parseSignerId,
} from "@majikah/majik-ticket";
import { createEventAuthority } from "../../src/core/domain/authority/event-authority.js";
import type { EventAuthorityIdentity } from "../../src/core/domain/authority/event-authority-identity.js";

const mnemonic =
  "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";
const passphrase = "MajikEvent test passphrase 2026";
let key: MajikKey;
let identity: EventAuthorityIdentity;

beforeAll(async () => {
  key = await MajikKey.create(mnemonic, passphrase, "event-authority-test");
  identity = createIdentity(key);
}, 30000);

beforeEach(async () => {
  if (key.isLocked) {
    await key.unlock(passphrase);
  }
});

describe("EventAuthority", () => {
  it("owns the MajikKey privately and exposes only the authority identity", () => {
    const authority = createEventAuthority({ key, identity });

    expect(authority.identity.authorityId).toBe(identity.authorityId);
    expect(authority.identity.keyFingerprint).toBe(key.fingerprint);
    expect("key" in authority).toBe(false);
    expect("majikKey" in authority).toBe(false);
    expect(Object.keys(authority)).not.toContain("#majikKey");
  });

  it("returns detached public identity data", () => {
    const authority = createEventAuthority({ key, identity });
    const first = authority.identity;
    first.publicIdentity.publicKey.fill(0);

    expect(authority.identity.publicIdentity.publicKey).not.toEqual(
      new Uint8Array(first.publicIdentity.publicKey.length),
    );
  });

  it("reflects the key's lock state and locks the owned key", () => {
    const authority = createEventAuthority({ key, identity });

    expect(authority.state.lockState).toBe("unlocked");
    authority.lock();

    expect(key.isLocked).toBe(true);
    expect(authority.state.lockState).toBe("locked");
  });

  it("unlocks the owned key only when explicitly requested", async () => {
    const authority = createEventAuthority({ key, identity });
    authority.lock();

    await authority.unlock(passphrase);

    expect(key.isUnlocked).toBe(true);
    expect(authority.state.lockState).toBe("unlocked");
  });

  it("rejects an identity whose key fingerprint does not match the key", () => {
    const mismatched = {
      ...identity,
      keyFingerprint: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
    } as EventAuthorityIdentity;

    expect(() => createEventAuthority({ key, identity: mismatched })).toThrow();
  });

  it("rejects a public identity whose X25519 key does not match the MajikKey", () => {
    const mismatched = {
      ...identity,
      publicIdentity: {
        ...identity.publicIdentity,
        publicKey: new Uint8Array(32),
      },
    } as EventAuthorityIdentity;

    expect(() => createEventAuthority({ key, identity: mismatched })).toThrow();
  });

  it("rejects an authority identity bound to a non-authority signer", () => {
    const mismatched = {
      ...identity,
      signer: { ...identity.signer, role: "issuer" },
    } as EventAuthorityIdentity;

    expect(() => createEventAuthority({ key, identity: mismatched })).toThrow();
  });
});

function createIdentity(majikKey: MajikKey): EventAuthorityIdentity {
  const authorityId = parseAuthorityId("authority-test");
  const authorityKeyId = parseAuthorityKeyId("authority-key-test");
  const signerId = parseSignerId("authority-signer-test");
  return {
    authorityId,
    signerId,
    authorityKeyId,
    keyFingerprint: majikKey.fingerprint,
    signer: {
      signerId,
      role: "authority",
      keyId: authorityKeyId,
      publicKeyFingerprint: majikKey.fingerprint,
      algorithmCapabilities: [],
      verificationKeys: [],
      principalId: authorityId,
    },
    publicIdentity: {
      authorityId,
      keyId: authorityKeyId,
      publicKeyFingerprint: majikKey.fingerprint,
      publicKey: majikKey.publicKey.raw.slice(),
      algorithmCapabilities: [],
    },
  };
}
