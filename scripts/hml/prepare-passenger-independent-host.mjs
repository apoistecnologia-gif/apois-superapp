// Compile-only HML integration into restored Passenger; no live endpoint or flag activation.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,realpathSync,mkdirSync,copyFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
const root=realpathSync(process.argv[2]),lab=realpathSync(process.argv[3]),assetRoot=realpathSync(process.argv[4]);
assert.equal(root,join(realpathSync(process.cwd()),'.work/corridas'));
assert.equal(assetRoot,join(realpathSync(process.env.RUNNER_TEMP),'apois-vale-assets/apois-regional'));
const ui=join(lab,'labs/apois-navigation/passenger-provenance-snapshot/experimental/apois-navigation/ui');
const dir=join(root,'src/services/navigation/apois-hml');
const sha=b=>createHash('sha256').update(b).digest('hex');
const manifest=readFileSync(join(assetRoot,'manifest.json'));
assert.equal(sha(manifest),'367c0104a8a5de7f11bdf2c965eb91a73e1cf21b5a3809f78f53e7170b7cdebb');
const m=JSON.parse(manifest);
assert.equal(m.region,'vale-pe-ba');
assert.equal(m.pack_id,'8b27746f727f258c8180c0d3a1c917c62f14a94c083025767eef4ec7682dba40');
assert.equal(m.extract_sha256,'c50dd021ab11518b230c191bc9fa85f683c9b82810f605476532c16172f55238');
const target=join(root,'public/apois-regional');
mkdirSync(target,{recursive:true});
for(const row of m.files){
 assert.match(row.path,/^(vale\.pmtiles|style\.json|OSM-NOTICE\.txt|LICENSE-Open-Sans\.txt|glyphs\/Open Sans Regular\/\d+-\d+\.pbf)$/);
 const bytes=readFileSync(join(assetRoot,row.path));
 assert.equal(bytes.length,row.bytes);assert.equal(sha(bytes),row.sha256);
 const out=join(target,row.path);mkdirSync(join(out,'..'),{recursive:true});writeFileSync(out,bytes,{flag:'wx'});
}
writeFileSync(join(target,'manifest.json'),manifest,{flag:'wx'});
for(const name of ['durable-passenger-view.mjs','durable-passenger-view.d.mts','approved-map-provider.mjs','approved-map-provider.d.mts','local-map.mjs','passenger-panel-view.mjs','passenger-panel.mjs','passenger-flow.mjs','map-selection.mjs','search.mjs','request-review.mjs','durable-ride-host.mjs'])copyFileSync(join(ui,name),join(dir,name));
// Keep the provenance snapshot untouched; relocate only the generated copy.
const selectionSource=join(lab,'labs/apois-navigation/passenger-provenance-snapshot/src/services/navigation/independent-selection.ts');
copyFileSync(selectionSource,join(dir,'independent-selection.ts'));
const flow=join(dir,'passenger-flow.mjs');
const originalFlow=readFileSync(flow,'utf8');
const originalImport="'../../../src/services/navigation/independent-selection.ts'";
assert.equal(originalFlow.split(originalImport).length,2,'independent selection import drift');
writeFileSync(flow,originalFlow.replace(originalImport,"'./independent-selection.ts'"));
writeFileSync(join(dir,'independent-host.tsx'),`import {useCallback,useEffect,useRef,useState} from "react";
import {useNavigate} from "@tanstack/react-router";
import {supabase} from "@/integrations/supabase/client";
import {useAuth} from "@/hooks/use-auth";
import {PILOT_INSTALLED} from "./legacy-create";
import {mountDurablePassengerHost} from "./durable-passenger-view.mjs";
import {prepareApprovedPilotMap,type PilotMapPolicy} from "./approved-map-provider.mjs";
const policy:PilotMapPolicy=${JSON.stringify({packId:m.pack_id,manifestSha256:sha(manifest),mapExtractHash:m.extract_sha256,catalog:{version:1,extractHash:m.extract_sha256}})};
const validId=(value:string)=>/^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value);
type Props={Original:()=>React.ReactNode};
export function IndependentPassengerHost({Original}:Props){
  // Default: identical original route; no auth, storage, map or pilot requests.
  return PILOT_INSTALLED?<PilotEntry Original={Original}/>:<Original/>;
}
function PilotEntry({Original}:Props){
 const {user}=useAuth();
 if(!user||!validId(user.id))return <Original/>;
 return <AccountPilotEntry key={user.id} account={user.id} Original={Original}/>;
}
function AccountPilotEntry({Original,account}:Props&{account:string}){
 const [opened,setOpened]=useState(false);
 const onReturn=useCallback(()=>setOpened(false),[]);
 return opened?<PilotSurface account={account} onReturn={onReturn}/>:<>
  <Original/>
  <button type="button" className="fixed bottom-[calc(env(safe-area-inset-bottom)+90px)] right-4 z-[70] rounded-xl bg-white px-3 py-2 font-bold text-[#C9141B] shadow" onClick={()=>setOpened(true)}>Mapa APOIS • piloto</button>
 </>;
}
function PilotSurface({account,onReturn}:{account:string;onReturn:()=>void}){
 const navigate=useNavigate(),mapRoot=useRef<HTMLDivElement>(null),hostRoot=useRef<HTMLDivElement>(null);
 const [notice,setNotice]=useState("Verificando mapa e corrida atual…"),[retry,setRetry]=useState(0);
 useEffect(()=>{
  const map=mapRoot.current,root=hostRoot.current;if(!map||!root)return;
  const ctrl=new AbortController();let closeMap:(()=>void)|undefined,closeHost:(()=>void)|undefined,alive=true;
  map.hidden=true;setNotice("Verificando mapa e corrida atual…");
  const dispose=()=>{
   ctrl.abort();
   const host=closeHost,localMap=closeMap;closeHost=undefined;closeMap=undefined;
   try{host?.();}finally{try{localMap?.();}finally{map.hidden=true;}}
  };
  let prior:string|null|undefined;
  const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
   const token=session?.access_token??null;
   if(event==="SIGNED_OUT"||session?.user.id!==account||(prior!==undefined&&prior!==token)){
    dispose();if(alive)setNotice("Sessão alterada. Confira sua conta e toque em Reverificar.");
   }
   prior=token;
  });
  async function start(){
   try{
    const [lib,archive]=await Promise.all([import("maplibre-gl"),import("pmtiles"),import("maplibre-gl/dist/maplibre-gl.css")]);
    if(!alive||ctrl.signal.aborted||!map||!root)return;
    const invoke=(name:string,options:Parameters<typeof supabase.functions.invoke>[1])=>supabase.functions.invoke(name,options);
    const prepared=await prepareApprovedPilotMap(map,{enabled:true,account,auth:supabase.auth,invoke,maplibre:lib.default,PMTiles:archive.PMTiles,base:new URL("apois-regional/",document.baseURI).href,origin:location.origin,policy,signal:ctrl.signal});
    if(!alive||ctrl.signal.aborted){prepared?.dispose();return;}
    closeMap=prepared?.dispose;
    map.hidden=!prepared;
    const host=await mountDurablePassengerHost(root,{enabled:true,account,auth:supabase.auth,invoke,map:prepared?.map,catalog:prepared?.catalog,allowSelection:!!prepared,signal:ctrl.signal,
      onReturn:()=>{if(alive&&!ctrl.signal.aborted){dispose();onReturn();}},
      onTrack:(id)=>{if(alive&&!ctrl.signal.aborted&&validId(id)){dispose();void navigate({to:"/corrida/$rideId",params:{rideId:id}});}}});
    if(!alive||ctrl.signal.aborted){host?.dispose();return;}
    closeHost=host?.dispose;setNotice(host?(prepared?"Mapa regional verificado.":"Recuperação de solicitação; mapa indisponível."):"Não foi possível preparar o piloto.");
   }catch{if(alive&&!ctrl.signal.aborted){dispose();setNotice("Não foi possível verificar o mapa ou a solicitação. Confira sua conexão.");}}
  }
  void start();
  return ()=>{alive=false;subscription.unsubscribe();dispose();};
 },[account,retry,navigate,onReturn]);
 return <section className="fixed inset-0 z-[100] flex flex-col overflow-y-auto bg-white px-4 pb-6 pt-[calc(env(safe-area-inset-top)+12px)] text-[#111827]">
  <h1 className="text-xl font-black">Navegação APOIS • homologação</h1>
  <p role="status" className="py-2 text-sm">{notice}</p>
  <div ref={mapRoot} style={{height:280,minHeight:280}}/>
  <div ref={hostRoot} className="space-y-3 [&_button]:min-h-12 [&_button]:rounded-xl [&_button]:border [&_button]:p-3 [&_input]:border [&_input]:p-2"/>
  <button type="button" className="mt-4 rounded-xl border p-3" onClick={()=>setRetry(n=>n+1)}>Reverificar</button>
 </section>;
}
`,{flag:'wx'});
const route=join(root,'src/routes/_authenticated.inicio.tsx');
let s=readFileSync(route,'utf8');
assert.equal(s.split('component: InicioPage,').length,2);
s='import {IndependentPassengerHost} from "@/services/navigation/apois-hml/independent-host";\n'+s.replace('component: InicioPage,','component: InicioWithPilot,')+'\nfunction InicioWithPilot(){return <IndependentPassengerHost Original={InicioPage}/>;}\n';
writeFileSync(route,s);
console.log('APOIS_PASSENGER_INDEPENDENT_HOST_STAGED_INACTIVE_ORIGINAL_TRACKER');
