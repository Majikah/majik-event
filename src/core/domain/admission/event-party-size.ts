/** Validated input shape for event party size operations in MajikEvent. */
export type EventPartySizeInput =
  | { readonly partySize: number; readonly additionalGuests?: never }
  | { readonly additionalGuests: number; readonly partySize?: never };
/** Total party size includes the primary attendee. */
export function normalizeEventPartySize(input: EventPartySizeInput): number {
  if (
    typeof input !== "object" ||
    input === null ||
    Array.isArray(input) ||
    Object.getPrototypeOf(input) !== Object.prototype
  )
    throw new TypeError("Party size input must be a plain object.");
  const keys = Reflect.ownKeys(input);
  if (
    keys.length !== 1 ||
    keys.some((key) => key !== "partySize" && key !== "additionalGuests")
  )
    throw new TypeError("Supply exactly one of partySize or additionalGuests.");
  for (const key of keys) {
    const d = Object.getOwnPropertyDescriptor(input, key);
    if (!d || !("value" in d) || !d.enumerable)
      throw new TypeError(
        "Party size fields must be own enumerable data properties.",
      );
  }
  const hasTotal = keys[0] === "partySize";
  const value = hasTotal ? input.partySize : input.additionalGuests;
  if (!Number.isSafeInteger(value) || (value as number) < (hasTotal ? 1 : 0))
    throw new RangeError(
      hasTotal
        ? "partySize must be a positive safe integer."
        : "additionalGuests must be a non-negative safe integer.",
    );
  const total = hasTotal ? (value as number) : (value as number) + 1;
  if (!Number.isSafeInteger(total) || total > 10000)
    throw new RangeError(
      "Normalized partySize must not exceed MajikTicket's V1 limit of 10000.",
    );
  return total;
}
