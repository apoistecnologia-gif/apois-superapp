// Local, synthetic only. No user accounts, payment, dispatch, APK or network.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {stripTypeScriptTypes} from 'node:module';
import {runInNewContext} from 'node:vm';
import {
  distanceLabel86, driverOfferPickupPresentation as present, patchDistances, patchOffer,
  watchPinViewport86, patchPin, patchNotice, patchFlow86, patchFooters, patchSafety, patchTools, patchFinishVoice,
} from './driver-flow86.mjs';

const sampleAddress = `export function driverOfferSeparation() {return 10;}
export function driverOfferPickupPresentation(separation:number|null,leg:{km:number;minutes:number}|null,online:boolean,profile:string|null,routeKey:string|null,routeError:string|null):{metric:string;status:string}{
 if(separation===0)return {metric:"Embarque próximo",status:""};
 return {metric:"—",status:""};
}
`;

test('distance uses measured meters, decimal comma, disjoint pickup and destination semantics', () => {
  for (const [m,text] of [[0,'0 m'],[0.4,'< 1 m'],[4,'4 m'],[25,'25 m'],[26,'26 m'],[908.5,'909 m'],
    [1000,'1,0 km'],[1213,'1,2 km'],[NaN,'—'],[-1,'—'],[Infinity,'—']]) assert.equal(distanceLabel86(m),text);
  for (const m of [0,0.3,2,4,25,26,1234]) {
    const shown = present(m,null,true,'auto','abc',null);
    assert.match(shown.status,/GPS/);
    assert.ok(shown.metric.includes(distanceLabel86(m)));
    assert.doesNotMatch(shown.metric,/min/);
  }
  assert.equal(present(4,{km:1.2,minutes:5},true,'auto','k',null).metric,'1,2 km · 5 min');
  assert.equal(present(4,{km:.004,minutes:1},true,'motorcycle','k',null).metric,'4 m · 1 min');
  assert.equal(present(25,null,false,'auto','k',null).metric,'—');
  assert.equal(present(null,null,true,'auto',null,null).status,'Aguardando GPS preciso');
  assert.match(present(14,null,true,'auto','k','k').metric,/14 m em linha reta/);
  assert.match(present(14,null,true,'auto','k','k').status,/rota indisponível/);
  assert.match(present(140,null,true,'auto','k','k').status,/linha reta · rota indisponível/);
  assert.match(present(0,null,true,'auto',null,null).status,/Embarque próximo.*coincidentes/);
  assert.match(present(4,{km:.004,minutes:1},true,'auto','k',null).status,/rota viária curta/);
  assert.match(present(4,{km:1.2,minutes:5},true,'auto','k',null).status,/Estimativa pela rota/);
  assert.match(present(140,null,true,null,null,null).status,/confirme o veículo/);
  for (const invalid of [null,NaN,-1,Infinity]) assert.equal(present(invalid,null,true,'auto',null,null).metric,'—');
});

test('composed TypeScript helper matches Node logic; stale and duplicate transforms are rejected', () => {
  const out = patchDistances(sampleAddress);
  const get = runInNewContext(stripTypeScriptTypes(out.replaceAll('export function ','function ')) + '\ndriverOfferPickupPresentation');
  for (const args of [[4,{km:.004,minutes:1},true],[3,{km:1.8,minutes:3},true],[0,null,true],[12,null,false],[177,null,true]]) {
    const values = [...args,'auto','route',null];
    assert.deepEqual({...get(...values)},present(...values));
  }
  assert.throws(()=>patchDistances(out),/FLOW86_DISTANCE/);
  assert.throws(()=>patchDistances(sampleAddress+sampleAddress),/FLOW86_DISTANCE/);
});

