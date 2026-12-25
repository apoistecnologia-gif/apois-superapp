import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const validPoint = (p: any) =>
  p && finite(p.lat) && finite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180;
const rounded = (n: number) => Math.round(n * 100) / 100;

function haversineKm(a: any, b: any) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s1 = Math.sin(dLat / 2), s2 = Math.sin(dLng / 2);
  const aa = s1*s1 + Math.cos(a.lat*Math.PI/180)*Math.cos(b.lat*Math.PI/180)*s2*s2;
  return 2 * R * Math.asin(Math.sqrt(aa));
}

async function authUser(req: Request) {
  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const anon = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  const authorization = req.headers.get("authorization") ?? "";
  const client = createClient(url, anon, { global: { headers: { Authorization: authorization } } });
  const { data, error } = await client.auth.getUser();
  return error ? null : data.user;
}


const APOIS_ROUTE_URL="https://cartografia-hml.apoisbrasil.com.br/maps/v1/route";
type Point={lat:number;lng:number};
type RegionalRouteRequest={origin:Point;destination:Point;intermediates?:Point[];stops?:Point[]};
type RegionalRouteResult={distanceMeters:number;durationSeconds:number;encodedPolyline:string;provider:"valhalla";steps:{lat:number;lng:number;distanceMeters:number;instruction:string}[]};
type Session={access_token:string;user:{id:string}};
const object=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const routeFinite=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v);
const point=(v:unknown):v is Point & Record<string,unknown>=>object(v)&&routeFinite(v['lat'])&&routeFinite(v['lng'])&&v['lat']>=-18.6&&v['lat']<=-1&&v['lng']>=-49.0&&v['lng']<=-34.5;
const positive=(v:unknown):v is number=>routeFinite(v)&&v>0;
const fail=():never=>{throw Error("regional_route_invalid");};
const uuid=(v:unknown):v is string=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const exact=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const meters=(a:Point,b:Point)=>{const r=Math.PI/180,x=Math.sin((a.lat-b.lat)*r/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin((a.lng-b.lng)*r/2)**2;return 12742017.6*Math.asin(Math.sqrt(Math.min(1,Math.max(0,x))));};
function normalizeRegionalRequest(v:RegionalRouteRequest):{origin:Point;destination:Point;stops:Point[]}{
 if(!object(v)||!point(v.origin)||!point(v.destination)||Object.keys(v).some(k=>!["origin","destination","intermediates","stops"].includes(k))||(Object.hasOwn(v,"intermediates")&&Object.hasOwn(v,"stops")))return fail();
 const stops=Object.hasOwn(v,"intermediates")?v.intermediates:Object.hasOwn(v,"stops")?v.stops:[];
 if(!Array.isArray(stops)||stops.length>3||!stops.every(point))return fail();
 const points=[v.origin,...stops,v.destination].map(({lat,lng})=>({lat,lng}));
 if(points.some((p,i)=>i>0&&meters(p,points[i-1]!)<1))return fail();
 return {origin:points[0]!,destination:points[points.length-1]!,stops:points.slice(1,-1)};
}
function decodeRegionalRoute(value:string):Point[]{
 if(typeof value!=="string"||value.length<4||value.length>2000000)return fail();
 let i=0,lat=0,lng=0;const points:Point[]=[];
 function next(){let n=0,factor=1;for(let j=0;j<7;j++){if(i>=value.length)return fail();const b=value.charCodeAt(i++)-63;if(b<0||b>63)return fail();n+=(b%32)*factor;if(b<32)return n%2?-(n+1)/2:n/2;factor*=32;}return fail();}
 while(i<value.length){lat+=next();lng+=next();const p={lat:lat/1e5,lng:lng/1e5};if(!point(p)||points.length>=100000)return fail();points.push(p);}
 if(points.length<2)return fail();return points;
}
function parseRegionalRoute(raw:unknown,request:RegionalRouteRequest):RegionalRouteResult{
 const req=normalizeRegionalRequest(request);
 if(!object(raw)||!exact(raw,["ok","provider","distanceMeters","distanceKm","durationSeconds","durationMinutes","encodedPolyline","steps"])||raw['ok']!==true||raw['provider']!=="valhalla"||!positive(raw['distanceMeters'])||!positive(raw['distanceKm'])||!positive(raw['durationSeconds'])||!positive(raw['durationMinutes'])||typeof raw['encodedPolyline']!=="string"||!Array.isArray(raw['steps'])||raw['steps'].length>10000)return fail();
 if(Math.abs(raw['distanceMeters']-raw['distanceKm']*1000)>0.01||Math.abs(raw['durationSeconds']-raw['durationMinutes']*60)>0.01)return fail();
 const points=decodeRegionalRoute(raw['encodedPolyline']);
 if(meters(points[0]!,req.origin)>155||meters(points[points.length-1]!,req.destination)>155)return fail();
 let cursor=0;
 for(const stop of req.stops){while(cursor<points.length&&meters(points[cursor]!,stop)>155)cursor++;if(cursor>=points.length)return fail();cursor++;}
 const steps=raw['steps'].map((step:unknown)=>{
  if(!object(step)||!exact(step,["lat","lng","distanceMeters","instruction"])||!point(step)||!routeFinite(step['distanceMeters'])||step['distanceMeters']<0||typeof step['instruction']!=="string"||!step['instruction'].trim()||step['instruction'].length>1000)return fail();
  return {lat:step.lat,lng:step.lng,distanceMeters:step['distanceMeters'],instruction:step['instruction']};
 });
 return {distanceMeters:raw['distanceMeters'],durationSeconds:raw['durationSeconds'],encodedPolyline:raw['encodedPolyline'],provider:"valhalla",steps};
}

async function apoisOfficialRoute(req:Request,origin:Point,destination:Point,stops:Point[]){
 const authorization=req.headers.get("authorization")??"";
 if(!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(authorization)||authorization.length>8192)throw Error("route_unavailable");
 const body=normalizeRegionalRequest({origin,destination,stops});
 const signal=AbortSignal.timeout(11000);
 const response=await fetch(APOIS_ROUTE_URL,{method:"POST",headers:{Authorization:authorization,"Content-Type":"application/json"},body:JSON.stringify(body),redirect:"error",cache:"no-store",signal});
 if(!response.ok||response.redirected||(response.url&&response.url!==APOIS_ROUTE_URL)||!/^application\/json(?:\s*;|$)/i.test(response.headers.get("content-type")??"")||!response.body)throw Error("route_unavailable");
 const limit=8*1024*1024,declared=response.headers.get("content-length");
 if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>limit))throw Error("route_unavailable");
 const reader=response.body.getReader(),chunks:Uint8Array[]=[];let total=0;
 try{for(;;){const {value,done}=await reader.read();if(done)break;total+=value.byteLength;if(total>limit){await reader.cancel();throw Error("route_unavailable")}chunks.push(value);}}
 finally{reader.releaseLock()}
 const bytes=new Uint8Array(total);let off=0;for(const c of chunks){bytes.set(c,off);off+=c.length}
 return parseRegionalRoute(JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes)),body);
}

