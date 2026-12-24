import {
  MAJIK_TICKET_ERROR,
  type MajikTicketDocument,
  type TicketAuthorizationResult,
  type TicketEligibilityContext,
  type TicketEligibilityEvaluator,
} from "@majikah/majik-ticket";

/**
 * Event-entry eligibility checks against independently resolved signed context.
 * It does not redeem tickets or reserve seats; successful authorization is
 * still followed by MajikTicket's separate redemption and host transactions.
 */
export class EventTicketEligibilityEvaluator implements TicketEligibilityEvaluator {
  async evaluate(ticket: MajikTicketDocument, context: TicketEligibilityContext): Promise<TicketAuthorizationResult> {
    const ticketId = ticket.ticketId;
    const snapshot = context.authorityContext;
    if (!snapshot || snapshot.freshness !== "current") {
      return { status: "indeterminate", ticketId, reasonCode: MAJIK_TICKET_ERROR.PROFILE_CONTEXT_UNAVAILABLE,
        reasons: ["Current authenticated event context is unavailable."] };
    }
    if (ticket.profile.id !== "event-entry") {
      return { status: "denied", ticketId, reasonCode: MAJIK_TICKET_ERROR.UNSUPPORTED_PROFILE,
        reasons: ["EventTicketEligibilityEvaluator accepts only event-entry tickets."] };
    }
    const profileData = ticket.profileData as {
      readonly eventId?: unknown;
      readonly attendanceMode?: unknown;
      readonly access?: { readonly mode?: unknown; readonly dates?: readonly string[]; readonly sessionIds?: readonly string[] };
    };
    const payload = snapshot.payload as {
      readonly eventId?: unknown;
      readonly status?: unknown;
      readonly admission?: { readonly attendanceMode?: unknown };
      readonly schedule?: { readonly dates?: readonly { readonly calendarDate?: string }[]; readonly sessions?: readonly { readonly sessionId?: string }[] };
    };
    if (payload.eventId !== profileData.eventId) {
      return { status: "denied", ticketId, reasonCode: MAJIK_TICKET_ERROR.UNAUTHORIZED_ISSUER,
        reasons: ["Ticket eventId does not match independently authenticated event context."] };
    }
    if (payload.status === "cancelled" || payload.status === "completed") {
      return { status: "denied", ticketId, reasonCode: MAJIK_TICKET_ERROR.TICKET_NOT_ELIGIBLE,
        reasons: ["Event lifecycle state does not permit admission."] };
    }
    if (payload.admission?.attendanceMode !== profileData.attendanceMode) {
      return { status: "denied", ticketId, reasonCode: MAJIK_TICKET_ERROR.TICKET_NOT_ELIGIBLE,
        reasons: ["Ticket attendance mode is no longer compatible with event admission."] };
    }
    const access = profileData.access;
    const schedule = payload.schedule;
    if (!access || !schedule) {
      return { status: "indeterminate", ticketId, reasonCode: MAJIK_TICKET_ERROR.PROFILE_CONTEXT_UNAVAILABLE,
        reasons: ["Signed event context does not contain the schedule needed for admission checks."] };
    }
    if (access.mode === "dates") {
      const dates = new Set((schedule.dates ?? []).map((item) => item.calendarDate));
      if (access.dates?.some((date) => !dates.has(date))) {
        return { status: "denied", ticketId, reasonCode: MAJIK_TICKET_ERROR.TICKET_NOT_ELIGIBLE,
          reasons: ["Ticket date access is no longer part of the signed event schedule."] };
      }
    } else if (access.mode === "sessions") {
      const sessions = new Set((schedule.sessions ?? []).map((item) => item.sessionId));
      if (access.sessionIds?.some((sessionId) => !sessions.has(sessionId))) {
        return { status: "denied", ticketId, reasonCode: MAJIK_TICKET_ERROR.TICKET_NOT_ELIGIBLE,
          reasons: ["Ticket session access is no longer part of the signed event schedule."] };
      }
    } else {
      return { status: "indeterminate", ticketId, reasonCode: MAJIK_TICKET_ERROR.PROFILE_CONTEXT_UNAVAILABLE,
        reasons: ["Ticket access mode is not recognized."] };
    }
    return { status: "authorized", ticketId,
      reasons: ["Ticket event identity, lifecycle, attendance mode, and schedule access match current authenticated event context."] };
  }
}
