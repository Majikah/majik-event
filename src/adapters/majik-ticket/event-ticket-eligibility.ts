import {
  MAJIK_TICKET_ERROR,
  type EventTicketInclusion,
  type MajikTicketDocument,
  type MajikTicketErrorCode,
  type TicketAuthorizationResult,
  type TicketEligibilityContext,
  type TicketEligibilityEvaluator,
} from "@majikah/majik-ticket";

/**
 * Event-entry eligibility checks against independently resolved signed context.
 * It does not redeem tickets, reserve seats, or commit inclusion quotas.
 */
export class EventTicketEligibilityEvaluator implements TicketEligibilityEvaluator {
  async evaluate(
    ticket: MajikTicketDocument,
    context: TicketEligibilityContext,
  ): Promise<TicketAuthorizationResult> {
    const ticketId = ticket.ticketId;
    const snapshot = context.authorityContext;
    if (!snapshot || snapshot.freshness !== "current") {
      return outcome(
        "indeterminate",
        ticketId,
        MAJIK_TICKET_ERROR.PROFILE_CONTEXT_UNAVAILABLE,
        "Current authenticated event context is unavailable.",
      );
    }
    if (ticket.profile.id !== "event-entry") {
      return outcome(
        "denied",
        ticketId,
        MAJIK_TICKET_ERROR.UNSUPPORTED_PROFILE,
        "EventTicketEligibilityEvaluator accepts only event-entry tickets.",
      );
    }

    const profileData = ticket.profileData as {
      readonly eventId?: unknown;
      readonly attendanceMode?: unknown;
      readonly access?: {
        readonly mode?: unknown;
        readonly timeZone?: unknown;
        readonly dates?: readonly string[];
        readonly sessionIds?: readonly string[];
      };
      readonly partySize?: unknown;
      readonly admissionClass?: unknown;
      readonly section?: unknown;
      readonly gateId?: unknown;
      readonly seatAssignments?: readonly string[];
      readonly inclusions?: readonly EventTicketInclusion[];
    };
    if (
      snapshot.payload === null ||
      typeof snapshot.payload !== "object" ||
      Array.isArray(snapshot.payload)
    ) {
      return outcome(
        "indeterminate",
        ticketId,
        MAJIK_TICKET_ERROR.PROFILE_CONTEXT_UNAVAILABLE,
        "Authenticated authority context has an invalid envelope.",
      );
    }
    const contextEnvelope = snapshot.payload as {
      readonly state?: unknown;
      readonly value?: unknown;
    };
    if (
      contextEnvelope.value === null ||
      typeof contextEnvelope.value !== "object" ||
      Array.isArray(contextEnvelope.value)
    ) {
      return outcome(
        "indeterminate",
        ticketId,
        MAJIK_TICKET_ERROR.PROFILE_CONTEXT_UNAVAILABLE,
        "Authenticated authority context does not contain an event payload.",
      );
    }
    const payload = contextEnvelope.value as {
      readonly eventId?: unknown;
      readonly status?: unknown;
      readonly admission?: {
        readonly attendanceMode?: unknown;
        readonly mode?: unknown;
        readonly minPartySize?: unknown;
        readonly maxPartySize?: unknown;
        readonly admissionClass?: unknown;
        readonly section?: unknown;
        readonly gateId?: unknown;
        readonly access?: {
          readonly mode?: unknown;
          readonly timeZone?: unknown;
          readonly dates?: readonly string[];
          readonly sessionIds?: readonly string[];
        };
      };
      readonly schedule?: {
        readonly timeZone?: unknown;
        readonly dates?: readonly { readonly calendarDate?: string }[];
        readonly sessions?: readonly { readonly sessionId?: string }[];
      };
      readonly seating?: {
        readonly seatIds?: readonly string[];
      };
      readonly inclusions?: readonly EventTicketInclusion[];
    };

    if (payload.eventId !== profileData.eventId) {
      return outcome(
        "denied",
        ticketId,
        MAJIK_TICKET_ERROR.UNAUTHORIZED_ISSUER,
        "Ticket eventId does not match independently authenticated event context.",
      );
    }
    if (
      contextEnvelope.state !== "active" ||
      (payload.status !== "scheduled" && payload.status !== "ongoing")
    ) {
      return outcome(
        "denied",
        ticketId,
        MAJIK_TICKET_ERROR.TICKET_NOT_ELIGIBLE,
        "Event lifecycle state does not currently permit admission.",
      );
    }
    if (payload.admission?.attendanceMode !== profileData.attendanceMode) {
      return outcome(
        "denied",
        ticketId,
        MAJIK_TICKET_ERROR.TICKET_NOT_ELIGIBLE,
        "Ticket attendance mode is no longer compatible with event admission.",
      );
    }

    const partySize = profileData.partySize;
    const minPartySize = payload.admission?.minPartySize;
    const maxPartySize = payload.admission?.maxPartySize;
    if (
      typeof partySize !== "number" ||
      !Number.isSafeInteger(partySize) ||
      partySize < 1 ||
      typeof minPartySize !== "number" ||
      typeof maxPartySize !== "number" ||
      partySize < minPartySize ||
      partySize > maxPartySize
    ) {
      return outcome(
        "denied",
        ticketId,
        MAJIK_TICKET_ERROR.TICKET_NOT_ELIGIBLE,
        "Ticket party size is outside the event's current admission limits.",
      );
    }
    for (const field of ["admissionClass", "section", "gateId"] as const) {
      const configured = payload.admission?.[field];
      const claimed = profileData[field];
      if (configured !== undefined && claimed !== configured) {
        return outcome(
          "denied",
          ticketId,
          MAJIK_TICKET_ERROR.TICKET_NOT_ELIGIBLE,
          "Ticket " +
            field +
            " no longer matches the event's configured admission policy.",
        );
      }
    }

    const access = profileData.access;
    const admissionAccess = payload.admission?.access;
    const schedule = payload.schedule;
    if (!access || !schedule) {
      return outcome(
        "indeterminate",
        ticketId,
        MAJIK_TICKET_ERROR.PROFILE_CONTEXT_UNAVAILABLE,
        "Signed event context does not contain the schedule needed for admission checks.",
      );
    }
    if (admissionAccess && !isAccessSubset(access, admissionAccess)) {
      return outcome(
        "denied",
        ticketId,
        MAJIK_TICKET_ERROR.TICKET_NOT_ELIGIBLE,
        "Ticket access exceeds the event's current admission allowlist.",
      );
    }
    if (access.mode === "dates") {
      const dates = new Set(
        (schedule.dates ?? [])
          .map((item) => item.calendarDate)
          .filter(isString),
      );
      if (
        typeof access.timeZone !== "string" ||
        access.timeZone !== schedule.timeZone ||
        !Array.isArray(access.dates) ||
        access.dates.length === 0 ||
        access.dates.some((date) => !dates.has(date))
      ) {
        return outcome(
          "denied",
          ticketId,
          MAJIK_TICKET_ERROR.TICKET_NOT_ELIGIBLE,
          "Ticket date access is not part of the current signed event schedule.",
        );
      }
    } else if (access.mode === "sessions") {
      const sessions = new Set(
        (schedule.sessions ?? [])
          .map((item) => item.sessionId)
          .filter(isString),
      );
      if (
        !Array.isArray(access.sessionIds) ||
        access.sessionIds.length === 0 ||
        access.sessionIds.some((sessionId) => !sessions.has(sessionId))
      ) {
        return outcome(
          "denied",
          ticketId,
          MAJIK_TICKET_ERROR.TICKET_NOT_ELIGIBLE,
          "Ticket session access is not part of the current signed event schedule.",
        );
      }
    } else {
      return outcome(
        "indeterminate",
        ticketId,
        MAJIK_TICKET_ERROR.PROFILE_CONTEXT_UNAVAILABLE,
        "Ticket access mode is not recognized.",
      );
    }

    const seats = profileData.seatAssignments ?? [];
    if (payload.admission?.mode === "reserved" && seats.length !== partySize) {
      return outcome(
        "denied",
        ticketId,
        MAJIK_TICKET_ERROR.TICKET_NOT_ELIGIBLE,
        "Reserved admission requires one assigned seat per attendee.",
      );
    }
    if (seats.length > 0) {
      const seatIds = new Set(payload.seating?.seatIds ?? []);
      if (
        seats.length !== partySize ||
        new Set(seats).size !== seats.length ||
        seats.some((seatId) => !seatIds.has(seatId))
      ) {
        return outcome(
          "denied",
          ticketId,
          MAJIK_TICKET_ERROR.TICKET_NOT_ELIGIBLE,
          "Ticket seat assignments no longer match the signed event seating plan.",
        );
      }
    }

    const currentInclusions = new Map(
      (payload.inclusions ?? []).map((entry) => [entry.inclusionId, entry]),
    );
    const seenInclusions = new Set<string>();
    for (const inclusion of profileData.inclusions ?? []) {
      const current = currentInclusions.get(inclusion.inclusionId);
      if (
        seenInclusions.has(inclusion.inclusionId) ||
        !current ||
        current.source.mode === "paid-addon" ||
        !isInclusionSubset(inclusion, current, access)
      ) {
        return outcome(
          "denied",
          ticketId,
          MAJIK_TICKET_ERROR.TICKET_NOT_ELIGIBLE,
          "Ticket inclusion is no longer configured or is not eligible for this ticket.",
        );
      }
      seenInclusions.add(inclusion.inclusionId);
    }

    return {
      status: "authorized",
      ticketId,
      reasons: [
        "Ticket event identity, lifecycle, attendance mode, party size, access, seating, and inclusions match current authenticated event context.",
      ],
    };
  }
}

