import assert from "node:assert/strict";
import {readFileSync,writeFileSync,realpathSync,existsSync} from "node:fs";
import {resolve,dirname} from "node:path";
import {fileURLToPath} from "node:url";
const root=realpathSync(process.argv[2]),here=dirname(fileURLToPath(import.meta.url));
assert.ok(root.replaceAll("\\","/").endsWith("/.work/partner-motorista"));
const path=resolve(root,"src/lib/notifications/deviceTokenService.ts");
let s=readFileSync(path,"utf8");
const one=(v,a,b)=>{assert.equal(v.split(a).length,2,"driver push scope anchor: "+a);return v.replace(a,()=>b)};
s=one(s,'import { supabase } from "@/integrations/supabase/client";','import { supabase } from "@/integrations/supabase/client";\nimport {pushScope,samePushScope,mayTouchToken,sameRememberedToken,deniedOwnedToken,type PushSessionScope} from "./driver-push-scope";');
s=one(s,'const TOKEN_STORAGE_KEY = "apois.notification.device_token";','const TOKEN_STORAGE_KEY = "apois.notification.device_token";\nconst TOKEN_OWNER_KEY = "apois.notification.device_owner";');
s=one(s,'  permissionStatus: Exclude<DevicePermissionStatus, "denied">,\n): void {','  permissionStatus: Exclude<DevicePermissionStatus, "denied">,\n  owner: string,\n): void {');
s=one(s,'    localStorage.setItem(TOKEN_STORAGE_KEY, safeToken);','    // Invalidate the old owner first: incomplete storage writes fail closed.\n    localStorage.removeItem(TOKEN_OWNER_KEY);\n    localStorage.setItem(TOKEN_STORAGE_KEY, safeToken);');
s=one(s,'    localStorage.setItem(PERMISSION_STORAGE_KEY, validRememberedPermissionStatus(permissionStatus));','    localStorage.setItem(PERMISSION_STORAGE_KEY, validRememberedPermissionStatus(permissionStatus));\n    localStorage.setItem(TOKEN_OWNER_KEY,owner);');
s=one(s,'  permissionStatus: Exclude<DevicePermissionStatus, "denied">;\n} | null {','  permissionStatus: Exclude<DevicePermissionStatus, "denied">;\n  owner: string|null;\n} | null {');
s=one(s,'      token,\n      platform: validPlatform(localStorage.getItem(PLATFORM_STORAGE_KEY)),','      token,\n      owner: localStorage.getItem(TOKEN_OWNER_KEY),\n      platform: validPlatform(localStorage.getItem(PLATFORM_STORAGE_KEY)),');
s=one(s,'function forgetRememberedToken(): void {\n  try {','function forgetRememberedToken(): void {\n  try {\n    localStorage.removeItem(TOKEN_OWNER_KEY);');
s=one(s,'async function hasSession(): Promise<boolean> {','async function readScope():Promise<PushSessionScope|null>{\n  const {data,error}=await supabase.auth.getSession();\n  if(error)throw new Error("notification_session_unavailable");\n  return pushScope(data.session);\n}\n\nasync function hasSession(): Promise<boolean> {');
s=one(s,'export async function registerDeviceToken(input?: Partial<DeviceToken>): Promise<void> {\n  if (!(await hasSession())) return;','export async function registerDeviceToken(input?: Partial<DeviceToken>): Promise<void> {\n  const owner=await readScope();\n  if(!owner)return;');
s=one(s,'      token = validToken(localStorage.getItem(TOKEN_STORAGE_KEY));','      const cached=readRememberedToken();\n      token=mayTouchToken(cached?.owner,owner)?cached?.token??"":"";');
s=one(s,'    await deactivateToken(token);\n    const remembered','    if(!samePushScope(owner,await readScope()))return;\n    await deactivateToken(token);\n    if(!samePushScope(owner,await readScope()))return;\n    const remembered');
const register='  const { error } = await rpcClient.rpc("register_notification_token", {';
assert.equal(s.split(register).length,3);
const i=s.indexOf(register,s.indexOf("export async function registerDeviceToken"));
s=s.slice(0,i)+'  if(!samePushScope(owner,await readScope()))return;\n'+s.slice(i);
s=one(s,'  rememberDeviceToken(token, platform, permissionStatus);','  if(!samePushScope(owner,await readScope()))return;\n  rememberDeviceToken(token, platform, permissionStatus,owner.userId);');
s=one(s,'  const remembered = readRememberedToken();\n  if (!remembered || !(await hasSession())) return;','  const remembered = readRememberedToken();\n  const owner=await readScope();\n  if(!remembered||!mayTouchToken(remembered.owner,owner))return;');
const j=s.indexOf(register,s.indexOf("export async function touchCurrentDevice"));
assert.ok(j>0);
s=s.slice(0,j)+'  if(!samePushScope(owner,await readScope()))return;\n'+s.slice(j);

 // HML: denial, logout and cleanup must never operate on an unowned cache.
 const denialStart=s.indexOf('  // O fluxo real de FCM');
 const denialEnd=s.indexOf('  const deviceId = clean(input?.device_id',denialStart);
 assert.ok(denialStart>0&&denialEnd>denialStart);
 assert.ok(s.slice(denialStart,denialEnd).includes('await deactivateToken(token)'));
 s=s.slice(0,denialStart)+`  const permissionStatus = validPermissionStatus(input?.permission_status);
  if (permissionStatus === "denied") {
    const remembered=readRememberedToken();
    const denied=deniedOwnedToken(remembered,owner,platform,token);
    if(!denied||!samePushScope(owner,await readScope()))return;
    if(!sameRememberedToken(remembered,readRememberedToken()))return;
    await deactivateToken(denied);
    if(!samePushScope(owner,await readScope()))return;
    if(sameRememberedToken(remembered,readRememberedToken()))forgetRememberedToken();
    return;
  }
  // Web fallback must not reuse a native token or a token owned by another account.
  if(!token&&platform==="web"){
    const cached=readRememberedToken();
    token=cached?.platform==="web"&&mayTouchToken(cached.owner,owner)?cached.token:randomId();
  }
  if(!token)return;

`+s.slice(denialEnd);
 const logoutStart=s.indexOf('export async function unregisterCurrentDevice(): Promise<void> {');
 const logoutEnd=s.indexOf('\n/**',logoutStart);
 assert.ok(logoutStart>0&&logoutEnd>logoutStart);
 assert.ok(s.slice(logoutStart,logoutEnd).includes('await deactivateToken(remembered.token)'));
 s=s.slice(0,logoutStart)+`export async function unregisterCurrentDevice(): Promise<void> {
  const remembered=readRememberedToken();
  if(!remembered)return;
  const owner=await readScope();
  if(!owner||!mayTouchToken(remembered.owner,owner)){
    // No authority to revoke an unknown or foreign token. Clear only the same local snapshot.
    if(sameRememberedToken(remembered,readRememberedToken()))forgetRememberedToken();
    return;
  }
  if(!samePushScope(owner,await readScope()))return;
  if(!sameRememberedToken(remembered,readRememberedToken()))return;
  await deactivateToken(remembered.token);
  if(!samePushScope(owner,await readScope()))return;
  if(sameRememberedToken(remembered,readRememberedToken()))forgetRememberedToken();
}
`+s.slice(logoutEnd);
 s=one(s,'export async function unregisterAllDevices(): Promise<void> {\n  if (!(await hasSession())) {\n    forgetRememberedToken();\n    return;\n  }','export async function unregisterAllDevices(): Promise<void> {\n  const remembered=readRememberedToken();\n  const owner=await readScope();\n  if(!owner){\n    if(sameRememberedToken(remembered,readRememberedToken()))forgetRememberedToken();\n    return;\n  }');
 s=one(s,'  for (const token of tokens) {\n    await deactivateToken(token);\n  }\n  forgetRememberedToken();','  for (const token of tokens) {\n    if(!samePushScope(owner,await readScope()))throw new Error("notification_session_changed");\n    await deactivateToken(token);\n  }\n  if(!samePushScope(owner,await readScope()))throw new Error("notification_session_changed");\n  if(sameRememberedToken(remembered,readRememberedToken()))forgetRememberedToken();');
 s=one(s,'async function hasSession(): Promise<boolean> {\n  const { data, error } = await supabase.auth.getSession();\n  if (error) throw new Error("notification_session_unavailable");\n  return Boolean(data.session);\n}\n\n','');

