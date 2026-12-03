// HML-PAX-024: apply only after the pinned Motorista build chain. No Entregas edits.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,realpathSync} from "node:fs";
import {join,dirname} from "node:path";
import {fileURLToPath} from "node:url";
const root=realpathSync(process.argv[2]);
assert.ok(root.endsWith("/.work/partner-motorista"),"unexpected Motorista workspace");
const here=dirname(fileURLToPath(import.meta.url));
const edit=(path,transform)=>{const f=join(root,path),s=readFileSync(f,"utf8"),next=transform(s);assert.notEqual(s,next,path);writeFileSync(f,next);};
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,"Pix direct anchor: "+a);return s.replace(a,()=>b);};
const addImport=s=>'import { PixDirectReceipts } from "@/components/PixDirectReceipts";\n'+s;
const directFirst=(s,name,arg)=>{const re=new RegExp("function "+name+"\\([^\\n]*\\)\\s*:\\s*string\\s*\\{");const m=s.match(re);assert.ok(m,"missing label "+name);return once(s,m[0],m[0]+'\n  if ('+arg+' === "pix_direct") return "Pix direto ao motorista";');};
edit("src/routes/motorista.app.tsx",s=>{
 s=addImport(directFirst(s,"paymentLabelFor","method"));
 const a=s.indexOf("function RatingScreen("),b=s.indexOf("function SummaryRow(",a);assert.ok(a>=0&&b>a);
 let block=s.slice(a,b);
 const anchor="{submitted ? (";
 block=once(block,anchor,'{ride.payment_method === "pix_direct" && <PixDirectReceipts rideId={ride.id} />}\n        '+anchor);
 block=block.replaceAll(">Ganhos da corrida<",'>{ride.payment_method === "pix_direct" ? "Valor da corrida" : "Ganhos da corrida"}<');
 return s.slice(0,a)+block+s.slice(b);
});
edit("src/routes/motorista.corridas.tsx",s=>{
 s=addImport(directFirst(s,"formatPayment","method"));
 const a=s.indexOf("function DriverRidesPage(");assert.ok(a>=0);
 const main=s.slice(a).match(/<main\b[^>]*>/);assert.ok(main);
 const at=a+main.index+main[0].length;return s.slice(0,at)+"\n        <PixDirectReceipts />"+s.slice(at);
});
edit("src/routes/motorista.corridas.$id.tsx",s=>{
 s=addImport(directFirst(s,"paymentMethodLabel","method"));
 const a='value={paymentMethodLabel(settlement?.payment_method ?? ride.payment_method)}';
 const i=s.indexOf(a);assert.ok(i>=0&&s.indexOf(a,i+1)<0);
 const end=s.indexOf("/>",i)+2;assert.ok(end>i);
 s=s.slice(0,end)+'\n              {ride.payment_method === "pix_direct" && ride.status === "finalizada" && <PixDirectReceipts rideId={ride.id} />}'+s.slice(end);
 const financial=/\{ride\.status === "finalizada" \? \(\s*<div[^>]*>\s*<p[^>]*>Situação financeira<\/p>/;
 const match=s.match(financial);assert.ok(match,"history finance card");
 s=once(s,match[0],match[0].replace('ride.status === "finalizada"','ride.status === "finalizada" && ride.payment_method !== "pix_direct"'));
 return s;
});
edit("src/routes/motorista.ganhos.tsx",s=>{
 s=directFirst(s,"paymentLabel","value");
 s=once(s,"{settlementLabel(item.settlementStatus)}",'{item.paymentMethod === "pix_direct" ? (item.paymentStatus === "confirmed" && item.settlementStatus === "settled" ? "Recebimento declarado (sem verificação bancária)" : "Recebimento não confirmado") : settlementLabel(item.settlementStatus)}');
 return s;
});
edit("src/lib/driverReceipt.ts",s=>directFirst(s,"paymentLabel","value"));
for(const [source,target] of [["pix-direct-receipts.template.tsx","src/components/PixDirectReceipts.tsx"],["pix-direct-receipt.template.ts","src/lib/pixDirectReceipt.ts"]])writeFileSync(join(root,target),readFileSync(join(here,source)));
console.log("PIX_DIRECT_DRIVER_UI_PATCHED");
