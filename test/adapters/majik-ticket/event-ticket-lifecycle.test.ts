import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { KeyId, MajikKey } from "@majikah/majik-key";
import { HASH_ALGORITHM_ID, MajikSignature } from "@majikah/majik-signature";
import {
  TICKET_ISSUANCE_SCOPE,
  parseAuthorityKeyId,
  parseEventId,
  parseIssuerId,
  parseSignerId,
  parseVerifierId,
  type AuthorityManifestCheckpoint,
  type AuthorityTrustAnchor,
  type AuthorityTrustBundle,
  type EventAttendanceDraftInput,
  type MajikKeySignerBinding,
  type MajikTicket,
  type PendingTicket,
  type RedemptionStore,
  type TicketRedemptionReceiptSigner,
} from "@majikah/majik-ticket";
import { FileRedemptionStore } from "@majikah/majik-ticket/node";
import {
  createEventTicketAdmissionService,
  issueEventAttendanceDraft,
  createEventTicketLifecycle,
  createEventTicketVerifier,
} from "../../../src/adapters/majik-ticket/event-ticket-lifecycle.js";
import { createMajikEvent } from "../../../src/core/domain/event/majik-event.js";

const invalidTrust = {
  trustAnchor: {} as AuthorityTrustAnchor,
  trustBundle: {} as AuthorityTrustBundle,
  checkpoint: {} as AuthorityManifestCheckpoint,
  verifierId: parseVerifierId("phase6-test-scanner"),
};

const attendanceHelperCases = [
  ["in-person", "issueInPersonEvent"],
  ["online", "issueOnlineEvent"],
  ["hybrid", "issueHybridEvent"],
] as const;

describe("EventTicketLifecycle attendance helper routing", () => {
  for (const [attendanceMode, helperName] of attendanceHelperCases) {
    it(`routes ${attendanceMode} tickets through MajikTicket's matching helper`, async () => {
      const eventId = "123e4567-e89b-42d3-a456-426614174000";
      const draft = {
        authorityId: "authority-phase6",
        issuerId: "issuer-phase6",
        profileData: {
          eventId,
          scheduleRevisionAtIssue: 1,
          attendanceMode,
          access: {
            mode: "dates" as const,
            timeZone: "Asia/Manila",
            dates: [E2E_EVENT_DATE],
          },
          partySize: 1,
        },
        validity: { expiresAt: E2E_TICKET_EXPIRES_AT },
        usage: { mode: "single" as const },
        signingPolicy: {},
      };
      const pending = {
        ticketId: "pending-phase6",
      } as unknown as PendingTicket;
      const helpers = {
        issueInPersonEvent: vi.fn(
          async (_input: EventAttendanceDraftInput) => pending,
        ),
        issueOnlineEvent: vi.fn(
          async (_input: EventAttendanceDraftInput) => pending,
        ),
        issueHybridEvent: vi.fn(
          async (_input: EventAttendanceDraftInput) => pending,
        ),
      };
      const ticket = helpers as unknown as MajikTicket;
      await expect(
        issueEventAttendanceDraft(ticket, draft as never),
      ).resolves.toBe(pending);

      const helper = helpers[helperName];
      expect(helper).toHaveBeenCalledOnce();
      const helperInput = helper.mock
        .calls[0]?.[0] as EventAttendanceDraftInput;
      expect(helperInput.profileData).toEqual({
        eventId,
        scheduleRevisionAtIssue: 1,
        access: {
          mode: "dates",
          timeZone: "Asia/Manila",
          dates: [E2E_EVENT_DATE],
        },
        partySize: 1,
      });
      expect(helperInput.profileData).not.toHaveProperty("attendanceMode");

      for (const [name, candidate] of Object.entries(helpers)) {
        if (name !== helperName && typeof candidate === "function") {
          expect(candidate).not.toHaveBeenCalled();
        }
      }
    });
  }
});