const offer86 = `import {driverOfferSeparation,driverOfferPickupPresentation} from "@/lib/driver-offer-address";
  const [offerActionBusy,setOfferActionBusy]=useState(false);
  const handleOfferAction=async(action:()=>void)=>{
    if(offerActionLock.current||countdown<=0)return;
    offerActionLock.current=true;setOfferActionBusy(true);onOfferBusy(true);
    try{await action();}finally{offerActionLock.current=false;setOfferActionBusy(false);onOfferBusy(false);}
  };
  return (<div><div data-apois-qa290-offer-routes><p>Embarque · {pickupMetric}</p><p>{pickupStatus}</p>
        <p>{bho953OfferAddressText(pickupDisplay)}</p>
        <p>Destino · {offerRoad?.trip?offerRoad.trip.minutes+" min":"—"} · {offerRoad?.trip?offerRoad.trip.km.toFixed(1)+" km":"—"}</p>
        <p>{tripStatus}</p></div>
        <div data-apois-qa290-offer-actions></div></div>);`;

test('pending accept keeps the same card, not the stale lookup flags or a previous driver offer', async () => {
  const out = patchOffer(offer86);
  assert.match(out,/Até o embarque · \{shown86.pickupMetric\}/);
  assert.match(out,/Até o destino · \{shown86.trip\}/);
  assert.match(out,/bho953OfferAddressText\(shown86.pickupDisplay\)/);
  assert.throws(()=>patchOffer(out));
  const body=out.slice(out.indexOf('  const ['),out.indexOf('  return ('));
  let cursor=0;
  const state=[], lock={current:false}, events=[];
  const view = runInNewContext(stripTypeScriptTypes(`(function render({ride,offerRoad,pickupDisplay,pickupMetric,pickupStatus,tripStatus,countdown}) {
      ${body}
      return {shown86,handleOfferAction};
    })`), {distanceLabel86,offerActionLock:lock,onOfferBusy:value=>events.push(value),
      useState:value=>{const i=cursor++; if (i>=state.length) state[i]=value; return [state[i], next=>state[i]=next];}});
  const render=card=>{cursor=0;return view(card);};
  const live={ride:{id:'first'},offerRoad:{trip:{km:3.1,minutes:6}},pickupDisplay:'Origem A',pickupMetric:'5 m',
    pickupStatus:'Pela rota viária',tripStatus:'Pela rota viária',countdown:8};
  const pending={...live,offerRoad:null,pickupStatus:'Aguardando GPS preciso',pickupMetric:'—',tripStatus:'Rota indisponível'};
  const action=render(live);
  let release;
  const accepting=action.handleOfferAction(()=>new Promise(resolve=>{release=resolve;}));
  await action.handleOfferAction(()=>assert.fail('duplicated request'));
  const held=render(pending).shown86;
  assert.equal(held.pickupMetric,'5 m');
  assert.equal(held.trip,'3,1 km · 6 min');
  assert.equal(held.pickupStatus,live.pickupStatus);
  assert.equal(held.tripStatus,live.tripStatus);
  assert.equal(render({...pending,ride:{id:'second'},pickupDisplay:'Origem B'}).shown86.pickupDisplay,'Origem B');
  release(); await accepting;
  assert.equal(render(pending).shown86.tripStatus,pending.tripStatus);
  await render({...live,countdown:0}).handleOfferAction(()=>assert.fail('expired offer'));
  await assert.rejects(render(live).handleOfferAction(async()=>{throw Error('offline');}),/offline/);
  assert.deepEqual(events,[true,false,true,false]);
  assert.equal(lock.current,false);
  assert.equal(state[1],null);
});

