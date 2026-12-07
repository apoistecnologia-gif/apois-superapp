import { verifyAndroidReleasePlan } from './verify-android-release-plan.mjs';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

let failed = false;
const fail = (message) => { console.error(`[FAIL] Unified surfaces v17: ${message}`); failed = true; };
const ok = (message) => console.log(`[OK] Unified surfaces v17: ${message}`);

try { verifyAndroidReleasePlan(); console.log('[OK] contrato Android centralizado; liberação externa ainda bloqueada'); }
catch (error) { console.error('[FAIL] contrato Android: '+error.message); failed = true; }

for (const path of ['scripts/build-test-motorista.sh', 'scripts/build-test-entregador.sh']) {
  if (existsSync(resolve(path))) fail(`script de APK separado legado ainda existe (${path})`);
}
if (!existsSync(resolve('scripts/build-test-motorista.sh')) && !existsSync(resolve('scripts/build-test-entregador.sh'))) {
  ok('atalhos de build dos APKs separados foram removidos');
}

const packageJson = JSON.parse(readFileSync(resolve('package.json'), 'utf8'));
const scriptsText = JSON.stringify(packageJson.scripts ?? {});
for (const forbidden of ['build-test-motorista', 'build-test-entregador', 'android-field-apps-test']) {
  if (scriptsText.includes(forbidden)) fail(`package.json voltou a referenciar fluxo separado (${forbidden})`);
}
if (!failed) ok('não há caminho oficial para reinstalar Motorista/Entregador como APKs separados');

process.exit(failed ? 1 : 0);
