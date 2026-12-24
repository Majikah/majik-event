import {
  AuthorityTrustService,
  MajikSignatureAuthorityRecordVerifier,
  type AuthorityManifestCheckpoint,
  type AuthorityTrustAnchor,
  type AuthorityTrustBundle,
  type ClockProvider,
} from "@majikah/majik-ticket";

/** Configure the canonical MajikTicket trust service for a separately provisioned bundle. */
export function createEventTicketTrustService(input: {
  readonly anchor: AuthorityTrustAnchor;
  readonly bundle: AuthorityTrustBundle;
  readonly checkpoint?: AuthorityManifestCheckpoint;
  readonly clock?: ClockProvider;
}): AuthorityTrustService {
  return new AuthorityTrustService({
    anchor: input.anchor,
    bundle: input.bundle,
    signatureVerifier: new MajikSignatureAuthorityRecordVerifier(),
    ...(input.checkpoint === undefined ? {} : { checkpoint: input.checkpoint }),
    ...(input.clock === undefined ? {} : { clock: input.clock }),
  });
}
