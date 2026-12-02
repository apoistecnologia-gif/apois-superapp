type Offer={request_expires_at?:string|null;search_expires_at?:string|null;offered_driver_ids?:string[]|null};
export const OFFER_SECONDS:number;
export function deadlineMs(ride:Offer|null|undefined):number|null;
export function countdownSeconds(ride:Offer|null|undefined,now?:number):number;
export function isOffered(ride:Offer|null|undefined,userId:string|null|undefined):boolean;
