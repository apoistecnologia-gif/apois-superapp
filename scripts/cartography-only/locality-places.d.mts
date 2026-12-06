import type {PlaceSuggestion,DestinationAddress} from "../../types/places";
import type {CnefeSession,Bias} from "./cnefe-places-core.mjs";
export type LocalityScope={code?:string;uf?:string}|null;
export type LocalitySearch=(account:string,q:string,scope:LocalityScope,limit:number,signal?:AbortSignal)=>Promise<unknown[]>;
export interface LocalityCore {cancel():void;searchPredictions(q:string,scope:LocalityScope,bias?:Bias):Promise<PlaceSuggestion[]>;selectPrediction(p:PlaceSuggestion):Promise<DestinationAddress>}
export function createLocalitySearchClient(options:{origin:string;session:CnefeSession;send?:typeof fetch}):LocalitySearch;
export function createLocalityPlacesCore(options:{session:CnefeSession;search:LocalitySearch;clock?:()=>number}):LocalityCore;
