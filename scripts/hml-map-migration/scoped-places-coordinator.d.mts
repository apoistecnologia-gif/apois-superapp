import type {PlaceSuggestion,DestinationAddress} from "../../types/places";
import type {CnefeCore,Bias} from "./cnefe-places-core.mjs";
export const CNEFE_MUNICIPALITIES:ReadonlyArray<Readonly<{code:string;label:string}>>;
export interface RegionalCore {cancel():void;searchPredictions(q:string,bias?:Bias):Promise<PlaceSuggestion[]>;selectPrediction(p:PlaceSuggestion):Promise<DestinationAddress>}
export function createScopedPlacesCoordinator(options:{regional:RegionalCore;cnefe?:CnefeCore;enabled?:boolean}):RegionalCore&{setMunicipality(code:string|null):void;getMunicipality():string|null};
