import type {PhysicalVenue,PhysicalVenueInput} from "./physical-venue.js";
import type {OnlineVenue,OnlineVenueInput} from "./online-venue.js";
import type {HybridVenue,HybridVenueInput} from "./hybrid-venue.js";
export type EventVenue=PhysicalVenue|OnlineVenue|HybridVenue;
export type EventVenueInput=PhysicalVenueInput|OnlineVenueInput|HybridVenueInput;
