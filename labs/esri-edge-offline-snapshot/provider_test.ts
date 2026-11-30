import {approvedMode,providerForm} from "./provider.ts";
import type {RouteRequest} from "./core.ts";
const q:RouteRequest={ride:"11111111-1111-1111-1111-111111111111",request_id:"22222222-2222-2222-2222-222222222222",phase:"PICKUP",kind:"INITIAL",origin:[-40.5,-9.4],destination:[-40.499,-9.4]};
const mode={id:"fixture_mode",name:"Driving Time",type:"AUTOMOBILE",impedanceAttributeName:"TravelTime"};
Deno.test("fixed server-built provider request",()=>{const f=providerForm(q,"server-only",mode);if(f.get("directionsOutputType")!=="esriDOTFeatureSets"||f.get("ignoreInvalidLocations")!=="false"||f.get("travelMode")!==JSON.stringify(mode)||JSON.parse(f.get("stops")!).features.length!==2)throw Error("form")});
Deno.test("only one approved driving mode",()=>{if(!approvedMode({supportedTravelModes:[mode]})||approvedMode({supportedTravelModes:[mode,mode]})||approvedMode({supportedTravelModes:[{...mode,type:"WALK"}]}))throw Error("mode")});
