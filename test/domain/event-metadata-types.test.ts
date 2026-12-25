import { describe, expect, it } from "vitest";
import type { TicketMetadataValue } from "@majikah/majik-ticket";
import type {
  EventMetadata,
  EventMetadataCustomFields,
  EventTicketMetadata,
} from "../../src/core/domain/metadata/event-metadata.js";

type FestivalFields = {
  readonly stage: string;
  readonly familyFriendly: boolean;
  readonly tags: readonly string[];
};

const metadata: EventMetadata<FestivalFields> = {
  name: "Typed Festival",
  organizer: {
    name: "Majikah",
    websiteUrl: "https://majikah.solutions",
  },
  stage: "Main",
  familyFriendly: true,
  tags: ["music", "community"],
};
const ticketMetadata: EventTicketMetadata<FestivalFields> = metadata;
const extension: EventMetadataCustomFields<FestivalFields> = {
  stage: "Main",
  familyFriendly: true,
  tags: ["music"],
};
const ticketValue: TicketMetadataValue = extension.tags;

describe("EventMetadata type contract", () => {
  it("keeps custom metadata fields typed through the TicketMetadata projection", () => {
    expect(ticketMetadata.stage).toBe("Main");
    expect(ticketMetadata.organizer?.name).toBe("Majikah");
    expect(extension.familyFriendly).toBe(true);
    expect(ticketValue).toEqual(["music"]);
  });

  it("rejects custom fields that shadow reserved built-in fields at compile time", () => {
    // @ts-expect-error name is reserved and cannot be an extension field.
    const collision: EventMetadata<{ readonly name: string }> = {
      name: "Collision",
    };
    expect(collision).toBeDefined();
  });
});
