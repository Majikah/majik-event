import type { EventAuthoritySnapshot } from "../../domain/authority/event-authority-snapshot.js";
import type { MajikEventInternalState } from "../../domain/event/majik-event.js";
import type { EventMetadataExtension } from "../../domain/metadata/event-metadata.js";
import {
  parseEventAdmission,
  assertEventAdmissionCompatible,
} from "../../validation/event-admission.js";
import { parseEventBenefits } from "../../validation/event-benefits.js";
import { parseEventContent } from "../../validation/event-content.js";
import {
  parseEventDetails,
  parseEventCategory,
  parseEventVisibility,
} from "../../validation/event-details.js";
import { parseEventMetadataExtensions } from "../../domain/metadata/event-metadata-parser.js";
import { parseEventScheduleInput } from "../../validation/event-schedule.js";
import { parseEventVenue } from "../../validation/event-venue.js";
import { parseEventSeatingPlan } from "../../validation/event-seating.js";
import {
  requireDataObject,
  assertAllowedKeys,
  requiredValue,
  optionalValue,
  positiveInteger,
  boundedString,
  isoTimestamp,
} from "../../validation/event-domain-common.js";
import { parseEventId, parseAuthorityId } from "@majikah/majik-ticket";
import type { EventSchedule } from "../../domain/schedule/event-schedule.js";
import type { ScheduleRevision } from "../../domain/schedule/schedule-revision.js";
import type { EventLifecycle } from "../../domain/event/event-lifecycle.js";
import {
  createInitialEventLifecycle,
  transitionEventLifecycle,
} from "../../services/event-lifecycle-service.js";
import type { EventLifecycleTransitionRecord } from "../../domain/event/event-lifecycle-transition.js";
import type { EventVenue } from "../../domain/venue/event-venue.js";
import type { EventSeatingPlan } from "../../domain/seating/event-seating-plan.js";
import type { EventContent } from "../../domain/content/event-content.js";

export interface ParsedMajikEventSnapshot<
  TCustom extends EventMetadataExtension,
> {
  readonly state: MajikEventInternalState<TCustom>;
  readonly authority: EventAuthoritySnapshot;
}

function stableJson(value: unknown): string {
  if (value === null || typeof value !== "object")
    return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map(stableJson).join(",") + "]";
  const source = value as Record<string, unknown>;
  return (
    "{" +
    Object.keys(source)
      .sort()
      .map((key) => JSON.stringify(key) + ":" + stableJson(source[key]))
      .join(",") +
    "}"
  );
}

function parseLifecycle(value: unknown): EventLifecycle {
  const source = requireDataObject(value, "Event lifecycle snapshot");
  assertAllowedKeys(
    source,
    ["status", "history", "pendingMove"],
    "Event lifecycle snapshot",
  );
  const historyValue = requiredValue(source, "history");
  if (!Array.isArray(historyValue) || historyValue.length > 100_000) {
    throw new TypeError(
      "Event lifecycle history must be an array with at most 100000 transitions.",
    );
  }
  let lifecycle = createInitialEventLifecycle();
  for (let index = 0; index < historyValue.length; index += 1) {
    const record = requireDataObject(
      historyValue[index],
      "Event lifecycle transition record",
    );
    assertAllowedKeys(
      record,
      ["revision", "from", "to", "occurredAt", "actor", "reason", "move"],
      "Event lifecycle transition record",
    );
    const revision = positiveInteger(
      requiredValue(record, "revision"),
      "lifecycle revision",
    );
    if (
      revision !== index + 1 ||
      requiredValue(record, "from") !== lifecycle.status
    ) {
      throw new TypeError(
        "Event lifecycle history must have contiguous revisions and predecessor states.",
      );
    }
    const input: Record<string, unknown> = {
      to: requiredValue(record, "to"),
      occurredAt: requiredValue(record, "occurredAt"),
      actor: requiredValue(record, "actor"),
    };
    const reason = optionalValue(record, "reason");
    const move = optionalValue(record, "move");
    if (reason !== undefined) input.reason = reason;
    if (move !== undefined) input.move = move;
    const applied = transitionEventLifecycle(lifecycle, input);
    const expected: EventLifecycleTransitionRecord = applied.transition;
    if (stableJson(expected) !== stableJson(record)) {
      throw new TypeError(
        "Event lifecycle history contains a transition that does not replay exactly.",
      );
    }
    lifecycle = applied.lifecycle;
  }
  const status = requiredValue(source, "status");
  const pendingMove = optionalValue(source, "pendingMove");
  if (
    status !== lifecycle.status ||
    stableJson(pendingMove ?? null) !==
      stableJson(lifecycle.pendingMove ?? null)
  ) {
    throw new TypeError(
      "Event lifecycle summary does not match its append-only transition history.",
    );
  }
  return lifecycle;
}

