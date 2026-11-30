// Encrypt per-grant proof + request in the existing private database.
// No bearer, OAuth token or secret key in the encrypted payload. AAD binds hash.
// Caller must independently revalidate proof and authorization on each request.
import type {DurableGrant} from "./core.ts";
const encode=(v:Uint8Array)=>btoa(String.fromCharCode(...v)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
function decode(s:string){if(!/^[A-Za-z0-9_-]+$/.test(s))throw Error("base64url");const v=atob(s.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(s.length/4)*4,"="));return Uint8Array.from(v,c=>c.charCodeAt(0))}
export async function grantCipher(secret:string){
 const raw=decode(secret);if(raw.length!==32||encode(raw)!==secret)throw Error("grant_key");
 const key=await crypto.subtle.importKey("raw",raw,{name:"AES-GCM"},false,["encrypt","decrypt"]);raw.fill(0);
 const aad=(hash:string)=>{if(!/^[0-9a-f]{64}$/.test(hash))throw Error("hash");return new TextEncoder().encode("apois-esri-grant-v1:"+hash)};
 return {
 async seal(hash:string,g:DurableGrant){const iv=crypto.getRandomValues(new Uint8Array(12));const plain=new TextEncoder().encode(JSON.stringify({q:g.q,proof:g.proof,expiresMs:g.expiresMs}));if(plain.length>4096)throw Error("payload");const c=new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:aad(hash)},key,plain));const out=new Uint8Array(iv.length+c.length);out.set(iv);out.set(c,iv.length);return encode(out)},
 async open(hash:string,sealed:string):Promise<DurableGrant|null>{try{if(sealed.length>8192)return null;const v=decode(sealed);if(v.length<29||encode(v)!==sealed)return null;const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:v.slice(0,12),additionalData:aad(hash)},key,v.slice(12));return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(plain)) as DurableGrant}catch{return null}}
 }
}
