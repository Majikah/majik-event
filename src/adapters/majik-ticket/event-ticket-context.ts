import type {
  AuthorityContextReference,
  AuthorityContextResolution,
  AuthorityContextResolver,
} from "@majikah/majik-ticket";

/** Thin typed adapter; context authentication remains MajikTicket-owned. */
export class EventTicketContextResolver implements AuthorityContextResolver {
  constructor(private readonly resolver: AuthorityContextResolver) {}
  resolve(
    reference: AuthorityContextReference,
  ): Promise<AuthorityContextResolution> {
    return this.resolver.resolve(reference);
  }
}
