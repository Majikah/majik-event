import { describe, expect, it, vi } from "vitest";
import {
  EventTicketLifecycle,
  createEventTicketAdmissionService,
  createEventTicketVerifier,
} from "../../../src/adapters/majik-ticket/event-ticket-lifecycle.js";
import {
  parseVerifierId,
  type EventAttendanceDraftInput,
  type MajikTicket,
  type MajikTicketRedeemer,
  type PendingTicket,
} from "@majikah/majik-ticket";
import type { MajikEvent } from "../../../src/core/domain/event/majik-event.js";
import type {
  AuthorityManifestCheckpoint,
  AuthorityTrustAnchor,
  AuthorityTrustBundle,
  RedemptionStore,
  TicketRedemptionReceiptSigner,
} from "@majikah/majik-ticket";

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
            dates: ["2027-04-01"],
          },
          partySize: 1,
        },
        validity: { expiresAt: "2027-04-01T18:00:00.000Z" },
        usage: { mode: "single" as const },
        signingPolicy: {},
      };
      const event = {
        toTicketDraftInput: vi.fn(() => draft),
      } as unknown as MajikEvent;
      const pending = { ticketId: "pending-phase6" } as unknown as PendingTicket;
      const helpers = {
        issueInPersonEvent: vi.fn(async (_input: EventAttendanceDraftInput) => pending),
        issueOnlineEvent: vi.fn(async (_input: EventAttendanceDraftInput) => pending),
        issueHybridEvent: vi.fn(async (_input: EventAttendanceDraftInput) => pending),
      };
      const ticket = helpers as unknown as MajikTicket;
      const lifecycle = new EventTicketLifecycle(
        event,
        ticket,
        {} as MajikTicketRedeemer,
        parseVerifierId("phase6-helper-test"),
      );

      await expect(lifecycle.issue({} as never)).resolves.toBe(pending);
      expect(event.toTicketDraftInput).toHaveBeenCalledOnce();

      const helper = helpers[helperName];
      expect(helper).toHaveBeenCalledOnce();
      const helperInput = helper.mock.calls[0]?.[0] as EventAttendanceDraftInput;
      expect(helperInput.profileData).toEqual({
        eventId,
        scheduleRevisionAtIssue: 1,
        access: {
          mode: "dates",
          timeZone: "Asia/Manila",
          dates: ["2027-04-01"],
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
        throw new Error("The redemption store must not be reached before trust authenticates.");
      },
    } as unknown as RedemptionStore;
    const receiptSigner = {
      identity: {},
      sign: async () => {
        throw new Error("The receipt signer must not be reached before trust authenticates.");
      },
    } as unknown as TicketRedemptionReceiptSigner;

    await expect(createEventTicketAdmissionService({
      ...invalidTrust,
      redemptionStore,
      receiptSigner,
    })).rejects.toThrow();
  });
});


import { afterEach } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { KeyId, MajikKey } from "@majikah/majik-key";
import {
  MajikKeyRedemptionReceiptSigner,
  parseEventId,
  TICKET_ISSUANCE_SCOPE,
  parseAuthorityKeyId,
  parseIssuerId,
  parseSignerId,
  parseVerifierId,
  type MajikKeySignerBinding,
} from "@majikah/majik-ticket";
import { FileRedemptionStore } from "@majikah/majik-ticket/node";
import { createMajikEvent } from "../../../src/core/domain/event/majik-event.js";
import {
  createEventTicketAdmissionService,
  createEventTicketLifecycle,
  createEventTicketVerifier,
} from "../../../src/adapters/majik-ticket/event-ticket-lifecycle.js";

const E2E_PASSPHRASE = "MajikEvent-Phase6-E2E-Only!";
const E2E_NOW = "2026-12-25T01:00:00.000Z";
const E2E_ALGORITHMS = [KeyId.ED25519, KeyId.ML_DSA_87] as const;
const e2eKeys: MajikKey[] = [];
const e2eDirectories: string[] = [];

