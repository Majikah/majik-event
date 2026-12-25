import {
  parseEventId,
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
  constructor() {
    Object.freeze(this);
  }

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

    const scanContext = parseIndependentScanContext(context.callerContext);
    if (!scanContext) {
      return outcome(
        "indeterminate",
        ticketId,
        MAJIK_TICKET_ERROR.PROFILE_CONTEXT_UNAVAILABLE,
        "An independently configured scanner event identity and visit context are required.",
      );
    }
    if (scanContext.expectedEventId !== payload.eventId) {
      return outcome(
        "denied",
        ticketId,
        MAJIK_TICKET_ERROR.TICKET_NOT_ELIGIBLE,
        "The authenticated event context does not match this scanner's configured event occurrence.",
      );
    }
    if (scanContext.expectedEventId !== profileData.eventId) {
      return outcome(
        "denied",
        ticketId,
        MAJIK_TICKET_ERROR.TICKET_NOT_ELIGIBLE,
        "The ticket eventId does not match the scanner's independently configured event occurrence.",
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
      if (claimed !== configured) {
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
    if (payload.admission?.gateId !== undefined) {
      if (scanContext.gateId === undefined) {
        return outcome(
          "indeterminate",
          ticketId,
          MAJIK_TICKET_ERROR.PROFILE_CONTEXT_UNAVAILABLE,
          "Gate-restricted admission requires the scanner's actual gateId.",
        );
      }
      if (scanContext.gateId !== payload.admission.gateId) {
        return outcome(
          "denied",
          ticketId,
          MAJIK_TICKET_ERROR.TICKET_NOT_ELIGIBLE,
          "The ticket is not valid at the scanned gate.",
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
      if (scanContext.calendarDate === undefined) {
        return outcome(
          "indeterminate",
          ticketId,
          MAJIK_TICKET_ERROR.PROFILE_CONTEXT_UNAVAILABLE,
          "Date-based admission requires the scanner's actual calendarDate.",
        );
      }
      if (!access.dates.includes(scanContext.calendarDate)) {
        return outcome(
          "denied",
          ticketId,
          MAJIK_TICKET_ERROR.TICKET_NOT_ELIGIBLE,
          "The ticket does not grant access on the scanned calendar date.",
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
      if (scanContext.sessionId === undefined) {
        return outcome(
          "indeterminate",
          ticketId,
          MAJIK_TICKET_ERROR.PROFILE_CONTEXT_UNAVAILABLE,
          "Session-based admission requires the scanner's actual sessionId.",
        );
      }
      if (!access.sessionIds.includes(scanContext.sessionId)) {
        return outcome(
          "denied",
          ticketId,
          MAJIK_TICKET_ERROR.TICKET_NOT_ELIGIBLE,
          "The ticket does not grant access to the scanned session.",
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

Object.freeze(EventTicketEligibilityEvaluator.prototype);
Object.freeze(EventTicketEligibilityEvaluator);

interface IndependentScanContext {
  readonly expectedEventId: string;
  readonly calendarDate?: string;
  readonly sessionId?: string;
  readonly gateId?: string;
}

function parseIndependentScanContext(
  input: unknown,
): IndependentScanContext | undefined {
  if (input === null || typeof input !== "object" || Array.isArray(input))
    return undefined;

  try {
    const prototype = Object.getPrototypeOf(input);
    if (prototype !== Object.prototype && prototype !== null) return undefined;

    const allowed = new Set([
      "expectedEventId",
      "calendarDate",
      "sessionId",
      "gateId",
    ]);
    if (
      Reflect.ownKeys(input).some(
        (key) => typeof key !== "string" || !allowed.has(key),
      )
    ) {
      return undefined;
    }

    const record = input as Record<string, unknown>;
    const readDataProperty = (
      field: string,
    ): { readonly present: boolean; readonly value?: unknown } => {
      const descriptor = Object.getOwnPropertyDescriptor(record, field);
      if (!descriptor) return { present: false };
      if (!("value" in descriptor))
        return { present: true, value: ACCESSOR_SENTINEL };
      return { present: true, value: descriptor.value };
    };

    const expected = readDataProperty("expectedEventId");
    if (!expected.present || typeof expected.value !== "string")
      return undefined;

    let expectedEventId: string;
    try {
      expectedEventId = parseEventId(expected.value);
    } catch {
      return undefined;
    }

    const optional: Record<string, string> = {};
    for (const field of ["calendarDate", "sessionId", "gateId"] as const) {
      const property = readDataProperty(field);
      if (!property.present) continue;
      if (
        property.value === ACCESSOR_SENTINEL ||
        typeof property.value !== "string" ||
        property.value.length === 0 ||
        property.value.trim() !== property.value ||
        property.value.length > 256
      )
        return undefined;
      optional[field] = property.value;
    }

    if (
      optional.calendarDate !== undefined &&
      !isCalendarDate(optional.calendarDate)
    )
      return undefined;
    if (optional.calendarDate !== undefined && optional.sessionId !== undefined)
      return undefined;
    return Object.freeze({ expectedEventId, ...optional });
  } catch {
    // Proxies can throw from prototype/key/descriptor traps. Treat them as untrusted input.
    return undefined;
  }
}

const ACCESSOR_SENTINEL = Symbol("accessor");

function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year!, month! - 1, day!));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month! - 1 &&
    date.getUTCDate() === day
  );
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
