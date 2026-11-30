import {makeHandler} from "./core.ts";
import {createPrivateConnection} from "./postgres_transport.ts";
import {grantCipher} from "./grant_cipher.ts";
const handler=makeHandler(null,null);
let checked=false;
async function diagnose(){
 const result={route_client_id_configured:!!Deno.env.get("ESRI_ROUTE_CLIENT_ID")?.trim(),route_client_secret_configured:!!Deno.env.get("ESRI_ROUTE_CLIENT_SECRET")?.trim(),db_password_format:false,grant_key_valid:false,db_connected:false,role_verified:false,disabled_proof_denied:false,stage:"configuration"};
 try{
  const password=Deno.env.get("ESRI_DB_PASSWORD")??"",key=Deno.env.get("ESRI_GRANT_KEY")??"";
  result.db_password_format=/^[0-9a-f]{64}$/.test(password);
  if(!result.db_password_format)return;
  await grantCipher(key);result.grant_key_valid=true;
  // Extract ONLY the hostname of the platform-supplied connection URL.
  // Never use its privileged username/password or log the URL.
  const host=Deno.env.get("ESRI_DB_HOST")??new URL(Deno.env.get("SUPABASE_DB_URL")??"").hostname;
  result.stage="connect";
  const db=createPrivateConnection(host,password,Deno.env.get("ESRI_DB_CA")||undefined);
  await db.transaction(async tx=>{
    result.db_connected=true;
    // Catalog OIDs avoid requiring USAGE on protected schemas merely to test denial.
    result.stage="role_check";
    const rows=await tx.query("SELECT current_user::text AS role,session_user::text AS login,(SELECT has_table_privilege(current_user,c.oid,'SELECT') FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace s ON s.oid=c.relnamespace WHERE s.nspname='public' AND c.relname='rides') AS ride_read, (SELECT has_table_privilege(current_user,c.oid,'SELECT') FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace s ON s.oid=c.relnamespace WHERE s.nspname='auth' AND c.relname='sessions') AS session_read",[]);
    result.role_verified=rows.length===1&&rows[0].role==="apois_esri_quota_runtime"&&rows[0].login==="apois_esri_quota_login"&&rows[0].ride_read===false&&rows[0].session_read===false;
    if(!result.role_verified)throw Error("role");
    result.stage="proof";
    const proof=await tx.query("SELECT * FROM apois_esri_private.pilot_proof($1::uuid,$2::uuid,$3::uuid,$4::text,$5::numeric,$6::numeric)",["11111111-1111-1111-1111-111111111111","22222222-2222-2222-2222-222222222222","33333333-3333-3333-3333-333333333333","PICKUP",-40.5,-9.4]);
    result.disabled_proof_denied=proof.length===0;
  });
  result.stage="complete";
 }catch(e){
  // Only classify known SQLSTATE and network codes, never emit raw errors.
  const code=(e as {code?:unknown})?.code;
  if(code==="28P01"||code==="28000")result.stage="authentication_failed";
  else if(code==="42501")result.stage="permission_denied";
  else if(code==="ENOTFOUND"||code==="EAI_AGAIN")result.stage="dns_failed";
  else if(code==="ECONNREFUSED"||code==="ETIMEDOUT"||code==="CONNECT_TIMEOUT"||code==="ENETUNREACH")result.stage="network_failed";
  else if(code==="UNABLE_TO_VERIFY_LEAF_SIGNATURE"||code==="SELF_SIGNED_CERT_IN_CHAIN"||code==="CERT_HAS_EXPIRED"||code==="ERR_TLS_CERT_ALTNAME_INVALID")result.stage="tls_failed";
 }finally{console.info("APOIS_ESRI_DB_READINESS",JSON.stringify(result))}
}
Deno.serve(async(req)=>{
 // Gateway remains disabled; platform JWT validation stays enabled.
 // Run only on the dashboard's diagnostic request, at most once per isolate.
 if(!checked&&req.method==="POST"&&req.headers.get("x-apois-diagnostic")==="db-readiness"){
  checked=true;await diagnose();
 }
 return handler(req);
});
