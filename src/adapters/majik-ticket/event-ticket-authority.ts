import {
  MajikSignatureAuthorityRecordVerifier,
  MajikKeyAuthorityRecordCrypto,
  createTicketAuthorityIdentity,
  type AuthorityRecordSigner,
  type TicketSignerIdentity,
} from "@majikah/majik-ticket";
import type { MajikKey } from "@majikah/majik-key";

/** Create MajikTicket's authority record signer from a private MajikKey handle. */
export function createEventAuthorityRecordSigner(
  key: MajikKey,
  identity: TicketSignerIdentity,
): AuthorityRecordSigner {
  return new MajikKeyAuthorityRecordCrypto({ key, identity });
}

/** Construct MajikTicket's public-key-only authority record verifier. */
export function createEventAuthorityRecordVerifier(): MajikSignatureAuthorityRecordVerifier {
  return new MajikSignatureAuthorityRecordVerifier();
}

/** Build MajikTicket's independently verifiable X25519 authority identity descriptor. */
export { createTicketAuthorityIdentity };
