// Last web overlay for the exclusive Motorista channel, after BHO1188.
// Never edit the pinned legacy drawer, the shell or any other module.
import assert from 'node:assert/strict';
import { existsSync, lstatSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const once = (s, token) => {
  const at = s.indexOf(token);
  assert.ok(at >= 0 && s.lastIndexOf(token) === at, 'MENU93_ANCHOR: ' + token.slice(0, 68));
  return at;
};
const one = (s, token, value) => {
  const at = once(s, token);
  return s.slice(0, at) + value + s.slice(at + token.length);
};
const span = (s, start, end, value) => {
  const a = once(s, start), b = once(s, end);
  assert.ok(a < b, 'MENU93_ORDER');
  return s.slice(0, a) + value + s.slice(b);
};

function drawer93(s) {
  // Keep the route table, nine live Link destinations, two modal callbacks,
  // Radix portal, title, official logo, focus restoration and close button.
  const nav = s.slice(once(s, 'const NAV_LINKS = ['), once(s, 'function normalizeApprovalStatus'));
  assert.deepEqual([...nav.matchAll(/to: "\/motorista\/(\w+)"/g)].map(m => m[1]).sort(),
    ['app','configuracoes','corridas','ganhos','notificacoes','perfil','seguranca','status','suporte']);
  s = one(s, 'useCallback, useEffect, useState', 'useCallback, useState');
  s = one(s, '  Star,\n', '');
  s = span(s, 'import { loadDriverProfile,', 'type Props = {', `import { DriverIdentity93, DriverToday93, SteeringWheel93, useMenuAccount93, useMenuLogout93 } from "@/components/DriverMenu93";
import { driverMenuRating } from "@/lib/driver-menu93-data";

`);
  s = one(s, '  onLogout?: () => void;', `  onLogout: () => void | Promise<void>;
  online93?: boolean;
  driverId93?: string | null;
  busy93?: boolean;
  revision93?: number;`);
  s = span(s, 'function normalizeApprovalStatus', 'export function DriverSideMenu', '');
  s = one(s, 'onOpenCalls, homeControls }: Props)', 'onOpenCalls, homeControls, online93, driverId93, busy93 = false, revision93 }: Props)');
  s = span(s, '  const [loading, setLoading]', '  const [reloadKey, setReloadKey]', '');
  s = one(s, '  const [switchingProfile, setSwitchingProfile] = useState(false);', `  const { account, loading, error } = useMenuAccount93(open, reloadKey);
  const profile = account?.profile ?? null;
  const ownerOnline = driverId93 === undefined || driverId93 === profile?.id ? online93 : undefined;
  const displayName = profile?.name?.trim() || "Nome indisponível";
  const score = driverMenuRating(profile);
  const exit = useMenuLogout93(open, account, busy93, online93, onOpenChange, onLogout);`);
  s = span(s, '  async function handleSwitchPartnerProfile()', '  return (\n    <Sheet open={open}', '');
  s = one(s, 'data-apois-driver-menu-fullscreen-v4', 'data-apois-driver-menu93="true" data-apois-driver-menu-fullscreen-v4');
  s = one(s, 'flex-1 space-y-5 overflow-y-auto', 'flex-1 overflow-y-auto');
  s = span(s, '          {loading ? (', '              <nav data-apois-driver-menu-nav-bho381', `          {loading && <div role="status" className="flex min-h-20 items-center justify-center gap-2 text-sm">
            <Loader2 size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true"/>Carregando seu perfil…
          </div>}
          {error && <div role="alert" className="dm93-warning">
            <p>Não foi possível carregar seu perfil.</p>
            <button type="button" onClick={requestReload} className="dm93-retry mt-2 flex items-center gap-2 rounded-xl px-3">
              <RefreshCw size={16} aria-hidden="true"/>Tentar novamente
            </button>
          </div>}
          {account && <Link to="/motorista/perfil" onClick={() => onOpenChange(false)}
            aria-label={"Abrir perfil do motorista: " + displayName} data-apois-driver-sidebar-profile-v3>
            <DriverIdentity93 key={account.owner} account={account} name={displayName} score={score}/>
          </Link>}

`);
  for (const [heading, icon] of [['Operação', 'SteeringWheel93'], ['Conta e aplicativo', 'UserIcon'], ['Segurança e suporte', 'ShieldCheck']]) {
    s = one(s, `<h2>${heading}</h2>`, `<h2><${icon} aria-hidden="true"/>${heading}</h2>`);
  }
  return span(s, '              {homeControls}', '        </div>\n      </SheetContent>', `          {homeControls}
          <DriverToday93 key={account?.owner} profile={profile} online={ownerOnline} open={open} revision={revision93}/>
          <div>
            <button type="button" data-driver-logout93 disabled={exit.disabled} aria-busy={exit.checking}
              onClick={() => void exit.request()} aria-describedby={exit.notice ? "driver-exit-note93" : undefined}>
              <LogOut aria-hidden="true"/>{exit.checking ? "Verificando…" : "Sair do aplicativo"}
            </button>
            {exit.notice && <p role="status" className="dm93-logout-note" id="driver-exit-note93">{exit.notice}</p>}
          </div>
`);
}

function home93(s) {
  once(s, 'const pix88 = useDriverPix88(active,driverId);');
  once(s, '<RideChat86 key={active.id} rideId={active.id}/>');
  // Keep the single Android listener. Back closes the drawer before any navigation.
  const state = '  const [sideMenuOpen,setSideMenuOpen]=useState(false);';
  s = one(s, state, state + `
  const drawerOpen93 = useRef(false);
  drawerOpen93.current = sideMenuOpen;`);
  const back = 'void App.addListener("backButton", () => {\n      if (disposed) return;';
  s = one(s, back, back + '\n      if (drawerOpen93.current) { setSideMenuOpen(false); return; }');
  s = one(s, 'Fique offline ou use Trocar perfil de parceiro antes de sair do modo Motorista.', 'Fique offline antes de sair do modo Motorista.');
  s = one(s, 'Finalize ou cancele a corrida ativa antes de trocar de perfil.', 'Finalize ou cancele a corrida ativa antes de sair.');
  // The portal must never obscure a live offer, active ride or rating. Do not
  // remount the home or touch the subscriptions, online toggle or GPS watchdog.
  const visibility = '  const hasRideUI = !!active || !!incoming || !!ratingRide;';
  s = one(s, visibility, visibility + '\n  useEffect(() => { if (hasRideUI) setSideMenuOpen(false); }, [hasRideUI]);');
  const menu = '<DriverSideMenu open={sideMenuOpen} onOpenChange={setSideMenuOpen} onLogout={handleLogout}';
  s = one(s, menu, menu + '\n        driverId93={driverId} online93={online} busy93={hasRideUI} revision93={menuRevision93}');

  // Existing refresh events invalidate the displayed values. Query on opening,
  // not for every ride event with the drawer closed. No sum of estimates.
  s = one(s, '  const [todayStats, setTodayStats] = useState<{ rides: number; earnings: number }>({ rides: 0, earnings: 0 });',
    '  const [menuRevision93, setMenuRevision93] = useState(0);');
  s = span(s, '  const loadTodayStats = useCallback(async (driverRecordId: string) => {',
    '  useEffect(() => { if (driverId) loadTodayStats(driverId); }, [driverId, loadTodayStats]);',
    '  const loadTodayStats = useCallback((_driverRecordId: string) => setMenuRevision93(n => n + 1), []);\n');
  s = span(s, '          <IdleBottomPanel onlineClockUserId={userId}', '          gpsMessage={gpsMessage}', '          <IdleBottomPanel\n');
  s = one(s, 'import {useDriverOnlineClock} from "@/hooks/useDriverOnlineClock";\n', '');
  const panel = once(s, 'function IdleBottomPanel({');
  const alerts = s.indexOf('      {gpsMessage && <p role="alert"', panel);
  assert.ok(alerts > panel && alerts < once(s, 'function PremiumStat('));
  s = s.slice(0, panel) + `function IdleBottomPanel({ gpsMessage, loading, canUseTestLocation, onUseTestLocation }: {
  gpsMessage: string | null; loading: boolean; canUseTestLocation: boolean; onUseTestLocation: () => void;
}) {
  return <>
      {loading && <p role="status" className="text-sm">Obtendo localização…</p>}
` + s.slice(alerts);
  return span(s, '    </section>\n  );\n}\nfunction PremiumStat(', '   OFERTA ENTRANTE — unchanged operational component below',
    '    </>;\n}\n\n/* ============================================================\n');
}

function header93(s) {
  // The secondary screens used to offer a second, unguarded exit beside
  // the drawer. Keep the menu and pass it the existing local sign-out promise.
  s = one(s, 'ArrowLeft, Home, Loader2, LogOut, Menu', 'ArrowLeft, Home, Menu');
  s = one(s, 'import { unregisterCurrentDevice } from "@/lib/notifications/deviceTokenService";\n', '');
  s = span(s, '  const [loggingOut, setLoggingOut]', '  const [sideMenuOpen, setSideMenuOpen]', '');
  s = one(s, '      if (session?.user) setLogoutError(null);\n', '');
  s = span(s, '  async function handleLogout() {', '  function handleBack() {', '');
  s = one(s, '            disabled={loggingOut}\n', '');
  s = span(s, '        <button\n          type="button"\n          onClick={() => void handleLogout()}', '    </header>', '      </div>\n');
  return one(s, 'onLogout={() => void handleLogout()}', 'onLogout={signOutDriverOnThisDevice}');
}

export const sources93 = {
  menu: 'components/DriverSideMenu.tsx', home: 'routes/motorista.app.tsx',
  earnings: 'routes/motorista.ganhos.tsx', mobile: 'mobile.tsx', header: 'components/MovviHeader.tsx',
};

export function transform93({ menu, home, earnings, mobile, header }) {
  const css = 'import "./apois-ui-hardening-round10.css";';
  return {
    menu: drawer93(menu), home: home93(home), header: header93(header),
    earnings: 'import { signOutDriverOnThisDevice } from "@/lib/driverLocalSignOut";\n' + one(earnings,
      '<DriverSideMenu open={sideMenuOpen} onOpenChange={setSideMenuOpen} />',
      '<DriverSideMenu open={sideMenuOpen} onOpenChange={setSideMenuOpen} onLogout={signOutDriverOnThisDevice} />'),
    mobile: one(mobile, css, css + '\nimport "./driver-menu93.css";'),
  };
}

export const extras93 = ['components/DriverMenu93.tsx', 'lib/driver-menu93-data.ts', 'driver-menu93.css'];

export function install93(directory) {
  const root = realpathSync(directory);
  assert.ok(basename(root) === 'partner-motorista' && basename(dirname(root)) === '.work');
  const path = rel => join(root, 'src', rel);
  const input = {};
  for (const [key, rel] of Object.entries(sources93)) {
    const file = path(rel), stat = lstatSync(file);
    assert.ok(stat.isFile() && stat.nlink === 1 && stat.size < 4 * 1024 * 1024 && realpathSync(file) === file);
    input[key] = readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
  }
  const output = transform93(input);
  const extras = extras93.map(rel => {
    const dest = path(rel);
    assert.ok(!existsSync(dest) && realpathSync(dirname(dest)) === dirname(dest));
    return [dest, readFileSync(new URL(basename(rel), import.meta.url))];
  });
  for (const [dest, data] of extras) writeFileSync(dest, data, { flag: 'wx' });
  for (const [key, rel] of Object.entries(sources93)) writeFileSync(path(rel), output[key]);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  assert.equal(process.argv.length, 3);
  install93(process.argv[2]);
  console.log('BHO1193_DRIVER_MENU_ONLY');
}
