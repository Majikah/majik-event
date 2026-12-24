import { describe, expect, it } from "vitest";
import {
  EVENT_PROTOCOL_V1,
  type EventProtocolHandler
} from "../../src/core/protocol/types.js";
import {
  InvalidEventProtocolError,
  UnsupportedEventProtocolVersionError
} from "../../src/core/protocol/errors.js";
import { EventProtocolDispatcher } from "../../src/core/protocol/dispatcher.js";
import { InMemoryEventProtocolRegistry } from "../../src/core/protocol/registry.js";

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

const testHandler: EventProtocolHandler<string> = {
  descriptor: EVENT_PROTOCOL_V1,
  async parse(input) {
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    return textDecoder.decode(bytes);
  },
  async serialize(snapshot) {
    return textEncoder.encode(snapshot);
  }
};

function createDispatcher(): EventProtocolDispatcher {
  const registry = new InMemoryEventProtocolRegistry();
  registry.register(testHandler);
  return new EventProtocolDispatcher(registry);
}

describe("EventProtocolDispatcher", () => {
  it("registers and parses the exact MAJIKEVENT V1 descriptor", async () => {
    const dispatcher = createDispatcher();
    const descriptor = { format: "MAJIKEVENT", version: 1 } as const;

    await expect(dispatcher.parse(descriptor, textEncoder.encode("event-v1"))).resolves.toEqual({
      descriptor: EVENT_PROTOCOL_V1,
      snapshot: "event-v1"
    });
  });

  it("serializes through the handler registered for the exact descriptor", async () => {
    const dispatcher = createDispatcher();

    const result = await dispatcher.serialize(EVENT_PROTOCOL_V1, "event-v1");

    expect(result).toEqual(textEncoder.encode("event-v1"));
  });

  it("rejects an unsupported format instead of treating it as MajikEvent", async () => {
    const dispatcher = createDispatcher();

    await expect(
      dispatcher.parse({ format: "MJKTIX", version: 1 }, textEncoder.encode("ticket"))
    ).rejects.toBeInstanceOf(InvalidEventProtocolError);
  });

  it("rejects an unknown MajikEvent version without falling back to V1", async () => {
    const dispatcher = createDispatcher();

    await expect(
      dispatcher.parse({ format: "MAJIKEVENT", version: 2 }, textEncoder.encode("future"))
    ).rejects.toBeInstanceOf(UnsupportedEventProtocolVersionError);
  });

  it.each([
    null,
    undefined,
    "MAJIKEVENT",
    {},
    { format: "MAJIKEVENT" },
    { version: 1 },
    { format: "MAJIKEVENT", version: 0 },
    { format: "MAJIKEVENT", version: -1 },
    { format: "MAJIKEVENT", version: 1.5 },
    { format: "MAJIKEVENT", version: Number.NaN },
    { format: "MAJIKEVENT", version: Number.POSITIVE_INFINITY },
    { format: "MAJIKEVENT", version: 1, extra: true }
  ])("rejects malformed protocol descriptors: %j", async (descriptor) => {
    const dispatcher = createDispatcher();

    await expect(
      dispatcher.parse(descriptor, textEncoder.encode("event"))
    ).rejects.toBeInstanceOf(InvalidEventProtocolError);
  });

  it("rejects descriptors whose required fields are not enumerable", async () => {
    const dispatcher = createDispatcher();
    const descriptor = Object.defineProperties({}, {
      format: { value: "MAJIKEVENT", enumerable: false },
      version: { value: 1, enumerable: true }
    });

    await expect(
      dispatcher.parse(descriptor, textEncoder.encode("event"))
    ).rejects.toBeInstanceOf(InvalidEventProtocolError);
  });

  it("rejects accessor-backed descriptors without invoking their getters", async () => {
    const dispatcher = createDispatcher();
    let getterCalled = false;
    const descriptor = Object.defineProperties({}, {
      format: {
        enumerable: true,
        get() {
          getterCalled = true;
          return "MAJIKEVENT";
        }
      },
      version: {
        enumerable: true,
        value: 1
      }
    });

    await expect(
      dispatcher.parse(descriptor, textEncoder.encode("event"))
    ).rejects.toBeInstanceOf(InvalidEventProtocolError);
    expect(getterCalled).toBe(false);
  });

  it("rejects duplicate registration for the same format and version", () => {
    const registry = new InMemoryEventProtocolRegistry();

    registry.register(testHandler);

    expect(() => registry.register(testHandler)).toThrow(InvalidEventProtocolError);
  });
});
