import type {RegionalCore} from './scoped-places-coordinator.mjs';
import type {LocalityCore} from './locality-places.mjs';
import type {CnefeCore} from './cnefe-places-core.mjs';
export function createAutomaticPlacesCoordinator(o:{regional:RegionalCore;cnefe?:CnefeCore;exact?:CnefeCore;locality?:LocalityCore;cnefeForScope?:(scope:string)=>CnefeCore;globalCnefe?:boolean;enabled?:boolean;session:()=>Promise<{account:string;token:string}|null>}):RegionalCore;
export function friendlyPlaceLabel(s:string):string;
export function friendlyContext(s:string):string;
export function visualVehiclePosition(s:string):string|null;

export function searchPickupDisplay(label:string|null|undefined,position:{latitude:number;longitude:number}|null|undefined,loading:boolean,error:string|null|undefined):string;