type EventAccessShape = {
  readonly mode?: unknown;
  readonly timeZone?: unknown;
  readonly dates?: readonly string[];
  readonly sessionIds?: readonly string[];
};

function isAccessSubset(
  requested: EventAccessShape,
  configured: EventAccessShape,
): boolean {
  if (requested.mode !== configured.mode) return false;
  if (requested.mode === "dates") {
    const allowed = new Set(configured.dates ?? []);
    return (
      requested.timeZone === configured.timeZone &&
      Array.isArray(requested.dates) &&
      requested.dates.length > 0 &&
      requested.dates.every((date) => allowed.has(date))
    );
  }
  if (requested.mode === "sessions") {
    const allowed = new Set(configured.sessionIds ?? []);
    return (
      Array.isArray(requested.sessionIds) &&
      requested.sessionIds.length > 0 &&
      requested.sessionIds.every((sessionId) => allowed.has(sessionId))
    );
  }
  return false;
}

function outcome(
  status: "denied" | "indeterminate",
  ticketId: MajikTicketDocument["ticketId"],
  reasonCode: MajikTicketErrorCode,
  reason: string,
): TicketAuthorizationResult {
  return { status, ticketId, reasonCode, reasons: [reason] };
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value))
    return "[" + value.map(canonicalJson).join(",") + "]";
  if (value !== null && typeof value === "object") {
    const object = value as Record<string, unknown>;
    return (
      "{" +
      Object.keys(object)
        .sort()
        .map((key) => JSON.stringify(key) + ":" + canonicalJson(object[key]))
        .join(",") +
      "}"
    );
  }
  return JSON.stringify(value) ?? "null";
}

