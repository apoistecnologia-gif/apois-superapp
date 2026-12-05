// Late, isolated Passenger profile overlay. Schema remains unapplied officially.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,realpathSync,existsSync} from "node:fs";
import {join,dirname} from "node:path";
import {fileURLToPath} from "node:url";
const root=realpathSync(process.argv[2]),here=dirname(fileURLToPath(import.meta.url));
assert.ok(root.endsWith("/.work/corridas"));
const legacyOnly=process.argv[3]==="--legacy-only";
assert.ok(process.argv[3]===undefined||legacyOnly,"unknown profile overlay mode");
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,"municipality profile anchor "+a);return s.replace(a,()=>b)};
const authPath=join(root,"src/hooks/use-auth.tsx");
let auth=readFileSync(authPath,"utf8");
auth=once(auth,'  city: string | null;','  city: string | null;\n  state?: string | null;\n  city_ibge_code?: string | null;');
auth=once(auth,'    city: readNullableString("city"),','    city: readNullableString("city"),\n    state: readNullableString("state"),\n    city_ibge_code: readNullableString("city_ibge_code"),');
const editorPath=join(root,"src/components/profile/PassengerProfileEditor.tsx");
let editor=readFileSync(editorPath,"utf8");
editor='import {profileMunicipality,municipalityWrite,municipalityConfirmed} from "@/services/places/profile-municipality.mjs";\n'+editor;
editor=once(editor,'export type PassengerProfileField =','// Disabled by default until the exact schema candidate is authorized and confirmed.\nconst STRUCTURED_PROFILE_MUNICIPALITY:boolean='+(legacyOnly?'false':'import.meta.env["VITE_APOIS_PROFILE_MUNICIPALITY_HML"]==="true"')+';\nexport type PassengerProfileField =');
editor=once(editor,'  const isEmail = field === "email";','  const currentMunicipality=profileMunicipality(profile);\n  const isEmail = field === "email";');
editor=once(editor,'? { name: cleanName, ...(selectedCity ? { city: selectedCity.name } : {}) }','? { name: cleanName, ...municipalityWrite(cityUf,cityCode,STRUCTURED_PROFILE_MUNICIPALITY) }');
editor=once(editor,'.select("id")\n          .maybeSingle();','.select(STRUCTURED_PROFILE_MUNICIPALITY&&field==="name"&&selectedCity?"id,city,state,city_ibge_code":"id")\n          .maybeSingle();');
editor=once(editor,'        if (!data) throw new Error("O servidor não confirmou a atualização dos seus dados.");','        if (!data) throw new Error("O servidor não confirmou a atualização dos seus dados.");\n        if(STRUCTURED_PROFILE_MUNICIPALITY&&field==="name"&&selectedCity&&!municipalityConfirmed(municipalityWrite(cityUf,cityCode,true),data))throw Error("profile_municipality_not_confirmed");');
editor=once(editor,'Cadastro atual: {profile?.city || "Não informado"}','Cadastro atual: {currentMunicipality ? currentMunicipality.name+" / "+currentMunicipality.uf : profile?.city || "Não informado"}{currentMunicipality ? null : <span className="block text-xs text-[#6B7280]">UF e código IBGE ainda não confirmados no cadastro.</span>}');
editor=once(editor,'A lista usa a base IBGE. A UF filtra a seleção; o cadastro atual armazena somente o nome do município. Isso não altera a área de atendimento da APOIS.','{STRUCTURED_PROFILE_MUNICIPALITY ? "A lista usa a base IBGE. Nome, UF e código são salvos juntos após confirmação do servidor. Isso não altera a área de atendimento da APOIS." : "A lista usa a base IBGE. A UF filtra a seleção; o cadastro atual armazena somente o nome do município. Isso não altera a área de atendimento da APOIS."}');
for(const f of ["profile-municipality.mjs","profile-municipality.d.mts"]){const p=join(root,"src/services/places",f);assert.ok(!existsSync(p));writeFileSync(p,readFileSync(join(here,f)));}
writeFileSync(authPath,auth);writeFileSync(editorPath,editor);
console.log("APOIS_PASSENGER_PROFILE_IBGE_STRUCTURED_HML_FLAG_PATCHED");

 // Initial signup is optional and separately gated. It does not modify Google, PKCE or legal acceptance.
 if(legacyOnly){
  console.log("APOIS_PASSENGER_LEGACY_ONLY_SIGNUP_UNCHANGED_STRUCTURED_SCHEMA_DISABLED");
 }else{
 const signupPath=join(root,"src/routes/_public.cadastro.tsx");
 let signup=readFileSync(signupPath,"utf8");
 const legalFields=["terms_accepted","privacy_accepted","terms_version","privacy_version","legal_acceptance_source"];
 const originalLegalPresence=legalFields.map(key=>signup.includes(key));
 signup='import {nationalStates,municipalitiesByUf} from "@/services/places/national-municipalities.mjs";\nimport {municipalityWrite} from "@/services/places/profile-municipality.mjs";\n'+signup;
 signup=once(signup,'  const [phone, setPhone] = useState("");','  const [phone, setPhone] = useState("");\n  const structuredSignup=import.meta.env["VITE_APOIS_PROFILE_MUNICIPALITY_HML"]==="true";\n  const [signupUf,setSignupUf]=useState("");\n  const [signupMunicipalityCode,setSignupMunicipalityCode]=useState("");');
 signup=once(signup,'    setLoading(true);\n    try {\n      const { data, error } = await supabase.auth.signUp({','    let municipalityFields:ReturnType<typeof municipalityWrite>={};\n    if(structuredSignup){try{municipalityFields=municipalityWrite(signupUf,signupMunicipalityCode,true);}catch{toast.error("Selecione um município válido da UF escolhida ou deixe os dois campos em branco.");return;}}\n    setLoading(true);\n    try {\n      const { data, error } = await supabase.auth.signUp({');
 signup=once(signup,'            role: "passenger",','            role: "passenger",\n            ...municipalityFields,');
 // Historical official overlays can change the password field markup. Attach to the unique actual registration form.
 const forms=[...signup.matchAll(/<form\b[^>]*\bonSubmit=\{handleRegister\}[^>]*>/g)];
 assert.equal(forms.length,1,"official signup form anchor");
 const section=forms[0].index+forms[0][0].length;
 signup=signup.slice(0,section)+'{structuredSignup&&<fieldset className="space-y-2 rounded-2xl border border-white/10 bg-black/35 p-3"><legend className="px-1 text-xs font-bold uppercase tracking-wider text-zinc-400">Município residencial (opcional)</legend><label htmlFor="signup-uf" className="block text-xs text-zinc-400">Estado (UF)</label><select id="signup-uf" disabled={loading} value={signupUf} onChange={event=>{setSignupUf(event.target.value);setSignupMunicipalityCode("");}} className="min-h-12 w-full rounded-xl border border-white/10 bg-zinc-950 px-3 text-sm text-white"><option value="">Não informar</option>{nationalStates.map(row=><option key={row.uf} value={row.uf}>{row.name} ({row.uf})</option>)}</select>{signupUf&&<><label htmlFor="signup-municipality" className="block text-xs text-zinc-400">Município</label><select id="signup-municipality" disabled={loading} value={signupMunicipalityCode} onChange={event=>setSignupMunicipalityCode(event.target.value)} className="min-h-12 w-full rounded-xl border border-white/10 bg-zinc-950 px-3 text-sm text-white"><option value="">Selecione</option>{municipalitiesByUf(signupUf).map(row=><option key={row.code} value={row.code}>{row.name}</option>)}</select></>}<p className="text-xs leading-5 text-zinc-400">Você pode informar ou atualizar seu município no Perfil. A escolha não define a área de atendimento da APOIS.</p></fieldset>}\n            '+signup.slice(section);
 assert.ok(signup.includes("supabase.auth.signUp")&&signup.includes("...municipalityFields"));
 assert.deepEqual(legalFields.map(key=>signup.includes(key)),originalLegalPresence,"legal acceptance contract must remain unchanged");
 if(!originalLegalPresence.every(Boolean))console.log("APOIS_PASSENGER_SIGNUP_LEGAL_METADATA_ABSENT_RELEASE_BLOCKER");
 writeFileSync(signupPath,signup);
 console.log("APOIS_PASSENGER_SIGNUP_IBGE_OPTIONAL_HML_FLAG_PATCHED");

 }