// Native registration is armed only by an authenticated permission flow.
// An epoch invalidates pending callbacks after local revocation or a session change.
s=one(s,'deniedOwnedToken,type PushSessionScope} from "./driver-push-scope";','deniedOwnedToken,nativePushEpoch,type NativePushIntent,type PushSessionScope} from "./driver-push-scope";');
s=one(s,'async function readScope():Promise<PushSessionScope|null>{','export async function readScope():Promise<PushSessionScope|null>{');
s=one(s,'export async function registerDeviceToken(input?: Partial<DeviceToken>): Promise<void> {\n  const owner=await readScope();\n  if(!owner)return;','export async function registerDeviceToken(input?: Partial<DeviceToken>, intent?:NativePushIntent): Promise<void> {\n  const epoch=intent?.epoch??nativePushEpoch.capture();\n  const owner=await readScope();\n  if(!owner||!nativePushEpoch.isCurrent(epoch)||(intent&&!samePushScope(intent.scope,owner)))return;\n  const stillOwnsRegistration=async()=>{const current=await readScope();return nativePushEpoch.isCurrent(epoch)&&samePushScope(owner,current);};');
const registerStart=s.indexOf('export async function registerDeviceToken(');
const registerEnd=s.indexOf('export async function unregisterCurrentDevice()',registerStart);
assert.ok(registerStart>0&&registerEnd>registerStart);
let registration=s.slice(registerStart,registerEnd);
assert.equal(registration.split('samePushScope(owner,await readScope())').length,5);
registration=registration.replaceAll('samePushScope(owner,await readScope())','(await stillOwnsRegistration())');
s=s.slice(0,registerStart)+registration+s.slice(registerEnd);
s=one(s,'export async function unregisterCurrentDevice(): Promise<void> {\n  const remembered','export async function unregisterCurrentDevice(): Promise<void> {\n  nativePushEpoch.invalidate();\n  const remembered');
s=one(s,'export async function unregisterAllDevices(): Promise<void> {\n  const remembered','export async function unregisterAllDevices(): Promise<void> {\n  nativePushEpoch.invalidate();\n  const remembered');
s=one(s,'export async function touchCurrentDevice(): Promise<void> {\n  const remembered','export async function touchCurrentDevice(): Promise<void> {\n  const epoch=nativePushEpoch.capture();\n  const remembered');
s=one(s,'  if(!remembered||!mayTouchToken(remembered.owner,owner))return;\n\n  const deviceId','  if(!remembered||!owner||!mayTouchToken(remembered.owner,owner)||remembered.platform!==detectPlatform()||!nativePushEpoch.isCurrent(epoch))return;\n  if(remembered.platform!=="web"){\n    const {loadDriverPrefs}=await import("@/lib/driverPrefs");\n    if(!(await loadDriverPrefs(owner.userId)).push)return;\n    const {PushNotifications}=await import("@capacitor/push-notifications");\n    const permission=await PushNotifications.checkPermissions();\n    if(permission.receive!=="granted"){\n      if(permission.receive==="denied")await registerDeviceToken({permission_status:"denied",platform:remembered.platform},{scope:owner,epoch});\n      return;\n    }\n  }\n\n  const deviceId');
const touchStart=s.indexOf('export async function touchCurrentDevice()');
assert.ok(touchStart>0);
s=s.slice(0,touchStart)+one(s.slice(touchStart),'if(!samePushScope(owner,await readScope()))return;','if(!samePushScope(owner,await readScope())||!nativePushEpoch.isCurrent(epoch)||!sameRememberedToken(remembered,readRememberedToken()))return;');
const nativePath=resolve(root,"src/lib/nativeBridge.ts");
let bridge=readFileSync(nativePath,"utf8");
bridge=one(bridge,'import { registerDeviceToken } from "@/lib/notifications/deviceTokenService";','import { registerDeviceToken,readScope } from "@/lib/notifications/deviceTokenService";\nimport {nativePushEpoch,nativePushIntentMatches,samePushScope,type NativePushIntent} from "@/lib/notifications/driver-push-scope";');
bridge=one(bridge,'  pushEnabled?: boolean;\n};','  pushEnabled?: boolean;\n  expectedUserId?:string;\n};');
bridge=one(bridge,'let inFlightWantsPush = false;','let inFlightWantsPush = false;\nlet inFlightEpoch=-1;\nlet inFlightUserId:string|undefined;\nlet registrationIntent:NativePushIntent|null=null;');
bridge=one(bridge,'  const wantsPush = options.pushEnabled !== false;','  // Calls that only warm up geolocation cannot opt into FCM.\n  const wantsPush = options.pushEnabled === true;\n  if(options.pushEnabled===false)nativePushEpoch.invalidate();\n  const epoch=nativePushEpoch.capture();\n  const expectedUserId=options.expectedUserId;');
bridge=one(bridge,'    if (!wantsPush || inFlightWantsPush || !ENABLE_NATIVE_PUSH) return postAuthInFlight;','    if(!wantsPush||!ENABLE_NATIVE_PUSH)return postAuthInFlight.then(current=>({...current,push:"disabled"}));\n    if(inFlightWantsPush&&inFlightEpoch===epoch&&inFlightUserId===expectedUserId)return postAuthInFlight;');
bridge=one(bridge,'      push: await setupPushSafely(),','      push: await setupPushSafely(epoch,expectedUserId),');
bridge=one(bridge,'  inFlightWantsPush = wantsPush;\n  postAuthInFlight','  inFlightWantsPush = wantsPush;\n  inFlightEpoch=epoch;\n  inFlightUserId=expectedUserId;\n  postAuthInFlight');
bridge=one(bridge,'        ? await setupPushSafely()\n        : "disabled";','        ? await setupPushSafely(epoch,expectedUserId)\n        : "disabled";');
bridge=one(bridge,'    inFlightWantsPush = false;\n  });','    inFlightWantsPush = false;\n    inFlightEpoch=-1;\n    inFlightUserId=undefined;\n  });');
bridge=one(bridge,'    if (!value) return;\n    void registerDeviceToken({ token: value }).catch((error) => {','    const intent=registrationIntent;\n    if(!value||!intent||!nativePushEpoch.isCurrent(intent.epoch))return;\n    void (async()=>{\n      if(!nativePushIntentMatches(intent,await readScope(),nativePushEpoch.capture()))return;\n      const permission=await PushNotifications.checkPermissions();\n      if(registrationIntent!==intent||!nativePushIntentMatches(intent,await readScope(),nativePushEpoch.capture()))return;\n      if(permission.receive!=="granted"){\n        if(permission.receive==="denied")await registerDeviceToken({permission_status:"denied"},intent);\n        return;\n      }\n      await registerDeviceToken({token:value,permission_status:"granted"},intent);\n    })().catch((error) => {');
bridge=one(bridge,'async function setupPushSafely(): Promise<NativePermissionState> {\n  try {\n    return await setupPush();','async function setupPushSafely(epoch=nativePushEpoch.capture(),expectedUserId?:string): Promise<NativePermissionState> {\n  try {\n    return await setupPush(epoch,expectedUserId);');
bridge=one(bridge,'async function setupPush(): Promise<NativePermissionState> {\n  await ensurePushListeners();','async function setupPush(epoch:number,expectedUserId?:string): Promise<NativePermissionState> {\n  const scope=await readScope();\n  if(!scope||(expectedUserId&&scope.userId!==expectedUserId)||!nativePushEpoch.isCurrent(epoch))return "disabled";\n  const intent:NativePushIntent={scope,epoch};\n  const current=async()=>nativePushIntentMatches(intent,await readScope(),nativePushEpoch.capture());\n  await ensurePushListeners();\n  if(!(await current()))return "disabled";');
bridge=one(bridge,'  let perm = await PushNotifications.checkPermissions();\n  if (perm.receive === "prompt" || perm.receive === "prompt-with-rationale") {','  let perm = await PushNotifications.checkPermissions();\n  if(!(await current()))return "disabled";\n  if (perm.receive === "prompt" || perm.receive === "prompt-with-rationale") {');
bridge=one(bridge,'  if (perm.receive !== "granted") return "denied";\n\n  await ensureDriverRideChannel();\n\n  try {\n    await PushNotifications.register();\n    return "granted";','  if(!(await current()))return "disabled";\n  if(perm.receive!=="granted"){\n    if(perm.receive==="denied")await registerDeviceToken({permission_status:"denied"},intent);\n    return "denied";\n  }\n  await ensureDriverRideChannel();\n  if(!(await current()))return "disabled";\n  registrationIntent=intent;\n  try {\n    await PushNotifications.register();\n    return (await current())?"granted":"disabled";');
bridge=one(bridge,'  } catch (error) {\n    if (import.meta.env.DEV) {\n      console.warn("[native] PushNotifications.register falhou; app segue sem push", error);','  } catch (error) {\n    if(registrationIntent===intent)registrationIntent=null;\n    if (import.meta.env.DEV) {\n      console.warn("[native] PushNotifications.register falhou; app segue sem push", error);');
// Do not add duplicate listener registrations or call shared FCM unregister().
assert.ok(!bridge.includes("PushNotifications.unregister()"));
const syncPath=resolve(root,"src/components/DriverNativePermissionsSync.tsx");
let sync=readFileSync(syncPath,"utf8");
sync=one(sync,'import { requestPostAuthPermissions } from "@/lib/nativeBridge";','import { requestPostAuthPermissions } from "@/lib/nativeBridge";\nimport {nativePushEpoch} from "@/lib/notifications/driver-push-scope";');
sync=one(sync,'    let lastSyncedUserId: string | null = null;','    let lastSyncedUserId: string | null = null;\n    let observedUserId:string|null=null;\n    let sequence=0;\n    const observe=(userId:string|null)=>{\n      if(observedUserId!==userId){observedUserId=userId;lastSyncedUserId=null;sequence+=1;nativePushEpoch.invalidate();}\n    };');
sync=one(sync,'      if (!active || !normalizedUserId) return;\n      if (!force','      if (!active || !normalizedUserId) return;\n      observe(normalizedUserId);\n      if (!force');
sync=one(sync,'      pendingTimer = window.setTimeout(() => {','      const ticket=++sequence;\n      const epoch=nativePushEpoch.capture();\n      pendingTimer = window.setTimeout(() => {');
sync=one(sync,'          .then((prefs) => requestPostAuthPermissions({ pushEnabled: prefs.push }))','          .then(async(prefs)=>{\n            const {data,error}=await supabase.auth.getSession();\n            if(error||!active||ticket!==sequence||!nativePushEpoch.isCurrent(epoch)||data.session?.user.id!==normalizedUserId)return;\n            await requestPostAuthPermissions({pushEnabled:prefs.push,expectedUserId:normalizedUserId});\n          })');
sync=one(sync,'        if (!userId) {\n          lastSyncedUserId = null;','        if (!userId) {\n          observe(null);\n          lastSyncedUserId = null;');
sync=one(sync,'      if (!session?.user?.id) {\n        lastSyncedUserId = null;','      if (!session?.user?.id) {\n        observe(null);\n        lastSyncedUserId = null;');
sync=one(sync,'      const force = event === "SIGNED_IN" || event === "USER_UPDATED";','      const force = event === "SIGNED_IN" || event === "USER_UPDATED" || event === "TOKEN_REFRESHED";');
sync=one(sync,'if (document.visibilityState === "visible") void syncCurrentSession();','if (document.visibilityState === "visible") void syncCurrentSession(true);');
sync=one(sync,'    document.addEventListener("visibilitychange", onVisibilityChange);','    document.addEventListener("visibilitychange", onVisibilityChange);\n    const onOnline=()=>void syncCurrentSession(true);\n    window.addEventListener("online",onOnline);');
sync=one(sync,'      active = false;\n      if (pendingTimer','      active = false;\n      sequence+=1;\n      nativePushEpoch.invalidate();\n      window.removeEventListener("online",onOnline);\n      if (pendingTimer');
writeFileSync(nativePath,bridge);
writeFileSync(syncPath,sync);
console.log("APOIS_DRIVER_NATIVE_PUSH_INTENT_AND_RECONNECT_GUARD_PATCHED");

