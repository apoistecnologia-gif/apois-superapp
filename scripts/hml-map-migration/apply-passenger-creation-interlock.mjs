// Generated HML Passenger only. Never permit an ordinary request-ride write
// or a legacy fare estimate to be treated as an approved regional quote.
import fs from "node:fs";import path from "node:path";import assert from "node:assert/strict";
const root=process.argv[2];assert.ok(root&&fs.realpathSync(root).replaceAll("\\","/").endsWith("/.work/corridas"));
const dest=p=>path.join(root,"src",p),changes=new Map();
const write=(p,s)=>{assert.ok(fs.existsSync(dest(p)));changes.set(p,s);};
const read=p=>fs.readFileSync(dest(p),"utf8");
const blocked="A solicitação de corrida ainda não está autorizada nesta homologação.";
let s=read("services/rides/ride-request-service.ts");
assert.ok(s.includes('supabase.functions.invoke("request-ride"')&&s.includes('supabase.functions.invoke("cancel-ride"'));
const start=s.indexOf("export interface RideCancellationResponse"),end=s.indexOf("\nfunction isRecord",start);
assert.ok(start>=0&&end>start);
write("services/rides/ride-request-service.ts",[
 'import type {RideRequestPayload,RideRequestResponse} from "@/types/rides/ride-request";',
 s.slice(start,end),
 'class RideRequestService {',
 ' async createRide(_payload:RideRequestPayload):Promise<RideRequestResponse>{return {ok:false,error_code:"hml_creation_disabled",message:'+JSON.stringify(blocked)+'};}',
 ' async cancelRide(_rideId:string,_reason?:string):Promise<RideCancellationResponse>{return {ok:false,error_code:"hml_passenger_cancel_unavailable",message:"Cancelamento pelo passageiro ainda indisponível nesta homologação."};}',
 '}','export const rideRequestService=new RideRequestService();',''
].join("\n"));
s=read("hooks/rides/use-ride-request.tsx");
assert.ok(s.includes('supabase.functions.invoke("request-ride"')&&s.includes('supabase.functions.invoke("cancel-ride"'));
const importLine='import { supabase } from "@/integrations/supabase/client";';
assert.equal(s.split(importLine).length,2);s=s.replace(importLine,"");
let a=s.indexOf("// APOIS_REQUEST_RIDE_TIMEOUT_V1"),b=s.indexOf("interface RideRequestContextType",a);
assert.ok(a>=0&&b>a);s=s.slice(0,a)+s.slice(b);
a=s.indexOf("  // APOIS_RIDE_COMFORT_PREFS_V1");b=s.indexOf("  const resetRequest",a);
assert.ok(a>=0&&b>a);
s=s.slice(0,a)+[
 '  // HML: explicit interlock at the mutation boundary, independent of the UI.',
 '  const confirmRide=useCallback(async (_comfort?:RideComfortPreferences):Promise<RideRequestResponse|null>=>{',
 '    setRequest(previous=>({...previous,isSubmitting:false,error:'+JSON.stringify(blocked)+'}));return null;',
 '  },[]);',
 '  const cancelRide=useCallback(async (_rideId:string):Promise<void>=>{throw Error("Cancelamento pelo passageiro ainda indisponível nesta homologação.");},[]);',''
].join("\n")+s.slice(b);
// Remove now-unused legacy helper/parser and submission state, keep review snapshot API.
a=s.indexOf("function isRecord(");b=s.indexOf("function sameCoordinates(",a);assert.ok(a>=0&&b>a);s=s.slice(0,a)+s.slice(b);
s=s.replace('import { useAuth } from "@/hooks/use-auth";\n',"").replace('import { useCheckoutPreparation } from "@/hooks/use-checkout-preparation";\n',"").replace('import { useRideStops } from "@/hooks/rides/use-ride-stops";\n',"").replace('import { usePickupAddress } from "@/hooks/use-pickup-address";\n',"").replace('import { useDestination } from "@/hooks/use-destination";\n',"");
s=s.replace("RideRequestPayload, RideRequestResponse","RideRequestResponse").replace(", useLayoutEffect","");
s=s.replace("  const { user } = useAuth();\n","").replace("  const { checkout } = useCheckoutPreparation();\n","").replace("  const { stops: confirmedStops } = useRideStops();\n","").replace("  const { address: pickupAddress, pickupLabel, pickupShortLabel, pickupPlaceId } = usePickupAddress();\n","").replace("  const { destination } = useDestination();\n","");
a=s.indexOf("  const activeSubmissionRef");b=s.indexOf("  const initiateReview",a);assert.ok(a>=0&&b>a);s=s.slice(0,a)+s.slice(b);
s=s.replace("    activeSubmissionRef.current = null;\n","");
assert.doesNotMatch(s,/supabase\.functions|invokeRequestRideWithTimeout|activeSubmissionRef|liveConfirmRef/);
write("hooks/rides/use-ride-request.tsx",s);
s=read("services/pricing/pricing-service.ts");
assert.ok(s.includes('"passenger-pricing-estimate"'));
write("services/pricing/pricing-service.ts",[
 'import type {PricingRequest,PricingResponse} from "@/types/pricing";',
 '// No unapproved fare, local formula or legacy financial fallback in HML.',
 'export const pricingService={async estimateFares(_request:PricingRequest):Promise<PricingResponse>{throw Error("pricing_service_unavailable");},clearCache(){}};',''
].join("\n"));
for(const [p,s] of changes)fs.writeFileSync(dest(p),s);
console.log("PASSENGER_HML_CREATION_INTERLOCK_AT_ALL_LEGACY_MUTATION_ENTRYPOINTS");