async function routeMetrics(req:Request,origin:Point,destination:Point,stops:Point[]=[]){
 const r=await apoisOfficialRoute(req,origin,destination,stops);
 // Preserve the established request-ride fare and persisted metric conventions.
 return {distanceKm:rounded(r.distanceMeters/1000),durationMin:Math.max(1,Math.ceil(r.durationSeconds/60)),encodedPolyline:r.encodedPolyline};
}

function extraFare(category: string, tariff: Record<string, number>, details: Record<string, unknown>) {
  const yes = (v: unknown) => v === true || ["sim","yes","true","1"].includes(String(v ?? "").trim().toLowerCase());
  const num = (v: unknown) => { const n = Number(String(v ?? "").replace(",", ".")); return Number.isFinite(n) && n > 0 ? n : 0; };
  let extras = 0;
  if (category === "fretes") {
    if (details.ajudantes === "um") extras += tariff.helper1_fee ?? 0;
    if (details.ajudantes === "dois") extras += tariff.helper2_fee ?? 0;
    if (yes(details.itemPesado)) extras += tariff.heavy_furniture_fee ?? 0;
    if (yes(details.desmontar)) extras += tariff.assembly_fee ?? 0;
    if (yes(details.embalar)) extras += tariff.packing_fee ?? 0;
  }
  if (category === "guincho") {
    if (["utilitario","caminhonete"].includes(String(details.tipoVeiculo))) extras += tariff.heavy_vehicle_fee ?? 0;
    if (yes(details.dificilAcesso)) extras += tariff.difficult_access_fee ?? 0;
    if (yes(details.acidente)) extras += tariff.accident_fee ?? 0;
    if (yes(details.precisaPlataforma)) extras += tariff.platform_fee ?? 0;
    if (yes(details.rodasTravadas)) extras += tariff.locked_wheels_fee ?? 0;
    if (yes(details.garagemSubsolo)) extras += tariff.garage_fee ?? 0;
  }
  if (category === "envios") {
    const weight = num(details.weightKg);
    const max = tariff.max_weight_kg ?? 0;
    if (max > 0 && weight > max) throw new Error("service_weight_exceeds_limit");
    extras += weight * (tariff.per_kg ?? 0);
  }
  return extras;
}

