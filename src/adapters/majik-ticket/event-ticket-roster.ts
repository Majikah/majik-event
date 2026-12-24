import type {
  AuthorityId,
  AuthoritySignerRosterResolver,
  AuthoritySignerRosterResolution,
  TicketDigest,
} from "@majikah/majik-ticket";

/** Thin typed adapter retaining MajikTicket's authenticated roster semantics. */
export class EventTicketRosterResolver implements AuthoritySignerRosterResolver {
  constructor(private readonly resolver: AuthoritySignerRosterResolver) {}
  resolveRoster(
    authorityId: AuthorityId,
    expected: { readonly version: string; readonly digest: TicketDigest },
  ): Promise<AuthoritySignerRosterResolution> {
    return this.resolver.resolveRoster(authorityId, expected);
  }
}