// HML: enumerate all owned active tokens before global revocation; preserve local-only logout.
s=one(s,'deniedOwnedToken,nativePushEpoch,type NativePushIntent','deniedOwnedToken,nativePushEpoch,collectActiveTokens,type NativePushIntent');
s=one(s,'  const { data, error } = await supabase\n    .from("user_notification_tokens")\n    .select("token")\n    .eq("is_active", true)\n    .limit(100);\n  if (error) throw new Error("notification_tokens_lookup_failed");\n\n  const tokens = Array.from(\n    new Set(\n      (data ?? [])\n        .map((row) => validToken(row.token))\n        .filter((token): token is string => Boolean(token)),\n    ),\n  );','  const tokens=await collectActiveTokens(async(from,to)=>{\n    if(!samePushScope(owner,await readScope()))throw Error("notification_session_changed");\n    const {data,error,count}=await supabase.from("user_notification_tokens").select("id,token",{count:"exact"}).eq("is_active",true).order("id",{ascending:true}).range(from,to);\n    if(error||!data)throw Error("notification_tokens_lookup_failed");\n    return {rows:data.map(row=>({id:row.id,token:validToken(row.token)})),count};\n  });');
const signoutPath=resolve(root,"src/lib/driverLocalSignOut.ts");
let signout=readFileSync(signoutPath,"utf8");
signout=one(signout,'import { supabase } from "@/integrations/supabase/client";','import { supabase } from "@/integrations/supabase/client";\nimport {unregisterCurrentDevice} from "@/lib/notifications/deviceTokenService";\nimport {nativePushEpoch,boundedRevocation} from "@/lib/notifications/driver-push-scope";');
signout=one(signout,'  let signOutError: unknown = null;','  // Disarm callbacks before attempting remote revocation; do not trap offline logout.\n  nativePushEpoch.suspend();\n  try {\n  const revocation=await boundedRevocation(()=>unregisterCurrentDevice());\n  if(revocation==="unconfirmed"&&import.meta.env.DEV)console.warn("[APOIS] revogação push não confirmada no logout local");\n  let signOutError: unknown = null;');
signout=one(signout,'  window.location.replace(destination);\n}','  window.location.replace(destination);\n  } catch(error){nativePushEpoch.resume();throw error;}\n}');
writeFileSync(signoutPath,signout);
// Persist only the push toggle immediately; unrelated preferences retain their existing Save behavior.
const prefsPath=resolve(root,"src/lib/driverPrefs.ts");
let prefsSource=readFileSync(prefsPath,"utf8");
prefsSource=one(prefsSource,'export function openNavigationApp(','export async function saveDriverPushPreference(userId:string,push:boolean):Promise<void>{\n  const stored=await loadDriverPrefs(userId);\n  await saveDriverPrefs(userId,{...stored,push});\n}\n\nexport function openNavigationApp(');
writeFileSync(prefsPath,prefsSource);
const settingsPath=resolve(root,"src/routes/motorista.configuracoes.tsx");
let settings=readFileSync(settingsPath,"utf8");
settings=one(settings,'DEFAULT_DRIVER_PREFS, loadDriverPrefs, saveDriverPrefs, type DriverPrefs,','DEFAULT_DRIVER_PREFS, loadDriverPrefs, saveDriverPrefs, saveDriverPushPreference, type DriverPrefs,');
settings=one(settings,'import { unregisterAllDevices, unregisterCurrentDevice } from "@/lib/notifications/deviceTokenService";','import { unregisterAllDevices, unregisterCurrentDevice,readScope } from "@/lib/notifications/deviceTokenService";\nimport {nativePushEpoch,samePushScope} from "@/lib/notifications/driver-push-scope";');
settings=one(settings,'requestPostAuthPermissions({ pushEnabled: loadedPrefs.push })','requestPostAuthPermissions({ pushEnabled: loadedPrefs.push,expectedUserId:data.user.id })');
settings=one(settings,'  async function handleEnablePush() {\n    if (requestingPush) return;','  async function handleEnablePush() {\n    if (requestingPush||!userId) return;');
settings=one(settings,'      if (isNative()) {\n        const result = await requestPostAuthPermissions({ pushEnabled: true });\n        if (result.push === "granted") {','      const scope=await readScope();\n      if(scope?.userId!==userId)throw Error("Sessão alterada.");\n      if (isNative()) {\n        const result = await requestPostAuthPermissions({ pushEnabled: true,expectedUserId:userId });\n        if(!samePushScope(scope,await readScope()))throw Error("Sessão alterada.");\n        if (result.push === "granted") {\n          await saveDriverPushPreference(userId,true);');
settings=one(settings,'          toast.success("Notificações ativadas.");','          toast.success("Permissão concedida. A entrega depende do registro do aparelho.");');
settings=one(settings,'      if (result === "granted") {\n        update("push", true);\n        toast.success("Notificações ativadas.");','      if(!samePushScope(scope,await readScope()))throw Error("Sessão alterada.");\n      if (result === "granted") {\n        await saveDriverPushPreference(userId,true);\n        update("push", true);\n        toast.success("Permissão de notificações concedida.");');
settings=one(settings,'  async function handleDisablePush() {\n    if (requestingPush) return;','  async function handleDisablePush() {\n    if (requestingPush||!userId) return;\n    nativePushEpoch.invalidate();');
settings=one(settings,'      await unregisterCurrentDevice();\n      toast.success("Notificações push desativadas neste dispositivo. Salve para manter esta preferência.");','      const scope=await readScope();\n      if(scope?.userId!==userId)throw Error("Sessão alterada.");\n      await saveDriverPushPreference(userId,false);\n      if(!samePushScope(scope,await readScope()))throw Error("Sessão alterada.");\n      await unregisterCurrentDevice();\n      toast.success("Preferência de push desativada e revogação solicitada.");');
settings=one(settings,'      toast.error("Não foi possível desativar as notificações push agora.");','      toast.error("Não foi possível confirmar a revogação do push. Verifique a conexão e tente novamente.");');
settings=one(settings,'          const result = await requestPostAuthPermissions({ pushEnabled: true });','          const result = await requestPostAuthPermissions({ pushEnabled: true,expectedUserId:userId });');
settings=one(settings,'      let nextPrefs = prefs;','      const scope=await readScope();\n      if(scope?.userId!==userId)throw Error("Sessão alterada.");\n      let nextPrefs = prefs;');
settings=one(settings,'        await unregisterCurrentDevice();\n      }\n      await saveDriverPrefs(userId, nextPrefs);','        nativePushEpoch.invalidate();\n        await saveDriverPushPreference(userId,false);\n        if(!samePushScope(scope,await readScope()))throw Error("Sessão alterada.");\n        await unregisterCurrentDevice();\n      }\n      if(!samePushScope(scope,await readScope()))throw Error("Sessão alterada.");\n      await saveDriverPrefs(userId, nextPrefs);');
writeFileSync(settingsPath,settings);
console.log("APOIS_DRIVER_LOCAL_LOGOUT_AND_PERSISTED_PUSH_PREFERENCE_PATCHED");

