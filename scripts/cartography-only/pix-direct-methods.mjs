// New-trip display contract only. The backend is authoritative; no Pix fallback.
const cash=Object.freeze({id:"direct-cash",code:"cash",name:"Dinheiro",label:"Dinheiro",description:"Pague diretamente ao motorista em dinheiro ao final da corrida.",icon:null,isActive:true,enabled:true,sortOrder:10,requiresBalance:false});
export function directPaymentMethods(rows,error=false){
 if(error||!Array.isArray(rows))return [{...cash}];
 const out=[];
 for(const code of ["cash","pix_direct"]){
  const matches=rows.filter(r=>r?.code===code);
  if(matches.length!==1)continue;
  const r=matches[0];
  if(typeof r.id!=="string"||!r.id||r.is_active!==true||r.enabled!==true||r.requires_balance!==false)continue;
  out.push(code==="cash"?{...cash,id:r.id}:{id:r.id,code:"pix_direct",name:"Pix direto ao motorista",label:"Pix direto ao motorista",description:"Transfira diretamente para o motorista ao final da corrida. A APOIS não processa esse pagamento.",icon:"qr-code",isActive:true,enabled:true,sortOrder:20,requiresBalance:false});
 }
 return out;
}
export function availablePaymentChoice(methods,preferred){
 return methods.find(m=>m.code===preferred&&m.enabled===true)?.code??methods.find(m=>m.code==="cash"&&m.enabled===true)?.code??methods[0]?.code??null;
}
