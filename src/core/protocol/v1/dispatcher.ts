import { EventProtocolDispatcher } from "../dispatcher.js";
import { InMemoryEventProtocolRegistry } from "../registry.js";
import { eventProtocolV1Handler } from "./handler.js";

/** Create a dispatcher with only the exact MAJIKEVENT V1 handler registered. */
export function createEventProtocolV1Dispatcher(): EventProtocolDispatcher {
  const registry = new InMemoryEventProtocolRegistry();
  registry.register(eventProtocolV1Handler);
  return new EventProtocolDispatcher(registry);
}