// Do not silently treat missing cache as proof that this device has no active token.
s=one(s,'nativePushEpoch,collectActiveTokens,type NativePushIntent','nativePushEpoch,collectActiveTokens,ownedDeviceRevocationPlan,type NativePushIntent');
const revokeStart=s.indexOf('export async function unregisterCurrentDevice(): Promise<void> {');
const revokeEnd=s.indexOf('\n/**',revokeStart);
assert.ok(revokeStart>0&&revokeEnd>revokeStart);
s=s.slice(0,revokeStart)+`export async function unregisterCurrentDevice(expected?:PushSessionScope): Promise<void> {
  const owner=await readScope();
  if(expected&&!samePushScope(expected,owner))throw Error("notification_session_changed");
  nativePushEpoch.invalidate();
  const remembered=readRememberedToken();
  if(!owner)return;
  const platform=detectPlatform();
  let existingId="";
  try{existingId=clean(localStorage.getItem(DEVICE_ID_KEY),MAX_DEVICE_ID_LENGTH);}catch{}
  const plan=ownedDeviceRevocationPlan(remembered,owner,platform,existingId);
  const targets=new Set<string>();
  if(plan.cachedToken)targets.add(plan.cachedToken);
  if(plan.deviceId){
    const deviceId=plan.deviceId;
    const found=await collectActiveTokens(async(from,to)=>{
      if(!samePushScope(owner,await readScope()))throw Error("notification_session_changed");
      const {data,error,count}=await supabase.from("user_notification_tokens").select("id,token",{count:"exact"}).eq("is_active",true).eq("platform",platform).eq("device_id",deviceId).order("id",{ascending:true}).range(from,to);
      if(error||!data)throw Error("notification_tokens_lookup_failed");
      return {rows:data.map(row=>({id:row.id,token:validToken(row.token)})),count};
    });
    for(const token of found)targets.add(token);
  }
  for(const token of targets){
    if(!samePushScope(owner,await readScope()))throw Error("notification_session_changed");
    await deactivateToken(token);
  }
  if(!samePushScope(owner,await readScope()))throw Error("notification_session_changed");
  if(mayTouchToken(remembered?.owner,owner)&&sameRememberedToken(remembered,readRememberedToken()))forgetRememberedToken();
}
`+s.slice(revokeEnd);
s=one(s,'    if(!(await loadDriverPrefs(owner.userId)).push)return;','    if(!(await loadDriverPrefs(owner.userId)).push){await unregisterCurrentDevice(owner);return;}');
s=one(s,'    if(!denied||!(await stillOwnsRegistration()))return;\n    if(!sameRememberedToken(remembered,readRememberedToken()))return;','    if(!(await stillOwnsRegistration()))return;\n    if(!denied){await unregisterCurrentDevice(owner);return;}\n    if(!sameRememberedToken(remembered,readRememberedToken()))return;');
// Reload the embedded document after hash-only navigation; a hash change alone preserves JS/Auth memory.
signout=one(signout,'  window.location.replace(destination);','  window.location.replace(destination);\n  if(embedded)window.location.reload();');
writeFileSync(signoutPath,signout);
bridge=one(bridge,'import { registerDeviceToken,readScope } from "@/lib/notifications/deviceTokenService";','import { registerDeviceToken,readScope,unregisterCurrentDevice } from "@/lib/notifications/deviceTokenService";\nimport {loadDriverPrefs} from "@/lib/driverPrefs";');
bridge=one(bridge,'  const intent:NativePushIntent={scope,epoch};\n  const current=','  if(!(await loadDriverPrefs(scope.userId)).push){await unregisterCurrentDevice(scope);return "disabled";}\n  const intent:NativePushIntent={scope,epoch};\n  const current=');
bridge=one(bridge,'      await registerDeviceToken({token:value,permission_status:"granted"},intent);','      if(!(await loadDriverPrefs(intent.scope.userId)).push)return;\n      if(registrationIntent!==intent||!nativePushIntentMatches(intent,await readScope(),nativePushEpoch.capture()))return;\n      await registerDeviceToken({token:value,permission_status:"granted"},intent);');
writeFileSync(nativePath,bridge);
sync=one(sync,'import {nativePushEpoch} from "@/lib/notifications/driver-push-scope";','import {nativePushEpoch,pushScope} from "@/lib/notifications/driver-push-scope";\nimport {unregisterCurrentDevice} from "@/lib/notifications/deviceTokenService";');
sync=one(sync,'            await requestPostAuthPermissions({pushEnabled:prefs.push,expectedUserId:normalizedUserId});','            const scope=pushScope(data.session);\n            if(!scope)return;\n            if(!prefs.push)void unregisterCurrentDevice(scope).catch(error=>{if(import.meta.env.DEV)console.warn("[APOIS] revogação push pendente",error);});\n            await requestPostAuthPermissions({pushEnabled:prefs.push,expectedUserId:normalizedUserId});');
writeFileSync(syncPath,sync);
settings=one(settings,'      if (isNative()) {\n        const result = await requestPostAuthPermissions({ pushEnabled: true,expectedUserId:userId });\n        if(!samePushScope(scope,await readScope()))throw Error("Sessão alterada.");\n        if (result.push === "granted") {\n          await saveDriverPushPreference(userId,true);','      if (isNative()) {\n        await saveDriverPushPreference(userId,true);\n        const result = await requestPostAuthPermissions({ pushEnabled: true,expectedUserId:userId });\n        if(!samePushScope(scope,await readScope()))throw Error("Sessão alterada.");\n        if(result.push!=="granted"){\n          nativePushEpoch.invalidate();\n          await saveDriverPushPreference(userId,false);\n          await unregisterCurrentDevice(scope);\n        }\n        if (result.push === "granted") {');
settings=one(settings,'      await unregisterCurrentDevice();\n      toast.success("Preferência de push desativada e revogação solicitada.");','      await unregisterCurrentDevice(scope);\n      toast.success("Preferência de push desativada e revogação solicitada.");');
settings=one(settings,'        await unregisterCurrentDevice();\n      }\n      if(!samePushScope(scope,await readScope()))','        await unregisterCurrentDevice(scope);\n      }\n      if(!samePushScope(scope,await readScope()))');
writeFileSync(settingsPath,settings);
console.log("APOIS_DRIVER_PUSH_DEVICE_RECOVERY_AND_DURABLE_OPT_OUT_PATCHED");

