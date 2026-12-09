// BHO298: final Motorista-only UX overlay after BHO295. No API, pricing or ride-state authority changes.
import {readFileSync,writeFileSync,realpathSync,lstatSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {patchDriverConfirmationBho297} from './apply-driver-confirmation-bho297.candidate.mjs';

export function patchDriverUxBho298(route,css){
 const confirmed=patchDriverConfirmationBho297(route,css);route=confirmed.route;css=confirmed.css;
 const once=(a,b)=>{if(route.split(a).length!==2)throw Error('BHO298 anchor drift: '+a.slice(0,110));route=route.replace(a,()=>b);};
 const imported='  ChevronRight,\n';
 if(!route.includes('MoreHorizontal'))once(imported,'  ChevronRight,\n  MoreHorizontal,\n');

 // Remove the permanent passenger identity strip during the destination leg.
 const tripStart=route.indexOf('function ActiveTripNavOverlay(');
 const profileLabel=route.indexOf('aria-label="Ver perfil do passageiro"',tripStart);
 const rowTag=route.lastIndexOf('<div className="flex items-center gap-2.5">',profileLabel);
 const rowStart=route.lastIndexOf('\n',rowTag)+1;
 const completeDisabled=route.indexOf('disabled={busy}',rowTag);
 const completeButton=route.lastIndexOf('<button',completeDisabled);
 const rowEnd=route.lastIndexOf('\n',completeButton)+1;
 if(tripStart<0||profileLabel<0||rowTag<0||completeDisabled<0||completeButton<=rowTag||rowEnd<=rowStart)throw Error('BHO298 destination passenger banner boundary');
 const passengerRow=route.slice(rowStart,rowEnd);
 for(const marker of ['passenger?.avatar_url','passenger?.name','ride.destination_name','Ver perfil do passageiro','tel:'])if(!passengerRow.includes(marker))throw Error('BHO298 passenger banner marker '+marker);
 const contactRow=[
 '          <div data-apois-contextual-passenger-contact={ride.id} className="flex items-center justify-end gap-2">',
 '            <button type="button" onClick={onOpenProfile} disabled={!onOpenProfile} aria-label="Abrir contato do passageiro"',
 '              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-4 text-sm font-semibold text-white transition active:scale-[0.98] disabled:opacity-40">',
 '              <MessageCircle className="h-4 w-4" strokeWidth={1.9} />Contato',
 '            </button>',
 '            <a href={passenger?.phone ? "tel:" + passenger.phone : undefined} aria-label="Ligar para o passageiro"',
 '              className={"grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-white/15 bg-white/[0.06] text-white transition active:scale-[0.95] " + (passenger?.phone ? "" : "pointer-events-none opacity-40")}>',
 '              <Phone className="h-[17px] w-[17px]" strokeWidth={1.9} />',
 '            </a>',
 '          </div>'
 ].join('\n');
 route=route.slice(0,rowStart)+contactRow+'\n\n'+route.slice(rowEnd);

 // Cancellation remains available, but is moved out of the ordinary navigation HUD.
 const pickupStart=route.indexOf('function PickupNavOverlay('),pickupEnd=route.indexOf('function CircleAction(',pickupStart);
 if(pickupStart<0||pickupEnd<=pickupStart)throw Error('BHO298 pickup overlay boundary');
 let pickup=route.slice(pickupStart,pickupEnd);
 const state='  const [cancelBusy, setCancelBusy] = useState(false);';
 if(pickup.split(state).length!==2)throw Error('BHO298 cancel state anchor');
 pickup=pickup.replace(state,state+'\n  const [optionsOpen,setOptionsOpen] = useState(false);');
 const topClass='className="pointer-events-auto rounded-[22px] border border-white/70 bg-white/90 px-4 py-3 shadow-[0_12px_36px_-16px_rgba(0,0,0,0.35)] backdrop-blur-md backdrop-saturate-150 animate-in fade-in slide-in-from-top-3 duration-300"';
 if(pickup.split(topClass).length!==2)throw Error('BHO298 pickup HUD class anchor');
 pickup=pickup.replace(topClass,'className="pointer-events-auto relative rounded-[22px] border border-white/70 bg-white/90 px-4 py-3 shadow-[0_12px_36px_-16px_rgba(0,0,0,0.35)] backdrop-blur-md backdrop-saturate-150 animate-in fade-in slide-in-from-top-3 duration-300"');
 const cancelButton=[
 '            <button type="button" onClick={handleCancel} disabled={cancelBusy} aria-label="Cancelar corrida" className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-black/[0.04] text-black/60 ring-1 ring-black/10 transition hover:bg-black/[0.08] hover:text-destructive disabled:opacity-50">',
 '              <X className="h-4 w-4" strokeWidth={2} />',
 '            </button>'
 ].join('\n');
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
 if(pickup.split(cancelButton).length!==2)throw Error('BHO298 visible cancel button anchor');
 pickup=pickup.replace(cancelButton,options);
 route=route.slice(0,pickupStart)+pickup+route.slice(pickupEnd);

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

 const cssNext=css+'\n/* BHO298: remove duplicate route controls from normal navigation. */\n[data-apois-navigation-redundant-control="true"]{display:none!important;}\n/* BHO298: restrained contextual menu, only on pickup navigation. */\n#apois-driver-pickup-options{z-index:50;}\n';
 const activeTripAt=route.indexOf('function ActiveTripNavOverlay(');
 const tripEnd=route.indexOf('\n}\n',activeTripAt);
 const trip=route.slice(activeTripAt,tripEnd);
 if(trip.includes('passenger?.name')||trip.includes('passenger?.avatar_url')||trip.includes('ride.destination_name'))throw Error('BHO298 passenger identity still visible in destination HUD');
 if(!trip.includes('data-apois-contextual-passenger-contact={ride.id}')||!trip.includes('Contato')||!trip.includes('tel:'))throw Error('BHO298 contextual contact missing');
 if(!pickup.includes('Mais opções')||!pickup.includes('Cancelar corrida')||pickup.includes('aria-label="Cancelar corrida"'))throw Error('BHO298 cancellation menu contract');
 if(route.includes('Tentar rota</button>'))throw Error('BHO298 manual retry remains');
 if(!route.includes('data-apois-navigation-redundant-control="true"'))throw Error('BHO298 redundant route controls not hidden');
 return {route,css:cssNext};
}

export function applyDriverUxBho298(route,css){return patchDriverUxBho298(route,css);}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const root=realpathSync(process.argv[2]);
 if(!root.replaceAll('\\','/').endsWith('/.work/partner-motorista'))throw Error('Motorista disposable workspace only');
 const p=join(root,'src/routes/motorista.app.tsx'),c=join(root,'src/styles.css');
 for(const f of [p,c]){const st=lstatSync(f);if(!st.isFile()||st.isSymbolicLink()||st.size>4*1024*1024||!realpathSync(f).startsWith(root+'/'))throw Error('unsafe input');}
 const result=patchDriverUxBho298(readFileSync(p,'utf8'),readFileSync(c,'utf8'));
 writeFileSync(p,result.route);writeFileSync(c,result.css);
 console.log('BHO298_DRIVER_UX_AND_VEHICLE_MARKER_APPLIED_NO_EMISSION');
}
