import { describe, expect, expectTypeOf, it } from "vitest";
import * as PublicApi from "../../src/index.js";
import type {
  EventMetadata,
  EventMetadataCustomFields,
  EventTicketDraftInput,
  EventTicketIssueInput,
  MajikEvent as MajikEventType,
  MajikEventCreateInput,
  MajikEventCreationResult,
  MajikEventSnapshot,
} from "../../src/index.js";

type CampaignMetadata = { readonly campaign: string };

const customMetadata: EventMetadata<CampaignMetadata> = {
  name: "Typed public API event",
  campaign: "winter-release",
};
const createInput: MajikEventCreateInput<CampaignMetadata> = {
  keySource: {
    kind: "generate",
    vaultPassphrase: "example-only-do-not-use-in-production",
  },
  details: { name: "Typed public API event" },
  metadataExtensions: { campaign: "winter-release" },
};

describe("MajikEvent package root", () => {
  it("exports stable factories and portable protocol/repository contracts", () => {
    expect(PublicApi.createEvent).toBe(PublicApi.createMajikEvent);
    expect(PublicApi.MajikEvent.create).toBeTypeOf("function");
    expect(PublicApi.EVENT_PROTOCOL_FORMAT).toBe("MAJIKEVENT");
    expect(PublicApi.EVENT_PROTOCOL_V1.version).toBe(1);
    expect(PublicApi.EventRepositoryConflictError).toBeTypeOf("function");
    expect(PublicApi.EventTicketLifecycle).toBeTypeOf("function");
    expect(PublicApi.EventTicketVerifier).toBeTypeOf("function");
    expect(PublicApi.EventTicketAdmissionService).toBeTypeOf("function");
    expect(PublicApi.createEventTicketLifecycle).toBeTypeOf("function");
    expect(PublicApi.createEventTicketVerifier).toBeTypeOf("function");
    expect(PublicApi.createEventTicketAdmissionService).toBeTypeOf("function");
    expect("NodeFileEventRepository" in PublicApi).toBe(false);
    expect("EventRepositoryBusyError" in PublicApi).toBe(false);
    expect("createMajikEventShell" in PublicApi).toBe(false);
    expect("MajikEventInternalState" in PublicApi).toBe(false);
    expect("parseMajikEventSnapshot" in PublicApi).toBe(false);
  });

  it("preserves caller metadata generics through aggregate and snapshot contracts", () => {
    expect(customMetadata.campaign).toBe("winter-release");
    expect(createInput.metadataExtensions?.campaign).toBe("winter-release");
    expectTypeOf<MajikEventType<CampaignMetadata>["metadataExtensions"]>()
      .toEqualTypeOf<Readonly<CampaignMetadata>>();
    expectTypeOf<MajikEventSnapshot<CampaignMetadata>["metadataExtensions"]>()
      .toEqualTypeOf<Readonly<CampaignMetadata>>();
    expectTypeOf<MajikEventCreateInput<CampaignMetadata>["metadataExtensions"]>()
      .toEqualTypeOf<EventMetadataCustomFields<CampaignMetadata> | undefined>();
  });

  it("keeps ticket draft and factory result types caller-specific", () => {
    expectTypeOf<EventTicketIssueInput<CampaignMetadata>>().not.toBeAny();
    expectTypeOf<EventTicketDraftInput<CampaignMetadata>>().not.toBeAny();
    expectTypeOf<MajikEventCreationResult<CampaignMetadata>>().not.toBeAny();
  });
});
