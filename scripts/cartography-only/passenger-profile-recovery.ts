// An authenticated profile can request recovery, never grant password reset itself.
type Session={user?:{id?:string};access_token?:string}|null|undefined;
type VerifiedUser={id?:string;email?:string;email_confirmed_at?:string;identities?:{provider?:string}[]};
type Result="requested"|"unsupported"|"session_changed"|"unavailable";
type Dependencies={
 session:()=>Promise<{session:Session;error?:unknown}>;
 user:(token:string)=>Promise<{user:VerifiedUser|null;error?:unknown}>;
 request:(email:string,redirect:string)=>Promise<{error?:unknown}>;
 current:()=>boolean;
};
export async function requestProfileRecovery(expectedId:string,native:boolean,webOrigin:string,d:Dependencies):Promise<Result>{
 try{
  if(!expectedId||!d.current())return "session_changed";
  const first=await d.session();
  const token=first.session?.access_token;
  if(!d.current()||first.error||!token||first.session?.user?.id!==expectedId)return "session_changed";
  const verified=await d.user(token);
  if(!d.current()||verified.error||verified.user?.id!==expectedId)return "session_changed";
  const email=verified.user.email?.trim().toLowerCase();
  if(!email||!verified.user.email_confirmed_at||!verified.user.identities?.some(i=>i.provider==="email"))return "unsupported";
  let redirect="br.com.apois.app://auth/corridas-reset";
  if(!native){
   const origin=new URL(webOrigin);
   if(origin.protocol!=="https:"||origin.origin!==webOrigin)return "unavailable";
   redirect=origin.origin+"/#/redefinir-senha";
  }
  const fresh=await d.session();
  if(!d.current()||fresh.error||fresh.session?.user?.id!==expectedId||fresh.session?.access_token!==token)return "session_changed";
  const result=await d.request(email,redirect);
  if(!d.current())return "session_changed";
  const after=await d.session();
  if(!d.current()||after.error||after.session?.user?.id!==expectedId||after.session?.access_token!==token)return "session_changed";
  return result.error?"unavailable":"requested";
 }catch{return "unavailable";}
}
