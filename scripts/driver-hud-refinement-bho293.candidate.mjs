// BHO293 first refinement candidate, after complete BHO291 Driver composition only.
// No application to released source, build, signing, deployment, or ledger changes.
// Existing automatic refresh remains; proximity and retention logic are separate mandatory work.
export function patchDriverHudBho293(route,css){
 const replace=(old,next,count)=>{if(route.split(old).length!==count+1)throw Error("BHO293 anchor drift: "+old.slice(0,80));route=route.replaceAll(old,()=>next)};
 const retry='{(routeStatus==="Rota indisponível"||routeStatus==="Rota sem instruções válidas"||routeStatus==="Localizando veículo na rota")&&<div className="mb-1 flex justify-end"><button type="button" onClick={onRetryRoute} className="min-h-11 rounded-xl border border-[#E5E7EB] bg-white px-3 text-sm font-bold text-[#B91C1C] shadow-sm">Tentar rota</button></div>}';
 if(css.includes("APOIS_DRIVER_HUD_BHO293"))throw Error("BHO293 already applied");
 // The guidance banner owns waiting/error status. A missing estimate is not evidence of unavailable routing.
 replace(retry,"",2);
 replace("          onRetryRoute={()=>setRoadRetryNonce(n=>n+1)}\n","",2);
 replace("  onRetryRoute,\n","",2);
 replace("  onRetryRoute:()=>void;\n","",2);
 replace("const [roadRetryNonce,setRoadRetryNonce]=useState(0);","const [roadRetryNonce]=useState(0);",1);
 replace('legKm===null?"Rota rodoviária indisponível":legKm<1?','legKm===null?null:legKm<1?',2);
 if(route.includes("Tentar rota</button>")||route.includes("onRetryRoute"))throw Error("BHO293 unexpected remaining manual retry");
 // BHO324 physical 14035: Tailwind v4 uses independent CSS translate.
 // Remove both old centering utilities, not just the transform property.
 replace('className="pointer-events-none fixed left-1/2 z-40 w-full max-w-md -translate-x-1/2 px-3"',
         'className="pointer-events-none absolute inset-x-0 z-40 w-full"',2);
 const style=`
/* APOIS_DRIVER_HUD_BHO293 — only active Motorista navigation */
[data-apois-driver-main-map-owner][data-apois-fullscreen-navigation="true"] :is([data-apois-qa221-pickup-hud],[data-apois-qa221-trip-hud]){
 position:absolute!important;left:0!important;right:0!important;top:0!important;
 transform:none!important;width:100%!important;max-width:none!important;
 box-sizing:border-box!important;margin:0!important;padding:0!important;
 border:0!important;border-radius:0!important;box-shadow:0 2px 8px #0002!important;
 background:#fff!important;overflow:hidden!important;
 padding-top:max(36px,env(safe-area-inset-top))!important;
 padding-left:env(safe-area-inset-left)!important;padding-right:env(safe-area-inset-right)!important;
}
[data-apois-driver-main-map-owner][data-apois-fullscreen-navigation="true"] [data-apois-nav-guidance-v2]{
 border-radius:0!important;margin:0!important;box-shadow:none!important;
 background:#9e1119!important;color:#fff!important;
}
[data-apois-driver-main-map-owner][data-apois-fullscreen-navigation="true"] [data-apois-nav-guidance-v2]>div:first-child{
 min-height:60px!important;padding:8px 14px!important;
}
/* APOIS_DRIVER_HUD_BHO324 — physical 14035 full-width navigation regression */
[data-apois-driver-main-map-owner][data-apois-fullscreen-navigation="true"] :is([data-apois-qa221-pickup-hud],[data-apois-qa221-trip-hud]){
 position:absolute!important;inset:0 0 auto 0!important;width:100%!important;max-width:none!important;
 translate:0px 0px!important;transform:none!important;--tw-translate-x:0px!important;--tw-translate-y:0px!important;
 margin:0!important;padding:0!important;padding-top:max(36px,env(safe-area-inset-top))!important;
 padding-inline:env(safe-area-inset-left) env(safe-area-inset-right)!important;box-sizing:border-box!important;border-radius:0!important;
}
[data-apois-driver-main-map-owner][data-apois-fullscreen-navigation="true"] :is([data-apois-qa221-pickup-hud],[data-apois-qa221-trip-hud])>div{
 width:100%!important;max-width:none!important;min-width:0!important;box-sizing:border-box!important;
 margin:0!important;padding:0!important;border:0!important;border-radius:0!important;box-shadow:none!important;background:#fff!important;
}
[data-apois-driver-main-map-owner][data-apois-fullscreen-navigation="true"] [data-apois-nav-guidance-v2]{
 width:100%!important;min-width:0!important;max-width:100%!important;margin:0!important;border-radius:0!important;box-sizing:border-box!important;
}
[data-apois-driver-main-map-owner][data-apois-fullscreen-navigation="true"] [data-apois-nav-guidance-v2] :is(p,span){overflow-wrap:anywhere;}
[data-apois-driver-main-map-owner][data-apois-fullscreen-navigation="true"] :is([data-apois-qa221-pickup-hud],[data-apois-qa221-trip-hud])>div>div.flex.min-h-10{padding-inline:12px;}
`;
 return {route,css:css+"\n"+style};
}
