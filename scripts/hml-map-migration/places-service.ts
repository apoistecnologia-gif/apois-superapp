// Drop-in adapter for the official application's existing search UI.
import { type PlaceSuggestion, type DestinationAddress, type PlacesError, type PlacesErrorCode, PLACES_MESSAGES_PT } from "../../types/places";
import { supabase } from "../../integrations/supabase/client";
import { createHmlRegionalAssets } from "../../lib/hml-regional-assets";
import { HML_ORIGIN, uuid } from "../../lib/hml-mobile-transport";
import { createRegionalPlacesCore } from "./regional-places-core.mjs";
async function session() {
  // Never forward a session from the previous production project to HML.
  if (import.meta.env["VITE_SUPABASE_URL"] !== HML_ORIGIN) return null;
  const {data,error}=await supabase.auth.getSession();
  return error || !data.session || !uuid(data.session.user.id) ? null : data.session;
}
const core=createRegionalPlacesCore({
  session:async()=>{
    const s=await session();
    return s?{account:s.user.id,token:s.access_token}:null;
  },
  search:(account,query,limit,signal)=>createHmlRegionalAssets({origin:HML_ORIGIN,account,session}).search(query,limit,signal),
});
function normalizeError(error:unknown,fallback:PlacesErrorCode):PlacesError {
  const message=error instanceof Error?error.message:"";
  const candidate=message as PlacesErrorCode;
  let code:PlacesErrorCode=fallback;
  if(Object.prototype.hasOwnProperty.call(PLACES_MESSAGES_PT,candidate))code=candidate;
  else if(message==="hml_session_required")code="places_configuration_missing";
  else if(message==="hml_session_changed"||message==="hml_regional_cancelled")code="places_cancelled";
  else if(message==="hml_regional_busy")code="places_rate_limited";
  return {code,message:PLACES_MESSAGES_PT[code]};
}
class PlacesService {
  private static instance:PlacesService;
  private constructor(){}
  public static getInstance(){return this.instance??(this.instance=new PlacesService());}
  public async initialize():Promise<void>{}
  public createSessionToken():void{}
  public resetSessionToken():void{core.cancel();}
  public async searchPredictions(query:string,locationBias?:{lat:number;lng:number}):Promise<PlaceSuggestion[]>{
    try{return await core.searchPredictions(query,locationBias);}
    catch(error){throw normalizeError(error,"places_network_error");}
  }
  public async selectPrediction(prediction:PlaceSuggestion):Promise<DestinationAddress>{
    try{return await core.selectPrediction(prediction);}
    catch(error){throw normalizeError(error,"places_details_unavailable");}
  }
  public cancelPendingSearch():void{core.cancel();}
  public clearCache():void{core.cancel();}
  public dispose():void{core.cancel();}
}
export const placesService=PlacesService.getInstance();
