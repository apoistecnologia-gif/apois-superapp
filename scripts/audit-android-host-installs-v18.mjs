import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

let failed = false;
const fail = (message) => { console.error(`[FAIL] Android host installs v18: ${message}`); failed = true; };
const ok = (message) => console.log(`[OK] Android host installs v18: ${message}`);

function read(path) {
  const full = resolve(path);
  if (!existsSync(full)) { fail(`arquivo ausente: ${path}`); return ''; }
  return readFileSync(full, 'utf8').replace(/\r\n/g, '\n');
}

function assertPinnedCapacitorPackage(path, label) {
  const raw = read(path);
  if (!raw) return;
  const pkg = JSON.parse(raw);
  const expected = {
    '@capacitor/android': '8.5.0',
    '@capacitor/core': '8.5.0',
    '@capacitor/app': '8.1.1',
    '@capacitor/browser': '8.0.0',
    '@capacitor/geolocation': '8.2.0',
    '@capacitor/push-notifications': '8.1.2',
    '@capacitor/splash-screen': '8.0.2',
    '@capacitor/status-bar': '8.0.3',
    '@capacitor/cli': '8.5.0',
  };
  for (const [name, version] of Object.entries(expected)) {
    const actual = pkg.dependencies?.[name] ?? pkg.devDependencies?.[name];
    if (actual !== version) fail(`${label}: ${name} precisa ficar exatamente em ${version}; encontrado ${actual ?? 'ausente'}`);
  }
  const allVersions = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
  for (const [name, version] of Object.entries(allVersions)) {
    if (name.startsWith('@capacitor/') && /^[~^*><=]/.test(String(version))) {
      fail(`${label}: dependência Capacitor usa faixa não determinística (${name}=${version})`);
    }
  }
  if (!failed) ok(`${label}: versões Capacitor diretas permanecem fixadas`);
}

function hasLockfile(directory) {
  if (!existsSync(resolve(directory))) return false;
  const names = new Set(readdirSync(resolve(directory)));
  return names.has('bun.lock') || names.has('bun.lockb');
}

for (const [directory, label] of [
  ['superapp/shell', 'shell Cliente'],
  ['superapp/partner-shell', 'shell Parceiro'],
]) {
  if (hasLockfile(directory)) fail(`${label}: lockfile apareceu; reveja a política antes de mudar o workflow`);
  else ok(`${label}: ausência de bun.lock confirmada, portanto o host precisa gerar lock antes da instalação congelada`);
}

assertPinnedCapacitorPackage('superapp/shell/package.json', 'shell Cliente');
assertPinnedCapacitorPackage('superapp/partner-shell/package.json', 'shell Parceiro');

const hostRecipe = read('scripts/prepare-official-android-host.sh');
const ordered=['test ! -e "$directory/android"','cd "$directory"','bun install --lockfile-only','bun install --frozen-lockfile','bunx --no-install cap add android','bunx --no-install cap sync android'];
let previous=-1;
for(const marker of ordered){const next=hostRecipe.indexOf(marker,previous+1);if(next<0)fail('preparo Android fora da ordem: '+marker);else previous=next;}
if(!failed)ok('host usa lock temporário antes da instalação congelada');

const modulesRaw = read('.apois/modules.json');
if (modulesRaw) {
  const modules = JSON.parse(modulesRaw).modules ?? {};
  const corridasInstall = JSON.stringify(modules.corridas?.install ?? []);
  const entregasInstall = JSON.stringify(modules.entregas?.install ?? []);
  const motoristaInstall = JSON.stringify(modules.motorista?.install ?? []);

  if (corridasInstall !== JSON.stringify(['bun', 'install', '--frozen-lockfile'])) {
    fail('Corridas deve continuar exigindo o lockfile protegido válido');
  } else ok('Corridas continua com --frozen-lockfile');

  // INV-012 reconcilia SOMENTE o lock de .work/entregas antes da instalação;
  // a instalação agora usa --frozen-lockfile e rejeita drift de dependências.
  const isolatedBuilder = read('scripts/build-isolated-module.mjs');
  const reconcileMarker = 'reconcile-entregas-bun-lock-v1.mjs';
  const verifyMarker = 'verify-entregas-bun-lock-v1.mjs';
  const installMarker = 'for (const command of [config.install, config.build]) {';
  if (entregasInstall !== JSON.stringify(['bun', 'install', '--frozen-lockfile'])) {
    fail('Entregas deve instalar com --frozen-lockfile após reconciliação isolada');
  } else if (!isolatedBuilder.includes(reconcileMarker) ||
             !isolatedBuilder.includes(verifyMarker) ||
             isolatedBuilder.indexOf(reconcileMarker) > isolatedBuilder.indexOf(installMarker)) {
    fail('Entregas: reconciliação e verificação do lock precisam ocorrer antes da instalação');
  } else ok('Entregas reconcilia/verifica lock somente em .work antes de instalar com --frozen-lockfile');

  if (motoristaInstall !== JSON.stringify(['bun', 'install', '--frozen-lockfile'])) {
    fail('Motorista deve continuar exigindo o lockfile protegido válido');
  } else ok('Motorista continua com --frozen-lockfile');
}

process.exit(failed ? 1 : 0);