function isInclusionSubset(
  ticketInclusion: EventTicketInclusion,
  configured: EventTicketInclusion,
  access: EventAccessShape,
): boolean {
  if (
    ticketInclusion.inclusionId !== configured.inclusionId ||
    ticketInclusion.itemRef !== configured.itemRef ||
    ticketInclusion.quantity !== configured.quantity ||
    canonicalJson(ticketInclusion.source) !== canonicalJson(configured.source)
  ) {
    return false;
  }
  if (configured.redemption.mode === "once")
    return ticketInclusion.redemption.mode === "once";
  if (
    configured.redemption.mode === "per-date" &&
    ticketInclusion.redemption.mode === "per-date" &&
    access.mode === "dates"
  ) {
    const allowed = new Set(configured.redemption.dates);
    const ticketAllowed = new Set(access.dates ?? []);
    return (
      ticketInclusion.redemption.dates.length > 0 &&
      ticketInclusion.redemption.dates.every(
        (date) => allowed.has(date) && ticketAllowed.has(date),
      )
    );
  }
  if (
    configured.redemption.mode === "per-session" &&
    ticketInclusion.redemption.mode === "per-session" &&
    access.mode === "sessions"
  ) {
    const allowed = new Set(configured.redemption.sessionIds);
    const ticketAllowed = new Set(access.sessionIds ?? []);
    return (
      ticketInclusion.redemption.sessionIds.length > 0 &&
      ticketInclusion.redemption.sessionIds.every(
        (sessionId) => allowed.has(sessionId) && ticketAllowed.has(sessionId),
      )
    );
  }
  return false;
}
