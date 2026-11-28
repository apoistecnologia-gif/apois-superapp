// Validate the existing restricted mobile read contract, not arbitrary PostgREST rows.
export const uuid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const exact=(v:unknown,keys:string[]):v is Record<string,unknown>=>record(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(v,k));
const fail=():never=>{throw Error("ride_unavailable")};
export function parseProfile(status:number,b:unknown,subject:string){
 if(status===401||status===403)throw Error("unauthorized");
 if(!uuid(subject)||status!==200||!exact(b,["ok","profile"])||b["ok"]!==true||!exact(b["profile"],["id","auth_user_id"]))throw Error("profile_unavailable");
 const p=b["profile"];
 if(!uuid(p["id"])||p["auth_user_id"]!==subject)throw Error("profile_unavailable");
 return {id:p["id"],auth_user_id:subject};
}
const rideKeys=["id","driver_id","status","category","origin","destination","intermediates","origin_name","destination_name","origin_lat","origin_lng","destination_lat","destination_lng","estimated_price","distance_km","duration_min","payment_method","created_at","updated_at","queued_after_ride_id","queued_at","passenger_id","accepted_at","encoded_polyline","driver_name","driver_photo","driver_phone","driver_vehicle_model","driver_vehicle_color","driver_vehicle_plate","driver_rating","driver_latitude","driver_longitude","driver_heading","driver_arrived_at","started_at","completed_at","cancelled_at"];
const assigned=["motorista_a_caminho","motorista_chegou","em_viagem"];
const terminal=["finalizada","cancelada_passageiro","cancelada_motorista","expired"];
const finite=(x:unknown):x is number=>typeof x==="number"&&Number.isFinite(x);
const point=(x:unknown)=>record(x)&&finite(x["lat"])&&Math.abs(x["lat"])<=90&&finite(x["lng"])&&Math.abs(x["lng"])<=180;
const time=(x:unknown)=>typeof x==="string"&&Number.isFinite(Date.parse(x));
export function parseRide(status:number,b:unknown,owner:string,rideId?:string){
 if(status===401||status===403)throw Error("unauthorized");
 if(!uuid(owner)||(rideId!==undefined&&!uuid(rideId))||status!==200||!exact(b,["ok","ride","generation"])||b["ok"]!==true)return fail();
 if(b["ride"]===null){if(rideId||b["generation"]!==null)return fail();return null;}
 const r=b["ride"];
 if(!exact(r,rideKeys)||!uuid(r["id"])||r["passenger_id"]!==owner||(rideId&&r["id"]!==rideId))return fail();
 const stage=r["status"];
 if(typeof stage!=="string"||!["procurar_motorista",...assigned,...terminal].includes(stage)||(!rideId&&terminal.includes(stage)))return fail();
 if(r["category"]!=="carros"||r["payment_method"]!=="cash"||!point(r["origin"])||!point(r["destination"])||!Array.isArray(r["intermediates"])||r["intermediates"].length!==0||!finite(r["estimated_price"])||r["estimated_price"]<0||!time(r["created_at"])||!time(r["updated_at"]))return fail();
 if(!["origin_name","destination_name"].every(k=>typeof r[k]==="string"&&String(r[k]).trim().length>0))return fail();
 if(assigned.includes(stage)?(!uuid(r["driver_id"])||!uuid(b["generation"])):b["generation"]!==null)return fail();
 if(stage==="procurar_motorista"&&r["driver_id"]!==null)return fail();
 return {ride:r,generation:typeof b["generation"]==="string"?b["generation"]:undefined};
}
export function parsePin(status:number,b:unknown,rideId:string,driverId:string,generation:string){
 if(![rideId,driverId,generation].every(uuid)||status!==200||!exact(b,["ok","rideId","driverId","generation","pin"])||b["ok"]!==true||b["rideId"]!==rideId||b["driverId"]!==driverId||b["generation"]!==generation||typeof b["pin"]!=="string"||!/^\d{4}$/.test(b["pin"]))throw Error("pin_unavailable");
 return b["pin"];
}
