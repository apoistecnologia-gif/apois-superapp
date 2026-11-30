// Pinned transport candidate. Never use SUPABASE_DB_URL or admin credentials.
import postgres from "npm:postgres@3.4.7";
import type {SqlConnection,SqlTx} from "./sql_store.ts";
const PROJECT="tbbzkrfupmqdywnzgnms";
const LOGIN="apois_esri_quota_login";
export function connectionOptions(host:string,password:string,ca?:string){
 if(host!=="db."+PROJECT+".supabase.co"&&!/^aws-[0-9]+-sa-east-1\.pooler\.supabase\.com$/.test(host))throw Error("db_host");
 if(!/^[0-9a-f]{64}$/.test(password))throw Error("db_credential");
 if(ca!==undefined&&(!ca.includes("-----BEGIN CERTIFICATE-----")||ca.length>32768))throw Error("db_ca");
 return {host,port:5432,database:"postgres",username:host.startsWith("db.")?LOGIN:LOGIN+"."+PROJECT,password,
  ssl:{rejectUnauthorized:true,servername:host,...(ca?{ca}:{})},max:1,prepare:false,connect_timeout:4,idle_timeout:5,max_lifetime:60,
  onnotice:()=>{},debug:false} as const;
}
export function createPrivateConnection(host:string,password:string,ca?:string):SqlConnection{
 const sql=postgres(connectionOptions(host,password,ca));
 return {async transaction<T>(work:(tx:SqlTx)=>Promise<T>):Promise<T>{
  const value=await sql.begin(async tx=>{
   await tx`SET LOCAL ROLE apois_esri_quota_runtime`;
   await tx`SET LOCAL statement_timeout = '2500ms'`;
   await tx`SET LOCAL lock_timeout = '1500ms'`;
   await tx`SET LOCAL search_path = ''`;
   const check=await tx`SELECT current_user::text AS role, session_user::text AS login`;
   if(check.length!==1||check[0].role!=="apois_esri_quota_runtime"||check[0].login!==LOGIN)throw Error("unexpected_db_identity");
   const result=await work({query:async(query,args)=>Array.from(await tx.unsafe(query,[...args]))});
   return {value:result};
  });
  return value.value;
 }};
}
