import type { TicketJsonValue } from "@majikah/majik-ticket";
import type { MajikEvent } from "../domain/event/majik-event.js";
import type { EventAuthorityContextState } from "../domain/authority/event-authority-bootstrap.js";

/**
 * Build the signed event-entry@1 authority context. This is intentionally
 * narrower than EventMetadata: no online join URL, access credential, payment
 * state, or mutable display extension is copied into authority context.
 */
export function createEventAuthorityContext<TCustom extends import("../domain/metadata/event-metadata.js").EventMetadataExtension>(
  event: MajikEvent<TCustom>,
): EventAuthorityContextState {
  const schedule = event.schedule;
  const venue = event.venue;
  const admission = event.admission;
  const seating = event.seating;

  const dates: TicketJsonValue[] = (schedule?.dates ?? []).map((date) => ({
    calendarDate: date.calendarDate,
    ...(date.startsAt === undefined ? {} : { startsAt: date.startsAt }),
    ...(date.endsAt === undefined ? {} : { endsAt: date.endsAt }),
  }));
  const sessions: TicketJsonValue[] = (schedule?.sessions ?? []).map((session) => ({
    sessionId: session.sessionId,
    dateId: session.dateId,
    name: session.name,
    startsAt: session.startsAt,
    endsAt: session.endsAt,
  }));

  let venueContext: TicketJsonValue | undefined;
  if (venue?.type === "physical") {
    venueContext = { type: "physical", name: venue.name, address: jsonObject(venue.address) };
  } else if (venue?.type === "hybrid") {
    venueContext = { type: "hybrid", name: venue.name, physical: jsonObject(venue.physical) };
  } else if (venue?.type === "online") {
    // The existence of an online venue is contextual; its join descriptor is not.
    venueContext = { type: "online", name: venue.name };
  }

  const payload: TicketJsonValue = {
    eventId: event.eventId,
    name: event.details.name,
    category: event.category,
    status: event.status,
    scheduleRevision: schedule?.revision ?? 0,
    ...(schedule === undefined ? {} : {
      schedule: { timeZone: schedule.timeZone, dates, sessions },
    }),
    ...(venueContext === undefined ? {} : { venue: venueContext }),
    admission: {
      attendanceMode: admission.attendanceMode,
      mode: admission.mode,
      minPartySize: admission.minPartySize,
      maxPartySize: admission.maxPartySize,
      ...(admission.access === undefined ? {} : { access: admission.access as unknown as TicketJsonValue }),
      ...(admission.admissionClass === undefined ? {} : { admissionClass: admission.admissionClass }),
      ...(admission.section === undefined ? {} : { section: admission.section }),
      ...(admission.gateId === undefined ? {} : { gateId: admission.gateId }),
    },
    ...(seating === undefined ? {} : {
      seating: {
        mode: seating.mode,
        revision: seating.revision,
        seatIds: seating.seats.map((seat) => seat.seatId),
      },
    }),
    inclusions: event.benefits.map((benefit) => benefit.inclusion as unknown as TicketJsonValue),
  };

  return Object.freeze({
    state: event.status === "cancelled" ? "cancelled" : "active",
    payload,
  });
}

/** Deterministic comparison string for deciding whether a signed context is current. */
export function canonicalEventContext(value: TicketJsonValue): string {
  return JSON.stringify(canonicalize(value));
}

function canonicalize(value: TicketJsonValue): TicketJsonValue {
  if (Array.isArray(value)) return value.map((entry) => canonicalize(entry));
  if (value !== null && typeof value === "object") {
    const target: Record<string, TicketJsonValue> = {};
    for (const key of Object.keys(value).sort()) target[key] = canonicalize(value[key]!);
    return target;
  }
  return value;
}

function jsonObject(value: object): TicketJsonValue {
  const result: Record<string, TicketJsonValue> = {};
  for (const [key, item] of Object.entries(value)) {
    if (item === undefined) continue;
    if (item === null || typeof item === "string" || typeof item === "boolean" || typeof item === "number") {
      result[key] = item;
    }
  }
  return result;
}
