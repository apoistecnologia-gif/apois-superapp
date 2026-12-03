// HML-PAX-013: ephemeral, account-scoped pickup intention. No GPS writes.
export type PickupPoint={latitude:number;longitude:number};
export type ManualPickupPoint=PickupPoint&{label:string;formattedAddress:string;placeId:string};
export type PickupChoice={account:string|null;revision:number;point:ManualPickupPoint|null};
export const emptyPickupChoice:PickupChoice={account:null,revision:0,point:null};
export function chooseManualPickup(previous:PickupChoice,account:string|null,point:ManualPickupPoint&{source:string}):PickupChoice{
 if(!account||point.source!=="map_selection"||!Number.isFinite(point.latitude)||!Number.isFinite(point.longitude)||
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