test('visual viewport resizes after IME, pans, returns to normal and removes its listeners', () => {
  const viewport = Object.assign(new EventTarget(), {height:720,offsetTop:0});
  const page = Object.assign(new EventTarget(), {innerHeight:720,visualViewport:viewport});
  const watch = runInNewContext(`(${watchPinViewport86.toString()})`,{window:page});
  const size=new Map(), attrs=new Set();
  const view={closest:()=>({style:{setProperty:(k,v)=>size.set(k,v),removeProperty:k=>size.delete(k)},
    toggleAttribute:(k,v)=>v?attrs.add(k):attrs.delete(k), removeAttribute:k=>attrs.delete(k)})};
  const dispose=watch(view);
  assert.equal(size.get('--apois-pin-height86'),'720px');
  viewport.height=312.75;viewport.dispatchEvent(new Event('resize'));
  assert.equal(size.get('--apois-pin-height86'),'312px');
  assert.ok(attrs.has('data-apois-short-pin86'));
  viewport.offsetTop=22;viewport.dispatchEvent(new Event('scroll'));
  assert.equal(size.get('--apois-pin-top86'),'22px');
  viewport.height=715;page.dispatchEvent(new Event('resize'));
  assert.equal(attrs.size,0);
  dispose();viewport.dispatchEvent(new Event('scroll'));page.dispatchEvent(new Event('resize'));
  assert.equal(size.size,0);
  page.visualViewport=undefined;page.innerHeight=381;
  const fallback=watch(view);
  assert.equal(size.get('--apois-pin-height86'),'381px');
  fallback();assert.equal(attrs.size,0);
});

const samplePin=`import {useRef,useState} from "react";
export function ApoisPickupPin({onClose,onSubmit}){
  const firstName="";
  const [pin,setPin]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const lock=useRef(false);
  const valid=/^\\d{4}$/.test(pin);
  async function confirm(){
    if(busy||lock.current||!valid)return;
    lock.current=true;setBusy(true);setError("");
    try{await onSubmit(pin);onClose();}
    catch(e){setError(e instanceof Error?e.message:"Erro");}
    finally{lock.current=false;setBusy(false);}
  }
  return (
    <div role="region" aria-label="Iniciar corrida com PIN" data-apois-driver-inline-pin="v1">
      <div>
        <div className="flex items-center justify-between gap-3">
          <button onClick={onClose}>Fechar</button>
        </div>
        <p>Digite o PIN de </p>
        <input id="qa236-ride-pin" autoFocus inputMode="numeric" maxLength={4} placeholder="0000" />
        <p role="alert"/>
        <div data-apois-qa280-pin-legibility="true"><button disabled={!valid||busy} onClick={()=>void confirm()}>Confirmar PIN</button></div>
      </div>
    </div>
  );
}`;

test('PIN keeps numeric input and role, single submit on keyboard or tap, no placeholder PIN', async () => {
  const out=patchPin(samplePin);
  assert.match(out,/placeholder="○○○○" enterKeyHint="go"/);
  assert.match(out,/onSubmit=\{event=>\{event.preventDefault\(\);void confirm\(\);\}\}/);
  assert.equal(out.match(/type="submit"/g)?.length,1);
  assert.ok(out.includes('disabled={!valid||busy}'));
  assert.ok(out.includes('disabled={busy}'));
  assert.ok(out.includes('role="alert"'));
  assert.throws(()=>patchPin(out),/FLOW86_PIN/);
  assert.throws(()=>patchPin(samplePin.replace('lock.current=true;', '')),/FLOW86_PIN_CONTRACT/);
  const confirmFactory=runInNewContext(`(function({pin,lock,onSubmit,onClose,setError,setBusy,busy=false}){
    ${out.slice(out.indexOf('const valid='),out.indexOf('  return (',out.indexOf('const valid=')))}
    return confirm;
  })`);
  let requested=0, closed=0, failed=false, release;
  const args={pin:'123',lock:{current:false},onClose:()=>closed++,setError:e=>failed=!!e,setBusy:()=>{},
    onSubmit:()=>{requested++;return new Promise(r=>{release=r;});}};
  await confirmFactory(args)();
  assert.equal(requested,0);
  const submit=confirmFactory({...args,pin:'1234'});
  const sent=submit();
  await submit();
  assert.equal(requested,1);
  release();await sent;
  assert.equal(closed,1);
  await confirmFactory({...args,pin:'1234',onSubmit:async()=>{throw Error('invalid');}})();
  assert.ok(failed);
  assert.equal(closed,1);
  assert.equal(args.lock.current,false);
});

