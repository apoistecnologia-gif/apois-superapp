// BHO419: candidate only; no APK, release or backend operations.
import {readFileSync,writeFileSync,realpathSync,lstatSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
export function patchBho419(menu,notice,profile,css){
 const check=(v,k)=>{if(!v)throw Error("BHO419_"+k)};
 const once=(s,a,b,k)=>{check(s.split(a).length===2,k);return s.replace(a,()=>b)};
 check(!css.includes("APOIS_DRIVER_VIDEO_POLISH_BHO419"),"ALREADY_APPLIED");
 check(menu.includes("data-apois-driver-menu-bho381")&&menu.includes("data-apois-driver-menu-header-v5"),"MENU_SCOPE");
 menu=once(menu,'<MovviLogo size={30} />','<MovviLogo size={40} iconOnly />',"MENU_LOGO");
 menu=once(menu,'<SheetTitle className="truncate text-base font-bold text-[#111827]">APOIS Motorista</SheetTitle>','<SheetTitle className="text-base font-bold leading-tight text-[#111827] break-normal">APOIS <span className="text-[#C9141B]">Motorista</span></SheetTitle>',"MENU_TITLE");
 const empty=notice.match(/<p className="[^"]+">Nenhuma notificação<\/p>/g);check(empty?.length===1,"NOTICE_EMPTY_TITLE");
 notice=once(notice,empty[0],empty[0].replace('<p className="','<p data-apois-driver-empty-notice-bho419 className="'),"NOTICE_MARK");
 const section=profile.match(/<section aria-label="Resumo do perfil" className="[^"]+">/g);check(section?.length===1&&profile.includes('<StatCard label="Avaliações" value={String(totalRatings)}'),"PROFILE_STATS");
 profile=once(profile,section[0],section[0].replace('<section ','<section data-apois-driver-stats-bho419 '),"PROFILE_SCOPE");
 const label=profile.match(/<Label className="[^"]+">\{label\}<\/Label>/g);check(label?.length===1,"PROFILE_LABEL");
 profile=once(profile,label[0],label[0].replace('className="','className="apois-bho419-stat-label '),"PROFILE_MARK");
 return {menu,notice,profile,css:css+`
/* APOIS_DRIVER_VIDEO_POLISH_BHO419 */
[data-apois-driver-menu-bho381] [data-apois-driver-menu-header-v5] [role="img"]{flex-shrink:0;}
[data-apois-driver-empty-notice-bho419]{color:#111827!important;opacity:1!important;}
[data-apois-driver-stats-bho419]> *{padding-inline:6px!important;overflow-wrap:normal!important;}
[data-apois-driver-stats-bho419] .apois-bho419-stat-label{font-size:clamp(10px,2.8vw,12px)!important;line-height:1.25!important;letter-spacing:.015em!important;word-break:normal!important;overflow-wrap:normal!important;white-space:normal!important;max-width:100%;}
`};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const root=realpathSync(process.argv[2]);
 if(!root.replaceAll('\\','/').endsWith('/.work/partner-motorista'))throw Error('BHO419_WORKSPACE_REJECTED');
 const paths=['src/components/DriverSideMenu.tsx','src/routes/motorista.notificacoes.tsx','src/routes/motorista.perfil.tsx','src/styles.css'].map(p=>join(root,p));
 for(const p of paths){const st=lstatSync(p);if(!st.isFile()||st.isSymbolicLink()||st.size>4*1024*1024||!realpathSync(p).startsWith(root+'/'))throw Error('BHO419_INPUT_REJECTED');}
 let result;
 try{result=patchBho419(...paths.map(p=>readFileSync(p,'utf8')));}catch(error){console.error(error instanceof Error&&/^BHO419_[A-Z_]+$/.test(error.message)?error.message:'BHO419_UNCLASSIFIED');process.exit(1);}
 for(const [i,k] of ['menu','notice','profile','css'].entries())writeFileSync(paths[i],result[k]);
 console.log('BHO419_DRIVER_VIDEO_POLISH_APPLIED_NO_APK');
}
