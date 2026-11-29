// HML disposable workspace only. Conventional requests remain untouched by default.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,realpathSync,mkdirSync,copyFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const root=realpathSync(process.argv[2]),lab=realpathSync(process.argv[3]);
assert.equal(root,join(realpathSync(process.cwd()),'.work/corridas'));
const dir=join(root,'src/services/navigation/apois-hml');
mkdirSync(dir,{recursive:true});
const source=join(lab,'labs/apois-navigation/passenger-provenance-snapshot/experimental/apois-navigation/ui');
for(const name of ['pilot-runtime.mjs','pilot-runtime.d.mts','creation-interlock.mjs','ride-journal.mjs','verified-host-transport.mjs','catalog-validation.mjs'])copyFileSync(join(source,name),join(dir,name));
execFileSync(process.execPath,['--test',join(source,'pilot-runtime.test.mjs')],{stdio:'inherit'});
writeFileSync(join(dir,'legacy-create.ts'),`import {supabase} from "@/integrations/supabase/client";
import {createPilotRuntime} from "./pilot-runtime.mjs";
// Do not turn this on: experimental UI, server interlock, and physical
// WebView storage/lock tests are separate required gates.
export const PILOT_INSTALLED:boolean=false;
const runtime=createPilotRuntime({installed:PILOT_INSTALLED,auth:supabase.auth,
 invoke:(name:string,options:Parameters<typeof supabase.functions.invoke>[1])=>supabase.functions.invoke(name,options)});
export function invokeConventionalRide(body:object){
 const original=()=>supabase.functions.invoke("request-ride",{body});
 // Only the two pinned creation sites are rewritten by this generator.
 // The restored server can treat an omitted/unknown action as creation.
 // Do not let any payload at these sites bypass admission when installed.
 // Separate original cancel/redispatch sites are deliberately not rewritten.
 if(!PILOT_INSTALLED)return original();
 return runtime.legacy(headers=>supabase.functions.invoke("request-ride",{body,...(headers?{headers}:{})}));
}
`,{flag:'wx'});
const pins=[
 ['src/hooks/rides/use-ride-request.tsx','79cc62e419b97954fbdf498460e431d0ddb6d9f494046c8ca6b6301833c5dc4d','supabase.functions.invoke("request-ride", { body })','invokeConventionalRide(body)'],
 ['src/services/rides/ride-request-service.ts','974580de616e7fdd46cf48888744f9d75eae77a97b604f366bf1bd948fbf903a','supabase.functions.invoke("request-ride", {\n        body: payload,\n      })','invokeConventionalRide(payload)']
];
for(const [file,hash,anchor,replacement] of pins){
 const p=join(root,file),s=readFileSync(p,'utf8');
 assert.equal(createHash('sha256').update(s).digest('hex'),hash,'generated source drift '+file);
 assert.equal(s.split(anchor).length,2,'creation boundary '+file);
 writeFileSync(p,'import {invokeConventionalRide} from "@/services/navigation/apois-hml/legacy-create";\n'+s.replace(anchor,replacement));
}
const active=readFileSync(join(root,'src/hooks/rides/use-active-ride.tsx'),'utf8');
assert.equal(createHash('sha256').update(active).digest('hex'),'46ae4168ab182fecc491436d894f9cbf7c45f3a7ead179ecf71c6d5898650f74');
console.log('APOIS_HML_CREATION_BOUNDARIES_STAGED_DISABLED_REDISPATCH_UNCHANGED');
