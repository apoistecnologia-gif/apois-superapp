import type { DestinationAddress, PlaceSuggestion } from "../../types/places";
import type { RegionalPlace } from "../../lib/hml-regional-assets";
type Identity = {account:string; token:string};
type Point = {lat:number;lng:number};
type Candidate = DestinationAddress & {source:"osm_regional";eligibleForRide:false};
export function regionalSuggestions(rows:RegionalPlace[],query:string,bias?:Point):Array<{row:RegionalPlace;suggestion:PlaceSuggestion}>;
export function regionalDetails(row:RegionalPlace,now?:Date):Candidate;
export function createRegionalPlacesCore(options:{
 session:()=>Promise<Identity|null>;
 search:(account:string,query:string,limit:number,signal:AbortSignal)=>Promise<RegionalPlace[]>;
 clock?:()=>number;
}):{
 cancel():void;
 searchPredictions(query:string,bias?:Point):Promise<PlaceSuggestion[]>;
 selectPrediction(prediction:PlaceSuggestion):Promise<Candidate>;
};

export function confirmedSearchFallback(details:DestinationAddress,point:Point,error:unknown,now?:number):{label:string;address:string;subLabel:string;components:{cidade?:string;bairro?:string}}|null;