describe("event ticket lifecycle factories", () => {
  it("refuses to construct a verifier from unauthenticated trust material", async () => {
    await expect(createEventTicketVerifier(invalidTrust)).rejects.toThrow();
  });

  it("refuses to construct an admission service from unauthenticated trust material", async () => {
    const redemptionStore = {
      consume: async () => {
        throw new Error(
          "The redemption store must not be reached before trust authenticates.",
        );
      },
    } as unknown as RedemptionStore;
    const receiptSigner = {
      identity: {},
      sign: async () => {
        throw new Error(
          "The receipt signer must not be reached before trust authenticates.",
        );
      },
    } as unknown as TicketRedemptionReceiptSigner;

    await expect(
      createEventTicketAdmissionService({
        ...invalidTrust,
        redemptionStore,
        receiptSigner,
      }),
    ).rejects.toThrow();
  });
});

const E2E_PASSPHRASE = "MajikEvent-Phase6-E2E-Only!";
const E2E_DAY_MS = 24 * 60 * 60 * 1000;
// Bootstrap slightly before wall time so EventAuthority's system-clock manifest append is monotonic.
const E2E_NOW = new Date(Date.now() - 1_000).toISOString();
const E2E_EVENT_DATE = new Date(Date.parse(E2E_NOW) + 30 * E2E_DAY_MS)
  .toISOString()
  .slice(0, 10);
const E2E_EVENT_START = `${E2E_EVENT_DATE}T09:00:00+08:00`;
const E2E_EVENT_END = `${E2E_EVENT_DATE}T18:00:00+08:00`;
const E2E_TICKET_EXPIRES_AT = new Date(E2E_EVENT_END).toISOString();
const E2E_AFTER_TICKET_EXPIRY = new Date(
  Date.parse(E2E_TICKET_EXPIRES_AT) + E2E_DAY_MS,
).toISOString();
const E2E_TRUST_VALID_UNTIL = new Date(
  Date.parse(E2E_NOW) + 45 * E2E_DAY_MS,
).toISOString();
const E2E_ISSUER_NOT_BEFORE = new Date(
  Date.parse(E2E_NOW) - E2E_DAY_MS,
).toISOString();
const E2E_ISSUER_EXPIRES_AT = new Date(
  Date.parse(E2E_NOW) + 40 * E2E_DAY_MS,
).toISOString();
let e2eClockNow = E2E_NOW;
const E2E_ALGORITHMS = [KeyId.ED25519, KeyId.ML_DSA_87] as const;
const e2eKeys: MajikKey[] = [];
const e2eDirectories: string[] = [];

function createMajikKeyReceiptSigner(
  key: MajikKey,
  signerId: string,
  keyId: string,
): TicketRedemptionReceiptSigner {
  const identity: TicketRedemptionReceiptSigner["identity"] = Object.freeze({
    signerId: parseSignerId(signerId),
    keyId: parseAuthorityKeyId(keyId),
    keyFingerprint: key.fingerprint,
    algorithms: E2E_ALGORITHMS,
  });

  return {
    identity,
    async sign(request) {
      const record = await MajikSignature.v2.sign(
        Uint8Array.from(request.payload),
        key,
        {
          algorithms: [...request.requiredAlgorithms],
          hashAlgorithm: HASH_ALGORITHM_ID.SHA3_512,
          contentType:
            "application/vnd.majikah.mjktix; purpose=ticket-redemption-receipt",
          timestamp: request.timestamp,
        },
      );
      return Object.freeze({
        provider: "@majikah/majik-signature",
        version: 2,
        value: Uint8Array.from(record.toCBOR()),
      });
    },
  };
}

afterEach(async () => {
  for (const key of e2eKeys.splice(0)) key.lock();
  for (const directory of e2eDirectories.splice(0)) {
    await rm(directory, { recursive: true, force: true });
  }
});

