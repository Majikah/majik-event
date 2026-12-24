import type {
  AuthorityIssuerDelegation,
  AuthorityManifestCheckpoint,
  AuthorityTrustBundle,
  IssuerId,
  SignedAuthorityManifest,
  TicketSignerIdentity,
  SignerId,
  AuthoritySignerRosterSnapshot,
} from "@majikah/majik-ticket";

/**
 * Delegation input pairs the Ticket protocol grant with the public issuer signer
 * descriptor that must be enrolled in the authenticated roster. The signer key
 * handle/private material is never accepted here.
 */
export interface EventIssuerDelegationInput extends AuthorityIssuerDelegation {
  readonly signer: TicketSignerIdentity;
}

export interface EventIssuerDelegationResult {
  readonly delegation: AuthorityIssuerDelegation;
  readonly manifest: SignedAuthorityManifest;
  readonly roster: AuthoritySignerRosterSnapshot;
  readonly trustBundle: AuthorityTrustBundle;
  readonly checkpoint: AuthorityManifestCheckpoint;
}

export interface EventIssuerRevocationInput {
  readonly issuerId: IssuerId;
  readonly signerId: SignerId;
  readonly revokedAt: string;
  readonly reason: string;
}

export interface EventIssuerRevocationResult {
  readonly issuerId: IssuerId;
  readonly signerId: SignerId;
  readonly revokedAt: string;
  /** Audit context for the host; the signed manifest removes this delegation. */
  readonly reason: string;
  readonly manifest: SignedAuthorityManifest;
  readonly roster: AuthoritySignerRosterSnapshot;
  readonly trustBundle: AuthorityTrustBundle;
  readonly checkpoint: AuthorityManifestCheckpoint;
}
