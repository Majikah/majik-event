import type {
  AuthorityKeyId,
  AuthorityContextReference,
  TicketTrustReference,
} from "@majikah/majik-ticket";

/** Whether the event authority's active MajikKey handle is currently locked. */
export type EventAuthorityKeyState = "locked" | "unlocked";

/** Read-only operational and trust-chain state of an event authority. */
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
