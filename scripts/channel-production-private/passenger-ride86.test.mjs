// Run with APOIS_CORRIDAS_WORKSPACE=<generated .work/corridas> before installation.
// All source transformations are in memory. No GPS, user data, writes or network.
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import test from 'node:test';
import {passengerChanges} from './passenger-ride86.mjs';

const root=resolve(process.env.APOIS_CORRIDAS_WORKSPACE||'.work/corridas');
const require=createRequire(join(root,'package.json'));
const changes=passengerChanges(root);
const ts=require('typescript');
const get=file=>changes.find(x=>x.file===file)?.after??readFileSync(join(root,'src',file),'utf8');
const compile=(file,extra='')=>ts.transpileModule(get(file).replaceAll('import.meta.env','({})')+extra,{
  fileName:file, compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}
}).outputText;
const evaluate=(file,mocks={},extra='',globals={})=>{
  const exports={};
  const load=name=>mocks[name]??(name==='react/jsx-runtime'?require(name):{});
  const args={exports,require:load,...globals};
  new Function(...Object.keys(args),compile(file,extra))(...Object.values(args));
  return exports;
};

// Minimal controlled React hook host; it runs the actual generated components,
// their hook effects and cleanups. Inputs and completion order are deterministic.
function hooks(){
  const slots=[],effects=[];
  let index=0;
  const memo=(fn,deps,effect=false)=>{
    const id=index++,old=slots[id];
    if(old&&deps&&old.deps.length===deps.length&&deps.every((x,i)=>Object.is(x,old.deps[i])))return old.value;
    if(!effect)return (slots[id]={deps,value:fn()}).value;
    effects.push(()=>{old?.release?.();slots[id]={deps,release:fn()};});
  };
  const react={
    useMemo:memo,useCallback:(fn,deps)=>memo(()=>fn,deps),useRef:value=>memo(()=>({current:value}),[]),
    useEffect:(fn,deps)=>memo(fn,deps,true),createContext:()=>({Provider:'provider'}),
    useState:initial=>{
      const id=index++;
      slots[id]??={value:typeof initial==='function'?initial():initial};
      return [slots[id].value,value=>{slots[id].value=typeof value==='function'?value(slots[id].value):value;}];
    }
  };
  return {react,render:fn=>{index=0;const result=fn();effects.splice(0).forEach(run=>run());return result;},
    unmount:()=>slots.forEach(slot=>slot.release?.())};
}
const turn=()=>new Promise(done=>setImmediate(done));
const defer=()=>{let resolve,reject;const promise=new Promise((ok,err)=>{resolve=ok;reject=err;});return {promise,resolve,reject};};
const controls=node=>Array.isArray(node)?node.flatMap(controls):!node?.props?[]:
  [node,...controls(node.props.children)];
const locationFile='hooks/use-location.tsx',pickupFile='hooks/use-pickup-address.tsx';
const ratingFile='components/rides/active/PassengerDriverRating.tsx';
const pageFile='routes/_authenticated.corrida.$rideId.tsx';
const point={latitude:-9.4,longitude:-40.5,accuracy:5,timestamp:1000000};
const second={...point,latitude:point.latitude+.0015};
function pickupHarness(){
  const h=hooks(),requests=[],timers=new Map();
  const state={user:{id:'fixture-one'},location:point,permissionState:'granted'};
  let now=1000000,timerId=0;
  const window={addEventListener(){},removeEventListener(){},setInterval(){},clearInterval(){},
    setTimeout(fn,delay){timers.set(++timerId,{fn,at:now+delay});return timerId;},clearTimeout(id){timers.delete(id);}};
  const tick=ms=>{
    now+=ms;
    for(const [id,{fn,at}] of [...timers])if(at<=now){timers.delete(id);fn();}
  };
  const {PickupAddressProvider}=evaluate(pickupFile,{
    react:h.react,'@/lib/pickup-intent':evaluate('lib/pickup-intent.ts'),
    '@/hooks/use-auth':{useAuth:()=>state},'@/hooks/use-location':{useLocation:()=>state},
    '@capacitor/core':{registerPlugin:()=>({})},'@/lib/hml-regional-reverse-client':{allowNativeReverseFallback:()=>false},
    '@/services/geocoding/geocoding-service':{geocodingService:{resolvePickupAddress(coords,signal,owner){
      const req=defer();requests.push({...req,coords,signal,owner});return req.promise;
    }}}
  },'',{window,document:{...window,visibilityState:'visible'},navigator:{onLine:true},Date:{now:()=>now},
    setTimeout:window.setTimeout,clearTimeout:window.clearTimeout});
  return {read:()=>h.render(()=>PickupAddressProvider({children:null})).props.value,state,tick,requests,unmount:h.unmount};
}

