
import {readFileSync,writeFileSync,realpathSync,lstatSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
export function patchMenuBho381(route,menu,css){
 const assert=(value,tag)=>{if(!value)throw Error("BHO381_MENU_"+tag)};
 const once=(s,a,b,tag)=>{assert(s.split(a).length===2,tag);return s.replace(a,()=>b)};
 assert(!route.includes('data-apois-driver-availability-bho381')&&!menu.includes('data-apois-driver-menu-bho381')&&!css.includes('APOIS_DRIVER_MENU_BHO381'),'ALREADY_APPLIED');
 const section=route.match(/(<div data-apois-driver-menu-home-controls="true" className="space-y-3">)\s*(<section\b[\s\S]*?<\/section>)/g);
 assert(section?.length===1,'AVAILABILITY_SECTION');
 const opening='<div data-apois-driver-menu-home-controls="true" className="space-y-3">';
 const old=section[0];
 assert(old.includes('onClick={toggleOnline}')&&old.includes('disabled={(!online&&!!effectiveStatusBlock)||gpsStatus==="loading"}')&&old.includes('aria-checked={online}')&&old.includes('role="alert"'),'AVAILABILITY_CONTRACT');
 const alert=old.match(/\{effectiveStatusBlock&&<p role="alert"[\s\S]*?<\/p>\}/g);
 assert(alert?.length===1,'BLOCK_ALERT');
 route=once(route,old,opening+'\n            '+alert[0],'REMOVE_DRAWER_SWITCH');
 const anchor=route.match(/\{!active && !incoming && !ratingRide && \(\s*<button data-apois-driver-idle-menu="true"[\s\S]*?<\/button>\s*\)\}/g);
 assert(anchor?.length===1,'MAP_MENU_ANCHOR');
 const pill=`{!active && !incoming && !ratingRide && (
        <button data-apois-driver-availability-bho381="true" type="button" role="switch"
          aria-checked={online} aria-label={online?"Ficar offline":"Ficar online"}
          disabled={(!online&&!!effectiveStatusBlock)||gpsStatus==="loading"} onClick={toggleOnline}
          className="absolute z-40 inline-flex min-h-11 max-w-[calc(100%-80px)] items-center gap-2 rounded-full border border-[#E5E7EB] bg-white px-3 text-xs font-bold text-[#111827] shadow-md disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#B91C1C]"
          style={{top:"calc(env(safe-area-inset-top) + 10px)",right:"max(12px,env(safe-area-inset-right))"}}>
          <span>{gpsStatus==="loading"?"Aguarde…":online?"Online":"Offline"}</span>
          <span aria-hidden="true" className={"relative h-5 w-9 shrink-0 rounded-full "+(online?"bg-[#15803D]":"bg-[#64748B]")}>
            <span className={"absolute top-0.5 h-4 w-4 rounded-full bg-white "+(online?"right-0.5":"left-0.5")}/>
          </span>
        </button>
      )}`;
 route=once(route,anchor[0],anchor[0]+'\n      '+pill,'MAP_SWITCH_INSERT');
 assert((route.match(/onClick=\{toggleOnline\}/g)||[]).length===1,'SINGLE_SWITCH_HANDLER');
 const header=menu.match(/<SheetHeader data-apois-driver-menu-header-v5\b[\s\S]*?<\/SheetHeader>/g);
 assert(header?.length===1&&header[0].includes('<MovviLogo')&&header[0].includes('<SheetTitle')&&header[0].includes('<SheetDescription'),'HEADER');
 menu=once(menu,header[0],`<SheetHeader data-apois-driver-menu-header-v5 className="text-left">
          <div className="flex min-w-0 items-center gap-3">
            <MovviLogo size={30} />
            <div className="min-w-0 flex-1">
              <SheetTitle className="truncate text-base font-bold text-[#111827]">APOIS Motorista</SheetTitle>
              <SheetDescription className="sr-only">Menu de navegação do motorista</SheetDescription>
            </div>
          </div>
        </SheetHeader>`,'HEADER_REPLACE');
 menu=once(menu,'data-apois-driver-menu-fixed-v5','data-apois-driver-menu-fixed-v5 data-apois-driver-menu-bho381','MENU_SCOPE');
 const toolSection=menu.match(/<section data-apois-driver-sidebar-tools-v1\b[\s\S]*?<\/section>/g);
 assert(toolSection?.length===1,'TOOLS');
 const buttons=toolSection[0].match(/<button\b[\s\S]*?<\/button>/g);
 assert(buttons?.length===2,'TOOLS_COUNT');
 const calls=buttons.find(b=>b.includes('openOperationalTool("calls")')&&b.includes('Solicitações disponíveis'));
 const status=buttons.find(b=>b.includes('openOperationalTool("status")')&&b.includes('Teste de Status'));
 assert(calls&&status,'TOOLS_CALLBACKS');
 const nav=menu.match(/<nav\b[^>]*aria-label="Navegação do motorista"[^>]*>[\s\S]*?<\/nav>/g);
 assert(nav?.length===1&&nav[0].includes('NAV_LINKS.map((item) => (')&&nav[0].includes('activeProps')&&nav[0].includes('onOpenChange(false)'),'NAV');
 const map=nav[0].slice(nav[0].indexOf('>')+1,nav[0].lastIndexOf('</nav>')).trim();
 assert(map.startsWith('{NAV_LINKS.map((item) => (')&&map.endsWith('))}'),'NAV_MAP');
 const paths=['/motorista/app','/motorista/corridas','/motorista/ganhos','/motorista/carteira','/motorista/perfil','/motorista/status','/motorista/notificacoes','/motorista/configuracoes','/motorista/seguranca','/motorista/suporte'];
 const navDefs=[...menu.matchAll(/\bconst\s+NAV_LINKS\s*=\s*\[([\s\S]*?)\]\s*as\s+const\s*;/g)];
 assert(navDefs.length===1,'NAV_DECLARATION');
 const navDef=navDefs[0][1];
 const actual=[...navDef.matchAll(/\bto\s*:\s*(['"])(\/motorista\/[a-z-]+)\1/g)].map(m=>m[2]);
 assert(actual.length>0&&actual.length===new Set(actual).size,'NAV_ROUTE_UNIQUENESS');
 assert(actual.length===(navDef.match(/\bto\s*:/g)||[]).length,'NAV_ROUTE_FORMAT');
 // Historical primary-navigation contract: carteira is a compatibility redirect to ganhos.
 // Preserve it if still listed; never reintroduce a duplicate removed by that contract.
 for(const path of paths.filter(p=>p!=='/motorista/carteira'))assert(actual.includes(path),'NAV_REQUIRED_'+path.split('/').pop().toUpperCase());
 const classified=['app','corridas','ganhos','carteira','perfil','status','notificacoes','configuracoes','seguranca','suporte'].map(k=>'/motorista/'+k);
 const groupsFor=(p)=>Number(classified.slice(0,4).includes(p))+Number(classified.slice(4,8).includes(p)||!classified.includes(p))+Number(classified.slice(8).includes(p));
 assert(actual.every(p=>groupsFor(p)===1),'NAV_ROUTE_PARTITION');
 const groupMap=(expr)=>map.replace('NAV_LINKS.map','NAV_LINKS.filter((item) => '+expr+').map');
 const expr=(keys)=>JSON.stringify(keys.map(k=>'/motorista/'+k))+'.includes(item.to)';
 const group=(title,body)=>`<section data-apois-driver-menu-group-bho381 aria-label="${title}">
                  <h2>${title}</h2>
                  <div data-apois-driver-menu-list-bho381>${body}</div>
                </section>`;
 const ordered=(keys)=>keys.map(key=>groupMap(expr([key]))).join("\n");
 const groups=group('Operação',ordered(['app'])+'\n'+calls+'\n'+ordered(['corridas','ganhos','carteira']))+
 '\n'+group('Conta e aplicativo',ordered(['perfil','status','notificacoes','configuracoes'])+'\n'+groupMap('!'+expr(['app','corridas','ganhos','carteira','perfil','status','notificacoes','configuracoes','seguranca','suporte'])))+
 '\n'+group('Segurança e suporte',ordered(['seguranca','suporte'])+'\n'+status);
 menu=once(menu,toolSection[0],'','REMOVE_TOOLS_GROUP');
 menu=once(menu,nav[0],`<nav data-apois-driver-menu-nav-bho381 aria-label="Navegação do motorista">${groups}</nav>\n              {homeControls}`,'GROUP_NAV');
 // Remove the former first-child summary, not the one placed after navigation.
 const oldSummary=menu.match(/(<div data-apois-driver-menu-scroll-v5 className="[^"]+">)\s*\{homeControls\}/g);
 assert(oldSummary?.length===1,'SUMMARY_POSITION');
 menu=once(menu,oldSummary[0],oldSummary[0].replace(/\s*\{homeControls\}$/,''),'MOVE_SUMMARY');
 const earnings=navDef.match(/to\s*:\s*(['"])\/motorista\/ganhos\1\s*,\s*label\s*:\s*(['"])(Financeiro|Ganhos)\2/);
 assert(earnings,'EARNINGS_LABEL');
 if(earnings[3]==='Financeiro')menu=once(menu,earnings[0],earnings[0].replace('Financeiro','Ganhos'),'EARNINGS_LABEL_REPLACE');
 for(const marker of ['data-apois-driver-sidebar-profile-v3','profile?.rating','profile?.total_ratings','handleSwitchPartnerProfile','onLogout','onOpenChange={onOpenChange}','onClick={() => openOperationalTool("calls")}','onClick={() => openOperationalTool("status")}'])assert(menu.includes(marker),'PRESERVE_'+marker.replace(/[^a-zA-Z]/g,'').slice(0,36));
 const extra=`
/* APOIS_DRIVER_MENU_BHO381 — scoped to the driver drawer, preserving Radix semantics. */
[data-apois-driver-menu-bho381]{gap:0!important;}
[data-apois-driver-menu-bho381] [data-apois-driver-menu-header-v5]{padding:calc(env(safe-area-inset-top) + 10px) 64px 10px 16px!important;min-height:calc(env(safe-area-inset-top) + 64px);display:flex;justify-content:center;box-sizing:border-box;}
[data-apois-driver-menu-bho381]>button:first-child{top:calc(env(safe-area-inset-top) + 10px)!important;right:12px!important;width:44px!important;height:44px!important;background:#F3F4F6!important;color:#334155!important;opacity:1!important;z-index:2;}
[data-apois-driver-menu-bho381] [data-apois-driver-menu-scroll-v5]{padding:12px 16px max(24px,calc(env(safe-area-inset-bottom) + 16px))!important;}
[data-apois-driver-menu-bho381] [data-apois-driver-menu-scroll-v5]> :not([hidden])~:not([hidden]){margin-top:12px!important;}
[data-apois-driver-menu-bho381] [data-apois-driver-sidebar-profile-v3]{align-items:center;padding:12px!important;border-radius:16px!important;box-shadow:none!important;}
[data-apois-driver-menu-bho381] [data-apois-driver-sidebar-profile-v3]>div:first-child{width:56px!important;height:56px!important;box-shadow:none!important;}
[data-apois-driver-menu-nav-bho381]{display:grid;gap:16px;}
[data-apois-driver-menu-group-bho381]>h2{margin:0 0 6px;padding:0 3px;color:#475569;font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;}
[data-apois-driver-menu-list-bho381]{border:1px solid #E5E7EB;border-radius:14px;background:#fff;}
[data-apois-driver-menu-bho381] [data-apois-driver-menu-list-bho381] .driver-menu-link:focus-visible{position:relative;z-index:1;outline-offset:-2px!important;}
[data-apois-driver-menu-bho381] [data-apois-driver-menu-list-bho381] .driver-menu-link{min-height:48px!important;gap:10px!important;padding:7px 10px!important;border:0!important;border-radius:0!important;box-shadow:none!important;}
[data-apois-driver-menu-bho381] [data-apois-driver-menu-list-bho381] .driver-menu-link+.driver-menu-link{border-top:1px solid #F1F5F9!important;}
[data-apois-driver-menu-bho381] [data-apois-driver-menu-list-bho381] .driver-menu-link>:first-child{width:32px!important;height:32px!important;border-radius:9px!important;box-shadow:none!important;}
[data-apois-driver-menu-bho381] [data-apois-driver-menu-list-bho381] .driver-menu-link p:first-child,[data-apois-driver-menu-bho381] [data-apois-driver-menu-list-bho381] .driver-menu-link span.block:first-child{font-size:13px!important;font-weight:600!important;}
[data-apois-driver-menu-bho381] [data-apois-driver-menu-list-bho381] .driver-menu-link p:nth-child(2),[data-apois-driver-menu-bho381] [data-apois-driver-menu-list-bho381] .driver-menu-link span.block:nth-child(2){font-size:11px!important;line-height:15px!important;}
[data-apois-driver-menu-bho381] [data-apois-driver-menu-list-bho381] .driver-menu-active{background:#FFF1F2!important;}
/* APOIS_BHO390_IDLE_CONTROL_SEPARATION — independent safe-area anchors; map only. */
[data-apois-driver-main-map-owner][data-apois-fullscreen-navigation="true"][data-apois-driver-idle="true"] :is([data-apois-driver-idle-menu],[data-apois-driver-availability-bho381]){
 position:absolute!important;top:calc(env(safe-area-inset-top) + 10px)!important;bottom:auto!important;
 margin:0!important;box-sizing:border-box!important;transform:none!important;
 --tw-translate-x:0px!important;--tw-translate-y:0px!important;pointer-events:auto!important;z-index:40!important;
}
[data-apois-driver-main-map-owner][data-apois-fullscreen-navigation="true"][data-apois-driver-idle="true"] [data-apois-driver-idle-menu]{
 left:max(12px,env(safe-area-inset-left))!important;right:auto!important;width:48px!important;height:48px!important;
}
[data-apois-driver-main-map-owner][data-apois-fullscreen-navigation="true"][data-apois-driver-idle="true"] [data-apois-driver-availability-bho381]{
 left:auto!important;right:max(12px,env(safe-area-inset-right))!important;width:max-content!important;
 min-width:44px!important;min-height:44px!important;max-width:calc(100% - max(12px,env(safe-area-inset-left)) - 48px - 12px - max(12px,env(safe-area-inset-right)))!important;
 white-space:nowrap;
}
`;
 return {route,menu,css:css+extra};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const root=realpathSync(process.argv[2]);
 if(!root.replaceAll('\\','/').endsWith('/.work/partner-motorista'))throw Error('BHO381_WORKSPACE_REJECTED');
 const paths=['src/routes/motorista.app.tsx','src/components/DriverSideMenu.tsx','src/styles.css'].map(p=>join(root,p));
 for(const p of paths){const st=lstatSync(p);if(!st.isFile()||st.isSymbolicLink()||st.size>4*1024*1024||!realpathSync(p).startsWith(root+'/'))throw Error('BHO381_INPUT_REJECTED');}
 let result;
 try {result=patchMenuBho381(...paths.map(p=>readFileSync(p,'utf8')));}
 catch(error){
   // Only an assertion category, never source, stack or environment values.
   const reason=error instanceof Error&&/^BHO381_MENU_[A-Za-z0-9_]{1,70}$/.test(error.message)?error.message:"BHO381_MENU_UNCLASSIFIED";
   console.error("BHO382_REJECTED_"+reason);
   process.exit(1);
 }
 for(const [i,k] of ['route','menu','css'].entries())writeFileSync(paths[i],result[k]);
 console.log('BHO381_DRIVER_MENU_AND_MAP_SWITCH_APPLIED_NO_APK');
}
