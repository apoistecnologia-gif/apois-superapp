import type {Identity} from "./authority.ts";
import type {Proof,RouteRequest,TargetRequest,TargetReader} from "./core.ts";
const BASE="https://tbbzkrfupmqdywnzgnms.supabase.co";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export interface ProofReader {read(actor:string,session:string,q:RouteRequest):Promise<Proof|null>; target?(actor:string,session:string,q:TargetRequest):Promise<Proof|null>}
function claims(token:string){
 try{
  const p=token.split(".");if(p.length!==3||p.some(x=>!x||!/^[A-Za-z0-9_-]+$/.test(x)))return null;
  const d=p[1].replace(/-/g,"+").replace(/_/g,"/");
  const v=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(Uint8Array.from(atob(d.padEnd(Math.ceil(d.length/4)*4,"=")),c=>c.charCodeAt(0))));
  return v;
 }catch{return null}
}
// Never trust decoded claims by themselves. Original Auth service must accept
// the exact token and return the matching user, then private SQL checks session.
export class OriginalIdentity implements Identity,TargetReader{
 constructor(private key:string,private proof:ProofReader,private send:typeof fetch=fetch,private clock=Date.now){
  if(!key||key.length>8192||(!key.startsWith("sb_publishable_")&&claims(key)?.role!=="anon"))throw Error("publishable_key_required");
 }
 async verify(auth:string,q:RouteRequest):Promise<Proof|null>{return this.authenticate(auth,q,(actor,session)=>this.proof.read(actor,session,q))}
 async target(auth:string,q:TargetRequest):Promise<Proof|null>{return this.authenticate(auth,q,(actor,session)=>this.proof.target?.(actor,session,q)??Promise.resolve(null))}
 private async authenticate(auth:string,q:TargetRequest,read:(actor:string,session:string)=>Promise<Proof|null>):Promise<Proof|null>{
  try{
   if(!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(auth)||auth.length>8192)return null;
   const token=auth.slice(7),c=claims(token),now=this.clock()/1000;
   if(!c||c.iss!==BASE+"/auth/v1"||c.role!=="authenticated"||c.aud!=="authenticated"||c.is_anonymous===true||
    typeof c.sub!=="string"||!UUID.test(c.sub)||typeof c.session_id!=="string"||!UUID.test(c.session_id)||
    !Number.isSafeInteger(c.exp)||c.exp<=now+20)return null;
   const res=await this.send(BASE+"/auth/v1/user",{headers:{Authorization:auth,apikey:this.key,Accept:"application/json"},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(4000)});
   if(!res.ok||res.redirected||res.url&&res.url!==BASE+"/auth/v1/user"||!res.headers.get("content-type")?.includes("application/json")||!res.body)return null;
   const r=res.body.getReader();let bytes=0;const decoder=new TextDecoder("utf-8",{fatal:true});let raw="";
   try{while(true){const {done,value}=await r.read();if(done)break;bytes+=value.length;if(bytes>65536){await r.cancel();return null}raw+=decoder.decode(value,{stream:true})}raw+=decoder.decode()}finally{r.releaseLock()}
   const user=JSON.parse(raw);if(user.id!==c.sub||user.is_anonymous===true||c.exp<=this.clock()/1000+15)return null;
   const p=await read(c.sub,c.session_id);
   if(!p||p.actor!==c.sub||p.session!==c.session_id||p.ride!==q.ride||p.phase!==q.phase)return null;
   return p;
  }catch{return null}
 }
}