test('a composição só altera a árvore prevista e recusa outra raiz',()=>{
  assert.equal(changes.length,7);
  assert.throws(()=>passengerChanges(join(root,'..')));
  assert.ok(changes.every(x=>x.after!==x.before));
  assert.match(get(pageFile),/share1092 && <PassengerShare1092/);
  assert.match(get(pageFile),/screenState === "active" && status === "em_viagem"/);
  assert.match(get(pageFile),/onRated=\{handleReturnHome\}/);
  assert.match(get(pageFile),/resetFinishedTripUi\(\);\s+void navigate\(\{ to: "\/inicio", replace: true \}\)/);
  assert.doesNotMatch(get(pageFile),/Avalie ou pule|Pular avaliação/);
});

test('GPS inválido não vira uma posição; sem data nunca vira fix novo',()=>{
  const {isValidCoordinate,normalizePosition}=evaluate(locationFile,{
    react:hooks().react
  },'\nexport {isValidCoordinate,normalizePosition};');
  for(const pair of [[0,0],[NaN,0],[Infinity,10],[92,1],[-9,181]])assert.equal(isValidCoordinate(...pair),false);
  assert.equal(isValidCoordinate(point.latitude,point.longitude),true);
  assert.equal(Number.isFinite(normalizePosition({coords:point}).timestamp),false);
});

test('a sessão pode chegar depois do GPS; descarta resposta de conta anterior e respeita embarque manual',async()=>{
  const {read,state,requests,unmount}=pickupHarness();
  state.user=null;read();assert.equal(requests.length,0);
  state.user={id:'a'};read();assert.equal(requests[0].owner,'a');
  state.user={id:'b'};read();assert.equal(requests[0].signal.aborted,true);assert.equal(requests[1].owner,'b');
  requests[0].resolve({address:'Referência antiga'});await turn();assert.equal(read().address,null);
  requests[1].resolve({address:'Rua Atual · Município'});await turn();assert.equal(read().address,'Rua Atual · Município');
  read().selectManualPickup({...second,label:'Entrada',formattedAddress:'Entrada B',placeId:'test-map',source:'map_selection'});
  assert.equal(read().address,'Entrada B');assert.equal(read().effectivePickup.latitude,second.latitude);
  await read().refreshAddress();assert.equal(requests.length,2);
  read().clearManualPickup();assert.equal(read().address,'Rua Atual · Município');
  state.permissionState='denied';state.location=null;read();assert.equal(read().address,null);assert.equal(read().effectivePickup,null);
  unmount();
});

test('resposta atrasada não substitui o pino; retoma sem novo evento e sem martelar a API',async()=>{
  const {read,state,requests,tick,unmount}=pickupHarness();
  read();state.location=second;read();requests[0].resolve({address:'Rua anterior'});await turn();
  assert.equal(read().address,null);assert.equal(read().effectivePickup,second);
  tick(0);tick(19999);assert.equal(requests.length,1);tick(1);
  assert.deepEqual(requests[1].coords,{lat:second.latitude,lng:second.longitude});
  requests[1].resolve({address:'Rua nova'});await turn();assert.equal(read().address,'Rua nova');
  for(let i=0;i<90;i++){state.location={...second,latitude:second.latitude+(i%4)*.00001};tick(1000);read();}
  assert.equal(requests.length,2);unmount();
});

