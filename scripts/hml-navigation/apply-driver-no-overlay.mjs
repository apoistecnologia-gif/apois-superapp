// Apply exclusively to disposable Motorista workspace. Keep Entregador behavior and native GPS intact.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,realpathSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const nativePatches=[
  [
    "            prefs.edit().putString(\"activeRole\", role).putBoolean(\"rideActive\", true).apply();",
    "            prefs.edit().putString(\"activeRole\", role).putBoolean(\"rideActive\", true).apply();\n            if (\"motorista\".equals(role)) externalNavigationClosed();"
  ],
  [
    "    public static void externalNavigationLaunched(Context context) {\n        externalNavigatorVisible = true;",
    "    public static void externalNavigationLaunched(Context context) {\n        if (!\"entregador\".equals(context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(\"activeRole\", \"\"))) {\n            externalNavigationClosed();\n            return;\n        }\n        externalNavigatorVisible = true;"
  ],
  [
    "        if (bubble != null || !externalNavigatorVisible || !granted(context)",
    "        // HML: never create an Android overlay for Motorista; Entregador unchanged.\n        if (!\"entregador\".equals(context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(\"activeRole\", \"\"))) {\n            externalNavigationClosed();\n            return;\n        }\n        if (bubble != null || !externalNavigatorVisible || !granted(context)"
  ]
];
const rootPatches=[
  [
    "import { ApoisBubblePermissionGate } from \"../components/ApoisBubblePermissionGate\";\n",
    ""
  ],
  [
    "          {APP_ROLE === \"driver\" ? <ApoisBubblePermissionGate role=\"motorista\" /> : null}\n",
    ""
  ]
];
const routePatches=[
  [
    "ApoisExternalNavigation, ApoisQuickMapButton,",
    "ApoisExternalNavigation,"
  ],
  [
    "      {/* QA239: return to external Google Maps/Waze, never internal routing. */}\n      {active && [\"motorista_a_caminho\",\"motorista_chegou\",\"em_viagem\"].includes(active.status) && (\n        <ApoisQuickMapButton latitude={active.status===\"em_viagem\"?active.destination_lat:active.origin_lat}\n          longitude={active.status===\"em_viagem\"?active.destination_lng:active.origin_lng} />\n      )}\n      {/* MAPA */}",
    "      {/* MAPA */}"
  ]
];
function patch(s,p){for(const [a,b] of p){assert.equal(s.split(a).length,2,'overlay anchor drift: '+a);s=s.replace(a,()=>b)}return s}
export function patchDriverBubble(source){
 const next=patch(source,nativePatches);
 assert.ok(next.includes('wm.addView(container, params);')&&next.includes('br.com.apois.parceiro://module/entregador'));
 assert.equal(next.split('if (!"entregador".equals(context.getSharedPreferences').length,3);
 return next;
}
export function patchDriverOverlayWeb(rootSource,routeSource){
 const root=patch(rootSource,rootPatches),route=patch(routeSource,routePatches);
 assert.ok(root.includes('<DriverPresenceKeeper />')&&root.includes('<DriverNativePermissionsSync />')&&root.includes('<Outlet />'));
 assert.doesNotMatch(root,/ApoisBubblePermissionGate/);
 assert.doesNotMatch(route,/ApoisQuickMapButton/);
 for(const marker of ['onConfirm={submitPin}','onConfirm={handleComplete}','ApoisExternalNavigation','useApoisOperationalNotification'])assert.ok(route.includes(marker),marker);
 return {root,route};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const root=realpathSync(process.argv[2]);assert.ok(root.replaceAll('\\','/').endsWith('/.work/partner-motorista'));
 const rp=resolve(root,'src/routes/__root.tsx'),ap=resolve(root,'src/routes/motorista.app.tsx');
 const next=patchDriverOverlayWeb(readFileSync(rp,'utf8'),readFileSync(ap,'utf8'));
 writeFileSync(rp,next.root);writeFileSync(ap,next.route);
 console.log('DRIVER_OVERLAY_UI_REMOVED_GPS_AND_RIDE_CONTROLS_PRESERVED');
}
