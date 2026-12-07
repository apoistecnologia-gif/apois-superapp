import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,copyFileSync,realpathSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=realpathSync(process.argv[2]),here=dirname(fileURLToPath(import.meta.url));
assert.ok(root.endsWith('/.work/partner-motorista'));
const file=p=>resolve(root,'src',p);
const read=p=>readFileSync(file(p),'utf8');
const write=(p,s)=>writeFileSync(file(p),s);
function once(s,a,b){assert.equal(s.split(a).length,2,'session anchor '+a);return s.replace(a,()=>b)}
const client='integrations/supabase/client.ts',app='routes/motorista.app.tsx',login='routes/motorista.login.tsx',profile='lib/driverProfile.ts';
copyFileSync(resolve(here,'driver-session-continuity.ts'),file('lib/driver-session-continuity.ts'));
let c=read(client);
c='import {Capacitor,registerPlugin} from "@capacitor/core";\nimport {driverSessionStorage} from "@/lib/driver-session-continuity";\n'+c;
c=once(c,"  return createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {",[
 '  // Keep the SDK default key and original WebView origin across APK upgrades.',
 '  const url = new URL(SUPABASE_URL);',
 '  const sessionKey = "sb-"+url.hostname.split(".")[0]+"-auth-token";',
 '  const native = registerPlugin<{session():Promise<{accessToken?:string;refreshToken?:string}>}>("DriverLocation");',
 '  const storage = typeof window === "undefined" ? undefined : Capacitor.isNativePlatform() && Capacitor.getPlatform()==="android" ? driverSessionStorage(window.localStorage,sessionKey,url.origin+"/auth/v1",()=>native.session()) : window.localStorage;',
 '  return createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {'
].join('\n'));
c=once(c,"storage: typeof window !== 'undefined' ? localStorage : undefined,","storage,\n      storageKey: sessionKey,");
assert.ok(c.includes('persistSession: true')&&c.includes('autoRefreshToken: true'));
write(client,c);
let a=read(app);
a='import {resolveDriverUser} from "@/lib/driver-session-continuity";\n'+a;
a=once(a,'      const { data: u } = await supabase.auth.getUser();\n      if (!u.user) { navigate({ to: "/motorista/login" }); return; }',[
 '      const resolved=await resolveDriverUser(supabase.auth);',
 '      if(resolved.state==="signed_out"){navigate({to:"/motorista/login",replace:true});return;}',
 '      if(resolved.state==="unavailable"){setStatusBlock("Não foi possível verificar sua sessão. Confira a conexão e reabra o aplicativo.");return;}',
 '      const u={user:resolved.user};'
].join('\n'));
write(app,a);
let l=read(login);
// Recovery and OAuth callbacks must run before any automatic session redirect.
l='import {redirect as resumeRedirect} from "@tanstack/react-router";\n'+l;
l=once(l,'export const Route = createFileRoute("/motorista/login")({',[
 'export const Route = createFileRoute("/motorista/login")({',
 '  beforeLoad:async()=>{',
 '    if(typeof window==="undefined")return;',
 '    const fragment=window.location.hash;',
 '    const search=window.location.search;',
 '    if(/(?:code|access_token|refresh_token|error|type)=/.test(search+fragment)||/redefinir-senha|recuperar-senha/i.test(fragment))return;',
 '    try{if(window.sessionStorage.getItem("apois-parceiro:motorista-google-url")||window.sessionStorage.getItem("apois-parceiro:motorista-recovery-url"))return;}catch{return;}',
 '    let destination:"/motorista/app"|"/motorista/status"|null=null;',
 '    try{',
 '      const {data,error}=await supabase.auth.getSession();',
 '      if(error||!data.session)return;',
 '      const verified=await supabase.auth.getUser();',
 '      if(verified.error||!verified.data.user||verified.data.user.id!==data.session.user.id)return;',
 '      const result=await loadDriverProfile();',
 '      if(result.ok)destination=result.profile.approval_status==="aprovado"?"/motorista/app":"/motorista/status";',
 '    }catch{return;}',
 '    if(destination)throw resumeRedirect({to:destination,replace:true});',
 '  },'
].join('\n'));
write(login,l);
let p=read(profile);
p=once(p,'  if (sessionError || !sessionData.session) return { ok: false, reason: "no_session" };','  if (sessionError) return { ok:false, reason:"error", message:"Não foi possível verificar sua sessão. Confira a conexão." };\n  if (!sessionData.session) return { ok:false, reason:"no_session" };');
write(profile,p);
console.log('APOIS_DRIVER_SESSION_CONTINUITY_V1: preserved storage key, same session reconciliation, verified login resume, no logout on network failure');
