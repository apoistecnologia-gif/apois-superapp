export type EmailReturnKind="confirm"|"change";
export type EmailReturn={kind:EmailReturnKind;state:"returned"|"rejected";at:number};
export type EmailIntent={userId:string;emailHash:string;at:number};
export const RETURN_KEY="apois-superapp:corridas-email-return-v1";
export const INTENT_KEY="apois-superapp:corridas-email-change-intent-v1";
export const CHANGE_CALLBACK="br.com.apois.app://auth/corridas-email-change";
export function parseEmailReturn(raw:string,now=Date.now()):EmailReturn|null {
 try{
  const u=new URL(raw);
  if(u.protocol!=="br.com.apois.app:"||u.hostname!=="auth"||u.username||u.password||u.port)return null;
  const kind=u.pathname==="/corridas-confirm"?"confirm":u.pathname==="/corridas-email-change"?"change":null;
  if(!kind)return null;
  const p=new URLSearchParams(u.search);new URLSearchParams(u.hash.slice(1)).forEach((v,k)=>p.append(k,v));
  const rejected=["error","error_description","error_code","access_token","refresh_token"].some(k=>p.has(k))||p.getAll("code").length>1;
  return {kind,state:rejected?"rejected":"returned",at:now};
 }catch{return null;}
}
export function readEmailReturn(value:string|null,now=Date.now()):EmailReturn|null{
 try{const r=JSON.parse(value??"null");if(!r||!["confirm","change"].includes(r.kind)||!["returned","rejected"].includes(r.state)||!Number.isFinite(r.at)||now-r.at<0||now-r.at>120_000)return null;return {kind:r.kind,state:r.state,at:r.at};}catch{return null;}
}
export async function digestEmailValue(value:string):Promise<string>{
 const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));
 return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
}
export async function makeEmailIntent(userId:string,email:string):Promise<EmailIntent>{
 return {userId,emailHash:await digestEmailValue(email.trim().toLowerCase()),at:Date.now()};
}
export async function emailChangeVerified(intent:EmailIntent|null,user:{id:string;email?:string;email_confirmed_at?:string}|null,now=Date.now()):Promise<boolean>{
 if(!intent||!user||!user.email||!user.email_confirmed_at||intent.userId!==user.id||!Number.isFinite(intent.at)||now-intent.at<0||now-intent.at>24*60*60_000)return false;
 return intent.emailHash===await digestEmailValue(user.email.trim().toLowerCase());
}
