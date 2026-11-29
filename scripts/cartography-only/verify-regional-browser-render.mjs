// Browser integration QA: exact generated renderer + real PMTiles/MapLibre,
 // synthetic gzip MVT and simulated authenticated HTTP Range. Never use real credentials.
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync,rmSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawn,execFileSync} from 'node:child_process';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';
const root=resolve(process.argv[2]||'');
assert.ok(root.endsWith('/.work/corridas')||root.endsWith('/.work/partner-motorista'));
const browser=execFileSync('sh',['-c','command -v google-chrome || command -v chromium || command -v chromium-browser'],{encoding:'utf8'}).trim();
assert.ok(browser,'installed Chromium required');
const dir=join(root,'.apois-browser-qa'),profile=mkdtempSync(join(tmpdir(),'apois-map-chrome-'));
assert.ok(!existsSync(dir));mkdirSync(dir);
let server,chrome,ws;
const enc=n=>{const b=[];while(n>=128){b.push(n%128+128);n=Math.floor(n/128)}b.push(n);return Buffer.from(b)};
const concat=(...parts)=>Buffer.concat(parts);
const field=(n,v)=>concat(enc(n*8+2),enc(v.length),v);
const num=(n,v)=>concat(enc(n*8),enc(v));
const zz=n=>n<0?-2*n-1:2*n;
const packed=(n,values)=>field(n,concat(...values.map(enc)));
const features=[];
for(const i of [512,1024,1536,2048,2560,3072,3584]){
 features.push(field(2,concat(num(3,2),packed(4,[9,zz(0),zz(i),10,zz(4096),0]))));
 features.push(field(2,concat(num(3,2),packed(4,[9,zz(i),0,10,0,zz(4096)]))));
}
const layer=concat(field(1,Buffer.from('roads')),...features,num(5,4096),num(15,2));
const tile=gzipSync(field(3,layer));
const meta=gzipSync(Buffer.from(JSON.stringify({vector_layers:['roads','places','green','water','waterway','buildings'].map(id=>({id,fields:{}}))})));
const start=(4**6-1)/3,run=(4**16-1)/3-start;
const directory=gzipSync(concat(enc(1),enc(start),enc(run),enc(tile.length),enc(1)));
const header=Buffer.alloc(127);header.write('PMTiles');header[7]=3;
const metaOffset=127+directory.length,tileOffset=16384;
for(const [i,n] of [127,directory.length,metaOffset,meta.length,tileOffset,0,tileOffset,tile.length,run,1,1].entries())header.writeBigUInt64LE(BigInt(n),8+i*8);
header[96]=1;header[97]=2;header[98]=2;header[99]=1;header[100]=6;header[101]=15;
for(const [i,n] of [-46.8,-18.6,-34.5,-1].entries())header.writeInt32LE(Math.round(n*1e7),102+i*4);
header[118]=15;header.writeInt32LE(-405031000,119);header.writeInt32LE(-93891000,123);
const archive=concat(header,directory,meta,Buffer.alloc(tileOffset-metaOffset-meta.length),tile);
const etag='"'+createHash('sha256').update(archive).digest('hex')+'"';
writeFileSync(join(dir,'archive.pmtiles'),archive);
writeFileSync(join(dir,'index.html'),'<html><head><meta charset="utf-8"><style>html,body,#root{margin:0;width:100%;height:100%;}</style></head><body><div id="root"></div><script type="module" src="./entry.tsx"></script></body></html>');
writeFileSync(join(dir,'mock.ts'),"const id='11111111-1111-1111-1111-111111111111';const jwt='aaa.'+btoa(JSON.stringify({iss:'https://tbbzkrfupmqdywnzgnms.supabase.co/auth/v1',sub:id,role:'authenticated',session_id:id,exp:Math.floor(Date.now()/1000)+3600})).replace(/=/g,'')+'.ccc';const session={access_token:jwt,user:{id}};export const supabase={auth:{getSession:async()=>({data:{session},error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})}};");
const config='import {defineConfig} from "vite";import {resolve} from "node:path";export default defineConfig({root:'+JSON.stringify(dir)+',esbuild:{jsx:"automatic"},resolve:{alias:[{find:"@/integrations/supabase/client",replacement:'+JSON.stringify(join(dir,'mock.ts'))+'},{find:"@",replacement:'+JSON.stringify(join(root,'src'))+'}]},server:{host:"127.0.0.1",port:18763,strictPort:true,fs:{allow:['+JSON.stringify(root)+']}}});';
writeFileSync(join(dir,'vite.config.mjs'),config);
const entry=String.raw`import React from 'react';
import {createRoot} from 'react-dom/client';
import {RegionalMapSurface} from '../src/components/maps/RegionalMapSurface';
import {MAPS_ORIGIN} from '../src/lib/cartography-session';
const nativeFetch=globalThis.fetch.bind(globalThis);
const archive=new Uint8Array(await (await nativeFetch('./archive.pmtiles')).arrayBuffer());
const etag=__ETAG__;
let ranges=0,unexpected=0,map:any=null,ready=false;
const seen:string[]=[];
const warn=console.warn.bind(console);
console.warn=(...args:any[])=>{if(args[0]==='[APOIS_MAP]')seen.push(String(args[1]));warn(...args);};
globalThis.fetch=async(input:any,init:any)=>{
 const url=typeof input==='string'?input:input.url;
 if(url!==MAPS_ORIGIN+'/maps/v1/nordeste.pmtiles'){unexpected++;throw Error('unexpected_fixture_fetch');}
 const h=new Headers(init?.headers);
 const m=/^bytes=(\d+)-(\d+)$/.exec(h.get('range')||'');
 if(!m||!h.get('authorization')?.startsWith('Bearer aaa.')||h.has('if-match')&&h.get('if-match')!==etag)throw Error('fixture_range_contract');
 const lo=Number(m[1]),hi=Number(m[2]);
 if(lo<0||hi>=archive.length||hi<lo)throw Error('fixture_range_bounds');
 ranges++;
 return new Response(archive.slice(lo,hi+1),{status:206,headers:{'Content-Range':'bytes '+lo+'-'+hi+'/'+archive.length,'Content-Length':String(hi-lo+1),'Content-Type':'application/octet-stream',ETag:etag}});
};
const App=()=> <RegionalMapSurface center={{lat:-9.3891,lng:-40.5031}} zoom={15} markers={[{lat:-9.3891,lng:-40.5031,kind:'pickup'}]} onMapChange={m=>{map=m;}}/>;
createRoot(document.getElementById('root')!).render(<App/>);
setInterval(()=>{
 try{
  const features=map?.getLayer('roads')?map.queryRenderedFeatures({layers:['roads']}).length:0;
  const canvas=map?.getCanvas();
  if(features>0&&seen.includes('visible_features'))ready=true;
  (window as any).__result={ready,features,ranges,unexpected,seen,width:canvas?.width??0,height:canvas?.height??0,center:map?[map.getCenter().lng,map.getCenter().lat]:null,body:document.body.innerText.slice(0,200)};
 }catch{(window as any).__result={ready:false,seen,ranges,unexpected,body:document.body.innerText.slice(0,200)};}
},250);
`;
writeFileSync(join(dir,'entry.tsx'),entry.replace('__ETAG__',JSON.stringify(etag)));
try{
 server=spawn(process.execPath,[join(root,'node_modules/vite/bin/vite.js'),'--config',join(dir,'vite.config.mjs')],{cwd:root,env:{...process.env,VITE_SUPABASE_URL:'https://tbbzkrfupmqdywnzgnms.supabase.co'},stdio:'ignore'});
 let listening=false;
 for(let i=0;i<100;i++){try{const r=await fetch('http://127.0.0.1:18763/');if(r.ok){listening=true;break;}}catch{}await sleep(200);}
 assert.ok(listening,'local Vite fixture did not start');
 const devtools=join(profile,'DevToolsActivePort');
 let browserReady=false;
 for(let launch=1;launch<=2;launch++){
  let spawnFailed=false;
  chrome=spawn(browser,['--headless','--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking','--disable-sync','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+profile,'--window-size=480,720','about:blank'],{stdio:'ignore'});
  chrome.once('error',()=>{spawnFailed=true;});
  for(let i=0;i<250;i++){
   if(existsSync(devtools)){browserReady=true;break;}
   if(spawnFailed||chrome.exitCode!==null||chrome.signalCode!==null)break;
   await sleep(100);
  }
  if(browserReady)break;
  console.log('REGIONAL_BROWSER_LAUNCH_RETRY',JSON.stringify({launch,spawnFailed,exitCode:chrome.exitCode,signal:chrome.signalCode}));
  chrome.kill();await sleep(1000);
  rmSync(profile,{recursive:true,force:true,maxRetries:3,retryDelay:300});mkdirSync(profile);
 }
 assert.ok(browserReady,'REGIONAL_BROWSER_INFRASTRUCTURE_UNAVAILABLE');
 const port=readFileSync(devtools,'utf8').split('\n')[0];
 const target=await (await fetch('http://127.0.0.1:'+port+'/json/new?http://127.0.0.1:18763/',{method:'PUT'})).json();
 ws=new WebSocket(target.webSocketDebuggerUrl);
 await new Promise((ok,fail)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',fail,{once:true});});
 let serial=0;const pending=new Map();
 ws.addEventListener('message',event=>{const m=JSON.parse(event.data);const cb=pending.get(m.id);if(cb){pending.delete(m.id);cb(m);}});
 const call=(method,params={})=>new Promise((ok,fail)=>{const id=++serial;const timeout=setTimeout(()=>{pending.delete(id);fail(Error('cdp_timeout'));},5000);pending.set(id,m=>{clearTimeout(timeout);m.error?fail(Error('cdp_error')):ok(m.result);});ws.send(JSON.stringify({id,method,params}));});
 let result;
 for(let i=0;i<120;i++){
  const response=await call('Runtime.evaluate',{expression:'window.__result',returnByValue:true});
  result=response.result?.value;
  if(result?.ready)break;
  await sleep(500);
 }
 console.log('REGIONAL_BROWSER_RESULT',JSON.stringify(result??{}));
 assert.ok(result?.ready&&result.features>0&&result.ranges>=2&&result.unexpected===0&&result.width>0&&result.height>0,'real MapLibre failed to render synthetic regional MVT');
 const before=await call('Runtime.evaluate',{expression:'document.querySelector(".maplibregl-canvas")?.getBoundingClientRect().toJSON()',returnByValue:true});
 const rect=before.result?.value;
 assert.ok(rect&&rect.width>100&&rect.height>100,'map canvas has no interactive area');
 const x=Math.round(rect.x+rect.width/2),y=Math.round(rect.y+rect.height/2);
 const hit=(await call("Runtime.evaluate",{expression:`document.elementFromPoint(${x},${y})?.className`,returnByValue:true})).result?.value;
 assert.ok(typeof hit==="string"&&hit.includes("maplibregl-canvas"),"map center intercepted by another element");
 const centerBefore=result.center;
 await call('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',clickCount:1});
 for(let i=1;i<=5;i++){await call('Input.dispatchMouseEvent',{type:'mouseMoved',x:x+14*i,y:y+4*i,button:'left',buttons:1});await sleep(50);}
 await call('Input.dispatchMouseEvent',{type:'mouseReleased',x:x+70,y:y+20,button:'left',clickCount:1});
 await sleep(1000);
 const interaction=(await call('Runtime.evaluate',{expression:'window.__result',returnByValue:true})).result?.value;
 assert.ok(interaction?.seen.includes('map_pointer_received')&&interaction.seen.includes('map_layout_valid'),'map canvas did not receive pointer');
 assert.ok(centerBefore&&interaction.center&&Math.hypot(centerBefore[0]-interaction.center[0],centerBefore[1]-interaction.center[1])>0.00001,'drag did not change the map camera');
 console.log('REGIONAL_BROWSER_INTERACTIVE_CANVAS_OK');
 console.log('REGIONAL_BROWSER_PMTILES_VECTOR_RENDER_OK');
}finally{
 ws?.close();chrome?.kill();server?.kill();await sleep(500);rmSync(dir,{recursive:true,force:true});rmSync(profile,{recursive:true,force:true,maxRetries:3,retryDelay:300});
}
