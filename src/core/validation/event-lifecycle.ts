import {
  parseAuthorityId,
  parseIssuerId,
  parseSignerId,
} from "@majikah/majik-ticket";
import type {
  EventActorReference,
  EventLifecycleTransitionInput,
  EventMoveKind,
  EventMoveReference,
} from "../domain/event/event-lifecycle-transition.js";
import {
  EVENT_STATUSES,
  type EventStatus,
} from "../domain/event/event-status.js";
import { getOwnDataProperty, isPlainObject } from "../../core/utils/objects.js";
import { parseIsoTimestamp } from "../../core/utils/timestamps.js";

export function parseEventLifecycleTransitionInput(
  value: unknown,
): EventLifecycleTransitionInput {
  const source = requireDataObject(value, "Lifecycle transition");
  assertAllowedKeys(source, ["to", "occurredAt", "actor", "reason", "move"]);

  const to = readString(source, "to");
  if (!EVENT_STATUSES.includes(to as EventStatus)) {
    throw new TypeError("Lifecycle target is not a supported EventStatus.");
  }

  const occurredAt = readString(source, "occurredAt");
  if (parseIsoTimestamp(occurredAt) === null) {
    throw new TypeError("Lifecycle occurredAt must be an ISO 8601 timestamp.");
  }

  const actor = parseActorReference(readRequiredData(source, "actor"));
  const reasonValue = optionalData(source, "reason");
  let reason: string | undefined;
  if (reasonValue !== undefined) {
    if (
      typeof reasonValue !== "string" ||
      reasonValue.trim().length === 0 ||
      reasonValue.length > 2048
    ) {
      throw new TypeError(
        "Lifecycle reason must be a non-empty string of at most 2048 characters.",
      );
    }
    reason = reasonValue;
  }

  const moveValue = optionalData(source, "move");
  const move =
    moveValue === undefined ? undefined : parseMoveReference(moveValue);

  return Object.freeze({
    to: to as EventStatus,
    occurredAt,
    actor,
    ...(reason === undefined ? {} : { reason }),
    ...(move === undefined ? {} : { move }),
  });
}

function parseActorReference(value: unknown): EventActorReference {
  const source = requireDataObject(value, "Lifecycle actor");
  const kind = readString(source, "kind");

  switch (kind) {
    case "authority":
      assertAllowedKeys(source, ["kind", "authorityId", "signerId"]);
      return Object.freeze({
        kind,
        authorityId: parseAuthorityId(readRequiredData(source, "authorityId")),
        signerId: parseSignerId(readRequiredData(source, "signerId")),
      });
    case "issuer":
      assertAllowedKeys(source, ["kind", "issuerId", "signerId"]);
      return Object.freeze({
        kind,
        issuerId: parseIssuerId(readRequiredData(source, "issuerId")),
        signerId: parseSignerId(readRequiredData(source, "signerId")),
      });
    case "staff":
      assertAllowedKeys(source, ["kind", "staffId", "signerId"]);
      return Object.freeze({
        kind,
        staffId: requireNonEmptyString(source, "staffId"),
        signerId: parseSignerId(readRequiredData(source, "signerId")),
      });
    case "system":
      assertAllowedKeys(source, ["kind", "systemId"]);
      return Object.freeze({
        kind,
        systemId: requireNonEmptyString(source, "systemId"),
      });
    default:
      throw new TypeError("Lifecycle actor kind is unsupported.");
  }
}

