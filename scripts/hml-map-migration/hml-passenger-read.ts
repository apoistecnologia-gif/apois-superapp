import {supabase} from "@/integrations/supabase/client";
import {createHmlMobileTransport,HML_ORIGIN} from "./hml-mobile-transport";
import {parseProfile,parseRide,parsePin} from "./hml-passenger-read-contract";
const session=async()=>{const {data,error}=await supabase.auth.getSession();return error?null:data.session;};
async function transport(subject?:string){
 const before=await session();
 if(!before||(subject&&before.user.id!==subject))throw Error("unauthorized");
 return createHmlMobileTransport({origin:import.meta.env["VITE_SUPABASE_URL"],session:async()=>{
   const current=await session();
   return current?.user.id===before.user.id?current:null;
 }});
}
export async function readPassengerProfile(subject:string){
 const request=await transport(subject);
 const {status,body}=await request("pin",{action:"profile"});
 return parseProfile(status,body,subject);
}
export async function readPassengerRide(owner:string,rideId?:string){
 const request=await transport();
 const {status,body}=await request("pin",rideId?{action:"ride",rideId}:{action:"active"});
 return parseRide(status,body,owner,rideId);
}
export async function readPassengerPin(rideId:string,driverId:string,generation:string,signal?:AbortSignal){
 const request=await transport();
 const {status,body}=await request("pin",{action:"passenger_pin",rideId,expectedGeneration:generation},signal);
 return parsePin(status,body,rideId,driverId,generation);
}
export const isPassengerHml=import.meta.env["VITE_SUPABASE_URL"]===HML_ORIGIN;
