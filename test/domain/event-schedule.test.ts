import {describe,expect,it} from "vitest";
import {createEventSchedule,amendEventSchedule} from "../../src/core/services/event-schedule-service.js";
import {eventAccessFromSchedule} from "../../src/core/validation/event-admission.js";
import {parseEventScheduleInput} from "../../src/core/validation/event-schedule.js";
import type {ParsedEventScheduleInput} from "../../src/core/domain/schedule/event-schedule.js";
const scheduleInput={
 timeZone:"Asia/Manila",
 dates:[
  {dateId:"day-1",calendarDate:"2027-04-01",startsAt:"2027-04-01T01:00:00.000Z",endsAt:"2027-04-01T13:00:00.000Z"},
  {dateId:"day-2",calendarDate:"2027-04-02",startsAt:"2027-04-02T01:00:00.000Z",endsAt:"2027-04-02T13:00:00.000Z"},
 ],
 sessions:[
  {sessionId:"screening-a",dateId:"day-1",name:"Opening screening",startsAt:"2027-04-01T02:00:00.000Z",endsAt:"2027-04-01T04:00:00.000Z",track:"Hall 1"},
  {sessionId:"screening-b",dateId:"day-2",name:"Closing screening",startsAt:"2027-04-02T02:00:00.000Z",endsAt:"2027-04-02T04:00:00.000Z",track:"Hall 1"},
 ],
} as const;
describe("event schedule and revisions",()=>{
 it("normalizes an omitted sessions field to a required empty array",()=>{
  const parsed:ParsedEventScheduleInput=parseEventScheduleInput({timeZone:"Asia/Manila",dates:[{dateId:"single",calendarDate:"2027-04-01"}]});
  expect(parsed.sessions).toEqual([]);
 });
 it("keeps stable date/session IDs with named time zones",()=>{
  const schedule=createEventSchedule(scheduleInput);
  expect(schedule.revision).toBe(1);
  expect(schedule.sessions.map((x)=>x.sessionId)).toEqual(["screening-a","screening-b"]);
  expect(eventAccessFromSchedule(schedule,"sessions")).toEqual({mode:"sessions",sessionIds:["screening-a","screening-b"]});
  expect(eventAccessFromSchedule(schedule,"dates")).toEqual({mode:"dates",timeZone:"Asia/Manila",dates:["2027-04-01","2027-04-02"]});
 });
 it("appends a monotonic amendment linked to the exact predecessor revision",()=>{
  const first=createEventSchedule(scheduleInput);
  const next=amendEventSchedule(first,{expectedRevision:1,occurredAt:"2027-03-01T00:00:00.000Z",reason:"Add matinee",schedule:{...scheduleInput,sessions:[...scheduleInput.sessions,{sessionId:"matinee",dateId:"day-1",name:"Matinee",startsAt:"2027-04-01T05:00:00.000Z",endsAt:"2027-04-01T07:00:00.000Z"}]}});
  expect(next.schedule.revision).toBe(2);
  expect(next.revision.previousRevision).toBe(1);
  expect(next.schedule.history).toHaveLength(2);
 });
 it("rejects stale amendments and invalid time zones",()=>{
  const first=createEventSchedule(scheduleInput);
  expect(()=>amendEventSchedule(first,{expectedRevision:2,occurredAt:"2027-03-01T00:00:00Z",schedule:scheduleInput})).toThrow();
  expect(()=>parseEventScheduleInput({...scheduleInput,timeZone:"Not/AZone"})).toThrow();
 });
 it("rejects duplicate dates, duplicate session IDs and sessions on unknown dates",()=>{
  expect(()=>parseEventScheduleInput({...scheduleInput,dates:[...scheduleInput.dates,scheduleInput.dates[0]]})).toThrow();
  expect(()=>parseEventScheduleInput({...scheduleInput,sessions:[...scheduleInput.sessions,scheduleInput.sessions[0]]})).toThrow();
  expect(()=>parseEventScheduleInput({...scheduleInput,sessions:[{...scheduleInput.sessions[0],dateId:"missing"}]})).toThrow();
 });
 it("rejects impossible dates and non-positive session windows",()=>{
  expect(()=>parseEventScheduleInput({...scheduleInput,dates:[{dateId:"bad",calendarDate:"2027-02-29"}]})).toThrow();
  expect(()=>parseEventScheduleInput({...scheduleInput,sessions:[{...scheduleInput.sessions[0],endsAt:"2027-04-01T02:00:00.000Z"}]})).toThrow();
 });
});
