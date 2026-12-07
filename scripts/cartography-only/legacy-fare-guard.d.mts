export type LegacyFareQuote={requestKey:string;signature:string;cents:number};
export function reviewedCents(amount:unknown):number|null;
export function decideLegacyFare(input:{confirmedCents:number|null|undefined;previewTotal:number;quote:LegacyFareQuote|null|undefined;requestKey:string;signature:string}):{ok:true;cents:number}|{ok:false;reason:'invalid'|'stale'|'changed'};
export function readLegacyCounterquote(data:unknown,error:unknown):Promise<number|null>;
export function readLegacyScopeDenial(error:unknown):Promise<boolean>;
export function scopeDenialMessage(code:unknown):string|null;

export function readCurrentServerQuote(estimate: {categoryId:string;available:boolean;estimatedPrice:number;quoteToken?:string;quoteExpiresAt?:number}|null|undefined,categoryId:string|undefined,total:number,now?:number):{token:string;expiresAt:number;cents:number}|null;
export function readServerQuoteDenial(error:unknown):Promise<boolean>;