const status86=`function notifyRideStatus(audience, status) {
  const n = MESSAGES[audience][status];
  if (!n) return;
  const fn = toast[n.kind];
  fn(n.title, n.description ? { description: n.description } : undefined);
  showPush({ title:n.title, tag:audience+':'+status });
}`;

test('hide only the driver trip-start toast without dropping push or passenger notices', () => {
  const messages = {
    em_viagem: {title:'Viagem iniciada', description:'Boa viagem',kind:'success'},
    cancelada_passageiro: {title:'Cancelada',kind:'warning'},
    finalizada: {title:'Finalizada',kind:'success'},
  };
  const pushed=[], displayed=[];
  const notify=runInNewContext(patchNotice(status86)+'\nnotifyRideStatus',{
    MESSAGES:{motorista:messages,passageiro:messages},showPush:notice=>pushed.push(notice.tag),
    toast:{success:title=>displayed.push(title),warning:title=>displayed.push(title)},
  });
  notify('motorista','em_viagem');
  assert.deepEqual(displayed,[]);
  notify('motorista','cancelada_passageiro');
  notify('passageiro','em_viagem');
  notify('motorista','finalizada');
  notify('motorista','unknown');
  assert.deepEqual(displayed,['Cancelada','Viagem iniciada','Finalizada']);
  assert.deepEqual(pushed,['motorista:em_viagem','motorista:cancelada_passageiro','passageiro:em_viagem','motorista:finalizada']);
  assert.throws(()=>patchNotice(status86.replace('showPush','replaced')),/FLOW86_NOTICE_SCOPE/);
  assert.throws(()=>patchNotice(patchNotice(status86)),/FLOW86_NOTICE/);
});

const sampleFooters=`
function PickupNavOverlay(){
  return <div data-apois-navigation-floating-controls="true">
    <button onClick={()=>confirmMotoristaAction('Cancelar corrida')}>Mais opções</button>
    <div data-apois-pickup-compact-v1><span>Siga para o embarque</span>
      <div><button onClick={onOpenProfile}>Ver perfil</button><a aria-label="Ligar para o passageiro" /></div></div>
    <div data-apois-qa236-start-ride="true">{qa280GpsRecoveryAction}
      <ApoisSlideAction label="Digitar PIN e iniciar corrida" onConfirm={onStartPin} /></div>
  </div>;
}
function ActiveTripNavOverlay(){
  return <div data-apois-navigation-floating-controls="true">
    <button hidden onClick={onShowRoute}>Ver rota</button><button hidden onClick={onRecenter}>Seguir</button>
    <div data-apois-contextual-passenger-contact={ride.id}><button onClick={onOpenProfile}>Contato</button>
      <a href={passenger?.phone} aria-label="Ligar para o passageiro" /></div>
    <ApoisSlideAction label="Finalizar corrida" onConfirm={handleComplete} />
  </div>;
}
function Arrived(){
  return <div><p className="mb-2 text-center text-sm font-semibold text-[#111827]">Embarque confirmado. Peça o PIN ao passageiro.</p><button onClick={reopen}>Digitar PIN</button></div>;
}
`;

test('trim only the accepted-ride contact rows and redundant invitation; preserve GPS, cancel, arrival and finish', () => {
  const out=patchFooters(sampleFooters);
  assert.doesNotMatch(out,/Siga para o embarque|Ver perfil|Ligar para o passageiro|passenger\?\.phone|Peça o PIN|Contato/);
  for (const anchor of ['qa280GpsRecoveryAction','Cancelar corrida','onClick={onShowRoute}', 'onClick={onRecenter}',
    'data-apois-open-pin86','onConfirm={onStartPin}', 'onConfirm={handleComplete}', 'onClick={reopen}']) {
    assert.equal(out.split(anchor).length,2,anchor);
  }
  assert.throws(()=>patchFooters(sampleFooters.replace('Contato','Contato {qa280GpsRecoveryAction}')),/FLOW86_CONTACT_ROW/);
  assert.throws(()=>patchFooters(sampleFooters.replace('Ver perfil','Ver perfil <div>')),/FLOW86_CONTACT_BOUNDS/);
  assert.throws(()=>patchFooters(out),/FLOW86_CONTACT/);
});

