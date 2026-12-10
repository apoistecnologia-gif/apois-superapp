// BHO300: corrected Motorista-only UX overlay; BHO295 must execute first. No API, pricing or ride-state authority changes.
import {readFileSync,writeFileSync,realpathSync,lstatSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {patchDriverConfirmationBho297} from './apply-driver-confirmation-bho297.candidate.mjs';


// BHO304: preserve the historical road-preview anchor until navigation is composed.
// Apply the vehicle only after the validated projected position and profile exist.
export function patchDriverVehicleBho304(source){
 const once=(s,a,b,label)=>{if(s.split(a).length!==2){console.log('BHO305_MARKER_'+label+'_REJECTED');throw Error('BHO304 vehicle marker anchor rejected');}return s.replace(a,()=>b);};
 const original="    if(isRegionalPoint(displayPosition))points.push({lat:displayPosition.lat,lng:displayPosition.lng,kind:\"driver\",online,...(typeof position?.heading===\"number\"&&Number.isFinite(position.heading)?{heading:position.heading}:{})});";
 const changed="    const normalizedCategory=(driverCategory??\"\").normalize(\"NFD\").replace(/[\\u0300-\\u036f]/g,\"\").toLowerCase();\n    const vehicle:RegionalMarker[\"vehicle\"]=active?.category===\"carros\"?\"car\":active?.category===\"motos\"?\"motorcycle\":active?.category===\"envios\"?(navigationProfile===\"auto\"?\"car\":navigationProfile===\"motorcycle\"?\"motorcycle\":undefined):active?undefined:normalizedCategory.includes(\"moto\")?\"motorcycle\":normalizedCategory.includes(\"car\")?\"car\":undefined;\n    if(isRegionalPoint(displayPosition)){\n      const heading=normalizeHeading(position?.heading);\n      points.push({lat:displayPosition.lat,lng:displayPosition.lng,kind:\"driver\",online,...(vehicle?{vehicle}:{}),...(heading!==null?{heading}:{})});\n    }";
 const deps="  },[position,online,showDemandZones,demandZones,active,roadGuidance,offerMapKey]);";
 const nextDeps="  },[position,online,showDemandZones,demandZones,active,roadGuidance,offerMapKey,driverCategory,navigationProfile]);";
 return once(once(source,original,changed,'POSITION'),deps,nextDeps,'DEPENDENCIES');
}
function testDriverVehicleBho304(){
 const fixture="const displayPosition=roadGuidance?.projectedPosition??position;\n    if(isRegionalPoint(displayPosition))points.push({lat:displayPosition.lat,lng:displayPosition.lng,kind:\"driver\",online,...(typeof position?.heading===\"number\"&&Number.isFinite(position.heading)?{heading:position.heading}:{})});\n  },[position,online,showDemandZones,demandZones,active,roadGuidance,offerMapKey]);";
 const result=patchDriverVehicleBho304(fixture);
 if(!result.includes('displayPosition.lat')||!result.includes('navigationProfile==="auto"?"car":navigationProfile==="motorcycle"?"motorcycle":undefined')||!result.includes('roadGuidance,offerMapKey,driverCategory,navigationProfile'))throw Error('BHO304 marker contract');
 for(const invalid of ['',result,fixture+'\n'+fixture]){
  let rejected=false;try{patchDriverVehicleBho304(invalid);}catch{rejected=true;}
  if(!rejected)throw Error('BHO304 marker anchor accepted unexpectedly');
 }
 console.log('BHO304_VEHICLE_MARKER_ANCHORS_OK');
}

export function patchDriverUxBho298(route,css){
 console.log('BHO305_UX_CONFIRMATION_BEGIN');
 const confirmed=patchDriverConfirmationBho297(route,css);route=confirmed.route;css=confirmed.css;
 console.log('BHO305_UX_PASSENGER_BEGIN');
 const once=(a,b)=>{if(route.split(a).length!==2)throw Error('BHO298 anchor drift: '+a.slice(0,110));route=route.replace(a,()=>b);};
 const imported='  ChevronRight,\n';
 if(!route.includes('MoreHorizontal'))once(imported,'  ChevronRight,\n  MoreHorizontal,\n');

 // Remove the permanent passenger identity strip during the destination leg.
 const tripStart=route.indexOf('function ActiveTripNavOverlay(');
 const profileLabel=route.indexOf('aria-label="Ver perfil do passageiro"',tripStart);
 const rowTag=route.lastIndexOf('<div className="flex items-center gap-2.5">',profileLabel);
 const rowStart=route.lastIndexOf('\n',rowTag)+1;
 const completeHandler=route.indexOf('onConfirm={handleComplete}',profileLabel);
 const completeButton=route.lastIndexOf('<ApoisSlideAction',completeHandler);
 const rowEnd=route.lastIndexOf('\n',completeButton)+1;
 if(tripStart<0||profileLabel<0||rowTag<0||completeHandler<0||completeButton<=rowTag||rowEnd<=rowStart)throw Error('BHO298 destination passenger banner boundary');
 const passengerRow=route.slice(rowStart,rowEnd);
 if(!passengerRow.includes('Ver perfil do passageiro')||!passengerRow.includes('onOpenProfile'))throw Error('BHO298 passenger profile row mismatch');
 const contactRow=[
 '          <div data-apois-contextual-passenger-contact={ride.id} className="flex items-center justify-end gap-2">',
 '            <button type="button" onClick={onOpenProfile} disabled={!onOpenProfile} aria-label="Abrir contato do passageiro"',
 '              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-4 text-sm font-semibold text-white transition active:scale-[0.98] disabled:opacity-40">',
 '              Contato',
 '            </button>',
 '            <a href={passenger?.phone ? "tel:" + passenger.phone : undefined} aria-label="Ligar para o passageiro"',
 '              className={"grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-white/15 bg-white/[0.06] text-white transition active:scale-[0.95] " + (passenger?.phone ? "" : "pointer-events-none opacity-40")}>',
 '              <Phone className="h-[17px] w-[17px]" strokeWidth={1.9} />',
 '            </a>',
 '          </div>'
 ].join('\n');
 route=route.slice(0,rowStart)+contactRow+'\n\n'+route.slice(rowEnd);

 console.log('BHO305_UX_CANCEL_BEGIN');
 // Cancellation remains available, but is moved out of the ordinary navigation HUD.
 const pickupStart=route.indexOf('function PickupNavOverlay('),pickupEnd=route.indexOf('function CircleAction(',pickupStart);
 if(pickupStart<0||pickupEnd<=pickupStart)throw Error('BHO298 pickup overlay boundary');
 let pickup=route.slice(pickupStart,pickupEnd);
 const state='  const [cancelBusy, setCancelBusy] = useState(false);';
 if(pickup.split(state).length!==2)throw Error('BHO298 cancel state anchor');
 pickup=pickup.replace(state,state+'\n  const [optionsOpen,setOptionsOpen] = useState(false);');
 const topTagStart=pickup.indexOf('<div className="pointer-events-auto');
 const topTagEnd=pickup.indexOf('>',topTagStart);
 if(topTagStart<0||topTagEnd<=topTagStart)throw Error('BHO298 pickup HUD class anchor');
 let topOpening=pickup.slice(topTagStart,topTagEnd+1);
 const topClasses=topOpening.match(/className="([^"]*)"/);
 if(!topClasses)throw Error('BHO298 pickup HUD class anchor');
 const topClassList=topClasses[1].split(/\s+/).filter(Boolean);
 if(!topClassList.includes('relative'))topClassList.unshift('relative');
 topOpening=topOpening.replace(topClasses[0],'className="'+topClassList.join(' ')+'"');
 topOpening=topOpening.replace('<div','<div data-apois-driver-options-menu-anchor="true"');
 pickup=pickup.slice(0,topTagStart)+topOpening+pickup.slice(topTagEnd+1);
 const hudMarker='data-apois-qa221-pickup-hud';
 const hudAt=pickup.indexOf(hudMarker),hudStart=pickup.lastIndexOf('<div',hudAt),hudEnd=pickup.indexOf('>',hudAt);
 if(hudAt<0||hudStart<0||hudEnd<hudAt)throw Error('BHO298 pickup HUD owner marker');
 let hudOpening=pickup.slice(hudStart,hudEnd+1);
 if(!hudOpening.includes('data-apois-driver-options-menu-owner'))hudOpening=hudOpening.replace('<div','<div data-apois-driver-options-menu-owner="true"');
 pickup=pickup.slice(0,hudStart)+hudOpening+pickup.slice(hudEnd+1);
 const cancelLabelAt=pickup.indexOf('aria-label="Cancelar corrida"');
 const cancelStart=pickup.lastIndexOf('<button',cancelLabelAt);
 const cancelOpenEnd=pickup.indexOf('>',cancelLabelAt);
 const cancelEndTag=pickup.indexOf('</button>',cancelOpenEnd);
 const cancelEnd=cancelEndTag+'</button>'.length;
 const cancelLine=pickup.lastIndexOf('\n',cancelStart)+1;
 const cancelBlock=pickup.slice(cancelLine,cancelEnd);
 if(cancelLabelAt<0||cancelStart<0||cancelOpenEnd<cancelLabelAt||cancelEndTag<cancelOpenEnd||!cancelBlock.includes('aria-label="Cancelar corrida"')||!cancelBlock.includes('onClick='))throw Error('BHO298 visible cancel button anchor');
 const options=[
 '            <button type="button" onClick={()=>setOptionsOpen(value=>!value)} aria-label="Mais opções" aria-expanded={optionsOpen} aria-controls="apois-driver-pickup-options" className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-black/10 bg-white/70 text-[#334155] transition active:scale-[0.96]">',
 '              <MoreHorizontal className="h-5 w-5" strokeWidth={2} />',
 '            </button>',
 '            {optionsOpen&&<div id="apois-driver-pickup-options" className="absolute right-3 top-12 z-50 w-48 rounded-xl border border-[#E2E8F0] bg-white p-1.5 text-[#111827] shadow-[0_12px_32px_#0f172a33]">',
 '              <button type="button" disabled={cancelBusy} onClick={()=>{setOptionsOpen(false);void handleCancel();}} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm font-semibold text-[#B91C1C] transition hover:bg-[#FEF2F2] disabled:opacity-50">',
 '                <X className="h-4 w-4" strokeWidth={2} />Cancelar corrida',
 '              </button>',
 '            </div>}'
 ].join('\n');
 pickup=pickup.slice(0,cancelLine)+options+pickup.slice(cancelEnd);

 route=route.slice(0,pickupStart)+pickup+route.slice(pickupEnd);

 console.log('BHO305_UX_CONTROLS_BEGIN');
 // Hide only the two redundant navigation actions; the route and automatic camera remain active.
 function hideHandler(handler,expectedLabel){
  const token='onClick={'+handler+'}';
  const count=route.split(token).length-1;
  if(count<1||count>2)throw Error('BHO298 unexpected '+handler+' count '+count);
  let cursor=0,done=0;
  while(true){
   const at=route.indexOf(token,cursor);if(at<0)break;
   const start=route.lastIndexOf('<button',at),openEnd=route.indexOf('>',at),close=route.indexOf('</button>',openEnd);
   if(start<0||openEnd<0||close<0)throw Error('BHO298 button boundary '+handler);
   const block=route.slice(start,close+9);
   if(!block.toLowerCase().includes(expectedLabel.toLowerCase()))throw Error('BHO298 label mismatch '+handler);
   let opening=route.slice(start,openEnd+1);
   const classMatch=opening.match(/className="([^"]*)"/);
   if(classMatch)opening=opening.replace(classMatch[0],'className="'+classMatch[1]+' hidden"');
   else opening=opening.replace('<button','<button className="hidden"');
   opening=opening.replace('<button','<button hidden aria-hidden="true" data-apois-navigation-redundant-control="true"');
   route=route.slice(0,start)+opening+route.slice(openEnd+1);
   cursor=start+opening.length;done++;
  }
  if(done!==count)throw Error('BHO298 incomplete hide '+handler);
 }
 hideHandler('onShowRoute','Ver rota');
 hideHandler('onRecenter','Seguir');

 console.log('BHO305_UX_CONTRACT_BEGIN');
 const cssNext=css+'\n/* BHO298: remove duplicate route controls from normal navigation. */\n[data-apois-navigation-redundant-control="true"]{display:none!important;}\n/* BHO298: keep pickup options visible outside the full-width HUD. */\n[data-apois-driver-main-map-owner][data-apois-fullscreen-navigation="true"] [data-apois-qa221-pickup-hud][data-apois-driver-options-menu-owner="true"]{overflow:visible!important;}\n#apois-driver-pickup-options{z-index:50;}\n[data-apois-fullscreen-navigation="true"] [data-apois-contextual-passenger-contact] :is(button,a){background:#fff!important;color:#111827!important;border:1px solid #E5E7EB!important;box-shadow:0 2px 8px #0003!important;border-radius:12px!important;min-height:44px;}\n';
 const activeTripAt=route.indexOf('function ActiveTripNavOverlay(');
 const tripEnd=route.indexOf('\n}\n',activeTripAt);
 const trip=route.slice(activeTripAt,tripEnd);
 if(trip.includes('passenger?.name')||trip.includes('passenger?.avatar_url')||trip.includes('ride.destination_name'))throw Error('BHO298 passenger identity still visible in destination HUD');
 if(!trip.includes('data-apois-contextual-passenger-contact={ride.id}')||!trip.includes('Contato')||!trip.includes('tel:'))throw Error('BHO298 contextual contact missing');
 if(!pickup.includes('Mais opções')||!pickup.includes('Cancelar corrida')||pickup.includes('aria-label="Cancelar corrida"'))throw Error('BHO298 cancellation menu contract');
 if(route.includes('Tentar rota</button>')||route.includes('onRetryRoute'))throw Error('BHO300 manual retry must be removed by BHO295 before UX');
 if(!route.includes('data-apois-navigation-redundant-control="true"'))throw Error('BHO298 redundant route controls not hidden');
 console.log('BHO305_UX_MARKER_BEGIN');
 return {route:patchDriverVehicleBho304(route),css:cssNext+`
/* BHO367: restore existing recenter control at idle, preserve active ride control. */
[data-apois-driver-idle="true"] button[aria-label="Centralizar mapa"]{display:flex!important;align-items:center;justify-content:center;position:absolute!important;top:50%!important;bottom:auto!important;right:max(12px,env(safe-area-inset-right))!important;left:auto!important;transform:translateY(-50%)!important;width:44px!important;height:44px!important;z-index:35!important;background:#fff!important;color:#111827!important;border:1px solid #E5E7EB!important;}
/* Offer margins account for device cutouts without shrinking action targets. */
[data-apois-driver-offer-card-v2]{left:max(12px,env(safe-area-inset-left))!important;right:max(12px,env(safe-area-inset-right))!important;}
[data-apois-fullscreen-navigation="true"] [data-apois-contextual-passenger-contact]{flex-wrap:wrap;align-items:center;}
[data-apois-fullscreen-navigation="true"] [data-apois-contextual-passenger-contact] :is(button,a){min-width:44px;display:inline-flex;align-items:center;justify-content:center;gap:6px;}
`};
}

export function applyDriverUxBho298(route,css){return patchDriverUxBho298(route,css);}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(process.argv[2]==='--vehicle-self-test'){testDriverVehicleBho304();process.exit(0);}
 const root=realpathSync(process.argv[2]);
 if(!root.replaceAll('\\','/').endsWith('/.work/partner-motorista'))throw Error('Motorista disposable workspace only');
 const p=join(root,'src/routes/motorista.app.tsx'),c=join(root,'src/styles.css');
 for(const f of [p,c]){const st=lstatSync(f);if(!st.isFile()||st.isSymbolicLink()||st.size>4*1024*1024||!realpathSync(f).startsWith(root+'/'))throw Error('unsafe input');}
 const result=patchDriverUxBho298(readFileSync(p,'utf8'),readFileSync(c,'utf8'));
 writeFileSync(p,result.route);writeFileSync(c,result.css);
 console.log('BHO300_DRIVER_UX_APPLIED_NO_EMISSION');
}
