// Driver-only composition; no source repository or Entregador changes.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,realpathSync,existsSync} from "node:fs";
import {join,dirname} from "node:path";
import {fileURLToPath} from "node:url";
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,"driver support anchor: "+a);return s.replace(a,()=>b)};
const imports='import {DriverRideReadBoundary} from "@/lib/DriverRideReadBoundary";\nimport {useDriverFormFence} from "@/lib/useDriverFormFence";\n';
export function patchHelp(source){
 let s=imports+source;
 s=once(s,'export function HelpCenterView({ role, termsHref, privacyHref }: Props) {',`export function HelpCenterView(props: Props) {
  if(props.role!=="driver")return <HelpCenterContent {...props}/>;
  return <DriverRideReadBoundary refreshOnOnline={false}>{(owner,key)=><HelpCenterContent key={key} {...props} owner={owner}/>}</DriverRideReadBoundary>;
}
function HelpCenterContent({ role, termsHref, privacyHref, owner }: Props & {owner?:string}) {
  const fence=useDriverFormFence(owner);`);
 s=once(s,'      if (authError || !authUser) {','      if (authError || !authUser || (owner && authUser.id!==owner)) {');
 s=once(s,'    setRides(\n      (data ?? []).map','    if(owner && !(await fence.verify()))throw new Error("support_session_changed");\n    setRides(\n      (data ?? []).map');
 s=once(s,'      if (alive) setLoading(false);\n    })();','      if (alive) setLoading(false);\n    })().catch(()=>{if(alive){setRides([]);setLoadError("Não foi possível carregar o suporte. Confira sua sessão e conexão.");setLoading(false);}});');
 s=once(s,'    setSending(true);\n    try {\n      if (isDriver) {','    if(!fence.begin())return;\n    setSending(true);\n    try {\n      if (isDriver) {\n        if(!owner||authUserId!==owner||!(await fence.verify()))throw new Error("support_session_changed");');
 s=once(s,'        toast.success("Solicitação enviada ao suporte APOIS.");','        if(!fence.active()||!(await fence.verify()))return;\n        toast.success("Solicitação enviada ao suporte APOIS.");');
 s=once(s,'      toast.error("Não foi possível enviar sua solicitação agora. Tente novamente.");','      if(fence.active())toast.error("Não foi possível confirmar o envio. Confira sua sessão antes de tentar novamente.");');
 s=once(s,'      setSending(false);\n    }','      fence.end();\n      if(fence.active())setSending(false);\n    }');
 return s;
}
export function patchIncident(source){
 let s=imports+source;
 s=once(s,'export function IncidentReportSheet({ open, onClose, role, rideId }: Props) {',`export function IncidentReportSheet(props: Props) {
  if(props.role!=="driver")return <IncidentReportContent {...props}/>;
  if(!props.open)return null;
  return <DriverRideReadBoundary rideId={props.rideId??""} refreshOnOnline={false}>{(owner,key)=><IncidentReportContent key={key} {...props} owner={owner}/>}</DriverRideReadBoundary>;
}
function IncidentReportContent({ open, onClose, role, rideId, owner }: Props & {owner?:string}) {
  const fence=useDriverFormFence(owner);`);
 s=once(s,'    setSending(true);\n    setErrorMessage(null);','    if(owner && rideId && !normalizedRideId){setErrorMessage("Não foi possível identificar a corrida deste relato.");return;}\n    if(!fence.begin())return;\n    setSending(true);\n    setErrorMessage(null);');
 s=once(s,'      if (authError || !auth?.user) {','      if (authError || !auth?.user || (owner && auth.user.id!==owner)) {');
 s=once(s,'        const { error } = await supabase.from("form_submissions").insert({',`        if(normalizedRideId){
          const {data:relatedRide,error:relatedError}=await supabase.from("rides").select("id").eq("id",normalizedRideId).eq("driver_id",driver.id).maybeSingle();
          if(relatedError||relatedRide?.id!==normalizedRideId)throw new Error("incident_ride_not_owned");
        }
        if(!owner||!(await fence.verify()))throw new Error("incident_session_changed");
        const { error } = await supabase.from("form_submissions").insert({`);
 s=once(s,'        toast.success("Relato registrado. Nossa equipe vai analisar.");','        if(!fence.active()||!(await fence.verify()))return;\n        toast.success("Relato registrado. Nossa equipe vai analisar.");');
 s=once(s,'      setErrorMessage("Não foi possível registrar o relato agora. Verifique sua conexão e tente novamente.");','      if(fence.active())setErrorMessage("Não foi possível confirmar o registro. Confira sua sessão e a corrida relacionada antes de tentar novamente.");');
 s=once(s,'      setSending(false);\n    }','      fence.end();\n      if(fence.active())setSending(false);\n    }');
 return s;
}
if(process.argv[2]&&process.argv[1]===fileURLToPath(import.meta.url)){
 const root=realpathSync(process.argv[2]),here=dirname(fileURLToPath(import.meta.url));
 assert.ok(root.replaceAll("\\\\","/").endsWith("/.work/partner-motorista"));
 const changes=new Map();
 for(const [p,fn] of [["src/components/support/HelpCenterView.tsx",patchHelp],["src/components/safety/IncidentReportSheet.tsx",patchIncident]])changes.set(p,fn(readFileSync(join(root,p),"utf8")));
 const f="useDriverFormFence.ts";
 assert.ok(!existsSync(join(root,"src/lib",f)));changes.set("src/lib/"+f,readFileSync(join(here,f),"utf8"));
 for(const [p,c] of changes)writeFileSync(join(root,p),c);
 console.log("APOIS_DRIVER_SUPPORT_AND_INCIDENT_OWNER_FENCE_APPLIED");
}
