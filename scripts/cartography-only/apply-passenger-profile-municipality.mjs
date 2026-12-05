// Late, isolated Passenger profile overlay. Schema remains unapplied officially.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,realpathSync,existsSync} from "node:fs";
import {join,dirname} from "node:path";
import {fileURLToPath} from "node:url";
const root=realpathSync(process.argv[2]),here=dirname(fileURLToPath(import.meta.url));
assert.ok(root.endsWith("/.work/corridas"));
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,"municipality profile anchor "+a);return s.replace(a,()=>b)};
const authPath=join(root,"src/hooks/use-auth.tsx");
let auth=readFileSync(authPath,"utf8");
auth=once(auth,'  city: string | null;','  city: string | null;\n  state?: string | null;\n  city_ibge_code?: string | null;');
auth=once(auth,'    city: readNullableString("city"),','    city: readNullableString("city"),\n    state: readNullableString("state"),\n    city_ibge_code: readNullableString("city_ibge_code"),');
const editorPath=join(root,"src/components/profile/PassengerProfileEditor.tsx");
let editor=readFileSync(editorPath,"utf8");
editor='import {profileMunicipality,municipalityWrite,municipalityConfirmed} from "@/services/places/profile-municipality.mjs";\n'+editor;
editor=once(editor,'export type PassengerProfileField =','// Disabled by default until the exact schema candidate is authorized and confirmed.\nconst STRUCTURED_PROFILE_MUNICIPALITY=import.meta.env["VITE_APOIS_PROFILE_MUNICIPALITY_HML"]==="true";\nexport type PassengerProfileField =');
editor=once(editor,'  const isEmail = field === "email";','  const currentMunicipality=profileMunicipality(profile);\n  const isEmail = field === "email";');
editor=once(editor,'? { name: cleanName, ...(selectedCity ? { city: selectedCity.name } : {}) }','? { name: cleanName, ...municipalityWrite(cityUf,cityCode,STRUCTURED_PROFILE_MUNICIPALITY) }');
editor=once(editor,'.select("id")\n          .maybeSingle();','.select(STRUCTURED_PROFILE_MUNICIPALITY&&field==="name"&&selectedCity?"id,city,state,city_ibge_code":"id")\n          .maybeSingle();');
editor=once(editor,'        if (!data) throw new Error("O servidor não confirmou a atualização dos seus dados.");','        if (!data) throw new Error("O servidor não confirmou a atualização dos seus dados.");\n        if(STRUCTURED_PROFILE_MUNICIPALITY&&field==="name"&&selectedCity&&!municipalityConfirmed(municipalityWrite(cityUf,cityCode,true),data))throw Error("profile_municipality_not_confirmed");');
editor=once(editor,'Cadastro atual: {profile?.city || "Não informado"}','Cadastro atual: {currentMunicipality ? currentMunicipality.name+" / "+currentMunicipality.uf : profile?.city || "Não informado"}{currentMunicipality ? null : <span className="block text-xs text-[#6B7280]">UF e código IBGE ainda não confirmados no cadastro.</span>}');
editor=once(editor,'A lista usa a base IBGE. A UF filtra a seleção; o cadastro atual armazena somente o nome do município. Isso não altera a área de atendimento da APOIS.','{STRUCTURED_PROFILE_MUNICIPALITY ? "A lista usa a base IBGE. Nome, UF e código são salvos juntos após confirmação do servidor. Isso não altera a área de atendimento da APOIS." : "A lista usa a base IBGE. A UF filtra a seleção; o cadastro atual armazena somente o nome do município. Isso não altera a área de atendimento da APOIS."}');
for(const f of ["profile-municipality.mjs","profile-municipality.d.mts"]){const p=join(root,"src/services/places",f);assert.ok(!existsSync(p));writeFileSync(p,readFileSync(join(here,f)));}
writeFileSync(authPath,auth);writeFileSync(editorPath,editor);
console.log("APOIS_PASSENGER_PROFILE_IBGE_STRUCTURED_HML_FLAG_PATCHED");
