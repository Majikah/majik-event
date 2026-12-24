import { describe, expect, it } from "vitest";
import {
  createEventTicketAdmissionService,
  createEventTicketVerifier,
} from "../../../src/adapters/majik-ticket/event-ticket-lifecycle.js";
import { parseVerifierId } from "@majikah/majik-ticket";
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

describe("event ticket lifecycle factories", () => {
  it("refuses to construct a verifier from unauthenticated trust material", async () => {
    await expect(createEventTicketVerifier(invalidTrust)).rejects.toThrow(
      /authenticated, current trust bundle/i,
    );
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
    })).rejects.toThrow(/authenticated, current trust bundle/i);
  });
});
