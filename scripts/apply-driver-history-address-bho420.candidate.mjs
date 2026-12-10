import {readFileSync,writeFileSync,realpathSync,lstatSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
export function patchHistory(s){
 const assert=(v,k)=>{if(!v)throw Error("BHO420_HISTORY_"+k)};
 const once=(a,b,k)=>{assert(s.split(a).length===2,k);s=s.replace(a,()=>b)};
 assert(!s.includes("APOIS_BHO420_HISTORY_ADDRESS"),"ALREADY");
 assert(s.includes("verifyHistoryOwner")&&s.includes("historyGate"),"OWNER_SCOPE");
 once("  origin_name: string;","  origin_name: string;\n  pickup_label?: string | null;\n  pickup_short_label?: string | null;","TYPE");
 const select="passenger_id,origin_name,destination_name,final_price";
 assert(s.split(select).length===3,"LIST_AND_CURSOR");
 s=s.replaceAll(select,"passenger_id,origin_name,pickup_label,pickup_short_label,destination_name,final_price");
 once('ride.origin_name?.trim() || "Origem não informada"','bho420PickupLabel(ride)',"DISPLAY");
 once('${r.origin_name ?? ""} ${r.destination_name ?? ""}','${bho420PickupLabel(r)} ${r.origin_name ?? ""} ${r.destination_name ?? ""}',"SEARCH");
 return '// APOIS_BHO420_HISTORY_ADDRESS — existing owned ride fields, no new request or geocoding.\n'+s.replace("function RideCard(", 'function bho420PickupLabel(ride: Pick<RideRow,"pickup_label"|"pickup_short_label"|"origin_name">):string {\n  const labels=[ride.pickup_label,ride.pickup_short_label,ride.origin_name];\n  return labels.find(value=>typeof value==="string"&&value.trim()&&!/^(?:local de embarque|origem n[aã]o informada|endere[cç]o n[aã]o identificado|local n[aã]o identificado|n[aã]o identificado|embarque)$/i.test(value.trim()))?.trim() || "Origem não informada";\n}\n\nfunction RideCard(');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const root=realpathSync(process.argv[2]);
 if(!root.replaceAll('\\','/').endsWith('/.work/partner-motorista'))throw Error('BHO420_WORKSPACE_REJECTED');
 const p=join(root,'src/routes/motorista.corridas.tsx'),st=lstatSync(p);
 if(!st.isFile()||st.isSymbolicLink()||!realpathSync(p).startsWith(root+'/')||st.size>4*1024*1024)throw Error('BHO420_INPUT_REJECTED');
 let result;try{result=patchHistory(readFileSync(p,'utf8'));}catch(e){console.error(e instanceof Error&&/^BHO420_HISTORY_[A-Z_]+$/.test(e.message)?e.message:'BHO420_HISTORY_UNKNOWN');process.exit(1);}
 writeFileSync(p,result);console.log('BHO420_HISTORY_ADDRESS_APPLIED_NO_APK');
}
