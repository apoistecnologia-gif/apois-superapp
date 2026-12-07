// HML-PAX-013: ephemeral, account-scoped pickup intention. No GPS writes.
export type PickupPoint={latitude:number;longitude:number};
export type ManualPickupPoint=PickupPoint&{label:string;formattedAddress:string;placeId:string};
export type PickupChoice={account:string|null;revision:number;point:ManualPickupPoint|null};
export const emptyPickupChoice:PickupChoice={account:null,revision:0,point:null};
export function chooseManualPickup(previous:PickupChoice,account:string|null,point:ManualPickupPoint&{source:string}):PickupChoice{
 if(!account||(point.source!=="map_selection"&&!(point.source==="ibge_cnefe_address"&&/^cnefe2022:address:[0-9]{7}:[0-9]+:[0-4]$/.test(point.placeId)&&confirmedAddressNumber(point.formattedAddress)))||!Number.isFinite(point.latitude)||!Number.isFinite(point.longitude)||
 Math.abs(point.latitude)>90||Math.abs(point.longitude)>180||!point.label.trim()||!point.formattedAddress.trim()||!point.placeId.trim())throw Error("Confirme um ponto válido no mapa.");
 return {account,revision:previous.revision+1,point:{latitude:point.latitude,longitude:point.longitude,label:point.label,formattedAddress:point.formattedAddress,placeId:point.placeId}};
}
export function clearPickupChoice(previous:PickupChoice):PickupChoice{
 return previous.point?{account:null,revision:previous.revision+1,point:null}:previous;
}
export function resolvePickup<T extends PickupPoint>(choice:PickupChoice,account:string|null,gps:T|null){
 const manual=account&&choice.account===account?choice.point:null;
 return {manual,point:manual??gps,intent:JSON.stringify([account,choice.revision,manual?"manual":"gps"])};
}
export function currentPickupRoute(routeIntent:string,pickupIntent:string,manual:ManualPickupPoint|null,origin:{lat:number;lng:number}|null):boolean{
 return routeIntent===pickupIntent&&(!manual||!!origin&&origin.lat===manual.latitude&&origin.lng===manual.longitude);
}

 // HML-PAX-001/010: an authenticated empty/ambiguous reverse lookup is not an
 // address. Only a deliberate second confirmation of the very same visible pin
 // may retain the coordinates, with an honest non-address label. No eligibility.
 export type MapPoint={lat:number;lng:number};
 export type MapSession={user:{id:string};access_token:string};
 export type UnmappedOffer={point:MapPoint;account:string;token:string;requestId:number;expiresAt:number};
 export const UNMAPPED_LABEL="Ponto no mapa — endereço não identificado";
 const validMapPoint=(p:MapPoint|null)=>!!p&&Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&p.lat>=-18.6&&p.lat<=-1&&p.lng>=-46.8&&p.lng<=-34.5;
 const samePoint=(a:MapPoint,b:MapPoint)=>a.lat===b.lat&&a.lng===b.lng;
 export function offerUnmappedPoint(point:MapPoint,session:MapSession,requestId:number,now=Date.now()):UnmappedOffer{
  if(!validMapPoint(point)||!session.user.id||!session.access_token||!Number.isSafeInteger(requestId)||!Number.isFinite(now))throw Error("geocode_invalid_coordinates");
  return {point:{...point},account:session.user.id,token:session.access_token,requestId,expiresAt:now+120000};
 }
 export function acceptsUnmappedPoint(offer:UnmappedOffer|null,point:MapPoint,session:MapSession,requestId:number,now=Date.now()){
  return !!offer&&validMapPoint(point)&&samePoint(offer.point,point)&&offer.account===session.user.id&&offer.token===session.access_token&&requestId===offer.requestId+1&&Number.isFinite(now)&&now>=offer.expiresAt-120000&&now<=offer.expiresAt;
 }
 export function canOfferUnmappedPoint(error:unknown,savingFavorite:boolean){
  return !savingFavorite&&error instanceof Error&&error.message==="geocode_empty_result";
 }
 export function unmappedReference(){return {label:UNMAPPED_LABEL,address:UNMAPPED_LABEL,subLabel:"",components:{}};}

// Keep the ride reference tied to the selected route, never a stale GPS address.
export function ridePickupName(origin:{lat:number;lng:number}|null,point:PickupPoint|null,label:string|null|undefined):string{
 const fallback="Ponto de embarque no mapa — endereço não identificado";
 if(!origin||!point||![origin.lat,origin.lng,point.latitude,point.longitude].every(Number.isFinite))return fallback;
 const distance=Math.hypot((origin.lat-point.latitude)*111320,(origin.lng-point.longitude)*111320*Math.cos(origin.lat*Math.PI/180));
 if(distance>40)return fallback;
 const value=label?.trim();
 return value&&!/^(origem|carregando\.{0,3}|buscando sua localização\.{0,3})$/i.test(value)?value:fallback;
}


// Explicit user reference, never a geocoder claim or a change to the pin.
export function normalizeAddressNumber(raw:unknown):string|null{
 if(typeof raw!=="string")return null;
 const v=raw.trim();
 if(/^s\s*\/\s*n$/i.test(v))return "s/n";
 return /^[0-9]{1,8}[A-Za-z]?$/.test(v)?v.toUpperCase():null;
}
const numberSuffix=/ · Nº informado: ([0-9]{1,8}[A-Za-z]?|s\/n)$/i;
export function confirmedAddressNumber(value:unknown):string|null{
 return typeof value==="string"?normalizeAddressNumber(value.match(numberSuffix)?.[1]):null;
}
export function withConfirmedAddressNumber<T extends {label:string;formattedAddress:string}>(details:T,raw:string):T{
 const number=normalizeAddressNumber(raw);
 if(!number)throw Error("address_number_required");
 const suffix=" · Nº informado: "+number;
 return {...details,label:details.label.replace(numberSuffix,"")+suffix,formattedAddress:details.formattedAddress.replace(numberSuffix,"")+suffix};
}
