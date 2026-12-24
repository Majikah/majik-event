import type { AuthorityKeyId, AuthorityContextReference } from "@majikah/majik-ticket";

export type EventAuthorityKeyState = "locked" | "unlocked";

export interface EventAuthorityState {
  readonly lockState: EventAuthorityKeyState;
  readonly activeAuthorityKeyId: AuthorityKeyId;
  readonly rotationRevision: number;
}

/** Reuse MajikTicket's public context-chain reference without redefining it. */
export type EventAuthorityContextReference = AuthorityContextReference;