// BHO695: single official fare calculation; preserve deployed request-ride v34 pricing.
function officialFare(rules: any[], category: string, km: number, min: number, details: Record<string, unknown>) {
  const candidates = rules ?? [];
  const rule =
    candidates.find((r: any) => String(r.city ?? "").trim().toLowerCase() === "petrolina") ??
    candidates.find((r: any) => !String(r.city ?? "").trim()) ??
    candidates[0];
  if (!rule) throw new Error("tariff_not_found");

  const fields = [
    "base_fare","min_fare","per_km","per_min","helper1_fee","helper2_fee","heavy_furniture_fee",
    "assembly_fee","packing_fee","difficult_access_fee","stair_fee","heavy_vehicle_fee","accident_fee",
    "platform_fee","locked_wheels_fee","garage_fee","max_weight_kg","per_kg"
  ];
  const tariff: Record<string, number> = {};
  for (const key of fields) {
    const n = Number(rule[key]);
    if (Number.isFinite(n)) tariff[key] = n;
  }
  const baseRaw = (tariff.base_fare ?? 0) + (tariff.per_km ?? 0) * km + (tariff.per_min ?? 0) * min;
  const base = Math.max(tariff.min_fare ?? 0, baseRaw);
  const extra = extraFare(category, tariff, details);
  const total = rounded(base + extra);
  if (!(total > 0) || !Number.isSafeInteger(Math.round(total*100))) throw new Error("tariff_invalid");
  return {total,base:rounded(base),extrasTotal:rounded(extra),minimumPriceApplied:base>baseRaw};
}

async function loadFare(admin: any, categoryId: string, category: string, km: number, min: number, details: Record<string, unknown>) {
  const {data:rules,error}=await admin.from("tariff_rules").select("*").eq("category_id",categoryId).eq("is_active",true);
  if(error)throw error;
  return officialFare(rules??[],category,km,min,details).total;
}

// APOIS_BACKEND_UNIFIED_DISPATCH_V1: all initial and retried offers use the
// same CAS/eligibility/FCM engine as driver rejection and cron recovery.
async function dispatch(ride: { id: string; candidate_driver_ids?: unknown }, requestedMode: "initial" | "redispatch" = "initial"): Promise<string[]> {
  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!url || !key) throw new Error("dispatch_configuration_missing");
  const mode = requestedMode === "redispatch" &&
    Array.isArray(ride.candidate_driver_ids) && ride.candidate_driver_ids.length > 0
    ? "redispatch" : "initial";
  const response = await fetch(url + "/functions/v1/dispatch-ride", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + key,
      apikey: key,
      "content-type": "application/json",
    },
    body: JSON.stringify({ ride_id: ride.id, mode }),
  });
  const payload = await response.json().catch(() => ({})) as {
    ok?: boolean; offered_user_ids?: unknown;
  };
  if (!response.ok || payload.ok !== true) {
    // Request creation has already committed; recovery scans the same row.
    throw new Error("dispatch_deferred");
  }
  // dispatch-ride owns notification delivery; never push this offer twice.
  return Array.isArray(payload.offered_user_ids)
    ? payload.offered_user_ids.filter((id): id is string => typeof id === "string").slice(0, 5)
    : [];
}


