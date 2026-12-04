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
const target=resolve(root,"src/lib/notifications/driver-push-scope.ts");
assert.ok(!existsSync(target));
writeFileSync(path,s);writeFileSync(target,readFileSync(resolve(here,"driver-push-scope.ts"),"utf8"));
console.log("APOIS_DRIVER_PUSH_TOKEN_OWNER_SCOPE_PATCHED");
