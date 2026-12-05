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
const reports=[],privateReports=[];
let fixtureMode=false;
const fixtureHost='https://tbbzkrfupmqdywnzgnms.supabase.co';
const fixtureId='00000000-0000-4000-8000-000000000101';
const fixtureDriverId='00000000-0000-4000-8000-000000000102';
const fixtureDomainId='00000000-0000-4000-8000-000000000103';
const fixtureName='Pessoa de Teste APOIS Homologação';
const fixtureDate='2026-12-01T12:00:00Z';
const fixtureUser={id:fixtureId,aud:'authenticated',role:'authenticated',email:'qa@example.invalid',app_metadata:{provider:'email',providers:['email']},user_metadata:{name:fixtureName,full_name:fixtureName},created_at:fixtureDate,updated_at:fixtureDate};
const fixtureProfile={id:fixtureDomainId,auth_user_id:fixtureId,name:fixtureName,full_name:fixtureName,email:fixtureUser.email,phone:null,avatar_url:null,city:'Petrolina',average_rating:null,completed_rides:0,is_blocked:false,created_at:fixtureDate,updated_at:fixtureDate};
const fixtureDriver={id:fixtureDriverId,user_id:fixtureDomainId,name:fixtureName,email:fixtureUser.email,photo_url:null,category:'carros',vehicle_model:'Veículo de teste',vehicle_color:'Branco',vehicle_plate:null,vehicle_year:2025,rating:null,average_rating:null,total_ratings:0,completed_rides:0,approval_status:'approved',documents_status:'approved',subscription_status:'teste',city:'Petrolina',is_online:false,created_at:fixtureDate};
const fixtureCounts=new Map(),blockedDriverReads=new Map();
let driverPublicCountAvailable=true,driverOwnerAvailable=true;
let notificationMode='empty',notificationWriteFail=false;
const noticeA='00000000-0000-4000-8000-000000000201',noticeB='00000000-0000-4000-8000-000000000202';
const legacyNotice={user_id:fixtureDomainId,title:'Pagamento confirmado',body:'A multa foi paga e sua carteira foi atualizada.',read_at:null,created_at:fixtureDate};
const notificationRows=[
 {...legacyNotice,id:noticeA,data:{category:'payment',fee_id:'12345678-aaaa-4aaa-aaaa-aaaaaaaaaaaa'}},
 {...legacyNotice,id:noticeB,data:{category:'payment',fee_id:'87654321-aaaa-4aaa-aaaa-aaaaaaaaaaaa'}}
];
const foreignNotice={...legacyNotice,id:'00000000-0000-4000-8000-000000000203',user_id:fixtureId,title:'NOTIFICACAO DE OUTRA IDENTIDADE',data:null};
let notificationWrites=0;
const fixturePixRideId='00000000-0000-4000-8000-000000000104';
const fixturePixRow={id:fixturePixRideId,origin_name:'Origem sintética QA',destination_name:'Destino sintético QA',final_price:18,estimated_price:18,payment_status:'pending'};

