import {parseAuthorityId,parseAuthorityKeyId,parseEventId,parseSignerId} from "@majikah/majik-ticket";
import type {EventAuthority} from "../../src/core/domain/authority/event-authority.js";
import type {EventAuthoritySnapshot} from "../../src/core/domain/authority/event-authority-snapshot.js";
import type {EventAuthorityIdentity} from "../../src/core/domain/authority/event-authority-identity.js";
import {createInitialEventLifecycle} from "../../src/core/services/event-lifecycle-service.js";
import {createMajikEventShell,type MajikEventInternalState} from "../../src/core/domain/event/majik-event.js";

const authorityId=parseAuthorityId("event-test-authority");
const authorityKeyId=parseAuthorityKeyId("event-test-key");
const signerId=parseSignerId("event-test-signer");
const fingerprint="AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=" as EventAuthorityIdentity["keyFingerprint"];
const identity:EventAuthorityIdentity={
 authorityId,signerId,authorityKeyId,keyFingerprint:fingerprint,
 signer:{signerId,role:"authority",keyId:authorityKeyId,publicKeyFingerprint:fingerprint,algorithmCapabilities:[],verificationKeys:[],principalId:authorityId},
 publicIdentity:{authorityId,keyId:authorityKeyId,publicKeyFingerprint:fingerprint,publicKey:new Uint8Array(32),algorithmCapabilities:[]},
};
export const testEventAuthority:EventAuthority={
 authorityId,identity,state:{lockState:"unlocked",activeAuthorityKeyId:authorityKeyId,rotationRevision:0,authorityContext:{authorityId,profile:{id:"event-entry",version:1},revision:1}},
 signerRoster:undefined,issuerDelegations:[],
 lock(){},async unlock(){},createTicketSigningProvider(){throw new Error("Not configured in fixture.");},
 async createBootstrap(){throw new Error("Not configured in fixture.");},
 async delegateIssuer(){throw new Error("Not configured in fixture.");},async revokeIssuer(){throw new Error("Not configured in fixture.");},
 async rotateKey(){throw new Error("Not configured in fixture.");},async publishContext(){throw new Error("Not configured in fixture.");},
 assertContextCurrent(){},assertIssuerDelegated(){},
 toSnapshot():EventAuthoritySnapshot{return Object.freeze({identity,rotationRevision:0});},
 toPersistenceKeyJSON(){throw new Error("Not configured in fixture.");}
};
export function createTestEvent(overrides:Partial<Omit<MajikEventInternalState,"eventId"|"authorityId"|"details"|"lifecycle">> & {readonly details?:MajikEventInternalState["details"];readonly lifecycle?:MajikEventInternalState["lifecycle"];readonly authority?:EventAuthority}={}){
 const state:MajikEventInternalState={
  eventId:parseEventId("123e4567-e89b-42d3-a456-426614174000"),authorityId,
  lifecycle:overrides.lifecycle??createInitialEventLifecycle(),
  details:overrides.details??{name:"Test event"},
  ...(overrides.category===undefined?{}:{category:overrides.category}),
  ...(overrides.visibility===undefined?{}:{visibility:overrides.visibility}),
  ...(overrides.schedule===undefined?{}:{schedule:overrides.schedule}),
  ...(overrides.venue===undefined?{}:{venue:overrides.venue}),
  ...(overrides.seating===undefined?{}:{seating:overrides.seating}),
  ...(overrides.admission===undefined?{}:{admission:overrides.admission}),
  ...(overrides.benefits===undefined?{}:{benefits:overrides.benefits}),
  ...(overrides.content===undefined?{}:{content:overrides.content}),
 };
 return createMajikEventShell(state,overrides.authority??testEventAuthority);
}