describe("event ticket lifecycle end-to-end", () => {
  it("issues, finalizes, verifies, and atomically redeems with an independent scanner service", async () => {
    e2eClockNow = E2E_NOW;
    const clock = { now: () => new Date(e2eClockNow) };
    const [authorityMnemonic, issuerMnemonic, receiptMnemonic] =
      await Promise.all([
        MajikKey.generateMnemonic(128, "en"),
        MajikKey.generateMnemonic(128, "en"),
        MajikKey.generateMnemonic(128, "en"),
      ]);
    const [authorityKey, issuerKey, receiptKey] = await Promise.all([
      MajikKey.create(
        authorityMnemonic,
        E2E_PASSPHRASE,
        "MajikEvent E2E event authority",
      ),
      MajikKey.create(issuerMnemonic, E2E_PASSPHRASE, "MajikEvent E2E issuer"),
      MajikKey.create(
        receiptMnemonic,
        E2E_PASSPHRASE,
        "MajikEvent E2E receipt signer",
      ),
    ]);
    e2eKeys.push(authorityKey, issuerKey, receiptKey);

    const creation = await createMajikEvent({
      keySource: { kind: "instance", key: authorityKey },
      details: { name: "MajikEvent Phase 6 E2E" },
      schedule: {
        timeZone: "Asia/Manila",
        dates: [
          {
            dateId: "day-one",
            calendarDate: E2E_EVENT_DATE,
            startsAt: E2E_EVENT_START,
            endsAt: E2E_EVENT_END,
          },
        ],
      },
      venue: {
        type: "physical",
        venueId: "phase6-e2e-venue",
        name: "E2E Test Venue",
        address: { city: "Manila", country: "Philippines", countryCode: "PH" },
      },
      admission: {
        attendanceMode: "in-person",
        mode: "general-admission",
        minPartySize: 1,
        maxPartySize: 4,
        access: {
          mode: "dates",
          timeZone: "Asia/Manila",
          dates: [E2E_EVENT_DATE],
        },
      },
    });
    const event = creation.event;
    event.transitionLifecycle({
      to: "scheduled",
      occurredAt: E2E_NOW,
      actor: {
        kind: "authority",
        authorityId: event.authorityId,
        signerId: event.authority.identity.signerId,
      },
    });

    const bootstrap = await event.authority.createBootstrap({
      issuedAt: E2E_NOW,
      validUntil: E2E_TRUST_VALID_UNTIL,
      policy: {
        manifestMaxAgeMs: 60 * E2E_DAY_MS,
        statusMaxAgeMs: 60 * E2E_DAY_MS,
        contextMaxAgeMs: 60 * E2E_DAY_MS,
        maxClockSkewMs: 5 * 60 * 1000,
        auditRetentionDays: 365,
        receiptRetentionDays: 365,
      },
      metadataOrigins: [],
    });

    const issuerId = parseIssuerId("phase6-e2e-issuer");
    const issuerSignerId = parseSignerId("phase6-e2e-issuer-signer");
    const issuerKeyId = parseAuthorityKeyId("phase6-e2e-issuer-key");
    const issuerBinding: MajikKeySignerBinding = {
      signerId: issuerSignerId,
      keyId: issuerKeyId,
      role: "issuer",
      key: issuerKey,
      algorithms: E2E_ALGORITHMS,
      principalId: issuerId,
    };
    const signerProvider = event.authority.createTicketSigningProvider([
      issuerBinding,
    ]);
    const issuerIdentity = await signerProvider.resolveSigner(issuerSignerId);
    if (!issuerIdentity)
      throw new Error("E2E issuer identity could not be resolved.");
    const delegated = await event.authority.delegateIssuer({
      issuerId,
      signerId: issuerSignerId,
      scopes: [TICKET_ISSUANCE_SCOPE],
      notBefore: E2E_ISSUER_NOT_BEFORE,
      expiresAt: E2E_ISSUER_EXPIRES_AT,
      signer: issuerIdentity,
    });

    // delegateIssuer timestamps its manifest with the system clock. Advance the
    // injected lifecycle clock beyond that exact signed issuance time so the
    // historical roster lookup can select the new revision.
    const delegatedManifest = delegated.trustBundle.manifests.at(-1);
    if (!delegatedManifest) {
      throw new Error(
        "Issuer delegation did not append an authority manifest.",
      );
    }
    e2eClockNow = new Date(
      Date.parse(delegatedManifest.payload.issuedAt) + 1_000,
    ).toISOString();

    const receiptSigner = createMajikKeyReceiptSigner(
      receiptKey,
      "phase6-e2e-receipt-signer",
      "phase6-e2e-receipt-key",
    );

    const directory = await mkdtemp(join(tmpdir(), "majik-event-phase6-"));
    e2eDirectories.push(directory);
    const redemptionStore = new FileRedemptionStore({
      filePath: join(directory, "redemptions.mjktix"),
    });
    await redemptionStore.initialize();

    const lifecycle = await createEventTicketLifecycle(event, {
      trustAnchor: bootstrap.trustAnchor,
      trustBundle: delegated.trustBundle,
      checkpoint: delegated.checkpoint,
      signerBindings: [issuerBinding],
      redemptionStore,
      receiptSigner,
      verifierId: parseVerifierId("phase6-box-office"),
      clock,
    });

    const commonAlgorithms = E2E_ALGORITHMS.filter(
      (algorithm) =>
        event.authority.identity.signer.algorithmCapabilities.includes(
          algorithm,
        ) && issuerIdentity.algorithmCapabilities.includes(algorithm),
    );
    if (commonAlgorithms.length === 0) {
      throw new Error(
        "E2E authority and issuer do not share a ticket-signing algorithm.",
      );
    }
    const pending = await lifecycle.issue({
      issuerId,
      attendanceMode: "in-person",
      access: {
        mode: "dates",
        timeZone: "Asia/Manila",
        dates: [E2E_EVENT_DATE],
      },
      partySize: 1,
      validity: { expiresAt: E2E_TICKET_EXPIRES_AT },
      usage: { mode: "limited", maxRedemptions: 2 },
      signingPolicy: {
        authoritySignerId: event.authority.identity.signerId,
        issuerSignerId,
        authorityKeyId: event.authority.identity.authorityKeyId,
        issuerKeyId,
        requiredAlgorithms: commonAlgorithms,
        roster: {
          version: delegated.roster.version,
          digest: delegated.roster.digest,
        },
        staff: { mode: "none" },
      },
    });
    const finalized = await lifecycle.finalize(pending);
    const bytes = await lifecycle.serialize(finalized);
    const scanContext = {
      expectedEventId: event.eventId,
      calendarDate: E2E_EVENT_DATE,
    };

    const explicitUndefinedDate = Object.defineProperty(
      { expectedEventId: event.eventId },
      "calendarDate",
      { value: undefined, enumerable: true },
    );
    await expect(
      lifecycle.verify(
        bytes,
        explicitUndefinedDate as Parameters<typeof lifecycle.verify>[1],
      ),
    ).rejects.toThrow(/calendarDate/);

    const explicitUndefinedHolderFingerprint = Object.defineProperty(
      { expectedEventId: event.eventId, calendarDate: E2E_EVENT_DATE },
      "holderPublicKeyFingerprint",
      { value: undefined, enumerable: true },
    );
    await expect(
      lifecycle.verify(
        bytes,
        explicitUndefinedHolderFingerprint as Parameters<typeof lifecycle.verify>[1],
      ),
    ).rejects.toThrow(/holderPublicKeyFingerprint/);

    const verification = await lifecycle.verify(bytes, scanContext);
    expect(verification).toMatchObject({
      status: "valid",
      eligible: true,
      authorityTrusted: true,
      contextFreshness: "current",
    });

    const rejectedAttempt = lifecycle.createRedemptionAttempt();
    const wrongEventVerification = await lifecycle.verify(finalized, {
      expectedEventId: parseEventId("123e4567-e89b-42d3-a456-426614174099"),
      calendarDate: E2E_EVENT_DATE,
    });
    expect(wrongEventVerification.status).not.toBe("valid");
    await expect(
      lifecycle.redeem(finalized, wrongEventVerification, rejectedAttempt),
    ).rejects.toThrow(/original valid result/i);

    const forgedVerification = { ...verification } as typeof verification;
    await expect(
      lifecycle.redeem(
        finalized,
        forgedVerification,
        lifecycle.createRedemptionAttempt(),
      ),
    ).rejects.toThrow(/original valid result/i);

    const firstAttempt = lifecycle.createRedemptionAttempt();
    const firstRedemption = await lifecycle.redeem(
      finalized,
      verification,
      firstAttempt,
    );
    expect(firstRedemption).toMatchObject({
      status: "redeemed",
      ordinal: 1,
      remainingUses: 1,
      replayed: false,
    });

    // A read-only verification deployment needs no receipt signer or private event key.
    const readOnlyVerifier = await createEventTicketVerifier({
      trustAnchor: bootstrap.trustAnchor,
      trustBundle: delegated.trustBundle,
      checkpoint: delegated.checkpoint,
      verifierId: parseVerifierId("phase6-read-only-verifier"),
      clock,
    });
    const readOnlyVerification = await readOnlyVerifier.verify(
      bytes,
      scanContext,
    );
    expect(readOnlyVerification).toMatchObject({
      status: "valid",
      eligible: true,
      authorityTrusted: true,
      contextFreshness: "current",
    });
    await expect(
      lifecycle.redeem(
        finalized,
        readOnlyVerification,
        lifecycle.createRedemptionAttempt(),
      ),
    ).rejects.toThrow(/exact verifier instance/i);

    // The scanner receives public trust material and the application store only.
    // It is not given the event authority or issuer private keys.
    const scanner = await createEventTicketAdmissionService({
      trustAnchor: bootstrap.trustAnchor,
      trustBundle: delegated.trustBundle,
      checkpoint: delegated.checkpoint,
      verifierId: parseVerifierId("phase6-gate-scanner"),
      redemptionStore,
      receiptSigner,
      clock,
    });
    const scannerVerification = await scanner.verify(bytes, scanContext);
    expect(scannerVerification).toMatchObject({
      status: "valid",
      eligible: true,
      authorityTrusted: true,
      contextFreshness: "current",
    });

    const scannerDocument = await scanner.parse(bytes);
    const scannerAttempt = scanner.createRedemptionAttempt();
    const secondRedemption = await scanner.redeem(
      scannerDocument,
      scannerVerification,
      scannerAttempt,
    );
    // The same attempt/result must replay even after the signed validity window.
    e2eClockNow = E2E_AFTER_TICKET_EXPIRY;
    const retry = await scanner.redeem(
      scannerDocument,
      scannerVerification,
      scannerAttempt,
    );
    expect(secondRedemption).toMatchObject({
      status: "redeemed",
      ordinal: 2,
      remainingUses: 0,
      replayed: false,
    });
    expect(retry).toMatchObject({
      status: "redeemed",
      ordinal: 2,
      remainingUses: 0,
      replayed: true,
    });

    const reusedAuthorityKeyAsReceiptSigner = createMajikKeyReceiptSigner(
      authorityKey,
      "phase6-invalid-receipt-signer",
      "phase6-invalid-receipt-key",
    );
    await expect(
      createEventTicketAdmissionService({
        trustAnchor: bootstrap.trustAnchor,
        trustBundle: delegated.trustBundle,
        checkpoint: delegated.checkpoint,
        verifierId: parseVerifierId("phase6-invalid-scanner"),
        redemptionStore,
        receiptSigner: reusedAuthorityKeyAsReceiptSigner,
        clock,
      }),
    ).rejects.toThrow(/distinct/i);

    const collidingSignerId = createMajikKeyReceiptSigner(
      receiptKey,
      issuerSignerId,
      "phase6-distinct-receipt-key",
    );
    await expect(
      createEventTicketAdmissionService({
        trustAnchor: bootstrap.trustAnchor,
        trustBundle: delegated.trustBundle,
        checkpoint: delegated.checkpoint,
        verifierId: parseVerifierId("phase6-duplicate-signer-scanner"),
        redemptionStore,
        receiptSigner: collidingSignerId,
        clock,
      }),
    ).rejects.toThrow(/distinct/i);

    const collidingKeyId = createMajikKeyReceiptSigner(
      receiptKey,
      "phase6-distinct-receipt-signer",
      issuerKeyId,
    );
    await expect(
      createEventTicketAdmissionService({
        trustAnchor: bootstrap.trustAnchor,
        trustBundle: delegated.trustBundle,
        checkpoint: delegated.checkpoint,
        verifierId: parseVerifierId("phase6-duplicate-key-scanner"),
        redemptionStore,
        receiptSigner: collidingKeyId,
        clock,
      }),
    ).rejects.toThrow(/distinct/i);
  }, 60_000);
});
