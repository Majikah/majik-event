export { eventProtocolV1Handler } from "./handler.js";
export {
  parseEventProtocolV1Document,
  parseSafeMajikKeyJSON,
  readEventProtocolDescriptor,
  serializeEventProtocolV1,
} from "./serialization.js";
export type { EventProtocolV1Document } from "./snapshot.js";
export { createEventProtocolV1Dispatcher } from "./dispatcher.js";
export { parseMajikEventSnapshot } from "./state-parser.js";
