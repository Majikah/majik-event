import type {
  AuthorityManifestPolicy,
  AuthorityManifestCheckpoint,
  AuthorityTrustAnchor,
  AuthorityTrustBundle,
  AuthorityContextReference,
  TicketJsonValue,
  TicketSignerIdentity,
} from "@majikah/majik-ticket";
import type { EventIssuerDelegationInput } from "./event-issuer-delegation.js";

/** Current event state projected into MajikTicket's signed JSON context payload. */
export interface EventAuthorityContextState {
  readonly state: "active" | "cancelled";
  readonly payload: TicketJsonValue;
}

/** Inputs for the first authenticated signer roster, manifest, status and event-context records. */
export interface EventAuthorityBootstrapInput {
  readonly issuedAt: string;
  readonly validUntil: string;
  readonly policy: AuthorityManifestPolicy;
  readonly metadataOrigins: readonly string[];
  readonly issuerDelegations?: readonly EventIssuerDelegationInput[];
}

/** Root material that must be provisioned independently by the host application. */
export interface EventAuthorityBootstrapResult {
  readonly trustAnchor: AuthorityTrustAnchor;
  readonly trustBundle: AuthorityTrustBundle;
  readonly checkpoint: AuthorityManifestCheckpoint;
  readonly authorityContext: AuthorityContextReference;
  readonly authoritySigner: TicketSignerIdentity;
}

/** Result of publishing a new signed event-entry@1 context revision. */
export interface EventAuthorityContextPublishResult {
  readonly authorityContext: AuthorityContextReference;
  readonly trustBundle: AuthorityTrustBundle;
  readonly contextRevision: number;
}