test('endereço ambíguo mantém o GPS; novo ponto é consultado somente depois da atualização',async()=>{
  const {read,state,requests,tick,unmount}=pickupHarness();
  read();requests[0].reject(Error('geocode_empty_result'));await turn();
  assert.equal(read().address,null);assert.equal(read().effectivePickup,point);assert.equal(read().status,'error');
  tick(70000);state.location={...point};read();assert.equal(requests.length,1);
  const home=get('routes/_authenticated.inicio.tsx');
  assert.match(home,/Minha localização · Confira o ponto no mapa antes de solicitar/);
  assert.match(home,/await refreshLocation\(\);\s*if\(center\)setMapRecenterNonce/);
  assert.doesNotMatch(home,/refreshLocation\(\);\s*void refreshAddress\(\)/);
  assert.match(get('components/map/PassengerMap.tsx'),/manual\.current=!focusPickup/);
  unmount();
});

test('MapLibre v8: halo GPS independente das coordenadas de A, motorista e destino',()=>{
  const {makeStyle}=evaluate('components/maps/RegionalMapSurface.tsx',{
    './regional-map-model':evaluate('components/maps/regional-map-model.ts')
  },'\nexport {makeStyle};');
  const spec=require('@maplibre/maplibre-gl-style-spec');
  const style=makeStyle('fixture',true,true);
  const ids=style.layers.map(x=>x.id);
  assert.ok(ids.includes('apois-passenger-halo86')&&ids.includes('apois-passenger-dot86'));
  assert.ok(ids.indexOf('apois-passenger-dot86')<ids.indexOf('apois-map-points'));
  assert.notEqual(style.sources['apois-passenger-fix86'],style.sources['apois-markers']);
  assert.deepEqual(spec.validateStyleMin(style).map(e=>e.message),[]);
});

function ratingHarness(){
  const h=hooks(),calls=[],busy=[];
  const state={session:{scope:'first',user:{id:'test'}},completed:0};
  const supabase={auth:{getSession:async()=>({data:{session:state.session}}),getUser:async()=>({data:{user:state.session.user}})},
    rpc(name,args){const req=defer();calls.push({name,args,...req});return req.promise;}};
  const {PassengerDriverRating}=evaluate(ratingFile,{
    react:h.react,'@/hooks/use-auth':{useAuth:()=>state},'lucide-react':{Star:'svg'},
    '@/lib/passengerReadModel':{ratingSessionScope:s=>s?.scope??null},'@/integrations/supabase/client':{supabase}
  });
  const props={rideId:'trip',canRate:true,alreadyRated:false,onRated:()=>{state.completed++;},onBusy:v=>busy.push(v)};
  const render=()=>controls(h.render(()=>PassengerDriverRating(props)));
  const buttons=()=>render().filter(x=>x.type==='button');
  return {calls,props,render,state,buttons,busy,unmount:h.unmount};
}

test('cartão tem só cinco estrelas e Enviar; duplo toque gera uma única nota para a corrida certa',async()=>{
  const {buttons,render,state,calls,busy,unmount}=ratingHarness();
  assert.equal(buttons().length,6);assert.equal(render().some(x=>x.type==='textarea'),false);
  assert.equal(buttons()[5].props.disabled,true);
  buttons()[3].props.onClick();const send=buttons()[5];assert.equal(send.props.children,'Enviar');
  send.props.onClick();send.props.onClick();await turn();assert.equal(calls.length,1);
  assert.equal(calls[0].name,'rate_passenger_ride');assert.deepEqual(calls[0].args,{_ride_id:'trip',_rating:4,_comment:null});
  assert.equal(state.completed,0);assert.ok(buttons().every(x=>x.props.disabled));
  calls[0].resolve({data:{ok:true,ride_id:'trip'}});await turn();assert.equal(state.completed,1);
  assert.deepEqual(busy,[true,false]);assert.equal(buttons().length,0);unmount();
});

test('falha ou resposta de outra corrida não navega; mantém nota para retry sem revelar erro interno',async()=>{
  const {buttons,render,state,calls,unmount}=ratingHarness();buttons()[4].props.onClick();
  for(const result of [{error:{message:'interno'}},{data:{ok:true,ride_id:'other'}}]){
    buttons()[5].props.onClick();await turn();calls.at(-1).resolve(result);await turn();
    assert.equal(state.completed,0);assert.equal(buttons()[4].props['aria-pressed'],true);
    assert.doesNotMatch(render().find(x=>x.props.role==='alert').props.children,/interno/);
  }
  buttons()[5].props.onClick();await turn();state.session={scope:'second',user:{id:'other'}};
  calls.at(-1).resolve({data:{ok:true,ride_id:'trip'}});await turn();assert.equal(state.completed,0);unmount();
});

