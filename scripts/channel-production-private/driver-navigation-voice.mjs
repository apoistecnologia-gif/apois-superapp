// Final disposable Motorista composition. Leave the guarded TTS engine, native
// handoff, GPS confidence checks and ringtone lifecycle in their original owners.
import assert from 'node:assert/strict';
import {lstatSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {basename,dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const guideStart='  const spokenGuidanceRef=useRef<{phase:string;keys:Set<string>}|null>(null);';
const guideEnd='  },[activeRouteKey,active?.status,roadGuidance,previewTargetKey]);';
const statusStart='  const lastSpokenStatusRef = useRef<string | null>(null);';
const statusEnd='    return () => clearTimeout(t);\n  }, [active?.id, active?.status]);';
// BHO908 installs the speed-aware BHO544 caller AFTER the offline BHO400 pass.
// This is an invariant of the generated route. Never replace its GPS/voice guard.
const roadCue='// APOIS_BHO544_ROAD_CUE\n    const cue=guidanceVoiceCue(roadGuidance,previewTargetKey,'+
  'document.visibilityState==="visible",roadFixIsCurrent(position,roadFix,Date.now())?position?.speed:null);';
const cue='keys.add(cue.key);void speak(cue.text,{dedupKey:cue.key,guidance:true});';
const ready='    guidanceOwnsStatus.current=true;\n    '+cue;
const marker='  const guidanceOwnsStatus=useRef(false);';

// These three announcements are operational, not navigation. Do not put a
// display address, entrance metadata or free-text instructions in the TTS queue.
const changes=[
  ['    const pickupVoice = String((ride as any).pickup_short_label || (ride as any).pickup_label || ride.origin_name || "").trim();\n'+
   '    const offerVoice = pickupVoice\n'+
   '      ? `Nova corrida. Embarque em ${pickupVoice}. Verifique os detalhes para aceitar.`\n'+
   '      : "Nova corrida. Verifique os detalhes para aceitar.";',
   '    const offerVoice = "Nova corrida.";'],
  ['        const pickupVoice = String((active as any).pickup_short_label || (active as any).pickup_label || active.origin_name || "").trim();\n'+
   '        void speak(\n'+
   '          pickupVoice\n'+
   '            ? `Corrida aceita. Siga até o embarque em ${pickupVoice}.`\n'+
   '            : "Corrida aceita. Siga até o embarque.",\n'+
   '          { interrupt: true },\n'+
   '        );',
   '        void speak("Corrida aceita. Siga até o embarque.", { interrupt: true });'],
  ['        const destinationVoice = String(active.destination_name || "destino").trim();\n'+
   '        void speak(`Corrida iniciada. Siga a rota até ${destinationVoice}.`, { interrupt: true });',
   '        void speak("Corrida iniciada.", { interrupt: true });'],
];

function offset(source,token,code='STRUCTURE') {
  const i=source.indexOf(token);
  assert.ok(i>=0 && i===source.lastIndexOf(token),'APOIS_DRIVER_VOICE_'+code);
  return i;
}

export function patchNavigationVoice(route) {
  const applied=route.includes(marker);
  for(const [i,token] of ['APOIS_BHO964_DRIVER','startRideRingtone();','stopRideRingtone();',
    'void speak(offerVoice, { dedupKey: `${ride.id}:new-offer`, interrupt: true });',
    'const cue=guidanceVoiceCue(',
    'if(keys.has(cue.key)||keys.size>=2000)return;',cue].entries())offset(route,token,'CONTRACT_'+i);
  for(const [i,[before,after]] of changes.entries()){
    offset(route,applied?after:before,'ANNOUNCEMENT_'+i);
    if(!applied)route=route.replace(before,()=>after);
  }
  assert.ok(!/\b(?:pickupVoice|destinationVoice)\b/.test(route),'driver voice: unreviewed announcement');
  const a=offset(route,guideStart,'GUIDE_START'),b=offset(route,guideEnd,'GUIDE_END')+guideEnd.length;
  const c=offset(route,statusStart,'STATUS_START'),d=offset(route,statusEnd,'STATUS_END')+statusEnd.length;
  assert.ok(a<b && b-a<2200 && c<d && d-c<3000 && (applied?d<a:b<c),'driver voice: effect order');
  const guide=route.slice(a,b),status=route.slice(c,d);
  offset(guide,roadCue,'BHO544_SPEED_GUARD');
  const reset='    resetSpokenCache();',timer='    const t = setTimeout(() => {';
  const resetPhase='    guidanceOwnsStatus.current=false;\n'+reset;
  const skip=timer+'\n      if (guidanceOwnsStatus.current) return;';
  assert.ok(offset(status,reset)<offset(status,timer) && status.includes('    }, 180);'));
  assert.ok(guide.includes('if(!cue)return;') && guide.includes('VITE_APOIS_DRIVER_NAVIGATION_PILOT'));
  if(applied){
    offset(guide,ready);offset(status,resetPhase);offset(status,skip);
    return route;
  }
  // React runs effects in declaration order. Clear the OLD phase before the
  // first maneuver of the new one. If a valid maneuver arrives before the
  // original status timer fires, the timer cannot interrupt it. Never flush a
  // safety prompt or manufacture a maneuver just to announce a transition.
  const statusFirst=status.replace(reset,resetPhase).replace(timer,skip);
  const guided=guide.replace('    '+cue,ready);
  offset(guided,ready);
  return route.slice(0,a)+marker+route.slice(b,c)+statusFirst+'\n'+guided+route.slice(d);
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  assert.equal(process.argv.length,3);
  const root=realpathSync(process.argv[2]);
  assert.ok(basename(root)==='partner-motorista' && basename(dirname(root))==='.work');
  const path=join(root,'src','routes','motorista.app.tsx'),stat=lstatSync(path);
  assert.ok(stat.isFile() && stat.nlink===1 && stat.size<4*1024*1024 && realpathSync(path)===path);
  try {
    const input=readFileSync(path,'utf8'),out=patchNavigationVoice(input);
    if(out!==input)writeFileSync(path,out,'utf8');
    console.log('APOIS_DRIVER_GUIDANCE_PRIORITY_OK');
  } catch(error) {
    // Only stdout is visible in the private recipe. Report a stable code,
    // never an exception, path, source fragment or driver's data.
    const label=error?.message;
    console.log(/^APOIS_DRIVER_VOICE_[A-Z0-9_]{1,40}$/.test(label)?label:'APOIS_DRIVER_VOICE_REJECTED');
    process.exitCode=1;
  }
}
