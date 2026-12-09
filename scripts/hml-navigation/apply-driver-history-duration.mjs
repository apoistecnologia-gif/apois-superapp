// Only the generated official driver workspace; preserve financial and ride authority.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,realpathSync,existsSync} from "node:fs";
import {resolve,dirname} from "node:path";
import {fileURLToPath} from "node:url";
const root=realpathSync(process.argv[2]),here=dirname(fileURLToPath(import.meta.url));
assert.ok(root.replaceAll("\\","/").endsWith("/.work/partner-motorista"));
const read=p=>readFileSync(resolve(root,p),"utf8");
const changes=new Map();
const once=(s,a,b)=>{
 const count=s.split(a).length-1;
 if(count!==1){
  let label="UNKNOWN";
  if(a.includes("<Caption>"))label="HISTORY_LIST_DURATION";
  else if(a.includes('label="Tempo"'))label="DETAILS_LABEL";
  else if(a.includes("ride.duration_min"))label="DETAILS_FORECAST";
  else if(a.includes('Mini label="Valor da corrida"'))label="DETAILS_RECORDED_INTERVAL";
  else if(a.includes("Linha do tempo"))label="DETAILS_TIMELINE";
  else if(a.includes('Row label="Duração"'))label="RECEIPT_DIALOG";
  else if(a.includes("metric(ride.duration_min"))label="DRIVER_RECEIPT";
  else if(a.includes("r.durationMin"))label="RIDE_RECEIPT";
  console.log("BHO302_HISTORY_DURATION_ANCHOR_FAIL="+label+"_COUNT_"+count);
  throw new Error("BHO302_HISTORY_DURATION_PATCH_ABORTED");
 }
 return s.replace(a,()=>b);
};
const edit=(p,fn)=>{console.log("BHO302_HISTORY_DURATION_FILE_BEGIN="+p);const original=read(p),next=fn(original);assert.notEqual(next,original);changes.set(p,next);console.log("BHO302_HISTORY_DURATION_FILE_OK="+p);};
edit("src/routes/motorista.corridas.tsx",s=>once(s,'<Caption>{Math.round(duration)} min</Caption>','<Caption>Trajeto previsto: {Math.round(duration)} min</Caption>'));
edit("src/routes/motorista.corridas.$id.tsx",s=>{
 s='import {formatForecast,recordedInterval,formatRecordedInterval,intervalNeedsCaution} from "@/lib/driver-history-duration";\n'+s;
 s=once(s,'label="Tempo"','label="Tempo previsto"');
 s=once(s,'ride.duration_min != null ? `${Math.round(Number(ride.duration_min))} min` : "—"','formatForecast(ride.duration_min)');
 s=once(s,'<Mini label="Valor da corrida" value={brl(rideValue)} highlight />','<Mini label="Intervalo registrado" value={formatRecordedInterval(recordedInterval(ride.status,ride.started_at,ride.completed_at))} />\n                <Mini label="Valor da corrida" value={brl(rideValue)} highlight />');
 s=once(s,'<h3 className="mb-2 break-words text-xs font-semibold uppercase text-muted-foreground">\n                  Linha do tempo','{ride.status === "finalizada" && <p className="mb-2 break-words text-xs text-muted-foreground">O intervalo registrado usa os horários de início e finalização; não é medição por GPS.{intervalNeedsCaution(recordedInterval(ride.status,ride.started_at,ride.completed_at),ride.duration_min) ? " Duração efetiva não confirmada." : ""}</p>}\n                <h3 className="mb-2 break-words text-xs font-semibold uppercase text-muted-foreground">\n                  Linha do tempo');
 return s;
});
edit("src/components/rides/RideReceiptDialog.tsx",s=>once(s,'<Row label="Duração">','<Row label="Tempo previsto">'));
edit("src/lib/driverReceipt.ts",s=>once(s,'["Duração", metric(ride.duration_min, 0, "min")]','["Tempo previsto", metric(ride.duration_min, 0, "min")]'));
edit("src/lib/rideReceipt.ts",s=>once(s,'`Duração: ${Math.round(Number(r.durationMin))} min`','`Tempo previsto: ${Math.round(Number(r.durationMin))} min`'));
const helper="src/lib/driver-history-duration.ts";
if(existsSync(resolve(root,helper))){console.log("BHO302_HISTORY_DURATION_HELPER_ALREADY_EXISTS");throw new Error("BHO302_HISTORY_DURATION_PATCH_ABORTED");}
changes.set(helper,readFileSync(resolve(here,"driver-history-duration.ts"),"utf8"));
for(const [p,c] of changes)writeFileSync(resolve(root,p),c);
console.log("BHO302_HISTORY_DURATION_APPLIED");
console.log("APOIS_DRIVER_HISTORY_DURATION_READ_MODEL_APPLIED");
