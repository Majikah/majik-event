import type {
  AuthorityKeyId,
  AuthorityContextReference,
  TicketTrustReference,
} from "@majikah/majik-ticket";

export type EventAuthorityKeyState = "locked" | "unlocked";

export interface EventAuthorityState {
  readonly lockState: EventAuthorityKeyState;
  readonly activeAuthorityKeyId: AuthorityKeyId;
  readonly rotationRevision: number;
  readonly manifestRevision?: number;
  readonly signerRoster?: TicketTrustReference;
  readonly authorityContext?: AuthorityContextReference;
}

/** Reuse MajikTicket's public context-chain reference without redefining it. */
export type EventAuthorityContextReference = AuthorityContextReference;
