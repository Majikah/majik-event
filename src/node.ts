/**
 * Node.js-only entry point. Import this subpath explicitly; it is not
 * re-exported from the package root.
 */
export {
  EventRepositoryBusyError,
  NodeFileEventRepository,
} from "./adapters/node/file-event-repository.js";
export type { NodeFileEventRepositoryOptions } from "./adapters/node/file-event-repository.js";
