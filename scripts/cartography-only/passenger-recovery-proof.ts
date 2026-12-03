// Local recovery UI grant, not a new backend authorization mechanism.
export type RecoveryGrant = { userId:string; accessToken:string; expiresAt:number };
type SessionShape = { user?:{id?:string}; access_token?:string } | null | undefined;
export function parseRecoveryCallback(raw:string,webOrigin?:string):{code:string;flowId?:string}|null {
 try {
  const u=new URL(raw);
  const native=u.protocol==="br.com.apois.app:"&&u.hostname==="auth"&&u.pathname==="/corridas-reset"&&!u.port;
  const web=Boolean(webOrigin)&&u.protocol==="https:"&&u.origin===webOrigin&&u.hash.split("?")[0]==="#/redefinir-senha";
  if ((!native&&!web)||u.username||u.password)return null;
  const params=new URLSearchParams(u.search);
  const fragment=native?u.hash.slice(1):u.hash.split("?").slice(1).join("?");
  if(fragment)new URLSearchParams(fragment).forEach((v,k)=>params.append(k,v));
  for(const k of ["access_token","refresh_token","error","error_code","error_description"])if(params.has(k))return null;
  const codes=params.getAll("code"), types=params.getAll("type"), flows=params.getAll("sb_flow_id");
  if(codes.length!==1||!codes[0]?.trim()||types.length>1||(types.length===1&&types[0]!=="recovery")||flows.length>1||(flows.length===1&&!flows[0]?.trim()))return null;
  return {code:codes[0],...(flows[0]?{flowId:flows[0]}:{})};
 }catch{return null;}
}
export function recoveryGrant(data:{session?:SessionShape;redirectType?:unknown}|null,now=Date.now()):RecoveryGrant|null{
 const session=data?.session;
 if(data?.redirectType!=="recovery"||!session?.user?.id||!session.access_token)return null;
 return {userId:session.user.id,accessToken:session.access_token,expiresAt:now+5*60_000};
}
export function matchesRecoveryGrant(grant:RecoveryGrant|null,session:SessionShape,now=Date.now()):boolean{
 return Boolean(grant&&now<grant.expiresAt&&now>=grant.expiresAt-5*60_000&&session?.user?.id===grant.userId&&session?.access_token===grant.accessToken);
}
