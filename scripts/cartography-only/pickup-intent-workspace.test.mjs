// Execute the REAL generated RouteProvider/PricingProvider with controlled hooks,
// timers and mock services. No network or production credentials; not a device/UI test.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,realpathSync} from 'node:fs';
import {resolve} from 'node:path';
import {createRequire} from 'node:module';
const root=realpathSync(process.env.APOIS_PICKUP_TEST_WORKSPACE??'.work/corridas');
assert.ok(root.replaceAll('\\','/').endsWith('/.work/corridas'));
const requireWorkspace=createRequire(resolve(root,'package.json'));
const ts=requireWorkspace('typescript');
const src=p=>readFileSync(resolve(root,'src',p),'utf8');
function load(p,modules,globals={}){
 const js=ts.transpileModule(src(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
 const exports={};
 const get=name=>{if(!Object.hasOwn(modules,name))throw Error('Mock boundary: '+name);return modules[name];};
 new Function('require','exports',...Object.keys(globals),js)(get,exports,...Object.values(globals));
 return exports;
}
const eq=(a,b)=>!!a&&!!b&&a.length===b.length&&a.every((v,i)=>Object.is(v,b[i]));
function harness(){
 const slots=[],effects=[],timers=new Map();let index=0,timerId=0;
 const hooks={
  createContext:()=>({Provider:Symbol('Provider')}),
  useContext:()=>{throw Error('Unexpected useContext');},
  useRef(initial){const i=index++;return slots[i]??(slots[i]={current:initial});},
  useState(initial){const i=index++;if(!slots[i]){const slot={value:typeof initial==='function'?initial():initial};slot.set=v=>{slot.value=typeof v==='function'?v(slot.value):v;};slots[i]=slot;}return [slots[i].value,slots[i].set];},
  useMemo(factory,deps){const i=index++;if(!slots[i]||!eq(slots[i].deps,deps))slots[i]={deps,value:factory()};return slots[i].value;},
  useCallback(fn,deps){return hooks.useMemo(()=>fn,deps);},
  useEffect(fn,deps){const i=index++;const old=slots[i];if(!old||!eq(old.deps,deps)){slots[i]={deps};effects.push(()=>{old?.cleanup?.();slots[i].cleanup=fn();});}},
  useLayoutEffect(fn,deps){hooks.useEffect(fn,deps);}
 };
 const jsx=(type,props)=>({type,props});
 return {modules:{react:hooks,'react/jsx-runtime':{jsx,jsxs:jsx}},globals:{
  setTimeout(fn){const id=++timerId;timers.set(id,fn);return id;},
  clearTimeout(id){timers.delete(id);}
 },render(Provider){index=0;const value=Provider({children:null}).props.value;while(effects.length)effects.shift()();return value;},
 runTimers(){for(const [id,fn] of [...timers]){if(timers.delete(id))fn();}}};
}
function deferred(){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};}
const settle=()=>new Promise(resolve=>setImmediate(resolve));
const intent=load('lib/pickup-intent.ts',{});
const gps={latitude:-9.39,longitude:-40.50};
const chosen={latitude:-9.3901,longitude:-40.5001,label:"Local QA",formattedAddress:"Referência QA aproximada",placeId:"map:test",source:"map_selection"};
const destination={latitude:-9.4,longitude:-40.51},stops=[];
const auto=intent.resolvePickup(intent.emptyPickupChoice,"qa",gps);
const manualChoice=intent.chooseManualPickup(intent.emptyPickupChoice,"qa",chosen);
const manual=intent.resolvePickup(manualChoice,"qa",gps);
const result={encodedPolyline:"mock-polyline",distanceMeters:1500,durationSeconds:300,steps:[]};
test('generated RouteProvider: late automatic route cannot replace explicit manual pickup; return to GPS works',async()=>{
 const h=harness(),calls=[];let pickup=auto;
 const {RouteProvider}=load('hooks/use-route.tsx',{...h.modules,
  '@/hooks/use-pickup-address':{usePickupAddress:()=>({effectivePickup:pickup.point,manualPickup:pickup.manual,pickupIntent:pickup.intent})},
  '@/lib/pickup-intent':intent,
  '@/hooks/use-destination':{useDestination:()=>({destination})},
  '@/hooks/rides/use-ride-stops':{useRideStops:()=>({orderedStops:stops})},
  '@/services/routes/route-service':{routeService:{computeRoute(request){const d=deferred();calls.push({request,...d});return d.promise;}}},
  '@/services/routes/polyline-decoder':{PolylineDecoder:{decode:()=>[{lat:gps.latitude,lng:gps.longitude},{lat:destination.latitude,lng:destination.longitude}]}},
 },h.globals);
 const render=()=>h.render(RouteProvider);
 render();h.runTimers();assert.equal(calls.length,1);
 assert.deepEqual(calls[0].request.origin,{lat:gps.latitude,lng:gps.longitude});
 pickup=manual;assert.equal(render().isCurrent,false);
 calls[0].resolve(result);await settle();assert.equal(render().route,null,'late GPS route must not become visible');
 h.runTimers();assert.equal(calls.length,2);
 assert.deepEqual(calls[1].request.origin,{lat:chosen.latitude,lng:chosen.longitude});
 calls[1].resolve(result);await settle();
 const approved=render();assert.equal(approved.isCurrent,true);assert.deepEqual(approved.route.origin,{lat:chosen.latitude,lng:chosen.longitude});
 pickup=intent.resolvePickup(intent.clearPickupChoice(manualChoice),"qa",gps);
 const cleared=render();assert.equal(cleared.route,null);assert.equal(cleared.isCurrent,false);
 h.runTimers();assert.equal(calls.length,3);assert.deepEqual(calls[2].request.origin,{lat:gps.latitude,lng:gps.longitude});
 calls[2].resolve(result);await settle();assert.equal(render().isCurrent,true);
});
test('generated PricingProvider: no price from old origin after manual change; new request includes selected coordinates',async()=>{
 const h=harness(),calls=[],categories=[{id:"car"}];
 const makeRoute=(point,key)=>({requestKey:key,origin:{lat:point.latitude,lng:point.longitude},destination:{lat:destination.latitude,lng:destination.longitude},distanceMeters:1500,durationSeconds:300});
 let routeState={route:makeRoute(gps,"auto"),isCurrent:true};
 const {PricingProvider}=load('hooks/use-pricing.tsx',{...h.modules,
  '@/hooks/use-route':{useRoute:()=>routeState},
  '@/hooks/use-ride-categories':{useRideCategories:()=>({selectedCategory:categories[0],categories})},
  '@/hooks/rides/use-ride-stops':{useRideStops:()=>({orderedStops:stops})},
  '@/services/pricing/pricing-service':{pricingService:{estimateFares(request){const d=deferred();calls.push({request,...d});return d.promise;}}},
 },h.globals);
 const render=()=>h.render(PricingProvider);
 render();h.runTimers();assert.equal(calls.length,1);
 routeState={route:null,isCurrent:false};assert.equal(render().estimate,null);
 calls[0].resolve({estimates:[{categoryId:"car",estimatedPrice:99,available:true}]});await settle();assert.equal(render().estimate,null);
 routeState={route:makeRoute(chosen,"manual"),isCurrent:true};assert.equal(render().estimate,null);
 h.runTimers();assert.equal(calls.length,2);
 assert.deepEqual(calls[1].request.origin,{latitude:chosen.latitude,longitude:chosen.longitude});
 calls[1].resolve({estimates:[{categoryId:"car",estimatedPrice:12,available:true}]});await settle();
 const current=render();assert.equal(current.isCurrent,true);assert.equal(current.estimate.estimatedPrice,12);
});
test('actual generated request and screen wiring preserves route-origin payload and review guards',()=>{
 const h=src('hooks/rides/use-ride-request.tsx'),home=src('routes/_authenticated.inicio.tsx'),search=src('routes/_authenticated.buscar-destino.tsx');
 for(const token of ['origin: route.origin','manualPickup?.formattedAddress','pickupReviewIntentRef.current===pickupIntent','currentPickupIntentRef.current===pickupIntent','latest.checkout.readiness','APOIS_PILOT_SIGNED_RECEIPT'])assert.ok(h.includes(token),token);
 for(const token of ['origin={effectivePickup ?','pickupRevision={pickupIntent}','Usar minha localização','Atualizar endereço','Toque para alterar o embarque','data-apois-pickup-secondary-action'])assert.ok(home.includes(token),token);
 assert.equal(home.split('navigate({to:"/buscar-destino",search:{stop:false,pickup:true}})').length,2,'exactly one pickup navigation control');
 const rowStart=home.indexOf('navigate({to:"/buscar-destino",search:{stop:false,pickup:true}})'),rowEnd=home.indexOf('</button>',rowStart);
 assert.ok(rowStart>=0&&rowEnd>rowStart);
 const pickupRow=home.slice(rowStart,rowEnd);
 assert.ok(pickupRow.includes('whitespace-normal break-words')&&!pickupRow.includes('block truncate text-[15px]'),'pickup address must wrap');
 assert.ok(home.includes('disabled={deviceOffline || !checkout.readiness || !!routeError}'),'checkout gate preserved');
 assert.ok(home.includes('!deviceOffline && checkout.readiness && !routeError ? "bg-[#E51B23] text-white shadow-'),'shadow only on enabled checkout');
 for(const token of ['selectManualPickup(details);handleClose();return true','completeAddressSelection(details,true)','Confirmar embarque','isCartographySession(after)'])assert.ok(search.includes(token),token);
});
