import {
  TICKET_ISSUANCE_SCOPE,
  type EventTicketInclusion,
  type TicketMetadata,
  type TicketProfileDraftInput,
  type TicketSignerIdentity,
  type AuthorityIssuerDelegation,
  type EventAccess,
} from "@majikah/majik-ticket";
import type { EventMetadataExtension, EventMetadata } from "../../core/domain/metadata/event-metadata.js";
import type { MajikEvent } from "../../core/domain/event/majik-event.js";
import type { EventTicketDraftInput, EventTicketIssueInput } from "../../core/domain/ticketing/event-ticket-issue-input.js";
import type { EventTicketMetadataOverride } from "../../core/domain/ticketing/event-ticket-metadata.js";
import { normalizeEventPartySize } from "../../core/domain/admission/event-party-size.js";
import { eventBenefitToTicketInclusion } from "../../core/domain/benefits/event-benefit.js";
import { parseEventAccess, assertEventAdmissionCompatible } from "../../core/validation/event-admission.js";
import { parseEventMetadata } from "../../core/domain/metadata/event-metadata-parser.js";
import { eventMetadataToTicketMetadata } from "../../core/domain/metadata/event-metadata-conversions.js";
import { requireDataObject, assertAllowedKeys, optionalValue, requiredValue } from "../../core/validation/event-domain-common.js";

const INPUT_KEYS = [
  "issuerId", "attendanceMode", "access", "validity", "usage", "signingPolicy",
  "partySize", "additionalGuests", "admissionClass", "section", "gateId",
  "seatAssignments", "inclusions", "holderPolicy", "transferPolicy", "supersedes", "metadata",
] as const;
const METADATA_OVERRIDE_KEYS = [
  "color", "price", "image", "displayReference", "websiteUrl", "description", "organizer",
] as const;

/** Map an event-owned request to MajikTicket's exact event-entry@1 draft input. */
export function toEventTicketDraftInput<
  TCustom extends EventMetadataExtension = Record<never, never>,
