import {describe,expect,it} from "vitest";
import {MajikMoney} from "@thezelijah/majik-money";
import {
  eventMetadataFromTicketMetadata,
  eventMetadataToTicketMetadata,
  parseEventMetadata,
} from "../../src/core/domain/metadata/index.js";
import {parseEventMetadataExtensions} from "../../src/core/domain/metadata/event-metadata-parser.js";

describe("EventMetadata",()=>{
  it("requires only a display name so unscheduled drafts remain representable",()=>{
    const metadata=parseEventMetadata({name:"Unscheduled draft"});
    expect(metadata.name).toBe("Unscheduled draft");
    expect(metadata.startsAt).toBeUndefined();
    expect(Object.isFrozen(metadata)).toBe(true);
    expect(()=>eventMetadataToTicketMetadata(metadata)).toThrow(/requires startsAt/);
  });

  it("validates and normalizes the optional display fields",()=>{
    const metadata=parseEventMetadata({
      name:"Community Festival",
      category:"festival",
      startsAt:"2027-06-01T02:00:00.000Z",
      endsAt:"2027-06-01T10:00:00.000Z",
      timeZone:"Asia/Manila",
      color:"#aabbcc",
      venue:{name:"City Hall",city:"Manila",country:"Philippines",countryCode:"PH"},
      image:{type:"url",url:"https://example.org/event.png"},
      displayReference:"Main stage",
      websiteUrl:"https://example.org",
      description:"A public festival",
      organizer:{name:"Community Org",websiteUrl:"https://example.org/organizer"},
    });
    expect(metadata).toMatchObject({
      name:"Community Festival",
      category:"festival",
      startsAt:"2027-06-01T02:00:00.000Z",
      color:"#AABBCC",
      venue:{name:"City Hall",city:"Manila",country:"Philippines",countryCode:"PH"},
      organizer:{name:"Community Org"},
    });
    expect(Object.isFrozen(metadata.venue)).toBe(true);
    expect(()=>parseEventMetadata({name:"Event",startsAt:"2027-06-01T10:00:00+08:00"})).toThrow();
    expect(()=>parseEventMetadata({name:"Event",endsAt:"2027-06-01T10:00:00.000Z"})).not.toThrow();
    expect(()=>parseEventMetadata({
      name:"Event",
      startsAt:"2027-06-01T10:00:00.000Z",
      endsAt:"2027-06-01T09:00:00.000Z",
    })).toThrow(/later than startsAt/);
    expect(()=>parseEventMetadata({name:"Event",timeZone:"Not/AZone"})).toThrow();
    expect(()=>parseEventMetadata({name:"Event",websiteUrl:"javascript:alert(1)"})).toThrow();
  });

  it("preserves validated custom fields through detached TicketMetadata conversions",()=>{
    type CustomFields={readonly track:string;readonly doorsOpen:boolean;readonly lineup:readonly string[]};
    const extensionParser=(fields:Readonly<Record<string,unknown>>):CustomFields=>{
      if(typeof fields.track!=="string"||typeof fields.doorsOpen!=="boolean"||!Array.isArray(fields.lineup)) {
        throw new TypeError("Invalid festival metadata extension.");
      }
      return {track:fields.track,doorsOpen:fields.doorsOpen,lineup:fields.lineup as readonly string[]};
    };
    const metadata=parseEventMetadata<CustomFields>({
      name:"Festival",
      startsAt:"2027-06-01T02:00:00.000Z",
      track:"Main",
      doorsOpen:true,
      lineup:["Artist A","Artist B"],
    },extensionParser);
    const ticketMetadata=eventMetadataToTicketMetadata(metadata);
    const restored=eventMetadataFromTicketMetadata<CustomFields>(ticketMetadata,extensionParser);
    expect(restored).toMatchObject({track:"Main",doorsOpen:true,lineup:["Artist A","Artist B"]});
    expect(restored.lineup).not.toBe(metadata.lineup);
    expect(Object.isFrozen(restored.lineup)).toBe(true);
  });

  it("preserves the MajikMoney value contract for the built-in price field",()=>{
    const price=MajikMoney.fromMajor(1234.56,"PHP");
    const metadata=parseEventMetadata({name:"Paid Festival",startsAt:"2027-06-01T02:00:00.000Z",price});
    expect(metadata.price).toBeInstanceOf(MajikMoney);
    expect(metadata.price?.toJSON()).toMatchObject({amount:"123456",currency:"PHP",__type:"MajikMoney"});
    expect(metadata.price).not.toBe(price);
    expect(()=>parseEventMetadata({name:"Paid Festival",metadataRefreshUrl:"https://example.org/metadata"})).toThrow(/reserved by MajikTicket/);
  });

  it("rejects reserved keys, secret-bearing keys, unsafe objects and cycles in extensions",()=>{
    expect(()=>parseEventMetadataExtensions({name:"shadow"})).toThrow(/shadow a built-in/);
    expect(()=>parseEventMetadataExtensions({clientSecret:"do-not-store"})).toThrow(/secret/);
    const accessor=Object.defineProperty({name:"Safe"}, "extension", {
      enumerable:true,
      get(){throw new Error("getter must not run");},
    });
    expect(()=>parseEventMetadata(accessor)).toThrow();
    const cyclic:Record<string,unknown>={};
    cyclic.self=cyclic;
    expect(()=>parseEventMetadata({name:"Event",custom:cyclic})).toThrow(/cycles/);
    expect(()=>parseEventMetadata({name:"Event",price:{amount:"10",currency:"PHP"}})).toThrow(/MajikMoney/);
    expect(()=>parseEventMetadata({name:"Event",image:{type:"base64",mediaType:"image/png",data:"AB=="}})).toThrow(/canonical Base64 padding bits/);
    expect(()=>parseEventMetadataExtensions({ratio:1.5})).toThrow(/safe integer/);
  });

  it("returns a detached snapshot that cannot be changed through source records",()=>{
    type CustomFields={readonly custom:{readonly tags:readonly string[]}};
    const source={name:"Event",custom:{tags:["one","two"]}};
    const parsed=parseEventMetadata<CustomFields>(source);
    source.custom.tags.push("three");
    expect(parsed.custom).toEqual({tags:["one","two"]});
    expect(Object.isFrozen(parsed.custom)).toBe(true);
    expect(Object.isFrozen(parsed.custom.tags)).toBe(true);
  });
  it("rejects authority-bearing fields and secret-bearing reference property names", () => {
    for (const key of [
      "status",
      "state",
      "lifecycle",
      "admission",
      "access",
      "payment",
      "paymentStatus",
      "ownership",
      "owner",
      "cancellation",
      "cancelled",
      "scheduleRevision",
      "onlineAccess",
      "joinUrl",
      "meetingUrl",
      "streamUrl",
    ]) {
      expect(() => parseEventMetadata({
        name: "Display-only Event",
        [key]: "must not authorize anything",
      })).toThrow(/authority-bearing|display-only/i);
    }

    expect(() => parseEventMetadataExtensions({
      accessTokenId: "not-a-token",
    })).toThrow(/secret or reusable credentials/i);
    expect(() => parseEventMetadataExtensions({
      privateKeyRef: "not-a-key",
    })).toThrow(/secret or reusable credentials/i);
  });
});
