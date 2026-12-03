// Candidate overlay for NEW rides. Run only in disposable HML passenger workspace.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,realpathSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=realpathSync(process.argv[2]),here=dirname(fileURLToPath(import.meta.url));
assert.ok(root.replaceAll('\\','/').endsWith('/.work/corridas'));
const changes=new Map();
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,'direct payment anchor drift '+a.slice(0,100));return s.replace(a,()=>b)};
function edit(path,fn){const before=readFileSync(resolve(root,path),'utf8'),after=fn(before);assert.notEqual(before,after,path);changes.set(path,after);}
edit('src/types/payments.ts',s=>once(s,'export type PaymentMethodCode = "pix" |','export type PaymentMethodCode = "pix_direct" | "pix" |'));
edit('src/services/payments/payment-config.ts',s=>once(s,'  pix: QrCode,','  pix: QrCode,\n  pix_direct: QrCode,'));
edit('src/services/payments/payment-service.ts',s=>{
 assert.ok(s.includes('APOIS_DIRECT_PAYMENT_FALLBACK_V2'));
 const a=s.indexOf('const PAYMENT_METHOD_CODES'),b=s.indexOf('  async getCancellationFees',a);
 assert.ok(a>=0&&b>a&&s.slice(a,b).includes('class PaymentService'));
 return s.slice(0,a).replace('  PaymentMethodCode,\n','')+
 'import {directPaymentMethods} from "./pix-direct-methods.mjs";\n'+
 'class PaymentService {\n  async getPaymentMethods():Promise<PaymentMethod[]> {\n'+
 '    // Typed narrow RPC boundary: the pinned generated Supabase types predate this RPC.\n'+
 '    const client=supabase as unknown as {rpc(name:"get_passenger_payment_methods"):PromiseLike<{data:unknown;error:unknown}>};\n'+
 '    try { const {data,error}=await client.rpc("get_passenger_payment_methods"); return directPaymentMethods(data,!!error); }\n'+
 '    catch { return directPaymentMethods(null,true); }\n  }\n\n'+s.slice(b);
});
edit('src/hooks/use-payment-methods.tsx',s=>{
 assert.ok(s.includes('paymentService.getPaymentMethods()')&&s.includes('PaymentMethodsContext.Provider'));
 s='import {availablePaymentChoice} from "@/services/payments/pix-direct-methods.mjs";\n'+s;
 const start=s.indexOf('  const { user } = useAuth();'),end=s.indexOf('  return (',start);
 assert.ok(start>=0&&end>start);
 const body=[
 '  const {user}=useAuth();',
 '  const account=user?.id??null;',
 '  const [state,setState]=useState<{owner:string|null;methods:PaymentMethod[];selected:PaymentMethodCode|null;loading:boolean}>({owner:null,methods:[],selected:null,loading:true});',
 '  const methods=state.owner===account&&account?state.methods:[];',
 '  const selectedMethod=state.owner===account&&account?availablePaymentChoice(methods,state.selected):null;',
 '  const isLoading=state.owner!==account||state.loading;',
 '  useEffect(()=>{',
 '    let disposed=false,sequence=0;',
 '    const load=async()=>{',
 '      const id=++sequence;',
 '      setState({owner:account,methods:[],selected:null,loading:true});',
 '      if(!account){setState({owner:null,methods:[],selected:null,loading:false});return;}',
 '      let preference:string|null=null;',
 '      try{preference=localStorage.getItem("apois:passageiro:"+account+":payment_method");}catch{}',
 '      try{',
 '        const data=await paymentService.getPaymentMethods();',
 '        if(disposed||id!==sequence)return;',
 '        setState({owner:account,methods:data,selected:availablePaymentChoice(data,preference),loading:false});',
 '      }catch{if(!disposed&&id===sequence)setState({owner:account,methods:[],selected:null,loading:false});}',
 '    };',
 '    const resume=()=>{if(document.visibilityState==="visible")void load();};',
 '    void load();document.addEventListener("visibilitychange",resume);window.addEventListener("online",resume);',
 '    return()=>{disposed=true;sequence++;document.removeEventListener("visibilitychange",resume);window.removeEventListener("online",resume);};',
 '  },[account]);',
 '  const handleSelect=(code:PaymentMethodCode)=>{',
 '    if(!account||isLoading||!methods.some(m=>m.code===code&&m.enabled===true))return;',
 '    setState(previous=>previous.owner===account?{...previous,selected:code}:previous);',
 '    try{localStorage.setItem("apois:passageiro:"+account+":payment_method",code);}catch{}',
 '  };',
 ''
 ].join('\n');
 return s.slice(0,start)+body+s.slice(end);
});
edit('src/routes/_authenticated.revisar-solicitacao.tsx',s=>{
 const labels=[...s.matchAll(/^\s*pix:\s*"[^"]+",$/gm)];assert.equal(labels.length,1,'review payment labels drift');
 s=s.replace(labels[0][0],()=>labels[0][0]+'\n      pix_direct: "Pix direto ao motorista",');
 // Only display the external payment instruction; no QR or provider invocation.
 const at=s.indexOf('{getPaymentLabel(selectedMethod)}');assert.ok(at>=0);
 const end=s.indexOf('</p>',at)+4;assert.ok(end>at);
 return s.slice(0,end)+'\n            {selectedMethod==="pix_direct"&&<p className="mt-1 text-xs font-medium text-[#4B5563]">Transfira diretamente ao motorista ao final da corrida. A APOIS não processa esse Pix.</p>}'+s.slice(end);
});
for(const file of ['pix-direct-methods.mjs','pix-direct-methods.d.mts']){
 const path='src/services/payments/'+file;assert.ok(!existsSync(resolve(root,path)));changes.set(path,readFileSync(resolve(here,file),'utf8'));
}
for(const [p,s] of changes)writeFileSync(resolve(root,p),s,'utf8');
console.log('PIX_DIRECT_PASSENGER_GATE_CLOSED_UNLESS_SERVER_AUTHORIZES');
