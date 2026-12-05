// REVIEW/HML: no network or credentials in this policy module.
type ScopeResult = { kind: "missing_ride" } | { kind: "unavailable" } | { kind: "allowed"; users: string[] };
type ScopeLookup = (ride: string, event: string, users: string[]) =>
  PromiseLike<{ data: unknown; error: unknown }>;
export async function scopePushRecipients(event: string, ride: string | undefined, users: string[], lookup: ScopeLookup): Promise<ScopeResult> {
  if ((event === "driver.new_ride_request" || event.startsWith("ride.")) && !ride) return { kind: "missing_ride" };
  if (!ride) return { kind: "allowed", users: [...users] };
  try {
    const { data, error } = await lookup(ride, event, [...users]);
    if (error || !Array.isArray(data) || data.some(id => typeof id !== "string")) return { kind: "unavailable" };
    const permitted = new Set(data);
    return { kind: "allowed", users: users.filter(id => permitted.has(id)) };
  } catch {
    return { kind: "unavailable" };
  }
}
export function canonicalPushData(extra: Record<string, string>, event: string, url: string, ride?: string): Record<string, string> {
  return { ...extra, event, url, ride_id: ride ?? "" };
}

 // Pure configuration checks: do not make OAuth/FCM requests or expose credential values.
 export const GOOGLE_FCM_TOKEN_URI="https://oauth2.googleapis.com/token";
 export type FirebaseAccount={project_id:string;client_email:string;private_key:string;token_uri?:string};
 export function firebaseConfigurationStatus(value:unknown,expectedProject:string){
   const a=value&&typeof value==="object"?value as Record<string,unknown>:{};
   const validProject=(v:unknown)=>typeof v==="string"&&/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(v);
   const project=validProject(a.project_id);
   const expected=validProject(expectedProject);
   const projectMatches=project&&expected&&a.project_id===expectedProject;
   const email=typeof a.client_email==="string"&&/^[^\s@]+@[^\s@]+$/.test(a.client_email);
   const privateKey=typeof a.private_key==="string"&&a.private_key.includes("-----BEGIN PRIVATE KEY-----")&&a.private_key.includes("-----END PRIVATE KEY-----");
   const tokenUri=a.token_uri===undefined||a.token_uri===GOOGLE_FCM_TOKEN_URI;
   return {project,email,privateKey,expected,projectMatches,tokenUri,ready:projectMatches&&email&&privateKey&&tokenUri};
 }
 export function requireFirebaseConfiguration(value:unknown,expectedProject:string):FirebaseAccount{
   if(!firebaseConfigurationStatus(value,expectedProject).ready)throw Error("firebase_configuration_unconfirmed");
   return value as FirebaseAccount;
 }

export type PushTokenSnapshot={id:string;user_id:string;updated_at:string};
export type PushDeliveryEligibility="eligible"|"stale"|"unavailable";
type DeliveryLookup=(id:string,owner:string,updatedAt:string)=>PromiseLike<{data:unknown;error:unknown}>;
export async function checkPushDeliveryEligibility(row:PushTokenSnapshot,lookup:DeliveryLookup):Promise<PushDeliveryEligibility>{
 if(!row.id||!row.user_id||!row.updated_at)return "unavailable";
 try{
  const {data,error}=await lookup(row.id,row.user_id,row.updated_at);
  if(error||typeof data!=="boolean")return "unavailable";
  return data?"eligible":"stale";
 }catch{return "unavailable";}
}

type LookupPage={data:unknown;count:unknown;error:unknown};
export type PushPreference={user_id:string;ride_updates:boolean;ride_requests:boolean};
export type PushTokenRow=PushTokenSnapshot&{token:string};
function completePage(page:LookupPage):unknown[]|null{
 if(page.error||!Array.isArray(page.data)||typeof page.count!=="number"||!Number.isSafeInteger(page.count)||page.count!==page.data.length)return null;
 return page.data;
}
function record(value:unknown):Record<string,unknown>|null{
 return value!==null&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,unknown>:null;
}
function nonempty(value:unknown):value is string{return typeof value==="string"&&value.trim().length>0;}
export function completePushPreferences(page:LookupPage,owners:string[]):PushPreference[]|null{
 const rows=completePage(page);if(!rows)return null;
 const allowed=new Set(owners),seen=new Set<string>(),result:PushPreference[]=[];
 for(const value of rows){
  const row=record(value);
  if(!row||!nonempty(row.user_id)||!allowed.has(row.user_id)||seen.has(row.user_id)||typeof row.ride_updates!=="boolean"||typeof row.ride_requests!=="boolean")return null;
  seen.add(row.user_id);result.push({user_id:row.user_id,ride_updates:row.ride_updates,ride_requests:row.ride_requests});
 }
 return result;
}
export function completePushTokens(page:LookupPage,owners:string[]):PushTokenRow[]|null{
 const rows=completePage(page);if(!rows)return null;
 const allowed=new Set(owners),ids=new Set<string>(),tokens=new Set<string>(),result:PushTokenRow[]=[];
 for(const value of rows){
  const row=record(value);
  if(!row||!nonempty(row.id)||!nonempty(row.user_id)||!allowed.has(row.user_id)||!nonempty(row.token)||!nonempty(row.updated_at)||ids.has(row.id)||tokens.has(row.token))return null;
  ids.add(row.id);tokens.add(row.token);result.push({id:row.id,user_id:row.user_id,token:row.token,updated_at:row.updated_at});
 }
 return result;
}
