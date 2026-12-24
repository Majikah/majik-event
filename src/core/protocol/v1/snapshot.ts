import type { MajikKeyJSON } from "@majikah/majik-key";
import type { EventProtocolDescriptor } from "../types.js";
import type { MajikEventSnapshot } from "../../domain/event/event-snapshot.js";

/** Full persisted envelope. The encrypted key is separate from the key-free snapshot. */
export interface EventProtocolV1Document<
  TCustom extends
    import("../../domain/metadata/event-metadata.js").EventMetadataExtension =
    Record<never, never>,
> {
  readonly descriptor: EventProtocolDescriptor;
  readonly snapshot: MajikEventSnapshot<TCustom>;
  readonly key: MajikKeyJSON;
}
