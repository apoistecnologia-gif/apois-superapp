import type {CnefeSearch,CnefeSession} from "./cnefe-places-core.mjs";
export function createCnefeSearchClient(options:{origin:string;session:CnefeSession;send?:typeof fetch;transport?:"regional"|"supabase-edge";publishableKey?:string;geographic?:boolean}):CnefeSearch;