>(
  event: MajikEvent<TCustom>,
  input: EventTicketIssueInput<TCustom>,
): EventTicketDraftInput<TCustom> {
  event.assertCanIssueTicket();
  event.authority.assertContextCurrent();

  const source = requireDataObject(input, "Event ticket issue input");
  assertAllowedKeys(source, INPUT_KEYS, "Event ticket issue input");

  const issuerId = requiredValue(source, "issuerId");
  const attendanceMode = requiredValue(source, "attendanceMode");
  const access = canonicalizeTicketAccess(parseEventAccess(requiredValue(source, "access")));
  const validity = requiredValue(source, "validity");
  const usage = requiredValue(source, "usage");
  const signingPolicy = requiredValue(source, "signingPolicy");

  if (typeof issuerId !== "string" || issuerId.trim() !== issuerId || issuerId.length === 0) {
    throw new TypeError("issuerId must be a non-empty opaque identifier.");
  }
  if (attendanceMode !== event.admission.attendanceMode) {
    throw new TypeError("Ticket attendanceMode must match the event's configured admission mode.");
  }
  if (event.schedule === undefined) throw new TypeError("Ticket issuance requires a scheduled event.");
  assertAccessWithinConfiguredAdmission(access, event.admission.access);
  assertEventAdmissionCompatible(
    { ...event.admission, access },
    { schedule: event.schedule, ...(event.seating === undefined ? {} : { seating: event.seating }) },
  );

  const totalValue = optionalValue(source, "partySize");
  const extraValue = optionalValue(source, "additionalGuests");
  const partyInput = {
    ...(totalValue === undefined ? {} : { partySize: totalValue }),
    ...(extraValue === undefined ? {} : { additionalGuests: extraValue }),
  };
  const partySize = normalizeEventPartySize(partyInput as Parameters<typeof normalizeEventPartySize>[0]);
  if (partySize < event.admission.minPartySize || partySize > event.admission.maxPartySize) {
    throw new RangeError("Ticket partySize is outside the event's configured admission bounds.");
  }

  const rawSeats = optionalValue(source, "seatAssignments");
  let seatAssignments: readonly string[] | undefined;
  if (rawSeats !== undefined) {
    if (!Array.isArray(rawSeats) || !rawSeats.every((seat) => typeof seat === "string" && seat.length > 0)) {
      throw new TypeError("seatAssignments must be an array of non-empty seat IDs.");
    }
    const seats = [...rawSeats] as string[];
    if (seats.length !== partySize) throw new RangeError("seatAssignments count must equal normalized partySize.");
    if (new Set(seats).size !== seats.length) throw new TypeError("seatAssignments cannot contain duplicate seat IDs.");
    const eventSeats = new Set((event.seating?.seats ?? []).map((seat) => seat.seatId));
    if (eventSeats.size > 0 && seats.some((seat) => !eventSeats.has(seat))) {
      throw new TypeError("Every ticket seat assignment must exist in the event seating plan.");
    }
    seatAssignments = Object.freeze(seats);
  } else if (event.admission.mode === "reserved") {
    throw new TypeError("Reserved admission requires one explicit seat assignment per attendee.");
  }

  const admissionClass = optionalBoundedString(optionalValue(source, "admissionClass"), event.admission.admissionClass, "admissionClass");
  const section = optionalBoundedString(optionalValue(source, "section"), event.admission.section, "section");
  const gateId = optionalBoundedString(optionalValue(source, "gateId"), event.admission.gateId, "gateId");

  const eventInclusions = event.benefits.map(eventBenefitToTicketInclusion);
  const requestedInclusions = optionalValue(source, "inclusions") as readonly EventTicketInclusion[] | undefined;
  const inclusions = requestedInclusions === undefined
    ? projectDefaultInclusions(eventInclusions, access)
    : validateInclusions(requestedInclusions, eventInclusions, access);

  event.authority.assertIssuerDelegated(issuerId, signingPolicy);

  const metadata = mergeTicketMetadata<TCustom>(
    event.metadata as EventMetadata<TCustom>,
    Object.keys(event.metadataExtensions),
    optionalValue(source, "metadata") as EventTicketMetadataOverride<TCustom> | undefined,
  );
  const ticketMetadata = eventMetadataToTicketMetadata<TCustom>(metadata);
  const authorityContext = event.authority.state.authorityContext;
  if (authorityContext === undefined) throw new TypeError("Event authority must be bootstrapped before ticket issuance.");

  const profileData = Object.freeze({
    eventId: event.eventId,
    scheduleRevisionAtIssue: event.schedule.revision,
    attendanceMode,
    access,
    partySize,
    ...(admissionClass === undefined ? {} : { admissionClass }),
    ...(section === undefined ? {} : { section }),
    ...(gateId === undefined ? {} : { gateId }),
    ...(seatAssignments === undefined ? {} : { seatAssignments }),
    ...(inclusions.length === 0 ? {} : { inclusions }),
  });

  const result: TicketProfileDraftInput<"event-entry", EventTicketMetadata<TCustom>> = {
    authorityId: event.authorityId,
    issuerId: issuerId as TicketProfileDraftInput<"event-entry", TicketMetadata>["issuerId"],
    profileData,
    validity: validity as TicketProfileDraftInput<"event-entry", EventTicketMetadata<TCustom>>["validity"],
    usage: usage as TicketProfileDraftInput<"event-entry", EventTicketMetadata<TCustom>>["usage"],
    signingPolicy: signingPolicy as TicketProfileDraftInput<"event-entry", EventTicketMetadata<TCustom>>["signingPolicy"],
    metadata: ticketMetadata,
    authorityContext,
    ...(optionalValue(source, "holderPolicy") === undefined ? {} : { holderPolicy: optionalValue(source, "holderPolicy") as TicketProfileDraftInput<"event-entry", EventTicketMetadata<TCustom>>["holderPolicy"] }),
    ...(optionalValue(source, "transferPolicy") === undefined ? {} : { transferPolicy: optionalValue(source, "transferPolicy") as TicketProfileDraftInput<"event-entry", EventTicketMetadata<TCustom>>["transferPolicy"] }),
    ...(optionalValue(source, "supersedes") === undefined ? {} : { supersedes: optionalValue(source, "supersedes") as TicketProfileDraftInput<"event-entry", EventTicketMetadata<TCustom>>["supersedes"] }),
  };
  return Object.freeze(result) as EventTicketDraftInput<TCustom>;
}

