// BHO1186. Final Motorista presentation pass, after BHO964, the private map,
// voice and camera passes. Inputs are the disposable assembled sources only.
import assert from 'node:assert/strict';
import {lstatSync, readFileSync, realpathSync, writeFileSync} from 'node:fs';
import {basename, dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

function once(source, anchor, value, label) {
  assert.equal(source.split(anchor).length, 2, 'FLOW86_' + label);
  return source.replace(anchor, () => value);
}

// Keep the testable JS and the generated typed helper identical. Do not replace
// a long road detour with a much shorter GPS distance across a median or river.
export function distanceLabel86(meters) {
  if (!Number.isFinite(meters) || meters < 0) return '—';
  if (meters === 0) return '0 m';
  if (meters < 1) return '< 1 m';
  if (Math.round(meters) < 1000) return Math.round(meters) + ' m';
  return (meters / 1000).toFixed(1).replace('.', ',') + ' km';
}

export function driverOfferPickupPresentation(separation, leg, online, profile, routeKey, routeError) {
  if (!online) return {metric: '—', status: 'Sem conexão'};
  const hasGps = separation !== null && Number.isFinite(separation) && separation >= 0;
  const near = hasGps && separation <= 25;
  if (leg && Number.isFinite(leg.km) && leg.km >= 0 && Number.isFinite(leg.minutes) && leg.minutes > 0) {
    return {
      metric: distanceLabel86(leg.km * 1000) + ' · ' + leg.minutes + ' min',
      status: near && leg.km <= 0.025 && leg.minutes === 1 ? 'GPS · rota viária curta; confira o ponto' : 'Estimativa pela rota viária',
    };
  }
  const failed = routeKey !== null && routeError === routeKey;
  if (hasGps) {
    if (near) {
      const hint = !profile ? 'GPS · confirme o veículo' : failed ? 'GPS · rota indisponível; confira o ponto'
        : separation === 0 ? 'GPS · pontos coincidentes; confira o ponto' : 'GPS · proximidade aproximada; confira o ponto';
      return {
        metric: (separation >= 1 ? '≈ ' : '') + distanceLabel86(separation) + ' em linha reta',
        status: separation === 0 ? 'Embarque próximo · ' + hint : hint,
      };
    }
    const note = !profile ? ' · confirme o veículo' : failed ? ' · rota indisponível' : '';
    return {metric: '≈ ' + distanceLabel86(separation), status: 'GPS em linha reta' + note};
  }
  return {metric: '—', status: !profile ? 'Confirme o veículo' : !routeKey ? 'Aguardando GPS preciso'
    : failed ? 'Rota indisponível · ponto marcado no mapa' : 'Calculando rota de embarque…'};
}

export function patchDistances(source) {
  const head = 'export function driverOfferPickupPresentation(separation:number|null,leg:{km:number;minutes:number}|null,online:boolean,profile:string|null,routeKey:string|null,routeError:string|null):{metric:string;status:string}';
  const [prefix, old, extra] = source.split(head);
  assert.ok(old && extra === undefined && /^\{[^]*?\n\}\s*$/.test(old) && old.includes('metric:"Embarque próximo"') &&
    prefix.includes('export function driverOfferSeparation(') && !prefix.includes('distanceLabel86'), 'FLOW86_DISTANCE');
  const label = distanceLabel86.toString().replace('(meters)', '(meters:number):string');
  const presentation = driverOfferPickupPresentation.toString();
  return prefix + 'export ' + label + '\n' + head + presentation.slice(presentation.indexOf('{')) + '\n';
}

export function patchOffer(route) {
  route = once(route, 'driverOfferSeparation,driverOfferPickupPresentation}',
    'driverOfferSeparation,driverOfferPickupPresentation,distanceLabel86}', 'OFFER_IMPORT');
  // onOfferBusy invalidates every live route/address lookup by design. Keep
  // only the just-displayed values for this card, never geometry or authority.
  const start = '  const [offerActionBusy,setOfferActionBusy]=useState(false);';
  const lock = 'offerActionLock.current=true;setOfferActionBusy(true);onOfferBusy(true);';
  const unlock = 'offerActionLock.current=false;setOfferActionBusy(false);onOfferBusy(false);';
  route = once(route, start, start + `
  const offerFields86 = {id: ride.id, pickupDisplay, pickupMetric, pickupStatus, tripStatus,
    trip: offerRoad?.trip ? distanceLabel86(offerRoad.trip.km * 1000) + ' · ' + offerRoad.trip.minutes + ' min' : '—'};
  const [pending86,setPending86] = useState<typeof offerFields86 | null>(null);
  const shown86 = offerActionBusy && pending86 && pending86.id === ride.id ? pending86 : offerFields86;`, 'OFFER_STATE');
  route = once(route, lock, 'setPending86(offerFields86);' + lock, 'OFFER_LOCK');
  route = once(route, unlock, 'setPending86(null);' + unlock, 'OFFER_UNLOCK');
  const a = route.indexOf('<div data-apois-qa290-offer-routes');
  const b = route.indexOf('<div data-apois-qa290-offer-actions', a);
  assert.ok(a > 0 && b > a && b - a < 3000, 'FLOW86_OFFER_CARD');
  let rows = route.slice(a,b);
  rows = once(rows, 'Embarque · {pickupMetric}', 'Até o embarque · {shown86.pickupMetric}', 'OFFER_DISTANCE');
  rows = once(rows, 'Destino · {offerRoad?.trip?offerRoad.trip.minutes+" min":"—"} · {offerRoad?.trip?offerRoad.trip.km.toFixed(1)+" km":"—"}',
    'Até o destino · {shown86.trip}', 'OFFER_TRIP');
  for (const key of ['pickupStatus','pickupDisplay','tripStatus']) rows = once(rows,key,'shown86.'+key,'OFFER_FIELD');
  return route.slice(0,a) + rows + route.slice(b);
}

// Android may resize only the visual viewport when the IME is up. Bound the
// owner, not the canvas or body; restore the normal layout on close/unmount.
export function watchPinViewport86(panel) {
  const owner = panel?.closest('[data-apois-driver-main-map-owner]');
  if (!owner) return;
  const viewport = window.visualViewport;
  const update = () => {
    const height = viewport?.height || window.innerHeight;
    const offset = Math.max(0, viewport?.offsetTop || 0);
    if (!Number.isFinite(height) || height <= 0 || !Number.isFinite(offset)) return;
    owner.style.setProperty('--apois-pin-height86', Math.floor(height) + 'px');
    owner.style.setProperty('--apois-pin-top86', Math.floor(offset) + 'px');
    owner.toggleAttribute('data-apois-short-pin86', height < 450);
  };
  update();
  viewport?.addEventListener('resize', update);
  viewport?.addEventListener('scroll', update);
  window.addEventListener('resize', update);
  return () => {
    viewport?.removeEventListener('resize', update);
    viewport?.removeEventListener('scroll', update);
    window.removeEventListener('resize', update);
    owner.style.removeProperty('--apois-pin-height86');
    owner.style.removeProperty('--apois-pin-top86');
    owner.removeAttribute('data-apois-short-pin86');
  };
}

export function patchPin(source) {
  for (const value of ['await onSubmit(pin)', 'lock.current=true;', 'lock.current=false;', 'const firstName=',
    'disabled={!valid||busy}', 'maxLength={4}', 'inputMode="numeric"', 'onClick={onClose}', 'role="alert"',
    'data-apois-driver-inline-pin="v1"', 'data-apois-qa280-pin-legibility="true"']) {
    assert.ok(source.includes(value), 'FLOW86_PIN_CONTRACT');
  }
  const helper = watchPinViewport86.toString().replace('(panel)', '(panel:HTMLElement|null)')
    .replace('.closest(', '.closest<HTMLElement>(');
  let out = once(source, 'import {useRef,useState} from "react";',
    'import {useEffect,useRef,useState} from "react";\n' + helper, 'PIN_IMPORT');
  const state = 'const [pin,setPin]=useState("");';
  out = once(out, state, state + '\n  const panel86=useRef<HTMLDivElement>(null);\n  useEffect(()=>watchPinViewport86(panel86.current),[]);', 'PIN_VIEW');
  out = once(out, '<div role="region" aria-label="Iniciar corrida com PIN"',
    '<div ref={panel86} role="region" aria-label="Iniciar corrida com PIN"', 'PIN_PANEL');
  // Keep the existing filtered input, server confirmation, lock and busy/error
  // states. Only a deliberate tap or keyboard action can submit a complete PIN.
  const begin = out.indexOf('        <div className="flex items-center justify-between gap-3">');
  const input = out.indexOf('<input id="qa236-ride-pin"', begin);
  const end = out.indexOf('/>', input);
  const last = out.lastIndexOf('      </div>\n    </div>');
  const body = out.slice(begin, last);
  assert.ok(begin > 0 && input > begin && end > input && last > end && body.length < 3500 &&
    body.includes('onClick={()=>void confirm()}') && body.includes('Digite o PIN de '), 'FLOW86_PIN_BODY');
  const field = once(out.slice(input, end+2), 'placeholder="0000"',
    'placeholder="○○○○" enterKeyHint="go"', 'PIN_EMPTY');
  return out.slice(0,begin) + `        <form data-apois-pin-form86="true" onSubmit={event=>{event.preventDefault();void confirm();}}>
          <label htmlFor="qa236-ride-pin">{firstName?"Digite o PIN de "+firstName+".":"Digite o PIN do passageiro."}</label>
          <button type="button" aria-label="Fechar PIN" onClick={onClose} disabled={busy}>×</button>
          <div data-apois-qa280-pin-legibility="true">
            ${field}
            <button type="submit" disabled={!valid||busy}>{busy?"Confirmando…":"Confirmar PIN"}</button>
          </div>
          {error?<p role="alert">{error}</p>:null}
        </form>\n` + out.slice(last);
}

// The only always-visible footer control belongs to the current ride phase.
// Never edit the offer/profile, the ride cancellation menu, stop progress,
// support or the call-to-emergency links in the safety dialog.
function removeContact(route, component, marker, after, contract) {
  const a = route.indexOf('function '+component+'(');
  const b = route.indexOf('\n}\n',a);
  const start = route.indexOf('<div '+marker,a);
  const end = route.indexOf(after,start);
  assert.ok(a>0 && b>a && start>a && end>start && end<b && end-start<1900,'FLOW86_CONTACT_'+component);
  const row = route.slice(start,end);
  assert.ok(contract.every(key=>row.includes(key)) && !/onConfirm=|onCancel|<Apois|qa280GpsRecoveryAction/.test(row), 'FLOW86_CONTACT_ROW');
  assert.equal((row.match(/<div\b/g)||[]).length,(row.match(/<\/div>/g)||[]).length,'FLOW86_CONTACT_BOUNDS');
  return route.slice(0,start)+route.slice(end);
}

export function patchFooters(route) {
  route = removeContact(route,'PickupNavOverlay','data-apois-pickup-compact-v1','<div data-apois-qa236-start-ride=',
    ['Siga para o embarque','onClick={onOpenProfile}','Ver perfil','Ligar para o passageiro']);
  const startPin = '<ApoisSlideAction label="Digitar PIN e iniciar corrida" onConfirm={onStartPin} />';
  route = once(route,startPin,'<div data-apois-open-pin86="true">'+startPin+'</div>', 'OPEN_PIN');
  route = removeContact(route,'ActiveTripNavOverlay','data-apois-contextual-passenger-contact={ride.id}',
    '<ApoisSlideAction',['onClick={onOpenProfile}','Contato','Ligar para o passageiro']);
  return once(route,'<p className="mb-2 text-center text-sm font-semibold text-[#111827]">Embarque confirmado. Peça o PIN ao passageiro.</p>',
    '', 'REOPEN');
}

export function patchNotice(source) {
  // Do not return early: the original background push and deep link still run.
  const display = '  fn(n.title, n.description ? { description: n.description } : undefined);';
  assert.ok(source.includes('const n = MESSAGES[audience][status];') && source.includes('showPush({'), 'FLOW86_NOTICE_SCOPE');
  return once(source, '\n'+display, '\n  if (audience !== "motorista" || status !== "em_viagem") {\n  '+display+'\n  }', 'NOTICE');
}

// The trip finish handler already spoke the confirmed receipt. Do not clear
// its deduplication key or replay the same message after the local push.
export function patchFinishVoice(route) {
  const spoken='void speak("Corrida finalizada.", { dedupKey: completedRide.id + ":completed-confirmed", interrupt: true });';
  const push='window.dispatchEvent(new CustomEvent("apois:driver-push", { detail: { ride_id: completedRide.id, event: "ride.completed" } }));';
  const repeat='\n            resetSpokenCache();\n            void speak("Corrida finalizada.", { interrupt: true });';
  const end=route.indexOf(push+repeat);
  const first=route.lastIndexOf(spoken,end);
  assert.ok(first>=0 && end>first && end-first<1800 && !route.slice(first,end).includes('resetSpokenCache()'), 'FLOW86_CONFIRMED_VOICE');
  return once(route,push+repeat,push,'REPEATED_VOICE');
}

// Keep the compact SOS button and all its guards. Other safety actions move
// behind an explicit link in the emergency screen, never before the call/send.
export function patchSafety(card, sos) {
  for (const key of ['shareEpoch964.current++; setSharing(false);', 'setSosOpen(true);', 'setReportOpen(true);',
    'to={contactsHref}', 'data-apois-safety-collapsed=', 'role="alert"', 'ensureShareToken(safeRideId, role)',
    'import { useEffect', 'aria-label="Abrir opções de emergência SOS"']) {
    assert.ok(card.includes(key), 'FLOW86_CARD_CONTRACT');
  }
  for (const key of ['href="tel:190"','onClick={() => void sendAlert()}','supabase.rpc("create_driver_sos"',
    'data-apois-driver-safety-screen="sos"']) assert.ok(sos.includes(key), 'FLOW86_SOS_CONTRACT');
  card = 'import { createPortal as safetyPortal86 } from "react-dom";\n'+card;
  const toggle = 'aria-expanded={safetyExpanded}';
  card = once(card, toggle, toggle+' aria-label="Fechar opções de segurança"', 'SAFETY_CLOSE');
  card = once(card, '>Segurança APOIS</span>', '>Fechar opções de segurança</span>', 'SAFETY_TITLE');
  const label = 'aria-label="Abrir opções de emergência SOS"';
  card = once(card, label, 'ref={sosTrigger86} '+label, 'SAFETY_TRIGGER');
  card = once(card,'<SosSheet\n',`<SosSheet
        onMore86={compactDriver86 ? () => setSafetyExpanded(true) : undefined}
`, 'MORE_PROP');
  const open = '  return (\n    <section';
  const end = '    </section>\n  );\n}';
  card = once(card, open, `  const compactDriver86 = role === "driver" && compactNavigation;
  const options86 = useRef<HTMLDialogElement>(null);
  const sosTrigger86 = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const dialog = options86.current;
    if (!compactDriver86 || !safetyExpanded || !dialog || !dialog.isConnected) return;
    if (!dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
      window.requestAnimationFrame(() => {
        if (sosTrigger86.current?.isConnected && !document.querySelector("dialog[open]")) sosTrigger86.current.focus();
      });
    };
  }, [compactDriver86, safetyExpanded]);
  const section86 = (
    <section`, 'SAFETY_SECTION');
  card = once(card, end, `    </section>
  );
  if (!compactDriver86 || !safetyExpanded) return section86;
  return safetyPortal86(
    <dialog ref={options86} data-apois-driver-options86="true" aria-label="Segurança da corrida"
      onCancel={event => { event.preventDefault(); if (!actionLocked) setSafetyExpanded(false); }}>
      {section86}
    </dialog>, document.body
  );
}`, 'SAFETY_OPTIONS');
  sos = once(sos, '  onOpenContacts?: () => void;', '  onOpenContacts?: () => void;\n  onMore86?: () => void;', 'SOS_TYPE');
  sos = once(sos,'counterpartLabel, onOpenContacts }: Props)', 'counterpartLabel, onOpenContacts, onMore86 }: Props)', 'SOS_PROPS');
  const tail = '          {!contactLoading && !contactPhone && onOpenContacts && (';
  sos = once(sos, tail, `          {role === "driver" && onMore86 && (
            <button type="button" disabled={sending} onClick={() => { if (!sending) { onClose(); onMore86(); } }}
              className="min-h-12 rounded-xl border px-3 py-2 text-sm font-semibold disabled:opacity-50">
              Compartilhar corrida, reportar ou ver contatos
            </button>
          )}
`+tail, 'SOS_MORE');
  return {card,sos};
}

export function patchTools(route) {
  const chatImport = 'import {RideChat86} from "@/components/RideChat86";';
  const condition = '{!ratingRide && active && (active.status === "motorista_a_caminho" || active.status === "motorista_chegou" || active.status === "em_viagem") && (';
  const safety = '<div data-apois-driver-navigation-safety="v1">';
  const a = route.indexOf(condition), b = route.indexOf('\n)}',a);
  const original = route.slice(a,b+3);
  assert.ok(a>0 && b>a && b-a<1150 && original.includes(safety) &&
    original.includes('<SafetyCard key={active.id} role="driver" compactNavigation rideId={active.id}'), 'FLOW86_SAFETY_SCOPE');
  // Active ride key only; never use the incoming offer's person in chat/SOS.
  const chat = `<div data-apois-driver-chat86="true" data-apois-contextual-passenger-contact={active.id}>
      <RideChat86 key={active.id} rideId={active.id}/>
    </div>`;
  const guarded = once(original, safety, '<>\n    '+chat+'\n    '+safety,'SAFETY_RAIL').replace('\n)}','\n  </>\n)}');
  route = once(route, original, '', 'SAFETY_MOVE');
  const railAt = route.indexOf('<div data-apois-view-buttons-86="true">');
  const centerAt = route.lastIndexOf('{!incoming && !ratingRide && (() => {',railAt);
  const centerEnd = route.indexOf('})()}',railAt);
  const buttons = route.slice(centerAt, centerEnd+5);
  assert.ok(centerAt>0 && centerAt<railAt && centerEnd>railAt && buttons.length<4100 &&
    buttons.includes('aria-label="Centralizar mapa"') && buttons.includes('data-apois-perspective-86="true"'), 'FLOW86_VIEW_BUTTONS');
  route = once(route, buttons, '', 'VIEW_MOVE');
  const boundary = '</DriverMapErrorBoundary>';
  const mapAt = route.indexOf('<div data-apois-navigation-map-layer="true"');
  assert.ok(mapAt>0 && route.indexOf(boundary)>mapAt && !route.includes('RideChat86'), 'FLOW86_MAP_OWNER');
  return chatImport+'\n'+once(route, boundary, `${boundary}
        <div data-apois-driver-tools86="true">
          ${guarded}
          ${buttons}
        </div>`, 'MAP_RAIL');
}

const owner = '[data-apois-driver-main-map-owner][data-apois-driver-clear-parent="v1"][data-apois-fullscreen-navigation="true"]';
const map = owner+' > [data-apois-navigation-map-layer]';
const rail = map+' > [data-apois-driver-tools86]';
const views = rail+' > [data-apois-view-buttons-86]';
const pinOwner = owner+':has(> [data-apois-driver-inline-pin])';
const pin = pinOwner+' > [data-apois-driver-inline-pin]';
const form = pin+' [data-apois-pin-form86]';
const hud = ':is([data-apois-qa221-pickup-hud],[data-apois-qa221-trip-hud])';
const safety = rail+' [data-apois-driver-navigation-safety] > section[data-apois-safety-compact=true][data-apois-safety-collapsed=true]';
const sos = safety+' > div:nth-child(2) > button[aria-label="Abrir opções de emergência SOS"]';

// BHO868 assumed that SOS was the map's sibling. With the controls inside
// the map this condition would mistakenly enable the old two-column grid.
const oldArrival = ':not(:has(> [data-apois-driver-navigation-safety])):has(> :is([data-apois-driver-inline-pin],[data-apois-arrived-pin-reopen]))';
function scopeArrival(css) {
  const marker='/* APOIS_BHO868_ARRIVAL_LANDSCAPE:';
  const start=css.indexOf(marker), end=css.indexOf('\n}',start);
  const region=css.slice(start,end);
  assert.ok(start>=0 && start===css.lastIndexOf(marker) && end>start && region.length<3200 &&
    region.includes('display:grid!important') && region.split(oldArrival).length===5 &&
    css.split(oldArrival).length===5, 'FLOW86_ARRIVAL_LANDSCAPE');
  return css.slice(0,start)+region.replaceAll(oldArrival,
    ':not(:has(> [data-apois-navigation-map-layer] > [data-apois-driver-tools86]))'+oldArrival)+css.slice(end);
}

const toolsLayout = `
/* BHO1186: one column over the map. No pointer-blocking strip across the map.
   The emergency trigger remains a direct click, including during PIN entry. */
${map} { container-name:driver-map86; container-type:size; }
${map} .maplibregl-ctrl-bottom-left {
  max-width:calc(100% - 60px - max(10px,env(safe-area-inset-right)));
}
${map} .maplibregl-ctrl-bottom-left .maplibregl-ctrl-attrib {
  box-sizing:border-box; max-width:calc(100% - 20px); max-height:calc(100cqh - 20px);
  overflow:auto; overflow-wrap:anywhere;
}
${rail} {
  position:absolute; z-index:35; right:max(10px,env(safe-area-inset-right));
  bottom:8px; max-height:calc(100% - 16px); display:flex; flex-direction:column;
  gap:6px; align-items:center; pointer-events:none; width:max-content; max-width:100%;
}
${rail} > *, ${views} { flex:none; }
${views} { display:flex; flex-direction:column; gap:6px; align-items:center; }
${rail} > [data-apois-driver-chat86] > button,
${views} > button:is([data-apois-perspective-86],[aria-label="Centralizar mapa"]), ${sos} {
  display:flex!important; align-items:center!important; justify-content:center!important;
  position:static!important; inset:auto!important; margin:0!important; padding:0!important;
  transform:none!important; translate:none!important; width:48px!important; height:48px!important;
  min-width:48px!important; min-height:48px!important; box-sizing:border-box!important;
  border-radius:50%!important; box-shadow:0 2px 7px #0f172a35!important;
  pointer-events:auto!important; touch-action:manipulation; font-weight:800;
}
${views} > button:is([data-apois-perspective-86],[aria-label="Centralizar mapa"]) {
  color:#172035!important; background:white!important; border:1px solid #dce1e8!important;
}
${rail} > [data-apois-driver-chat86] > button { position:relative!important; }
${safety}, ${safety} > div:nth-child(2) {
  display:block!important; background:none!important; border:0!important; padding:0!important;
  margin:0!important; box-shadow:none!important; width:auto!important;
}
${safety} > div:first-child, ${safety} > div:nth-child(2) > button:not(:first-child),
${safety} > a, ${sos} > svg { display:none!important; }
${sos} { background:#b91c1c!important; color:white!important; border:2px solid white!important; }
${sos} > span { color:white!important; font-size:14px!important; font-weight:800!important; }
${rail} button:focus-visible { outline:3px solid #2563eb!important; outline-offset:1px; }
dialog[data-apois-driver-options86] {
  position:fixed; margin:auto; max-height:90dvh; overflow-y:auto; padding:8px; border-radius:20px;
  width:min(420px,94vw); background:white; color:#1f2937; border:0;
}
dialog[data-apois-driver-options86]::backdrop { background:#0f172a80; }
dialog[data-apois-driver-options86] section { background:white; color:#1f2937; }
dialog[data-apois-driver-options86] section :is(button,a) { min-height:48px; }
dialog[data-apois-driver-options86] section button[aria-label="Abrir opções de emergência SOS"] { background:#b91c1c; color:white; }
@container driver-map86 (height < 229px) {
  ${rail} { flex-direction:row; }
  ${map} .maplibregl-ctrl-bottom-left { max-width:calc(100% - 166px - max(10px,env(safe-area-inset-right))); }
}
@container driver-map86 (height < 122px) {
  ${views} { flex-direction:row; }
  ${rail} { bottom:3px; max-height:none; }
  ${map} .maplibregl-ctrl-bottom-left { max-width:calc(100% - 218px - max(10px,env(safe-area-inset-right))); }
}
@container driver-map86 (height < 122px) and (width < 300px) {
  ${rail}, ${views} { gap:2px; }
  ${rail} { right:4px; }
  ${map} .maplibregl-ctrl-bottom-left { max-width:calc(100% - 206px); }
}
`;

const pinLayout = `
/* Use the frame actually visible above Android's IME, not the keyboard-obscured 100dvh. */
${pinOwner} {
  inset:var(--apois-pin-top86,0px) 0 auto 0!important;
  height:var(--apois-pin-height86,100dvh)!important; max-height:100dvh!important;
  display:flex!important; flex-direction:column!important; overflow:hidden!important;
  container:driver-pin86 / size;
}
${pinOwner} > [data-apois-navigation-map-layer] {
  flex:1 0 60px!important; min-height:60px!important; min-width:0!important;
}
${pinOwner} > [data-apois-navigation-floating-controls]:not(:has([data-apois-qa280-active-gps-recovery])),
${pinOwner} [data-apois-open-pin86] { display:none!important; }
${pinOwner} > [data-apois-navigation-floating-controls]:has([data-apois-qa280-active-gps-recovery]) {
  order:18!important; flex:0 1 auto!important; max-height:23%!important; min-height:0!important; padding:0 6px!important; overflow:auto!important;
}
${pinOwner} > ${hud} { flex:0 1 auto!important; min-height:0!important; max-height:24%!important; }
${pinOwner}[data-apois-short-pin86] > ${hud} { max-height:16%!important; }
${pin} {
  width:100%!important; flex:0 0 auto!important; min-width:0!important; min-height:0!important;
  max-height:min(calc(100% - 60px),220px)!important; overflow:auto!important; padding:0!important;
  background:white!important; color:#111827!important; border-top:1px solid #d8dee7;
}
${pin} > div { padding:4px max(10px,env(safe-area-inset-right)) max(8px,env(safe-area-inset-bottom)) max(10px,env(safe-area-inset-left))!important; }
${form} { display:grid; grid-template-columns:minmax(0,1fr) 44px; gap:2px 6px; align-items:center; }
${form} > label { font-size:16px; font-weight:750; line-height:1.18; overflow-wrap:anywhere; }
${form} > button { min-height:44px; min-width:44px; font-size:24px; color:#334155; border-radius:50%; }
${form} > div {
  grid-column:1/-1; display:grid; grid-template-columns:minmax(110px,1fr) minmax(120px,1.2fr); gap:8px;
  position:sticky; bottom:0; background:white;
}
${form} input {
  box-sizing:border-box; height:52px!important; min-width:0!important; width:100%!important;
  margin:0!important; padding:0 2px!important; text-align:center; letter-spacing:.16em!important;
  font-size:clamp(20px,6.6vw,26px)!important; line-height:1.1; border:2px solid #9ca3af; border-radius:14px;
}
${form} input::placeholder { color:#596679; opacity:1; -webkit-text-fill-color:#596679; }
${form} > div > button {
  min-height:52px; min-width:0; font-weight:750; line-height:1.2; font-size:15px; padding:4px;
  color:#fff; background:#b91c1c; border-radius:14px;
}
${form} > div > button:disabled { background:#e2e8f0; color:#475569; }
${form} > p { grid-column:1/-1; color:#a3111c; font-size:13px; overflow-wrap:anywhere; }
${form} :is(input,button):focus-visible { outline:2px solid #2563eb!important; outline-offset:1px; }
/* On a short landscape IME, leave the emergency trigger and confirmation
   reachable in one visible frame. Keep the label in the accessibility tree. */
@container driver-pin86 (height < 240px) {
  ${pinOwner} > ${hud} { padding-block:0!important; }
  ${form} > label { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
  ${form} > div { grid-row:1; grid-column:1; grid-template-columns:minmax(0,1fr) minmax(104px,1.2fr); gap:4px; }
  ${form} > button { grid-row:1; grid-column:2; }
  ${form} input, ${form} > div > button { min-height:44px!important; height:44px!important; }
  ${pin} > div { padding-block:2px!important; }
}
${owner} > [data-apois-arrived-pin-reopen] { padding:6px 12px max(8px,env(safe-area-inset-bottom))!important; }
${owner} > [data-apois-navigation-floating-controls] {
  padding:6px max(10px,env(safe-area-inset-right)) max(8px,env(safe-area-inset-bottom)) max(10px,env(safe-area-inset-left))!important;
}
${owner} > [data-apois-navigation-floating-controls] > div { margin:0 auto!important; max-width:500px; }
body:has([data-sonner-toaster] [data-sonner-toast]) ${owner} > ${hud} { padding-top:0!important; }
`;

export function patchFlow86({route, pin, card, sos, notice, address, css}) {
  for (const key of ['APOIS_BHO964_DRIVER','guidanceOwnsStatus','onConfirm={onStartPin}',
    'onConfirm={handleComplete}','onConfirm={submitPin}','safety_code:code', 'stillAssigned964()',
    'data-apois-view-buttons-86="true"','onClick={recenter}', 'confirmMotoristaAction', 'Cancelar corrida']) {
    assert.ok(route.includes(key), 'FLOW86_ROUTE_CONTRACT');
  }
  assert.ok(css.includes('APOIS_DRIVER_MAP_SPACE') && !css.includes('data-apois-driver-tools86'), 'FLOW86_LAYOUT');
  const next = patchTools(patchFooters(patchOffer(patchFinishVoice(route))));
  for (const key of ['onConfirm={onStartPin}', 'onConfirm={handleComplete}', 'onConfirm={submitPin}',
    'await callStart(', 'safety_code:code', 'onClick={recenter}', 'confirmMotoristaAction',
    'setSideMenuOpen(', '<SafetyCard ', 'stillAssigned964()', 'onClick={toggleOnline}']) {
    assert.equal(route.split(key).length, next.split(key).length, 'FLOW86_OWNERS');
  }
  return {route:next, pin:patchPin(pin), address:patchDistances(address), notice:patchNotice(notice),
    ...patchSafety(card,sos), css:scopeArrival(css)+toolsLayout+pinLayout};
}

const paths = {
  route:'routes/motorista.app.tsx', pin:'components/ApoisPickupPin.tsx',
  card:'components/safety/SafetyCard.tsx', sos:'components/safety/SosSheet.tsx',
  notice:'lib/rideStatusToast.ts', address:'lib/driver-offer-address.ts', css:'styles.css',
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    assert.equal(process.argv.length, 3);
    const root = realpathSync(process.argv[2]);
    assert.ok(basename(root) === 'partner-motorista' && basename(dirname(root)) === '.work');
    const input = {}, files = {};
    for (const [key, relative] of Object.entries(paths)) {
      const file = join(root,'src',relative), stat = lstatSync(file);
      assert.ok(stat.isFile() && stat.nlink === 1 && stat.size < 4*1024*1024 && realpathSync(file) === file);
      files[key] = file;
      input[key] = readFileSync(file,'utf8');
    }
    const output = patchFlow86(input);
    for (const key of Object.keys(paths)) writeFileSync(files[key],output[key],'utf8');
    console.log('APOIS_DRIVER_FLOW86_OFFER_PIN_SOS_CHAT_OK');
  } catch (e) {
    const code = String(e?.message || '').match(/^FLOW86_[A-Z0-9_]+/i)?.[0];
    console.log(code ?? 'FLOW86_REJECTED');
    process.exitCode = 1;
  }
}
