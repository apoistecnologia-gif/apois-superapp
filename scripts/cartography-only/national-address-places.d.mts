import type {CnefeCore,CnefeSession} from './cnefe-places-core.mjs';
export function parseNumberedAddress(value:unknown):{street:string;number:string;postcode?:string}|null;
export function createNationalAddressPlaces(options:{session:CnefeSession;send?:typeof fetch;clock?:()=>number}):CnefeCore;
