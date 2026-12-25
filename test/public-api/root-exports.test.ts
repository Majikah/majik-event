import { describe, expect, expectTypeOf, it } from "vitest";
import * as PublicApi from "../../src/index.js";
import type {
  EventMetadata,
  EventMetadataCustomFields,
  EventPartySizeInput,
  EventTicketDraftInput,
  EventTicketIssueInput,
  EventTicketMetadata,
  PendingTicket,
  TicketProfileDraftInput,
  TicketMetadata,
  MajikEvent as MajikEventType,
  MajikEventCreateInput,
  MajikEventCreationResult,
  MajikEventSnapshot,
} from "../../src/index.js";

type CampaignMetadata = { readonly campaign: string };
type ExpectedEventTicketDraft = TicketProfileDraftInput<
  "event-entry",
  EventTicketMetadata<CampaignMetadata>
>;
type EventMetadataIsTicketCompatible =
  EventTicketMetadata<CampaignMetadata> extends TicketMetadata ? true : false;
type AcceptsPartySize = {
  readonly partySize: number;
} extends EventPartySizeInput
  ? true
  : false;
type AcceptsAdditionalGuests = {
  readonly additionalGuests: number;
} extends EventPartySizeInput
  ? true
  : false;
type AcceptsBothPartyInputs = {
  readonly partySize: number;
  readonly additionalGuests: number;
} extends EventPartySizeInput
  ? true
  : false;
type AcceptsNeitherPartyInput = {} extends EventPartySizeInput ? true : false;
type AuthorityStatusExtension = EventMetadata<{ readonly status: "cancelled" }>;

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
    expect(PublicApi.MajikEvent.toTicketMetadata).toBeTypeOf("function");
    expect(PublicApi.MajikEvent.fromTicketMetadata).toBeTypeOf("function");
    expect(PublicApi.MajikEvent.restore).toBeTypeOf("function");
    expect(PublicApi.MajikEvent.buildPayload).toBeTypeOf("function");
    expect(PublicApi.MajikEvent.createPayload).toBeTypeOf("function");
    expect(PublicApi.MajikEvent.parsePayload).toBeTypeOf("function");
    expect(PublicApi.MajikEvent.inspectPayload).toBeTypeOf("function");
    expect(PublicApi.MajikEvent.createTicketLifecycle).toBeTypeOf("function");
    expect(PublicApi.MajikEvent.createTicketVerifier).toBeTypeOf("function");
    expect(PublicApi.MajikEvent.createTicketAdmissionService).toBeTypeOf("function");
    expect(PublicApi.EVENT_PROTOCOL_FORMAT).toBe("MAJIKEVENT");
    expect(PublicApi.EVENT_PROTOCOL_V1.version).toBe(1);
    expect(PublicApi.EventRepositoryConflictError).toBeTypeOf("function");
    expect(PublicApi.EventTicketLifecycle).toBeTypeOf("function");
    expect(PublicApi.EventTicketVerifier).toBeTypeOf("function");
    expect(PublicApi.EventTicketAdmissionService).toBeTypeOf("function");
    expect(PublicApi.createEventTicketLifecycle).toBeTypeOf("function");
    expect(PublicApi.createEventTicketVerifier).toBeTypeOf("function");
    expect(PublicApi.createEventTicketAdmissionService).toBeTypeOf("function");
    expect(PublicApi.parseEventMetadata).toBeTypeOf("function");
    expect(PublicApi.eventMetadataToTicketMetadata).toBeTypeOf("function");
    expect(PublicApi.eventMetadataFromTicketMetadata).toBeTypeOf("function");
    expect("MajikEventManager" in PublicApi).toBe(false);
    expect("NodeFileEventRepository" in PublicApi).toBe(false);
    expect("EventRepositoryBusyError" in PublicApi).toBe(false);
    expect("createMajikEventShell" in PublicApi).toBe(false);
    expect("MajikEventInternalState" in PublicApi).toBe(false);
    expect("parseMajikEventSnapshot" in PublicApi).toBe(false);
  });

  it("preserves caller metadata generics through aggregate and snapshot contracts", () => {
    expect(customMetadata.campaign).toBe("winter-release");
    expect(createInput.metadataExtensions?.campaign).toBe("winter-release");
    expectTypeOf<
      MajikEventType<CampaignMetadata>["metadataExtensions"]
    >().toEqualTypeOf<Readonly<CampaignMetadata>>();
    expectTypeOf<
      MajikEventSnapshot<CampaignMetadata>["metadataExtensions"]
    >().toEqualTypeOf<Readonly<CampaignMetadata>>();
    expectTypeOf<
      MajikEventCreateInput<CampaignMetadata>["metadataExtensions"]
    >().toEqualTypeOf<
      EventMetadataCustomFields<CampaignMetadata> | undefined
    >();
  });

  it("keeps ticket draft and factory result types caller-specific", () => {
    expectTypeOf<EventTicketIssueInput<CampaignMetadata>>().not.toBeAny();
    expectTypeOf<EventTicketDraftInput<CampaignMetadata>>().not.toBeAny();
    expectTypeOf<EventTicketMetadata<CampaignMetadata>>().not.toBeAny();
    expectTypeOf<EventMetadataIsTicketCompatible>().toEqualTypeOf<true>();
    expectTypeOf<
      EventTicketDraftInput<CampaignMetadata>
    >().toEqualTypeOf<ExpectedEventTicketDraft>();
    expectTypeOf<
      ReturnType<MajikEventType<CampaignMetadata>["toTicketDraftInput"]>
    >().toEqualTypeOf<ExpectedEventTicketDraft>();
    expectTypeOf<
      ReturnType<MajikEventType<CampaignMetadata>["issueTicket"]>
    >().toEqualTypeOf<Promise<PendingTicket>>();
    expectTypeOf<AcceptsPartySize>().toEqualTypeOf<true>();
    expectTypeOf<AcceptsAdditionalGuests>().toEqualTypeOf<true>();
    expectTypeOf<AcceptsBothPartyInputs>().toEqualTypeOf<false>();
    expectTypeOf<AcceptsNeitherPartyInput>().toEqualTypeOf<false>();
    expectTypeOf<AuthorityStatusExtension>().toBeNever();
    expectTypeOf<MajikEventCreationResult<CampaignMetadata>>().not.toBeAny();
  });
});
