import {connectionOptions} from "./postgres_transport.ts";
Deno.test("restrict host, login, port and TLS",()=>{
 const p="a".repeat(64),a=connectionOptions("db.tbbzkrfupmqdywnzgnms.supabase.co",p),b=connectionOptions("aws-0-sa-east-1.pooler.supabase.com",p);
 if(a.username!=="apois_esri_quota_login"||b.username!=="apois_esri_quota_login.tbbzkrfupmqdywnzgnms"||a.port!==5432||a.ssl.rejectUnauthorized!==true||a.prepare!==false)throw Error("options");
 for(const host of ["evil.example","aws-0-us-east-1.pooler.supabase.com","db.tbbzkrfupmqdywnzgnms.supabase.co.evil.example"]){let denied=false;try{connectionOptions(host,p)}catch{denied=true}if(!denied)throw Error("host accepted")}
});