test('corrida não elegível ou já avaliada não envia nova nota',()=>{
  const {buttons,render,props,calls,unmount}=ratingHarness();props.canRate=false;assert.equal(buttons().length,0);
  assert.match(render()[0].props.children,/Avaliação indisponível. Voltando ao início/);
  props.canRate=true;props.alreadyRated=true;assert.equal(buttons().length,0);assert.equal(calls.length,0);unmount();
});

test('a ação Atualizar endereço aguarda o GPS atual e Centralizar respeita a seleção manual',async()=>{
  const h=hooks(),locations=[],gps=defer();
  const state={location:point,manualPickup:null};
  const window={addEventListener(){},removeEventListener(){}};
  const {Route}=evaluate('routes/_authenticated.inicio.tsx',{
    react:h.react,'@tanstack/react-router':{createFileRoute:()=>options=>options,useNavigate:()=>()=>{}},
    '@/hooks/use-auth':{useAuth:()=>({})},'@/hooks/use-pricing':{usePricing:()=>({})},
    '@/hooks/use-ride-categories':{useRideCategories:()=>({})},'@/hooks/use-route':{useRoute:()=>({})},
    '@/hooks/use-destination':{useDestination:()=>({})},'@/hooks/rides/use-ride-stops':{useRideStops:()=>({stops:[]})},
    '@/hooks/use-location':{useLocation:()=>({permissionState:'granted',location:state.location,refreshLocation:()=>gps.promise})},
    '@/hooks/use-pickup-address':{usePickupAddress:()=>{
      const captured=state.location;
      return {effectivePickup:state.manualPickup||captured,manualPickup:state.manualPickup,refreshAddress:()=>locations.push(captured)};
    }},
    '@/hooks/rides/use-ride-request':{useRideRequest:()=>({})},'@/hooks/use-checkout-preparation':{useCheckoutPreparation:()=>({checkout:{}})},
    '@/hooks/maps/use-nearby-passenger-drivers':{useNearbyPassengerDrivers:()=>({points:[]})},'@/lib/utils':{cn:()=>''},
    '@/components/map/PassengerMap':{default:'passenger-map'}
  },'',{window,document:window,navigator:{onLine:true}});
  const render=()=>controls(h.render(Route.component));
  const update=render().find(x=>x.props.children==='Atualizar endereço');
  update.props.onClick();update.props.onClick();await turn();assert.equal(locations.length,0);
  state.location=second;gps.resolve();await turn();render();assert.deepEqual(locations,[second]);
  state.manualPickup={...point,formattedAddress:'Entrada fixada'};
  render().find(x=>x.props['aria-label']==='Centralizar embarque escolhido').props.onClick();await turn();
  const map=render().find(x=>x.type==='passenger-map');assert.equal(map.props.recenterNonce,1);
  assert.equal(map.props.origin.lat,point.latitude);assert.deepEqual(locations,[second]);h.unmount();
});

