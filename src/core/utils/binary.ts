/** Binary payload inputs accepted by protocol and adapter parsing APIs. */
export function isBinaryInput(
  value: unknown,
): value is Uint8Array | ArrayBuffer {
  return value instanceof Uint8Array || value instanceof ArrayBuffer;
}

/** Compare byte arrays without returning early when a differing byte is found. */
export function areBytesEqual(left: Uint8Array, right: Uint8Array): boolean {
  if (left.byteLength !== right.byteLength) return false;
  let difference = 0;
  for (let index = 0; index < left.byteLength; index += 1) {
    difference |= left[index]! ^ right[index]!;
  }
  return difference === 0;
}

/** Return a fresh byte array for either supported binary payload shape. */
export function copyBytes(value: Uint8Array | ArrayBuffer): Uint8Array {
  return value instanceof Uint8Array
    ? value.slice()
    : new Uint8Array(value.slice(0));
}
