// Two real compiled UIs, two synthetic authenticated identities, one disposable
// PostgreSQL database with exact catalog lifecycle functions. CDP intercepts
// all API traffic; no actual JWT, PostgREST, FCM or operational service access.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync,existsSync,statSync,mkdtempSync,rmSync} from 'node:fs';
import {resolve,join,extname,sep} from 'node:path';
import {tmpdir} from 'node:os';
import {spawn,execFileSync,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {setTimeout as sleep} from 'node:timers/promises';
import {createHash} from 'node:crypto';
const exec=promisify(execFile),db='apois_ride_lifecycle_qa';
const sql=async(s)=>(await exec('sudo',['-u','postgres','psql','-X','-qAt','-v','ON_ERROR_STOP=1','-d',db,'-c',s],{timeout:15000})).stdout.trim();
assert.equal(await sql('SELECT current_database()'),db);
const fid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
let rideId=fid(71);const pax={auth:fid(1),domain:fid(21),name:'PASSAGEIRO QA COMPARTILHADO'},driver={auth:fid(2),domain:fid(22),driver:fid(32),name:'CONDUTOR QA COMPARTILHADO'};
const lit=s=>"'"+String(s).replaceAll("'","''")+"'";
const host='https://tbbzkrfupmqdywnzgnms.supabase.co';
const now=Math.floor(Date.now()/1000),enc=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
for(const a of [pax,driver]){
 a.user={id:a.auth,aud:'authenticated',role:'authenticated',email:a.auth+'@example.invalid',app_metadata:{provider:'email',providers:['email']},user_metadata:{name:a.name,full_name:a.name},created_at:new Date().toISOString()};
 a.token=enc({alg:'HS256',typ:'JWT'})+'.'+enc({iss:host+'/auth/v1',sub:a.auth,aud:'authenticated',role:'authenticated',iat:now,exp:now+3600,session_id:a.domain})+'.synthetic-not-valid';
 a.session={access_token:a.token,refresh_token:'synthetic-not-valid',token_type:'bearer',expires_in:3600,expires_at:now+3600,user:a.user};
}
const driverRow={id:driver.driver,user_id:driver.domain,name:driver.name,category:'carros',approval_status:'aprovado',documents_status:'approved',subscription_status:'teste',is_online:true,vehicle_model:'Veículo QA',vehicle_color:'Branco',vehicle_plate:'QAA1B23',phone:null,photo_url:'https://fixture.invalid/photo',selfie_url:'https://fixture.invalid/selfie',cnh_url:'https://fixture.invalid/cnh',cnh_back_url:'https://fixture.invalid/cnhback',vehicle_document_url:'https://fixture.invalid/crlv',vehicle_photo_url:'https://fixture.invalid/car',current_lat:-9.4,current_lng:-40.5,last_location_at:new Date().toISOString()};
const profile=a=>({id:a.domain,auth_user_id:a.auth,name:a.name,full_name:a.name,email:a.user.email,phone:null,avatar_url:null,city:'Petrolina',average_rating:null,total_ratings:0,completed_rides:0,is_blocked:false,created_at:a.user.created_at});
const actor=async(a,expr)=>JSON.parse((await sql("SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub',"+lit(a.auth)+",false); SELECT COALESCE(to_jsonb("+expr+"),'null'::jsonb)")).split('\n').at(-1));
const readRide=a=>actor(a,"(SELECT row_to_json(r) FROM public.rides r WHERE id="+lit(rideId)+")");
const writes=[],attempts=[],reads={passenger:0,driver:0},blocked=new Map();
let cancelCalls=0,lostCancelReply=false;const offline=new Set();
const driverActions=[];
const searchOnly=process.argv[4]==='search';
const creation=process.argv[4]==='creation'||searchOnly;
const maps='https://cartografia-hml.apoisbrasil.com.br';
const pickup={lat:-9.4,lng:-40.5},destination={lat:-9.42,lng:-40.51};
const picked={id:fid(88),placeId:'qa-destination-88',label:'DESTINO SALVO QA',formattedAddress:'DESTINO SALVO QA, Petrolina - PE',latitude:destination.lat,longitude:destination.lng,source:'map_selection',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),favorite:false};
const protocol=[];let created=0,receiptKey=null;
const stopPoint={lat:-9.41,lng:-40.505},searchCalls=[],routeRequests=[],reversePoints=[],tileRanges=[];
 // Minimal valid PMTiles v3 archive, deliberately synthetic geometry. No real
 // map data, no external network and no bypass of the renderer readiness gate.
 function syntheticArchive(){
  const vi=n=>{assert.ok(Number.isSafeInteger(n)&&n>=0);const b=[];while(n>=128){b.push(n%128+128);n=Math.floor(n/128);}b.push(n);return Buffer.from(b);};
  const bytes=(field,data)=>Buffer.concat([vi(field*8+2),vi(data.length),data]);
  const num=(field,n)=>Buffer.concat([vi(field*8),vi(n)]);
  const geometry=Buffer.concat([9,0,0,26,8192,0,0,8192,8191,0,15].map(vi));
  const feature=Buffer.concat([num(3,3),bytes(4,geometry)]);
  const layer=Buffer.concat([bytes(1,Buffer.from('green')),bytes(2,feature),num(5,4096),num(15,2)]);
  const tile=bytes(3,layer);
  const first=(4**6-1)/3,count=(4**16-1)/3-first;
  const root=Buffer.concat([1,first,count,tile.length,1].map(vi));
  const meta=Buffer.from(JSON.stringify({vector_layers:[{id:'green',fields:{},minzoom:6,maxzoom:15}]}));
  const h=Buffer.alloc(127);h.write('PMTiles');h[7]=3;
  [127,root.length,127+root.length,meta.length,16384,0,16384,tile.length,count,1,1].forEach((n,i)=>h.writeBigUInt64LE(BigInt(n),8+i*8));
  h[96]=1;h[97]=1;h[98]=1;h[99]=1;h[100]=6;h[101]=15;
  [-49,-18.6,-34.5,-1].forEach((v,i)=>h.writeInt32LE(Math.round(v*1e7),102+i*4));
  h[118]=15;h.writeInt32LE(-405100000,119);h.writeInt32LE(-94200000,123);
  return Buffer.concat([h,root,meta,Buffer.alloc(16384-h.length-root.length-meta.length),tile]);
 }
 const archive=searchOnly?syntheticArchive():null;
 const archiveEtag=archive?'"'+createHash('sha256').update(archive).digest('hex')+'"':null;
function encodeLine(points){
 let lat=0,lng=0,out='';
 const put=n=>{let x=n<0?~(n<<1):n<<1;while(x>=32){out+=String.fromCharCode((32|(x&31))+63);x>>=5;}out+=String.fromCharCode(x+63);};
 for(const p of points){const y=Math.round(p.lat*1e5),x=Math.round(p.lng*1e5);put(y-lat);put(x-lng);lat=y;lng=x;}return out;
}
const routeLine=encodeLine([pickup,destination]);
const quoteCents=1332;