test('corrida concluída aguarda a nota e volta à Home substituindo o histórico e limpando somente a viagem',()=>{
  const h=hooks(),events=[];
  const action=key=>()=>events.push(key);
  const ride={id:'trip',status:'finalizada',passenger_rating:null,final_price:18};
  const mocks={
    react:{...h.react,useLayoutEffect:h.react.useEffect,default:{memo:f=>f}},
    '@tanstack/react-router':{createFileRoute:()=>()=>({useParams:()=>({rideId:ride.id})}),useNavigate:()=>target=>events.push(target)},
    '@/hooks/use-auth':{useAuth:()=>({})},'@/lib/passengerReadModel':{ratingSessionScope:()=>'test-scope'},
    '@/hooks/rides/use-active-ride':{useActiveRide:()=>({ride,screenState:'completed',status:ride.status,loadRide:()=>{},
      actionAvailability:{canRate:true},clearRide:action('ride')})},
    '@/hooks/rides/use-passenger-arrival-estimate':{usePassengerArrivalEstimate:()=>null},
    '@/lib/passenger-quote-browser-bho459':{signedRecoveryEnabled:()=>false},'@/lib/passenger-share-bho1092':{grant1092:()=>null},
    '@/hooks/use-route':{useRoute:()=>({clearRoute:action('route')})},
    '@/hooks/use-destination':{useDestination:()=>({clearDestination:action('destination')})},
    '@/hooks/rides/use-ride-stops':{useRideStops:()=>({clearStops:action('stops')})},
    '@/hooks/use-pickup-address':{usePickupAddress:()=>({clearManualPickup:action('manual')})},
    '@/hooks/rides/use-ride-request':{useRideRequest:()=>({resetRequest:action('request')})},
    '@/components/rides/active/PassengerDriverRating':{PassengerDriverRating:'rating'}
  };
  const {ScopedActiveRidePage}=evaluate(pageFile,mocks,'\nexport {ScopedActiveRidePage};',{
    window:{setTimeout:()=>assert.fail('automatic skip without a receipt')}
  });
  const render=()=>controls(h.render(ScopedActiveRidePage));
  const card=render().find(x=>x.type==='rating');assert.ok(card.props.canRate);assert.equal(events.length,0);
  card.props.onBusy(true);assert.ok(render().find(x=>x.props['aria-label']==='Voltar ao início').props.disabled);
  card.props.onRated();assert.deepEqual(events,['ride','manual','destination','stops','route','request',{to:'/inicio',replace:true}]);
  h.unmount();
});

