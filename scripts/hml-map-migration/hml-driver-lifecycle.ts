import {supabase} from "@/integrations/supabase/client";
import {createHmlMobileTransport,HML_ORIGIN} from "./hml-mobile-transport";
import {tokenIdentity} from "./hml-driver-presence-controller";
import {createLifecycle} from "./hml-driver-lifecycle-core";
export type DriverScope={subject:string;sessionId:string;driverId:string;userId:string};
export function createScopedDriverLifecycle(scope:DriverScope){
 const request=createHmlMobileTransport({origin:HML_ORIGIN,session:async()=>{
  const {data,error}=await supabase.auth.getSession(),s=data.session;
  if(error||!s||import.meta.env.VITE_SUPABASE_URL!==HML_ORIGIN)return null;
  const identity=tokenIdentity(s.access_token);
  return s.user.id===scope.subject&&identity?.subject===scope.subject&&identity.sessionId===scope.sessionId?s:null;
 }});
 return createLifecycle({driverId:scope.driverId,send:body=>request("driver",body)});
}
export const isNoShow=(reason:string)=>["passageiro nao apareceu","passageiro nao compareceu","no-show","no show"].includes(reason.trim().toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/\s+/g," "));
