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
 const source=src(p).replaceAll('import.meta.env["VITE_APOIS_RIDE_QUOTE_HML"]','__signedQuoteFlag');
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
 const exports={};
 const get=name=>{if(!Object.hasOwn(modules,name))throw Error('Mock boundary: '+name);return modules[name];};
 const fixture={__signedQuoteFlag:'false',...globals};
 new Function('require','exports',...Object.keys(fixture),js)(get,exports,...Object.values(fixture));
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
  '@/hooks/use-auth':{useAuth:()=>({user:{id:'fixture'}})},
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

function elements(node,out=[]){
 if(Array.isArray(node)){for(const child of node)elements(child,out);return out;}
 if(node&&typeof node==="object"&&node.props){out.push(node);elements(node.props.children,out);}
 return out;
}
function renderedText(node){
 if(Array.isArray(node))return node.map(renderedText).join(" ");
 if(node===null||node===undefined||typeof node==="boolean")return "";
 if(typeof node==="object")return renderedText(node.props?.children);
 return String(node);
}
test("generated CategorySelector: route hint, prices, availability, retry and actual click wiring",()=>{
 const categories=[{id:"car",key:"carros",code:"carros",isActive:true,name:"Carro"},{id:"bike",key:"motos",code:"motos",isActive:true,name:"Moto"},{id:"truck",key:"fretes",code:"fretes",isActive:false,name:"Fretes e Mudanças"}];
 let catalog=categories,estimates=[],status="idle",error=null,loading=false,chosen=[],retries=0;
 const jsx=(type,props)=>({type,props});
 const {CategorySelector}=load("components/pricing/CategorySelector.tsx",{
  react:{}, "react/jsx-runtime":{jsx,jsxs:jsx,Fragment:Symbol("Fragment")},
  "@/hooks/use-ride-categories":{useRideCategories:()=>({categories:catalog,selectedCategory:categories[0],selectCategory:c=>chosen.push(c.id),isLoading:loading,error,refreshCategories:()=>{retries++;}})},
  "@/hooks/use-pricing":{usePricing:()=>({estimates,status})},
  "@/services/pricing/pricing-config":{PRICING_CONFIG:{LABELS:{carros:"Carro",motos:"Moto",fretes:"Fretes e Mudanças"},CURRENCY_FORMAT:{format:n=>"R$ "+n}}},
  "@/lib/utils":{cn:(...args)=>args.filter(Boolean).join(" ")},
  "@/assets/categoryVehicleData":{vehicleSprite:"mock-sprite"},
  "@/services/places/automatic-places.mjs":{visualVehiclePosition:()=>null}
 });
 const render=()=>CategorySelector({});
 const buttons=tree=>elements(tree).filter(x=>x.type==="button");
 let tree=render();assert.match(renderedText(tree),/Defina o trajeto para consultar os preços/);
 assert.equal(buttons(tree).length,3);assert.equal(buttons(tree)[0].props["aria-pressed"],true);
 assert.equal(buttons(tree)[2].props.disabled,true);
 buttons(tree)[1].props.onClick();buttons(tree)[2].props.onClick();assert.deepEqual(chosen,["bike"]);
 status="ready";estimates=[{categoryId:"car",estimatedPrice:25,available:true},{categoryId:"bike",estimatedPrice:18,available:false}];tree=render();
 assert.match(renderedText(tree),/R\$ 25/);assert.doesNotMatch(renderedText(tree),/Defina o trajeto para consultar/);
 assert.equal(buttons(tree)[1].props.disabled,true);
 status="error";estimates=[];assert.match(renderedText(render()),/Preço indisponível/);
 catalog=[];error="Falha QA";tree=render();assert.match(renderedText(tree),/Falha QA/);buttons(tree)[0].props.onClick();assert.equal(retries,1);
 loading=true;assert.equal(buttons(render()).length,0);
});
test("generated pickup reverse rejects stale account and permission epochs; legend and credit stay visible",()=>{
 const hook=src("hooks/use-pickup-address.tsx"),home=src("routes/_authenticated.inicio.tsx");
 for(const token of ['requestGeneration===pickupScopeRef.current.generation','pickupScopeRef.current.permission','const referenceCurrent=["granted","unknown","prompt"].includes(pickupPermission)','if(!stillCurrent())return;'])assert.ok(hook.includes(token),token);
 assert.ok(home.includes("data-apois-home-map-credit")&&home.includes("· Embarque"));
});