function validateInclusions(
  requested: readonly EventTicketInclusion[],
  allowed: readonly EventTicketInclusion[],
  access: EventAccess,
): readonly EventTicketInclusion[] {
  if (!Array.isArray(requested)) throw new TypeError("inclusions must be an array.");
  const byId = new Map(allowed.map((item) => [item.inclusionId, item]));
  const seen = new Set<string>();
  const projected: EventTicketInclusion[] = [];
  for (const item of requested) {
    if (!item || typeof item.inclusionId !== "string" || seen.has(item.inclusionId)) {
      throw new TypeError("Ticket inclusions must have unique, known inclusion IDs.");
    }
    const expected = byId.get(item.inclusionId);
    if (!expected || canonicalJson(item) !== canonicalJson(expected)) {
      throw new TypeError("Every ticket inclusion must exactly match an inclusion configured on the event.");
    }
    if (expected.source.mode === "paid-addon") {
      throw new TypeError("Paid add-on inclusion cannot be issued until the host application verifies settlement; purchaseRef is not payment proof.");
    }
    const scoped = projectInclusionToAccess(expected, access);
    if (scoped === undefined) {
      throw new TypeError("The requested inclusion has no redemption dates or sessions within this ticket's access.");
    }
    projected.push(scoped);
    seen.add(item.inclusionId);
  }
  return Object.freeze(projected);
}

function projectDefaultInclusions(
  configured: readonly EventTicketInclusion[],
  access: EventAccess,
): readonly EventTicketInclusion[] {
  const projected: EventTicketInclusion[] = [];
  for (const inclusion of configured) {
    if (inclusion.source.mode !== "included") continue;
    const scoped = projectInclusionToAccess(inclusion, access);
    if (scoped !== undefined) projected.push(scoped);
  }
  return Object.freeze(projected);
}

function projectInclusionToAccess(
  inclusion: EventTicketInclusion,
  access: EventAccess,
): EventTicketInclusion | undefined {
  if (inclusion.redemption.mode === "once") return Object.freeze({ ...inclusion });
  if (inclusion.redemption.mode === "per-date" && access.mode === "dates") {
    const dates = inclusion.redemption.dates
      .filter((date) => access.dates.includes(date))
      .sort(compareUtf8);
    if (dates.length === 0) return undefined;
    return Object.freeze({
      ...inclusion,
      redemption: Object.freeze({ mode: "per-date", dates: Object.freeze(dates) }),
    });
  }
  if (inclusion.redemption.mode === "per-session" && access.mode === "sessions") {
    const sessionIds = inclusion.redemption.sessionIds
      .filter((sessionId) => access.sessionIds.includes(sessionId))
      .sort(compareUtf8);
    if (sessionIds.length === 0) return undefined;
    return Object.freeze({
      ...inclusion,
      redemption: Object.freeze({ mode: "per-session", sessionIds: Object.freeze(sessionIds) }),
    });
  }
  throw new TypeError("Inclusion redemption mode must match the event ticket access mode.");
}

function canonicalizeTicketAccess(access: EventAccess): EventAccess {
  if (access.mode === "dates") {
    return Object.freeze({ ...access, dates: Object.freeze([...access.dates].sort(compareUtf8)) });
  }
  return Object.freeze({ ...access, sessionIds: Object.freeze([...access.sessionIds].sort(compareUtf8)) });
}

function compareUtf8(left: string, right: string): number {
  const encoder = new TextEncoder();
  const a = encoder.encode(left);
  const b = encoder.encode(right);
  const length = Math.min(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    if (a[index] !== b[index]) return a[index]! - b[index]!;
  }
  return a.length - b.length;
}

