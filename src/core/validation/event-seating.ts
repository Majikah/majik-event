import type {
  EventSeat,
  EventSeatAssignment,
  EventSeatingPlan,
} from "../domain/seating/index.js";
import {
  assertAllowedKeys,
  boundedString,
  optionalString,
  optionalValue,
  positiveInteger,
  requireDataObject,
  requiredValue,
} from "./event-domain-common.js";
export function parseEventSeatingPlan(
  value: unknown,
  revision = 1,
): EventSeatingPlan {
  const s = requireDataObject(value, "Event seating plan");
  assertAllowedKeys(s, ["mode", "seats"], "Event seating plan");
  const mode = requiredValue(s, "mode");
  if (mode !== "reserved" && mode !== "general-admission" && mode !== "mixed")
    throw new TypeError(
      "Seating mode must be reserved, general-admission, or mixed.",
    );
  const seatValue = optionalValue(s, "seats"),
    raw = seatValue === undefined ? [] : seatValue;
  if (!Array.isArray(raw) || raw.length > 10000)
    throw new TypeError("Seating plan must contain at most 10000 seats.");
  if (mode === "reserved" && raw.length === 0)
    throw new TypeError("Reserved seating requires at least one seat.");
  if (mode === "general-admission" && raw.length > 0)
    throw new TypeError(
      "General-admission seating cannot contain reserved seat definitions.",
    );
  if (mode === "mixed" && raw.length === 0)
    throw new TypeError(
      "Mixed seating requires reserved seats as well as general admission.",
    );
  const seats: EventSeat[] = [];
  const ids = new Set<string>();
  for (const item of raw) {
    const x = requireDataObject(item, "Event seat");
    assertAllowedKeys(
      x,
      ["seatId", "label", "section", "row", "gateId"],
      "Event seat",
    );
    const seatId = boundedString(requiredValue(x, "seatId"), "seatId", 128),
      label = boundedString(requiredValue(x, "label"), "label", 128);
    if (ids.has(seatId)) throw new TypeError("Seat IDs must be unique.");
    ids.add(seatId);
    const section = optionalString(x, "section", 128),
      row = optionalString(x, "row", 64),
      gateId = optionalString(x, "gateId", 128);
    seats.push(
      Object.freeze({
        seatId,
        label,
        ...(section === undefined ? {} : { section }),
        ...(row === undefined ? {} : { row }),
        ...(gateId === undefined ? {} : { gateId }),
      }),
    );
  }
  return Object.freeze({
    mode,
    seats: Object.freeze(seats),
    revision: positiveInteger(revision, "seating revision"),
  });
}
export function validateSeatAssignments(
  value: unknown,
  plan: EventSeatingPlan,
  partySize: number,
): readonly EventSeatAssignment[] {
  if (
    !Array.isArray(value) ||
    value.length !== partySize ||
    value.length > 10000
  )
    throw new TypeError(
      "Seat assignment count must equal the total partySize.",
    );
  if (plan.mode === "general-admission")
    throw new TypeError(
      "General-admission events do not accept reserved seat assignments.",
    );
  const known = new Map(plan.seats.map((seat) => [seat.seatId, seat])),
    seen = new Set<string>(),
    result: EventSeatAssignment[] = [];
  for (const item of value) {
    const x = requireDataObject(item, "Seat assignment");
    assertAllowedKeys(x, ["seatId", "label"], "Seat assignment");
    const seatId = boundedString(requiredValue(x, "seatId"), "seatId", 128);
    if (seen.has(seatId))
      throw new TypeError("Seat assignments must be unique.");
    seen.add(seatId);
    const seat = known.get(seatId);
    if (!seat)
      throw new TypeError(
        "Seat assignment references a seat outside the event seating plan.",
      );
    const label = optionalString(x, "label", 128);
    if (label !== undefined && label !== seat.label)
      throw new TypeError(
        "Seat assignment label must match its stable seat reference.",
      );
    result.push(Object.freeze({ seatId, label: seat.label }));
  }
  return Object.freeze(result);
}
