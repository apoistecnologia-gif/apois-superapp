import type {PlaceSuggestion,DestinationAddress} from "../../types/places";
export type CnefeSession=()=>Promise<{account:string;token:string}|null>;
export type CnefeSearch=(account:string,q:string,municipality:string,limit:number,signal?:AbortSignal,bias?:Bias)=>Promise<unknown[]>;
export type Bias={lat:number;lng:number};
export interface CnefeCore {cancel():void;searchPredictions(q:string,municipality:string,bias?:Bias):Promise<PlaceSuggestion[]>;selectPrediction(p:PlaceSuggestion,municipality:string):Promise<DestinationAddress>}
export function createCnefePlacesCore(options:{session:CnefeSession;search:CnefeSearch;clock?:()=>number}):CnefeCore;
