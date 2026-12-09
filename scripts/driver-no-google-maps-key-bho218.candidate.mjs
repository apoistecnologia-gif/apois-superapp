// BHO218: narrowly scoped no-Google-Maps-key candidate for the generated Motorista build.
// Do not apply to Entregador or a source checkout. Does not authorize release.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,realpathSync,lstatSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
export function removeLegacyMapsRequirement(s){
 const once=(a,b)=>{assert.equal(s.split(a).length,2,'legacy maps guard drift');s=s.replace(a,()=>b)};
 assert.ok(!s.includes('# ---------------- Entregador ----------------'));
 assert.ok(s.includes('apply-renderer-only.mjs')&&s.includes('apply-driver-road-preview.mjs')&&s.includes('apply-driver-video-20261207.candidate.mjs'));
 const old='CORRIDAS_MAPS_KEY_VALUE="${CORRIDAS_WEB_MAPS_API_KEY:-}"\nif [ -z "$CORRIDAS_URL_VALUE" ] || [ -z "$CORRIDAS_KEY_VALUE" ] || [ -z "$CORRIDAS_MAPS_KEY_VALUE" ]; then\n  echo \'[FAIL] Motorista: env Corridas URL/key/Maps é obrigatório para build release.\'';
 const replacement='CORRIDAS_MAPS_KEY_VALUE=""\n# Explicit empty browser key blocks legacy Lovable fallback; do not use a dummy API key.\nexport VITE_GOOGLE_MAPS_API_KEY="" VITE_APOIS_GOOGLE_MAPS_BROWSER_KEY="" VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_BROWSER_KEY="" VITE_GOOGLE_MAPS_BROWSER_KEY=""\nif [ -z "$CORRIDAS_URL_VALUE" ] || [ -z "$CORRIDAS_KEY_VALUE" ]; then\n  echo \'[FAIL] Motorista: env Corridas URL/key é obrigatório para build release.\'';
 once(old,replacement);
 assert.ok(!s.includes('CORRIDAS_WEB_MAPS_API_KEY'));
 assert.ok(s.includes('printf \'VITE_APOIS_GOOGLE_MAPS_BROWSER_KEY=%s\\n\' "$CORRIDAS_MAPS_KEY_VALUE"'));
 assert.ok(s.includes('export VITE_ENABLE_NATIVE_PUSH="true"'));
 return s;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 assert.equal(process.argv.length,3);
 assert.equal(process.env.APOIS_DRIVER_NO_GOOGLE_MAPS_QA_ONLY,'1','candidate not approved for release');
 assert.ok(!process.env.CORRIDAS_WEB_MAPS_API_KEY,'do not pass a Maps key to the no-key test');
 const stage=realpathSync(process.argv[2]);
 assert.equal(stage,join(realpathSync(process.env.RUNNER_TEMP),'apois-qa307-official'));
 const p=join(stage,'.apois-qa307-vps-web.sh'),st=lstatSync(p);
 assert.ok(st.isFile()&&!st.isSymbolicLink()&&st.size<=1024*1024);
 writeFileSync(p,removeLegacyMapsRequirement(readFileSync(p,'utf8')));
 console.log('BHO218_LEGACY_MAPS_GUARD_REMOVED_QA_CANDIDATE_ONLY');
}
