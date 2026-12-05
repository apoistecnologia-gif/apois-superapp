// Render actual assembled HML public routes with the existing runner Chromium.
// No live credentials, submissions, external requests or APK builds.
// Screenshots are local runner evidence, not published artifacts or physical homologation.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync,existsSync,statSync,mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {join,resolve,extname,sep} from 'node:path';
import {tmpdir} from 'node:os';
import {spawn,execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';
const [kind,path,entry='index.html']=process.argv.slice(2);
assert.ok(['passenger','driver'].includes(kind));
const root=resolve(path),profile=mkdtempSync(join(tmpdir(),'apois-visual-profile-'));
assert.ok(existsSync(resolve(root,entry)));
const out=join(process.env.RUNNER_TEMP??tmpdir(),'apois-hml-visual-'+kind);
mkdirSync(out,{recursive:true});
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2','.woff':'font/woff','.json':'application/json','.wasm':'application/wasm','.ico':'image/x-icon'};
const server=createServer((req,res)=>{
 try{
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405).end();return;}
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  if(pathname==='/__apois_visual_health'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end('<html><body>APOIS_LOCAL_VISUAL_HEALTH</body></html>');return;}
  let target=resolve(root,'.'+pathname);
  if(target!==root&&!target.startsWith(root+sep)){res.writeHead(403).end();return;}
  if(!existsSync(target)||!statSync(target).isFile()){res.writeHead(404).end();return;}
  res.writeHead(200,{'Content-Type':types[extname(target)]??'application/octet-stream','Cache-Control':'no-store'});
  res.end(req.method==='HEAD'?undefined:readFileSync(target));
 }catch{res.writeHead(400).end();}
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const origin='http://127.0.0.1:'+server.address().port;
let chrome,ws;
const reports=[];
try{
 const browser=execFileSync('sh',['-c','command -v google-chrome || command -v chromium || command -v chromium-browser'],{encoding:'utf8'}).trim();
 chrome=spawn(browser,['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--disable-sync','--no-first-run','--no-default-browser-check','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
 const devtools=join(profile,'DevToolsActivePort');
 for(let i=0;i<200&&!existsSync(devtools);i++)await sleep(100);
 assert.ok(existsSync(devtools),'Chromium unavailable');
 const port=readFileSync(devtools,'utf8').split('\n')[0];
 const target=await(await fetch('http://127.0.0.1:'+port+'/json/new?about:blank',{method:'PUT'})).json();
 ws=new WebSocket(target.webSocketDebuggerUrl);
 await new Promise((ok,fail)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',fail,{once:true});});
 let serial=0;const pending=new Map();let blocked=0,exceptions=0;
 const call=(method,params={})=>new Promise((ok,fail)=>{const id=++serial;const timeout=setTimeout(()=>{pending.delete(id);fail(Error('CDP timeout '+method));},10000);pending.set(id,m=>{clearTimeout(timeout);m.error?fail(Error(method+' CDP error')):ok(m.result);});ws.send(JSON.stringify({id,method,params}));});
 ws.addEventListener('message',event=>{
  const m=JSON.parse(event.data);
  if(m.id){const cb=pending.get(m.id);if(cb){pending.delete(m.id);cb(m);}return;}
  if(m.method==='Runtime.exceptionThrown')exceptions++;
  if(m.method==='Fetch.requestPaused'){
   const {requestId,request}=m.params;
   let allowed=false;try{const u=new URL(request.url);allowed=u.origin===origin&&['GET','HEAD'].includes(request.method);}catch{}
   if(allowed)void call('Fetch.continueRequest',{requestId}).catch(()=>{});
   else{blocked++;void call('Fetch.failRequest',{requestId,errorReason:'BlockedByClient'}).catch(()=>{});}
  }
 });
 await call('Page.enable');await call('Runtime.enable');await call('Network.enable');await call('Network.setBypassServiceWorker',{bypass:true});
 await call('Fetch.enable',{patterns:[{urlPattern:'http*',requestStage:'Request'}]});
 const evaluate=async expression=>(await call('Runtime.evaluate',{expression,returnByValue:true})).result.value;
 const health=await call('Page.navigate',{url:origin+'/__apois_visual_health'});
 assert.ok(!health.errorText,'local Chromium navigation failed: '+health.errorText);
 let localHealthy=false;
 for(let i=0;i<30;i++){await sleep(100);try{if(await evaluate('document.body.innerText')==='APOIS_LOCAL_VISUAL_HEALTH'){localHealthy=true;break;}}catch{}}
 assert.ok(localHealthy,'local Chromium health endpoint did not render');
 console.log('HML_VISUAL_LOCAL_HEALTH_OK');
 const routes=kind==='passenger'?['/login','/cadastro','/recuperar-senha']:['/motorista/login','/motorista/cadastro','/motorista/recuperar-senha'];
 const probe=String(function(){
  const visible=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'&&s.opacity!=='0';};
  const controls=[...document.querySelectorAll('button,a[href],input:not([type=hidden]),select,textarea,[role=button]')].filter(visible);
  const name=e=>e.getAttribute('aria-label')||e.getAttribute('title')||e.innerText?.trim()||[...(e.labels??[])].map(l=>l.innerText?.trim()).join(' ')||e.getAttribute('placeholder')||'';
  const semantics=[...document.querySelectorAll('select,label,[role=combobox],[data-apois-public-touch-v1]')].filter(visible).map(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return {tag:e.tagName,role:e.getAttribute('role'),ariaHidden:e.getAttribute('aria-hidden'),tabIndex:e.tabIndex,clip:s.clip,clipPath:s.clipPath,position:s.position,overflow:s.overflow,w:Math.round(r.width),h:Math.round(r.height),className:typeof e.className==='string'?e.className.slice(0,140):'',hit:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===e||e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};});
  const clipped=[...document.querySelectorAll('button,label,h1,h2,p,a')].filter(e=>visible(e)&&e.clientWidth>0&&e.scrollWidth>e.clientWidth+3).map(e=>({tag:e.tagName,text:(e.innerText??'').trim().slice(0,60)})).slice(0,12);
  return {route:location.hash.slice(1).split('?')[0],title:document.querySelector('h1')?.innerText??'',textLength:document.body.innerText.trim().length,fields:controls.filter(e=>['INPUT','SELECT','TEXTAREA'].includes(e.tagName)).length,buttons:controls.filter(e=>e.tagName==='BUTTON').length,width:innerWidth,overflow:Math.max(0,document.documentElement.scrollWidth-innerWidth),small:controls.filter(e=>{const r=e.getBoundingClientRect();return r.height<44||r.width<44;}).map(e=>({tag:e.tagName,name:name(e).slice(0,60),w:Math.round(e.getBoundingClientRect().width),h:Math.round(e.getBoundingClientRect().height)})).slice(0,15),semantics,unnamed:controls.filter(e=>!name(e)).map(e=>e.tagName).slice(0,15),clipped,fatal:/Não foi possível abrir a APOIS|Não foi possível carregar esta página/.test(document.body.innerText)};
 });
 for(const [width,height] of [[320,640],[390,844],[430,932]]){
  await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true,screenWidth:width,screenHeight:height});
  await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
  for(const route of routes){
   const before=exceptions;
   const nav=await call('Page.navigate',{url:origin+'/'+entry+'#'+route});
   assert.ok(!nav.errorText,'local route navigation failed: '+nav.errorText);
   let v;
   for(let i=0;i<60;i++){await sleep(200);try{v=await evaluate('('+probe+')()');if(v?.route===route&&v.textLength>=40&&v.fields>0)break;}catch{}}
   await sleep(500);
   v=await evaluate('('+probe+')()');
   const touchReachability=await evaluate('('+String(function(){
    const out=[];
    for(const e of document.querySelectorAll('[data-apois-public-touch-v1]')){
     if(e.getClientRects().length===0)continue;
     e.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
     const r=e.getBoundingClientRect(),p=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
     out.push({tag:e.tagName,role:e.getAttribute('role'),w:Math.round(r.width),h:Math.round(r.height),reachable:!!p&&(p===e||e.contains(p))});
    }
    return out;
   })+')()');
   const shot=await call('Page.captureScreenshot',{format:'png',fromSurface:true});
   const bytes=Buffer.from(shot.data,'base64'),file=route.replace(/[^a-z0-9]+/g,'-')+'-'+width+'.png';
   writeFileSync(join(out,file),bytes);
   const report={...v,touchReachability,requested:route,widthRequested:width,exceptions:exceptions-before,screenshotSha256:createHash('sha256').update(bytes).digest('hex')};
   reports.push(report);console.log('HML_VISUAL_ROUTE '+JSON.stringify(report));
  }
 }
 writeFileSync(join(out,'report.json'),JSON.stringify(reports,null,2));
 const touchFailures=reports.flatMap(v=>v.touchReachability.filter(t=>t.w<44||t.h<44||!t.reachable).map(t=>({...t,route:v.route,width:v.width})));
 console.log('HML_VISUAL_TOUCH_REACHABILITY '+JSON.stringify({kind,checked:reports.reduce((n,v)=>n+v.touchReachability.length,0),failures:touchFailures}));
 const failed=reports.filter(v=>v.route!==v.requested||v.textLength<40||v.fields<1||v.fatal||v.overflow>2||v.exceptions>0);
 console.log('HML_VISUAL_PUBLIC_SUMMARY '+JSON.stringify({kind,scenarios:reports.length,failed:failed.length,blockedExternal:blocked,smallTargets:reports.reduce((n,v)=>n+v.small.length,0),unnamedControls:reports.reduce((n,v)=>n+v.unnamed.length,0),clippedText:reports.reduce((n,v)=>n+v.clipped.length,0),privateScreens:'NOT_TESTED',device:'NOT_TESTED'}));
 assert.equal(touchFailures.length,0,'Corrected control is not reachable after scroll');
 assert.equal(failed.length,0,'Public route render/overflow gate failed; examine HML_VISUAL_ROUTE');
}finally{
 ws?.close();chrome?.kill();await new Promise(ok=>server.close(ok));await sleep(500);rmSync(profile,{recursive:true,force:true,maxRetries:3,retryDelay:300});
}
