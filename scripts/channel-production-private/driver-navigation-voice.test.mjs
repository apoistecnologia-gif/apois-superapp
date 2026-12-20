// Node 24, offline. Use the actual public recipe fragments and maneuver filter,
// with synthetic status/offer wrappers and a controlled React effect clock.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {runInNewContext} from 'node:vm';
import {patchNavigationVoice} from './driver-navigation-voice.mjs';

const source=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8').replaceAll('\r\n','\n');
function fragment(script,marker){
  const row=source(script).split('\n').find(line=>line.trim().startsWith('`')&&line.includes(marker));
  assert.ok(row && row.endsWith('`,'),marker);
  return row.trim().slice(1,-2).replaceAll('\\n','\n').replaceAll('\\`','`').replaceAll('\\$','$');
}
const voiceScript='harden-motorista-voice-navigation-flow.mjs';
const accept=fragment(voiceScript,'const pickupVoice = String((active as any)')
  .replaceAll('Pagamento efetuado.','Corrida aceita.');
const start=fragment(voiceScript,'const destinationVoice');
const incoming=fragment('harden-motorista-voice-dedup.mjs','const pickupVoice = String((ride as any)');
const preview=source('hml-navigation/apply-driver-road-preview.mjs');
const section=preview.slice(preview.indexOf(" '  const spokenGuidanceRef="),preview.indexOf(" '  // Voz de navegação'"));
const offline=section.trimEnd().split('\n').map(line=>line.slice(2,-2)).join('\n')
  .replace('document.visibilityState==="visible"&&navigator.onLine','document.visibilityState==="visible"');
// The private composition replaces BHO400's three-argument call. Use the
// exact final interface while leaving the private provider out of the fixture.
const guidance=offline.replace('const cue=guidanceVoiceCue(',
    '// APOIS_BHO544_ROAD_CUE\n    const cue=guidanceVoiceCue(')
  .replace('document.visibilityState==="visible");',
    'document.visibilityState==="visible",roadFixIsCurrent(position,roadFix,Date.now())?position?.speed:null);');
const guidanceVoiceCue=runInNewContext(stripTypeScriptTypes(source('hml-navigation/driver-road-guidance.ts')
  .replace(/^export /gm,''))+'\n;guidanceVoiceCue',{}, {timeout:1000});

const input=`// APOIS_BHO964_DRIVER
function screen(active,roadGuidance){
  const activeRouteKey=active?active.id+'-'+active.status:null,previewTargetKey=activeRouteKey;
${guidance}
  const lastSpokenStatusRef = useRef<string | null>(null);
  useEffect(() => {
    if (!active) { lastSpokenStatusRef.current = null; return; }
    const key = active.id+':'+active.status;
    if (lastSpokenStatusRef.current === key) return;
    lastSpokenStatusRef.current = key;
    resetSpokenCache();
    const t = setTimeout(() => {
      if (active.status === "motorista_a_caminho") {
${accept}
      } else if (active.status === "em_viagem") {
${start}
      } else if (active.status === "finalizada") {
        void speak("Corrida finalizada.", { interrupt: true });
      }
    }, 180);
    return () => clearTimeout(t);
  }, [active?.id, active?.status]);
}
function offer(ride){
${incoming}
}`;

const fixed=patchNavigationVoice(input);
const turn={stepKey:'one',instruction:'Vire à esquerda.',distanceMeters:15};
const ride={id:'one',status:'em_viagem',origin_name:'Ponto · origem aproximada',destination_name:'Clínica · Nº informado: s/n'};
function clock({patched=true,muted=false,visible=true,external=false,fresh=true}={}){
  const events=[],slots=[],timers=new Set();let ix;
  const speeds=[];
  const hooks={document:{visibilityState:visible?'visible':'hidden'},
    position:{speed:20},roadFix:{},roadFixIsCurrent:()=>fresh,
    guidanceVoiceCue(g,phase,shown,speed){speeds.push(speed);return guidanceVoiceCue(g,phase,shown);},
    useRef:value=>slots[ix++]??={current:value},
    useEffect(fn,deps){
      const i=ix++,old=slots[i];
      if(old&&deps.every((item,j)=>item===old.deps[j]))return;
      old?.cleanup?.();slots[i]={deps,cleanup:fn()};
    },
    startRideRingtone:()=>events.push('ring'),stopRideRingtone:()=>events.push('stop'),
    setTimeout(fn,delay){assert.equal(delay,180);timers.add(fn);return fn;},
    clearTimeout:fn=>timers.delete(fn),resetSpokenCache:()=>events.push('reset'),
    speak(text,options){if(!muted&&!external)events.push({text,...options});}
  };
  const ts=(patched?fixed:input).replaceAll('import.meta.env["VITE_APOIS_DRIVER_NAVIGATION_PILOT"]',external?'"1"':'"0"');
  const app=runInNewContext(stripTypeScriptTypes(ts)+'\n;({screen,offer})',hooks,{timeout:1000});
  return {events,speeds,render(active,guide=null){ix=0;app.screen(active,guide);},
    offer(row){ix=0;app.offer(row);},close(){slots.forEach(slot=>slot.cleanup?.());},
    fire(){for(const timer of timers){timers.delete(timer);timer();}}};
}

