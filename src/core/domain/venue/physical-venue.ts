/** Public interface describing event physical address in the MajikEvent SDK. */
export interface EventPhysicalAddress { readonly street?:string; readonly area?:string; readonly city:string; readonly region?:string; readonly postalCode?:string; readonly country:string; readonly countryCode?:string; readonly latitude?:number; readonly longitude?:number; }
/** Public interface describing physical venue in the MajikEvent SDK. */
export interface PhysicalVenue { readonly type:"physical"; readonly venueId:string; readonly name:string; readonly address:EventPhysicalAddress; readonly revision:number; }
/** Validated input shape for physical venue operations. */
export type PhysicalVenueInput=Omit<PhysicalVenue,"revision">;
