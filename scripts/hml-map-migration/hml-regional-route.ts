import {supabase} from "@/integrations/supabase/client";
import {createRegionalRouteClient,type RegionalRouteRequest} from "./hml-regional-route-client";
export async function computeHmlRegionalRoute(request:RegionalRouteRequest,signal?:AbortSignal){
 const client=createRegionalRouteClient({origin:import.meta.env['VITE_SUPABASE_URL']??"",session:async()=>{const {data,error}=await supabase.auth.getSession();return error?null:data.session;}});
 return client(request,signal);
}
