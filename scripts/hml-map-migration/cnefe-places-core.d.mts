import type {PlaceSuggestion,DestinationAddress} from "../../types/places";
export type CnefeSession=()=>Promise<{account:string;token:string}|null>;
export type CnefeSearch=(account:string,q:string,municipality:string|null,limit:number,signal?:AbortSignal,bias?:Bias)=>Promise<unknown[]>;
export type Bias={lat:number;lng:number};
export interface CnefeCore {cancel():void;searchPredictions(q:string,municipality:string|null,bias?:Bias):Promise<PlaceSuggestion[]>;selectPrediction(p:PlaceSuggestion,municipality:string|null):Promise<DestinationAddress>}
export function createCnefePlacesCore(options:{session:CnefeSession;search:CnefeSearch;clock?:()=>number;registry?:(code:string|null)=>[string,string]|null;global?:boolean}):CnefeCore;
