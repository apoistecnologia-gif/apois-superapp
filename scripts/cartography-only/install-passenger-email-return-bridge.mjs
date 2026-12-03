import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {parseEmailReturn,digestEmailValue,RETURN_KEY} from "./passenger-email-return.ts";
// Compiles the exact pure parser into the native bridge; no token storage/exchange.
const body=(target)=>`<script data-apois-corridas-email-return-v1>
(()=>{
 const parseEmailReturn=${parseEmailReturn.toString()};
 const digestEmailValue=${digestEmailValue.toString()};
 const returnKey=${JSON.stringify(RETURN_KEY)};
 const seenKey="apois-superapp:corridas-email-return-seen-v1";
 let handling=new Set();
 async function accept(raw){
  const notice=parseEmailReturn(raw);
  if(!notice||handling.has(raw))return;
  handling.add(raw);
  try{
   const digest=await digestEmailValue(raw);
   const seen=JSON.parse(sessionStorage.getItem(seenKey)||"[]");
   if(Array.isArray(seen)&&seen.includes(digest))return;
   sessionStorage.setItem(seenKey,JSON.stringify([digest,...(Array.isArray(seen)?seen:[])].slice(0,20)));
   sessionStorage.setItem(returnKey,JSON.stringify(notice));
   if(window.location.hash==="#/login"&&${JSON.stringify(target)}==="./index.html#/login")window.location.reload();
   else window.location.replace(${JSON.stringify(target)});
  }catch{/* fail closed; never hand credentials to another product */}
  finally{handling.delete(raw);}
 }
 const app=window.Capacitor?.Plugins?.App;
 if(app){
  Promise.resolve(app.addListener("appUrlOpen",({url})=>{void accept(url);})).catch(()=>undefined);
  Promise.resolve(app.getLaunchUrl()).then(result=>{if(result?.url)void accept(result.url);}).catch(()=>undefined);
 }
})();
</script>`;
const root=resolve(process.argv[2]);assert.ok(root.endsWith("/superapp/shell/dist"));
const welcome=resolve(root,"index.html"),module=resolve(root,"modules/corridas/index.html");
let w=readFileSync(welcome,"utf8"),m=readFileSync(module,"utf8");
assert.ok(w.includes("APOIS_CORRIDAS_ONLY_CLIENT_BOOT_V1"));
const anchor="if(path==='corridas-confirm')return go(login);";
assert.equal(w.split(anchor).length,2);
w=w.replace(anchor,"/* Dedicated Corridas email-return bridge owns confirmation. */");
for(const [p,s,target] of [[welcome,w,"./modules/corridas/index.html#/login"],[module,m,"./index.html#/login"]]){
 assert.ok(!s.includes("data-apois-corridas-email-return-v1"));
 assert.equal(s.split("</body>").length,2);
 const snippet=body(target);new Function(snippet.slice(snippet.indexOf(">")+1,snippet.lastIndexOf("</script>")));
 writeFileSync(p,s.replace("</body>",()=>snippet+"\n</body>"));
}
console.log("CORRIDAS_EMAIL_RETURN_BRIDGE_INSTALLED_NO_ENTREGAS_OR_GOOGLE_CHANGE");