afterEach(async () => {
  for (const key of e2eKeys.splice(0)) key.lock();
  for (const directory of e2eDirectories.splice(0)) {
    await rm(directory, { recursive: true, force: true });
  }
});

describe("event ticket lifecycle end-to-end", () => {
  it("issues, finalizes, verifies, and atomically redeems with an independent scanner service", async () => {
    const clock = { now: () => new Date(E2E_NOW) };
    const [authorityMnemonic, issuerMnemonic, receiptMnemonic] = await Promise.all([
      MajikKey.generateMnemonic(128, "en"),
      MajikKey.generateMnemonic(128, "en"),
      MajikKey.generateMnemonic(128, "en"),
    ]);
    const [authorityKey, issuerKey, receiptKey] = await Promise.all([
      MajikKey.create(authorityMnemonic, E2E_PASSPHRASE, "MajikEvent E2E event authority"),
      MajikKey.create(issuerMnemonic, E2E_PASSPHRASE, "MajikEvent E2E issuer"),
      MajikKey.create(receiptMnemonic, E2E_PASSPHRASE, "MajikEvent E2E receipt signer"),
    ]);
    e2eKeys.push(authorityKey, issuerKey, receiptKey);

    const creation = await createMajikEvent({
      keySource: { kind: "instance", key: authorityKey },
      details: { name: "MajikEvent Phase 6 E2E" },
      schedule: {
        timeZone: "Asia/Manila",
        dates: [{
          dateId: "day-one",
          calendarDate: "2027-04-01",
          startsAt: "2027-04-01T09:00:00+08:00",
          endsAt: "2027-04-01T18:00:00+08:00",
        }],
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
          dates: ["2027-04-01"],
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
      validUntil: "2027-01-05T01:00:00.000Z",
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
    const signerProvider = event.authority.createTicketSigningProvider([issuerBinding]);
    const issuerIdentity = await signerProvider.resolveSigner(issuerSignerId);
    if (!issuerIdentity) throw new Error("E2E issuer identity could not be resolved.");
    const delegated = await event.authority.delegateIssuer({
      issuerId,
      signerId: issuerSignerId,
      scopes: [TICKET_ISSUANCE_SCOPE],
      notBefore: "2026-12-24T00:00:00.000Z",
      expiresAt: "2027-01-04T01:00:00.000Z",
      signer: issuerIdentity,
    });

    const receiptSigner = new MajikKeyRedemptionReceiptSigner({
      key: receiptKey,
      identity: {
        signerId: parseSignerId("phase6-e2e-receipt-signer"),
        keyId: parseAuthorityKeyId("phase6-e2e-receipt-key"),
        keyFingerprint: receiptKey.fingerprint,
        algorithms: E2E_ALGORITHMS,
      },
    });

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
        event.authority.identity.signer.algorithmCapabilities.includes(algorithm) &&
        issuerIdentity.algorithmCapabilities.includes(algorithm),
    );
    if (commonAlgorithms.length === 0) {
      throw new Error("E2E authority and issuer do not share a ticket-signing algorithm.");
    }
    const pending = await lifecycle.issue({
      issuerId,
      attendanceMode: "in-person",
      access: {
        mode: "dates",
        timeZone: "Asia/Manila",
        dates: ["2027-04-01"],
      },
      partySize: 1,
      validity: { expiresAt: "2027-04-01T18:00:00.000Z" },
      usage: { mode: "limited", maxRedemptions: 2 },
      signingPolicy: {
        authoritySignerId: event.authority.identity.signerId,
        issuerSignerId,
        authorityKeyId: event.authority.identity.authorityKeyId,
        issuerKeyId,
        requiredAlgorithms: commonAlgorithms,
        roster: { version: delegated.roster.version, digest: delegated.roster.digest },
        staff: { mode: "none" },
      },
    });
    const finalized = await lifecycle.finalize(pending);
    const bytes = await lifecycle.serialize(finalized);
    const scanContext = {
      expectedEventId: event.eventId,
      calendarDate: "2027-04-01",
    };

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
      calendarDate: "2027-04-01",
    });
    expect(wrongEventVerification.status).not.toBe("valid");
    await expect(
      lifecycle.redeem(finalized, wrongEventVerification, rejectedAttempt),
    ).rejects.toThrow(/original valid result/i);

    const forgedVerification = { ...verification } as typeof verification;
    await expect(
      lifecycle.redeem(finalized, forgedVerification, lifecycle.createRedemptionAttempt()),
    ).rejects.toThrow(/original valid result/i);

    const firstAttempt = lifecycle.createRedemptionAttempt();
    const firstRedemption = await lifecycle.redeem(finalized, verification, firstAttempt);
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
    const readOnlyVerification = await readOnlyVerifier.verify(bytes, scanContext);
    expect(readOnlyVerification).toMatchObject({
      status: "valid",
      eligible: true,
      authorityTrusted: true,
      contextFreshness: "current",
    });
    await expect(
      lifecycle.redeem(finalized, readOnlyVerification, lifecycle.createRedemptionAttempt()),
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
    const secondRedemption = await scanner.redeem(scannerDocument, scannerVerification, scannerAttempt);
    const retry = await scanner.redeem(scannerDocument, scannerVerification, scannerAttempt);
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

    const reusedAuthorityKeyAsReceiptSigner = new MajikKeyRedemptionReceiptSigner({
      key: authorityKey,
      identity: {
        signerId: parseSignerId("phase6-invalid-receipt-signer"),
        keyId: parseAuthorityKeyId("phase6-invalid-receipt-key"),
        keyFingerprint: authorityKey.fingerprint,
        algorithms: E2E_ALGORITHMS,
      },
    });
    await expect(createEventTicketAdmissionService({
      trustAnchor: bootstrap.trustAnchor,
      trustBundle: delegated.trustBundle,
      checkpoint: delegated.checkpoint,
      verifierId: parseVerifierId("phase6-invalid-scanner"),
      redemptionStore,
      receiptSigner: reusedAuthorityKeyAsReceiptSigner,
      clock,
    })).rejects.toThrow(/distinct/i);

    const collidingSignerId = new MajikKeyRedemptionReceiptSigner({
      key: receiptKey,
      identity: {
        signerId: issuerSignerId,
        keyId: parseAuthorityKeyId("phase6-distinct-receipt-key"),
        keyFingerprint: receiptKey.fingerprint,
        algorithms: E2E_ALGORITHMS,
      },
    });
    await expect(createEventTicketAdmissionService({
      trustAnchor: bootstrap.trustAnchor,
      trustBundle: delegated.trustBundle,
      checkpoint: delegated.checkpoint,
      verifierId: parseVerifierId("phase6-duplicate-signer-scanner"),
      redemptionStore,
      receiptSigner: collidingSignerId,
      clock,
    })).rejects.toThrow(/distinct/i);

    const collidingKeyId = new MajikKeyRedemptionReceiptSigner({
      key: receiptKey,
      identity: {
        signerId: parseSignerId("phase6-distinct-receipt-signer"),
        keyId: issuerKeyId,
        keyFingerprint: receiptKey.fingerprint,
        algorithms: E2E_ALGORITHMS,
      },
    });
    await expect(createEventTicketAdmissionService({
      trustAnchor: bootstrap.trustAnchor,
      trustBundle: delegated.trustBundle,
      checkpoint: delegated.checkpoint,
      verifierId: parseVerifierId("phase6-duplicate-key-scanner"),
      redemptionStore,
      receiptSigner: collidingKeyId,
      clock,
    })).rejects.toThrow(/distinct/i);
  }, 60_000);
});
