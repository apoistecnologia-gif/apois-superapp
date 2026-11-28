import {supabase} from "@/integrations/supabase/client";
import {createHmlMobileTransport} from "./hml-mobile-transport";
import {parseDriverProfile,parseDiscovery,parseAssignedRide} from "./hml-driver-read-contract";
async function transport(subject:string){
 return createHmlMobileTransport({origin:import.meta.env.VITE_SUPABASE_URL,session:async()=>{
 const {data,error}=await supabase.auth.getSession();return !error&&data.session?.user.id===subject?data.session:null;
 }});
}
export async function readDriverProfile(subject:string){
 const request=await transport(subject);
 const {status,body}=await request("driver",{action:"profile"});
 return parseDriverProfile(status,body,subject);
}
export async function readDriverActiveRide(subject:string,driverId:string){
 const request=await transport(subject);
 const {status,body}=await request("driver",{action:"discover"});
 const active=parseDiscovery(status,body).find(r=>r.state==="accepted");
 if(!active)return null;
 const result=await request("driver",{action:"ride",rideId:active.rideId});
 return parseAssignedRide(result.status,result.body,active.rideId,driverId);
}
