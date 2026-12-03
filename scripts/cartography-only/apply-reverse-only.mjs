// Regional reverse provider; preserve the original native recovery and UI.
import {readFileSync,writeFileSync,existsSync,realpathSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=realpathSync(process.argv[2]),here=dirname(fileURLToPath(import.meta.url)),old=resolve(here,'../hml-map-migration');
assert.ok(root.replaceAll('\\','/').endsWith('/.work/corridas'));
const f=p=>resolve(root,p),read=p=>readFileSync(f(p),'utf8'),hash=p=>createHash('sha256').update(readFileSync(f(p))).digest('hex');
const service='src/services/geocoding/geocoding-service.ts',hook='src/hooks/use-pickup-address.tsx',legacy='src/lib/geocoding.ts',client='src/lib/hml-regional-reverse-client.ts';
for(const [p,d] of [[service,'1a58b253b966730ad2f2da28d166f2c8929ea84a802ff897d7d2a1342c9bc173'],[hook,'90a6e756269724a8cd611a96b37df714c27e14aa366ab7ace0334519af7978f3'],[legacy,'6a0b0af21ec64155e48a3a49921eff4446fe38580b1b9edb53ebd99da04e9330']])assert.equal(hash(p),d,'original reverse source drift '+p);
assert.ok(!existsSync(f(client)));
function one(s,a,b){assert.equal(s.split(a).length,2,'reverse anchor drift '+a);return s.replace(a,b);}
let c=readFileSync(resolve(old,'hml-regional-reverse-client.ts'),'utf8');
c=one(c,'export const ORIGIN="https://apois-mobile-hml-apoistecnologia-dev.apps.rm3.7wse.p1.openshiftapps.com";','import {MAPS_ORIGIN,isOriginalSession} from "./cartography-session";\nexport const ORIGIN=MAPS_ORIGIN;');
c=one(c,'s is Session=>!!s&&typeof s.user?.id','s is Session=>!!s&&isOriginalSession(s)&&typeof s.user?.id');
c=one(c,'timeoutMs=6500','timeoutMs=8500');
let g=readFileSync(resolve(old,'regional-geocoding-service.ts'),'utf8');
g=one(g,'import {createReverseClient} from "@/lib/hml-regional-reverse-client";','import {createReverseClient} from "@/lib/hml-regional-reverse-client";\nimport {MAPS_ORIGIN,isOriginalSession} from "@/lib/cartography-session";');
g=one(g,'origin:import.meta.env["VITE_SUPABASE_URL"]??"",session:async()=>{const {data,error}=await supabase.auth.getSession();return error?null:data.session;}','origin:MAPS_ORIGIN,session:async()=>{const {data,error}=await supabase.auth.getSession();return error||!isOriginalSession(data.session)?null:data.session;}');
g=one(g,'origin:MAPS_ORIGIN,session:','origin:MAPS_ORIGIN,version:3,session:');
let h=read(hook);
h=one(h,'import { supabase } from "@/integrations/supabase/client";','import { geocodingService } from "@/services/geocoding/geocoding-service";');
// Retain original GPS jitter, timeout, native geocoder fallback, manual retry and stale label handling.
// Adapt the provider to the pre-existing presentation shape; never claim rooftop precision.
const begin='      const reverseRequest = supabase.functions.invoke(';
const i=h.indexOf(begin),j=h.indexOf('      );',i);
assert.ok(i>=0&&j>i&&h.indexOf(begin,i+1)<0);
const request=h.slice(i,j+'      );'.length);
assert.ok(request.includes('"google-maps-address"')&&request.includes('location.latitude')&&request.includes('location.longitude'));
h=h.slice(0,i)+`      const reverseRequest = geocodingService.resolvePickupAddress({lat:location.latitude,lng:location.longitude})
        .then(resolved=>({data:{results:[{formatted_address:resolved.address||resolved.label,address_components:[]}]},error:null}));
`+h.slice(j+'      );'.length);
// Do not mask ambiguous own-map references or authorization errors with OS results.
h=one(h,'import { geocodingService } from "@/services/geocoding/geocoding-service";','import { geocodingService } from "@/services/geocoding/geocoding-service";\nimport {allowNativeReverseFallback} from "@/lib/hml-regional-reverse-client";');
h=one(h,'      let nativeRecovered = false;','      if (err instanceof Error && err.message === "geocode_empty_result") { addressKnownRef.current = false; setAddress(null); setPickupLabel(null); setPickupShortLabel(null); }\n      let nativeRecovered = false;');
h=one(h,'if (Capacitor.isNativePlatform() && location &&','if (allowNativeReverseFallback(import.meta.env["VITE_APOIS_ANDROID_GEOCODER_FALLBACK"],err) && Capacitor.isNativePlatform() && location &&');
h=one(h,'setAddress(verifiedAddress);','setAddress(verifiedAddress + " (Android · referência externa aproximada)");');
h=one(h,'setPickupLabel(verifiedAddress);','setPickupLabel(verifiedAddress + " (Android · referência externa aproximada)");');
h=one(h,'setPickupShortLabel(shortLabel);','setPickupShortLabel(shortLabel + " (Android · aproximado)");');
for(const mark of ['APOIS_NATIVE_GEOCODER_RECOVERY_V1','APOIS_PASSENGER_QA215_PICKUP_BACKOFF_V1','geocodeBusyRef.current = false;','runningCell.current = false;','apoisNativeGeocoder.reverse('])assert.ok(h.includes(mark),mark);
// This exact 3057 baseline has the native fallback, not the optional later fast race.
// Preserve any existing race marker only if it was present, without adding a new lookup.
for(const mark of ['APOIS_NATIVE_GEOCODER_FAST_RACE_V1','nativeLookup,'])assert.equal(h.includes(mark),read(hook).includes(mark),mark);
assert.ok(!h.includes('supabase.functions.invoke')&&!h.includes('"google-maps-address"'));
const l=readFileSync(resolve(old,'regional-legacy-geocoding.ts'),'utf8');
for(const [p,content] of [[client,c],[service,g],[hook,h],[legacy,l]])writeFileSync(f(p),content);
console.log('CARTOGRAPHY_REVERSE_PROVIDER_APPLIED_NATIVE_RECOVERY_PRESERVED');
