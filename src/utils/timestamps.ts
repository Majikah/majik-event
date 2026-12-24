export function isSafeUnixTimestamp(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0
  );
}

export function toIsoTimestamp(epochMilliseconds: number): string {
  if (!Number.isFinite(epochMilliseconds)) {
    throw new RangeError("Timestamp must be a finite number of milliseconds.");
  }

  const date = new Date(epochMilliseconds);
  if (!Number.isFinite(date.getTime())) {
    throw new RangeError("Timestamp is outside the supported Date range.");
  }

  return date.toISOString();
}

export function parseIsoTimestamp(value: unknown): number | null {
  if (typeof value !== "string" || value.length === 0) {
    return null;
  }

  const epochMilliseconds = Date.parse(value);
  return Number.isFinite(epochMilliseconds) ? epochMilliseconds : null;
}
