import type {
  AuthorityContextReference,
  AuthorityManifestCheckpoint,
  AuthorityTrustAnchor,
  AuthorityTrustBundle,
} from "@majikah/majik-ticket";
import type { EventAuthorityIdentity } from "./event-authority-identity.js";

/**
 * Key-free snapshot of the event authority's public identity and authenticated
 * record state. The MajikKey itself is persisted separately as encrypted JSON.
 */
export interface EventAuthoritySnapshot {
  readonly identity: Readonly<EventAuthorityIdentity>;
  readonly rotationRevision: number;
  readonly trustAnchor?: AuthorityTrustAnchor;
  readonly trustBundle?: AuthorityTrustBundle;
  readonly checkpoint?: AuthorityManifestCheckpoint;
  readonly authorityContext?: AuthorityContextReference;
  /** Canonical fingerprint of the event context last signed by this authority. */
  readonly contextFingerprint?: string;
}
