// Preserve the official API; regional reverse results are always approximate.
import {supabase} from "@/integrations/supabase/client";
import {createReverseClient} from "@/lib/hml-regional-reverse-client";
import {GEOCODE_MESSAGES_PT,type GeocodeCoordinates,type PickupAddress,type GeocodeErrorCode,type GeocodeError} from "../../types/geocoding";
const client=()=>createReverseClient({origin:import.meta.env["VITE_SUPABASE_URL"]??"",session:async()=>{const {data,error}=await supabase.auth.getSession();return error?null:data.session;}});
export const geocodingService={
 async resolvePickupAddress(coords:GeocodeCoordinates,signal?:AbortSignal,owner?:string):Promise<PickupAddress>{
  const result=await client()(coords,signal,owner);
  const context=[result.neighborhood,result.city,"uf" in result?result.uf:null].filter(Boolean).join(" · ");
  const provenance="referenceSource" in result?(result.referenceSource==="IBGE_CNEFE_2022"?"IBGE/CNEFE · referência":result.referenceSource==="OSM_VALHALLA"?"APOIS · via próxima":"APOIS · endereço próximo"):"APOIS · referência OSM";
  const rural="referenceKind" in result&&result.referenceKind==="rural_locality";
  const label=rural?"Próximo à localidade "+result.label+" (referência aproximada)":result.label+" ("+provenance+"; aproximado)";
  return {latitude:coords.lat,longitude:coords.lng,label,shortLabel:label,address:context?label+" · "+context:label,subLabel:context||"Município não identificado",precision:"approximate",confidence:"low",isApproximate:true,source:"gps",timestamp:Date.now(),geocodedPosition:result.point,components:{...(result.city?{cidade:result.city}:{}),...(result.neighborhood?{bairro:result.neighborhood}:{})}};
 },
 clearCache(){},
 normalizeError(code:string):GeocodeError{const key=Object.hasOwn(GEOCODE_MESSAGES_PT,code)?code as GeocodeErrorCode:"geocode_unknown";return {code:key,message:GEOCODE_MESSAGES_PT[key]};}
};