const state=()=>sql('SELECT status FROM public.rides WHERE id='+lit(rideId));
const rpc=(a,name,args)=>{
 assert.equal(args._ride_id,rideId);
 if(name==='driver_start_ride')return actor(a,'public.driver_start_ride('+lit(rideId)+','+lit(args._security_code)+')');
 return actor(a,'public.'+name+'('+lit(rideId)+')');
};
const bodyOf=req=>{try{return JSON.parse(req.postData??'{}')}catch{return null}};
async function fixture(kind,req){
 const u=new URL(req.url);
 if(creation&&kind==='passenger'&&u.origin===maps){
  if(req.method==='OPTIONS')return {status:204,body:null};
  const auth=Object.entries(req.headers??{}).find(([k])=>k.toLowerCase()==='authorization')?.[1];
  if(auth!=='Bearer '+pax.token)return {status:401,body:{message:'synthetic auth mismatch'}};
  if(searchOnly&&req.method==='GET'&&u.pathname==='/maps/v1/nordeste.pmtiles'){
   const header=k=>Object.entries(req.headers??{}).find(([n])=>n.toLowerCase()===k)?.[1];
   const range=/^bytes=(\d+)-(\d+)$/.exec(header('range')??'');
   assert.ok(range,'authenticated range request required');
   const start=Number(range[1]),end=Number(range[2]);
   if(header('if-match')&&header('if-match')!==archiveEtag)return {status:412,body:null};
   assert.ok(start<=end&&end<archive.length&&end-start+1<=2*1024*1024,'fixture range outside archive');
   const data=archive.subarray(start,end+1);tileRanges.push([start,end]);
   return {status:206,binary:data,headers:{'content-type':'application/octet-stream','content-length':String(data.length),'content-range':'bytes '+start+'-'+end+'/'+archive.length,etag:archiveEtag,'access-control-expose-headers':'etag,content-range,content-length,content-type'}};
  }
  if(searchOnly&&req.method==='GET'&&u.pathname==='/maps/v2/search'){
   const q=u.searchParams.get('q')??'';
   searchCalls.push(q);
   const stop=/parada/i.test(q);
   const label=stop?'Hospital Parada QA':'Hospital Destino QA';
   if(!/hospital/i.test(q))return {status:200,body:{source:'OSM_PBF_V2',candidate:true,rows:[]}};
   const point=stop?stopPoint:destination;
   return {status:200,body:{source:'OSM_PBF_V2',candidate:true,rows:[{osm_type:'node',osm_id:stop?'90002':'90001',kind:'poi',label,street:'',house_number:'',city:'Petrolina',uf:'PE',neighborhood:'',postcode:'',category:'hospital',geometry:'Point',place_type:'',...point,candidate:true,eligible_for_ride:false,requires_confirmation:true}]}};
  }
  if(searchOnly&&req.method==='GET'&&u.pathname==='/maps/v3/reverse'){
   const lat=Number(u.searchParams.get('lat')),lng=Number(u.searchParams.get('lng'));
   reversePoints.push({lat,lng});
   const close=p=>Math.hypot(lat-p.lat,lng-p.lng)<0.00009;
   const label=close(destination)?'Hospital Destino QA':close(stopPoint)?'Hospital Parada QA':close(pickup)?'EMBARQUE GPS QA':null;
   if(!label)return {status:200,body:{source:'APOIS_OWN_REVERSE_V3',status:'no_reference',reference:null,approximate:true,requires_confirmation:true,eligible_for_ride:false}};
   return {status:200,body:{source:'APOIS_OWN_REVERSE_V3',status:'nearby_address',reference:{id:'node:'+ (close(destination)?'90001':close(stopPoint)?'90002':'10001'),label:label+', Petrolina - PE',city:'Petrolina',uf:'PE',distance_m:0,source:'OSM_PBF_V2',kind:'numbered_address'},approximate:true,requires_confirmation:true,eligible_for_ride:false}};
  }
  if(req.method==='GET'&&u.pathname==='/maps/v3/reverse')return {status:200,body:{source:'APOIS_OWN_REVERSE_V3',status:'nearby_address',reference:{id:'node:10001',label:'EMBARQUE GPS QA, Petrolina - PE',city:'Petrolina',uf:'PE',distance_m:0,source:'OSM_PBF_V2',kind:'numbered_address'},approximate:true,requires_confirmation:true,eligible_for_ride:false}};
  if(req.method==='POST'&&u.pathname==='/maps/v1/route'){
   const b=bodyOf(req);assert.deepEqual(b.origin,pickup);
   if(searchOnly){routeRequests.push(structuredClone(b));assert.ok(Array.isArray(b.stops));}else{assert.deepEqual(b.destination,destination);assert.deepEqual(b.stops,[]);}
   protocol.push('route');
   return {status:200,body:{ok:true,provider:'valhalla',distanceMeters:3000,distanceKm:3,durationSeconds:360,durationMinutes:6,encodedPolyline:searchOnly?encodeLine([b.origin,...b.stops,b.destination]):routeLine,steps:[]}};
  }
  if(req.method==='POST'&&u.pathname==='/navigation/v1/receipt'){
   const b=bodyOf(req);assert.equal(b.action,'confirm_manual_pins');assert.deepEqual(b.origin,pickup);assert.deepEqual(b.destination,destination);assert.equal(b.category,'carros');assert.equal(b.paymentMethod,'cash');assert.deepEqual(b.intermediates,[]);assert.match(b.requestKey,/^[a-f0-9-]{36}$/);
   receiptKey=b.requestKey;protocol.push('receipt');
   return {status:200,body:{ok:true,navigation_receipt:'synthetic.fixture',navigation_polyline:routeLine,distanceMeters:3000,durationSeconds:360}};
  }
  return null;
 }
 if(u.origin!==host)return null;
 const a=kind==='passenger'?pax:driver;
 if(req.method==='OPTIONS')return {status:204,body:null};
 const hdr=k=>Object.entries(req.headers??{}).find(([n])=>n.toLowerCase()===k)?.[1];
 if(hdr('authorization')!=='Bearer '+a.token)return {status:401,body:{message:'synthetic auth mismatch'}};
 const method=req.method,path=u.pathname,q=u.searchParams,eq=(k,v)=>q.get(k)==='eq.'+v;
 if(offline.has(kind)&&path==='/rest/v1/rides')return {status:503,body:{message:'synthetic read outage'}};
 const one=String(hdr('accept')).includes('vnd.pgrst.object');
 const row=v=>v?one?v:[v]:one?null:[];
 const ok=body=>({status:200,body});
 const missing=()=>one?{status:406,body:{code:'PGRST116',message:'No fixture rows',details:'The result contains 0 rows'}}:ok([]);
 if(method==='GET'&&path==='/auth/v1/user')return ok(a.user);
 if(method==='GET'&&path==='/rest/v1/users'){
  if(eq('id',a.domain)||eq('auth_user_id',a.auth))return ok(row(profile(a)));
  if(kind==='driver'&&eq('id',pax.domain)&&q.get('select')?.includes('name'))return ok(row(profile(pax)));
  return missing();
 }
 if(kind==='driver'&&method==='POST'&&path==='/rest/v1/rpc/driver_get_profile')return ok(driverRow);
 if(kind==='driver'&&method==='GET'&&path==='/rest/v1/drivers'&&eq('user_id',driver.domain))return ok(row(driverRow));
 if(kind==='passenger'&&method==='GET'&&path==='/rest/v1/drivers'&&eq('id',driver.driver))return ok(row(driverRow));
 if(method==='GET'&&path==='/rest/v1/rides'){
  const r=await readRide(a);reads[kind]++;
  if(!r)return missing();
  if(q.has('id')&&!eq('id',rideId))return missing();
  if(q.has('passenger_id')&&!eq('passenger_id',pax.domain))return missing();
  if(q.has('driver_id')&&q.get('driver_id')!=='eq.'+driver.driver&&q.get('driver_id')!=='is.null')return missing();
  if(q.get('driver_id')==='is.null'&&r.driver_id!==null)return missing();
  if(q.get('driver_id')==='eq.'+driver.driver&&r.driver_id!==driver.driver)return missing();
  if(q.get('queued_after_ride_id')==='not.is.null'&&!r.queued_after_ride_id)return missing();
  if(q.has('offered_driver_ids')&&(!q.get('offered_driver_ids').includes(driver.domain)||!r.offered_driver_ids.includes(driver.domain)))return missing();
  if(q.has('status')){const v=q.get('status');if(v.startsWith('eq.')&&v.slice(3)!==r.status)return missing();if(v.startsWith('in.(')&&!v.slice(4,-1).replaceAll('"','').split(',').includes(r.status))return missing();}
  // Never serve a ride to a broad, unscoped query.
  if(!['id','passenger_id','driver_id','offered_driver_ids'].some(k=>q.has(k)))return missing();
  return ok(row({...r,security_code:null,passenger_rating:null}));
 }
 if(method==='POST'&&path.startsWith('/rest/v1/rpc/')){
  const name=path.split('/').at(-1),args=bodyOf(req);
  if(kind==='passenger'&&name==='get_passenger_ride_security_code'&&args?._ride_id===rideId)return ok(await rpc(a,name,args));
  if(kind==='driver'&&['driver_accept_ride','driver_mark_arrived','driver_start_ride'].includes(name)&&args?._ride_id===rideId){
   if(name==='driver_start_ride'&&!/^\d{4}$/.test(args._security_code??''))return {status:422,body:{message:'bad synthetic PIN'}};
   try{const result=await rpc(a,name,args);attempts.push({name,ok:result?.ok!==false});if(result?.ok!==false)writes.push(name);return ok(result)}catch(e){return {status:409,body:{message:(e.stderr??'fixture failure').split('\n')[0]}}}
  }
  if(name==='get_passenger_payment_methods'&&kind==='passenger')return ok([{id:fid(81),code:'cash',is_active:true,enabled:true,requires_balance:false}]);
 }
 if(creation&&kind==='passenger'&&method==='POST'&&path==='/functions/v1/passenger-pricing-estimate'){
  protocol.push('estimate');return ok({ok:true,currency:'BRL',estimates:[{categoryId:fid(81),category_id:fid(81),category_key:'carros',available:true,estimatedPrice:10,total:10,originalPrice:10,pricingVersion:'fixture-v1',estimatedPickupMinutes:3}]});
 }
 if(searchOnly&&kind==='passenger'&&method==='POST'&&['/functions/v1/request-ride-navigation-hml','/functions/v1/request-ride'].includes(path)){throw Error('Search-only scenario must never request a ride');}
 if(creation&&kind==='passenger'&&method==='POST'&&path==='/functions/v1/request-ride-navigation-hml'){
  const b=bodyOf(req);assert.equal(b.request_key,receiptKey);assert.equal(b.category,'carros');assert.equal(b.payment_method,'cash');assert.deepEqual(b.origin,pickup);assert.deepEqual(b.destination,destination);assert.deepEqual(b.intermediates,[]);assert.equal(b.navigation_receipt,'synthetic.fixture');assert.equal(b.navigation_polyline,routeLine);
  if(b.action==='navigation_quote'){assert.equal(b.expected_price_cents,0);protocol.push('quote');assert.equal(await sql('SELECT count(*) FROM public.rides'),'0');return ok({ok:true,quote:true,request_key:receiptKey,estimated_price:quoteCents/100,fare_amount_cents:quoteCents,distance_km:3,duration_min:6});}
  assert.equal(b.action,'navigation_create');assert.equal(b.expected_price_cents,quoteCents);assert.equal(created,0);protocol.push('create');
  await sql("INSERT INTO public.rides(id,passenger_id,status,category,origin,destination,origin_lat,origin_lng,destination_lat,destination_lng,origin_name,destination_name,intermediates,estimated_price,fare_amount_cents,payment_method,request_key,distance_km,duration_min,offered_driver_ids,candidate_driver_ids,request_expires_at,search_expires_at) VALUES("+lit(rideId)+",fid(21),'procurar_motorista','carros','{\"lat\":-9.4,\"lng\":-40.5}','{\"lat\":-9.42,\"lng\":-40.51}',-9.4,-40.5,-9.42,-40.51,'EMBARQUE GPS QA','DESTINO SALVO QA','[]',13.32,1332,'cash',"+lit(receiptKey)+",3,6,ARRAY[fid(22)],ARRAY[fid(22)],clock_timestamp()+interval '2 minutes',clock_timestamp()+interval '3 minutes')");
  created++;return ok({ok:true,rideId,status:'procurar_motorista',estimated_price:13.32,fare_amount_cents:1332,distance_km:3,duration_min:6,candidates:1});
 }
 if(method==='POST'&&path==='/functions/v1/cancel-ride'&&kind==='passenger'&&bodyOf(req)?.ride_id===rideId){
  cancelCalls++;
  const r=await actor(a,"(SELECT row_to_json(c) FROM public.cancel_own_ride("+lit(rideId)+") c)");
  if(r.ok)writes.push('cancel_own_ride');
  if(lostCancelReply){lostCancelReply=false;return {status:503,body:{message:'synthetic lost reply after cancellation'}};}
  return {status:r.ok?200:409,body:r};
 }
 if(method==='POST'&&kind==='driver'&&['/functions/v1/driver-reject-redispatch','/functions/v1/driver-cancel-redispatch'].includes(path)){
  const b=bodyOf(req);assert.equal(b?.ride_id,rideId);
  const reject=path.endsWith('driver-reject-redispatch');
  assert.deepEqual(Object.keys(b).sort(),reject?['ride_id']:['reason','ride_id']);
  if(!reject)assert.equal(b.reason,'Não consigo atender esta corrida');
  driverActions.push({action:reject?'reject':'cancel',rideId,reason:b.reason??null});
  try{
   const result=reject?await rpc(a,'driver_reject_ride',{_ride_id:rideId}):await actor(a,'public.driver_cancel_ride('+lit(rideId)+','+lit(b.reason)+')');
   writes.push(reject?'driver_reject_ride':'driver_cancel_ride');
   // UI contract only: actual SQL authority, synthetic deferred redispatch.
   return ok({ok:true,ride:result,redispatch:'deferred'});
  }catch(e){return {status:409,body:{ok:false,error:(e.stderr??'fixture failure').split('\n')[0]}}}
 }
 if(method==='POST'&&path==='/functions/v1/driver-finish-redispatch'&&kind==='driver'&&bodyOf(req)?.ride_id===rideId){
  const r=await rpc(a,'driver_finish_ride',{_ride_id:rideId});writes.push('driver_finish_ride');return ok({ok:true,ride:r,redispatch:'not_required'});
 }
 if(method==='POST'&&path==='/functions/v1/send-ride-push'&&kind==='driver'&&bodyOf(req)?.ride_id===rideId)return ok({ok:true,synthetic:true});
 if(method==='GET'&&path==='/rest/v1/passenger_wallets'&&eq('passenger_id',pax.domain))return ok(row({passenger_id:pax.domain,balance:0,is_blocked:false}));
 if(method==='GET'&&path==='/rest/v1/ride_categories')return ok([{id:fid(81),code:'carros',name:'Carro',is_active:true,sort_order:1}]);
 if(method==='GET'&&path==='/rest/v1/payment_methods')return ok([{id:fid(81),code:'cash',name:'Dinheiro',is_active:true,sort_order:1}]);
 if(method==='GET'&&['/rest/v1/app_settings','/rest/v1/notifications','/rest/v1/cancellation_fees','/rest/v1/driver_wallets','/rest/v1/tariff_rules'].includes(path))return missing();
 return null;
}
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.wasm':'application/wasm'};
const browser=execFileSync('sh',['-c','command -v google-chrome || command -v chromium || command -v chromium-browser'],{encoding:'utf8'}).trim();
const resources=[];
async function open(kind,path,entry,route,a){
 const root=resolve(path);assert.ok(existsSync(join(root,entry)));
 const server=createServer((req,res)=>{
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405).end();return;}
  const p=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  if(p==='/__health'){res.writeHead(200,{'content-type':'text/html'}).end('<html><body>local QA</body></html>');return;}
  const target=resolve(root,'.'+p);if(!target.startsWith(root+sep)||!existsSync(target)||!statSync(target).isFile()){res.writeHead(404).end();return;}
  res.writeHead(200,{'content-type':types[extname(target)]??'application/octet-stream','cache-control':'no-store'});res.end(req.method==='HEAD'?undefined:readFileSync(target));
 });
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const origin='http://127.0.0.1:'+server.address().port;
 const profile=mkdtempSync(join(tmpdir(),'apois-shared-'+kind+'-'));
 const chrome=spawn(browser,['--headless','--no-sandbox','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--disable-background-networking','--disable-sync','--no-first-run','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});
 const item={server,chrome,profile};resources.push(item);
 let chromeError='',launchError=null;
 chrome.stderr.on('data',chunk=>{chromeError=(chromeError+String(chunk)).slice(-6000)});
 chrome.once('error',e=>{launchError=String(e)});
 const f=join(profile,'DevToolsActivePort');
 for(let i=0;i<300&&!existsSync(f)&&chrome.exitCode===null&&chrome.signalCode===null&&!launchError;i++)await sleep(100);
 assert.ok(existsSync(f),kind+' Chrome DevTools startup failed '+JSON.stringify({exitCode:chrome.exitCode,signal:chrome.signalCode,launchError,stderr:chromeError}));
 const port=readFileSync(f,'utf8').split('\n')[0],target=await(await fetch('http://127.0.0.1:'+port+'/json/new?about:blank',{method:'PUT'})).json();
 const ws=new WebSocket(target.webSocketDebuggerUrl);item.ws=ws;
 await new Promise((ok,no)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',no,{once:true})});
 let serial=0,exceptions=[];const pending=new Map();
 const call=(method,params={})=>new Promise((ok,no)=>{const id=++serial;const timeout=setTimeout(()=>{pending.delete(id);no(Error('CDP timeout '+kind+' '+method))},15000);pending.set(id,m=>{clearTimeout(timeout);m.error?no(Error(method+' '+JSON.stringify(m.error))):ok(m.result)});ws.send(JSON.stringify({id,method,params}));});
 ws.addEventListener('message',e=>{
  const m=JSON.parse(e.data);if(m.id){const cb=pending.get(m.id);if(cb){pending.delete(m.id);cb(m)}return}
  if(m.method==='Runtime.exceptionThrown')exceptions.push(m.params.exceptionDetails.text);
  if(m.method!=='Fetch.requestPaused')return;
  const {requestId,request}=m.params;
  void(async()=>{
   const u=new URL(request.url);
   if(u.origin===origin&&['GET','HEAD'].includes(request.method)){await call('Fetch.continueRequest',{requestId});return;}
   let result;try{result=await fixture(kind,request)}catch(e){console.log('SHARED_FIXTURE_ERROR',kind,u.pathname,String(e));result={status:500,body:{message:'fixture failure'}};}
   if(!result){const k=kind+' '+request.method+' '+u.pathname;blocked.set(k,(blocked.get(k)??0)+1);await call('Fetch.failRequest',{requestId,errorReason:'BlockedByClient'});return;}
   const requested=Object.entries(request.headers??{}).find(([k])=>k.toLowerCase()==='access-control-request-headers')?.[1]??'authorization,apikey,content-type,x-client-info,prefer';
   await call('Fetch.fulfillRequest',{requestId,responseCode:result.status,responseHeaders:[{name:'Access-Control-Allow-Origin',value:origin},{name:'Access-Control-Allow-Methods',value:'GET,HEAD,POST,OPTIONS'},{name:'Access-Control-Allow-Headers',value:String(requested)},{name:'content-type',value:result.headers?.['content-type']??'application/json'},{name:'cache-control',value:'no-store'},...Object.entries(result.headers??{}).filter(([k])=>k!=='content-type').map(([name,value])=>({name,value}))],body:result.binary?result.binary.toString('base64'):result.body===null?'':Buffer.from(JSON.stringify(result.body)).toString('base64')});
  })().catch(e=>console.log('SHARED_CDP_ERROR',String(e)));
 });
 for(const method of ['Page.enable','Runtime.enable','Network.enable'])await call(method);
 await call('Network.setBypassServiceWorker',{bypass:true});await call('Network.setBlockedURLs',{urls:['ws://*','wss://*']});
 await call('Fetch.enable',{patterns:[{urlPattern:'http*',requestStage:'Request'}]});
 await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true,screenWidth:390,screenHeight:844});
 await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
 const key=kind==='passenger'?'apois-superapp-corridas-auth-v1':'sb-tbbzkrfupmqdywnzgnms-auth-token';
 await call('Page.addScriptToEvaluateOnNewDocument',{source:'if(location.origin==='+JSON.stringify(origin)+'){localStorage.setItem('+JSON.stringify(key)+','+JSON.stringify(JSON.stringify(a.session))+');localStorage.setItem("apois:driver:online","1");}'});
 const evalJS=async expression=>(await call('Runtime.evaluate',{expression,returnByValue:true})).result.value;
 if(creation&&kind==='passenger'){
  const seedKey='apois:passageiro:'+a.auth+':recent-destinations';
  await call('Page.addScriptToEvaluateOnNewDocument',{source:'if(location.origin==='+JSON.stringify(origin)+'){localStorage.setItem('+JSON.stringify(seedKey)+','+JSON.stringify(JSON.stringify({version:1,items:[picked]}))+');}'});
  await call('Browser.grantPermissions',{origin,permissions:['geolocation']});
  await call('Emulation.setGeolocationOverride',{latitude:pickup.lat,longitude:pickup.lng,accuracy:8});
 }
 await call('Page.navigate',{url:origin+'/'+entry+'#'+route});
 const view=()=>evalJS('({route:location.hash,body:document.body?.innerText??"",buttons:[...document.querySelectorAll("button")].filter(e=>e.getClientRects().length).map(e=>e.getAttribute("aria-label")||e.innerText.trim())})');
 const wait=async(check,label)=>{let v;for(let i=0;i<140;i++){await sleep(150);try{v=await view();if(check(v))return v}catch{}}throw Error(kind+' '+label+' '+JSON.stringify({v,reads,writes,blocked:Object.fromEntries(blocked),exceptions}));};
 const act=async(re,fraction=1)=>{
  await call('Page.bringToFront');
  if(!creation&&kind==='driver')console.log('SHARED_DRIVER_ACTION_BEGIN '+JSON.stringify({selector:re,fraction,route:(await view()).route,state:await state()}));
  const code=String(function(re,scroll){
   const rx=new RegExp(re,'i');
   const e=[...document.querySelectorAll('button')].find(e=>!e.disabled&&e.getClientRects().length&&(rx.test((e.getAttribute('aria-label')||'').trim())||rx.test(e.innerText.trim())));
   if(!e)return null;
   if(scroll)e.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
   const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,at=document.elementFromPoint(x,y);
   const track=e.closest('[data-apois-slide-action]')?.firstElementChild;
   return {x,y,hit:!!at&&(e===at||e.contains(at)),travel:track?Math.max(1,track.getBoundingClientRect().width-54):0,viewport:{width:innerWidth,height:innerHeight},cover:at?{tag:at.tagName,role:at.getAttribute('role'),label:at.getAttribute('aria-label')}:null};
  });
  let t,previous=null,stable=0;
  // A hit during the bottom-sheet spring animation is not a stable touch target.
  for(let i=0;i<60;i++){
   t=await evalJS('('+code+')('+JSON.stringify(re)+','+(i%20===0)+')');
   if(t?.hit&&previous?.hit&&Math.abs(t.x-previous.x)<1&&Math.abs(t.y-previous.y)<1)stable++;else stable=0;
   if(stable>=3)break;
   previous=t;
   await sleep(100);
  }
  assert.ok(stable>=3,kind+' touch target did not settle '+re+' '+JSON.stringify({t,view:await view(),exceptions}));
  assert.ok(t?.hit,kind+' actionable '+re+' '+JSON.stringify({t,view:await view()}));
  // Record trusted browser events, without invoking the target's handler directly.
  if(creation&&kind==='passenger'){
   await evalJS('(()=>{window.__apoisQaTouch=[];if(!window.__apoisQaListening){window.__apoisQaListening=true;for(const type of ["pointerdown","pointerup","pointercancel","touchstart","touchend","touchcancel","click","focusout"]){document.addEventListener(type,e=>{const b=e.target?.closest?.("button");window.__apoisQaTouch.push({type:e.type,trusted:e.isTrusted,target:e.target?.tagName,button:b?.innerText?.trim().slice(0,120)??null,x:e.clientX,y:e.clientY});},true)}}return true})()');
  }
  await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:t.x,y:t.y,id:1,radiusX:4,radiusY:4}]});
  await sleep(80);
  if(t.travel){for(let i=1;i<=8;i++){await call('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:t.x+t.travel*fraction*i/8,y:t.y,id:1,radiusX:4,radiusY:4}]});await sleep(25);}}
  await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  if(!creation&&kind==='driver')console.log('SHARED_DRIVER_ACTION_TOUCH_COMPLETE '+JSON.stringify({selector:re,fraction,state:await state()}));
  if(creation&&kind==='passenger'){
   await sleep(350);
   console.log('SHARED_CREATION_TOUCH_TRACE '+JSON.stringify({selector:re,target:t,events:await evalJS('window.__apoisQaTouch??[]'),route:(await view()).route}));
  }
 };
 const setGps=async(lat,lng)=>{
  await call('Browser.grantPermissions',{origin,permissions:['geolocation']});
  await call('Emulation.setGeolocationOverride',{latitude:lat,longitude:lng,accuracy:8});
 };
 const fillPin=async(code)=>{
  assert.match(code,/^\d{4}$/);
  const script=String(function(code){
   const e=document.querySelector('input[data-apois-qa236-pin],input[aria-label="PIN de 4 dígitos"]');
   if(!e||!e.getClientRects().length)return false;
   Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,code);
   e.dispatchEvent(new Event('input',{bubbles:true}));return true;
  });
  assert.equal(await evalJS('('+script+')('+JSON.stringify(code)+')'),true,'PIN field available');
 };
 const go=async(route)=>{await call('Page.navigate',{url:origin+'/'+entry+'#'+route});};
 return {view,wait,act,evalJS,call,exceptions,setGps,fillPin,go};
}
try{
 if(searchOnly){
  const p=await open('passenger',process.argv[2],'modules/corridas/index.html','/inicio',pax);
  await p.wait(v=>v.body.includes('EMBARQUE GPS QA')&&v.buttons.some(t=>/digite seu destino/i.test(t)),'search scenario home');
  await p.act('digite seu destino');
  const typeQuery=async query=>{
   await p.wait(v=>v.route.includes('/buscar-destino'),'search screen');
   const t=await p.evalJS('(()=>{const e=[...document.querySelectorAll("input")].find(e=>/para onde vamos|onde parar/i.test(e.placeholder)&&e.getClientRects().length);if(!e)return null;e.scrollIntoView({block:"center",behavior:"instant"});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
   assert.ok(t,'search input available');await p.call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...t,id:1}]});await sleep(80);await p.call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await sleep(500);
   await p.call('Input.insertText',{text:query});
  };
  const choose=async(label,confirm)=>{
   await typeQuery(label);
   await p.wait(v=>v.buttons.some(t=>t.includes(label)),'typed search result '+label);
   await p.act(label);
   await p.wait(v=>v.route.includes('/buscar-destino')&&v.buttons.some(t=>t.includes(confirm))&&v.body.includes('Ajuste o marcador'),'explicit map confirmation '+label);
   assert.equal(await sql('SELECT count(*) FROM public.rides'),'0');assert.equal(created,0);
   assert.ok(!protocol.includes('receipt')&&!protocol.includes('create'));
   await p.wait(v=>v.buttons.some(t=>t.includes(confirm))&&!/Não foi possível carregar os dados do mapa|Carregando mapa|Nenhuma feição cartográfica visível/i.test(v.body),'map renderer ready before '+label);
   await p.act(confirm);
   await p.wait(v=>v.route.includes('/inicio')&&v.body.includes(label),'confirmed map selection '+label);
  };
  await choose('Hospital Destino QA','Confirmar destino');
  await p.wait(v=>v.body.includes('Hospital Destino QA')&&v.buttons.some(t=>/adicionar parada/i.test(t)),'confirmed destination and stop action');
  await p.act('adicionar parada');
  const v=await p.view();if(!v.route.includes('/buscar-destino')){await p.wait(v=>v.buttons.some(t=>/nova parada/i.test(t)),'stop editor');await p.act('nova parada');}
  await choose('Hospital Parada QA','Confirmar parada');
  await p.wait(v=>v.body.includes('Hospital Destino QA')&&v.body.includes('Hospital Parada QA'),'destination and stop visible together');
  const near=(a,b)=>a&&Math.hypot(a.lat-b.lat,a.lng-b.lng)<0.00009;
  for(let i=0;i<80&&!routeRequests.some(b=>near(b.destination,destination)&&b.stops.length===1&&near(b.stops[0],stopPoint));i++)await sleep(150);
  assert.ok(routeRequests.some(b=>near(b.destination,destination)&&b.stops.length===1&&near(b.stops[0],stopPoint)),'confirmed ordered stop included in routing request '+JSON.stringify(routeRequests));
  assert.ok(searchCalls.some(q=>q.includes('Hospital Destino QA'))&&searchCalls.some(q=>q.includes('Hospital Parada QA')));
  assert.equal(await sql('SELECT count(*) FROM public.rides'),'0');assert.equal(created,0);
  assert.ok(tileRanges.length>0,'real range contract exercised');
  console.log('SHARED_UI_TYPED_SEARCH_STOP_CONFIRMATION_QA_OK '+JSON.stringify({searchCalls,reversePoints,routeRequests,tileRanges,created,syntheticCartography:true,physicalMap:false}));
 }else if(creation){
  await sql("UPDATE public.drivers SET name='CONDUTOR',vehicle_model='Veículo QA',vehicle_color='Branco',vehicle_plate='QAA1B23',last_location_at=clock_timestamp() WHERE id=fid(32)");
  const p=await open('passenger',process.argv[2],'modules/corridas/index.html','/inicio',pax);
  await p.wait(v=>v.buttons.some(t=>/digite seu destino/i.test(t))&&v.body.includes('EMBARQUE GPS QA'),'home destination selector');
  await p.act('digite seu destino');
  await p.wait(v=>v.body.includes('DESTINO SALVO QA'),'account saved destination');
  await p.act('DESTINO SALVO QA');
  await p.wait(v=>v.route.includes('/inicio')&&v.body.includes('DESTINO SALVO QA')&&/10,00/.test(v.body)&&v.buttons.some(t=>/solicitar corrida|confirmar carro/i.test(t)),'route and checkout');
  for(let i=0;i<80;i++){if(await p.evalJS('Array.from(document.querySelectorAll("button")).some(e=>!e.disabled&&e.getClientRects().length&&/solicitar corrida|confirmar carro/i.test(e.innerText))'))break;await sleep(150);}
  assert.equal(await sql('SELECT count(*) FROM public.rides'),'0');
  await p.act('solicitar corrida|confirmar carro');
  await p.wait(v=>v.route.includes('/revisar-solicitacao')&&v.buttons.some(t=>/confirmar pontos e consultar preço/i.test(t)),'review before quote');
  await p.act('confirmar pontos e consultar preço');
  await p.wait(v=>/preço confirmado pelo servidor/i.test(v.body)&&v.buttons.some(t=>/confirmar corrida por.*13,32/i.test(t)),'server quote displayed');
  assert.equal(await sql('SELECT count(*) FROM public.rides'),'0');assert.equal(created,0);assert.deepEqual(protocol.filter(x=>['receipt','quote','create'].includes(x)),['receipt','quote']);
  await p.act('confirmar corrida por.*13,32');
  await p.wait(v=>v.route.includes(rideId)&&/buscando motoristas|procurando/i.test(v.body),'ride search after explicit confirmation');
  assert.equal(created,1);assert.equal(await sql('SELECT count(*) FROM public.rides'),'1');assert.equal(await sql("SELECT fare_amount_cents FROM public.rides WHERE id="+lit(rideId)),'1332');
  assert.deepEqual(protocol.filter(x=>['receipt','quote','create'].includes(x)),['receipt','quote','create']);
  const d=await open('driver',process.argv[3],'index.html','/motorista/app',driver);
  await d.wait(v=>v.buttons.some(t=>/aceitar corrida/i.test(t)),'created ride driver offer');
  await d.act('aceitar corrida');
  await d.wait(v=>/indo ao passageiro/i.test(v.body),'created ride accepted');
  await p.evalJS('window.dispatchEvent(new Event("online"))');
  await p.wait(v=>/CONDUTOR/i.test(v.body),'created ride passenger observes acceptance');
  assert.equal(await state(),'motorista_a_caminho');assert.equal(created,1);
  console.log('SHARED_UI_CREATE_SIGNED_QUOTE_QA_OK '+JSON.stringify({protocol,created,priceCents:1332,explicitTwoPresses:true,savedDestination:true,simulatedGps:true,simulatedReceipt:true,realWrites:0}));
 }else{
 await sql("UPDATE public.drivers SET name='CONDUTOR',vehicle_model='Veículo QA',vehicle_color='Branco',vehicle_plate='QAA1B23',last_location_at=clock_timestamp() WHERE id=fid(32)");
 await sql("INSERT INTO public.rides(id,passenger_id,status,category,origin, destination,origin_lat,origin_lng,destination_lat,destination_lng,origin_name,destination_name,intermediates,estimated_price,fare_amount_cents,payment_method,offered_driver_ids,candidate_driver_ids,request_expires_at,search_expires_at) VALUES("+lit(rideId)+",fid(21),'procurar_motorista','carros','{\"lat\":-9.4,\"lng\":-40.5}','{\"lat\":-9.42,\"lng\":-40.51}',-9.4,-40.5,-9.42,-40.51,'EMBARQUE COMPARTILHADO QA','DESTINO COMPARTILHADO QA','[]',10,1000,'cash',ARRAY[fid(22)],ARRAY[fid(22)],clock_timestamp()+interval '2 minutes',clock_timestamp()+interval '3 minutes')");
 // Serialize Chrome startup; the two sessions remain independent and active together.
 const p=await open('passenger',process.argv[2],'modules/corridas/index.html','/corrida/'+rideId,pax);
 const d=await open('driver',process.argv[3],'index.html','/motorista/app',driver);
 await p.wait(v=>/procurando|buscando|motorista/i.test(v.body)&&v.route.includes(rideId),'search screen');
 // Deliberately lose realtime; focus/online and foreground read fallback must recover the offer.
 await d.evalJS('window.dispatchEvent(new Event("online"))');
 await d.wait(v=>v.buttons.some(t=>/aceitar corrida/i.test(t)),'offer screen');
 assert.equal(await state(),'procurar_motorista');
 await d.act('aceitar corrida',0.35);
 await sleep(300);assert.equal(await state(),'procurar_motorista');assert.equal(writes.length,0);
 await d.act('aceitar corrida');
 await d.wait(v=>/indo ao passageiro/i.test(v.body)&&v.buttons.some(t=>/digitar PIN e iniciar corrida/i.test(t)),'accepted controls');
 assert.equal(await state(),'motorista_a_caminho');
 assert.deepEqual(writes,['driver_accept_ride']);
 await p.evalJS('window.dispatchEvent(new Event("online"))');
 await p.wait(v=>/CONDUTOR/i.test(v.body),'passenger observes acceptance');
 assert.equal(await sql('SELECT driver_vehicle_plate FROM public.rides WHERE id='+lit(rideId)),'QAA1B23');
 assert.equal(await state(),'motorista_a_caminho');
 assert.deepEqual(writes,['driver_accept_ride']);
 console.log('SHARED_COMPILED_APPS_ACCEPT_QA_OK '+JSON.stringify({rideId,reads,writes,actualPostgres:true,syntheticAuth:true,device:'NOT_TESTED',realtime:false,creation:'NOT_TESTED'}));
 // Only extract the displayed four-digit PIN from the passenger's DOM.
 const readPin=async()=>{
  const probe=String(function(){
   const heading=[...document.querySelectorAll('p,span,h2,h3,h4')].find(e=>/^pin de segurança$/i.test(e.innerText.trim())&&e.getClientRects().length);
   if(!heading)return null;
   let parent=heading.parentElement;
   for(let i=0;i<4&&parent;i++,parent=parent.parentElement){
    const digits=[...parent.querySelectorAll('span,div')].filter(e=>e.childElementCount===0&&e.getClientRects().length&&/^\d$/.test(e.innerText.trim())).map(e=>e.innerText.trim());
    if(digits.length===4)return digits.join('');
   }
   return null;
  });
  for(let i=0;i<80;i++){const pin=await p.evalJS('('+probe+')()');if(/^\d{4}$/.test(pin??''))return pin;await sleep(150);}
  throw Error('Passenger protected PIN not rendered');
 };
 const pin=await readPin();
 assert.equal(await sql("SELECT security_code FROM public.ride_security_secrets WHERE ride_id="+lit(rideId)),pin);
 assert.equal(await sql("SELECT security_code IS NULL FROM public.rides WHERE id="+lit(rideId)),'t');
 assert.equal(await actor(driver,"(SELECT count(*) FROM public.ride_security_secrets WHERE ride_id="+lit(rideId)+")"),0);
 assert.equal((await rpc(driver,'get_passenger_ride_security_code',{_ride_id:rideId})).ok,false);
 console.log('SHARED_PASSENGER_PIN_ONLY_QA_OK');
 await d.setGps(-9.4,-40.5);
 // Fresh synthetic location at the pickup in disposable DB. Presence transport
 // is deliberately not claimed or exercised by this isolated test.
 await sql("UPDATE public.drivers SET current_lat=-9.4,current_lng=-40.5,last_location_at=clock_timestamp() WHERE id=fid(32)");
 await d.act('digitar PIN e iniciar corrida');
 await d.wait(v=>v.body.includes('PIN do passageiro')||v.buttons.some(t=>/confirmar PIN e iniciar corrida/i.test(t)),'PIN dialog');
 const wrong=pin==='0000'?'0001':'0000';
 await d.fillPin(wrong);
 await d.act('confirmar PIN e iniciar corrida');
 await d.wait(v=>/código incorreto|tentativa/i.test(v.body),'incorrect PIN visible error');
 assert.equal(await state(),'motorista_chegou');
 assert.equal(await sql("SELECT security_code_failed_attempts FROM public.rides WHERE id="+lit(rideId)),'1');
 assert.equal(attempts.filter(x=>x.name==='driver_start_ride'&&!x.ok).length,1);
 await p.evalJS('window.dispatchEvent(new Event("online"))');
 await p.wait(v=>/chegou|embarque/i.test(v.body),'passenger arrived phase');
 assert.equal(await readPin(),pin);
 console.log('SHARED_WRONG_PIN_STAYS_ARRIVED_QA_OK');
 await d.fillPin(pin);
 await d.act('confirmar PIN e iniciar corrida');
 await d.wait(v=>v.buttons.some(t=>/finalizar corrida/i.test(t)),'started trip controls');
 assert.equal(await state(),'em_viagem');
 assert.equal(await sql("SELECT count(*) FROM public.ride_security_secrets WHERE ride_id="+lit(rideId)),'0');
 await p.evalJS('window.dispatchEvent(new Event("online"))');
 await p.wait(v=>/a caminho do destino|em viagem/i.test(v.body)&&!/pin de segurança/i.test(v.body),'passenger in trip hides PIN');
 console.log('SHARED_CORRECT_PIN_START_BOTH_APPS_QA_OK');
 await d.act('finalizar corrida');
 // Some versions expose a second confirmation. Only use the rendered CTA.
 for(let i=0;i<30&&await state()==='em_viagem';i++){
  const v=await d.view();
  if(v.buttons.some(t=>/confirmar finalização|confirmar encerramento/i.test(t))){await d.act('confirmar finalização|confirmar encerramento');break;}
  await sleep(150);
 }
 await d.wait(v=>/avali|finalizada|concluída/i.test(v.body),'driver finished');
 assert.equal(await state(),'finalizada');
 await p.evalJS('window.dispatchEvent(new Event("online"))');
 await p.wait(v=>/avali|finalizada|concluída/i.test(v.body)&&!/pin de segurança/i.test(v.body),'passenger finished');
 assert.equal(await sql("SELECT estimated_price=10 AND final_price=10 AND fare_amount_cents=1000 FROM public.rides WHERE id="+lit(rideId)),'t');
 assert.deepEqual(writes,['driver_accept_ride','driver_mark_arrived','driver_start_ride','driver_finish_ride']);
 console.log('SHARED_COMPILED_APPS_PIN_FINISH_QA_OK '+JSON.stringify({reads,writes,wrongPinRejected:true,pricePreserved:true,actualPostgres:true,syntheticGps:true,syntheticAuth:true,device:'NOT_TESTED',realtime:false,creation:'NOT_TESTED'}));
 // Close the actual post-ride evaluation before requesting another offer.
 await d.wait(v=>v.buttons.some(t=>/pular avaliação/i.test(t)),'first ride rating screen');
 await d.act('pular avaliação');
 await d.wait(v=>!/como foi o passageiro/i.test(v.body),'rating dismissed');
 // Second independent ride; no terminal row is rewritten.
 rideId=fid(72);writes.length=0;attempts.length=0;
 await sql("UPDATE public.drivers SET current_lat=-9.4,current_lng=-40.5,last_location_at=clock_timestamp() WHERE id=fid(32)");
 await sql("INSERT INTO public.rides(id,passenger_id,status,category,origin,destination,origin_lat,origin_lng,destination_lat,destination_lng,origin_name,destination_name,intermediates,estimated_price,fare_amount_cents,payment_method,offered_driver_ids,candidate_driver_ids,request_expires_at,search_expires_at) VALUES("+lit(rideId)+",fid(21),'procurar_motorista','carros','{\"lat\":-9.4,\"lng\":-40.5}','{\"lat\":-9.42,\"lng\":-40.51}',-9.4,-40.5,-9.42,-40.51,'SEGUNDO EMBARQUE QA','SEGUNDO DESTINO QA','[]',10,1000,'cash',ARRAY[fid(22)],ARRAY[fid(22)],clock_timestamp()+interval '2 minutes',clock_timestamp()+interval '3 minutes')");
 await d.setGps(-9.38,-40.5);
 await Promise.all([p.go('/corrida/'+rideId),d.go('/motorista/app')]);
 await d.wait(v=>v.buttons.some(t=>/aceitar corrida/i.test(t)),'second ride offer');
 await d.act('aceitar corrida');
 await d.wait(v=>/indo ao passageiro/i.test(v.body),'second ride accepted');
 await p.evalJS('window.dispatchEvent(new Event("online"))');
 await p.wait(v=>/CONDUTOR/i.test(v.body)&&v.route.includes(rideId),'second passenger accepted');
 assert.equal(await state(),'motorista_a_caminho');
 await readPin();
 await p.act('cancelar corrida|cancelar viagem');
 await p.wait(v=>v.buttons.some(t=>/confirmar cancelamento/i.test(t)),'cancel dialog');
 await p.act('manter corrida');
 assert.equal(await state(),'motorista_a_caminho');
 assert.equal(cancelCalls,0);
 await p.act('cancelar corrida|cancelar viagem');
 await p.wait(v=>v.buttons.some(t=>/confirmar cancelamento/i.test(t)),'cancel dialog reopened');
 // Preserve the driver's last confirmed state while reads are unavailable.
 offline.add('driver');
 await d.evalJS('window.dispatchEvent(new Event("offline"))');
 const before=await d.view();
 assert.match(before.body,/indo ao passageiro/i);
 lostCancelReply=true;
 await p.act('confirmar cancelamento');
 for(let i=0;i<80&&await state()!=='cancelada_passageiro';i++)await sleep(150);
 assert.equal(await state(),'cancelada_passageiro');
 assert.equal(cancelCalls,1);
 assert.equal(await sql("SELECT cancellation_fee=0 AND cancelled_by='passenger' FROM public.rides WHERE id="+lit(rideId)),'t');
 assert.equal(await sql("SELECT count(*) FROM public.cancellation_fees"),'0');
 assert.equal(await sql("SELECT count(*) FROM public.ride_security_secrets WHERE ride_id="+lit(rideId)),'0');
 assert.equal((await rpc(pax,'get_passenger_ride_security_code',{_ride_id:rideId})).ok,false);
 await p.evalJS('window.dispatchEvent(new Event("online"))');
 await p.wait(v=>/cancelad|encerrad/i.test(v.body)&&!/pin de segurança/i.test(v.body),'passenger recovers committed cancellation');
 offline.delete('driver');
 await d.evalJS('window.dispatchEvent(new Event("online"));window.dispatchEvent(new Event("focus"))');
 await d.wait(v=>!/indo ao passageiro|digitar PIN e iniciar corrida/i.test(v.body)&&!v.buttons.some(t=>/digitar PIN e iniciar corrida/i.test(t)),'driver recovers terminal cancellation');
 assert.deepEqual(writes,['driver_accept_ride','cancel_own_ride']);
 assert.equal(cancelCalls,1);
 console.log('SHARED_CANCEL_LOST_REPLY_RECOVERY_QA_OK '+JSON.stringify({cancelCalls,driverRecovered:true,passengerRecovered:true,pinRevoked:true,syntheticFee:0,realWrites:0}));

 // New independent trips after terminal cancellation; keep each original row.
 const seedOffer=async n=>{
  rideId=fid(n);writes.length=0;attempts.length=0;
  await sql("UPDATE public.drivers SET current_lat=-9.4,current_lng=-40.5,last_location_at=clock_timestamp() WHERE id=fid(32)");
  await sql("INSERT INTO public.rides(id,passenger_id,status,category,origin,destination,origin_lat,origin_lng,destination_lat,destination_lng,origin_name,destination_name,intermediates,estimated_price,fare_amount_cents,payment_method,offered_driver_ids,candidate_driver_ids,request_expires_at,search_expires_at) VALUES("+lit(rideId)+",fid(21),'procurar_motorista','carros','{\"lat\":-9.4,\"lng\":-40.5}','{\"lat\":-9.42,\"lng\":-40.51}',-9.4,-40.5,-9.42,-40.51,'EMBARQUE MOTORISTA QA','DESTINO MOTORISTA QA','[]',10,1000,'cash',ARRAY[fid(22)],ARRAY[fid(22)],clock_timestamp()+interval '2 minutes',clock_timestamp()+interval '3 minutes')");
  await Promise.all([p.go('/corrida/'+rideId),d.go('/motorista/app')]);
  await d.evalJS('window.dispatchEvent(new Event("online"));window.dispatchEvent(new Event("focus"))');
  await d.wait(v=>v.buttons.some(t=>/aceitar corrida/i.test(t))&&v.buttons.some(t=>/^recusar$/i.test(t)),'driver action offer');
  await p.wait(v=>v.route.includes(rideId)&&/buscando motoristas|procurando/i.test(v.body),'passenger searching new offer');
 };
 await seedOffer(73);
 await d.act('^recusar$');
 for(let i=0;i<80&&!writes.includes('driver_reject_ride');i++)await sleep(150);
 assert.deepEqual(writes,['driver_reject_ride']);assert.equal(await state(),'procurar_motorista');
 assert.equal(await sql("SELECT fid(22)=ANY(rejected_driver_ids) AND NOT(fid(22)=ANY(offered_driver_ids)) AND driver_id IS NULL FROM public.rides WHERE id="+lit(rideId)),'t');
 await d.evalJS('window.dispatchEvent(new Event("online"));window.dispatchEvent(new Event("focus"))');
 await d.wait(v=>!v.buttons.some(t=>/aceitar corrida/i.test(t)),'rejected offer removed');
 await p.evalJS('window.dispatchEvent(new Event("online"))');
 await p.wait(v=>v.route.includes(rideId)&&/buscando motoristas|procurando/i.test(v.body),'passenger remains searching after rejection');
 assert.equal(driverActions.length,1);
 console.log('SHARED_DRIVER_REJECT_UI_QA_OK');
 // Independently verify the searching-state cancellation action, but do not
 // let failure of this separate scenario prevent diagnosis of driver cancellation.
 let searchCancelFailure=null;
 try{
  await p.act('cancelar corrida|cancelar viagem|cancelar busca|cancelar solicitaç|^cancelar$');
  await p.wait(v=>v.buttons.some(t=>/confirmar cancelamento/i.test(t)),'cancel rejected ride');
  await p.act('confirmar cancelamento');
  for(let i=0;i<80&&await state()!=='cancelada_passageiro';i++)await sleep(150);
  assert.equal(await state(),'cancelada_passageiro');
  console.log('SHARED_PASSENGER_SEARCH_CANCEL_UI_QA_OK');
 }catch(e){
  searchCancelFailure=String(e);
  console.log('SHARED_PASSENGER_SEARCH_CANCEL_UI_FAILURE '+JSON.stringify({error:searchCancelFailure,view:await p.view(),state:await state()}));
  // Explicit laboratory cleanup only, not claimed as a UI success. Use the
  // authenticated owner RPC to close the fixture, preserve the failed gate.
  if(await state()==='procurar_motorista'){
   const cleanup=await actor(pax,"(SELECT row_to_json(c) FROM public.cancel_own_ride("+lit(rideId)+") c)");
   assert.equal(cleanup.ok,true);
  }
  assert.equal(await state(),'cancelada_passageiro');
  console.log('SHARED_SEARCH_CANCEL_FIXTURE_CLEANUP_ONLY');
 }
 await p.evalJS('window.dispatchEvent(new Event("online"))');
 await p.wait(v=>/cancelad|encerrad/i.test(v.body)||v.route.includes('/inicio'),'rejected ride ended');
 await seedOffer(74);
 await d.act('aceitar corrida');
 await d.wait(v=>/indo ao passageiro/i.test(v.body),'driver accepted fourth ride');
 await p.evalJS('window.dispatchEvent(new Event("online"))');
 await p.wait(v=>/CONDUTOR/i.test(v.body)&&/pin de segurança/i.test(v.body),'passenger sees accepted driver and PIN');
 assert.equal(await state(),'motorista_a_caminho');assert.equal(await sql("SELECT count(*) FROM public.ride_security_secrets WHERE ride_id="+lit(rideId)),'1');
 await d.act('^cancelar corrida$');
 await d.wait(v=>v.buttons.some(t=>/confirmar cancelamento/i.test(t)),'driver cancel reason dialog');
 await d.act('não consigo atender esta corrida');
 await d.act('confirmar cancelamento');
 for(let i=0;i<80&&await state()!=='procurar_motorista';i++)await sleep(150);
 assert.equal(await state(),'procurar_motorista');
 assert.deepEqual(writes,['driver_accept_ride','driver_cancel_ride']);
 assert.equal(await sql("SELECT driver_id IS NULL AND accepted_driver_id IS NULL AND fid(22)=ANY(rejected_driver_ids) AND estimated_price=10 AND fare_amount_cents=1000 FROM public.rides WHERE id="+lit(rideId)),'t');
 assert.equal(await sql("SELECT count(*) FROM public.ride_security_secrets WHERE ride_id="+lit(rideId)),'0');
 await p.evalJS('window.dispatchEvent(new Event("online"))');
 await p.wait(v=>v.route.includes(rideId)&&/buscando motoristas|procurando/i.test(v.body)&&!/pin de segurança/i.test(v.body),'passenger resumes search and hides old PIN');
 await d.wait(v=>!/indo ao passageiro/i.test(v.body)&&!v.buttons.some(t=>/digitar PIN e iniciar corrida|aceitar corrida/i.test(t)),'driver released after cancellation');
 assert.deepEqual(driverActions,[{action:'reject',rideId:fid(73),reason:null},{action:'cancel',rideId:fid(74),reason:'Não consigo atender esta corrida'}]);
 console.log('SHARED_DRIVER_CANCEL_UI_QA_OK '+JSON.stringify({driverActions,passengerSearching:true,oldPinRevoked:true,pricePreserved:true,actualSql:true,redispatch:'SYNTHETIC_DEFERRED',realWrites:0}));
 assert.equal(searchCancelFailure,null,'Independent searching cancellation UI remains unresolved');

 }
}catch(e){console.error('SHARED_COMPILED_APPS_FAILURE',String(e));throw e}
finally{for(const a of resources){a.ws?.close();a.chrome?.kill();await new Promise(ok=>a.server.close(ok));await sleep(300);rmSync(a.profile,{recursive:true,force:true,maxRetries:3,retryDelay:300});}}
