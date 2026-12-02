import type {RegionalCore} from './scoped-places-coordinator.mjs';
import type {CnefeCore} from './cnefe-places-core.mjs';
export function createAutomaticPlacesCoordinator(o:{regional:RegionalCore;cnefe?:CnefeCore;enabled?:boolean;session:()=>Promise<{account:string;token:string}|null>}):RegionalCore;
export function friendlyPlaceLabel(s:string):string;
export function friendlyContext(s:string):string;
export function visualVehiclePosition(s:string):string|null;
