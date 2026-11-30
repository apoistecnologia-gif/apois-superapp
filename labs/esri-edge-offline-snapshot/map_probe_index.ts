import {makeHandler} from "./core.ts";
import {createPrivateConnection} from "./postgres_transport.ts";
import {BasemapProvider} from "./map_session.ts";
const closed=makeHandler(null,null);
const STYLE="https://basemapstyles-api.arcgis.com/arcgis/rest/services/styles/v2/styles/arcgis/navigation?f=json&language=pt-BR&echoToken=false";
async function read(req:Request){
 const reader=req.body?.getReader();if(!reader)return null;
 let raw="",n=0;const decoder=new TextDecoder("utf-8",{fatal:true});
 try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>160){await reader.cancel();return null}raw+=decoder.decode(value,{stream:true})}raw+=decoder.decode()}finally{reader.releaseLock()}
 return /^\s*\{\s*"code"\s*:\s*"([0-9a-f]{64})"\s*\}\s*$/.exec(raw)?.[1]??null;
}
async function style(token:string){
 const r=await fetch(STYLE,{method:"GET",headers:{Authorization:"Bearer "+token,Accept:"application/json"},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(10000)});
 if(!r.ok||r.redirected||r.url!==STYLE||!r.body||!r.headers.get("content-type")?.toLowerCase().includes("json"))return false;
 const reader=r.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});let raw="",n=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>8388608){await reader.cancel();return false}raw+=decoder.decode(value,{stream:true})}raw+=decoder.decode()}finally{reader.releaseLock()}
 const v=JSON.parse(raw);
 return v?.version===8&&v.sources&&typeof v.sources==="object"&&Object.keys(v.sources).length>0&&Array.isArray(v.layers)&&v.layers.length>0;
}
Deno.serve(async req=>{
 if(req.method!=="POST"||req.headers.get("x-apois-diagnostic")!=="single-map-probe")return closed(req);
 const result={authorized:false,session_attempted:false,session_started:false,style_verified:false,stage:"authorization"};
 try{
  const code=await read(req);if(!code)return closed(req);
  const hash=[...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(code)))].map(x=>x.toString(16).padStart(2,"0")).join("");
  const id=Deno.env.get("ESRI_MAP_CLIENT_ID")??"",secret=Deno.env.get("ESRI_MAP_CLIENT_SECRET")??"";
  if(!id||!secret||id===Deno.env.get("ESRI_ROUTE_CLIENT_ID")||secret===Deno.env.get("ESRI_ROUTE_CLIENT_SECRET"))return closed(req);
  const provider=new BasemapProvider(id,secret);
  const host=Deno.env.get("ESRI_DB_HOST")??new URL(Deno.env.get("SUPABASE_DB_URL")??"").hostname;
  const db=createPrivateConnection(host,Deno.env.get("ESRI_DB_PASSWORD")??"",Deno.env.get("ESRI_DB_CA")||undefined);
  result.authorized=await db.transaction(async tx=>{const v=await tx.query("SELECT apois_esri_private.consume_map_probe($1::text) AS ok",[hash]);return v.length===1&&v[0].ok===true});
  if(!result.authorized)return closed(req);
  result.stage="session";result.session_attempted=true;
  const session=await provider.issue();result.session_started=true;
  result.stage="style";result.style_verified=await style(session.session_token);
  result.stage=result.style_verified?"complete":"style_rejected";
 }catch{/* no error body, no token, no retry */}
 finally{console.info("APOIS_ESRI_SINGLE_MAP_PROBE",JSON.stringify(result))}
 return closed(req);
});
