export interface OnlineVenue { readonly type:"online"; readonly venueId:string; readonly name:string; readonly platform:string; /** Public information page only; reusable join credentials are never stored here. */ readonly publicInfoUrl?:string; readonly revision:number; }
export type OnlineVenueInput=Omit<OnlineVenue,"revision">;
