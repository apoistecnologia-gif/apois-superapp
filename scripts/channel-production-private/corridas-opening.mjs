// Both private Corridas recipes run this AFTER the historical shell guards.
// Authentication belongs to the existing guarded launch routes, never to the animation.
import assert from 'node:assert/strict';
import {readFileSync, writeFileSync, lstatSync, realpathSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {Script} from 'node:vm';

const styles=readFileSync(new URL('./corridas-opening.css',import.meta.url),'utf8');
const brand=readFileSync(new URL('../../superapp/branding/apois-client-red-logo.b64',import.meta.url),'utf8').trim();
assert.match(brand,/^iVBORw0KGgo[A-Za-z0-9+/=]+$/);
const once=(source,anchor,next)=>{
  const found=typeof anchor==='string'?source.split(anchor).length-1:[...source.matchAll(new RegExp(anchor.source,'g'))].length;
  assert.equal(found,1,'BHO1186_SHELL_ANCHOR '+String(anchor).slice(0,60));
  return source.replace(anchor,()=>next);
};

function art(driver){
  const product=driver?'Motorista':'Corridas';
  const road='M -60 1292 C 114 1284 198 1178 198 1036 L 198 848 Q 198 748 274 748 L 355 748 Q 488 748 488 610 L 488 396 Q 488 288 599 288 H 790';
  return `<main id="apois-start86" data-apois-opening="${product}" aria-label="APOIS ${product}. APOIS, vamos?">
  <svg class="scene" aria-hidden="true" viewBox="0 0 720 1480" preserveAspectRatio="xMidYMid slice" fill="none" stroke-linecap="round">
    <path stroke="#edf0f1" stroke-width="17" d="M55 -70L-390 1510M396 -70L0 1510M736 -70L346 1510M1080 -70L686 1510M-40 264L800 38M-40 415L800 778M-40 742L800 1104M-40 1068L800 1430"/>
    <path d="${road}" stroke="#e3e7eb" stroke-width="30"/>
    <path d="${road}" class="path" pathLength="1" stroke="#f31322" stroke-width="10"/>
    <g class="stop"><path d="M597 305Q545 247 597 236Q649 247 597 305" fill="#ef1320"/><circle cx="597" cy="262" r="9" fill="white"/></g>
  </svg>
  <div class="lockup" aria-hidden="true">
    <svg class="ring" viewBox="0 0 120 120"><circle cx="60" cy="60" r="56" transform="rotate(-90 60 60)" fill="white" stroke="#e91724" stroke-width="2" pathLength="1"/></svg>
    ${['left','right','bottom'].map(p=>`<img class="part ${p}" src="data:image/png;base64,${brand}" alt="">`).join('')}
    <div class="type">${[...'APOIS'].map((c,i)=>`<span style="--i:${i}" class="${i===2?'red':''}">${c}</span>`).join('')}<div class="product">${product.toUpperCase()}</div><div class="slogan">APOIS, vamos?</div></div>
  </div>
</main>`;
}

// Serialized into the document. This flag is per WebView, never an auth decision.
// Arm the deadline before App.getLaunchUrl(): a stalled bridge must not strand the user.
function afterOpening86(advance){
  const view=document.getElementById('apois-start86');
  const key='apois:opening86:'+view.dataset.apoisOpening;
  const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  let returning=false, sent=false, pending=0, due=false;
  try{
    returning=sessionStorage.getItem(key)==='1';
    sessionStorage.setItem(key,'1');
  }catch{}
  if(returning)view.hidden=true;
  function finish(){
    due=true;
    if(!sent&&!pending)advance();
  }
  const timer=setTimeout(finish,returning?350:reduced?550:3700);
  // Only a recognized email callback may hold automatic navigation while its
  // existing asynchronous deduplication runs. Never wait forever on WebCrypto.
  function hold(){
    pending++;
    let released=false;
    const limit=setTimeout(release,1000);
    function release(){
      if(released)return;
      released=true;
      clearTimeout(limit);
      pending--;
      if(due)finish();
    }
    return release;
  }
  function stop(){sent=true;clearTimeout(timer);}
  function move(method,target){
    if(sent)return false;
    stop();
    window.location[method](target);
    return true;
  }
  view.addEventListener('animationend',e=>{
    if(e.target===view&&e.animationName==='a86-exit')finish();
  });
  window.addEventListener('pagehide',stop,{once:true});
  // A restored shell must not replay the animation or remain on its final blank frame.
  window.addEventListener('pageshow',e=>{if(e.persisted)window.location.reload();});
  return {move,hold,ready(){if(returning)finish();},sent:()=>sent};
}
const clock=afterOpening86.toString();

export function opening(input,role,legacy=false){
  assert.ok(['driver','passenger'].includes(role));
  const driver=role==='driver';
  assert.ok(!legacy||driver);
  assert.ok(!input.includes('apois-start86'),'BHO1186_ALREADY_APPLIED');
  let s=once(input,/<meta name="theme-color" content="#[a-fA-F0-9]{6}"\s*\/>/,
    '<meta name="theme-color" content="#ffffff" />');
  // Only the main partner shell still needs its hidden role chooser's rules.
  // Keep the separately tagged viewport guard intact.
  if(!driver||legacy)s=once(s,/<style>[\s\S]*?<\/style>/,'');
  s=once(s,'</head>',`<style data-apois-opening-css86>${styles}</style></head>`);
  if(legacy){
    assert.ok(s.includes('apois-driver-welcome-enter')&&s.includes('motorista/index.html#/motorista/login'));
    s=once(s,/<main class="page"[^>]*>[\s\S]*?<\/main>/,art(true));
    s=once(s,/document\.getElementById\('apois-driver-welcome-enter'\)[\s\S]*?\n\s*\}\);/,clock+`
    const opening86=afterOpening86(()=>opening86.move('replace','./modules/motorista/index.html#/motorista/app'));
    opening86.ready();`);
    return s;
  }
  const id=driver?'apois-driver-welcome-enter':'apois-corridas-welcome-enter';
  assert.ok(s.includes(`id="${id}"`),'BHO1186_EXPECTED_ORIGINAL_ENTRY');
  s=once(s,driver?/<main class="apois-driver-launch"[^>]*>[\s\S]*?<\/main>/:/<main class="apois-welcome"[^>]*>[\s\S]*?<\/main>/,art(driver));
  if(driver){
    assert.ok(s.includes('APOIS_MOTORISTA_DIRECT_WELCOME_BOOT_V2')&&s.includes('function routeRole('),
      'BHO1186_EXPECTED_RESTORED_DRIVER');
    // A conflicting Push may already have navigated to the locked role even though
    // routeRole returns false. Deduplicate at the navigation boundary, not by return code.
    s=s.replace(/window\.location\.(assign|replace)\(/g,"opening86.move('$1',");
    s=once(s,/document\.getElementById\?\.\('apois-driver-welcome-enter'\)[\s\S]*?\n\s*\}\);/,clock+`
    const opening86=afterOpening86(()=>{
      if(consumePendingPartnerPush())return;
      opening86.move('replace',partnerModuleUrl(operationalHome(operationalRole()||'motorista')));
    });`);
    for(const name of ['relayDeepLink(rawUrl)','relayPartnerPush(data)','consumePendingPartnerPush()']){
      const anchor=`function ${name}{`;
      s=once(s,anchor,anchor+'\n      if(opening86.sent())return true;');
    }
    s=once(s,'void bootPartnerShell();','void bootPartnerShell().finally(opening86.ready);');
  }else{
    // IndexDecisionComponent + AuthGuard select login or restored session.
    s=once(s,"document.getElementById('apois-corridas-welcome-enter').addEventListener('click',()=>{go(login);});",clock+'\n      const opening86=afterOpening86(()=>go(home));');
    s=once(s,'window.location.replace(target);',"opening86.move('replace',target);");
    // One native subscription and one getLaunchUrl read. The installed email
    // bridge keeps its parser, digest, notice format and duplicate protection;
    // both scripts now resolve their destinations through the same gate.
    s=once(s,/\(function\(\)\{\s*'use strict';/,"const startPassenger86=(function(){\n      'use strict';");
    s=once(s,'function handleUrl(raw){',`let acceptEmail86;
      function handleUrl(raw){
        if(opening86.sent())return false;
        void acceptEmail86(raw,opening86);`);
    s=once(s,'void boot();',`return accept=>{
        acceptEmail86=accept;
        void boot().finally(opening86.ready);
      };`);
    s=once(s,'async function accept(raw){','async function accept(raw,opening86){');
    s=once(s,'handling.add(raw);','handling.add(raw);\n  const release=opening86.hold();');
    s=once(s,'const digest=await digestEmailValue(raw);','const digest=await digestEmailValue(raw);\n   if(opening86.sent())return;');
    s=once(s,'else window.location.replace(destination);',"else opening86.move('replace',destination);");
    s=once(s,'finally{handling.delete(raw);}','finally{handling.delete(raw);release();}');
    s=once(s,/const app=window\.Capacitor\?\.Plugins\?\.App;\s*if\(app\)\{\s*Promise\.resolve\(app\.addListener\("appUrlOpen"[\s\S]*?\n \}/,'startPassenger86(accept);');
  }
  assert.ok(!s.includes(`id="${id}"`)&&s.includes('APOIS, vamos?'));
  return s;
}

export function install(role,dist,mode,original){
  assert.ok(['driver','passenger'].includes(role));
  assert.ok(['apply','verify'].includes(mode));
  const driver=role==='driver';
  assert.ok(original&&realpathSync(original)!==realpathSync(dist),'BHO1186_ORIGINAL_SHELL_REQUIRED');
  const files=driver?['index.html','motorista-welcome.html']:['index.html'];
  const checked=files.map(name=>{
    const path=join(dist,name);
    const reference=join(original,name);
    assert.ok(lstatSync(path).isFile()&&lstatSync(reference).isFile(),'BHO1186_SHELL_FILE_REQUIRED');
    const before=readFileSync(path);
    const source=readFileSync(reference,'utf8');
    if(mode==='apply'){
      assert.equal(lstatSync(path).nlink,1,'BHO1186_SHARED_SHELL');
      assert.ok(before.equals(Buffer.from(source)),'BHO1186_SHELL_DRIFT');
    }
    const expected=opening(source,role,name!=='index.html');
    const marker=`id="apois-start86" data-apois-opening="${driver?'Motorista':'Corridas'}"`;
    assert.equal(expected.split(marker).length,2,'BHO1186_OPENING_MARKER');
    for(const script of expected.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)){
      new Script(script[1],{filename:name});
    }
    if(mode==='verify')assert.ok(before.equals(Buffer.from(expected)),'BHO1186_OPENING_DRIFT');
    return {path,expected};
  });
  if(mode==='apply')for(const {path,expected} of checked)writeFileSync(path,expected);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [role,dist,mode,original]=process.argv.slice(2);
  install(role,dist,mode,original);
  console.log('BHO1186_OPENING_OFFLINE_OK',role,mode);
}