// A local logout deadline must invalidate unfinished work before the next account can sign in.
s=one(s,'export async function unregisterCurrentDevice(expected?:PushSessionScope): Promise<void> {\n  const owner=await readScope();','export async function unregisterCurrentDevice(expected?:PushSessionScope,signal?:AbortSignal): Promise<void> {\n  const assertNotCancelled=()=>{if(signal?.aborted)throw Error("notification_revocation_cancelled");};\n  assertNotCancelled();\n  const owner=await readScope();\n  assertNotCancelled();');
const finalRevokeStart=s.indexOf('export async function unregisterCurrentDevice(expected?');
const finalRevokeEnd=s.indexOf('\n/**',finalRevokeStart);
assert.ok(finalRevokeStart>0&&finalRevokeEnd>finalRevokeStart);
let finalRevoke=s.slice(finalRevokeStart,finalRevokeEnd);
finalRevoke=one(finalRevoke,'      if(!samePushScope(owner,await readScope()))throw Error("notification_session_changed");\n      const {data,error,count}','      if(!samePushScope(owner,await readScope()))throw Error("notification_session_changed");\n      assertNotCancelled();\n      const {data,error,count}');
finalRevoke=one(finalRevoke,'    await deactivateToken(token);','    assertNotCancelled();\n    await deactivateToken(token);');
finalRevoke=one(finalRevoke,'  if(mayTouchToken(remembered?.owner,owner)','  assertNotCancelled();\n  if(mayTouchToken(remembered?.owner,owner)');
s=s.slice(0,finalRevokeStart)+finalRevoke+s.slice(finalRevokeEnd);
signout=one(signout,'boundedRevocation(()=>unregisterCurrentDevice())','boundedRevocation(signal=>unregisterCurrentDevice(undefined,signal))');
writeFileSync(signoutPath,signout);
// A partially installed set of Capacitor listeners may be retried only if every own handle is removed.
const listenerStart=bridge.indexOf('async function attachPushListenersOnly(): Promise<void> {');
const listenerEnd=bridge.indexOf('\nasync function ensureDriverRideChannel()',listenerStart);
assert.ok(listenerStart>0&&listenerEnd>listenerStart);
let listenerSource=bridge.slice(listenerStart,listenerEnd);
const listenerCount=(listenerSource.match(/^  await PushNotifications\.addListener\(/gm)||[]).length;
const closeCount=(listenerSource.match(/^  \}\);$/gm)||[]).length;
assert.ok(listenerCount>=3&&listenerCount===closeCount,"native listener attachment anchors");
listenerSource=one(listenerSource,'  const { PushNotifications } = await import("@capacitor/push-notifications");','  const { PushNotifications } = await import("@capacitor/push-notifications");\n  const handles:{remove:()=>Promise<void>}[]=[];\n  try{');
listenerSource=listenerSource.replace(/^  await PushNotifications\.addListener\(/gm,'  handles.push(await PushNotifications.addListener(').replace(/^  \}\);$/gm,'  }));');
const close=listenerSource.lastIndexOf('\n}');
assert.ok(close>0);
listenerSource=listenerSource.slice(0,close)+'\n  }catch(error){\n    const results=await Promise.allSettled(handles.map(handle=>handle.remove()));\n    if(results.some(result=>result.status==="rejected"))throw Error("notification_listener_cleanup_failed");\n    throw error;\n  }'+listenerSource.slice(close);
bridge=bridge.slice(0,listenerStart)+listenerSource+bridge.slice(listenerEnd);
bridge=one(bridge,'pushListenersReady = attachPushListenersOnly().catch((error) => { pushListenersReady = null; throw error; });','pushListenersReady = attachPushListenersOnly().catch((error) => {\n      // Do not create duplicate listeners if cleanup cannot be confirmed.\n      if(!(error instanceof Error&&error.message==="notification_listener_cleanup_failed"))pushListenersReady=null;\n      throw error;\n    });');
writeFileSync(nativePath,bridge);
const pagePath=resolve(root,"src/components/notifications/NotificationPreferencesPage.tsx");
let notificationPage=readFileSync(pagePath,"utf8");
notificationPage=one(notificationPage,'{perm.permission === "granted" && "Notificações ativadas"}','{perm.permission === "granted" && "Permissão do aparelho concedida"}');
writeFileSync(pagePath,notificationPage);
console.log("APOIS_DRIVER_PUSH_TIMEOUT_AND_LISTENER_RETRY_PATCHED");
const target=resolve(root,"src/lib/notifications/driver-push-scope.ts");
assert.ok(!existsSync(target));
writeFileSync(path,s);writeFileSync(target,readFileSync(resolve(here,"driver-push-scope.ts"),"utf8"));
console.log("APOIS_DRIVER_PUSH_TOKEN_OWNER_SCOPE_PATCHED");
