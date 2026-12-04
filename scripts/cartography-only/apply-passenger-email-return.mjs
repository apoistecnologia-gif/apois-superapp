import assert from "node:assert/strict";
import {readFileSync,writeFileSync,realpathSync,existsSync} from "node:fs";
import {join,dirname} from "node:path";
import {fileURLToPath} from "node:url";
const root=realpathSync(process.argv[2]);assert.ok(root.endsWith("/.work/corridas"));
const here=dirname(fileURLToPath(import.meta.url));
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,"email return anchor "+a);return s.replace(a,()=>b);};
const gpath="src/components/auth/AuthGuard.tsx",epath="src/components/profile/PassengerProfileEditor.tsx";
let g=readFileSync(join(root,gpath),"utf8"),e=readFileSync(join(root,epath),"utf8");
g=once(g,'import { useEffect } from "react";','import { useEffect, useState } from "react";\nimport { PassengerEmailReturnNotice, takeEmailReturn } from "@/components/auth/PassengerEmailReturnNotice";');
g=once(g,"  const location = useLocation();","  const location = useLocation();\n  const [emailReturn,setEmailReturn]=useState(takeEmailReturn);\n  useEffect(()=>{if(emailReturn)try{sessionStorage.removeItem('apois-superapp:corridas-email-return-v1');}catch{}},[emailReturn]);");
g=once(g,'    if (authState === "initializing" || authState === "loading_profile") return;','    if (emailReturn || authState === "initializing" || authState === "loading_profile") return;');
g=once(g,"  }, [authState, isPublicPath, navigate, location.pathname]);","  }, [authState, isPublicPath, navigate, location.pathname,emailReturn]);");
g=once(g,"  // Public routes always render immediately",`  if(emailReturn)return <PassengerEmailReturnNotice result={emailReturn} onContinue={()=>{setEmailReturn(null);void navigate({to:authState==="authenticated"?"/inicio":"/login",replace:true});}}/>;
  // Public routes always render immediately`);
assert.ok(!e.includes('import { Capacitor } from "@capacitor/core";'));
e='import { Capacitor } from "@capacitor/core";\nimport { CHANGE_CALLBACK, INTENT_KEY, makeEmailIntent } from "@/lib/passenger-email-return";\n'+e;
e=once(e,'        const { error: emailError } = await supabase.auth.updateUser({ email: cleanEmail });',`        const native=Capacitor.isNativePlatform();
        if(native){
          const intent=await makeEmailIntent(authUserId,cleanEmail);
          const fresh=await supabase.auth.getSession();
          if(!mountedRef.current||fresh.error||fresh.data.session?.user.id!==authUserId||fresh.data.session.access_token!==sessionData.session?.access_token){setError("A sessão mudou. Tente novamente.");return;}
          localStorage.setItem(INTENT_KEY,JSON.stringify(intent));
        }
        const { error: emailError } = await supabase.auth.updateUser({ email: cleanEmail }, native?{emailRedirectTo:CHANGE_CALLBACK}:undefined);`);
const helper="src/lib/passenger-email-return.ts",component="src/components/auth/PassengerEmailReturnNotice.tsx";
for(const p of [helper,component])assert.ok(!existsSync(join(root,p)),p);
for(const [p,s] of [[gpath,g],[epath,e],[helper,readFileSync(join(here,"passenger-email-return.ts"),"utf8")],[component,readFileSync(join(here,"PassengerEmailReturnNotice.tsx"),"utf8")]])writeFileSync(join(root,p),s);
console.log("PASSENGER_EMAIL_RETURN_NOTICE_NO_AUTOMATIC_SESSION_CHANGE_PATCHED");

 // HML-PAX-040: explicit in-profile recovery request; password change remains on the separately verified PKCE screen.
const profileRoute="src/routes/_authenticated.perfil.tsx";
let profile=readFileSync(join(root,profileRoute),"utf8");
profile='import { PassengerProfileRecovery } from "@/components/profile/PassengerProfileRecovery";\n'+profile;
profile=once(profile,'Se precisar redefinir sua senha, utilize a recuperação de senha na tela de login. Se você entra pelo Google, gerencie a senha na sua conta Google.</p>','Se você entra pelo Google, gerencie a senha na sua conta Google.</p>\n                {user?.id && <PassengerProfileRecovery key={user.id} userId={user.id} />}');
const recoveryHelper="src/lib/passenger-profile-recovery.ts",recoveryComponent="src/components/profile/PassengerProfileRecovery.tsx";
for(const p of [recoveryHelper,recoveryComponent])assert.ok(!existsSync(join(root,p)),p);
for(const [p,s] of [[profileRoute,profile],[recoveryHelper,readFileSync(join(here,"passenger-profile-recovery.ts"),"utf8")],[recoveryComponent,readFileSync(join(here,"PassengerProfileRecovery.tsx"),"utf8")]])writeFileSync(join(root,p),s);
console.log("PASSENGER_PROFILE_RECOVERY_EXPLICIT_REQUEST_PATCHED");
