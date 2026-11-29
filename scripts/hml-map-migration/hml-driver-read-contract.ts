// Existing HML driver profile is a deliberately restricted projection.
const uuid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const exact=(v:unknown,keys:string[]):v is Record<string,unknown>=>record(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(v,k));
const finite=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v);
const approvals=["pendente","em_analise","aprovado","reprovado","bloqueado","suspenso"] as const;
const subscriptions=["teste","active","ativa","inactive","overdue","pending","suspended"] as const;
type Approval=typeof approvals[number];type Subscription=typeof subscriptions[number];
const fail=():never=>{throw Error("driver_profile_unavailable")};
export function parseDriverProfile(status:number,b:unknown,subject:string){
 if(status===401||status===403)throw Error("unauthorized");
 if(!uuid(subject)||status!==200||!exact(b,["ok","profile"])||b["ok"]!==true)return fail();
 const p=b["profile"];
 if(!exact(p,["id","user_id","auth_user_id","category","approval_status","subscription_status","hml_test_presence_authorized","is_online","current_lat","current_lng","current_heading","current_speed","last_location_at"])||!uuid(p["id"])||!uuid(p["user_id"])||p["auth_user_id"]!==subject||typeof p["is_online"]!=="boolean"||typeof p["hml_test_presence_authorized"]!=="boolean")return fail();
 if(!approvals.includes(p["approval_status"] as Approval)||p["subscription_status"]!==null&&!subscriptions.includes(p["subscription_status"] as Subscription)||p["category"]!==null&&typeof p["category"]!=="string")return fail();
 const lat=p["current_lat"],lng=p["current_lng"],heading=p["current_heading"],speed=p["current_speed"],timestamp=p["last_location_at"];
 if((lat===null)!==(lng===null)||lat!==null&&(!finite(lat)||Math.abs(lat)>90)||lng!==null&&(!finite(lng)||Math.abs(lng)>180)||heading!==null&&(!finite(heading)||heading<0||heading>360)||speed!==null&&(!finite(speed)||speed<0)||timestamp!==null&&(typeof timestamp!=="string"||!Number.isFinite(Date.parse(timestamp))))return fail();
 return {id:p["id"],user_id:p["user_id"],auth_user_id:subject,category:p["category"] as string|null,approval_status:p["approval_status"] as Approval,subscription_status:p["subscription_status"] as Subscription|null,is_online:p["is_online"],hml_test_presence_authorized:p["hml_test_presence_authorized"],current_lat:lat as number|null,current_lng:lng as number|null,current_heading:heading as number|null,current_speed:speed as number|null,last_location_at:timestamp as string|null};
}
type State="offered"|"accepted"|"queued";
export function parseDiscovery(status:number,b:unknown){
 if(status!==200||!exact(b,["ok","rides"])||b["ok"]!==true||!Array.isArray(b["rides"])||b["rides"].length>10)throw Error("ride_unavailable");
 const rows=b["rides"].map(v=>{
 if(!exact(v,["rideId","state"])||!uuid(v["rideId"])||!["offered","accepted","queued"].includes(String(v["state"])))throw Error("ride_unavailable");
 return {rideId:v["rideId"],state:v["state"] as State};
 });
 if(new Set(rows.map(x=>x.rideId)).size!==rows.length||rows.filter(x=>x.state==="accepted").length>1||rows.filter(x=>x.state==="queued").length>1)throw Error("ride_unavailable");
 return rows;
}
export function parseAssignedRide(status:number,b:unknown,rideId:string,driverId:string){
 if(status!==200||!exact(b,["ok","visibility","generation","ride"])||b["ok"]!==true||b["visibility"]!=="accepted"||!uuid(b["generation"]))throw Error("ride_unavailable");
 const r=b["ride"];
 if(!record(r)||r["id"]!==rideId||r["driver_id"]!==driverId||!uuid(rideId)||!uuid(driverId)||!["motorista_a_caminho","motorista_chegou","em_viagem"].includes(String(r["status"]))||r["category"]!=="carros"||r["payment_method"]!=="cash"||["security_code","passenger_id","request_key","share_token","provider_payment_id","final_price"].some(k=>Object.prototype.hasOwnProperty.call(r,k)))throw Error("ride_unavailable");
 const a=r["origin_lat"],o=r["origin_lng"],d=r["destination_lat"],l=r["destination_lng"];
 if(!finite(a)||Math.abs(a)>90||!finite(o)||Math.abs(o)>180||!finite(d)||Math.abs(d)>90||!finite(l)||Math.abs(l)>180)throw Error("ride_unavailable");
 return {id:rideId,status:String(r["status"]),origin_lat:a,origin_lng:o,destination_lat:d,destination_lng:l};
}

// This is an explicitly time-limited HML GPS test, not document or payment approval.
export function hmlPresenceBlock(p:{approval_status:unknown;subscription_status:unknown;category:unknown;hml_test_presence_authorized?:unknown}):string|null{
 if(p.approval_status!=="aprovado")return "Cadastro não aprovado para homologação.";
 if(!["active","ativa","teste"].includes(String(p.subscription_status)))return "Conta de teste sem elegibilidade confirmada.";
 if(!["carros","carro","car"].includes(String(p.category)))return "Categoria não autorizada para este teste.";
 if(p.hml_test_presence_authorized!==true)return "Teste de disponibilidade ainda não autorizado ou expirado. Solicite a liberação HML.";
 return null;
}