function parseMoveReference(value: unknown): EventMoveReference {
  const source = requireDataObject(value, "Lifecycle move reference");
  assertAllowedKeys(source, [
    "kind",
    "scheduleRevision",
    "venueRevision",
    "confirmedAt",
    "publishedAt",
  ]);

  const kindValue = readString(source, "kind");
  if (
    kindValue !== "schedule" &&
    kindValue !== "venue" &&
    kindValue !== "both"
  ) {
    throw new TypeError(
      "Lifecycle move kind must be schedule, venue, or both.",
    );
  }
  const kind: EventMoveKind = kindValue;
  const scheduleRevision = optionalRevision(source, "scheduleRevision");
  const venueRevision = optionalRevision(source, "venueRevision");
  const confirmedAt = optionalTimestamp(source, "confirmedAt");
  const publishedAt = optionalTimestamp(source, "publishedAt");

  if (
    (kind === "schedule" || kind === "both") &&
    scheduleRevision === undefined
  ) {
    throw new TypeError(
      "A schedule move must reference its replacement schedule revision.",
    );
  }
  if ((kind === "venue" || kind === "both") && venueRevision === undefined) {
    throw new TypeError(
      "A venue move must reference its replacement venue revision.",
    );
  }
  if (kind === "schedule" && venueRevision !== undefined) {
    throw new TypeError(
      "A schedule-only move cannot include a venue revision.",
    );
  }
  if (kind === "venue" && scheduleRevision !== undefined) {
    throw new TypeError(
      "A venue-only move cannot include a schedule revision.",
    );
  }
  if ((confirmedAt === undefined) !== (publishedAt === undefined)) {
    throw new TypeError(
      "Move confirmation and publication timestamps must be supplied together.",
    );
  }
  if (
    confirmedAt !== undefined &&
    publishedAt !== undefined &&
    parseIsoTimestamp(publishedAt)! < parseIsoTimestamp(confirmedAt)!
  ) {
    throw new TypeError(
      "A moved revision cannot be published before it is confirmed.",
    );
  }

  return Object.freeze({
    kind,
    ...(scheduleRevision === undefined ? {} : { scheduleRevision }),
    ...(venueRevision === undefined ? {} : { venueRevision }),
    ...(confirmedAt === undefined ? {} : { confirmedAt }),
    ...(publishedAt === undefined ? {} : { publishedAt }),
  });
}

function optionalRevision(
  source: Record<string, unknown>,
  key: string,
): number | undefined {
  const value = optionalData(source, key);
  if (value === undefined) return undefined;
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1) {
    throw new TypeError(key + " must be a positive safe integer.");
  }
  return value;
}

function optionalTimestamp(
  source: Record<string, unknown>,
  key: string,
): string | undefined {
  const value = optionalData(source, key);
  if (value === undefined) return undefined;
  if (typeof value !== "string" || parseIsoTimestamp(value) === null) {
    throw new TypeError(key + " must be an ISO 8601 timestamp.");
  }
  return value;
}

function requireNonEmptyString(
  source: Record<string, unknown>,
  key: string,
): string {
  const value = readRequiredData(source, key);
  if (
    typeof value !== "string" ||
    value.trim().length === 0 ||
    value.length > 256
  ) {
    throw new TypeError(
      key + " must be a non-empty string of at most 256 characters.",
    );
  }
  return value;
}

function readString(source: Record<string, unknown>, key: string): string {
  const value = readRequiredData(source, key);
  if (typeof value !== "string") {
    throw new TypeError(key + " must be a string.");
  }
  return value;
}

function readRequiredData(
  source: Record<string, unknown>,
  key: string,
): unknown {
  const property = getOwnDataProperty(source, key);
  if (property.kind !== "data" || !property.enumerable) {
    throw new TypeError(key + " must be an own enumerable data property.");
  }
  return property.value;
}

function optionalData(source: Record<string, unknown>, key: string): unknown {
  const property = getOwnDataProperty(source, key);
  if (property.kind === "missing") return undefined;
  if (property.kind !== "data" || !property.enumerable) {
    throw new TypeError(key + " must be an own enumerable data property.");
  }
  return property.value;
}

function requireDataObject(
  value: unknown,
  label: string,
): Record<string, unknown> {
  if (!isPlainObject(value)) {
    throw new TypeError(label + " must be a plain object.");
  }
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== "string") {
      throw new TypeError(label + " cannot contain symbol properties.");
    }
    const property = getOwnDataProperty(value, key);
    if (property.kind !== "data" || !property.enumerable) {
      throw new TypeError(
        label + " properties must be own enumerable data properties.",
      );
    }
  }
  return value;
}

function assertAllowedKeys(
  source: Record<string, unknown>,
  allowed: readonly string[],
): void {
  for (const key of Reflect.ownKeys(source)) {
    if (typeof key !== "string" || !allowed.includes(key)) {
      throw new TypeError("Object contains an unsupported lifecycle field.");
    }
  }
}
