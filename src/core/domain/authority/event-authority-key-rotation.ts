import type {
  AuthorityKeyTransition,
  AuthorityManifestCheckpoint,
  AuthorityTrustBundle,
  TicketSignerIdentity,
  SignedAuthorityManifest,
} from "@majikah/majik-ticket";
import type { MajikKeyFingerprint } from "@majikah/majik-key";
import type { MajikEventKeySource } from "./majik-event-key-source.js";
import type { EventAuthorityIdentity } from "./event-authority-identity.js";

export interface EventAuthorityKeyRotationInput {
  readonly nextKeySource: MajikEventKeySource;
  /** Effective time for an immediate dual-control rotation; it cannot be future-dated. */
  readonly effectiveAt: string;
  readonly reason: string;
}

export interface EventAuthorityKeyRotationResult {
  readonly transition: AuthorityKeyTransition;
  /** Final manifest in the transition + activation pair, signed by the new key. */
  readonly manifest: SignedAuthorityManifest;
  readonly trustBundle: AuthorityTrustBundle;
  readonly checkpoint: AuthorityManifestCheckpoint;
  readonly identity: EventAuthorityIdentity;
  readonly previousKeyFingerprint: MajikKeyFingerprint;
  readonly reason: string;
  readonly recoveryPhrase?: string;
  readonly nextSigner: TicketSignerIdentity;
}
