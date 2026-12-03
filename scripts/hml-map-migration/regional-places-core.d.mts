import type { DestinationAddress, PlaceSuggestion } from "../../types/places";
import type { RegionalPlace } from "../../lib/hml-regional-assets";
type Identity = {account:string; token:string};
type Point = {lat:number;lng:number};
export type RegionalV2Place = {osm_type:'node'|'way'|'relation';osm_id:string;kind:'place'|'address'|'street'|'poi';label:string;street:string;house_number:string;city:string;uf:string;neighborhood:string;postcode:string;category:string;lat:number;lng:number;geometry:string;place_type:string;candidate:true;eligible_for_ride:false;requires_confirmation:true};
type SearchPlace=RegionalPlace|RegionalV2Place;
type Candidate = DestinationAddress & {source:"osm_regional";eligibleForRide:false};
export function regionalSuggestions(rows:SearchPlace[],query:string,bias?:Point):Array<{row:SearchPlace;suggestion:PlaceSuggestion}>;
export function regionalDetails(row:SearchPlace,now?:Date):Candidate;
export function createRegionalPlacesCore(options:{
 session:()=>Promise<Identity|null>;
 search:(account:string,query:string,limit:number,signal:AbortSignal,bias?:Point)=>Promise<SearchPlace[]>;
 clock?:()=>number;
}):{
 cancel():void;
 searchPredictions(query:string,bias?:Point):Promise<PlaceSuggestion[]>;
 selectPrediction(prediction:PlaceSuggestion):Promise<Candidate>;
};

export function confirmedSearchFallback(details:DestinationAddress,point:Point,error:unknown,now?:number):{label:string;address:string;subLabel:string;components:{cidade?:string;bairro?:string}}|null;

export function groupRegionalSuggestions(suggestions:PlaceSuggestion[]):Array<{key:string;label:string|null;items:PlaceSuggestion[]}>;
