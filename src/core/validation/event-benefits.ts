import type { EventBenefit } from "../domain/benefits/event-benefit.js";
import type { EventAccess } from "../domain/admission/event-access.js";
import type { EventTicketInclusion } from "@majikah/majik-ticket";
import {
  assertAllowedKeys,
  boundedString,
  optionalString,
  positiveInteger,
  requireDataObject,
  requiredValue,
} from "./event-domain-common.js";
import { parseEventAccess } from "./event-admission.js";

function parseInclusion(
  value: unknown,
  access?: EventAccess,
): EventTicketInclusion {
  const s = requireDataObject(value, "Event ticket inclusion");
  assertAllowedKeys(
    s,
    ["inclusionId", "itemRef", "quantity", "source", "redemption"],
    "Event ticket inclusion",
  );
  const inclusionId = boundedString(
    requiredValue(s, "inclusionId"),
    "inclusionId",
    128,
  );
  const itemRef = boundedString(requiredValue(s, "itemRef"), "itemRef", 512);
  const quantity = positiveInteger(
    requiredValue(s, "quantity"),
    "quantity",
    1000000,
  );
  const sourceValue = requireDataObject(
    requiredValue(s, "source"),
    "inclusion source",
  );
  const sourceMode = requiredValue(sourceValue, "mode");
  let source: EventTicketInclusion["source"];
  if (sourceMode === "included") {
    assertAllowedKeys(sourceValue, ["mode"], "inclusion source");
    source = Object.freeze({ mode: "included" });
  } else if (sourceMode === "giveaway") {
    assertAllowedKeys(sourceValue, ["mode", "campaignRef"], "inclusion source");
    const campaignRef = optionalString(sourceValue, "campaignRef", 512);
    source = Object.freeze({
      mode: "giveaway",
      ...(campaignRef === undefined ? {} : { campaignRef }),
    });
  } else if (sourceMode === "paid-addon") {
    assertAllowedKeys(sourceValue, ["mode", "purchaseRef"], "inclusion source");
    source = Object.freeze({
      mode: "paid-addon",
      purchaseRef: boundedString(
        requiredValue(sourceValue, "purchaseRef"),
        "purchaseRef",
        512,
      ),
    });
  } else
    throw new TypeError(
      "Inclusion source must be included, giveaway, or paid-addon.",
    );

  const redemptionValue = requireDataObject(
    requiredValue(s, "redemption"),
    "inclusion redemption",
  );
  const redemptionMode = requiredValue(redemptionValue, "mode");
  let redemption: EventTicketInclusion["redemption"];
  if (redemptionMode === "once") {
    assertAllowedKeys(redemptionValue, ["mode"], "inclusion redemption");
    redemption = Object.freeze({ mode: "once" });
  } else if (redemptionMode === "per-date") {
    assertAllowedKeys(
      redemptionValue,
      ["mode", "dates"],
      "inclusion redemption",
    );
    if (access === undefined || access.mode !== "dates")
      throw new TypeError(
        "Per-date benefits require a date-based event access allowlist.",
      );
    const dates = parseEventAccess({
      mode: "dates",
      timeZone: access.timeZone,
      dates: requiredValue(redemptionValue, "dates"),
    });
    if (
      dates.mode !== "dates" ||
      dates.dates.some((date) => !access.dates.includes(date))
    )
      throw new TypeError(
        "Per-date inclusion scope must be within the event's date access allowlist.",
      );
    redemption = Object.freeze({ mode: "per-date", dates: dates.dates });
  } else if (redemptionMode === "per-session") {
    assertAllowedKeys(
      redemptionValue,
      ["mode", "sessionIds"],
      "inclusion redemption",
    );
    if (access === undefined || access.mode !== "sessions")
      throw new TypeError(
        "Per-session benefits require a session-based event access allowlist.",
      );
    const idsValue = requiredValue(redemptionValue, "sessionIds");
    if (
      !Array.isArray(idsValue) ||
      idsValue.length === 0 ||
      idsValue.length > 4096
    )
      throw new TypeError(
        "Per-session redemption requires 1 to 4096 session IDs.",
      );
    const ids = idsValue.map((id, index) =>
      boundedString(id, "sessionIds[" + index + "]", 128),
    );
    if (
      new Set(ids).size !== ids.length ||
      ids.some((id, index) => index > 0 && ids[index - 1]! >= id)
    )
      throw new TypeError(
        "Per-session inclusion IDs must be unique and sorted.",
      );
    if (ids.some((id) => !access.sessionIds.includes(id)))
      throw new TypeError(
        "Per-session inclusion scope must be within the event's session access allowlist.",
      );
    redemption = Object.freeze({
      mode: "per-session",
      sessionIds: Object.freeze(ids),
    });
  } else
    throw new TypeError(
      "Inclusion redemption must be once, per-date, or per-session.",
    );
  return Object.freeze({ inclusionId, itemRef, quantity, source, redemption });
}

export function parseEventBenefits(
  value: unknown,
  access?: EventAccess,
): readonly EventBenefit[] {
  if (!Array.isArray(value) || value.length > 128)
    throw new TypeError("Event benefits must contain at most 128 entries.");
  const result: EventBenefit[] = [];
  const ids = new Set<string>(),
    inclusionIds = new Set<string>();
  for (const item of value) {
    const s = requireDataObject(item, "Event benefit");
    assertAllowedKeys(
      s,
      ["benefitId", "name", "description", "inclusion"],
      "Event benefit",
    );
    const benefitId = boundedString(
      requiredValue(s, "benefitId"),
      "benefitId",
      128,
    );
    if (ids.has(benefitId))
      throw new TypeError("Event benefit IDs must be unique.");
    ids.add(benefitId);
    const name = boundedString(requiredValue(s, "name"), "name", 256),
      description = optionalString(s, "description", 2048);
    const inclusion = parseInclusion(requiredValue(s, "inclusion"), access);
    if (inclusionIds.has(inclusion.inclusionId))
      throw new TypeError("Inclusion IDs must be unique within an event.");
    inclusionIds.add(inclusion.inclusionId);
    result.push(
      Object.freeze({
        benefitId,
        name,
        ...(description === undefined ? {} : { description }),
        inclusion,
      }),
    );
  }
  return Object.freeze(result);
}
