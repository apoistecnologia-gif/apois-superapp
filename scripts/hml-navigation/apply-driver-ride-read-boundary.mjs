// Apply only to the disposable composed Motorista workspace.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,realpathSync,existsSync} from "node:fs";
import {join,dirname} from "node:path";
import {fileURLToPath} from "node:url";
export function patchDriverHistory(source){
 const once=(s,a,b)=>{assert.equal(s.split(a).length,2,"history anchor: "+a);return s.replace(a,()=>b);};
 const anchor="function DriverRidesPage() {";
 let s='import {Outlet,useRouterState} from "@tanstack/react-router";\nimport {useLayoutEffect,useRef as useHistoryRef} from "react";\nimport {DriverRideReadBoundary} from "@/lib/DriverRideReadBoundary";\nimport {createHistoryPageGate} from "@/lib/driver-ride-read-scope";\n'+source;
 s=once(s,anchor,`function DriverRidesPage() {
  // TanStack generated route tree nests $id under this route.
  // Render only the child when matched; the list must not cover the details.
  const viewingDetails=useRouterState({select:state=>state.matches.some(match=>match.routeId==="/motorista/corridas/$id")});
  if(viewingDetails)return <Outlet/>;
  return <DriverRideReadBoundary>{(owner,key)=><DriverRidesContent key={key} owner={owner}/>}</DriverRideReadBoundary>;
}
function DriverRidesContent({owner}:{owner:string}) {`);
 const query='  const [query, setQuery] = useState("");';
 s=once(s,query,query+'\n  const historyGate=useHistoryRef(createHistoryPageGate()).current;\n  const verifyHistoryOwner=async()=>{const {data,error}=await supabase.auth.getUser();if(error||data.user?.id!==owner)throw new Error("Sessão do motorista alterada");};');
 const loadAnchor='  const loadMoreRides = async () => {';
 s=once(s,loadAnchor,`  useLayoutEffect(()=>{
    historyGate.invalidate();
    setLoadingMore(false);
    return ()=>historyGate.invalidate();
  },[historyGate,filter,customFrom,customTo,retryNonce]);

`+loadAnchor);
 const a=s.indexOf(loadAnchor),b=s.indexOf("  const filtered = useMemo",a);
 assert.ok(a>=0&&b>a,"pagination block");
 let page=s.slice(a,b);
 page=once(page,'    setLoadingMore(true);','    const ticket=historyGate.start();\n    if(ticket===null)return;\n    setLoadingMore(true);');
 page=once(page,'      const profile = await loadDriverProfile();','      await verifyHistoryOwner();\n      if(!historyGate.current(ticket))return;\n      const profile = await loadDriverProfile();\n      if(!historyGate.current(ticket))return;');
 page=once(page,'      if (pageError) throw pageError;','      if(!historyGate.current(ticket))return;\n      if (pageError) throw pageError;');
 page=once(page,'      const currentProfile = await loadDriverProfile();','      const currentProfile = await loadDriverProfile();\n      if(!historyGate.current(ticket))return;');
 page=once(page,'      const enriched = page.map(r => {','      await verifyHistoryOwner();\n      if(!historyGate.current(ticket))return;\n      const enriched = page.map(r => {');
 page=once(page,'    } catch (cause) {','    } catch (cause) {\n      if(!historyGate.current(ticket))return;');
 page=once(page,'      setLoadingMore(false);','      if(historyGate.finish(ticket))setLoadingMore(false);');
 s=s.slice(0,a)+page+s.slice(b);
 // Both initial list and period summary must be bound to the authenticated owner.
 const profileAnchor='      const profile = await loadDriverProfile();';
 const occurrences=s.split(profileAnchor).length-1;
 assert.equal(occurrences,3,"expected list, pagination, and aggregate owner reads");
 let seen=0;
 s=s.replaceAll(profileAnchor,()=>{seen++;return seen===2?profileAnchor:'      await verifyHistoryOwner();\n      if(!active)return;\n'+profileAnchor;});
 s=once(s,'      if (!active) return;\n      setError(null);\n      setRides(','      await verifyHistoryOwner();\n      if (!active) return;\n      setError(null);\n      setRides(');
 const verified='      const verified = await loadDriverProfile();';
 s=once(s,verified,'      await verifyHistoryOwner();\n      if(!active)return;\n'+verified);
 return s;
}
export function patchDriverDetails(source){
 const once=(s,a,b)=>{assert.equal(s.split(a).length,2,"details anchor: "+a);return s.replace(a,()=>b);};
 let s='import {DriverRideReadBoundary} from "@/lib/DriverRideReadBoundary";\n'+source;
 s=once(s,'function RideDetailsPage() {\n  const { id } = Route.useParams();',`function RideDetailsPage() {
  const { id } = Route.useParams();
  return <DriverRideReadBoundary rideId={id}>{(owner,key,retry)=><RideDetailsContent key={key} id={id} owner={owner} retry={retry}/>}</DriverRideReadBoundary>;
}
function RideDetailsContent({id,owner,retry}:{id:string;owner:string;retry:()=>void}) {`);
 s=once(s,'      if (authError || !auth?.user) {\n        if (active) await navigate({ to: "/motorista/login", replace: true });\n        return;\n      }',`      if (!active) return;
      if (authError || !auth?.user || auth.user.id !== owner) {
        setLoadError("Não foi possível verificar sua sessão. Confira a conexão e tente novamente.");
        setLoading(false);
        return;
      }`);
 s=once(s,'      const normalizedRide = data as unknown as RideRow;\n      setRide(normalizedRide);','      const normalizedRide = data as unknown as RideRow;\n      if(normalizedRide.id!==id){setLoadError("Esta corrida não foi encontrada no seu histórico.");setLoading(false);return;}');
 s=once(s,'      if (normalizedRide.passenger_id) {','      let nextPassenger: PassengerSummary | null = null;\n      if (normalizedRide.passenger_id) {');
 s=once(s,'        if (active) setPassenger(passengerData ?? null);','        if(!active)return;\n        nextPassenger=passengerData??null;');
 s=once(s,'      if (active) {\n        setSettlement(nextSettlement);\n        setLoading(false);\n      }\n    })();',`      const {data:verified,error:verifyError}=await supabase.auth.getUser();
      if(!active)return;
      if(verifyError||verified.user?.id!==owner){
        setLoadError("Sua sessão não pôde ser confirmada. Tente novamente.");
        setLoading(false);
        return;
      }
      setRide(normalizedRide);
      setPassenger(nextPassenger);
      setSettlement(nextSettlement);
      setLoading(false);
    })().catch(()=>{
      if(!active)return;
      setLoadError("Não foi possível carregar os detalhes. Confira a conexão e tente novamente.");
      setLoading(false);
    });`);
 s=once(s,'  }, [id, navigate]);','  }, [id, owner]);');
 s=once(s,'  const navigate = useNavigate();\n','');
 // Preserve imports if other references to the hook were added by a prior overlay.
 if(!s.includes('useNavigate('))s=once(s,'createFileRoute, Link, useNavigate','createFileRoute, Link');
 s=once(s,'<Link to="/motorista/corridas">Voltar ao histórico</Link>','<Link to="/motorista/corridas">Voltar ao histórico</Link>');
 const a='<DSButton asChild className="min-h-11 w-full">';
 s=once(s,a,'<DSButton type="button" variant="outline" className="mb-2 min-h-11 w-full" onClick={retry}>Tentar novamente</DSButton>\n            '+a);
 return s;
}
if(process.argv[2]&&process.argv[1]===fileURLToPath(import.meta.url)){
 const root=realpathSync(process.argv[2]),here=dirname(fileURLToPath(import.meta.url));
 assert.ok(root.replaceAll("\\\\","/").endsWith("/.work/partner-motorista"));
 const changes=new Map();
 for(const [p,fn] of [["src/routes/motorista.corridas.tsx",patchDriverHistory],["src/routes/motorista.corridas.$id.tsx",patchDriverDetails]])changes.set(p,fn(readFileSync(join(root,p),"utf8")));
 for(const p of ["driver-ride-read-scope.ts","DriverRideReadBoundary.tsx"]){
  assert.ok(!existsSync(join(root,"src/lib",p)));
  changes.set("src/lib/"+p,readFileSync(join(here,p),"utf8"));
 }
 for(const [p,c] of changes)writeFileSync(join(root,p),c);
 console.log("APOIS_DRIVER_RIDE_READ_BOUNDARY_APPLIED");
}
