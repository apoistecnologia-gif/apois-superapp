import assert from "node:assert/strict";
import {readFileSync,writeFileSync,realpathSync,existsSync} from "node:fs";
import {join,dirname} from "node:path";
import {fileURLToPath} from "node:url";
const root=realpathSync(process.argv[2]);assert.ok(root.endsWith("/.work/corridas"));
const here=dirname(fileURLToPath(import.meta.url));
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,"recovery anchor "+a);return s.replace(a,()=>b);};
const route="src/routes/_public.redefinir-senha.tsx",guard="src/components/auth/AuthGuard.tsx",client="src/integrations/supabase/client.ts";
const read=p=>readFileSync(join(root,p),"utf8");
let s=read(route),g=read(guard),c=read(client);
assert.ok(c.includes('flowType: "pkce"'));
assert.ok(s.includes("CORRIDAS_RECOVERY_KEY")&&s.includes("exchangeCodeForSession(code)")&&s.includes("supabase.auth.setSession"));
s=once(s,'import { useState, useEffect } from "react";','import { useState, useEffect, useRef } from "react";\nimport { parseRecoveryCallback, recoveryGrant, matchesRecoveryGrant, type RecoveryGrant } from "@/lib/passenger-recovery-proof";');
s=once(s,'  const navigate = useNavigate();','  const navigate = useNavigate();\n  const [recoveryChecked,setRecoveryChecked]=useState(false);\n  const proof=useRef<RecoveryGrant|null>(null);\n  const recoveryAttempt=useRef<Promise<RecoveryGrant|null>|null>(null);\n  const saving=useRef(false);');
const begin=s.indexOf("  useEffect(() => {"),end=s.indexOf("  const handleReset = async",begin);
assert.ok(begin>=0&&end>begin);
const old=s.slice(begin,end);
assert.ok(old.includes("restoreRecoverySession")&&old.includes("if (session)")&&old.includes("supabase.auth.setSession"));
s=s.slice(0,begin)+`  useEffect(() => {
    let active=true;
    if(!recoveryAttempt.current) recoveryAttempt.current=(async()=>{
      try{
        let forwarded="";
        try{forwarded=sessionStorage.getItem(CORRIDAS_RECOVERY_KEY)||"";sessionStorage.removeItem(CORRIDAS_RECOVERY_KEY);}catch{}
        const parsed=parseRecoveryCallback(forwarded||window.location.href,forwarded?undefined:window.location.origin);
        if(!parsed)return null;
        // The SDK validates the PKCE verifier and identifies the specific recovery flow.
        const {data,error}=await supabase.auth.exchangeCodeForSession(parsed.code,parsed.flowId?{flowId:parsed.flowId}:undefined);
        if(error)return null;
        const grant=recoveryGrant(data as typeof data & {redirectType?:unknown});
        if(!grant)return null;
        const verified=await supabase.auth.getUser(grant.accessToken);
        const current=await supabase.auth.getSession();
        if(verified.error||verified.data.user?.id!==grant.userId||current.error||!matchesRecoveryGrant(grant,current.data.session))return null;
        return grant;
      }catch{return null;}
    })();
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>{
      if(proof.current&&!matchesRecoveryGrant(proof.current,session)){proof.current=null;if(active)setIsValidSession(false);}
    });
    void recoveryAttempt.current.then(grant=>{
      if(!active)return;
      proof.current=grant;setIsValidSession(Boolean(grant));setRecoveryChecked(true);
    });
    return()=>{active=false;subscription.unsubscribe();};
  }, []);

`+s.slice(end);
s=once(s,"    e.preventDefault();","    e.preventDefault();\n    if(saving.current||!proof.current||!isValidSession)return;");
s=once(s,"    setLoading(true);\n    try {\n      const { error } = await supabase.auth.updateUser({","    const grant=proof.current;\n    saving.current=true;setLoading(true);\n    try {\n      const verified=await supabase.auth.getUser(grant.accessToken);\n      const current=await supabase.auth.getSession();\n      if(proof.current!==grant||verified.error||verified.data.user?.id!==grant.userId||current.error||!matchesRecoveryGrant(grant,current.data.session)){proof.current=null;setIsValidSession(false);return;}\n      const { error } = await supabase.auth.updateUser({");
s=once(s,'        toast.success("Senha atualizada com sucesso!");','        proof.current=null;setIsValidSession(false);\n        toast.success("Senha atualizada com sucesso!");');
s=once(s,"      setLoading(false);","      saving.current=false;setLoading(false);");
s=once(s,"  if (!isValidSession) {",`  if(recoveryChecked&&!isValidSession){
    return <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-white p-6 text-center text-[#111827]">
      <h1 className="text-xl font-black">Link inválido, expirado ou já utilizado</h1>
      <p className="text-sm">Solicite um novo link de recuperação. Uma sessão comum não autoriza redefinir a senha nesta tela.</p>
      <Link to="/recuperar-senha" className="min-h-11 rounded-xl bg-[#E51B23] px-4 py-3 font-bold text-white">Solicitar novo link</Link>
      <Link to="/login" className="min-h-11 px-4 py-3 font-bold">Voltar ao acesso</Link>
    </div>;
  }
  if (!isValidSession) {`);
assert.ok(!s.includes("supabase.auth.setSession")&&!s.includes("if (session)"));
g=once(g,'authState === "authenticated" && isPublicPath','authState === "authenticated" && isPublicPath && !["/redefinir-senha","/_public/redefinir-senha"].includes(location.pathname)');
c=once(c,"      detectSessionInUrl: true,",'      // Recovery route consumes its own PKCE code; prevent competing SDK auto-exchange only here.\n      detectSessionInUrl: typeof window === "undefined" || !(window.location.hash.split("?")[0] === "#/redefinir-senha" || window.location.pathname === "/redefinir-senha"),');
const helper="src/lib/passenger-recovery-proof.ts";
assert.ok(!existsSync(join(root,helper)));
for(const [p,v] of [[route,s],[guard,g],[client,c],[helper,readFileSync(join(here,"passenger-recovery-proof.ts"),"utf8")]])writeFileSync(join(root,p),v);
console.log("PASSENGER_RECOVERY_PKCE_PROOF_AND_SESSION_BOUNDARY_PATCHED");
