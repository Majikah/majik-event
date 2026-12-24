import {describe,expect,it} from "vitest";
import {parseEventVenue} from "../../src/core/validation/event-venue.js";
describe("physical, online and hybrid venues",()=>{
 const address={city:"Manila",country:"Philippines",countryCode:"PH",latitude:14.5995,longitude:120.9842};
 it("validates physical venue address and revision",()=>{
  expect(parseEventVenue({type:"physical",venueId:"venue-1",name:"Open Grounds",address})).toMatchObject({type:"physical",revision:1,address});
  expect(()=>parseEventVenue({type:"physical",venueId:"venue-1",name:"Bad",address:{city:"",country:"Philippines"}})).toThrow();
 });
 it("models online and hybrid public information without join secrets",()=>{
  expect(parseEventVenue({type:"online",venueId:"virtual-1",name:"Livestream",platform:"Web"})).toMatchObject({type:"online",platform:"Web"});
  expect(parseEventVenue({type:"hybrid",venueId:"hybrid-1",name:"Hybrid",physical:address,platform:"Web",publicInfoUrl:"https://example.org/event"})).toMatchObject({type:"hybrid",physical:address});
  expect(()=>parseEventVenue({type:"online",venueId:"virtual-1",name:"Secret",platform:"Web",joinUrl:"https://example.org/join"})).toThrow();
  expect(()=>parseEventVenue({type:"online",venueId:"virtual-1",name:"Secret",platform:"Web",publicInfoUrl:"https://user:pass@example.org"})).toThrow();
 });
 it("validates coordinates and explicit venue revisions",()=>{
  expect(()=>parseEventVenue({type:"physical",venueId:"x",name:"Bad",address:{city:"Manila",country:"PH",latitude:100,longitude:1}})).toThrow();
  expect(parseEventVenue({type:"online",venueId:"v",name:"Virtual",platform:"Web"},4).revision).toBe(4);
 });
});
