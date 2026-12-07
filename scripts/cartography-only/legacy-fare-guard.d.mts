export type LegacyFareQuote={requestKey:string;signature:string;cents:number};
export function reviewedCents(amount:unknown):number|null;
export function decideLegacyFare(input:{confirmedCents:number|null|undefined;previewTotal:number;quote:LegacyFareQuote|null|undefined;requestKey:string;signature:string}):{ok:true;cents:number}|{ok:false;reason:'invalid'|'stale'|'changed'};
export function readLegacyCounterquote(data:unknown,error:unknown):Promise<number|null>;
export function readLegacyScopeDenial(error:unknown):Promise<boolean>;
export function scopeDenialMessage(code:unknown):string|null;
export function quoteStatusForSignature(current:string,settled:string|null,status:'idle'|'loading'|'success'|'error'):'idle'|'loading'|'success'|'error';
