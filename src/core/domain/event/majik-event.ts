import {parseAuthorityId,parseEventId} from "@majikah/majik-ticket";
import type {AuthorityId,EventId} from "@majikah/majik-ticket";
import type {EventAuthority} from "../authority/event-authority.js";
import type {EventLifecycle} from "./event-lifecycle.js";
import type {EventLifecycleTransitionInput,EventLifecycleTransitionRecord} from "./event-lifecycle-transition.js";
import type {EventDetails,EventDetailsUpdate} from "./event-details.js";
import type {EventCategory} from "./event-category.js";
import type {EventVisibility} from "./event-visibility.js";
import type {EventSchedule} from "../schedule/event-schedule.js";
import type {EventScheduleAmendmentInput,EventScheduleAmendmentResult} from "../schedule/schedule-amendment.js";
import type {EventVenue,EventVenueInput} from "../venue/event-venue.js";
import type {EventSeatingPlan} from "../seating/event-seating-plan.js";
import type {EventAdmission} from "../admission/event-admission.js";
import type {EventAdmissionAmendmentInput} from "../admission/event-admission-amendment.js";
import type {EventBenefit} from "../benefits/event-benefit.js";
import type {EventContent,EventContentInput,EventContentUpdate} from "../content/event-content.js";
import type {EventCapability} from "./event-capabilities.js";
import {parseEventDetails,updateEventDetails,parseEventCategory,parseEventVisibility} from "../../validation/event-details.js";
import {parseEventVenue,nextEventVenue} from "../../validation/event-venue.js";
import {parseEventSeatingPlan} from "../../validation/event-seating.js";
import {parseEventAdmission,assertEventAdmissionCompatible} from "../../validation/event-admission.js";
import {parseEventBenefits} from "../../validation/event-benefits.js";
import {parseEventContent,mergeEventContent} from "../../validation/event-content.js";
import {parseEventAdmissionAmendmentInput} from "../../validation/event-admission-amendment.js";
import {parseEventScheduleAmendmentInput} from "../../validation/event-schedule.js";
import {createEventSchedule,amendEventSchedule} from "../../services/event-schedule-service.js";
import {validateEventAdmission} from "../../services/event-admission-service.js";
import {deriveEventCapabilities} from "./event-capabilities.js";
import {assertEventCanIssueTicket,transitionEventLifecycle} from "../../services/event-lifecycle-service.js";
/** @internal */
export interface MajikEventInternalState<TCustom extends object=Record<never,never>>{
 readonly eventId:EventId;readonly authorityId:AuthorityId;readonly lifecycle:EventLifecycle;readonly details:EventDetails;
 readonly category?:EventCategory;readonly visibility?:EventVisibility;readonly schedule?:EventSchedule;readonly venue?:EventVenue;
 readonly seating?:EventSeatingPlan;readonly admission?:EventAdmission;readonly benefits?:readonly EventBenefit[];readonly content?:EventContentInput;readonly metadataExtensions?:TCustom;
}
/** One event occurrence with composable schedule, venue, admission and content capabilities. */
export class MajikEvent<TCustom extends object=Record<never,never>>{
 readonly #eventId:EventId;readonly #authorityId:AuthorityId;readonly #authority:EventAuthority;
 #lifecycle:EventLifecycle;#details:EventDetails;#category:EventCategory;#visibility:EventVisibility;
 #schedule:EventSchedule|undefined;#venue:EventVenue|undefined;#seating:EventSeatingPlan|undefined;#admission:EventAdmission;
 #benefits:readonly EventBenefit[];#content:EventContent;
 private constructor(state:MajikEventInternalState<TCustom>,authority:EventAuthority){
  this.#eventId=parseEventId(state.eventId);this.#authorityId=parseAuthorityId(state.authorityId);
  if(authority.authorityId!==this.#authorityId)throw new TypeError("EventAuthority authorityId must match the event aggregate.");
  this.#authority=authority;this.#lifecycle=cloneLifecycle(state.lifecycle);this.#details=parseEventDetails(state.details);
  this.#category=parseEventCategory(state.category??"other");this.#visibility=parseEventVisibility(state.visibility??"public");
  this.#schedule=state.schedule===undefined?undefined:cloneSchedule(state.schedule);this.#venue=state.venue===undefined?undefined:cloneVenue(state.venue);
  this.#seating=state.seating===undefined?undefined:cloneSeating(state.seating);this.#admission=parseEventAdmission(state.admission??{});
  this.#benefits=parseEventBenefits(state.benefits??[],this.#admission.access);this.#content=parseEventContent(state.content??{});
  assertEventAdmissionCompatible(this.#admission,{...(this.#schedule===undefined?{}:{schedule:this.#schedule}),...(this.#seating===undefined?{}:{seating:this.#seating})});Object.freeze(this);
 }
 get eventId():EventId{return this.#eventId;}get authorityId():AuthorityId{return this.#authorityId;}get authority():EventAuthority{return this.#authority;}
 get status(){return this.#lifecycle.status;}get lifecycle():Readonly<EventLifecycle>{return cloneLifecycle(this.#lifecycle);}
 get details():Readonly<EventDetails>{return this.#details;}get category():EventCategory{return this.#category;}get visibility():EventVisibility{return this.#visibility;}
 get schedule():Readonly<EventSchedule>|undefined{return this.#schedule===undefined?undefined:cloneSchedule(this.#schedule);}
 get venue():Readonly<EventVenue>|undefined{return this.#venue===undefined?undefined:cloneVenue(this.#venue);}
 get seating():Readonly<EventSeatingPlan>|undefined{return this.#seating===undefined?undefined:cloneSeating(this.#seating);}
 get admission():Readonly<EventAdmission>{return cloneAdmission(this.#admission);}
 get benefits():readonly EventBenefit[]{return parseEventBenefits(this.#benefits,this.#admission.access);}
 get content():Readonly<EventContent>{return parseEventContent(this.#content);}
 get capabilities():readonly EventCapability[]{return deriveEventCapabilities({...(this.#schedule===undefined?{}:{schedule:this.#schedule}),...(this.#seating===undefined?{}:{seating:this.#seating}),admission:this.#admission,benefits:this.#benefits});}
 /** @internal Task 4's public factory calls this only with validated state. */
 static fromValidatedState<TCustom extends object>(state:MajikEventInternalState<TCustom>,authority:EventAuthority):MajikEvent<TCustom>{return new MajikEvent(state,authority);}
 updateDetails(input:EventDetailsUpdate):Readonly<EventDetails>{this.#details=updateEventDetails(this.#details,input);return this.#details;}
 updateContent(input:EventContentUpdate):Readonly<EventContent>{this.#content=mergeEventContent(this.#content,input);return this.content;}
 transitionLifecycle(input:EventLifecycleTransitionInput):EventLifecycleTransitionRecord{const result=transitionEventLifecycle(this.#lifecycle,input);this.#lifecycle=result.lifecycle;return result.transition;}
 /** @internal Backward-compatible lifecycle transition name from Task 2. */
 applyLifecycleTransition(input:EventLifecycleTransitionInput):EventLifecycleTransitionRecord{return this.transitionLifecycle(input);}
 amendSchedule(input:EventScheduleAmendmentInput):EventScheduleAmendmentResult{
  const parsed=parseEventScheduleAmendmentInput(input);let result:EventScheduleAmendmentResult;
  if(this.#schedule===undefined){if(parsed.expectedRevision!==0)throw new Error("The initial schedule must use expectedRevision 0.");const schedule=createEventSchedule(parsed.schedule,parsed.occurredAt,parsed.reason);result=Object.freeze({schedule,revision:schedule.history[0]!});}
  else result=amendEventSchedule(this.#schedule,parsed);
  this.#schedule=result.schedule;return Object.freeze({schedule:this.schedule!,revision:result.revision});
 }
 amendVenue(input:EventVenueInput):Readonly<EventVenue>{this.#venue=nextEventVenue(this.#venue,input);return this.venue!;}
 amendAdmission(input:EventAdmissionAmendmentInput):void{
  const parsed=parseEventAdmissionAmendmentInput(input),admission=parsed.admission===undefined?this.#admission:parseEventAdmission(parsed.admission);
  const seating=parsed.seating===undefined?this.#seating:parsed.seating===null?undefined:parseEventSeatingPlan(parsed.seating,(this.#seating?.revision??0)+1);
  const benefits=parseEventBenefits(parsed.benefits??this.#benefits,admission.access);
  assertEventAdmissionCompatible(admission,{...(this.#schedule===undefined?{}:{schedule:this.#schedule}),...(seating===undefined?{}:{seating})});this.#admission=admission;this.#seating=seating;this.#benefits=benefits;
 }
 /** @internal Ticket issuance guard shared by later issuance surfaces. */
 assertCanIssueTicket():void{assertEventCanIssueTicket(this.#lifecycle);validateEventAdmission(this.#admission,{...(this.#schedule===undefined?{}:{schedule:this.#schedule}),...(this.#seating===undefined?{}:{seating:this.#seating}),...(this.#venue===undefined?{}:{venue:this.#venue})});}
}
/** @internal */
export function createMajikEventShell<TCustom extends object>(state:MajikEventInternalState<TCustom>,authority:EventAuthority):MajikEvent<TCustom>{return MajikEvent.fromValidatedState(state,authority);}
function cloneLifecycle(l:EventLifecycle):EventLifecycle{const history=Object.freeze(l.history.map((e)=>Object.freeze({...e,actor:Object.freeze({...e.actor}),...(e.move===undefined?{}:{move:Object.freeze({...e.move})})})));return Object.freeze({status:l.status,history,...(l.pendingMove===undefined?{}:{pendingMove:Object.freeze({...l.pendingMove})})});}
function cloneSchedule(s:EventSchedule):EventSchedule{return Object.freeze({...s,dates:Object.freeze(s.dates.map((d)=>Object.freeze({...d}))),sessions:Object.freeze(s.sessions.map((x)=>Object.freeze({...x}))),history:Object.freeze(s.history.map((r)=>Object.freeze({...r})))});}
function cloneVenue(v:EventVenue):EventVenue{const {revision,...input}=v;return parseEventVenue(input,revision);}
function cloneSeating(s:EventSeatingPlan):EventSeatingPlan{return parseEventSeatingPlan({mode:s.mode,seats:s.seats.map((x)=>({...x}))},s.revision);}
function cloneAdmission(a:EventAdmission):EventAdmission{return parseEventAdmission(a);}
