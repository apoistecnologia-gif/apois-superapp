// Run only after renderer-only migration in generated original workspace.
import {readFileSync,writeFileSync,realpathSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const [role,work]=process.argv.slice(2);
assert.ok(role==='passenger'&&work,'QA307 driver retains external navigation; do not reintroduce internal routing');
const root=realpathSync(work),here=dirname(fileURLToPath(import.meta.url));
assert.ok(root.replaceAll('\\','/').endsWith(role==='passenger'?'/.work/corridas':'/.work/partner-motorista'));
const read=p=>readFileSync(resolve(root,'src/lib',p),'utf8');
assert.ok(read('cartography-session.ts').includes('ORIGINAL_SUPABASE'));
execFileSync(process.execPath,[resolve(here,'../hml-map-migration/apply-official-regional-route.mjs'),role,root],{stdio:'inherit'});
let client=read('hml-regional-route-client.ts');
const previous='export const ROUTE_ORIGIN="https://apois-mobile-hml-apoistecnologia-dev.apps.rm3.7wse.p1.openshiftapps.com";';
assert.equal(client.split(previous).length,2);
client=client.replace(previous,'import {MAPS_ORIGIN,isOriginalSession} from "./cartography-session";\nexport const ROUTE_ORIGIN=MAPS_ORIGIN;');
const guard='return !!s&&uuid(s.user.id)';
assert.equal(client.split(guard).length,2);
client=client.replace(guard,'return !!s&&isOriginalSession(s)&&uuid(s.user.id)');
assert.ok(!client.includes('apois-mobile-hml-'));
writeFileSync(resolve(root,'src/lib/hml-regional-route-client.ts'),client);
writeFileSync(resolve(root,'src/lib/hml-regional-route.ts'),`import {supabase} from "@/integrations/supabase/client";
import {MAPS_ORIGIN,isOriginalSession} from "./cartography-session";
import {createRegionalRouteClient,type RegionalRouteRequest} from "./hml-regional-route-client";
export async function computeHmlRegionalRoute(request:RegionalRouteRequest,signal?:AbortSignal){
 const client=createRegionalRouteClient({origin:MAPS_ORIGIN,session:async()=>{const {data,error}=await supabase.auth.getSession();return error||!isOriginalSession(data.session)?null:data.session;}});
 return client(request,signal);
}
`);
console.log('CARTOGRAPHY_ONLY_ROUTE_ADAPTER_APPLIED_ORIGINAL_SESSION_NO_DISPATCH_CHANGE');
