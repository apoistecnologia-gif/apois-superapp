import { verifyAndroidReleasePlan } from './verify-android-release-plan.mjs';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

let failed = false;
function read(path) {
  const full = resolve(path);
  if (!existsSync(full)) {
    console.error(`[FAIL] Partner Android host v11: arquivo ausente ${path}`);
    failed = true;
    return '';
  }
  return readFileSync(full, 'utf8').replace(/\r\n/g, '\n');
}
function requireAll(path, markers, label) {
  const source = read(path);
  if (!source) return;
  const missing = markers.filter((marker) => !source.includes(marker));
  if (missing.length) {
    console.error(`[FAIL] ${label}: ${missing.join(' | ')}`);
    failed = true;
  } else console.log(`[OK] ${label}`);
}
function forbidAll(path, markers, label) {
  const source = read(path);
  if (!source) return;
  const found = markers.filter((marker) => source.includes(marker));
  if (found.length) {
    console.error(`[FAIL] ${label}: ${found.join(' | ')}`);
    failed = true;
  } else console.log(`[OK] ${label}`);
}

requireAll('scripts/harden-partner-android-security.mjs', [
  "setApplicationAttribute('allowBackup', 'false')",
  "setApplicationAttribute('usesCleartextTraffic', 'false')",
  "['compileSdkVersion', 36]",
  "['targetSdkVersion', 36]",
  'PARTNER_VERSION_CODE',
  'PARTNER_VERSION_NAME',
  'android:windowSoftInputMode="adjustResize"',
], 'Host Android aplica segurança, API 36, versionamento e teclado ajustável');

requireAll('scripts/configure-partner-android.mjs', [
  "ensurePermission('android.permission.ACCESS_FINE_LOCATION')",
  "ensurePermission('android.permission.ACCESS_COARSE_LOCATION')",
  "ensurePermission('android.permission.POST_NOTIFICATIONS')",
  'android:scheme="br.com.apois.parceiro"',
  'android:scheme="apoismotorista"',
  'legacyPartnerMpFilterPattern',
  'registerPlugin(DriverVoicePlugin.class)',
], 'Host Android registra permissões, callbacks próprios e voz nativa');
forbidAll('scripts/configure-partner-android.mjs', [
  'android:scheme="br.com.apois.app" android:host="auth" android:pathPrefix="/mercadopago"',
], 'Host Parceiro não recria callback Mercado Pago legado do app cliente');

requireAll('scripts/install-partner-splash.mjs', [
  "const LIGHT_BG = '#F7F7F8';",
  '<shape android:shape="rectangle">',
  '@mipmap/ic_launcher',
  'windowSplashScreenBackground',
  'windowSplashScreenAnimatedIcon',
  "sanitize-partner-launcher-resources.mjs",
], 'Splash usa fundo claro e marca vermelha oficial do APOIS');
forbidAll('scripts/install-partner-splash.mjs', [
  '#050505',
], 'Splash não reintroduz o fundo preto da identidade antiga');

requireAll('scripts/harden-partner-location-notification-routing.mjs', [
  "{ file: 'DriverLocationService.java', module: 'motorista' }",
  "{ file: 'CourierLocationService.java', module: 'entregador' }",
  'openApp.setData(Uri.parse(',
  'br.com.apois.parceiro://module/',
], 'Notificações persistentes retornam diretamente ao módulo operacional');

requireAll('scripts/harden-partner-location-startup-ack.mjs', [
  'driver_running',
  'courier_running',
  'STARTUP_ACK_DELAY_MS = 900L',
  'startup.getBoolean(STARTUP_KEY, false)',
  'setStartupConfirmed(true);',
], 'Host exige confirmação real do Foreground Service antes de considerar GPS de background iniciado');

requireAll('scripts/install-partner-launcher.mjs', [
  "import './harden-partner-android-security.mjs';",
  "import './configure-partner-firebase.mjs';",
  "import './install-partner-driver-location.mjs';",
  "import './install-partner-courier-location.mjs';",
  "import './harden-partner-location-startup-ack.mjs';",
  "import './harden-partner-location-notification-routing.mjs';",
  "await import('./verify-partner-native-plugins.mjs');",
  'apois-client-red-logo.b64',
  '#F7F7F8',
  'br.com.apois.parceiro://module/motorista',
  'br.com.apois.parceiro://module/entregador',
  'driver_running',
  'courier_running',
], 'Launcher encadeia nova marca vermelha, segurança, Firebase, GPS, ACK real, roteamento e verificação nativa');

requireAll('superapp/partner-shell/package.json', [
  '"@capacitor/android": "8.5.0"',
  '"@capacitor/core": "8.5.0"',
  '"@capacitor/app": "8.1.1"',
  '"@capacitor/geolocation": "8.2.0"',
  '"@capacitor/push-notifications": "8.1.2"',
], 'Host mantém plugins Capacitor necessários ao runtime nativo');

try { verifyAndroidReleasePlan(); console.log('[OK] contrato Android candidato; release externo ainda bloqueado'); }
catch (error) { console.error('[FAIL] contrato Android: '+error.message); failed = true; }

if (!failed) console.log('[OK] Partner Android host v11: pré-release protege Manifest/API 36, callbacks, plugins, GPS com ACK real, notificações, splash compilável e contrato unificado de compilação.');
process.exit(failed ? 1 : 0);
