import type {
  AuthorityId,
  AuthorityKeyId,
  SignerId,
  TicketAuthorityIdentity,
  TicketSignerIdentity,
} from "@majikah/majik-ticket";
import type { MajikKeyFingerprint } from "@majikah/majik-key";

/**
 * Public binding between the event authority principal, its active key and
 * the authority-role signer descriptor. This shape never contains key bytes.
 */
export interface EventAuthorityIdentity {
  readonly authorityId: AuthorityId;
  readonly signerId: SignerId;
  readonly authorityKeyId: AuthorityKeyId;
  readonly keyFingerprint: MajikKeyFingerprint;
  readonly signer: TicketSignerIdentity;
  readonly publicIdentity: TicketAuthorityIdentity;
}
