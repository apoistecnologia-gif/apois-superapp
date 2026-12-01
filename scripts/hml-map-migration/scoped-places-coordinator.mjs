// Optional original PlacesService coordinator, no UI registration or deployment.
// Regional OSM remains the default. Explicit municipality is required for IBGE.
export const CNEFE_MUNICIPALITIES=Object.freeze([
 Object.freeze({code:'2611101',label:'Petrolina – PE'}),
 Object.freeze({code:'2918407',label:'Juazeiro – BA'}),
 Object.freeze({code:'2208007',label:'Picos – PI'}),
 Object.freeze({code:'2205003',label:'Itainópolis – PI'}),
]);
const cities=new Set(CNEFE_MUNICIPALITIES.map(c=>c.code));
export function createScopedPlacesCoordinator({regional,cnefe,enabled=false}={}){
 if(!regional||typeof regional.cancel!=='function'||typeof regional.searchPredictions!=='function'||typeof regional.selectPrediction!=='function')throw Error('places_configuration_missing');
 if(enabled&&(!cnefe||typeof cnefe.cancel!=='function'||typeof cnefe.searchPredictions!=='function'||typeof cnefe.selectPrediction!=='function'))throw Error('places_configuration_missing');
 let city=null,epoch=0,allowed=new Set();
 function cancel(){epoch++;allowed.clear();regional.cancel();cnefe?.cancel();}
 function setMunicipality(next){
  if(next!==null&&(!enabled||!cities.has(next)))throw Error('places_municipality_required');
  if(city!==next){cancel();city=next;}
 }
 return {cancel,setMunicipality,getMunicipality:()=>city,
 async searchPredictions(q,bias){
  cancel();
  const version=epoch,scope=city;
  const results=scope===null?await regional.searchPredictions(q,bias):await cnefe.searchPredictions(q,scope,bias);
  if(version!==epoch||scope!==city)throw Error('places_cancelled');
  if(!Array.isArray(results)||results.length>20||!results.every(r=>typeof r?.placeId==='string'&&(scope===null?/^osm:node:[1-9][0-9]{0,23}$/:/^cnefe2022:street:[a-f0-9]{32}$/).test(r.placeId)))throw Error('places_invalid_response');
  allowed=new Set(results.map(r=>r.placeId));
  return results;
 },
 async selectPrediction(prediction){
  if(!allowed.has(prediction?.placeId))throw Error('places_details_unavailable');
  const version=epoch,scope=city;
  const details=scope===null?await regional.selectPrediction(prediction):await cnefe.selectPrediction(prediction,scope);
  if(version!==epoch||scope!==city)throw Error('places_cancelled');
  if(details?.placeId!==prediction.placeId||details.eligibleForRide!==false||details.source!==(scope===null?'osm_regional':'ibge_cnefe_street')||scope!==null&&details.requiresConfirmation!==true)throw Error('places_invalid_location');
  return details;
 }};
}
