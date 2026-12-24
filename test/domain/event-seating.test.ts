import {describe,expect,it} from "vitest";
import {parseEventSeatingPlan,validateSeatAssignments} from "../../src/core/validation/event-seating.js";
import {normalizeEventPartySize} from "../../src/core/domain/admission/event-party-size.js";
const plan=parseEventSeatingPlan({mode:"reserved",seats:[{seatId:"s-1",label:"A1"},{seatId:"s-2",label:"A2"},{seatId:"s-3",label:"A3"},{seatId:"s-4",label:"A4"}]});
describe("event-owned seating plan and assignments",()=>{
 it("models stable seats without reserving inventory",()=>{
  expect(plan.seats.map((seat)=>seat.seatId)).toEqual(["s-1","s-2","s-3","s-4"]);
  expect(plan.revision).toBe(1);
 });
 it("validates seat assignment count against total party size",()=>{
  const partySize=normalizeEventPartySize({additionalGuests:2});
  expect(partySize).toBe(3);
  expect(validateSeatAssignments([{seatId:"s-1"},{seatId:"s-2"},{seatId:"s-3"}],plan,partySize)).toEqual([{seatId:"s-1",label:"A1"},{seatId:"s-2",label:"A2"},{seatId:"s-3",label:"A3"}]);
  expect(()=>validateSeatAssignments([{seatId:"s-1"}],plan,partySize)).toThrow();
 });
 it("rejects duplicate and unknown seat references",()=>{
  expect(()=>validateSeatAssignments([{seatId:"s-1"},{seatId:"s-1"}],plan,2)).toThrow();
  expect(()=>validateSeatAssignments([{seatId:"other"}],plan,1)).toThrow();
 });
 it("does not accept reserved seats on a general admission plan",()=>{
  const ga=parseEventSeatingPlan({mode:"general-admission"});
  expect(()=>validateSeatAssignments([{seatId:"seat"}],ga,1)).toThrow();
 });
 it("supports a mixed plan with both reserved seat definitions and general admission",()=>{
  expect(parseEventSeatingPlan({mode:"mixed",seats:[{seatId:"vip-1",label:"VIP 1"}]}).mode).toBe("mixed");
 });
});
