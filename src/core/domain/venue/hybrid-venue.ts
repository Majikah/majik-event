import type {EventPhysicalAddress} from "./physical-venue.js";
export interface HybridVenue { readonly type:"hybrid"; readonly venueId:string; readonly name:string; readonly physical:EventPhysicalAddress; readonly platform:string; /** Public information page only; reusable join credentials are never stored here. */ readonly publicInfoUrl?:string; readonly revision:number; }
export type HybridVenueInput=Omit<HybridVenue,"revision">;
