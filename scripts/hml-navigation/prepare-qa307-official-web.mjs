// Compile the official QA307 Motorista web chain; do not build or patch Entregador.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,realpathSync,cpSync,mkdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {execFileSync} from 'node:child_process';
const [stage,lab,current,transport]=process.argv.slice(2).map(p=>realpathSync(p));
assert.ok([5,6].includes(process.argv.length));
const temp=realpathSync(process.env.RUNNER_TEMP);
assert.equal(stage,join(temp,'apois-qa307-official'));
assert.ok(lab.endsWith('/pinned-navigation-lab/labs/apois-navigation'));
const head=p=>execFileSync('git',['-C',p,'rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert.equal(head(stage),'328172f7a14101300de6adba8159436899c2ddd9');
assert.equal(head(join(stage,'sources/apois-corridas-motorista-admin')),'9fc171050d8b5703540c49d19a8f1e9f5162775f');
assert.equal(head(join(lab,'../..')),'3a5b96747a233103ac6d352fc802d051e4236ef2');
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,'QA307 anchor '+a);return s.replace(a,()=>b)};
const from=join(lab,'host-compat'),to=join(temp,'qa307-confirmed-tools');
cpSync(from,to,{recursive:true});
for(const name of ['prepare-qa290-web-voice.mjs','prepare-qa290-web-host.mjs']){
 const f=join(to,name);
 let source=readFileSync(f,'utf8');
 source=once(source,'apois-qa290-web/.work/partner-motorista','apois-qa307-official/.work/partner-motorista');
 if(name.includes('web-host')){
  source=once(source,'assert.ok(app.includes("APOIS_DRIVER_HOME_PREMIUM_V1")&&app.includes("APOIS_DRIVER_RIDE_VIDEO_AUDIT_V1"));','assert.ok(app.includes("APOIS_PARTNER_QA235_ONE_NAVIGATION_V1")&&app.includes("APOIS_PARTNER_QA290_COMPACT_INCOMING_OFFER_V1"));');
  source=once(source,'const EXPERIMENTAL_INTERNAL_NAVIGATION:boolean=false;','const EXPERIMENTAL_INTERNAL_NAVIGATION:boolean=import.meta.env["VITE_APOIS_DRIVER_NAVIGATION_PILOT"]==="1" && import.meta.env["VITE_SUPABASE_URL"]==="https://tbbzkrfupmqdywnzgnms.supabase.co";');
  source=once(source,"launch.launch({rideId,phase,openExternal})","launch.launch({rideId,phase,openExternal,allowExternalFallback:!EXPERIMENTAL_INTERNAL_NAVIGATION})");
  // Normal mode remains on its existing full-screen map; external maps remain an explicit choice.
  source=once(source,"  const result=await launch.launch({rideId,phase,openExternal,allowExternalFallback:!EXPERIMENTAL_INTERNAL_NAVIGATION});","  if(!EXPERIMENTAL_INTERNAL_NAVIGATION)return;\n  const result=await launch.launch({rideId,phase,openExternal,allowExternalFallback:!EXPERIMENTAL_INTERNAL_NAVIGATION});");
  source=once(source,"Navegação APOIS indisponível. Você pode escolher Google Maps ou Waze.","Navegação APOIS indisponível. Confira a conexão e tente novamente. A corrida permanece ativa.");
  source=once(source,"let app=readFileSync(appPath,\"utf8\");","let app=readFileSync(appPath,\"utf8\");\napp=(()=>{const previous=\"    try {\\n      const { data, error } = await supabase.auth.getSession();\\n      if (error) throw error;\\n      if (!data.session) throw redirect({ to: \\\"/motorista/login\\\", replace: true });\\n    } catch (err) {\\n      if (err && typeof err === \\\"object\\\" && \\\"to\\\" in (err as object)) throw err;\\n      try { await supabase.auth.signOut(); } catch { /* noop */ }\\n      throw redirect({ to: \\\"/motorista/login\\\", replace: true });\\n    }\";const next=\"    // HML: an interrupted session lookup is not evidence of revocation.\\n    // Never erase persisted credentials after a transport or refresh error.\\n    const { data, error } = await supabase.auth.getSession();\\n    if (error) throw error;\\n    if (!data.session) throw redirect({ to: \\\"/motorista/login\\\", replace: true });\";assert.equal(app.split(previous).length,2,\"HML auth guard anchor\");return app.replace(previous,()=>next);})();");
  source=once(source,'import {beginConfirmedVoiceHandoff} from "@/lib/voiceNav";','import {beginConfirmedVoiceHandoff,setApoisExternalNavigationOwnsVoice} from "@/lib/voiceNav";');
  source=once(source,'  return launch.runExternal(work);','  if(EXPERIMENTAL_INTERNAL_NAVIGATION)return launch.runExternal(work);\\n  setApoisExternalNavigationOwnsVoice(true);\\n  return launch.runExternal(work).catch(error=>{setApoisExternalNavigationOwnsVoice(document.visibilityState!=="visible");throw error;});');
  source=once(source,'  if(!EXPERIMENTAL_INTERNAL_NAVIGATION)return ()=>{};','  if(!EXPERIMENTAL_INTERNAL_NAVIGATION){\\n    const onVisibility=()=>setApoisExternalNavigationOwnsVoice(document.visibilityState!=="visible");\\n    document.addEventListener("visibilitychange",onVisibility);onVisibility();\\n    return ()=>{document.removeEventListener("visibilitychange",onVisibility);setApoisExternalNavigationOwnsVoice(false);};\\n  }');
  // Existing verified ride operations stay in the web host. Never dispatch
  // payment, PIN, finish, arrival or rating from an untrusted native event.
 }
 writeFileSync(f,source);
}
// Voice test copies the pinned helper and fixture. Keep actual generated Java
// unchanged by the web phase; the real unified shell has its own DriverVoice.
const pinned=join(temp,'qa307-web-tools','labs/apois-navigation/host-compat');
mkdirSync(join(pinned,'..'),{recursive:true});
cpSync(to,pinned,{recursive:true});
let script=readFileSync(join(stage,'scripts/build-partner-release.sh'),'utf8');
const halves=script.split('# ---------------- Entregador ----------------');
assert.equal(halves.length,2);
script=halves[0];
assert.ok(!/npm run build:entregador|assembleDebug|assembleRelease|supabase (db push|functions deploy)/.test(script));
const a='(cd "$ROOT" && node "$ROOT/scripts/verify-report05-motorista-security-v1.mjs")';
const overlay='node '+JSON.stringify(join(pinned,'prepare-qa290-web-voice.mjs'))+' "$MOTORISTA" '+JSON.stringify(join(temp,'qa307-web-tools'))+'\nnode '+JSON.stringify(join(pinned,'prepare-qa290-web-host.mjs'))+' "$MOTORISTA" '+JSON.stringify(join(temp,'qa307-web-tools'));
if(transport){
 // Pure backend-policy regression tests against the current HML source; no Supabase/Firebase calls.
 execFileSync(process.execPath,['--experimental-strip-types','--test',join(current,'scripts/hml-navigation/ride-push-policy.test.mjs')],{cwd:current,stdio:'inherit'});
 execFileSync(process.execPath,[join(current,'scripts/test-report03-push-contract-v1.mjs')],{cwd:current,stdio:'inherit'});
 assert.equal(head(transport),'064419827a87c19991dab47d424b02a6c24a577d');
 // Apply renderer against the exact original source AFTER its historical
 // release gates. The voice and host patch is deliberately later so the
 // provider overlay can enforce the known SHA256 of the original screen.
 script+='\ncd "$ROOT"\nnode '+JSON.stringify(join(current,'scripts/cartography-only/apply-renderer-only.mjs'))+' driver "$MOTORISTA" '+JSON.stringify(transport)+'\n'+overlay+'\nnode '+JSON.stringify(join(current,'scripts/hml-navigation/apply-driver-no-overlay.mjs'))+' "$MOTORISTA"\nnode --test '+JSON.stringify(join(current,'scripts/hml-navigation/offer-deadline.test.mjs'))+'\nnode '+JSON.stringify(join(current,'scripts/hml-navigation/apply-driver-offer-deadline.mjs'))+' "$MOTORISTA"\nnode '+JSON.stringify(join(current,'scripts/hml-navigation/apply-driver-online-clock-web.mjs'))+' "$MOTORISTA"\nnode --experimental-strip-types --test '+JSON.stringify(join(current,'scripts/hml-map-migration/hml-regional-route-client.test.mjs'))+'\nnode --experimental-strip-types --test '+JSON.stringify(join(current,'scripts/hml-navigation/driver-road-guidance.test.mjs'))+'\nnode --test '+JSON.stringify(join(current,'scripts/hml-navigation/driver-road-preview-target.test.mjs'))+'\nnode '+JSON.stringify(join(current,'scripts/hml-navigation/apply-driver-road-preview.mjs'))+' "$MOTORISTA"\nnode --experimental-strip-types --test '+JSON.stringify(join(current,'scripts/hml-navigation/pix-direct-driver.test.mjs'))+'\nnode '+JSON.stringify(join(current,'scripts/hml-navigation/apply-driver-pix-direct.mjs'))+' "$MOTORISTA"\nnode --experimental-strip-types --test '+JSON.stringify(join(current,'scripts/hml-navigation/driver-history-duration.test.mjs'))+'\nnode '+JSON.stringify(join(current,'scripts/hml-navigation/apply-driver-history-duration.mjs'))+' "$MOTORISTA"\nnode --experimental-strip-types --test '+JSON.stringify(join(current,'scripts/hml-navigation/driver-ride-read-scope.test.mjs'))+'\nnode '+JSON.stringify(join(current,'scripts/hml-navigation/apply-driver-ride-read-boundary.mjs'))+' "$MOTORISTA"\nnode '+JSON.stringify(join(current,'scripts/hml-navigation/apply-driver-support-fence.mjs'))+' "$MOTORISTA"\nnode --experimental-strip-types --test '+JSON.stringify(join(current,'scripts/hml-navigation/driver-push-scope.test.mjs'))+'\nnode '+JSON.stringify(join(current,'scripts/hml-navigation/apply-driver-push-scope.mjs'))+' "$MOTORISTA"\nnode --test '+JSON.stringify(join(current,'scripts/cartography-only/profile-municipality.test.mjs'))+'\nnode '+JSON.stringify(join(current,'scripts/hml-navigation/apply-driver-profile-municipality.mjs'))+' "$MOTORISTA"\nnode '+JSON.stringify(join(current,'scripts/cartography-only/apply-public-auth-touch.mjs'))+' driver "$MOTORISTA"\nnode --experimental-strip-types --test '+JSON.stringify(join(current,'scripts/hml-navigation/driver-session-continuity.test.mjs'))+'\nnode '+JSON.stringify(join(current,'scripts/hml-navigation/apply-driver-session-continuity.mjs'))+' "$MOTORISTA"\ncd "$MOTORISTA"\nbun install --lockfile-only --ignore-scripts\nbun install --frozen-lockfile\nbun run typecheck\nnpm run build:motorista\ngrep -R -Fq "data-apois-regional-provider" dist/client/assets\ngrep -R -Fq "cartografia-hml.apoisbrasil.com.br" dist/client/assets\necho QA307_DRIVER_RENDERER_AND_CONFIRMED_BRIDGE_TOGETHER\n';
}else{
 script=once(script,a,a+'\n'+overlay);
}

writeFileSync(join(stage,'.apois-qa307-vps-web.sh'),script);
console.log('QA307_EXACT_MOTORISTA_ONLY_BUILD_PREPARED_NO_COURIER_BUILD');
