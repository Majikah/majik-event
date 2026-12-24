import {describe,expect,it} from "vitest";
import {createEventSchedule} from "../../src/core/services/event-schedule-service.js";
import {parseEventVenue} from "../../src/core/validation/event-venue.js";
import {parseEventSeatingPlan} from "../../src/core/validation/event-seating.js";
import {parseEventAdmission} from "../../src/core/validation/event-admission.js";
import {parseEventBenefits} from "../../src/core/validation/event-benefits.js";
import {createTestEvent} from "./event-fixtures.js";

const multiDay=createEventSchedule({timeZone:"Asia/Manila",dates:[{dateId:"d1",calendarDate:"2027-04-01",startsAt:"2027-04-01T01:00:00.000Z",endsAt:"2027-04-01T13:00:00.000Z"},{dateId:"d2",calendarDate:"2027-04-02",startsAt:"2027-04-02T01:00:00.000Z",endsAt:"2027-04-02T13:00:00.000Z"}],sessions:[{sessionId:"main-stage",dateId:"d1",name:"Main stage",startsAt:"2027-04-01T02:00:00.000Z",endsAt:"2027-04-01T04:00:00.000Z",track:"Main"},{sessionId:"workshop",dateId:"d2",name:"Workshop",startsAt:"2027-04-02T02:00:00.000Z",endsAt:"2027-04-02T04:00:00.000Z",track:"Learning"}]});
describe("composable event format matrix",()=>{
 it("supports a multi-day reserved-seat concert with parties and sponsor giveaways",()=>{
  const event=createTestEvent({category:"concert",schedule:multiDay,venue:parseEventVenue({type:"physical",venueId:"hall",name:"Concert Hall",address:{city:"Manila",country:"Philippines"}}),seating:parseEventSeatingPlan({mode:"reserved",seats:[{seatId:"a1",label:"A1"},{seatId:"a2",label:"A2"},{seatId:"a3",label:"A3"}]}),admission:parseEventAdmission({attendanceMode:"in-person",mode:"reserved",maxPartySize:3,access:{mode:"dates",timeZone:"Asia/Manila",dates:["2027-04-01","2027-04-02"]}}),benefits:parseEventBenefits([{benefitId:"gift",name:"Sponsor gift",inclusion:{inclusionId:"gift",itemRef:"catalog:gift",quantity:1,source:{mode:"giveaway",campaignRef:"sponsor"},redemption:{mode:"once"}}}])});
  expect(event.category).toBe("concert");expect(event.capabilities).toEqual(expect.arrayContaining(["reserved-seating","multi-day","sessions","party-admission","benefits"]));
 });
 it("supports online events and hybrid attendance without a category-specific class",()=>{
  const online=createTestEvent({category:"seminar",schedule:multiDay,venue:parseEventVenue({type:"online",venueId:"online",name:"Livestream",platform:"Web"}),admission:parseEventAdmission({attendanceMode:"online",access:{mode:"sessions",sessionIds:["main-stage","workshop"]}})});
  expect(online.capabilities).toContain("online-attendance");
  const hybrid=createTestEvent({category:"conference",venue:parseEventVenue({type:"hybrid",venueId:"hybrid",name:"Hybrid Hall",physical:{city:"Manila",country:"Philippines"},platform:"Web"}),admission:parseEventAdmission({attendanceMode:"hybrid"})});
  expect(hybrid.capabilities).toContain("hybrid-attendance");
 });
 it("supports theater performances, movie screenings, club nights and seminar tracks as stable sessions",()=>{
  for(const category of ["theater","movie-house","club","seminar"] as const){
   const event=createTestEvent({category,schedule:multiDay,admission:parseEventAdmission({access:{mode:"sessions",sessionIds:["main-stage","workshop"]}})});
   expect(event.schedule?.sessions.map((x)=>x.sessionId)).toEqual(["main-stage","workshop"]);
  }
 });
 it("supports contest admission/participant access without modeling contest operations",()=>{
  const event=createTestEvent({category:"contest",admission:parseEventAdmission({mode:"general-admission",maxPartySize:10})});
  expect(event.category).toBe("contest");expect(event.admission.maxPartySize).toBe(10);
  expect("judge" in event).toBe(false);expect("score" in event).toBe(false);
 });
});