// BHO696: signed official quote, bound to verified account/session and canonical intent.
// The terminal RPC consumes the quote UUID atomically with the real ride insert.
const quoteUuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const qEncoder=new TextEncoder(),qDecoder=new TextDecoder("utf-8",{fatal:true});
const qEncode=(b:Uint8Array)=>btoa(String.fromCharCode(...b)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const qDecode=(s:string)=>Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/")+"=".repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));
function qCanonical(v:any,depth=0):any{
 if(depth>12)throw Error("invalid_details");
 if(v===null||typeof v==="boolean"||typeof v==="string"||typeof v==="number"&&Number.isFinite(v))return v;
 if(Array.isArray(v)&&v.length<=64)return v.map(x=>qCanonical(x,depth+1));
 if(object(v)&&Object.keys(v).length<=64&&!Object.keys(v).some(k=>["__proto__","constructor","prototype"].includes(k)))return Object.fromEntries(Object.keys(v).sort().map(k=>[k,qCanonical(v[k],depth+1)]));
 throw Error("invalid_details");
}
function officialIntent(category:string,origin:Point,destination:Point,stops:Point[],details:Record<string,unknown>){
 if(!["carros","motos","envios"].includes(category))throw Error("category_unavailable");
 const normalized=normalizeRegionalRequest({origin,destination,stops});
 const {ride_comfort_preferences:_comfort,...fareDetails}=details;
 const value=qCanonical({category,payment_method:"cash",origin:normalized.origin,destination:normalized.destination,intermediates:normalized.stops,service_details:fareDetails});
 if(JSON.stringify(value).length>16000)throw Error("invalid_details");
 return value;
}
async function officialSession(req:Request,admin:any,actor:string){
 const token=(req.headers.get("authorization")??"").replace(/^Bearer /,"");
 if(token.length>8192||!/^[-\w]+\.[-\w]+\.[-\w]+$/.test(token))throw Error("unauthorized");
 const c=JSON.parse(qDecoder.decode(qDecode(token.split(".")[1])));
 if(c.sub!==actor||!quoteUuid.test(c.session_id??"")||c.role!=="authenticated"||c.aud!=="authenticated"||c.is_anonymous!==false||!Number.isSafeInteger(c.exp)||c.exp*1000<=Date.now()||c.iss!==(Deno.env.get("SUPABASE_URL")??"")+"/auth/v1")throw Error("unauthorized");
 const {data,error}=await admin.rpc("apois_cnefe_lab_session_current_v1",{p_actor:actor,p_session:c.session_id});
 if(error||data!==true)throw Error("unauthorized");
 return {actor,session:c.session_id as string,expires:c.exp*1000 as number};
}
type OfficialSession=Awaited<ReturnType<typeof officialSession>>;
async function officialSigningKey(){
 const hex=Deno.env.get("APOIS_OFFICIAL_QUOTE_SECRET")??"";
 if(!/^[0-9a-f]{64}$/i.test(hex))throw Error("quote_unavailable");
 return crypto.subtle.importKey("raw",Uint8Array.from(hex.match(/../g)!,x=>parseInt(x,16)),{name:"HMAC",hash:"SHA-256"},false,["sign","verify"]);
}
async function officialDigest(session:OfficialSession,intent:unknown,cents:number){
 return qEncode(new Uint8Array(await crypto.subtle.digest("SHA-256",qEncoder.encode(JSON.stringify(qCanonical({purpose:"APOIS_OFFICIAL_RIDE_V1",actor:session.actor,session:session.session,intent,cents}))))));
}
async function issueOfficialQuote(session:OfficialSession,intent:unknown,cents:number){
 const e=Math.min(Date.now()+55000,session.expires),i=crypto.randomUUID();
 if(e<=Date.now()+4000||!Number.isSafeInteger(cents)||cents<=0)throw Error("quote_unavailable");
 const d=await officialDigest(session,intent,cents),body=qEncode(qEncoder.encode(JSON.stringify({v:1,e,i,d})));
 const sig=qEncode(new Uint8Array(await crypto.subtle.sign("HMAC",await officialSigningKey(),qEncoder.encode(body))));
 if(body.length>256)throw Error("quote_unavailable");
 return {quoteToken:body+"."+sig,quoteExpiresAt:e};
}
async function verifyOfficialQuote(token:unknown,session:OfficialSession,intent:unknown,cents:number){
 if(typeof token!=="string"||!/^[A-Za-z0-9_-]{1,256}\.[A-Za-z0-9_-]{43}$/.test(token))throw Error("quote_invalid");
 const [body,sig]=token.split(".");
 if(!await crypto.subtle.verify("HMAC",await officialSigningKey(),qDecode(sig),qEncoder.encode(body)))throw Error("quote_invalid");
 const q=JSON.parse(qDecoder.decode(qDecode(body)));
 if(q.v!==1||!quoteUuid.test(q.i??"")||!Number.isSafeInteger(q.e)||q.e<=Date.now()||q.e>session.expires||q.e>Date.now()+60000||q.d!==await officialDigest(session,intent,cents))throw Error("quote_invalid");
 return {id:q.i as string,expires:q.e as number};
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  try {
    const auth = await authUser(req);
    if (!auth) return json({ error: "unauthorized" }, 401);

    const url = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceRole = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const admin = createClient(url, serviceRole, { auth: { persistSession: false, autoRefreshToken: false } });

    const { data: userRow, error: userError } = await admin
      .from("users")
      .select("id,blocked_at,suspended_until,deleted_at")
      .eq("auth_user_id", auth.id)
      .maybeSingle();
    if (userError) throw userError;
    if (!userRow || userRow.deleted_at) return json({ error: "passenger_not_found" }, 404);
    if (userRow.blocked_at) return json({ error: "passenger_blocked" }, 403);
    if (userRow.suspended_until && new Date(userRow.suspended_until).getTime() > Date.now()) return json({ error: "passenger_suspended" }, 403);

    const { data: wallet } = await admin
      .from("passenger_wallets")
      .select("is_blocked,blocked_reason")
      .eq("passenger_id", userRow.id)
      .maybeSingle();
    if (wallet?.is_blocked) return json({ error: "passenger_debt_block", reason: wallet.blocked_reason }, 403);

    const body = await req.json();
    if(body?.action==="recover"||body?.action==="close_pending"){
      if(!quoteUuid.test(body.request_key??""))return json({ok:false,error_code:"invalid_request_key"},400);
      const session=await officialSession(req,admin,auth.id);
      const {data,error}=await admin.rpc("apois_passenger_request_terminal_v1",{p_action:body.action,p_actor:session.actor,p_session:session.session,p_passenger:userRow.id,p_key:body.request_key});
      if(error||!data)return json({ok:false,error_code:"request_unverified"},409);
      return json({ok:true,...data});
    }
    const signedRequest=body?.quote_token!==undefined;


    if (body?.action === "cancel") {
      const rideId = String(body?.ride_id ?? "").trim();
      if (!rideId) return json({ ok: false, error: "invalid_ride_id" }, 422);

      const { data: ride, error: rideError } = await admin
        .from("rides")
        .select("id,status,passenger_id,cancellation_fee")
        .eq("id", rideId)
        .eq("passenger_id", userRow.id)
        .maybeSingle();
      if (rideError) throw rideError;
      if (!ride) return json({ ok: false, error: "ride_not_found" }, 404);

      const status = String(ride.status ?? "");
      if (["finalizada","cancelada_passageiro","cancelada_motorista"].includes(status)) {
        return json({ ok: true, status, cancellation_fee: Number(ride.cancellation_fee ?? 0) });
      }
      if (!["procurar_motorista","motorista_a_caminho","agendada"].includes(status)) {
        return json({ ok: false, error: "cancellation_not_allowed", status }, 409);
      }

      // BHO1230: delegate the passenger cancellation to the official
      // authenticated RPC so cancelled_by='passenger' satisfies the state
      // machine and fee/Pix/wallet rules remain in service_cancel_passenger_ride.
      const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
      const authorization = req.headers.get("authorization") ?? "";
      if (!anonKey || !authorization) throw new Error("cancel_configuration_missing");
      const passengerClient = createClient(url, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { Authorization: authorization } },
      });
      const { data: cancelledRows, error: cancelError } = await passengerClient.rpc(
        "cancel_own_ride",
        { p_ride_id: rideId },
      );
      if (cancelError) throw cancelError;
      const cancelled = Array.isArray(cancelledRows) ? cancelledRows[0] : cancelledRows;
      if (!cancelled) throw new Error("ride_cancel_unavailable");
      if (cancelled.ok !== true) {
        const code = String(cancelled.status ?? "ride_cancel_failed");
        if (code === "ride_not_found") return json({ ok: false, error: "ride_not_found" }, 404);
        if (code === "cancellation_not_allowed") {
          return json({ ok: false, error: "cancellation_not_allowed", status: String(ride.status ?? "") }, 409);
        }
        return json({ ok: false, error: code, status: String(ride.status ?? "") }, 409);
      }

      return json({
        ok: true,
        status: cancelled.status,
        cancellation_fee: Number(cancelled.cancellation_fee ?? 0),
        ...(cancelled.message ? { message: String(cancelled.message) } : {}),
      });
    }

    if (body?.action === "redispatch") {
      const rideId = String(body?.ride_id ?? "");
      const { data: ride } = await admin.from("rides").select("*").eq("id", rideId).eq("passenger_id", userRow.id).maybeSingle();
      if (!ride) return json({ error: "ride_not_found" }, 404);
      if (ride.status !== "procurar_motorista" || ride.driver_id || ride.accepted_driver_id) {
        return json({ ok: true, rideId: ride.id, candidates: 0, status: ride.status, skipped: "status_changed" });
      }
      if (ride.search_expires_at && new Date(ride.search_expires_at).getTime() <= Date.now()) {
        return json({ ok: true, rideId: ride.id, candidates: 0, status: ride.status, skipped: "search_expired" });
      }
      if (ride.request_expires_at && new Date(ride.request_expires_at).getTime() > Date.now()) {
        return json({ ok: true, rideId: ride.id, candidates: (ride.candidate_driver_ids ?? []).length, status: ride.status, skipped: "offer_active" });
      }
      const ids = await dispatch(ride, "redispatch");
      return json({ ok: true, rideId: ride.id, candidates: ids.length, status: ride.status });
    }

    // O encerramento é responsabilidade do job privado pg_cron. Não atribuir expiração ao passageiro.
    if (!validPoint(body?.origin) || !validPoint(body?.destination)) return json({ error: "invalid_coordinates", message: "Origem ou destino inválido." }, 200);

    const paymentMethod = String(body?.payment_method ?? "").trim().toLowerCase();
    if (!["cash", "credit", "pix"].includes(paymentMethod)) {
      console.error("[request-ride] invalid payment method", {
        received: paymentMethod || "<empty>",
        auth_user_id: auth.id,
      });
      return json({
        ok: false,
        error: "invalid_payment_method",
        error_code: "invalid_payment_method",
        message: "Selecione novamente a forma de pagamento antes de solicitar a corrida.",
      }, 200);
    }

    if (paymentMethod === "pix") {
      const { data: electronicSetting, error: electronicSettingError } = await admin
        .from("app_settings")
        .select("value")
        .eq("key", "finance.ride_electronic_payments_enabled")
        .maybeSingle();
      if (electronicSettingError) throw electronicSettingError;
      const raw = electronicSetting?.value;
      const electronicEnabled =
        raw === true ||
        String(raw ?? "").trim().toLowerCase() === "true" ||
        String(raw ?? "").trim() === "1";
      if (!electronicEnabled) {
        return json({
          ok: false,
          error: "electronic_payments_disabled",
          error_code: "electronic_payments_disabled",
          message: "PIX ainda não está liberado para corridas.",
        }, 200);
      }
    }

    const category = String(body?.category ?? "").trim().toLowerCase();
    const allowed = new Set(["carros","motos","fretes","guincho","envios"]);
    if (!allowed.has(category)) return json({ error: "invalid_category" }, 422);

    const requestKey = /^[0-9a-f-]{36}$/i.test(String(body?.request_key ?? "")) ? String(body.request_key) : crypto.randomUUID();
    const { data: existing } = await admin.from("rides").select("id,status,estimated_price").eq("passenger_id", userRow.id).eq("request_key", requestKey).maybeSingle();
    if (existing && !signedRequest) return json({ ok: true, reused: true, rideId: existing.id, status: existing.status, estimated_price: existing.estimated_price, fare_amount_cents:Math.round(Number(existing.estimated_price)*100),request_key:requestKey });

    const { data: categoryRow, error: categoryError } = await admin.from("ride_categories").select("id,code").eq("code", category).eq("is_active", true).maybeSingle();
    if (categoryError) throw categoryError;
    if (!categoryRow) return json({ error: "category_unavailable" }, 422);

    const intermediates = body?.intermediates ?? body?.stops ?? []; // APOIS_STOPS_BACKEND_V2
    if (!Array.isArray(intermediates) || intermediates.length > 3 || !intermediates.every(validPoint)) {
      return json({ ok: false, error: 'invalid_intermediates', message: 'Paradas inválidas. Confira os endereços.' }, 422);
    }
    const metrics = await routeMetrics(req, body.origin, body.destination, intermediates);
    const details = body?.service_details && typeof body.service_details === "object" && !Array.isArray(body.service_details) ? body.service_details : {};
    const estimatedPrice = await loadFare(admin, categoryRow.id, category, metrics.distanceKm, metrics.durationMin, details);
    // APOIS_PASSENGER_AUDIT_PRICE_V1: server recomputes fare; client quote is only a comparison.
    // Keep optional for legacy APK compatibility until a coordinated deployment.
    const expectedPriceCents = body?.expected_price_cents;
    const authoritativePriceCents = Math.round(estimatedPrice * 100);
    if (expectedPriceCents !== undefined) {
      if (
        typeof expectedPriceCents !== "number" ||
        !Number.isSafeInteger(expectedPriceCents) ||
        expectedPriceCents <= 0
      ) {
        return json({
          ok: false, error_code: "invalid_expected_price",
          message: "Valor de confirmação inválido.",
        }, 422);
      }
      if (expectedPriceCents !== authoritativePriceCents) {
        return json({
          ok: false, error_code: "price_changed",
          message: "O valor da corrida mudou. Revise o preço antes de confirmar.",
          estimated_price: estimatedPrice,
          fare_amount_cents: authoritativePriceCents,
        }, 409);
      }
    }

    const ridePayload = {
      passenger_id: userRow.id,
      category,
      status: "procurar_motorista",
      origin: body.origin,
      destination: body.destination,
      origin_lat: body.origin.lat,
      origin_lng: body.origin.lng,
      destination_lat: body.destination.lat,
      destination_lng: body.destination.lng,
      origin_name: String(body?.origin_name ?? "Origem"),
      destination_name: String(body?.destination_name ?? "Destino"),
      encoded_polyline: metrics.encodedPolyline || null,
      estimated_price: estimatedPrice,
      fare_amount_cents: Math.round(estimatedPrice * 100),
      distance_km: metrics.distanceKm,
      duration_min: metrics.durationMin,
      payment_method: paymentMethod,
      payment_status: "pending",
      payment_provider: null,
      provider_payment_id: null,
      service_details: details,
      intermediates,
      request_key: requestKey,
      pickup_label: body?.pickup_label ?? null,
      pickup_short_label: body?.pickup_short_label ?? null,
      pickup_address: body?.pickup_address ?? null,
      pickup_place_id: body?.pickup_place_id ?? null,
      pickup_source: body?.pickup_source ?? "gps",
      search_expires_at: new Date(Date.now()+180000).toISOString(),
    };
    if(signedRequest){
      if(paymentMethod!=="cash"||body.action!=="create"||!quoteUuid.test(body.request_key??"")||!Number.isSafeInteger(expectedPriceCents)||expectedPriceCents!==authoritativePriceCents)return json({ok:false,error_code:"quote_invalid"},409);
      const session=await officialSession(req,admin,auth.id);
      // A committed replay is retrieved by recover; never dispatch it again.
      const quote=await verifyOfficialQuote(body.quote_token,session,officialIntent(category,body.origin,body.destination,intermediates,details),authoritativePriceCents);
      const {data:result,error:terminalError}=await admin.rpc("apois_passenger_request_terminal_v1",{p_action:"create",p_actor:session.actor,p_session:session.session,p_passenger:userRow.id,p_key:requestKey,p_quote:quote.id,p_expires:quote.expires,p_cents:authoritativePriceCents,p_payload:ridePayload});
      if(terminalError||result?.state!=="committed"||result.cents!==authoritativePriceCents||!quoteUuid.test(result.rideId??""))return json({ok:false,error_code:"request_unverified"},409);
      const {data:committed,error:readError}=await admin.from("rides").select("id,status,fare_amount_cents").eq("id",result.rideId).eq("passenger_id",userRow.id).maybeSingle();
      if(readError||!committed||Number(committed.fare_amount_cents)!==authoritativePriceCents)return json({ok:false,error_code:"request_unverified"},409);
      const ids=result.reused===true?[]:await dispatch(committed).catch(()=>[]);
      return json({ok:true,rideId:committed.id,status:committed.status,candidates:ids.length,reused:result.reused===true,estimated_price:authoritativePriceCents/100,fare_amount_cents:authoritativePriceCents,request_key:requestKey,payment_status:"pending"});
    }
    const {data:ride,error:insertError}=await admin.from("rides").insert(ridePayload).select("*").single();

    if (insertError || !ride) throw insertError ?? new Error("ride_insert_failed");
    const ids = await dispatch(ride).catch((error) => {
      console.error("[request-ride] initial dispatch deferred", error instanceof Error ? error.name : "unknown");
      return [] as string[];
    });

    return json({
      ok: true,
      rideId: ride.id,
      status: ride.status,
      candidates: ids.length,
      estimated_price: estimatedPrice,
      // C-001: os caminhos de reutilização já devolviam esta chave; a criação não.
      // Mantida a mesma forma para que Cliente, Motorista e Admin leiam o valor
      // oficial sem depender de um segundo round-trip de Realtime.
      fare_amount_cents: Math.round(estimatedPrice * 100),
      payment_status: "pending",
    });
  } catch (error) {
    const failure =
      error instanceof Error
        ? { name: error.name, message: error.message, stack: error.stack ?? null }
        : (error && typeof error === "object")
          ? {
              code: "code" in error ? String((error as any).code ?? "") : "",
              message: "message" in error ? String((error as any).message ?? "") : "",
              details: "details" in error ? String((error as any).details ?? "") : "",
              hint: "hint" in error ? String((error as any).hint ?? "") : "",
            }
          : { message: String(error ?? "unknown") };

    console.error("[request-ride] failure", JSON.stringify(failure));
    return json({
      ok: false,
      error: "internal_error",
      error_code: "request_ride_internal_error",
      message: "Não foi possível solicitar a corrida agora.",
    }, 500);
  }
});