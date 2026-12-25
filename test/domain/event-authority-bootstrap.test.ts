import { describe, expect, it } from "vitest";
import { MajikKey } from "@majikah/majik-key";
import {
  MajikKeySigningProvider,
  TICKET_ISSUANCE_SCOPE,
  parseAuthorityId,
  parseAuthorityKeyId,
  parseIssuerId,
  parseSignerId,
} from "@majikah/majik-ticket";
import { createEventAuthority } from "../../src/core/domain/authority/event-authority.js";
import { createMajikEvent } from "../../src/core/domain/event/majik-event.js";
import type { EventAuthorityContextState } from "../../src/core/domain/authority/event-authority-bootstrap.js";
import type { EventAuthorityIdentity } from "../../src/core/domain/authority/event-authority-identity.js";
import { createEventTicketTrustService } from "../../src/adapters/majik-ticket/event-ticket-trust.js";

const PASSPHRASE = "MajikEvent Task 5 test passphrase";

async function createAuthority(label: string) {
  const mnemonic = await MajikKey.generateMnemonic(128, "en");
  const key = await MajikKey.create(mnemonic, PASSPHRASE, label);
  const authorityId = parseAuthorityId(label + "-authority");
  const signerId = parseSignerId(label + "-signer");
  const authorityKeyId = parseAuthorityKeyId(label + "-key");
  const provider = new MajikKeySigningProvider({
    signers: [
      {
        signerId,
        keyId: authorityKeyId,
        role: "authority",
        key,
        principalId: authorityId,
      },
    ],
    authorities: [{ authorityId, signerId }],
  });
  const signer = await provider.resolveSigner(signerId);
  const publicIdentity = await provider.resolveAuthority(authorityId);
  if (!signer || !publicIdentity)
    throw new Error("Test authority identity could not be resolved.");

  const identity: EventAuthorityIdentity = {
    authorityId,
    signerId,
    authorityKeyId,
    keyFingerprint: key.fingerprint,
    signer,
    publicIdentity,
  };
  let context: EventAuthorityContextState = {
    state: "active",
    payload: {
      eventId: "123e4567-e89b-42d3-a456-426614174000",
      name: "Authority Test Event",
      status: "scheduled",
      scheduleRevision: 1,
    },
  };
  const authority = createEventAuthority({
    key,
    identity,
    contextProvider: () => context,
  });
  return {
    key,
    identity,
    authority,
    setContext(next: EventAuthorityContextState) {
      context = next;
    },
  };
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

describe("EventAuthority MajikTicket V1 records", () => {
  it("bootstraps a verifiable trust anchor, signed status and event-entry context, then publishes a new context revision", async () => {
    const setup = await createAuthority("bootstrap-test");
    const bootstrap = await setup.authority.createBootstrap(bootstrapInput());

    const trust = createEventTicketTrustService({
      anchor: bootstrap.trustAnchor,
      bundle: bootstrap.trustBundle,
      checkpoint: bootstrap.checkpoint,
    });
    await expect(trust.verifyBundle()).resolves.toMatchObject({
      status: "authenticated",
    });
    const initialContext = await trust.resolve(bootstrap.authorityContext);
    expect(initialContext.status).toBe("current");
    if (initialContext.status !== "current")
      throw new Error("Initial event context must resolve as current.");
    expect(initialContext.snapshot.payload).toMatchObject({
      state: "active",
      value: {
        eventId: "123e4567-e89b-42d3-a456-426614174000",
        status: "scheduled",
      },
    });

    setup.setContext({
      state: "active",
      payload: {
        eventId: "123e4567-e89b-42d3-a456-426614174000",
        name: "Authority Test Event",
        status: "ongoing",
        scheduleRevision: 1,
      },
    });
    expect(() => setup.authority.assertContextCurrent()).toThrow(/stale/i);
    const published = await setup.authority.publishContext();
    setup.authority.assertContextCurrent();
    expect(published.contextRevision).toBe(2);

    const updatedTrust = createEventTicketTrustService({
      anchor: bootstrap.trustAnchor,
      bundle: published.trustBundle,
      checkpoint: bootstrap.checkpoint,
    });
    await expect(updatedTrust.verifyBundle()).resolves.toMatchObject({
      status: "authenticated",
    });
    const updatedContext = await updatedTrust.resolve(
      published.authorityContext,
    );
    expect(updatedContext.status).toBe("current");
    if (updatedContext.status !== "current")
      throw new Error("Published event context must resolve as current.");
    expect(updatedContext.snapshot.payload).toMatchObject({
      value: { status: "ongoing" },
    });

    setup.authority.lock();
  });

  it("enrolls a public issuer signer, authenticates its ticket.issue delegation, and revokes it immutably", async () => {
    const setup = await createAuthority("delegation-test");
    const bootstrap = await setup.authority.createBootstrap(bootstrapInput());
    const issuerMnemonic = await MajikKey.generateMnemonic(128, "en");
    const issuerKey = await MajikKey.create(
      issuerMnemonic,
      PASSPHRASE,
      "Test issuer",
    );
    const issuerId = parseIssuerId("issuer-delegation-test");
    const signerId = parseSignerId("issuer-delegation-signer");
    const keyId = parseAuthorityKeyId("issuer-delegation-key");
    const provider = setup.authority.createTicketSigningProvider([
      {
        signerId,
        keyId,
        role: "issuer",
        key: issuerKey,
        principalId: issuerId,
      },
    ]);
    const authoritySigner = await provider.resolveSigner(
      setup.identity.signerId,
    );
    expect(authoritySigner).toMatchObject({
      signerId: setup.identity.signerId,
      role: "authority",
      publicKeyFingerprint: setup.identity.keyFingerprint,
    });
    const signer = await provider.resolveSigner(signerId);
    if (!signer) throw new Error("Test issuer signer could not be resolved.");
    const notBefore = new Date(Date.now() - 60_000).toISOString();
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();

    const delegated = await setup.authority.delegateIssuer({
      issuerId,
      signerId,
      scopes: [TICKET_ISSUANCE_SCOPE],
      notBefore,
      expiresAt,
      signer,
    });
    const roster = setup.authority.state.signerRoster;
    if (!roster)
      throw new Error(
        "Delegation must publish an authenticated signer roster.",
      );
    const requiredAlgorithms =
      setup.identity.signer.algorithmCapabilities.filter((algorithm) =>
        signer.algorithmCapabilities.includes(algorithm),
      );
    const signingPolicy = {
      authoritySignerId: setup.identity.signerId,
      issuerSignerId: signerId,
      authorityKeyId: setup.identity.authorityKeyId,
      issuerKeyId: keyId,
      requiredAlgorithms,
      roster,
      staff: { mode: "none" as const },
    };
    expect(() =>
      setup.authority.assertIssuerDelegated(issuerId, signingPolicy),
    ).not.toThrow();

    const delegatedTrust = createEventTicketTrustService({
      anchor: bootstrap.trustAnchor,
      bundle: delegated.trustBundle,
      checkpoint: delegated.checkpoint,
    });
    await expect(delegatedTrust.verifyBundle()).resolves.toMatchObject({
      status: "authenticated",
    });
    await expect(
      delegatedTrust.authorizeIssuer(issuerId, TICKET_ISSUANCE_SCOPE),
    ).resolves.toMatchObject({
      status: "authorized",
    });

    // Prior bundle snapshots are immutable and continue to prove the historical delegation.
    expect(
      delegated.trustBundle.manifests.at(-1)?.payload.issuerDelegations,
    ).toHaveLength(1);

    const revoked = await setup.authority.revokeIssuer({
      issuerId,
      signerId,
      revokedAt: new Date().toISOString(),
      reason: "Issuer access withdrawn",
    });
    expect(revoked.manifest.payload.issuerDelegations).toHaveLength(0);
    expect(
      revoked.manifest.payload.roster.signers.some(
        (entry) => entry.signerId === signerId,
      ),
    ).toBe(false);
    expect(() =>
      setup.authority.assertIssuerDelegated(issuerId, signingPolicy),
    ).toThrow(/roster|delegation/i);
    const revokedTrust = createEventTicketTrustService({
      anchor: bootstrap.trustAnchor,
      bundle: revoked.trustBundle,
      checkpoint: revoked.checkpoint,
    });
    await expect(revokedTrust.verifyBundle()).resolves.toMatchObject({
      status: "authenticated",
    });
    await expect(
      revokedTrust.authorizeIssuer(issuerId, TICKET_ISSUANCE_SCOPE),
    ).resolves.toMatchObject({
      status: "unauthorized",
    });

    // A revoked signer can be deliberately enrolled again in a later signed revision.
    const reDelegated = await setup.authority.delegateIssuer({
      issuerId,
      signerId,
      scopes: [TICKET_ISSUANCE_SCOPE],
      notBefore: new Date(Date.now() - 60_000).toISOString(),
      expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      signer,
    });
    expect(
      reDelegated.roster.signers.some((entry) => entry.signerId === signerId),
    ).toBe(true);
    expect(reDelegated.manifest.payload.issuerDelegations).toHaveLength(1);

    setup.authority.lock();
    issuerKey.lock();
  });

  it("performs a dual-control key transition and activates the replacement authority key", async () => {
    const setup = await createAuthority("rotation-test");
    const bootstrap = await setup.authority.createBootstrap(bootstrapInput());
    const replacementMnemonic = await MajikKey.generateMnemonic(128, "en");
    const replacementKey = await MajikKey.create(
      replacementMnemonic,
      PASSPHRASE,
      "Replacement authority",
    );
    const previousFingerprint = setup.key.fingerprint;

    const rotation = await setup.authority.rotateKey({
      nextKeySource: { kind: "instance", key: replacementKey },
      effectiveAt: new Date().toISOString(),
      reason: "Scheduled authority key rotation",
    });

    expect(rotation.previousKeyFingerprint).toBe(previousFingerprint);
    expect(rotation.identity.keyFingerprint).toBe(replacementKey.fingerprint);
    expect(setup.authority.state.rotationRevision).toBe(1);
    expect(setup.key.isLocked).toBe(true);
    expect(replacementKey.isUnlocked).toBe(true);
    expect(rotation.trustBundle.manifests).toHaveLength(3);

    const trust = createEventTicketTrustService({
      anchor: bootstrap.trustAnchor,
      bundle: rotation.trustBundle,
      checkpoint: rotation.checkpoint,
    });
    await expect(trust.verifyBundle()).resolves.toMatchObject({
      status: "authenticated",
    });
    const context = await trust.resolve(
      setup.authority.state.authorityContext!,
    );
    expect(context.status).toBe("current");

    setup.authority.lock();
  });
  it("sanitizes failed replacement-key imports without echoing dangerous input", async () => {
    const setup = await createAuthority("rotation-import-error-test");
    await setup.authority.createBootstrap(bootstrapInput());
    const secretMarker = "ROTATION_IMPORT_SECRET_CANARY";
    let failure: unknown;

    try {
      await setup.authority.rotateKey({
        nextKeySource: {
          kind: "dangerous-json",
          json: secretMarker,
        },
        effectiveAt: new Date().toISOString(),
        reason: "Reject malformed replacement key input",
      });
    } catch (error) {
      failure = error;
    }

    expect(failure).toBeInstanceOf(TypeError);
    expect((failure as Error).message).toBe(
      "MajikEvent could not initialize the replacement authority key source. Verify the mnemonic checksum, supported language, vault passphrase policy, or dangerous key data.",
    );
    expect((failure as Error).message).not.toContain(secretMarker);
    expect(setup.authority.state.rotationRevision).toBe(0);
    expect(setup.key.isUnlocked).toBe(true);

    setup.authority.lock();
  });

  it("publishes cancellation as a signed event-context state without revoking tickets", async () => {
    const mnemonic = await MajikKey.generateMnemonic(128, "en");
    const key = await MajikKey.create(
      mnemonic,
      PASSPHRASE,
      "Cancellation event authority",
    );
    const { event } = await createMajikEvent({
      keySource: { kind: "instance", key },
      details: { name: "Cancellation Context Test" },
    });
    const actor = {
      kind: "authority" as const,
      authorityId: event.authority.identity.authorityId,
      signerId: event.authority.identity.signerId,
    };

    try {
      event.transitionLifecycle({
        to: "scheduled",
        occurredAt: new Date(Date.now() - 120_000).toISOString(),
        actor,
      });
      const bootstrap = await event.authority.createBootstrap({
        ...bootstrapInput(),
        issuedAt: new Date(Date.now() - 60_000).toISOString(),
      });
      const cancellation = await event.cancelAndPublishContext({
        occurredAt: new Date().toISOString(),
        actor,
        reason: "The event was cancelled by its authority.",
      });

      expect(event.status).toBe("cancelled");
      expect(cancellation.transition.to).toBe("cancelled");
      expect(cancellation.publication.contextRevision).toBe(2);
      event.authority.assertContextCurrent();

      const trust = createEventTicketTrustService({
        anchor: bootstrap.trustAnchor,
        bundle: cancellation.publication.trustBundle,
        checkpoint: bootstrap.checkpoint,
      });
      await expect(trust.verifyBundle()).resolves.toMatchObject({
        status: "authenticated",
      });
      const resolved = await trust.resolve(
        cancellation.publication.authorityContext,
      );
      expect(resolved.status).toBe("current");
      if (resolved.status !== "current") {
        throw new Error("Cancelled event context must resolve as current.");
      }
      expect(resolved.snapshot.payload).toMatchObject({
        state: "cancelled",
        value: {
          eventId: event.eventId,
          status: "cancelled",
        },
      });
    } finally {
      event.authority.lock();
    }
  });
});
