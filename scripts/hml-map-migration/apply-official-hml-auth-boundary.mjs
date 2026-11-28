// Apply only to the reconstructed official HML sources, never to upstream source repos.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
const [kind,root]=process.argv.slice(2);
assert.ok(["passenger","driver"].includes(kind) && root);
const base=path.dirname(fileURLToPath(import.meta.url));
const file=(p)=>path.join(root,"src",p);
const changes=new Map();
function edit(p, transform){
  const before=fs.readFileSync(file(p),"utf8");
  const after=transform(before);
  assert.notEqual(before,after,p);
  changes.set(p,after);
}
function once(s,a,b){
  assert.equal(s.split(a).length,2,"unexpected baseline anchor: "+a);
  return s.replace(a,b);
}
edit("integrations/supabase/client.ts",s=>{
  s=once(s,"function isNewSupabaseApiKey", 'import { requireHmlOrigin, createHmlAuthFetch, '+(kind==="passenger"?"HML_PASSENGER_STORAGE_KEY":"HML_DRIVER_STORAGE_KEY")+' } from "./hml-auth-boundary";\n\nfunction isNewSupabaseApiKey');
  s=once(s,"return fetch(input, { ...init, headers });","return createHmlAuthFetch()(input, { ...init, headers });");
  if(kind==="passenger"){
    s=once(s,'storageKey: "apois-superapp-corridas-auth-v1",','storageKey: HML_PASSENGER_STORAGE_KEY,');
    s=once(s,"detectSessionInUrl: true,","detectSessionInUrl: false,");
  }else{
    s=once(s,"import.meta.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL","import.meta.env.VITE_SUPABASE_URL");
    s=once(s,"import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY","import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY");
    s=once(s,"persistSession: true,","storageKey: HML_DRIVER_STORAGE_KEY,\n      detectSessionInUrl: false,\n      persistSession: true,");
  }
  return once(s,"return createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {","requireHmlOrigin(SUPABASE_URL);\n  if (!SUPABASE_PUBLISHABLE_KEY || SUPABASE_PUBLISHABLE_KEY.startsWith('sb_secret_')) throw new Error('Chave pública HML inválida.');\n  return createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {");
});
if(kind==="passenger"){
  edit("hooks/use-auth.tsx",s=>{
    // A snapshot is not verified authentication. Let the SDK restore the isolated HML session.
    s=once(s,'const SUPERAPP_CORRIDAS_AUTH_STORAGE_KEY = "apois-superapp-corridas-auth-v1";','import { HML_PASSENGER_STORAGE_KEY } from "@/integrations/supabase/hml-auth-boundary";\nconst SUPERAPP_CORRIDAS_AUTH_STORAGE_KEY = HML_PASSENGER_STORAGE_KEY;');
    s=once(s,'const persistedBootSession = typeof window !== "undefined" ? readPersistedSessionSnapshot() : null;','const persistedBootSession: Session | null = (() : Session | null => null)();');
    // remove now-unused snapshot reader (no pre-auth trust in local storage)
    const start=s.indexOf("const readPersistedSessionSnapshot");
    const end=s.indexOf("const persistedBootSession",start);
    assert.ok(start>=0&&end>start);
    s=s.slice(0,start)+s.slice(end);
    s=once(s,'import { HML_PASSENGER_STORAGE_KEY } from "@/integrations/supabase/hml-auth-boundary";\nconst SUPERAPP_CORRIDAS_AUTH_STORAGE_KEY = HML_PASSENGER_STORAGE_KEY;\n','');
    return s;
  });
  edit("services/destinations/destination-storage.ts",s=>{
    s=once(s,'const SUPERAPP_CORRIDAS_AUTH_STORAGE_KEY = "apois-superapp-corridas-auth-v1";','import { HML_PASSENGER_STORAGE_KEY } from "@/integrations/supabase/hml-auth-boundary";\nconst SUPERAPP_CORRIDAS_AUTH_STORAGE_KEY = HML_PASSENGER_STORAGE_KEY;');
    assert.equal(s.split("apois:passageiro:").length,3);
    return s.replaceAll("apois:passageiro:","apois:hml:passageiro:");
  });
}else{
  edit("lib/driverLocalSignOut.ts",s=>{
    s=once(s,'import { supabase } from "@/integrations/supabase/client";','import { supabase } from "@/integrations/supabase/client";\nimport { requireHmlOrigin, HML_DRIVER_STORAGE_KEY } from "@/integrations/supabase/hml-auth-boundary";');
    const start=s.indexOf("  const projectRef ="), end=s.indexOf("  let signOutError",start);
    assert.ok(start>=0&&end>start);
    s=s.slice(0,start)+"  requireHmlOrigin(configuredUrl);\n\n"+s.slice(end);
    return once(s,'const sessionKey = "sb-" + projectRef + "-auth-token";','const sessionKey = HML_DRIVER_STORAGE_KEY;');
  });
}

// Validate all anchors before writing anything.
const added="integrations/supabase/hml-auth-boundary.ts";
assert.ok(!fs.existsSync(file(added)));
changes.set(added,fs.readFileSync(path.join(base,"hml-auth-boundary.ts"),"utf8"));
for(const [name,content] of changes)fs.writeFileSync(file(name),content);
console.log(kind.toUpperCase()+"_OFFICIAL_HML_AUTH_BOUNDARY_PATCH_APPLIED_SOURCE_QA_ONLY");
