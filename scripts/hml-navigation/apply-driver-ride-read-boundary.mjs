// Apply only to the disposable composed Motorista workspace.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,realpathSync,existsSync} from "node:fs";
import {join,dirname} from "node:path";
import {fileURLToPath} from "node:url";
export function patchDriverHistory(source){
 const anchor="function DriverRidesPage() {";
 assert.equal(source.split(anchor).length,2,"history component anchor");
 assert.ok(source.includes("const profile = await loadDriverProfile();"),"history owner anchor");
 return 'import {DriverRideReadBoundary} from "@/lib/DriverRideReadBoundary";\n'+source.replace(anchor,()=>`function DriverRidesPage() {
  return <DriverRideReadBoundary>{(owner,key)=><DriverRidesContent key={key} owner={owner}/>}</DriverRideReadBoundary>;
}
function DriverRidesContent({owner}:{owner:string}) {
`).replace("const profile = await loadDriverProfile();","const {data:initialAuth,error:initialAuthError}=await supabase.auth.getUser();\n      if(initialAuthError||initialAuth.user?.id!==owner)throw new Error(\"Sessão do motorista alterada\");\n      const profile = await loadDriverProfile();");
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
