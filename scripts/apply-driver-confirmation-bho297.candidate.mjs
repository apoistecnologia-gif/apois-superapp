// Motorista-only custom Portuguese confirmations. No implicit consent.
// Applied after BHO295 in the disposable workspace; no change to server authority.
import {readFileSync,writeFileSync,realpathSync,lstatSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const dialogSource = `
function confirmMotoristaAction(title:string,message:string,acceptLabel:string,rejectLabel:string):Promise<boolean>{
  if(typeof document==="undefined"||!document.body||document.querySelector('[data-apois-driver-confirmation]'))return Promise.resolve(false);
  return new Promise<boolean>(done=>{
    const dialog=document.createElement("dialog");
    dialog.setAttribute("data-apois-driver-confirmation","true");
    dialog.setAttribute("aria-labelledby","apois-driver-confirm-title");
    dialog.setAttribute("aria-describedby","apois-driver-confirm-description");
    const heading=document.createElement("h2");heading.id="apois-driver-confirm-title";heading.textContent=title;
    const body=document.createElement("p");body.id="apois-driver-confirm-description";body.textContent=message;
    const actions=document.createElement("div");actions.className="apois-driver-confirm-actions";
    const decline=document.createElement("button");decline.type="button";decline.textContent=rejectLabel;decline.autofocus=true;
    const accept=document.createElement("button");accept.type="button";accept.textContent=acceptLabel;accept.className="apois-driver-confirm-primary";
    actions.append(decline,accept);dialog.append(heading,body,actions);
    let settled=false;
    const finish=(accepted:boolean)=>{
      if(settled)return;settled=true;
      window.removeEventListener("pagehide",dismiss);
      if(dialog.open)dialog.close();dialog.remove();done(accepted);
    };
    const dismiss=()=>finish(false);
    dialog.addEventListener("cancel",e=>{e.preventDefault();dismiss();});
    dialog.addEventListener("close",dismiss);
    decline.addEventListener("click",dismiss);
    accept.addEventListener("click",()=>finish(true));
    window.addEventListener("pagehide",dismiss,{once:true});
    try{document.body.append(dialog);dialog.showModal();decline.focus();}
    catch{dismiss();}
  });
}
`;
const cssSource = `
/* BHO297: accessible native HTML modal, not the system CANCEL/OK prompt. */
dialog[data-apois-driver-confirmation]{box-sizing:border-box;width:calc(100% - 32px);max-width:420px;max-height:calc(100dvh - 40px);overflow:auto;margin:auto;padding:22px;border:0;border-radius:20px;color:#111827;background:#fff;box-shadow:0 18px 50px #11182755;font:inherit;}
dialog[data-apois-driver-confirmation]::backdrop{background:rgba(15,23,42,.58);}
dialog[data-apois-driver-confirmation] h2{font-size:19px;font-weight:750;line-height:1.25;margin:0 0 10px;}
dialog[data-apois-driver-confirmation] p{font-size:15px;line-height:1.5;margin:0 0 20px;overflow-wrap:anywhere;}
dialog[data-apois-driver-confirmation] .apois-driver-confirm-actions{display:flex;flex-wrap:wrap;gap:10px;}
dialog[data-apois-driver-confirmation] button{flex:1 1 130px;min-height:48px;padding:10px 12px;border-radius:12px;border:1px solid #cbd5e1;background:#fff;color:#334155;font-size:14px;font-weight:700;}
dialog[data-apois-driver-confirmation] button.apois-driver-confirm-primary{background:#b91c1c;border-color:#b91c1c;color:#fff;}
dialog[data-apois-driver-confirmation] button:focus-visible{outline:3px solid #64748b;outline-offset:3px;}
`;
export function patchDriverConfirmationBho297(route,css){
 const once=(a,b)=>{if(route.split(a).length!==2)throw Error("BHO297 anchor drift "+a.slice(0,90));route=route.replace(a,()=>b);};
 const all=(a,b)=>{if(!route.includes(a))throw Error("BHO297 missing "+a);route=route.replaceAll(a,()=>b);};
 if(css.includes('BHO297:')||route.includes('function confirmMotoristaAction('))throw Error("BHO297 already applied");
 once('function DriverGuidanceBanner(',dialogSource+'\nfunction DriverGuidanceBanner(');
 once('function askDriverEarlyFinish(ride:RideRow,message:string):"early_requested"|null{','async function askDriverEarlyFinish(ride:RideRow,message:string):Promise<"early_requested"|null>{');
 once('const confirmed=window.confirm(message+" O passageiro solicitou desembarque neste local? Pare em um local seguro. Confirmar encerra a corrida; Cancelar mantém a viagem ativa.");','const confirmed=await confirmMotoristaAction("Finalizar fora do destino?",message+" O passageiro solicitou desembarque neste local? Pare em um local seguro.","Encerrar corrida","Manter viagem");');
 once('function confirmDriverFinish(ride:RideRow):DriverFinishIntent|null{','async function confirmDriverFinish(ride:RideRow):Promise<DriverFinishIntent|null>{');
 all('const finishIntent=confirmDriverFinish(active);','const finishIntent=await confirmDriverFinish(active);');
 once('const exceptional=askDriverEarlyFinish(ride,','const exceptional=await askDriverEarlyFinish(ride,');
 once('if(!window.confirm("Você já parou em segurança e o passageiro concluiu esta parada?"))return;','if(!await confirmMotoristaAction("Confirmar parada","Você já parou em segurança e o passageiro concluiu esta parada?","Confirmar parada","Voltar"))return;\n    if(activeRef.current?.id!==active.id||activeRef.current?.status!=="em_viagem"||finishProximity(positionRef.current,roadFixRef.current,stopPlan[stopIndex]!,Date.now())!=="near")return;');
 if(route.includes('window.confirm("Cancelar esta corrida?")'))all('window.confirm("Cancelar esta corrida?")','await confirmMotoristaAction("Cancelar corrida?","Esta ação solicita o cancelamento da corrida.","Cancelar corrida","Manter corrida")');
 // Remain fail-closed: never silently remove other confirmation paths.
 return {route,css:css+"\n"+cssSource};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const root=realpathSync(process.argv[2]);
 if(!root.replaceAll('\\','/').endsWith('/.work/partner-motorista'))throw Error('Motorista disposable workspace only');
 const p=join(root,'src/routes/motorista.app.tsx'),c=join(root,'src/styles.css');
 for(const f of [p,c]){const st=lstatSync(f);if(!st.isFile()||st.isSymbolicLink()||st.size>4*1024*1024||!realpathSync(f).startsWith(root+'/'))throw Error('unsafe input');}
 const result=patchDriverConfirmationBho297(readFileSync(p,'utf8'),readFileSync(c,'utf8'));
 writeFileSync(p,result.route);writeFileSync(c,result.css);
 console.log('BHO297_DRIVER_CONFIRMATION_OVERLAY_APPLIED_NO_EMISSION');
}
