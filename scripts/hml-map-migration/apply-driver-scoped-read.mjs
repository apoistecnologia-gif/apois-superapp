import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
const root=process.argv[2];assert.ok(root);
const base=path.dirname(fileURLToPath(import.meta.url)),file=p=>path.join(root,"src",p);
const changes=new Map();
function once(s,a,b){assert.equal(s.split(a).length,2,"anchor drift: "+a);return s.replace(a,b);}
function edit(p,fn){const s=fs.readFileSync(file(p),"utf8"),r=fn(s);assert.notEqual(s,r);changes.set(p,r);}
for(const p of ["hml-driver-read-contract.ts","hml-driver-read.ts"]){assert.ok(!fs.existsSync(file("lib/"+p)));changes.set("lib/"+p,fs.readFileSync(path.join(base,p),"utf8"));}
edit("lib/driverProfile.ts",s=>{
 s=once(s,'import { supabase } from "@/integrations/supabase/client";','import { supabase } from "@/integrations/supabase/client";\nimport { readDriverProfile } from "./hml-driver-read";');
 s=once(s,"  documents_status:","  hml_profile_partial?: boolean;\n  hml_test_presence_authorized?: boolean;\n  documents_status:");
 const start=s.indexOf('  const { data, error } = await (supabase as any).rpc("driver_get_profile");'),end=s.indexOf("\n}\n\nexport function driverProfileCompletionIssues",start);
 assert.ok(start>=0&&end>start);
 s=s.slice(0,start)+`  try {
    const p=await readDriverProfile(sessionData.session.user.id);
    const profile:DriverProfileRow={
      id:p.id,user_id:p.user_id,category:p.category,approval_status:p.approval_status,subscription_status:p.subscription_status,
      current_lat:p.current_lat,current_lng:p.current_lng,current_heading:p.current_heading,current_speed:p.current_speed,last_location_at:p.last_location_at,
      hml_profile_partial:true,hml_test_presence_authorized:p.hml_test_presence_authorized,
      name:null,email:null,phone:null,motivo_reprovacao:null,photo_url:null,selfie_url:null,cnh_url:null,cnh_back_url:null,vehicle_document_url:null,vehicle_photo_url:null,documents_status:null
    };
    return {ok:true,profile};
  } catch { return {ok:false,reason:"error",message:"Perfil de homologação indisponível."}; }`+s.slice(end);
 s=once(s,"  const missingPhoto = !p.photo_url && !p.selfie_url;","  // A reduced profile is not evidence of KYC completion or missing documents.\n  if(p.hml_profile_partial)return {complete:false,missingPhoto:false,missingDocs:false,message:\"Dados documentais ainda indisponíveis na homologação. Tente novamente.\"};\n  const missingPhoto = !p.photo_url && !p.selfie_url;");
 return s;
});
edit("components/DriverActiveRideRecovery.tsx",s=>{
 s=once(s,'import { supabase } from "@/integrations/supabase/client";','import { supabase } from "@/integrations/supabase/client";\nimport { readDriverProfile, readDriverActiveRide } from "@/lib/hml-driver-read";');
 s=once(s,'const ACTIVE_STATUSES = ["motorista_a_caminho", "motorista_chegou", "em_viagem"] as const;\n',"");
 s=once(s,"  const [driverId, setDriverId] = useState<string | null>(null);\n","");
 const start=s.indexOf("    const load = async () => {"),end=s.indexOf("\n  useEffect(() => {\n    // APOIS_QA239",start);
 assert.ok(start>=0&&end>start);
 s=s.slice(0,start)+`    let busy=false;
    const load = async () => {
      if(!alive||busy)return;busy=true;
      try{
        const {data,error}=await supabase.auth.getSession();
        const subject=data.session?.user.id;
        if(error||!subject)throw Error("session_unavailable");
        const profile=await readDriverProfile(subject);
        const nextRide=await readDriverActiveRide(subject,profile.id);
        const confirmed=await supabase.auth.getSession();
        if(!alive||confirmed.error||confirmed.data.session?.user.id!==subject)return;
        setPosition(usablePoint(profile.current_lat,profile.current_lng,profile.last_location_at));
        setRide(nextRide);
      }catch{if(alive){setRide(null);setPosition(null);}}
      finally{busy=false;}
    };
    void load();
    const poll=window.setInterval(()=>void load(),20_000);
    const onVisible=()=>{if(document.visibilityState==="visible")void load();};
    document.addEventListener("visibilitychange",onVisible);
    return()=>{alive=false;window.clearInterval(poll);document.removeEventListener("visibilitychange",onVisible);clearLines();};
  }, []);
`+s.slice(end);
 // null coordinates must not become zero through Number(null).
 s=once(s,"  const parsedLat = Number(lat);","  if(lat===null||lng===null||lat===undefined||lng===undefined)return null;\n  const parsedLat = Number(lat);");
 return s;
});
for(const [p,c] of changes)fs.writeFileSync(file(p),c);
console.log("DRIVER_OFFICIAL_SCOPED_PROFILE_AND_RECOVERY_APPLIED_SOURCE_QA_ONLY");