const card86=`import { useEffect, useRef } from "react";
function SafetyCard({role,compactNavigation}) {
  const actionLocked = sharing || sosOpen || reportOpen;
  const handleShare = () => ensureShareToken(safeRideId, role);
  return (
    <section data-apois-safety-collapsed={role === 'driver' && compactNavigation && !safetyExpanded}>
      <div><button aria-expanded={safetyExpanded} disabled={sharing || sosOpen || reportOpen} onClick={() => setSafetyExpanded(value=>!value)}><span>Segurança APOIS</span></button></div>
      <div>
        <button aria-label="Abrir opções de emergência SOS" onClick={()=>{ shareEpoch964.current++; setSharing(false); setSosOpen(true); }}>SOS</button>
        <button onClick={handleShare}>Compartilhar</button>
        <button onClick={()=>{setReportOpen(true);}}>Reportar</button>
      </div>
      {error && <p role="alert">{error}</p>}
      <Link to={contactsHref}/>
      <SosSheet
        open={sosOpen} onClose={() => setSosOpen(false)} />
    </section>
  );
}`;
const sos86=`interface Props {
  onOpenContacts?: () => void;
}
function SosSheet({role, open, onClose, counterpartLabel, onOpenContacts }: Props) {
  const sendAlert = () => supabase.rpc("create_driver_sos",payload);
  return <dialog data-apois-driver-safety-screen="sos">
          <a href="tel:190">Ligar 190</a>
          <button disabled={sending} onClick={() => void sendAlert()}>Enviar alerta</button>
          {!contactLoading && !contactPhone && onOpenContacts && (
            <button onClick={onOpenContacts}>Cadastrar contato</button>
          )}
    </dialog>;
}`;

