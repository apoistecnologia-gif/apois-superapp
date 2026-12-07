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
a='import {resolveDriverUser,createDriverRecoveryLoop} from "@/lib/driver-session-continuity";\n'+a;
a=once(a,'      const { data: u } = await supabase.auth.getUser();\n      if (!u.user) { navigate({ to: "/motorista/login" }); return; }',[
 '      const resolved=await resolveDriverUser(supabase.auth);',
 '      if(!isCurrent())return true;',
 '      if(resolved.state==="signed_out"){navigate({to:"/motorista/login",replace:true});return true;}',
 '      if(resolved.state==="unavailable"){setStatusBlock("Não foi possível verificar sua sessão. Aguardando conexão para tentar novamente.");return false;}',
 '      const u={user:resolved.user};'
].join('\n'));
// Retry only incomplete bootstrap; never restart a healthy active ride.
a=once(a,'  // sessão + aprovação + perfil\n  useEffect(() => {\n    (async () => {',[
 '  // sessão + aprovação + perfil',
 '  useEffect(() => {',
 '    const loop=createDriverRecoveryLoop(async(isCurrent)=>{'
].join('\n'));
a=once(a,'      const result = await loadDriverProfile();\n      if (result.ok) {','      const result = await loadDriverProfile();\n      if(!isCurrent())return true;\n      if (result.ok) {');
a=once(a,'          if (!issues.complete && issues.message) {\n            setStatusBlock(issues.message);\n          }','          if (!issues.complete && issues.message) {\n            setStatusBlock(issues.message);\n          } else { setStatusBlock(null); }');
a=once(a,'      } else if (result.reason === "error") {\n        setStatusBlock("Erro ao carregar cadastro. Tente novamente.");\n      }\n\n    })();\n  }, [navigate]);',[
 '      } else if (result.reason === "error") {',
 '        setStatusBlock("Erro ao carregar cadastro. Aguardando nova tentativa.");',
 '        return false;',
 '      } else if (result.reason === "no_session") { return false; }',
 '      return true;',
 '    });',
 '    const retry=()=>{if(document.visibilityState==="visible")void loop.retry();};',
 '    window.addEventListener("online",retry);',
 '    document.addEventListener("visibilitychange",retry);',
 '    const timer=window.setInterval(retry,15000);',
 '    void loop.retry();',
 '    return()=>{loop.dispose();window.clearInterval(timer);window.removeEventListener("online",retry);document.removeEventListener("visibilitychange",retry);};',
 '  }, [navigate]);'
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
// Retire the older native reconciliation that compared only user ID and
// expiration, then called setSession (a second independent refresh path).
const nativePath='lib/driverNativeLocation.ts';
let n=read(nativePath);
const nativeStart=n.indexOf('function decodeJwtClaims('),nativeEnd=n.indexOf('async function ensureForegroundLocationPermission()',nativeStart);
assert.ok(nativeStart>=0&&nativeEnd>nativeStart&&n.slice(nativeStart,nativeEnd).includes('supabase.auth.setSession('),'legacy native refresh path');
n=n.slice(0,nativeStart)+n.slice(nativeEnd);
n=once(n,'  await adoptNewerNativeSession();\n','  // The SDK storage adapter reconciles the existing same-session token pair before refresh.\n');
assert.doesNotMatch(n,/adoptNewerNativeSession|supabase\.auth\.setSession\(/);
assert.ok(n.includes('DriverLocation.updateSession')&&n.includes('supabase.auth.refreshSession()'));
write(nativePath,n);
// Remove the root's competing auto-entry into /motorista/app based on
// a merely present session. The login route is now the single verified
// automatic entry, including the existing approval-status check.
const rootPath='routes/__root.tsx';
let rootSource=read(rootPath);
const autoStart=rootSource.indexOf('  useEffect(() => {\n    if (APP_ROLE !== "driver") return;\n    let cancelled = false;\n    let redirecting = false;');
const autoEnd=rootSource.indexOf('  }, [router]);',autoStart);
assert.ok(autoStart>=0&&autoEnd>autoStart,'legacy root auto-entry');
const oldAuto=rootSource.slice(autoStart,autoEnd);
assert.ok(oldAuto.includes('enterDriverAppWhenAuthenticated')&&oldAuto.includes('authListener.subscription.unsubscribe()'),'root auto-entry contract');
rootSource=rootSource.slice(0,autoStart)+[
 '  useEffect(() => {',
 '    if (APP_ROLE !== "driver") return;',
 '    let cancelled=false,checking=false;',
 '    const resume=async(reconnect:boolean)=>{',
 '      const path=router.state.location.pathname;',
 '      if(cancelled||checking||(path!=="/"&&!(reconnect&&path==="/motorista/login")))return;',
 '      if(/(?:code|access_token|refresh_token|error|type)=/.test(window.location.search+window.location.hash)||/redefinir-senha|recuperar-senha/i.test(window.location.hash))return;',
 '      try{if(window.sessionStorage.getItem("apois-parceiro:motorista-google-url")||window.sessionStorage.getItem("apois-parceiro:motorista-recovery-url"))return;}catch{return;}',
 '      checking=true;',
 '      try{',
 '        const {data,error}=await supabase.auth.getSession();',
 '        if(cancelled||error||!data.session||router.state.location.pathname!==path)return;',
 '        if(path==="/")await router.navigate({to:"/motorista/login",replace:true});',
 '        else await router.invalidate();',
 '      }catch{/* A network outage never clears credentials. */}finally{checking=false;}',
 '    };',
 '    const online=()=>{void resume(true);};',
 '    window.addEventListener("online",online);',
 '    void resume(false);',
 '    return()=>{cancelled=true;window.removeEventListener("online",online);};',
 ''
].join('\n')+rootSource.slice(autoEnd);
assert.doesNotMatch(rootSource,/enterDriverAppWhenAuthenticated/);
write(rootPath,rootSource);
console.log('APOIS_DRIVER_SESSION_CONTINUITY_V1: preserved storage key, same session reconciliation, verified login resume, no logout on network failure');