// History/detail fixtures are enabled only after the existing empty-history tests.
let driverRideMode=false,driverRideOutage=false,delayRideId=null,delayedDetailReads=0;
const rideA='10000000-0000-4000-8000-000000000301',rideB='20000000-0000-4000-8000-000000000302',foreignRide='30000000-0000-4000-8000-000000000303';
const syntheticNow=new Date(),syntheticOlder=new Date(syntheticNow.getTime()-3*86400000);
const fixtureHistoryRows=[rideA,rideB].map((id,i)=>{
 const at=(i?syntheticOlder:syntheticNow).toISOString();
 return {id,status:i?'cancelada_passageiro':'finalizada',category:'carros',origin_name:i?'EMBARQUE B SINTETICO':'EMBARQUE A SINTETICO',destination_name:i?'DESTINO B SINTETICO':'DESTINO A SINTETICO',pickup_label:null,pickup_short_label:null,distance_km:5,duration_min:12,estimated_price:25,final_price:i?null:25,payment_method:'cash',created_at:at,accepted_at:at,started_at:i?null:at,completed_at:i?null:at,cancelled_at:i?at:null,cancellation_reason:i?'Cancelamento sintético':null,passenger_id:null,driver_to_passenger_rating:i?null:4,driver_to_passenger_comment:i?null:'AVALIACAO SINTETICA A',driver_rated_at:i?null:at,passenger_rating:i?null:5,passenger_rating_comment:null,passenger_rated_at:i?null:at,driver_name:fixtureName,driver_vehicle_model:'Veículo sintético',driver_vehicle_color:'Branco',driver_vehicle_plate:null};
});
const detailSelect='id,status,category,origin_name,destination_name,pickup_label,pickup_short_label,distance_km,duration_min,estimated_price,final_price,payment_method,created_at,accepted_at,started_at,completed_at,cancelled_at,cancellation_reason,passenger_id,driver_to_passenger_rating,driver_to_passenger_comment,driver_rated_at,driver_name,driver_vehicle_model,driver_vehicle_color,driver_vehicle_plate';
const historySelect='id,status,category,payment_method,passenger_id,origin_name,destination_name,final_price,estimated_price,distance_km,duration_min,completed_at,created_at,accepted_at,passenger_rating,passenger_rating_comment,passenger_rated_at';
// Extra session and support journeys, all handled by local CDP fixtures only.
let supportMode=false,supportFail=false,supportWrites=0,secondSession=null;
let authCase=null;
const secondAuth='40000000-0000-4000-8000-000000000401',secondDomain='40000000-0000-4000-8000-000000000402',secondDriver='40000000-0000-4000-8000-000000000403',secondRide='40000000-0000-4000-8000-000000000404';
const secondUser={...fixtureUser,id:secondAuth,email:'qa2@example.invalid',user_metadata:{name:'Segunda pessoa sintética',full_name:'Segunda pessoa sintética'}};
const secondProfile={...fixtureProfile,id:secondDomain,auth_user_id:secondAuth,name:'Segunda pessoa sintética',full_name:'Segunda pessoa sintética',email:secondUser.email};
const secondDriverRow={...fixtureDriver,id:secondDriver,user_id:secondDomain,name:secondProfile.name,email:secondUser.email};
const secondRideRow={...fixtureHistoryRows[0],id:secondRide,origin_name:'EMBARQUE CONTA B SINTETICO',destination_name:'DESTINO CONTA B SINTETICO',driver_to_passenger_comment:null,driver_to_passenger_rating:null,driver_name:secondProfile.name};
// Passenger active ride fixtures are enabled only after the existing public/private gates.
let passengerActiveMode=false,passengerOutage=false,passengerDelayB=false,passengerReads=0,passengerBReads=0;
const paxRideA='50000000-0000-4000-8000-000000000501',paxRideB='50000000-0000-4000-8000-000000000502',paxForeign='50000000-0000-4000-8000-000000000503';
const paxTime=new Date().toISOString(),paxTimeNew=new Date(Date.now()+1000).toISOString();
const paxBase={passenger_id:fixtureDomainId,driver_id:fixtureDriverId,status:'motorista_a_caminho',category:'carros',origin:{lat:-9.4,lng:-40.5},destination:{lat:-9.42,lng:-40.51},origin_lat:-9.4,origin_lng:-40.5,destination_lat:-9.42,destination_lng:-40.51,origin_name:'EMBARQUE PAX QA',destination_name:'DESTINO PAX QA',intermediates:[],estimated_price:15,payment_method:'cash',created_at:paxTime,updated_at:paxTime,accepted_at:paxTime,driver_vehicle_model:'Veículo QA',driver_vehicle_color:'Branco',driver_vehicle_plate:'QAA1B23',driver_rating:4.8,security_code:null};
const paxA={...paxBase,id:paxRideA,driver_name:'CONDUTOR A SINTETICO'},paxB={...paxBase,id:paxRideB,driver_name:'CONDUTOR B SINTETICO'},paxOther={...paxBase,id:paxForeign,passenger_id:secondDomain,driver_name:'CONDUTOR ESTRANHO SINTETICO'};
let paxCurrent=paxA,paxAFinal=null;
let paxRatingMode='fail',paxRatingAttempts=0,paxRatingCommitted=0;
const fixtureCompletedRides=7; // deliberate nonzero synthetic count, never operational data
const countFixture=(key)=>fixtureCounts.set(key,(fixtureCounts.get(key)??0)+1);
function fixtureResponse(request){
 const u=new URL(request.url);
 if(u.origin!==fixtureHost)return null;
 const method=request.method,path=u.pathname;
 if(method==='OPTIONS')return {status:204,body:null};
 if(authCase){
  const auth=Object.entries(request.headers??{}).find(([k])=>k.toLowerCase()==='authorization')?.[1];
  if(method==='POST'&&path==='/auth/v1/token'&&u.searchParams.get('grant_type')==='refresh_token'){
   let payload;try{payload=JSON.parse(request.postData??'{}')}catch{return null;}
   if(payload.refresh_token!==authCase.refreshToken)return {status:400,body:{code:'refresh_token_not_found',msg:'Invalid Refresh Token: Not Found'}};
   authCase.refreshCalls++;
   if(authCase.fresh)return {status:200,body:authCase.fresh};
   return {status:400,body:{code:'refresh_token_not_found',msg:'Invalid Refresh Token: Not Found'}};
  }
  // This is an emulated auth response, never a live credential or JWT signature.
  if(!authCase.fresh||auth!=='Bearer '+authCase.fresh.access_token){
   authCase.deniedCalls++;
   return {status:401,body:{code:'bad_jwt',message:'Synthetic expired or revoked credential'}};
  }
 }
 const accept=Object.entries(request.headers??{}).find(([k])=>k.toLowerCase()==='accept')?.[1]??'';
 const row=x=>String(accept).includes('vnd.pgrst.object')?x:[x];
 if(secondSession){
  // During the cross-tab switch, do not allow old-token reads to receive the
  // second account's data, and never fall through to first-account fixtures.
  const auth=Object.entries(request.headers??{}).find(([k])=>k.toLowerCase()==='authorization')?.[1];
  if(auth!=='Bearer '+secondSession.access_token)return {status:401,body:{message:'synthetic identity mismatch'}};
  const q=u.searchParams,eq=(k,id)=>q.get(k)==='eq.'+id;
  if(method==='GET'&&path==='/auth/v1/user')return {status:200,body:secondUser};
  if(method==='GET'&&path==='/rest/v1/users'&&(eq('auth_user_id',secondAuth)||eq('id',secondDomain)))return {status:200,body:row(secondProfile)};
  if(method==='GET'&&path==='/rest/v1/drivers'&&q.get('select')==='id'&&eq('user_id',secondDomain)&&[...q.keys()].length===2)return {status:200,body:row({id:secondDriver})};
  if(method==='POST'&&path==='/rest/v1/rpc/driver_get_profile')return {status:200,body:secondDriverRow};
  if(method==='POST'&&path==='/rest/v1/rpc/get_driver_ride_settlement'){
   let args;try{args=JSON.parse(request.postData??'{}')}catch{return null}
   return Object.keys(args).length===1&&args._ride_id===secondRide?{status:200,body:{ok:false}}:null;
  }
  if(method==='GET'&&path==='/rest/v1/rides'&&eq('driver_id',secondDriver)){
   if(q.get('select')===detailSelect&&q.has('id')&&[...q.keys()].length===3){
    if(eq('id',secondRide))return {status:200,body:row(secondRideRow)};
    return String(accept).includes('vnd.pgrst.object')?{status:406,body:{code:'PGRST116',message:'No fixture rows',details:'The result contains 0 rows'}}:{status:200,body:[]};
   }
   if(q.get('select')==='id,origin_name,destination_name,final_price,estimated_price,payment_status'&&eq('payment_method','pix_direct')&&eq('status','finalizada')&&eq('payment_status','pending')&&q.get('order')==='completed_at.desc'&&q.get('limit')==='20'&&[...q.keys()].length===7)return {status:200,body:[]};
  }
  return null;
 }
 if(method==='GET'&&path==='/auth/v1/user')return {status:200,body:fixtureUser};
 if(supportMode&&kind==='driver'&&method==='POST'&&path==='/rest/v1/form_submissions'){
  let payload;try{payload=JSON.parse(request.postData??'{}')}catch{return null}
  if(!payload||Object.keys(payload).sort().join(',')!=='consent,kind,payload,source,status'||payload.kind!=='contact'||payload.source!=='apois-driver-app'||payload.consent!==true||payload.status!=='new')return null;
  const d=payload.payload;
  if(!d||Object.keys(d).sort().join(',')!=='auth_user_id,category,channel,domain_user_id,driver_id,message,ride_id,subject'||d.channel!=='driver_support'||d.auth_user_id!==fixtureId||d.domain_user_id!==fixtureDomainId||d.driver_id!==fixtureDriverId||d.ride_id!==rideA||d.subject!=='Assunto QA sintetico'||d.message!=='Mensagem QA sintetica de suporte')return null;
  supportWrites++;
  return supportFail?{status:503,body:{message:'synthetic support outage'}}:{status:201,body:null};
 }
 // Only explicit read methods and the known read-only profile RPC are mocked.
 // No POST/PATCH/DELETE for rides, presence, payments, uploads, messages or users.
 if(method==='POST'&&path==='/rest/v1/rpc/driver_get_profile'&&kind==='driver')return {status:200,body:fixtureDriver};
 // QA283 pinned consumer sends the current AUTH UUID, and the scoped RPC
 // returns an array of public fields. Never mock another identity or mutation.
 if(method==='POST'&&path==='/rest/v1/rpc/get_driver_ride_settlement'&&kind==='driver'&&driverRideMode){
  let args;try{args=JSON.parse(request.postData??'{}')}catch{return null}
  if(Object.keys(args).length!==1||![rideA,rideB].includes(args._ride_id))return null;
  return {status:200,body:args._ride_id===rideA?{ok:true,settlement:{passenger_charge:25,driver_earning:25,payment_method:'cash',payment_status:'cash_confirmed',status:'settled',currency:'BRL',settled_at:syntheticNow.toISOString()}}:{ok:false}};
 }
 if(method==='POST'&&path==='/rest/v1/rpc/get_driver_public_profile'&&kind==='driver'&&driverPublicCountAvailable){
  let args;try{args=JSON.parse(request.postData??'{}')}catch{return null}
  if(!args||Object.keys(args).length!==1||args.target_user_id!==fixtureId)return null;
  return {status:200,body:[{user_id:fixtureDomainId,name:fixtureName,photo_url:null,city:'Petrolina',state:'PE',category:fixtureDriver.category,vehicle_model:fixtureDriver.vehicle_model,vehicle_color:fixtureDriver.vehicle_color,vehicle_plate:null,vehicle_year:fixtureDriver.vehicle_year,average_rating:null,total_ratings:0,completed_rides:fixtureCompletedRides,approval_status:'aprovado',is_online:false,member_since:fixtureDate}]};
 }
 if(method==='POST'&&path==='/rest/v1/rpc/get_passenger_payment_methods'&&kind==='passenger')return {status:200,body:[{id:fixtureDriverId,code:'cash',is_active:true,enabled:true,requires_balance:false}]};
 if(method==='POST'&&path==='/rest/v1/rpc/get_driver_financial_dashboard'&&kind==='driver'){
  let args;try{args=JSON.parse(request.postData??'{}')}catch{return null}
  if(typeof args._from!=='string'||typeof args._to!=='string'||!Number.isFinite(Date.parse(args._from))||!Number.isFinite(Date.parse(args._to))||Date.parse(args._from)>Date.parse(args._to))return null;
  return {status:200,body:{ok:true,driver_id:fixtureDriverId,period:{from:args._from,to:args._to,settled_earnings_cents:0,settled_rides:0},kpis:{today_cents:0,last_7_days_cents:0,month_cents:0},wallet:{balance_cents:0,available_balance_cents:0,pending_balance_cents:0,debt_balance_cents:0,updated_at:fixtureDate},payout:{enabled:false,provider:null,reason:'not_homologated',min_withdrawal_cents:1,destination_confirmed:false,payout_available_at:null},settlements:[],withdrawals:[]}};
 }
 if(path==='/rest/v1/notifications'&&kind==='passenger'){
  const q=u.searchParams;
  if(q.get('user_id')!=='eq.'+fixtureDomainId)return null;
  if(method==='GET'&&q.get('select')==='id,user_id,title,body,data,read_at,created_at'&&q.get('order')==='created_at.desc'&&q.get('limit')==='100'&&[...q.keys()].length===4){
   if(notificationMode==='outage')return {status:503,body:{message:'synthetic notification read outage'}};
   // Deliberately inject a duplicate and a foreign record to exercise UI
   // defense in depth. Real RLS is not simulated or bypassed in production.
   return {status:200,body:notificationMode==='empty'?[]:[notificationRows[0],notificationRows[0],notificationRows[1],foreignNotice]};
  }
  if(method==='PATCH'&&notificationMode==='populated'&&q.get('read_at')==='is.null'){
   const id=q.get('id');
   if((id!==null&&![noticeA,noticeB].some(v=>id==='eq.'+v))||[...q.keys()].length!==(id===null?2:3))return null;
   let body;try{body=JSON.parse(request.postData??'{}')}catch{return null}
   if(!body||Object.keys(body).length!==1||typeof body.read_at!=='string'||!Number.isFinite(Date.parse(body.read_at)))return null;
   notificationWrites++;
   if(notificationWriteFail)return {status:503,body:{message:'synthetic notification update outage'}};
   for(const notice of notificationRows)if(notice.read_at===null&&(id===null||id==='eq.'+notice.id))notice.read_at=body.read_at;
   return {status:204,body:null};
  }
  return null;
 }
 if(passengerActiveMode&&kind==='passenger'&&method==='POST'&&path==='/rest/v1/rpc/rate_passenger_ride'){
  let args;try{args=JSON.parse(request.postData??'{}')}catch{return null}
  if(!paxAFinal||Object.keys(args).sort().join(',')!=='_comment,_rating,_ride_id'||args._ride_id!==paxRideA||args._rating!==5||args._comment!==null)return null;
  paxRatingAttempts++;
  if(paxRatingMode==='fail')return {status:503,body:{message:'Falha sintética de avaliação'},delayMs:300};
  if(paxRatingCommitted)return {status:200,body:{ok:true,ride_id:paxRideA,rating:5,idempotent:true}};
  paxRatingCommitted++;
  paxAFinal={...paxAFinal,passenger_rating:5,updated_at:new Date(Date.now()+5000).toISOString()};
  if(paxCurrent.id===paxRideA)paxCurrent=paxAFinal;
  return {status:200,body:{ok:true,ride_id:paxRideA,rating:5,idempotent:false},delayMs:300};
 }
 if(passengerActiveMode&&kind==='passenger'&&method==='POST'&&path==='/rest/v1/rpc/get_passenger_ride_security_code'){
  let args;try{args=JSON.parse(request.postData??'{}')}catch{return null}
  if(Object.keys(args).length===1&&[paxRideA,paxRideB].includes(args._ride_id))return {status:200,body:{ok:false,code:'security_code_unavailable'}};
  return null;
 }
 if(method!=='GET'&&method!=='HEAD')return null;
 const idEq=(field,value)=>u.searchParams.get(field)==='eq.'+value;
 if(path==='/rest/v1/users'&&(idEq('auth_user_id',fixtureId)||idEq('id',fixtureDomainId)))return {status:200,body:row(fixtureProfile)};
 // The assembled PixDirectReceipts, HelpCenterView, IncidentReportSheet and
 // ride detail use this exact owner lookup. Never allow a broad driver listing.
 if(path==='/rest/v1/drivers'&&kind==='driver'&&driverOwnerAvailable&&method==='GET'&&u.searchParams.get('select')==='id'&&idEq('user_id',fixtureDomainId)&&[...u.searchParams.keys()].length===2)return {status:200,body:row({id:fixtureDriverId})};
 if(passengerActiveMode&&path==='/rest/v1/rides'&&kind==='passenger'&&method==='GET'){
  const q=u.searchParams;
  if(q.get('select')==='*'&&q.has('id')&&[...q.keys()].every(k=>['select','id','passenger_id'].includes(k))&&(!q.has('passenger_id')||idEq('passenger_id',fixtureDomainId))){
   const requested=[paxRideA,paxRideB,paxForeign].find(id=>idEq('id',id));
   if(requested){
    passengerReads++;
    if(passengerOutage)return {status:503,body:{message:'synthetic ride read outage'}};
    const result=requested===paxForeign?paxOther:requested===paxCurrent.id?paxCurrent:requested===paxRideA?(paxAFinal??paxA):paxB;
    if(requested===paxRideB)passengerBReads++;
    return {status:200,body:row(result),delayMs:passengerDelayB&&requested===paxRideB?1200:0};
   }
  }
  if(q.get('select')==='*'&&idEq('passenger_id',fixtureDomainId)&&q.get('status')?.startsWith('in.(')&&q.get('order')==='created_at.desc'&&q.get('limit')==='1'&&[...q.keys()].length===5){
   passengerReads++;
   if(passengerOutage)return {status:503,body:{message:'synthetic recovery outage'}};
   if(paxCurrent.status==='finalizada')return {status:200,body:[]};
   return {status:200,body:row(paxCurrent),delayMs:passengerDelayB&&paxCurrent.id===paxRideB?1200:0};
  }
 }
 if(path==='/rest/v1/rides'&&kind==='driver'&&u.searchParams.has('payment_method')){
  const q=u.searchParams;
  if(method==='GET'&&driverOwnerAvailable&&q.get('select')==='id,origin_name,destination_name,final_price,estimated_price,payment_status'&&idEq('driver_id',fixtureDriverId)&&idEq('payment_method','pix_direct')&&idEq('status','finalizada')&&idEq('payment_status','pending')&&q.get('order')==='completed_at.desc'&&q.get('limit')==='20'&&[...q.keys()].length===7)return {status:200,body:[fixturePixRow]};
  return null;
 }
 if(path==='/rest/v1/rides'&&kind==='driver'&&driverRideMode){
  const q=u.searchParams,select=q.get('select');
  if(method!=='GET'||!idEq('driver_id',fixtureDriverId))return null;
  if(q.has('id')){
   if(select!==detailSelect||[...q.keys()].length!==3)return null;
   const result=fixtureHistoryRows.find(v=>idEq('id',v.id));
   if(driverRideOutage)return {status:503,body:{message:'synthetic details outage'}};
   if(!result)return String(accept).includes('vnd.pgrst.object')?{status:406,body:{code:'PGRST116',message:'No fixture rows',details:'The result contains 0 rows'}}:{status:200,body:[]};
   const delayMs=delayRideId===result.id?900:0;if(delayMs)delayedDetailReads++;
   return {status:200,body:row(result),delayMs};
  }
  if(supportMode&&select==='id,created_at,origin_name,destination_name'&&q.get('order')==='created_at.desc'&&q.get('limit')==='10'&&[...q.keys()].length===4)return {status:200,body:fixtureHistoryRows};
  if(![historySelect,'id,status,final_price,estimated_price'].includes(select)||q.get('order')!=='created_at.desc,id.desc'||!q.has('or')||[...q.keys()].some(k=>!['select','driver_id','or','order','limit','offset'].includes(k)))return null;
  const period=q.get('or');
  const from=period.match(/(?:completed_at|created_at)\.gte\.([^,)]+)/)?.[1];
  const to=period.match(/(?:completed_at|created_at)\.lte\.([^,)]+)/)?.[1];
  if(!from||!to||!Number.isFinite(Date.parse(from))||!Number.isFinite(Date.parse(to)))return null;
  const result=fixtureHistoryRows.filter(v=>Date.parse(v.completed_at??v.created_at)>=Date.parse(from)&&Date.parse(v.completed_at??v.created_at)<=Date.parse(to));
  return {status:200,body:result};
 }
 if(path==='/rest/v1/passenger_wallets'&&idEq('passenger_id',fixtureDomainId))return {status:200,body:row({id:fixtureDriverId,passenger_id:fixtureDomainId,balance:0,currency:'BRL',is_blocked:false,blocked_reason:null,updated_at:fixtureDate})};
 if(path==='/rest/v1/driver_wallets'&&idEq('driver_id',fixtureDriverId))return {status:200,body:row({driver_id:fixtureDriverId,balance:0,available_balance:0,updated_at:fixtureDate})};
 if(path==='/rest/v1/ride_categories')return {status:200,body:[{id:fixtureDriverId,code:'carros',name:'Carro',is_active:true,sort_order:1}]};
 if(path==='/rest/v1/payment_methods')return {status:200,body:[{id:fixtureDriverId,code:'cash',name:'Dinheiro',is_active:true,sort_order:1,requires_balance:false}]};
 if(['/rest/v1/rides','/rest/v1/cancellation_fees','/rest/v1/driver_wallet_transactions','/rest/v1/driver_payout_destinations','/rest/v1/driver_withdrawals','/rest/v1/app_settings'].includes(path)){
  // Empty fixture data are intentional, not a claim of official record absence.
  return String(accept).includes('vnd.pgrst.object')?{status:406,body:{code:'PGRST116',message:'No fixture rows',details:'The result contains 0 rows'}}:{status:200,body:[]};
 }
 return null;
}
if(kind==='driver'){
 const rpc=fixtureHost+'/rest/v1/rpc/get_driver_public_profile';
 const request=id=>({url:rpc,method:'POST',postData:JSON.stringify({target_user_id:id})});
 assert.equal(fixtureResponse(request(fixtureId)).body[0].completed_rides,fixtureCompletedRides);
 assert.equal(fixtureResponse(request(fixtureDriverId)),null,'Foreign fixture driver ID must not be accepted');
 assert.equal(fixtureResponse({url:rpc,method:'POST',postData:JSON.stringify({target_user_id:fixtureId,unexpected:true})}),null);
 assert.equal(fixtureResponse({url:rpc,method:'PATCH',postData:'{}'}),null);
 const drivers=fixtureHost+'/rest/v1/drivers?select=id&user_id=eq.';
 const get=url=>fixtureResponse({url,method:'GET'});
 assert.equal(get(drivers+fixtureDomainId).body[0].id,fixtureDriverId);
 assert.equal(get(drivers+fixtureId),null,'Auth UUID must not substitute the domain UUID');
 assert.equal(get(drivers+fixtureDriverId),null,'Foreign/driver UUID must not substitute the domain UUID');
 assert.equal(get(fixtureHost+'/rest/v1/drivers?select=id'),null,'No broad driver listing');
 assert.equal(get(drivers+fixtureDomainId+'&limit=1'),null,'No widened owner fixture');
 const rides=fixtureHost+'/rest/v1/rides?select=id,origin_name,destination_name,final_price,estimated_price,payment_status&payment_method=eq.pix_direct&status=eq.finalizada&payment_status=eq.pending&order=completed_at.desc&limit=20&driver_id=eq.';
 assert.equal(get(rides+fixtureDriverId).body[0].id,fixturePixRideId);
 assert.equal(get(rides+fixtureDomainId),null);
 assert.equal(get(rides+fixtureDriverId+'&id=eq.'+fixturePixRideId),null);
 assert.equal(fixtureResponse({url:rides+fixtureDriverId,method:'PATCH'}),null);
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
     const fulfill=()=>void call('Fetch.fulfillRequest',{requestId,responseCode:fixture.status,responseHeaders,body:fixture.body===null||request.method==='HEAD'?'':Buffer.from(JSON.stringify(fixture.body)).toString('base64')}).catch(()=>{});
     if(fixture.delayMs)setTimeout(fulfill,fixture.delayMs);else fulfill();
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
 // Separate synthetic authenticated phase. Never pass a real credential or send a request to a backend.
 fixtureMode=true;
 const now=Math.floor(Date.now()/1000),encode=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
 const token=encode({alg:'HS256',typ:'JWT'})+'.'+encode({sub:fixtureId,aud:'authenticated',role:'authenticated',iat:now,exp:now+3600,session_id:fixtureDriverId})+'.synthetic-signature-not-valid';
 const session={access_token:token,refresh_token:'synthetic-refresh-not-valid',token_type:'bearer',expires_in:3600,expires_at:now+3600,user:fixtureUser};
 const storageKey=kind==='passenger'?'apois-superapp-corridas-auth-v1':'sb-'+new URL(fixtureHost).hostname.split('.')[0]+'-auth-token';
 const seedScript=await call('Page.addScriptToEvaluateOnNewDocument',{source:'if(location.origin==='+JSON.stringify(origin)+'){localStorage.setItem('+JSON.stringify(storageKey)+','+JSON.stringify(JSON.stringify(session))+');localStorage.setItem("apois:driver:online","0");}'});
 await call('Page.navigate',{url:origin+'/__apois_visual_health'});await sleep(250);
 assert.equal(await evaluate('Boolean(localStorage.getItem('+JSON.stringify(storageKey)+'))'),true,'Synthetic storage seed absent');
 const privateRoutes=kind==='passenger'?[['/perfil',fixtureName],['/corridas','Nenhuma corrida encontrada'],['/carteira','Minha Carteira']]:[['/motorista/perfil',fixtureName],['/motorista/corridas','Nenhuma corrida encontrada'],['/motorista/ganhos','Saques indisponíveis']];
 const privateProbe=String(function(){
  const visible=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'&&s.opacity!=='0';};
  const rgb=s=>{const m=s.match(/^rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)(?:\s*,\s*(\d+(?:\.\d+)?))?\s*\)$/);return m?[+m[1],+m[2],+m[3],m[4]===undefined?1:+m[4]]:null};
  const luminance=c=>c.slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
  const contrast=[],versionContrast=[];
  for(const e of document.querySelectorAll('button,a,label,h1,h2,h3,p,span')){
   const str=[...e.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join(' ').trim();
   if(!str||!visible(e))continue;
   const r=e.getBoundingClientRect();if(r.width<4||r.height<4)continue;
   const style=getComputedStyle(e),fg=rgb(style.color);if(!fg||fg[3]!==1)continue;
   let bg=null;
   for(let p=e;p;p=p.parentElement){const c=getComputedStyle(p);if(c.backgroundImage!=='none'||c.opacity!=='1'){bg=null;break}const v=rgb(c.backgroundColor);if(v&&v[3]===1){bg=v;break}if(v&&v[3]>0){bg=null;break}}
   if(!bg)continue;
   const a=luminance(fg),b=luminance(bg),ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
   const font=parseFloat(style.fontSize),weight=parseInt(style.fontWeight),threshold=font>=24||font>=18.66&&weight>=700?3:4.5;
   if(e.matches('[data-apois-version-contrast-v1]'))versionContrast.push({text:e.textContent.trim(),ratio:Math.round(ratio*100)/100,passes:ratio>=4.5});
   if(ratio<threshold)contrast.push({tag:e.tagName,text:str.slice(0,60),ratio:Math.round(ratio*100)/100,threshold});
  }
  return {body:document.body.innerText,contrast:contrast.slice(0,20),versionContrast};
 });
 for(const [width,height] of [[320,640],[390,844],[430,932]]){
  await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true,screenWidth:width,screenHeight:height});
  for(const [route,marker] of privateRoutes){
   const before=exceptions,nav=await call('Page.navigate',{url:origin+'/'+entry+'#'+route});
   assert.ok(!nav.errorText,'private route navigation failed: '+nav.errorText);
   let v,details;
   for(let i=0;i<60;i++){await sleep(200);try{v=await evaluate('('+probe+')()');details=await evaluate('('+privateProbe+')()');if(v?.route===route&&details?.body?.includes(marker))break}catch{}}
   await sleep(300);
   v=await evaluate('('+probe+')()');details=await evaluate('('+privateProbe+')()');
   const shot=await call('Page.captureScreenshot',{format:'png',fromSurface:true});
   const bytes=Buffer.from(shot.data,'base64'),file='private-'+route.replace(/[^a-z0-9]+/g,'-')+'-'+width+'.png';
   writeFileSync(join(out,file),bytes);
   const privateTouch=await evaluate('('+String(function(){
    const out=[];
    const visible=e=>e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden';
    for(const e of document.querySelectorAll('[data-apois-private-touch-v1],button[aria-label="Adicionar foto de perfil"],button[aria-label="Alterar foto de perfil"]')){
     if(!visible(e))continue;
     e.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
     const r=e.getBoundingClientRect(),p=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
     out.push({name:e.getAttribute('aria-label')||e.innerText?.trim(),w:Math.round(r.width),h:Math.round(r.height),reachable:!!p&&(p===e||e.contains(p)),disabled:e.disabled});
    }
    const photoInputs=[...document.querySelectorAll('input[type=file]')].map(e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect();return {name:e.getAttribute('aria-label'),tabIndex:e.tabIndex,clip:s.clip,clipPath:s.clipPath,position:s.position,w:Math.round(r.width),h:Math.round(r.height)};});
    const bottomNav=[...document.querySelectorAll('[data-apois-bottom-nav-v1]')].map(e=>{
     const r=e.getBoundingClientRect(),p=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2),label=e.querySelector('span');
     return {name:e.innerText.trim(),href:e.getAttribute('href'),w:Math.round(r.width),h:Math.round(r.height),reachable:!!p&&(p===e||e.contains(p)),labelFits:!!label&&label.scrollWidth<=label.clientWidth+1&&e.scrollWidth<=e.clientWidth+1};
    });
    const profileValues=[...document.querySelectorAll('[data-apois-profile-value-v1]')].map(e=>({text:e.innerText.trim(),w:e.clientWidth,h:e.clientHeight,fits:e.scrollWidth<=e.clientWidth+1&&e.scrollHeight<=e.clientHeight+1}));
    return {controls:out,photoInputs,bottomNav,profileValues};
   })+')()');
   const result={...v,privateTouch,requested:route,widthRequested:width,expectedMarker:marker,markerPresent:details.body.includes(marker),driverCountVisible:kind==='driver'&&route==='/motorista/perfil'?details.body.includes(fixtureCompletedRides+' corridas'):null,driverPendingVisible:kind==='driver'&&route==='/motorista/corridas'?details.body.includes(fixturePixRow.origin_name)&&details.body.includes(fixturePixRow.destination_name)&&details.body.includes('Declarar recebimento')&&details.body.includes('A APOIS não processa nem verifica o Pix.'):null,exceptions:exceptions-before,contrastCandidates:details.contrast,versionContrast:details.versionContrast,screenshotSha256:createHash('sha256').update(bytes).digest('hex')};
   privateReports.push(result);console.log('HML_VISUAL_AUTH_ROUTE '+JSON.stringify(result));
  }
 }
 const privateFailed=privateReports.filter(v=>v.route!==v.requested||!v.markerPresent||v.fatal||v.overflow>2||v.exceptions>0);
 const privateTouchFailures=privateReports.flatMap(v=>v.privateTouch.controls.filter(c=>c.w<44||c.h<44||!c.reachable||c.disabled).map(c=>({...c,route:v.route,width:v.width})));
 const expectedTouch=kind==='driver'?3:12; // passenger: nine history filters + three profile-photo buttons
 const privateTouchCount=privateReports.reduce((n,v)=>n+v.privateTouch.controls.length,0);
 console.log('HML_VISUAL_PRIVATE_TOUCH '+JSON.stringify({kind,checked:privateTouchCount,expected:expectedTouch,failures:privateTouchFailures}));
 assert.equal(privateTouchCount,expectedTouch,'Expected private touch controls absent');
 assert.equal(privateTouchFailures.length,0,'Private touch control not reachable');
 const targets=kind==='driver'?/Mensalidade APOIS|Confira o crédito|Consultando recebimentos|O resumo cobre|^Hoje$|^7 dias$|^Personalizado$|Complete sua primeira viagem/:/Você pode alterar|O saldo e as pendências|^Versão web$/;
 const targetContrastFailures=privateReports.flatMap(v=>v.contrastCandidates.filter(c=>targets.test(c.text)).map(c=>({...c,route:v.route,width:v.width})));
 console.log('HML_VISUAL_TARGET_CONTRAST '+JSON.stringify({kind,failures:targetContrastFailures}));
 assert.equal(targetContrastFailures.length,0,'Targeted contrast correction still below threshold');
 if(kind==='passenger'){
  const names=['Início','Corridas','Carteira','Notificações','Perfil'];
  const navResults=privateReports.map(v=>({route:v.requested,width:v.width,items:v.privateTouch.bottomNav}));
  console.log('HML_VISUAL_BOTTOM_NAV '+JSON.stringify(navResults));
  assert.equal(navResults.length,9,'Three authenticated routes at three widths');
  assert.equal(navResults.reduce((n,v)=>n+v.items.length,0),45,'Exactly 45 bottom navigation targets');
  const expectedPaths=['/inicio','/corridas','/carteira','/notificacoes','/perfil'];
  for(const v of navResults){
   assert.deepEqual(v.items.map(x=>x.name),names,'All five bottom navigation labels must remain');
   assert.equal(new Set(v.items.map(x=>x.href)).size,5,'All five bottom navigation destinations must remain distinct');
   assert.deepEqual(v.items.map(x=>x.href?.split('#')[1]),expectedPaths,'Exact five official destination paths must remain');
   for(const item of v.items)assert.ok(item.w>=44&&item.h>=44&&item.reachable&&item.labelFits,'Bottom navigation fit/hit failed: '+JSON.stringify({route:v.route,width:v.width,item}));
  }
  const versions=privateReports.filter(v=>v.requested==='/perfil');
  assert.equal(versions.length,3,'Passenger version must be measured at three widths');
  const measurements=versions.map(v=>({width:v.width,labels:v.versionContrast}));
  console.log('HML_VISUAL_VERSION_CONTRAST '+JSON.stringify(measurements));
  for(const v of versions){
   const fullName=v.privateTouch.profileValues.filter(x=>x.text===fixtureName);
   console.log('HML_VISUAL_PROFILE_NAME_FIT '+JSON.stringify({width:v.width,values:fullName}));
   assert.equal(fullName.length,1,'Full synthetic name must remain in personal data row');
   assert.ok(fullName[0].w>0&&fullName[0].h>0&&fullName[0].fits,'Full profile name must fit without clipping');
   assert.equal(v.versionContrast.length,1,'Version footer must be visible and measurable');
   assert.equal(v.versionContrast[0].text,'Versão web','Expected web version label');
   assert.ok(v.versionContrast[0].passes,'Version footer must meet 4.5:1');
  }
 }
 // Exercise actual touch events in the isolated web shell, in addition to the
 // 45 geometry checks above. No live network or account mutations are allowed.
 if(kind==='passenger'){
  const destinations=[['/inicio','Local de partida'],['/corridas','Nenhuma corrida encontrada'],['/carteira','Minha Carteira'],['/notificacoes','Nenhuma notificação'],['/perfil',fixtureName]];
  const waitRoute=async(route,marker)=>{
   let last;
   for(let i=0;i<60;i++){
    await sleep(150);
    try{
     const view=await evaluate('('+probe+')()');
     const detail=await evaluate('('+privateProbe+')()');
     const home=route!=='/inicio'||await evaluate('Boolean(document.querySelector("[data-apois-reference-home-v2]"))');
     last={route:view?.route,markerPresent:detail?.body?.includes(marker),fatal:view?.fatal,overflow:view?.overflow,home};
     if(last.route===route&&last.markerPresent&&!last.fatal&&last.overflow<=2&&home)return last;
    }catch{}
   }
   throw Error('Passenger navigation render failed '+JSON.stringify({route,marker,last}));
  };
  const touched=[];
  for(const [width,height] of [[320,640],[390,844],[430,932]]){
   await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true,screenWidth:width,screenHeight:height});
   for(const [source,sourceMarker] of privateRoutes){
    for(const [destination,marker] of destinations){
     const before=exceptions;
     const nav=await call('Page.navigate',{url:origin+'/'+entry+'#'+source});
     assert.ok(!nav.errorText,'Passenger navigation source failed: '+nav.errorText);
     await waitRoute(source,sourceMarker);
     const target=await evaluate('('+String(function(path){
      const e=[...document.querySelectorAll('[data-apois-bottom-nav-v1]')].find(a=>a.getAttribute('href')?.split('#')[1]===path);
      if(!e)return null;
      const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,p=document.elementFromPoint(x,y);
      return {x,y,reachable:!!p&&(p===e||e.contains(p))};
     })+')('+JSON.stringify(destination)+')');
     assert.ok(target?.reachable,'Passenger navigation target not reachable '+JSON.stringify({width,source,destination,target}));
     await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:target.x,y:target.y}]});
     await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
     const view=await waitRoute(destination,marker);
     assert.equal(exceptions-before,0,'Passenger touch navigation JS exception '+JSON.stringify({width,source,destination}));
     const evidence={width,source,destination,route:view.route,markerPresent:view.markerPresent,overflow:view.overflow};
     touched.push(evidence);
     console.log('HML_VISUAL_BOTTOM_NAV_TOUCHED '+JSON.stringify(evidence));
    }
   }
  }
  assert.equal(touched.length,45,'45 real synthetic browser touch cases required');
  console.log('HML_VISUAL_BOTTOM_NAV_TOUCH_SUMMARY '+JSON.stringify({checked:touched.length,failed:0,mode:'ISOLATED_CDP_TOUCH',device:'NOT_TESTED'}));
  // Isolated notification state machine: no actual account, push or writes.
  const endpoint=fixtureHost+'/rest/v1/notifications?select=id,user_id,title,body,data,read_at,created_at&order=created_at.desc&limit=100&user_id=eq.';
  assert.equal(fixtureResponse({url:endpoint+fixtureId,method:'GET'}),null);
  assert.equal(fixtureResponse({url:endpoint+fixtureDomainId+'&extra=1',method:'GET'}),null);
  assert.equal(fixtureResponse({url:fixtureHost+'/rest/v1/notifications?user_id=eq.'+fixtureId+'&read_at=is.null',method:'PATCH',postData:JSON.stringify({read_at:fixtureDate})}),null);
  notificationMode='populated';
  await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true,screenWidth:390,screenHeight:844});
  await evaluate('location.hash="/notificacoes"');
  const getNotices=()=>evaluate('('+String(function(){
   const body=document.body.innerText;
   const cards=[...document.querySelectorAll('[data-apois-cv11="APOIS_CV11_PASSENGER_NOTIFICATION_READ_V1"]')].map(e=>({status:e.textContent.trim(),text:e.closest('button')?.innerText??''}));
   return {route:location.hash.slice(1),body,cards,overflow:Math.max(0,document.documentElement.scrollWidth-innerWidth)};
  })+')()');
  const waitNotices=async(check,label)=>{
   let last;
   for(let i=0;i<80;i++){
    await sleep(150);
    try{last=await getNotices();if(last.route==='/notificacoes'&&last.overflow<=2&&check(last))return last;}catch{}
   }
   throw Error('Notification synthetic state failed '+label+' '+JSON.stringify(last));
  };
  const firstState=await waitNotices(v=>v.cards.length===2&&v.body.includes('2 não lidas')&&!v.body.includes(foreignNotice.title)&&v.cards.every(c=>c.text.includes('Aviso de pagamento de taxa')&&c.text.includes('Não é comprovante de pagamento.')),'deduplication and foreign identity');
  assert.equal(firstState.cards.filter(c=>c.text.includes('12345678')).length,1);
  assert.equal(firstState.cards.filter(c=>c.text.includes('87654321')).length,1);
  const touchText=async(marker)=>{
   const target=await evaluate('('+String(function(marker){
    const e=[...document.querySelectorAll('button')].find(e=>e.innerText.includes(marker));
    if(!e)return null;
    e.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
    const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,p=document.elementFromPoint(x,y);
    return {x,y,reachable:!!p&&(p===e||e.contains(p))};
   })+')('+JSON.stringify(marker)+')');
   assert.ok(target?.reachable,'Notification control not reachable: '+marker);
   await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:target.x,y:target.y}]});
   await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  };
  const statusOf=(v,ref)=>v.cards.find(c=>c.text.includes(ref))?.status;
  await touchText('12345678');
  await waitNotices(v=>notificationWrites===1&&notificationRows[0].read_at!==null&&v.body.includes('1 não lida')&&statusOf(v,'12345678')==='Lida.'&&statusOf(v,'87654321')==='Não lida.','single read confirmation');
  notificationWriteFail=true;
  await touchText('87654321');
  await waitNotices(v=>notificationWrites===2&&notificationRows[1].read_at===null&&v.body.includes('1 não lida')&&statusOf(v,'87654321')==='Não lida.','failed read rollback');
  notificationWriteFail=false;
  await touchText('Marcar todas como lidas');
  await waitNotices(v=>notificationWrites===3&&notificationRows.every(n=>n.read_at!==null)&&v.body.includes('Tudo em dia')&&v.cards.every(c=>c.status==='Lida.'),'mark remaining read');
  notificationMode='outage';
  await evaluate('window.dispatchEvent(new Event("online"))');
  await waitNotices(v=>v.body.includes('Não foi possível carregar')&&v.cards.length===0,'read outage');
  notificationMode='populated';
  await evaluate('window.dispatchEvent(new Event("online"))');
  await waitNotices(v=>v.body.includes('Tudo em dia')&&v.cards.length===2&&v.cards.every(c=>c.status==='Lida.'),'online recovery');
  assert.equal(notificationWrites,3);
  console.log('HML_VISUAL_PASSENGER_NOTIFICATION_CONTRACT '+JSON.stringify({distinctOwned:2,duplicateDiscarded:true,foreignDiscarded:true,readConfirmed:true,failedReadRestored:true,markAllConfirmed:true,readOutageRecovery:true,syntheticWriteAttempts:notificationWrites,realWrites:0,pushDelivery:'NOT_TESTED'}));
  // Read-only operational state updates in the actual compiled passenger SPA.
  // No ride creation, dispatch, GPS or RPC mutation is simulated as a success.
  passengerActiveMode=true;
  const paxRoute=id=>'/corrida/'+id;
  const paxNav=async id=>evaluate('location.hash='+JSON.stringify(paxRoute(id)));
  const paxView=()=>evaluate('({route:location.hash.slice(1),body:document.body.innerText,overflow:Math.max(0,document.documentElement.scrollWidth-innerWidth)})');
  const paxWait=async(id,check,label)=>{
   let last;
   for(let i=0;i<120;i++){
    await sleep(150);
    try{last=await paxView();if(last.route===paxRoute(id)&&last.overflow<=2&&check(last.body))return last;}catch{}
   }
   throw Error('Passenger active ride QA '+label+' '+JSON.stringify({last,passengerReads,passengerBReads}));
  };
  const beforeActive=exceptions;
  await paxNav(paxRideA);
  await paxWait(paxRideA,t=>t.includes(paxA.driver_name),'own accepted ride');
  passengerOutage=true;
  const beforeOutage=passengerReads;
  await evaluate('window.dispatchEvent(new Event("online"))');
  for(let i=0;i<60&&passengerReads===beforeOutage;i++)await sleep(100);
  assert.ok(passengerReads>beforeOutage,'recovery read not exercised');
  await paxWait(paxRideA,t=>t.includes(paxA.driver_name),'transport outage retains confirmed ride');
  passengerOutage=false;
  paxCurrent={...paxA,status:'em_viagem',started_at:paxTimeNew,updated_at:paxTimeNew};
  await evaluate('window.dispatchEvent(new Event("online"))');
  await paxWait(paxRideA,t=>t.includes('A caminho do destino')&&t.includes(paxA.driver_name),'read recovery to in-trip');
  paxCurrent=paxA;
  const beforeStale=passengerReads;
  await evaluate('window.dispatchEvent(new Event("online"))');
  for(let i=0;i<60&&passengerReads===beforeStale;i++)await sleep(100);
  assert.ok(passengerReads>beforeStale,'stale read not exercised');
  await sleep(300);
  await paxWait(paxRideA,t=>t.includes('A caminho do destino'),'older server snapshot cannot regress trip');
  // The existing ActiveRideRecovery intentionally redirects to the active trip.
  // Complete A before opening B; never simulate two simultaneous active rides.
  paxAFinal={...paxA,status:'finalizada',started_at:paxTimeNew,completed_at:new Date(Date.now()+2000).toISOString(),updated_at:new Date(Date.now()+2000).toISOString(),final_price:15,passenger_rating:null};
  paxCurrent=paxAFinal;
  await evaluate('window.dispatchEvent(new Event("online"))');
  await paxWait(paxRideA,t=>/Viagem concluída|Corrida concluída|Valor Total|Voltar ao Início|Avalie sua corrida/i.test(t),'terminal first trip');
  await paxWait(paxRideA,t=>t.includes('Como foi sua viagem?')&&t.includes('Enviar avaliação'),'rating widget shown');
  const chooseRating=()=>evaluate('(()=>{const e=document.querySelector(\'[aria-label="5 estrelas"]\');if(!e)return false;e.click();return true;})()');
  assert.ok(await chooseRating(),'five-star control');
  const sendRating=()=>evaluate('(()=>{const e=[...document.querySelectorAll("button")].find(e=>e.innerText==="Enviar avaliação");if(!e)return false;e.click();e.click();return true;})()');
  assert.ok(await sendRating(),'synthetic rating submit');
  await paxWait(paxRideA,t=>t.includes('Falha sintética de avaliação'),'rating failure feedback');
  assert.equal(paxRatingAttempts,1,'double click must not send twice');
  assert.equal(paxRatingCommitted,0);
  assert.equal(await evaluate('document.querySelector(\'[aria-label="5 estrelas"]\')?.getAttribute("aria-pressed")'),'true','rating selection retained on error');
  paxRatingMode='success';
  assert.ok(await sendRating(),'explicit rating retry');
  await paxWait(paxRideA,t=>t.includes('Avaliação registrada. Obrigado!'),'rating server confirmation');
  assert.equal(paxRatingAttempts,2);
  assert.equal(paxRatingCommitted,1);
  console.log('HML_PASSENGER_RATING_UI_CONTRACT '+JSON.stringify({failureRetainedSelection:true,duplicateClickSingleFlight:true,explicitRetryConfirmed:true,syntheticAttempts:paxRatingAttempts,syntheticCommitted:paxRatingCommitted,realWrites:0}));
  paxCurrent=paxB;passengerDelayB=true;
  await paxNav(paxRideB);
  for(let i=0;i<120&&!passengerBReads;i++)await sleep(30);
  assert.ok(passengerBReads>0,'delayed next ride request not observed '+JSON.stringify(await paxView()));
  const during=await paxView();
  assert.equal(during.route,paxRoute(paxRideB));
  assert.ok(!during.body.includes(paxA.driver_name),'previous ride rendered while next route loaded');
  await paxWait(paxRideB,t=>t.includes(paxB.driver_name)&&!t.includes(paxA.driver_name),'next owned ride');
  passengerDelayB=false;
  // Likewise, complete B before asking for an inaccessible route.
  paxCurrent={...paxB,status:'finalizada',started_at:paxTimeNew,completed_at:new Date(Date.now()+3000).toISOString(),updated_at:new Date(Date.now()+3000).toISOString(),final_price:15,passenger_rating:null};
  await evaluate('window.dispatchEvent(new Event("online"))');
  await paxWait(paxRideB,t=>/Viagem concluída|Corrida concluída|Valor Total|Voltar ao Início|Avalie sua corrida/i.test(t),'terminal second trip');
  await paxWait(paxRideB,t=>t.includes('Como foi sua viagem?')&&!t.includes('Avaliação registrada. Obrigado!'),'next ride has fresh rating state');
  assert.equal(await evaluate('document.querySelector(\'[aria-label="5 estrelas"]\')?.getAttribute("aria-pressed")'),'false','rating state not carried to next ride');
  await paxNav(paxForeign);
  await paxWait(paxForeign,t=>(t.includes('permissão')||t.includes('não foi encontrada')||t.includes('Ops! Algo deu errado'))&&!t.includes(paxB.driver_name)&&!t.includes(paxOther.driver_name),'foreign ride denied');
  assert.equal(exceptions-beforeActive,0,'Uncaught JS error in passenger ride journey');
  const rideWrites=[...fixtureCounts.keys()].filter(k=>/^(POST|PATCH|DELETE) \/rest\/v1\/rides$/.test(k));
  assert.equal(rideWrites.length,0);
  console.log('HML_PASSENGER_ACTIVE_RIDE_CONTRACT '+JSON.stringify({acceptedOwnRide:true,outageRetainsConfirmedRide:true,onlineRecoversInTrip:true,oldPhaseIgnored:true,nextRouteNoStaleRender:true,foreignRideDenied:true,realWrites:0,device:'NOT_TESTED'}));

 }
 if(kind==='driver'){
  const profiles=privateReports.filter(v=>v.requested==='/motorista/perfil');
  assert.equal(profiles.length,3);
  assert.ok(profiles.every(v=>v.driverCountVisible),'Owner-authorized synthetic nonzero completed ride count must appear at all widths');
  assert.ok((fixtureCounts.get('POST /rest/v1/rpc/get_driver_public_profile')??0)>=3,'Expected scoped read-only RPC requests');
  driverPublicCountAvailable=false;
  const blockedBefore=fixtureCounts.get('BLOCKED POST /rest/v1/rpc/get_driver_public_profile')??0;
  await call('Emulation.setDeviceMetricsOverride',{width:320,height:640,deviceScaleFactor:1,mobile:true,screenWidth:320,screenHeight:640});
  // Last private screen is earnings. Re-enter profile within the same SPA,
  // avoiding a full-document navigation while background queries are active.
  assert.equal(await evaluate('location.hash.slice(1)'),'/motorista/ganhos');
  const unavailableBefore=exceptions;
  await evaluate('location.hash="/motorista/perfil"');
  let unavailable=false;
  for(let i=0;i<60;i++){
   await sleep(200);
   try{
    const detail=await evaluate('('+privateProbe+')()');
    const current=await evaluate('('+probe+')()');
    if(current?.route==='/motorista/perfil'&&!current.fatal&&current.overflow<=2&&(fixtureCounts.get('BLOCKED POST /rest/v1/rpc/get_driver_public_profile')??0)>blockedBefore&&detail.body.includes(fixtureName)&&detail.body.includes('— corridas')&&!detail.body.includes('0 corridas')&&!detail.body.includes(fixtureCompletedRides+' corridas')){unavailable=true;break;}
   }catch{}
  }
  assert.ok(unavailable,'Unavailable completed rides RPC must show unknown, not fake zero or stale count');
  assert.equal(exceptions-unavailableBefore,0,'Unavailable RPC fallback caused an uncaught browser exception');
  console.log('HML_VISUAL_DRIVER_COUNT_CONTRACT '+JSON.stringify({verifiedWidths:profiles.map(v=>v.width),syntheticCount:fixtureCompletedRides,unavailableShowsUnknown:unavailable,foreignIdentityMocked:false,blockedDriverReads:[...blockedDriverReads].map(([query,count])=>({query:JSON.parse(query),count}))}));
  const history=privateReports.filter(v=>v.requested==='/motorista/corridas');
  assert.equal(history.length,3);
  assert.ok(history.every(v=>v.driverPendingVisible),'Owner-scoped pending fixture must be visible at all three widths');
  assert.ok((fixtureCounts.get('GET /rest/v1/drivers')??0)>=3,'Expected exact domain-to-driver lookup');
  // Navigate back with only the owner lookup unavailable. No receipt is declared.
  driverOwnerAvailable=false;
  await evaluate('location.hash="/motorista/corridas"');
  const waitForReceipt=async(wanted)=>{
   for(let i=0;i<60;i++){
    await sleep(150);
    try{
     const d=await evaluate('('+privateProbe+')()');
     const view=await evaluate('('+probe+')()');
     if(view.route!=='/motorista/corridas'||view.fatal||view.overflow>2)continue;
     const has=d.body.includes(fixturePixRow.origin_name);
     const fail=d.body.includes('Não foi possível consultar os recebimentos. Tente novamente.');
     if(wanted==='error'&&fail&&!has)return true;
     if(wanted==='success'&&has&&!fail&&d.body.includes('Declarar recebimento'))return true;
    }catch{}
   }
   return false;
  };
  assert.ok(await waitForReceipt('error'),'Owner read outage must show retry and no stale receipt');
  driverOwnerAvailable=true;
  await evaluate('window.dispatchEvent(new Event("online"))');
  assert.ok(await waitForReceipt('success'),'Online event must restore the same owner-scoped receipt');
  // Populated history and details on the actual compiled SPA; no real tokens or rides.
  driverRideMode=true;
  const navigateDriver=async route=>{await evaluate('location.hash='+JSON.stringify(route));};
  const waitDriver=async(route,predicate,label)=>{
   for(let i=0;i<70;i++){await sleep(150);try{
    const v=await evaluate('('+probe+')()'),body=await evaluate('document.body.innerText');
    if(v?.route===route&&!v.fatal&&v.overflow<=2&&predicate(body))return;
   }catch{}}
   throw Error('Driver ride fixture failed: '+label+' '+(await evaluate('document.body.innerText')).slice(0,600));
  };
  const historyRoute='/motorista/corridas';
  const detailRoute=id=>historyRoute+'/'+id;
  const clickText=async label=>assert.equal(await evaluate('(()=>{const b=[...document.querySelectorAll("button")].find(e=>e.innerText.trim()==='+JSON.stringify(label)+');if(!b)return false;b.click();return true;})()'),true,label);
  await navigateDriver('/motorista/ganhos');await waitDriver('/motorista/ganhos',t=>t.includes('Saques indisponíveis'),'leave history');
  await navigateDriver(historyRoute);
  await waitDriver(historyRoute,t=>t.includes('EMBARQUE A SINTETICO')&&t.includes('EMBARQUE B SINTETICO'),'populated history');
  // Today has only A, the older B must disappear after filtering.
  await clickText('Hoje');
  await waitDriver(historyRoute,t=>t.includes('EMBARQUE A SINTETICO')&&!t.includes('EMBARQUE B SINTETICO'),'today filter');
  await clickText('7 dias');
  await waitDriver(historyRoute,t=>t.includes('EMBARQUE A SINTETICO')&&t.includes('EMBARQUE B SINTETICO'),'seven day filter');
  await evaluate('(()=>{const e=document.querySelector("#ride-search");if(!e)return false;Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(e,"DESTINO B SINTETICO");e.dispatchEvent(new Event("input",{bubbles:true}));return true;})()');
  await waitDriver(historyRoute,t=>!t.includes('EMBARQUE A SINTETICO')&&t.includes('EMBARQUE B SINTETICO'),'local text search');
  const detailBefore=exceptions;
  for(const [width,height] of [[320,640],[390,844],[430,932]]){
   await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true,screenWidth:width,screenHeight:height});
   await navigateDriver(detailRoute(rideA));
   await waitDriver(detailRoute(rideA),t=>t.includes('EMBARQUE A SINTETICO')&&t.includes('AVALIACAO SINTETICA A')&&!t.includes('EMBARQUE B SINTETICO'),'ride A '+width);
   await clickText('Ver recibo');
   await waitDriver(detailRoute(rideA),t=>t.includes('Recibo de corrida')||t.includes('Recibo da corrida'),'receipt '+width);
   await navigateDriver(detailRoute(rideB));
   await waitDriver(detailRoute(rideB),t=>t.includes('EMBARQUE B SINTETICO')&&!t.includes('EMBARQUE A SINTETICO')&&!t.includes('AVALIACAO SINTETICA A')&&t.includes('Cancelamento sintético'),'ride B no stale data '+width);
   assert.equal(await evaluate('Boolean(document.querySelector("[role=dialog]"))'),false,'Old receipt dialog must close after ride change');
  }
  // An absent/foreign ride must not display previously owned records.
  await navigateDriver(detailRoute(foreignRide));
  await waitDriver(detailRoute(foreignRide),t=>t.includes('não foi encontrada')&&!t.includes('EMBARQUE B SINTETICO'),'foreign or missing ride');
  driverRideOutage=true;
  await navigateDriver(detailRoute(rideA));
  await waitDriver(detailRoute(rideA),t=>t.includes('Não foi possível carregar os detalhes')&&!t.includes('EMBARQUE A SINTETICO'),'detail outage');
  driverRideOutage=false;await evaluate('window.dispatchEvent(new Event("online"))');
  await waitDriver(detailRoute(rideA),t=>t.includes('EMBARQUE A SINTETICO'),'online detail recovery');
  await navigateDriver(detailRoute(rideB));
  await waitDriver(detailRoute(rideB),t=>t.includes('EMBARQUE B SINTETICO'),'before delayed request');
  delayRideId=rideA;await navigateDriver(detailRoute(rideA));
  for(let i=0;i<40&&!delayedDetailReads;i++)await sleep(50);
  assert.ok(delayedDetailReads>0,'Delayed detail request was not reached');
  await navigateDriver(detailRoute(rideB));delayRideId=null;
  await waitDriver(detailRoute(rideB),t=>t.includes('EMBARQUE B SINTETICO')&&!t.includes('EMBARQUE A SINTETICO'),'new ride before late response');
  await sleep(1100);
  await waitDriver(detailRoute(rideB),t=>t.includes('EMBARQUE B SINTETICO')&&!t.includes('EMBARQUE A SINTETICO'),'late response ignored');
  assert.equal(exceptions-detailBefore,0,'Uncaught exception in detail journeys');
  console.log('HML_DRIVER_HISTORY_DETAILS_CONTRACT '+JSON.stringify({populatedHistory:true,todayAndSevenDayFilters:true,textSearch:true,widths:[320,390,430],receiptClosedOnRideChange:true,missingOrForeignDenied:true,outageRecovery:true,lateResponseIgnored:true,accountSwitch:'UNIT_ONLY',realWrites:0,device:'NOT_TESTED'}));
  // Support route: fixture writes are permitted only for this exact synthetic
  // owner and selected ride, never forwarded to any external service.
  supportMode=true;
  await navigateDriver('/motorista/suporte');
  for(const [width,height] of [[320,640],[390,844],[430,932]]){
   await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true,screenWidth:width,screenHeight:height});
   await waitDriver('/motorista/suporte',t=>t.includes('Falar com o suporte')&&t.includes('Corrida relacionada'),'support '+width);
  }
  const fillField=async(id,value,type)=>assert.equal(await evaluate('(()=>{const e=document.getElementById('+JSON.stringify(id)+');if(!e)return false;const proto='+type+'.prototype;Object.getOwnPropertyDescriptor(proto,"value").set.call(e,'+JSON.stringify(value)+');e.dispatchEvent(new Event("input",{bubbles:true}));return true;})()'),true,id);
  await fillField('subj','Assunto QA sintetico','HTMLInputElement');
  await fillField('msg','Mensagem QA sintetica de suporte','HTMLTextAreaElement');
  assert.equal(await evaluate('(()=>{const e=document.getElementById("ride");if(!e||e.disabled)return false;e.click();return true;})()'),true,'support ride selector');
  let selected=false;
  for(let i=0;i<40&&!selected;i++){
   selected=await evaluate('(()=>{const e=[...document.querySelectorAll("[role=option]")].find(e=>e.textContent.includes("EMBARQUE A SINTETICO"));if(!e)return false;e.click();return true;})()');if(!selected)await sleep(100);
  }
  assert.ok(selected,'owner ride missing from support selector');
  supportFail=true;
  await clickText('Enviar solicitação');
  await waitDriver('/motorista/suporte',t=>t.includes('Não foi possível confirmar o envio'),'support failure feedback');
  assert.equal(supportWrites,1,'one synthetic failed submit');
  assert.equal(await evaluate('document.getElementById("subj").value'),'Assunto QA sintetico','failed draft must remain');
  supportFail=false;
  await clickText('Enviar solicitação');
  await waitDriver('/motorista/suporte',t=>t.includes('Solicitação enviada ao suporte APOIS.'),'support success feedback');
  assert.equal(supportWrites,2,'one deliberate retry; no automatic replay');
  assert.equal(await evaluate('document.getElementById("subj").value'),'','confirmed support draft cleared');
  console.log('HML_DRIVER_SUPPORT_CONTRACT '+JSON.stringify({widths:[320,390,430],ownerRideSelector:true,failedDraftPreserved:true,confirmedCleared:true,syntheticWrites:supportWrites,realWrites:0}));
  supportMode=false;
  // Exercise the real SDK's cross-tab auth event in the running composed app.
  // Only its storage namespace and synthetic session are used, not a real login.
  await navigateDriver(detailRoute(rideA));
  await waitDriver(detailRoute(rideA),t=>t.includes('EMBARQUE A SINTETICO'),'before account switch');
  const token2=encode({alg:'HS256',typ:'JWT'})+'.'+encode({sub:secondAuth,aud:'authenticated',role:'authenticated',iat:now,exp:now+3600,session_id:secondDriver})+'.synthetic-signature-not-valid';
  secondSession={...session,access_token:token2,refresh_token:'synthetic-refresh-two-not-valid',user:secondUser};
  await evaluate('(()=>{const key='+JSON.stringify(storageKey)+',s='+JSON.stringify(secondSession)+';localStorage.setItem(key,JSON.stringify(s));const b=new BroadcastChannel(key);b.postMessage({event:"SIGNED_IN",session:s});b.close();})()');
  await waitDriver(detailRoute(rideA),t=>t.includes('não foi encontrada')&&!t.includes('EMBARQUE A SINTETICO')&&!t.includes('AVALIACAO SINTETICA A'),'second account cannot see first ride');
  await navigateDriver(detailRoute(secondRide));
  await waitDriver(detailRoute(secondRide),t=>t.includes('EMBARQUE CONTA B SINTETICO')&&!t.includes('EMBARQUE A SINTETICO'),'second account owned ride');
  await evaluate('(()=>{const key='+JSON.stringify(storageKey)+';localStorage.removeItem(key);const b=new BroadcastChannel(key);b.postMessage({event:"SIGNED_OUT",session:null});b.close();})()');
  let signedOut=false;
  for(let i=0;i<60&&!signedOut;i++){const body=await evaluate('document.body.innerText');signedOut=!body.includes('EMBARQUE CONTA B SINTETICO')&&(body.includes('Entre na sua conta')||body.includes('Entrar na sua conta'));if(!signedOut)await sleep(100);}
  assert.ok(signedOut,'logout must hide private detail');
  console.log('HML_DRIVER_CROSS_TAB_SESSION_CONTRACT '+JSON.stringify({firstRideDeniedAfterSwitch:true,secondOwnedRideVisible:true,logoutHidesPrivateDetail:true,synthetic:true,device:'NOT_TESTED'}));
  const receiptMutationAttempts=[...fixtureCounts.keys()].filter(k=>/POST .*confirm.*pix|PATCH .*rides|DELETE .*rides/i.test(k));
  assert.equal(receiptMutationAttempts.length,0,'No financial mutation must be attempted');
  console.log('HML_VISUAL_DRIVER_OWNER_CONTRACT '+JSON.stringify({verifiedWidths:history.map(v=>v.width),ownerScoped:true,foreignDenied:true,lookupOutageShowsError:true,recoveredOnOnline:true,financialMutationAttempts:receiptMutationAttempts.length,device:'NOT_TESTED'}));
 }
 // Exercise the SDK's own expired-session bootstrap, not a fabricated SIGNED_OUT event.
 // Stop auto-seeding so navigation and reload cannot silently restore a revoked session.
 await call('Page.removeScriptToEvaluateOnNewDocument',{identifier:seedScript.identifier});
 const goHealth=async()=>{
  await call('Page.navigate',{url:origin+'/__apois_visual_health'});
  for(let i=0;i<80;i++){await sleep(100);try{if(await evaluate('document.body.innerText')==='APOIS_LOCAL_VISUAL_HEALTH')return;}catch{}}
  throw Error('auth scenario could not leave private route');
 };
 const profileRoute=kind==='passenger'?'/perfil':'/motorista/perfil';
 const loginRoute=kind==='passenger'?'/login':'/motorista/login';
 const makeToken=(iat,exp)=>encode({alg:'HS256',typ:'JWT'})+'.'+encode({sub:fixtureId,aud:'authenticated',role:'authenticated',iat,exp,session_id:fixtureDriverId})+'.synthetic-signature-not-valid';
 const seedExpired=async(refreshToken,fresh)=>{
  await goHealth();
  secondSession=null;
  authCase={refreshToken,fresh,refreshCalls:0,deniedCalls:0};
  const t=Math.floor(Date.now()/1000);
  const expired={...session,access_token:makeToken(t-7200,t-3600),refresh_token:refreshToken,expires_at:t-3600,expires_in:3600};
  await evaluate('localStorage.setItem('+JSON.stringify(storageKey)+','+JSON.stringify(JSON.stringify(expired))+')');
  await call('Page.navigate',{url:origin+'/'+entry+'#'+profileRoute});
 };
 const probeAuth=async()=>evaluate('({route:location.hash.split("?")[0],body:document.body.innerText,hasPassword:!!document.querySelector("input[type=password]"),stored:localStorage.getItem('+JSON.stringify(storageKey)+')})');
 const waitAuth=async(check,label)=>{
  let v;
  for(let i=0;i<200;i++){await sleep(100);try{v=await probeAuth();if(check(v))return v;}catch{}}
  // Never dump storage or credentials, even though this case uses synthetic values.
  throw Error(kind+' '+label+' '+JSON.stringify({route:v?.route,hasPassword:v?.hasPassword,privateNameVisible:v?.body?.includes(fixtureName),refreshCalls:authCase.refreshCalls,deniedCalls:authCase.deniedCalls}));
 };
 const t=Math.floor(Date.now()/1000);
 const refreshed={...session,access_token:makeToken(t,t+3600),refresh_token:'synthetic-rotated-refresh-not-valid',expires_at:t+3600};
 await seedExpired('synthetic-valid-refresh-not-valid',refreshed);
 await waitAuth(v=>{
  let stored;try{stored=JSON.parse(v.stored??'null')}catch{return false;}
  return v.route==='#'+profileRoute&&v.body.includes(fixtureName)&&stored?.access_token===refreshed.access_token&&stored?.refresh_token===refreshed.refresh_token&&authCase.refreshCalls>0;
 },'expired access with valid refresh');
 const acceptedRefreshCalls=authCase.refreshCalls;
 await seedExpired('synthetic-revoked-refresh-not-valid',null);
 await waitAuth(v=>v.route==='#'+loginRoute&&v.hasPassword&&!v.body.includes(fixtureName)&&v.stored===null&&authCase.refreshCalls>0,'revoked refresh must clear session and return to login');
 const rejectedRefreshCalls=authCase.refreshCalls;
 // Attempt the private route again without a session. No test seed may restore it.
 await call('Page.navigate',{url:origin+'/'+entry+'#'+profileRoute});
 await waitAuth(v=>v.route==='#'+loginRoute&&v.hasPassword&&!v.body.includes(fixtureName)&&v.stored===null,'private route remains guarded after revocation');
 console.log('HML_EXPIRED_SESSION_REFRESH_CONTRACT '+JSON.stringify({kind,acceptedRefreshCalls,rejectedRefreshCalls,rotatedTokenPersisted:true,revokedSessionCleared:true,privateRouteBlockedAfterRevocation:true,syntheticAuth:true,realJwt:false,device:'NOT_TESTED'}));
 const fixtureTraffic=Object.fromEntries(fixtureCounts);
 console.log('HML_VISUAL_AUTHENTICATED_SUMMARY '+JSON.stringify({kind,scenarios:privateReports.length,failed:privateFailed.length,smallTargets:privateReports.reduce((n,v)=>n+v.small.length,0),unnamedControls:privateReports.reduce((n,v)=>n+v.unnamed.length,0),clippedText:privateReports.reduce((n,v)=>n+v.clipped.length,0),contrastCandidates:privateReports.reduce((n,v)=>n+v.contrastCandidates.length,0),fixtureTraffic,mode:'SYNTHETIC_SESSION_READ_ONLY_MOCK',device:'NOT_TESTED'}));
 writeFileSync(join(out,'private-report.json'),JSON.stringify(privateReports,null,2));
 assert.equal(privateFailed.length,0,'Synthetic authenticated route render gate failed; examine HML_VISUAL_AUTH_ROUTE');
}finally{
 ws?.close();chrome?.kill();await new Promise(ok=>server.close(ok));await sleep(500);rmSync(profile,{recursive:true,force:true,maxRetries:3,retryDelay:300});
}