test('SOS remains a direct action; secondary options do not precede emergency call/alert or interrupt sending', () => {
  const {card,sos}=patchSafety(card86,sos86);
  assert.equal(sos.split('supabase.rpc("create_driver_sos"').length,2);
  assert.ok(sos.indexOf('href="tel:190"')<sos.indexOf('onClick={() => void sendAlert()}'));
  assert.ok(sos.indexOf('onClick={() => void sendAlert()}')<sos.indexOf('onClick={() => { if (!sending)'));
  assert.match(sos,/disabled=\{sending\} onClick=\{\(\) => \{ if \(!sending\) \{ onClose\(\); onMore86\(\);/);
  for (const key of ['shareEpoch964.current++; setSharing(false); setSosOpen(true);','setReportOpen(true);',
    'ensureShareToken(safeRideId, role)','to={contactsHref}', 'onMore86={compactDriver86 ?',
    'if (!compactDriver86 || !safetyExpanded) return section86;', 'if (!dialog.open) dialog.showModal();',
    'if (!actionLocked) setSafetyExpanded(false);','sosTrigger86.current.focus();','role="alert"']) {
    assert.equal(card.split(key).length,2,key);
  }
  assert.throws(()=>patchSafety(card,sos),/FLOW86_SAFETY/);
  assert.throws(()=>patchSafety(card86,sos86.replace('tel:190','')),/FLOW86_SOS_CONTRACT/);
  assert.throws(()=>patchSafety(card86.replace('setSosOpen(true);',''),sos86),/FLOW86_CARD_CONTRACT/);
});

const rail86=`function Dashboard(){
  return <div data-apois-driver-main-map-owner="true" data-apois-driver-clear-parent="v1" data-apois-fullscreen-navigation="true">
    <div data-apois-navigation-map-layer="true"><DriverMapErrorBoundary><RegionalMapSurface/></DriverMapErrorBoundary></div>
    {!ratingRide && active && (active.status === "motorista_a_caminho" || active.status === "motorista_chegou" || active.status === "em_viagem") && (
  <div data-apois-driver-navigation-safety="v1">
    <SafetyCard key={active.id} role="driver" compactNavigation rideId={active.id}/>
  </div>
)}
    {!incoming && !ratingRide && (() => {
      return (<div data-apois-view-buttons-86="true"><button data-apois-perspective-86="true">3D</button>
        <button onClick={recenter} aria-label="Centralizar mapa"/></div>);
    })()}
    <button onClick={toggleOnline} />
  </div>;
}
`;

test('a single rail keeps chat and SOS bound to the assigned ride, not an incoming or ended ride', () => {
  const out=patchTools(rail86);
  const order=['<RegionalMapSurface/>','</DriverMapErrorBoundary>', 'data-apois-driver-tools86',
    '<RideChat86 key={active.id} rideId={active.id}/>', '<SafetyCard key={active.id}',
    'data-apois-perspective-86=', 'aria-label="Centralizar mapa"'];
  let last=-1;
  for(const anchor of order) {
    assert.equal(out.split(anchor).length,2,anchor);
    assert.ok(out.indexOf(anchor)>last,anchor);
    last=out.indexOf(anchor);
  }
  const condition=out.slice(out.indexOf('{!ratingRide && active')+1,out.indexOf(' && (\n  <>'));
  const show=runInNewContext('(active,ratingRide,incoming)=>!!('+condition+')');
  for (const status of ['motorista_a_caminho','motorista_chegou','em_viagem']) {
    assert.equal(show({status},false,{id:'queued'}),true);
    assert.equal(show({status},true,null),false);
  }
  for (const status of ['procurar_motorista','finalizada','cancelada_motorista','cancelada_passageiro']) {
    assert.equal(show({status},false,null),false);
  }
  assert.equal(show(null,false,{id:'offer'}),false);
  assert.throws(()=>patchTools(out),/FLOW86_/);
  assert.throws(()=>patchTools(rail86.replace('rideId={active.id}','rideId={incoming.id}')),/FLOW86_SAFETY_SCOPE/);
  assert.throws(()=>patchTools(rail86.replace('aria-label="Centralizar mapa"','')),/FLOW86_VIEW_BUTTONS/);
});

const finishVoice86=`resetSpokenCache();
            void speak("Corrida finalizada.", { dedupKey: completedRide.id + ":completed-confirmed", interrupt: true });
            window.dispatchEvent(new CustomEvent("apois:driver-push", { detail: { ride_id: completedRide.id, event: "ride.completed" } }));
            resetSpokenCache();
            void speak("Corrida finalizada.", { interrupt: true });`;

test('speak once after confirmed completion, retain its deduplication key and dispatch one push',()=>{
  const out=patchFinishVoice(finishVoice86), seen=[];
  runInNewContext(out,{
    completedRide:{id:'one'},resetSpokenCache:()=>seen.push('reset'),
    speak:(text,opts)=>seen.push([text,opts.dedupKey,opts.interrupt]),
    window:{dispatchEvent:e=>seen.push([e.type,e.detail.event,e.detail.ride_id])},
    CustomEvent:class{constructor(type,{detail}){this.type=type;this.detail=detail;}},
  });
  assert.deepEqual(seen,['reset',['Corrida finalizada.','one:completed-confirmed',true],['apois:driver-push','ride.completed','one']]);
  assert.throws(()=>patchFinishVoice(out),/FLOW86_CONFIRMED_VOICE/);
  assert.throws(()=>patchFinishVoice(finishVoice86.replace('dedupKey:','missing:')),/FLOW86_CONFIRMED_VOICE/);
  assert.throws(()=>patchFinishVoice(finishVoice86+finishVoice86),/FLOW86_REPEATED_VOICE/);
});

const legacySelector=':not(:has(> [data-apois-driver-navigation-safety])):has(> :is([data-apois-driver-inline-pin],[data-apois-arrived-pin-reopen]))';
const legacyCss=`/* APOIS_DRIVER_MAP_SPACE */
/* APOIS_BHO868_ARRIVAL_LANDSCAPE: separate PIN and map regions. */
@media (orientation:landscape) and (min-width:640px) and (max-height:500px){
${legacySelector}{display:grid!important;}
${legacySelector} > [data-apois-navigation-map-layer]{min-height:172px!important;}
${legacySelector} > button{grid-row:2;}
${legacySelector} > [data-apois-driver-inline-pin]{grid-row:1/3;}
}`;

test('complete composition validates every input before returning any replacement', () => {
  const owners=`// APOIS_BHO964_DRIVER
const guidanceOwnsStatus = true;
async function submitPin(){ if (stillAssigned964()) await callStart({safety_code:code}); }
const controls=<><Button onConfirm={submitPin}/><button onClick={()=>setSideMenuOpen(true)}/></>;
`;
  const fixture=Object.freeze({route:owners+rail86+sampleFooters+offer86+finishVoice86,pin:samplePin,address:sampleAddress,
    card:card86,sos:sos86,notice:status86,css:legacyCss});
  const out=patchFlow86(fixture);
  for (const key of Object.keys(fixture)) assert.notEqual(fixture[key],out[key],key);
  assert.equal(out.route.split('onConfirm={submitPin}').length,2);
  assert.ok(out.css.includes('[data-apois-driver-tools86]'));
  assert.ok(out.css.includes('max-height:min(calc(100% - 60px),220px)'));
  assert.ok(out.css.includes('container:driver-pin86 / size;'));
  assert.ok(out.css.includes('@container driver-pin86 (height < 240px)'));
  assert.ok(out.css.includes('grid-row:1; grid-column:1; grid-template-columns:minmax(0,1fr)'));
  assert.ok(out.css.includes('flex:1 0 60px!important; min-height:60px!important'));
  const protectedSelector=':not(:has(> [data-apois-navigation-map-layer] > [data-apois-driver-tools86]))'+legacySelector;
  assert.equal(out.css.split(protectedSelector).length,5);
  assert.throws(()=>patchFlow86({...fixture,css:legacyCss.replace(legacySelector,'')}),/FLOW86_ARRIVAL_LANDSCAPE/);
  for(const h of [60,100,121,122,228,229,320,680]) {
    const rows=h<122?1:h<229?2:4;
    const columns=h<122?4:h<229?3:1;
    const inset=h<122?3:8;
    assert.ok(rows*48+(rows-1)*6+2*inset<=h,'vertical rail bounds');
    for(const w of [280,320,360,480,640]) {
      const gap=w<300&&h<122?2:6;
      const width=columns*48+(columns-1)*gap;
      const reserve=w<300&&h<122?206:h<122?228:h<229?176:70;
      assert.ok(width+(gap===2?4:10)<=reserve&&w-reserve>=44,'separate rail from attribution');
    }
  }
  assert.ok(out.css.includes(':not(:has([data-apois-qa280-active-gps-recovery]))'));
  assert.ok(out.css.includes('var(--apois-pin-height86,100dvh)'));
  assert.throws(()=>patchFlow86(out),/FLOW86_LAYOUT/);
  assert.throws(()=>patchFlow86({...fixture,sos:''}),/FLOW86_SOS_CONTRACT/);
  assert.throws(()=>patchFlow86({...fixture,route:fixture.route.replace('stillAssigned964()','true')}),/FLOW86_ROUTE_CONTRACT/);
  assert.equal(fixture.css,legacyCss);
});
