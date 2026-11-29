// Apply only inside the immutable original app's generated disposable workspace.
import {readFileSync,writeFileSync,copyFileSync,existsSync,realpathSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const [role,work,transport]=process.argv.slice(2);
assert.ok(['passenger','driver'].includes(role)&&work&&transport);
const root=realpathSync(work),source=realpathSync(transport),here=dirname(fileURLToPath(import.meta.url));
assert.ok(root.replaceAll('\\','/').endsWith(role==='passenger'?'/.work/corridas':'/.work/partner-motorista'));
const old=resolve(here,'../hml-map-migration');
if(role==='passenger'){
 // The existing renderer only requires these two read-only dependencies.
 for(const p of ['hml-regional-assets.ts','hml-mobile-transport.ts']){
  assert.ok(!existsSync(resolve(root,'src/lib',p)));
  copyFileSync(resolve(source,'src/lib',p),resolve(root,'src/lib',p));
 }
}
execFileSync(process.execPath,[resolve(old,role==='passenger'?'apply-passenger-regional-renderer.mjs':'apply-driver-regional-renderer.mjs'),root,source],{stdio:'inherit'});
const legacy=resolve(root,'src/lib/hml-mobile-transport.ts');
assert.ok(readFileSync(legacy,'utf8').includes('HML_ORIGIN'));
// Replace the entire legacy dispatch transport, not just its hostname.
const session=resolve(root,'src/lib/cartography-session.ts');
assert.ok(!existsSync(session));
writeFileSync(session,`// New dedicated map origin. Not the old HML auth/dispatch host.
// Candidate only: no route has been published at this hostname.
export const MAPS_ORIGIN="https://apois-cartografia-hml-apoistecnologia-dev.apps.rm3.7wse.p1.openshiftapps.com";
export const ORIGINAL_SUPABASE="https://tbbzkrfupmqdywnzgnms.supabase.co";
export const uuid=(v:unknown):v is string=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
export const record=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==="object"&&!Array.isArray(v);
export function isOriginalSession(s:{access_token:string;user:{id:string}}|null):boolean{
 if(import.meta.env["VITE_SUPABASE_URL"]!==ORIGINAL_SUPABASE||!s||!uuid(s.user.id))return false;
 try{const p=s.access_token.split(".")[1];if(!p)return false;const c=JSON.parse(atob(p.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(p.length/4)*4,"=")));
 return c.iss===ORIGINAL_SUPABASE+"/auth/v1"&&c.sub===s.user.id&&c.role==="authenticated"&&uuid(c.session_id)&&Number.isSafeInteger(c.exp)&&c.exp>Date.now()/1000&&c.is_anonymous!==true;
 }catch{return false;}
}
`);
import {unlinkSync} from 'node:fs';unlinkSync(legacy);
for(const p of ['src/lib/hml-regional-assets.ts','src/lib/hml-regional-tile-source.ts','src/components/maps/RegionalMapSurface.tsx']){
 const f=resolve(root,p);let s=readFileSync(f,'utf8');
 assert.ok(s.includes('hml-mobile-transport')&&s.includes('HML_ORIGIN'));
 s=s.replaceAll('hml-mobile-transport','cartography-session').replaceAll('HML_ORIGIN','MAPS_ORIGIN');
 function once(a,b){assert.equal(s.split(a).length,2,'regional range anchor drift '+a);s=s.replace(a,b);}
 if(p.endsWith('hml-regional-assets.ts')){
  // Distinguish caller abort from a real timeout and temporary HTTP overload.
  once('const ensure = () => { if (ctrl.signal.aborted) throw failure("hml_regional_cancelled"); };','const abortCode = () => external?.aborted ? "hml_regional_cancelled" : "hml_regional_timeout";\n    const ensure = () => { if (ctrl.signal.aborted) throw failure(abortCode()); };');
  once('rejectAbort = () => reject(failure("hml_regional_cancelled"));','rejectAbort = () => reject(failure(abortCode()));');
  once('} catch { throw failure(); }','} catch { ensure(); throw failure(); }');
  once('if (r.status === 412) throw failure("hml_regional_version_changed");','if (r.status === 412) throw failure("hml_regional_version_changed");\n        if ([429,502,503,504].includes(r.status)) throw failure("hml_regional_upstream_busy");');
 }
 if(p.endsWith('hml-regional-tile-source.ts')){
  once('const cancelled = () => new Error("hml_regional_cancelled");',`const cancelled = () => new Error("hml_regional_cancelled");
const retryable = new Set(["hml_regional_assets_unavailable","hml_regional_busy","hml_regional_upstream_busy","hml_regional_timeout"]);
function waitRetry(signal:AbortSignal):Promise<void>{
  return new Promise((resolve,reject)=>{
    if(signal.aborted){reject(cancelled());return;}
    const stop=()=>{clearTimeout(timer);signal.removeEventListener("abort",stop);reject(cancelled());};
    const timer=setTimeout(()=>{signal.removeEventListener("abort",stop);resolve();},300);
    signal.addEventListener("abort",stop,{once:true});
  });
}`);
  once('const bytes = await assets.readRange(offset, length, ctrl.signal, archiveEtag ?? expectedEtag);',`let bytes:Bytes;
            try{bytes=await assets.readRange(offset,length,ctrl.signal,archiveEtag??expectedEtag);}
            catch(error){
              if(ctrl.signal.aborted||!(error instanceof Error)||!retryable.has(error.message))throw error;
              await waitRetry(ctrl.signal);
              if(ctrl.signal.aborted)throw cancelled();
              if(expectedEtag&&archiveEtag&&expectedEtag!==archiveEtag)throw new Error("hml_regional_version_changed");
              bytes=await assets.readRange(offset,length,ctrl.signal,archiveEtag??expectedEtag);
            }`);
 }
 if(p.endsWith('RegionalMapSurface.tsx')){
  s=s.replace('MAPS_ORIGIN,uuid','MAPS_ORIGIN,uuid,ORIGINAL_SUPABASE,isOriginalSession');
  s=s.replaceAll('import.meta.env["VITE_SUPABASE_URL"]!==MAPS_ORIGIN','import.meta.env["VITE_SUPABASE_URL"]!==ORIGINAL_SUPABASE');
  s=s.replace('return error||!data.session||!uuid(data.session.user.id)?null:data.session;','return error||!data.session||!isOriginalSession(data.session)?null:data.session;');
  s=s.replace('epoch++;if(live)setAccount(uuid(s?.user.id)?s.user.id:null);','epoch++;if(live)setAccount(s&&isOriginalSession(s)&&uuid(s.user.id)?s.user.id:null);');
 }
 assert.ok(!s.includes('apois-mobile-hml-'));
 writeFileSync(f,s);
}
console.log('CARTOGRAPHY_ONLY_RENDERER_SOURCE_APPLIED_NO_AUTH_OR_DISPATCH_MIGRATION');