function parseSchedule(value: unknown): EventSchedule {
  const source = requireDataObject(value, "Event schedule snapshot");
  assertAllowedKeys(
    source,
    ["timeZone", "dates", "sessions", "revision", "history"],
    "Event schedule snapshot",
  );
  const revision = positiveInteger(
    requiredValue(source, "revision"),
    "schedule revision",
  );
  const historyValue = requiredValue(source, "history");
  if (
    !Array.isArray(historyValue) ||
    historyValue.length !== revision ||
    historyValue.length > 100_000
  ) {
    throw new TypeError(
      "Schedule history length must equal its current revision.",
    );
  }
  const history: ScheduleRevision[] = historyValue.map((entry, index) => {
    const record = requireDataObject(entry, "Schedule revision");
    assertAllowedKeys(
      record,
      ["revision", "previousRevision", "occurredAt", "reason"],
      "Schedule revision",
    );
    const itemRevision = positiveInteger(
      requiredValue(record, "revision"),
      "schedule history revision",
    );
    if (itemRevision !== index + 1)
      throw new TypeError("Schedule revision history must be contiguous.");
    const previousRevision = optionalValue(record, "previousRevision");
    if (index === 0) {
      if (previousRevision !== undefined)
        throw new TypeError(
          "Initial schedule revision cannot have a predecessor.",
        );
    } else if (previousRevision !== index) {
      throw new TypeError(
        "Schedule revision history must link to its exact predecessor.",
      );
    }
    const occurredAt = optionalValue(record, "occurredAt");
    if (index > 0 && occurredAt === undefined) {
      throw new TypeError(
        "Schedule amendments must retain their occurrence timestamp.",
      );
    }
    const reason = optionalValue(record, "reason");
    return Object.freeze({
      revision: itemRevision,
      ...(previousRevision === undefined
        ? {}
        : {
            previousRevision: positiveInteger(
              previousRevision,
              "previousRevision",
            ),
          }),
      ...(occurredAt === undefined
        ? {}
        : { occurredAt: isoTimestamp(occurredAt, "schedule occurredAt") }),
      ...(reason === undefined
        ? {}
        : { reason: boundedString(reason, "schedule reason", 2048) }),
    });
  });
  const sessionValue = optionalValue(source, "sessions");
  const parsed = parseEventScheduleInput({
    timeZone: requiredValue(source, "timeZone"),
    dates: requiredValue(source, "dates"),
    ...(sessionValue === undefined ? {} : { sessions: sessionValue }),
  });
  return Object.freeze({
    ...parsed,
    revision,
    history: Object.freeze(history),
  });
}

function parseVenueSnapshot(value: unknown): EventVenue {
  const source = requireDataObject(value, "Event venue snapshot");
  const revision = positiveInteger(
    requiredValue(source, "revision"),
    "venue revision",
  );
  const input: Record<string, unknown> = {};
  for (const key of Object.keys(source)) {
    if (key !== "revision") input[key] = source[key];
  }
  return parseEventVenue(input, revision);
}

function parseSeatingSnapshot(value: unknown): EventSeatingPlan {
  const source = requireDataObject(value, "Event seating snapshot");
  assertAllowedKeys(
    source,
    ["mode", "seats", "revision"],
    "Event seating snapshot",
  );
  const revision = positiveInteger(
    requiredValue(source, "revision"),
    "seating revision",
  );
  const seats = optionalValue(source, "seats");
  return parseEventSeatingPlan(
    {
      mode: requiredValue(source, "mode"),
      ...(seats === undefined ? {} : { seats }),
    },
    revision,
  );
}

/** Strictly validate the key-free event state before aggregate reconstruction. */
export function parseMajikEventSnapshot<
  TCustom extends EventMetadataExtension = Record<never, never>,
>(
  value: unknown,
  extensionParser?: import("../../domain/metadata/event-metadata.js").EventMetadataExtensionParser<TCustom>,
): ParsedMajikEventSnapshot<TCustom> {
  const source = requireDataObject(value, "MajikEvent snapshot");
  assertAllowedKeys(
    source,
    [
      "eventId",
      "authorityId",
      "lifecycle",
      "details",
      "category",
      "visibility",
      "schedule",
      "venue",
      "seating",
      "admission",
      "benefits",
      "content",
      "metadataExtensions",
      "authority",
    ],
    "MajikEvent snapshot",
  );

  const eventId = parseEventId(requiredValue(source, "eventId"));
  const authorityId = parseAuthorityId(requiredValue(source, "authorityId"));
  const lifecycle = parseLifecycle(requiredValue(source, "lifecycle"));
  const details = parseEventDetails(requiredValue(source, "details"));
  const category = parseEventCategory(requiredValue(source, "category"));
  const visibility = parseEventVisibility(requiredValue(source, "visibility"));

  const scheduleValue = optionalValue(source, "schedule");
  const venueValue = optionalValue(source, "venue");
  const seatingValue = optionalValue(source, "seating");
  const schedule =
    scheduleValue === undefined ? undefined : parseSchedule(scheduleValue);
  const venue =
    venueValue === undefined ? undefined : parseVenueSnapshot(venueValue);
  const seating =
    seatingValue === undefined ? undefined : parseSeatingSnapshot(seatingValue);
  const admission = parseEventAdmission(requiredValue(source, "admission"));
  const benefits = parseEventBenefits(
    requiredValue(source, "benefits"),
    admission.access,
  );
  const content = parseEventContent(requiredValue(source, "content"));
  const metadataExtensions = parseEventMetadataExtensions<TCustom>(
    requiredValue(source, "metadataExtensions"),
    extensionParser,
  );

  assertEventAdmissionCompatible(admission, {
    ...(schedule === undefined ? {} : { schedule }),
    ...(seating === undefined ? {} : { seating }),
  });
  const authority = requireDataObject(
    requiredValue(source, "authority"),
    "EventAuthority snapshot",
  );
  const authorityIdentity = requireDataObject(
    requiredValue(authority, "identity"),
    "EventAuthority identity",
  );
  if (authorityIdentity.authorityId !== authorityId) {
    throw new TypeError(
      "EventAuthority authorityId must match the event snapshot.",
    );
  }
  const authoritySnapshot = authority as unknown as EventAuthoritySnapshot;
  const state: MajikEventInternalState<TCustom> = {
    eventId,
    authorityId,
    lifecycle,
    details,
    category,
    visibility,
    ...(schedule === undefined ? {} : { schedule }),
    ...(venue === undefined ? {} : { venue }),
    ...(seating === undefined ? {} : { seating }),
    admission,
    benefits,
    content: content as EventContent,
    metadataExtensions,
  };
  return Object.freeze({ state, authority: authoritySnapshot });
}
