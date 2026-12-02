import type {RegionalV2Place} from './regional-places-core.mjs';
type Identity={account:string;token:string};
type Point={lat:number;lng:number};
export function createOsmV2SearchClient(o:{origin:string;session:()=>Promise<Identity|null>;send?:typeof fetch}):(account:string,q:string,limit:number,signal?:AbortSignal,bias?:Point)=>Promise<RegionalV2Place[]>;