test('composed national directory keeps readable touch targets without changing municipality scope',()=>{
 const search=src('routes/_authenticated.buscar-destino.tsx');
 const start=search.indexOf('Cidade da busca · alterar');
 assert.ok(start>=0);
 const section=search.slice(search.lastIndexOf('<summary',start),search.indexOf('</details>',start));
 assert.match(section,/rounded-md py-3 font-bold text-\[#171B23\]/);
 assert.equal((section.match(/min-h-11 border border-\[#D7DBE0\] bg-white p-2 text-base/g)||[]).length,2);
 for(const token of ['aria-label="Estado"','aria-label="Município"','selectedSearchCity.current','clearQuery()','setDirectoryCode'])assert.ok(section.includes(token),token);
 assert.doesNotMatch(section,/bg-\[#2a2a2a\]|text-white\/70/);
});

test('review and request distinguish unknown address from pending lookup',()=>{
 const review=src('routes/_authenticated.revisar-solicitacao.tsx'),hook=src('hooks/rides/use-ride-request.tsx');
 assert.ok(review.includes('Ponto de embarque no mapa — endereço não identificado'));
 assert.ok(!review.includes('pickupAddress || "Carregando..."'));
 assert.ok(hook.includes('ridePickupName(route.origin,effectivePickup,manualPickup?.formattedAddress'));
});

test('generated manual selection and central destination setter require an explicit number reference',()=>{
 const search=src('routes/_authenticated.buscar-destino.tsx'),destination=src('hooks/use-destination.tsx');
 for(const token of ['data-apois-number-required="true"','Número do local (obrigatório)','if(!normalizeAddressNumber(destinationHouseNumber))','withConfirmedAddressNumber(details,number)','setRegionalCandidateCenter({lat:details.latitude,lng:details.longitude})','Sem número'])assert.ok(search.includes(token),token);
 assert.doesNotMatch(search,/Número da residência \(opcional\)/);
 assert.ok(destination.includes('!confirmedAddressNumber(next.formattedAddress)'));
});

test('generated pricing sends selected service details and discards late prices after those details change',async()=>{
 const h=harness(),calls=[],categories=[{id:"freight"}];
 let selected={id:"freight",details:{ajudantes:"um"}};
 const routeState={route:{requestKey:"route",origin:{lat:-9.4,lng:-40.5},destination:{lat:-9.41,lng:-40.51},distanceMeters:1500,durationSeconds:300},isCurrent:true};
 const {PricingProvider}=load('hooks/use-pricing.tsx',{...h.modules,
  '@/hooks/use-auth':{useAuth:()=>({user:{id:'fixture'}})},
  '@/hooks/use-route':{useRoute:()=>routeState},
  '@/hooks/use-ride-categories':{useRideCategories:()=>({selectedCategory:selected,categories})},
  '@/hooks/rides/use-ride-stops':{useRideStops:()=>({orderedStops:stops})},
  '@/services/pricing/pricing-service':{pricingService:{estimateFares(request){const d=deferred();calls.push({request,...d});return d.promise;}}},
 },h.globals);
 const render=()=>h.render(PricingProvider);
 render();h.runTimers();assert.equal(calls.length,1);
 assert.deepEqual(calls[0].request.serviceDetails,{ajudantes:"um"});
 assert.equal(calls[0].request.serviceCategoryId,"freight");
 selected={id:"freight",details:{ajudantes:"dois"}};
 assert.equal(render().isCurrent,false);
 calls[0].resolve({estimates:[{categoryId:"freight",estimatedPrice:12,available:true}]});await settle();assert.equal(render().estimate,null);
 h.runTimers();assert.equal(calls.length,2);
 assert.deepEqual(calls[1].request.serviceDetails,{ajudantes:"dois"});
 calls[1].resolve({estimates:[{categoryId:"freight",estimatedPrice:20,available:true}]});await settle();
 assert.equal(render().estimate.estimatedPrice,20);
 const request=src('hooks/rides/use-ride-request.tsx');
 assert.ok(request.includes('service_details: { ...(selectedCategory.details ?? {}), ...(selectedCategory.code === "carros" && comfort ? {ride_comfort_preferences: comfort} : {}) }'),'creation uses same service details');
 assert.ok(request.includes('destination?.formattedAddress'),'confirmed destination reference sent');
});
test('generated pricing service permits unavailable category without hiding valid estimates',async()=>{
 const {pricingService}=load('services/pricing/pricing-service.ts',{
  '@/integrations/supabase/client':{supabase:{functions:{invoke:async()=>({data:{ok:true,estimates:[{categoryId:"car",estimatedPrice:25,available:true},{categoryId:"freight",available:false,unavailableReason:"Sem tarifa"}]},error:null})}}}
 });
 const response=await pricingService.estimateFares({categoryIds:["car","freight"]});
 assert.equal(response.estimates[0].estimatedPrice,25);
 assert.equal(response.estimates[1].available,false);assert.equal(response.estimates[1].estimatedPrice,0);
});

test('physical passenger recording regressions: full address, keyboard CTA, long ETA and safe scroll',()=>{
 const search=src('routes/_authenticated.buscar-destino.tsx'),home=src('routes/_authenticated.inicio.tsx'),trip=src('components/rides/active/ApoisTripInProgressPremium.tsx');
 for(const marker of ['data-apois-number-panel="true"','Concluir número','numberEditing?{display:"none"}','onKeyDown={e=>'])assert.ok(search.includes(marker),marker);
 const at=home.indexOf('>Destino</span>'),end=home.indexOf('</button>',at);assert.ok(at>=0&&end>at);assert.doesNotMatch(home.slice(at,end),/\btruncate\b/);
 assert.ok(trip.includes('Math.floor(minutes/60)+"h"'));assert.ok(trip.includes('data-apois-full-trip-address="true"'));assert.ok(trip.includes('pb-[max(32px,calc(env(safe-area-inset-bottom)+16px))]'));
});

test('signed pricing hides quotes belonging to a previous account and sends one selected category',async()=>{
 const h=harness(),calls=[],categories=[{id:"car",details:{}}],route={requestKey:"route",origin:{lat:-9.4,lng:-40.5},destination:{lat:-9.41,lng:-40.51},distanceMeters:1500,durationSeconds:300};
 let user={id:"A"};const routeState={route,isCurrent:true};
 const {PricingProvider}=load('hooks/use-pricing.tsx',{...h.modules,
  '@/hooks/use-auth':{useAuth:()=>({user})},
  '@/hooks/use-route':{useRoute:()=>routeState},
  '@/hooks/use-ride-categories':{useRideCategories:()=>({selectedCategory:categories[0],categories})},
  '@/hooks/rides/use-ride-stops':{useRideStops:()=>({orderedStops:stops})},
  '@/services/pricing/pricing-service':{pricingService:{estimateFares(request){const d=deferred();calls.push({request,...d});return d.promise;}}},
 },{...h.globals,__signedQuoteFlag:"true",window:{setTimeout:h.globals.setTimeout,clearTimeout:h.globals.clearTimeout,addEventListener(){},removeEventListener(){}},document:{visibilityState:"visible",addEventListener(){},removeEventListener(){}},navigator:{onLine:true}});
 const render=()=>h.render(PricingProvider);
 render();h.runTimers();assert.equal(calls.length,1);assert.equal(calls[0].request.serviceCategoryId,"car");
 user={id:"B"};assert.equal(render().estimate,null);
 calls[0].resolve({estimates:[{categoryId:"car",estimatedPrice:793.21,available:true,quoteToken:"old",quoteExpiresAt:Date.now()+120000}]});await settle();assert.equal(render().estimate,null);
 h.runTimers();assert.equal(calls.length,2);
 calls[1].resolve({estimates:[{categoryId:"car",estimatedPrice:793.21,available:true,quoteToken:"new",quoteExpiresAt:Date.now()+120000}]});await settle();assert.equal(render().estimate.quoteToken,"new");
 const request=src('hooks/rides/use-ride-request.tsx'),review=src('routes/_authenticated.revisar-solicitacao.tsx');
 assert.ok(request.includes('quote_token:accepted.token')&&request.includes('accepted.cents!==confirmedCents'));
 assert.ok(review.includes('(!signedQuoteEnabled||signedQuoteReady)&&checkout.readiness'));
});
