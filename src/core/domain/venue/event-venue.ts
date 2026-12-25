import type {PhysicalVenue,PhysicalVenueInput} from "./physical-venue.js";
import type {OnlineVenue,OnlineVenueInput} from "./online-venue.js";
import type {HybridVenue,HybridVenueInput} from "./hybrid-venue.js";
/** Public type describing event venue in the seating and venue domain. */
export type EventVenue=PhysicalVenue|OnlineVenue|HybridVenue;
/** Validated input shape for event venue operations. */
export type EventVenueInput=PhysicalVenueInput|OnlineVenueInput|HybridVenueInput;
