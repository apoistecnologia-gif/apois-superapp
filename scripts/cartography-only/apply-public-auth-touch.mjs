// Final public auth touch-target correction, shared by exact HML QA and APK chain.
// Only four public route files. No handler, route, identity, or submission changes.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
const [kind,path]=process.argv.slice(2);
assert.ok(['passenger','driver'].includes(kind));
const root=realpathSync(path);
assert.ok(root.endsWith(kind==='passenger'?'/.work/corridas':'/.work/partner-motorista'));
const target=' data-apois-public-touch-v1="true" style={{minHeight:44,minWidth:44,display:"inline-flex",alignItems:"center",justifyContent:"center"}}';
function patch(file,patterns){
 const p=join(root,'src/routes',file);
 let s=readFileSync(p,'utf8');
 assert.ok(!s.includes('data-apois-public-touch-v1'),file+' already patched');
 for(const [re,min,max] of patterns){
  const matches=[...s.matchAll(re)];
  assert.ok(matches.length>=min&&matches.length<=max,file+' anchor count '+re+' '+matches.length);
  s=s.replace(re,m=>m+target);
 }
 writeFileSync(p,s);
 console.log('APOIS_PUBLIC_TOUCH_V1 '+file);
}
if(kind==='passenger'){
 patch('_public.login.tsx',[[/<Link to="\/recuperar-senha"/g,1,1],[/<Link to="\/cadastro"/g,1,1]]);
 patch('_public.cadastro.tsx',[[/aria-label=\{showPassword\s*\?\s*"[^"]+"\s*:\s*"Mostrar senha"\}/g,1,1],[/<Checkbox id="terms"/g,1,1]]);
 patch('_public.recuperar-senha.tsx',[[/<Link to="\/login"/g,1,3]]);
}else{
 patch('motorista.login.tsx',[[/<Link to="\/motorista\/cadastro"/g,1,1]]);
}
