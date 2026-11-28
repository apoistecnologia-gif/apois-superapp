// HML operational boundary: exact projection and confirmed transitions only.
type Json=Record<string,unknown>;
type Result={status:number;body:Json};
type Send=(body:Json)=>Promise<Result>;
export type Visibility="offered"|"accepted"|"queued";
export const uuid=(v:unknown):v is string=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const object=(v:unknown):v is Json=>!!v&&typeof v==="object"&&!Array.isArray(v);
const exact=(v:unknown,k:string[]):v is Json=>object(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const finite=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v);
const time=(v:unknown):v is string=>typeof v==="string"&&Number.isFinite(Date.parse(v));
const nullable=(v:unknown,fn:(v:unknown)=>boolean)=>v===null||fn(v);
const text=(v:unknown):v is string=>typeof v==="string"&&v.length<=8192;
const latitude=(v:unknown)=>finite(v)&&Math.abs(v)<=90;
const longitude=(v:unknown)=>finite(v)&&Math.abs(v)<=180;
const point=(v:unknown):v is Json=>object(v)&&latitude(v["lat"])&&longitude(v["lng"])&&Object.entries(v).every(([k,x])=>["lat","lng"].includes(k)||(k==="order"?Number.isInteger(x):["label","address","place_id","source"].includes(k)&&nullable(x,text)));
const keys=["id","driver_id","status","category","origin","destination","intermediates","origin_name","destination_name","origin_lat","origin_lng","destination_lat","destination_lng","estimated_price","distance_km","duration_min","payment_method","created_at","updated_at","queued_after_ride_id","queued_at","request_expires_at","search_expires_at"];
const active=["motorista_a_caminho","motorista_chegou","em_viagem"];
const stages=[...active,"queued","finalizada","cancelada_motorista","cancelada_passageiro","released"];
const fail=():never=>{throw Error("Resposta da corrida não confirmada. Atualize antes de repetir a ação.");};
export function parseDriverRide({status,body:b}:Result,rideId:string,driverId:string,now=Date.now()){
 if(!uuid(rideId)||!uuid(driverId)||status!==200||!exact(b,["ok","visibility","generation","ride"])||b["ok"]!==true)return fail();
 const r=b["ride"],visibility=b["visibility"];
 if(!exact(r,keys)||r["id"]!==rideId||r["category"]!=="carros"||r["payment_method"]!=="cash"||!point(r["origin"])||!point(r["destination"])||!Array.isArray(r["intermediates"])||r["intermediates"].length!==0||!text(r["origin_name"])||!text(r["destination_name"])||!latitude(r["origin_lat"])||!longitude(r["origin_lng"])||!latitude(r["destination_lat"])||!longitude(r["destination_lng"])||!finite(r["estimated_price"])||r["estimated_price"]<0||!nullable(r["distance_km"],finite)||!nullable(r["duration_min"],finite)||!time(r["created_at"])||!time(r["updated_at"])||!nullable(r["queued_after_ride_id"],uuid)||!nullable(r["queued_at"],time)||!nullable(r["request_expires_at"],time)||!nullable(r["search_expires_at"],time))return fail();
 if(visibility==="offered"){
  if(b["generation"]!==null||r["driver_id"]!==null||r["status"]!=="procurar_motorista"||!time(r["request_expires_at"])||!time(r["search_expires_at"])||Date.parse(r["request_expires_at"])<=now||Date.parse(r["search_expires_at"])<=now)return fail();
 }else if(visibility==="queued"){
  if(!uuid(b["generation"])||r["driver_id"]!==driverId||r["status"]!=="procurar_motorista"||!uuid(r["queued_after_ride_id"]))return fail();
 }else if(visibility==="accepted"){
  if(!uuid(b["generation"])||r["driver_id"]!==driverId||!active.includes(String(r["status"])))return fail();
 }else return fail();
 return {ride:r,visibility:visibility as Visibility,generation:b["generation"] as string|null};
}
export function createLifecycle({send,driverId,now=Date.now}:{send:Send;driverId:string;now?:()=>number}){
 if(!uuid(driverId))return fail();
 const read=async(rideId:string)=>parseDriverRide(await send({action:"ride",rideId}),rideId,driverId,now());
 const recover=async(rideId:string)=>{
  if(!uuid(rideId))return fail();
  const {status,body:b}=await send({action:"recover",rideId});
  if(status!==200||!exact(b,["ok","rides"])||b["ok"]!==true||!Array.isArray(b["rides"])||b["rides"].length>1)return fail();
  const r=b["rides"][0];if(!r)return null;
  if(!exact(r,["rideId","state"])||r["rideId"]!==rideId||!stages.includes(String(r["state"])))return fail();
  return String(r["state"]);
 };
 const statusOf=async(rideId:string)=>{
  const {status,body:b}=await send({action:"status",rideId});
  if(status!==200||!exact(b,["ok","rideId","state"])||b["ok"]!==true||b["rideId"]!==rideId||!["queued","accepted","rejected","offered","unavailable"].includes(String(b["state"])))return fail();
  return String(b["state"]);
 };
 let pending=false;
 async function mutate<T>(rideId:string,fn:()=>Promise<T>){if(!uuid(rideId)||pending)return fail();pending=true;try{return await fn();}finally{pending=false;}}
 return {
  read,recover,
  async discover(){
   const {status,body:b}=await send({action:"discover"});
   if(status!==200||!exact(b,["ok","rides"])||b["ok"]!==true||!Array.isArray(b["rides"])||b["rides"].length>10)return fail();
   const refs=b["rides"].map(v=>{if(!exact(v,["rideId","state"])||!uuid(v["rideId"])||!["offered","accepted","queued"].includes(String(v["state"])))return fail();return {id:v["rideId"],state:v["state"]};});
   if(new Set(refs.map(r=>r.id)).size!==refs.length||refs.filter(r=>r.state==="accepted").length>1||refs.filter(r=>r.state==="queued").length>1)return fail();
   const rows:Awaited<ReturnType<typeof read>>[]=[];
   // A changed scope between discovery and read requires another complete poll.
   for(const ref of refs){const row=await read(ref.id);if(row.visibility!==ref.state)return fail();rows.push(row);}
   return rows;
  },
  accept:(id:string)=>mutate(id,async()=>{
   const before=await statusOf(id);
   if(before==="accepted"||before==="queued"){const r=await read(id);if(r.visibility!==before)return fail();return r.ride;}
   if(before!=="offered")return fail();
   try{
    const {status,body:b}=await send({action:"accept",rideId:id});
    if(status===200&&exact(b,["ok","rideId","status","queued"])&&b["ok"]===true&&b["rideId"]===id&&typeof b["queued"]==="boolean"&&b["status"]===(b["queued"]?"procurar_motorista":"motorista_a_caminho")){
     const r=await read(id);if(r.visibility===(b["queued"]?"queued":"accepted"))return r.ride;
    }
   }catch{/* read-only reconciliation, never automatically resend */}
   const after=await statusOf(id);if(after!=="accepted"&&after!=="queued")return fail();const row=await read(id);if(row.visibility!==after)return fail();return row.ride;
  }),
  reject:(id:string)=>mutate(id,async()=>{
   const before=await statusOf(id);if(before==="rejected")return;if(before!=="offered")return fail();
   try{const {status,body:b}=await send({action:"reject",rideId:id});if(status===200&&exact(b,["ok","rideId","action","offered"])&&b["ok"]===true&&b["rideId"]===id&&["offered","offer_still_active","no_candidate_yet","expired"].includes(String(b["action"]))&&Number.isInteger(b["offered"])&&Number(b["offered"])>=0&&Number(b["offered"])<=5)return;}catch{}
   if(await statusOf(id)!=="rejected")return fail();
  }),
  stage:(action:"arrive"|"start",id:string,pin?:string)=>mutate(id,async()=>{
   if(action==="start"&&!/^\d{4}$/.test(pin??""))throw Error("Digite os quatro dígitos do PIN.");
   const target=action==="arrive"?"motorista_chegou":"em_viagem",prior=await recover(id);
   if(prior===target)return;
   if(prior!==(action==="arrive"?"motorista_a_caminho":"motorista_chegou"))return fail();
   let result:Result|null=null;
   try{result=await send({action,rideId:id,...(action==="start"?{pin}:{})});}catch{}
   if(result){
    const {status,body:b}=result;
    if(status===200&&exact(b,["ok","rideId","state"])&&b["ok"]===true&&b["rideId"]===id&&b["state"]===target)return;
    if(action==="start"&&status===409&&b["ok"]===false){
     if(exact(b,["ok","error_code","remainingAttempts"])&&b["error_code"]==="invalid_pin"&&Number.isInteger(b["remainingAttempts"])&&Number(b["remainingAttempts"])>=1&&Number(b["remainingAttempts"])<=4)throw Error("PIN incorreto. Restam "+b["remainingAttempts"]+" tentativas.");
     if(exact(b,["ok","error_code","retryAfterSeconds"])&&b["error_code"]==="pin_locked"&&Number.isInteger(b["retryAfterSeconds"])&&Number(b["retryAfterSeconds"])>=1&&Number(b["retryAfterSeconds"])<=300)throw Error("PIN bloqueado. Aguarde "+b["retryAfterSeconds"]+" segundos.");
    }
   }
   if(await recover(id)!==target)return fail();
  }),
  cancel:(id:string,reason:string,noShow=false)=>mutate(id,async()=>{
   const r=reason.trim();if(r.length<3||r.length>240||/[\u0000-\u001f\u007f-\u009f]/.test(r))throw Error("Informe o motivo do cancelamento.");
   const prior=await recover(id),target=noShow?"cancelada_motorista":"released";
   if(prior===target)return;
   if(!prior||!(noShow?prior==="motorista_chegou":["motorista_a_caminho","motorista_chegou","queued"].includes(prior)))return fail();
   try{const {status,body:b}=await send({action:noShow?"no_show":"cancel",rideId:id,reason:r});if(status===200&&exact(b,["ok","rideId","state"])&&b["ok"]===true&&b["rideId"]===id&&b["state"]===(noShow?"cancelada_motorista":"procurar_motorista"))return;}catch{}
   if(await recover(id)!==target)return fail();
  }),
  finish:(id:string)=>mutate(id,async()=>{
   const prior=await recover(id);if(prior==="finalizada")return;if(prior!=="em_viagem")return fail();
   try{const {status,body:b}=await send({action:"finish_operational",rideId:id});if(status===200&&exact(b,["ok","rideId","state","queueAction","queueRideId"])&&b["ok"]===true&&b["rideId"]===id&&b["state"]==="finalizada"&&["none","promoted","released"].includes(String(b["queueAction"]))&&(b["queueAction"]==="none"?b["queueRideId"]===null:uuid(b["queueRideId"])&&b["queueRideId"]!==id))return;}catch{}
   if(await recover(id)!=="finalizada")return fail();
  })
 };
}