function mergeTicketMetadata<TCustom extends EventMetadataExtension>(
  base: EventMetadata<TCustom>,
  customKeys: readonly string[],
  override: EventTicketMetadataOverride<TCustom> | undefined,
): EventMetadata<TCustom> {
  if (override === undefined) return parseEventMetadata<TCustom>(base);
  const source = requireDataObject(override, "Event ticket metadata override");
  assertAllowedKeys(source, [...METADATA_OVERRIDE_KEYS, ...customKeys], "Event ticket metadata override");
  return parseEventMetadata<TCustom>({ ...base, ...source });
}

/** Verify the required ticket.issuance grant and signer/key separation against the authenticated roster. */
export function assertTicketIssuerBinding(
  issuerId: string,
  signingPolicy: unknown,
  roster: { readonly signers: readonly TicketSignerIdentity[]; readonly delegations: readonly AuthorityIssuerDelegation[] },
  issuedAt = new Date().toISOString(),
): void {
  const policy = requireDataObject(signingPolicy, "Ticket signing policy");
  const signerId = requiredValue(policy, "issuerSignerId");
  const issuerKeyId = requiredValue(policy, "issuerKeyId");
  const authoritySignerId = requiredValue(policy, "authoritySignerId");
  const authorityKeyId = requiredValue(policy, "authorityKeyId");
  if (typeof signerId !== "string" || typeof issuerKeyId !== "string" ||
      typeof authoritySignerId !== "string" || typeof authorityKeyId !== "string") {
    throw new TypeError("Ticket signing policy must contain issuer and authority signer/key IDs.");
  }
  if (signerId === authoritySignerId || issuerKeyId === authorityKeyId) {
    throw new TypeError("Event authority and issuer must use distinct signer and key IDs.");
  }
  const signer = roster.signers.find((item) => item.signerId === signerId);
  if (!signer || signer.role !== "issuer" || signer.principalId !== issuerId || signer.keyId !== issuerKeyId) {
    throw new TypeError("The configured issuer signer is not enrolled for this issuer principal in the event authority roster.");
  }
  const delegation = roster.delegations.find((item) => item.signerId === signerId && item.issuerId === issuerId);
  if (!delegation || !delegation.scopes.includes(TICKET_ISSUANCE_SCOPE) ||
      Date.parse(issuedAt) < Date.parse(delegation.notBefore) ||
      Date.parse(issuedAt) >= Date.parse(delegation.expiresAt)) {
    throw new TypeError("The issuer does not have an active authority-signed ticket.issue delegation.");
  }
}


function assertAccessWithinConfiguredAdmission(
  requested: EventAccess,
  configured: EventAccess | undefined,
): void {
  if (configured === undefined) return;
  if (requested.mode !== configured.mode) {
    throw new TypeError("Ticket access mode cannot broaden or change the event's configured access mode.");
  }
  if (requested.mode === "dates" && configured.mode === "dates") {
    const allowed = new Set(configured.dates);
    if (requested.timeZone !== configured.timeZone || requested.dates.some((date) => !allowed.has(date))) {
      throw new TypeError("Ticket date access must be a subset of the event's configured date access.");
    }
  } else if (requested.mode === "sessions" && configured.mode === "sessions") {
    const allowed = new Set(configured.sessionIds);
    if (requested.sessionIds.some((sessionId) => !allowed.has(sessionId))) {
      throw new TypeError("Ticket session access must be a subset of the event's configured session access.");
    }
  }
}

function optionalBoundedString(value: unknown, fallback: string | undefined, field: string): string | undefined {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || value.trim() !== value || value.length === 0 || value.length > 256) {
    throw new TypeError(field + " must be a non-empty string of at most 256 characters.");
  }
  if (fallback !== undefined && value !== fallback) {
    throw new TypeError(field + " cannot override the event's configured admission value.");
  }
  return value;
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(canonicalJson).join(",") + "]";
  if (value !== null && typeof value === "object") {
    const object = value as Record<string, unknown>;
    return "{" + Object.keys(object).sort().map((key) =>
      JSON.stringify(key) + ":" + canonicalJson(object[key])
    ).join(",") + "}";
  }
  return JSON.stringify(value) ?? "null";
}
