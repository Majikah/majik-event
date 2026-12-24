import type { MajikTicket, PendingTicket } from "@majikah/majik-ticket";
import type { EventMetadataExtension } from "../../core/domain/metadata/event-metadata.js";
import type { MajikEvent } from "../../core/domain/event/majik-event.js";
import type { EventTicketIssueInput } from "../../core/domain/ticketing/event-ticket-issue-input.js";
import { toEventTicketDraftInput } from "./event-ticket-mapper.js";

/** Delegate validated event-entry@1 input to MajikTicket; finalization remains a separate step. */
export async function issueEventTicket<
  TCustom extends EventMetadataExtension = Record<never, never>,
>(
  event: MajikEvent<TCustom>,
  ticket: MajikTicket,
  input: EventTicketIssueInput<TCustom>,
): Promise<PendingTicket> {
  const draftInput = toEventTicketDraftInput(event, input);
  return ticket.issueEvent(draftInput);
}
