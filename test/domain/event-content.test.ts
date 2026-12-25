import { describe, expect, it } from "vitest";
import {
  parseEventContent,
  mergeEventContent,
} from "../../src/core/validation/event-content.js";
describe("event content", () => {
  it("validates organizers, hosts, sponsors, tags, images and social links as display records", () => {
    const content = parseEventContent({
      organizers: [
        {
          organizerId: "org-1",
          name: "Organizer",
          websiteUrl: "https://example.org",
        },
      ],
      hosts: [{ hostId: "host-1", name: "Host", role: "MC" }],
      sponsors: [
        { sponsorId: "sponsor-1", name: "Sponsor", sponsorshipLevel: "Gold" },
      ],
      tags: [{ tagId: "tag-1", value: "music" }],
      images: [{ type: "url", url: "https://example.org/poster.png" }],
      socialLinks: [
        { platform: "instagram", url: "https://instagram.com/example" },
      ],
    });
    expect(content.organizers).toHaveLength(1);
    expect(content.hosts).toHaveLength(1);
    expect(content.sponsors).toHaveLength(1);
    expect(content.tags).toHaveLength(1);
    expect(content.images).toHaveLength(1);
    expect(content.socialLinks).toHaveLength(1);
  });
  it("returns copied embedded image bytes", () => {
    const bytes = new Uint8Array([1, 2, 3]);
    const content = parseEventContent({
      images: [{ type: "binary", mediaType: "image/png", data: bytes }],
    });
    bytes[0] = 9;
    const image = content.images[0];
    expect(image?.type).toBe("binary");
    if (image?.type === "binary") expect(image.data[0]).toBe(1);
  });
  it("merges partial content updates and allows explicit clearing", () => {
    const initial = parseEventContent({
      hosts: [{ hostId: "h", name: "Host" }],
      tags: [{ tagId: "t", value: "music" }],
    });
    expect(mergeEventContent(initial, { tags: [] }).hosts).toHaveLength(1);
    expect(mergeEventContent(initial, { tags: [] }).tags).toHaveLength(0);
  });
  it("rejects secret or unsupported content properties and unsafe URLs", () => {
    expect(() => parseEventContent({ onlineJoinPassword: "secret" })).toThrow();
    expect(() =>
      parseEventContent({
        socialLinks: [{ platform: "x", url: "javascript:alert(1)" }],
      }),
    ).toThrow();
  });
});