// Optional offline WebView approximation. React, JSX, icons and Tailwind are from
// the staged Passenger dependencies; Chromium and its profile stay external.
if(process.env.APOIS_RATING_CHROME)test('Chromium offline + React: cartão pequeno, sessão, falha e retorno automático',async()=>{
  const {APOIS_RATING_CHROME:chrome,APOIS_RATING_PLAYWRIGHT:pw,APOIS_RATING_TMP:tmp}=process.env;
  const scratch=mkdtempSync(join(tmp,'rating86-'));
  const {chromium}=await import(pathToFileURL(pw).href);
  const pageSource=get(pageFile),cardSource=get(ratingFile);
  const terminal=pageSource.slice(pageSource.indexOf('  // Terminal view for'),pageSource.indexOf('  // APOIS_TRIP_DESTINATION_PREMIUM_V1:'));
  const code=`import {createRoot} from 'react-dom/client';
    import {X} from 'lucide-react';
    import {useAuth} from '@/hooks/use-auth';
    import {ratingSessionScope} from '@/lib/passengerReadModel';
    ${cardSource.replace('import {useAuth} from "@/hooks/use-auth";','').replace('import {ratingSessionScope} from "@/lib/passengerReadModel";','')}
    function Terminal(){
      const {session}=useAuth(),sessionKey1012=ratingSessionScope(session),rideId='trip';
      const [ratingBusy86,setRatingBusy86]=useState(false);
      const screenState='completed',ride={id:rideId,passenger_rating:null,final_price:18.24},actionAvailability={canRate:!window.deny};
      const resetFinishedTripUi=()=>{window.cleared++;};
      const navigate=target=>{window.nav.push(target);root.render(<p>Início</p>);};
      ${pageSource.slice(pageSource.indexOf('  const handleReturnHome ='),pageSource.indexOf('  if (screenState === "loading"'))}
      ${terminal}
    }
    const root=createRoot(document.getElementById('root'));
    window.start=scope=>{window.scope=scope;root.render(<Terminal key={scope}/>);};
    window.nav=[];window.cleared=0;window.ratings=[];window.start('one');`;
  const fixture=`
    export const useAuth=()=>({session:{scope:window.scope,user:{id:'fixture'}}});
    export const ratingSessionScope=session=>session.scope;
    export const supabase={auth:{getSession:async()=>({data:useAuth()}),getUser:async()=>({data:{user:{id:'fixture'}}})},
      rpc:async(name,args)=>{window.ratings.push({name,args});return new Promise(resolve=>window.receipt=resolve);}};`;
  const {outputFiles}=await require('esbuild').build({
    stdin:{contents:code,resolveDir:root,loader:'tsx'},bundle:true,write:false,jsx:'automatic',platform:'browser',
    define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'fixture',setup(build){
      build.onResolve({filter:/^@\//},()=>({path:'test',namespace:'apois'}));
      build.onLoad({filter:/.*/,namespace:'apois'},()=>({contents:fixture}));
    }}]
  });
  const tw=await require('tailwindcss').compile(get('styles.css').replace('@import "tailwindcss";',
    readFileSync(join(root,'node_modules/tailwindcss/index.css'),'utf8')));
  const css=tw.build([...code.matchAll(/className="([^"]+)"/g)].flatMap(match=>match[1].split(/\s+/)));
  const ctx=await chromium.launchPersistentContext(join(scratch,'profile'),{
    executablePath:chrome,headless:true,offline:true,serviceWorkers:'block',downloadsPath:join(scratch,'downloads'),
    artifactsDir:join(scratch,'artifacts'),env:{...process.env,TEMP:scratch,TMP:scratch,TMPDIR:scratch},
    args:['--disable-background-networking','--disable-component-update','--no-first-run','--host-resolver-rules=MAP * ~NOTFOUND']
  });
  try{
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.setContent('<!doctype html><meta charset="utf-8"><div id="root" style="height:100dvh"></div>');
    await page.addStyleTag({content:css});await page.addScriptTag({content:outputFiles[0].text});
    const card=page.locator('[data-apois-completed-card86]'),send=page.getByRole('button',{name:'Enviar',exact:true});
    for(const [width,height] of [[320,568],[390,844],[568,320]]){
      await page.setViewportSize({width,height});await card.waitFor({state:'visible'});
      const rect=await card.boundingBox();
      assert.ok(rect.y>=0&&rect.x>=0&&rect.height<235&&rect.width<=320&&rect.x+rect.width<=width&&rect.y+rect.height<=height,JSON.stringify(rect));
      console.log('RATING86_CARD',width,height,Math.round(rect.width),Math.round(rect.height));
      assert.equal(await card.locator('textarea,footer').count(),0);
      assert.equal(await card.locator('button[aria-pressed]').count(),5);
      assert.equal(await send.isDisabled(),true);
    }
    const close=page.getByRole('button',{name:'Voltar ao início'});
    await page.getByRole('button',{name:'4 estrelas'}).click();await send.click();
    await page.waitForFunction(()=>window.ratings.length===1);assert.equal(await close.isDisabled(),true);
    await page.evaluate(()=>window.receipt({error:{message:'private'}}));
    await page.getByRole('alert').waitFor({state:'visible'});
    assert.equal(await page.evaluate(()=>window.nav.length),0);
    await send.click();await page.waitForFunction(()=>window.ratings.length===2);
    await page.evaluate(()=>window.start('two'));await page.waitForFunction(()=>!!document.querySelector('button[aria-pressed="false"]'));
    await page.evaluate(()=>window.receipt({data:{ok:true,ride_id:'trip'}}));
    assert.equal(await send.isDisabled(),true);assert.equal(await page.evaluate(()=>window.nav.length),0);
    await page.getByRole('button',{name:'5 estrelas'}).click();await send.click();
    await page.waitForFunction(()=>window.ratings.length===3);
    await page.evaluate(()=>window.receipt({data:{ok:true,ride_id:'trip'}}));
    await page.getByText('Início',{exact:true}).waitFor({state:'visible'});
    assert.deepEqual(await page.evaluate(()=>[window.cleared,window.nav]),[1,[{to:'/inicio',replace:true}]]);
    await page.evaluate(()=>{window.deny=true;window.start('three');});
    await page.getByText(/Avaliação indisponível/).waitFor({state:'visible'});
    await page.waitForFunction(()=>window.nav.length===2);assert.equal(await page.evaluate(()=>window.ratings.length),3);
    assert.deepEqual(errors,[]);
  }finally{await ctx.close();}
});
