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
const [path]=process.argv.slice(2),kind='passenger',entry='index.html';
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
const reports=[],privateReports=[];
let fixtureMode=false;
const fixtureHost='https://tbbzkrfupmqdywnzgnms.supabase.co';
const fixtureCounts=new Map(),blockedDriverReads=new Map();
let signupRequests=0,signupBody=null;
const countFixture=key=>fixtureCounts.set(key,(fixtureCounts.get(key)??0)+1);
function fixtureResponse(request){
 const u=new URL(request.url);
 if(u.origin!==fixtureHost||u.pathname!=='/auth/v1/signup')return null;
 if(request.method==='OPTIONS')return {status:204,body:null};
 if(request.method!=='POST')return null;
 signupRequests++;
 signupBody=JSON.parse(request.postData??'{}');
 return {status:200,body:{id:'00000000-0000-4000-8000-000000000301',aud:'authenticated',role:'authenticated',email:'signup-fixture@example.invalid',app_metadata:{provider:'email',providers:['email']},user_metadata:{},created_at:'2026-12-05T12:00:00Z',identities:[]}};
}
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
   else{
    let fixture=null;
    try{if(fixtureMode)fixture=fixtureResponse(request);}catch{}
    if(fixture){
     const key=request.method+' '+new URL(request.url).pathname;countFixture(key);
     const requested=Object.entries(request.headers??{}).find(([k])=>k.toLowerCase()==='access-control-request-headers')?.[1]??'authorization,apikey,content-type,x-client-info,prefer,range,range-unit,accept-profile';
     const responseHeaders=[{name:'Access-Control-Allow-Origin',value:origin},{name:'Access-Control-Allow-Methods',value:new URL(request.url).pathname==='/rest/v1/notifications'&&kind==='passenger'?'GET,HEAD,PATCH,OPTIONS':'GET,HEAD,POST,OPTIONS'},{name:'Access-Control-Allow-Headers',value:String(requested)},{name:'Access-Control-Expose-Headers',value:'content-range'},{name:'Content-Type',value:'application/json'},{name:'Cache-Control',value:'no-store'}];
     void call('Fetch.fulfillRequest',{requestId,responseCode:fixture.status,responseHeaders,body:fixture.body===null||request.method==='HEAD'?'':Buffer.from(JSON.stringify(fixture.body)).toString('base64')}).catch(()=>{});
    }else{
     blocked++;
     if(fixtureMode){try{const u=new URL(request.url);if(u.origin===fixtureHost){countFixture('BLOCKED '+request.method+' '+u.pathname);if(kind==='driver'&&request.method==='GET'&&u.pathname==='/rest/v1/drivers'){const signature=JSON.stringify({select:u.searchParams.get('select'),filters:[...u.searchParams].filter(([key])=>key!=='select')});blockedDriverReads.set(signature,(blockedDriverReads.get(signature)??0)+1);}}}catch{}}
     void call('Fetch.failRequest',{requestId,errorReason:'BlockedByClient'}).catch(()=>{});
    }
   }
  }
 });
 await call('Page.enable');await call('Runtime.enable');await call('Network.enable');await call('Network.setBypassServiceWorker',{bypass:true});await call('Network.setBlockedURLs',{urls:['ws://*','wss://*']});
 await call('Fetch.enable',{patterns:[{urlPattern:'http*',requestStage:'Request'}]});
 const evaluate=async expression=>(await call('Runtime.evaluate',{expression,returnByValue:true})).result.value;
 const health=await call('Page.navigate',{url:origin+'/__apois_visual_health'});
 assert.ok(!health.errorText,'local Chromium navigation failed: '+health.errorText);
 let localHealthy=false;
 for(let i=0;i<30;i++){await sleep(100);try{if(await evaluate('document.body.innerText')==='APOIS_LOCAL_VISUAL_HEALTH'){localHealthy=true;break;}}catch{}}
 assert.ok(localHealthy,'local Chromium health endpoint did not render');
 console.log('HML_VISUAL_LOCAL_HEALTH_OK');
 fixtureMode=true;
 await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true,screenWidth:390,screenHeight:844});
 const nav=await call('Page.navigate',{url:origin+'/index.html#/cadastro'});
 assert.ok(!nav.errorText);
 const waitFor=async(fn,label)=>{
  for(let i=0;i<80;i++){await sleep(150);try{if(await fn())return;}catch{}}
  throw Error('Signup fixture failed: '+label);
 };
 await waitFor(()=>evaluate('Boolean(document.querySelector("[data-apois-signup-fixture]"))'),'render synthetic-only signup');
 const setInput=async(id,value)=>{
  const ok=await evaluate('('+String(function(id,value){
   const e=document.getElementById(id);if(!e)return false;
   const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;
   set.call(e,value);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return true;
  })+')('+JSON.stringify(id)+','+JSON.stringify(value)+')');
  assert.ok(ok,'Missing input '+id);
 };
 await setInput('name','Pessoa Sintética QA');
 await setInput('email','signup-fixture@example.invalid');
 await setInput('phone','87999999999');
 await setInput('password','FixturePassword2026');
 await setInput('confirm-password','FixturePassword2026');
 const select=async(id,value)=>assert.equal(await evaluate('('+String(function(id,value){
  const e=document.getElementById(id);if(!e)return false;e.value=value;e.dispatchEvent(new Event('change',{bubbles:true}));return e.value===value;
 })+')('+JSON.stringify(id)+','+JSON.stringify(value)+')'),true,id);
 await select('signup-uf','PE');
 await waitFor(()=>evaluate('Boolean(document.getElementById("signup-municipality"))'),'municipality selector');
 await select('signup-municipality','2611101');
 const submit=()=>evaluate('document.querySelector("form").requestSubmit();true');
 await submit();
 await waitFor(()=>evaluate('document.body.innerText.includes("Você precisa aceitar")'),'explicit consent required');
 assert.equal(signupRequests,0);
 assert.equal(await evaluate('document.getElementById("terms").getAttribute("aria-checked")'),'false');
 await evaluate('document.getElementById("terms").click();true');
 await waitFor(()=>evaluate('document.getElementById("terms").getAttribute("aria-checked")==="true"'),'consent checked');
 await submit();
 await waitFor(async()=>signupRequests===1,'synthetic Auth POST intercepted');
 assert.equal(signupBody.email,'signup-fixture@example.invalid');
 const data=signupBody.data;
 assert.ok(data&&data.role==='passenger');
 for(const [k,v] of Object.entries({terms_accepted:true,privacy_accepted:true,terms_version:'synthetic-terms-hml',privacy_version:'synthetic-privacy-hml',legal_acceptance_source:'passenger_signup',city:'Petrolina',state:'PE',city_ibge_code:'2611101'}))assert.equal(data[k],v,k);
 await waitFor(()=>evaluate('location.hash.slice(1)==="/login"'),'manual confirmation route');
 assert.equal(signupRequests,1);
 assert.equal(exceptions,0);
 console.log('SIGNUP_LEGAL_FORM_CONTRACT '+JSON.stringify({uncheckedPosts:0,checkedSyntheticPosts:1,typedFiveFields:true,municipality:true,confirmationReturnsToLogin:true,actualAuthRequests:0,publishedVersions:false,device:'NOT_TESTED'}));
}finally{
 ws?.close();chrome?.kill();await new Promise(ok=>server.close(ok));await sleep(500);rmSync(profile,{recursive:true,force:true,maxRetries:3,retryDelay:300});
}