test('a valid instruction on mount is not reset or interrupted by the transition',()=>{
  const old=clock({patched:false});old.render(ride,turn);old.fire();
  assert.equal(old.events[0].text,turn.instruction);assert.equal(old.events[1],'reset');
  assert.ok(old.events[2].text.includes(ride.destination_name));
  const c=clock();c.render(ride,turn);c.fire();c.render(ride,{...turn});
  assert.equal(c.events.length,2);assert.equal(c.events[0],'reset');
  assert.equal(c.events[1].text,turn.instruction);assert.equal(c.events[1].guidance,true);
  assert.ok(c.events[1].dedupKey.includes(turn.stepKey));
});

test('a cue arriving before the timer wins; the same cue works on a new ride',()=>{
  const c=clock();c.render(ride);c.render(ride,turn);c.fire();
  c.render({...ride,id:'another'},turn);c.fire();
  assert.deepEqual(c.events.map(e=>e.text??e),['reset',turn.instruction,'reset',turn.instruction]);
});

test('uses the final speed-aware caller; stale fixes never pass speed, and pre-BHO544 routes fail',()=>{
  for(const fresh of [true,false]){
    const c=clock({fresh});c.render(ride,turn);c.fire();
    assert.deepEqual(c.speeds,[fresh?20:null]);
    assert.equal(c.events[1].text,turn.instruction);
  }
  for(const old of [input.replace(guidance,offline),input.replace('position?.speed:null','position?.speed:20'),
    input.replace('APOIS_BHO544_ROAD_CUE','DRIFT')]){
    assert.throws(()=>patchNavigationVoice(old),/APOIS_DRIVER_VOICE_BHO544_SPEED_GUARD/);
  }
});

test('no validated turn: short operational phrases, no address or invented maneuver',()=>{
  const c=clock();c.render({...ride,status:'motorista_a_caminho'});c.fire();
  c.render(ride,{...turn,distanceMeters:181});c.fire();c.render(ride,turn);
  assert.deepEqual(c.events.map(e=>e.text??e),['reset','Corrida aceita. Siga até o embarque.','reset','Corrida iniciada.',turn.instruction]);
  assert.equal(c.events.at(-1).guidance,true);
});

test('offer keeps the ringtone, explicit stop and one voice with the same dedup key',()=>{
  const c=clock();c.offer(ride);c.offer(ride);c.close();
  assert.deepEqual(c.events,['ring',{text:'Nova corrida.',dedupKey:'one:new-offer',interrupt:true},'stop']);
  const quiet=clock({muted:true});quiet.offer(ride);quiet.close();assert.deepEqual(quiet.events,['ring','stop']);
});

test('respects visibility, existing voice owner and mute; stale timer is cancelled',()=>{
  for(const options of [{muted:true},{external:true}]){
    const c=clock(options);c.render(ride,turn);c.fire();assert.deepEqual(c.events,['reset']);
  }
  const c=clock({visible:false});c.render(ride,turn);c.render(null);c.fire();
  assert.deepEqual(c.events,['reset']);
  c.render({...ride,status:'finalizada'});c.fire();assert.equal(c.events.at(-1).text,'Corrida finalizada.');
});

test('strict, idempotent installation: partial source, changed guards and duplicates rejected',()=>{
  assert.equal(patchNavigationVoice(fixed),fixed);
  for(const bad of [input+input,input.replace(start,''),input.replace('APOIS_BHO964_DRIVER',''),
    input.replace('guidance:true','guidance:false'),fixed.replace('if (guidanceOwnsStatus.current) return;',''),
    fixed.replace('stopRideRingtone();','')])assert.throws(()=>patchNavigationVoice(bad));
});
