// QA only, read-only: node driver-menu93-source.test.mjs <absolute path to .work/partner-motorista>
// Inspect composed web sources only. No import from the supplied application, APK or network.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import test from 'node:test';
import { Script } from 'node:vm';

const input = process.argv[2];
assert.ok(process.argv.length === 3 && isAbsolute(input), 'Expected an absolute composed Motorista directory');
const root = resolve(input);
assert.ok(basename(root) === 'partner-motorista' && basename(dirname(root)) === '.work' &&
  lstatSync(root).isDirectory() && realpathSync(root) === root, 'Unexpected Motorista directory');

function read(relative) {
  const path = join(root, 'src', relative);
  const stat = lstatSync(path);
  assert.ok(realpathSync(path) === path && stat.isFile() && stat.nlink === 1 && stat.size > 0 &&
    stat.size <= 4 * 1024 * 1024, `Unexpected source file: ${relative}`);
  return readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
}
const menu = read('components/DriverSideMenu.tsx');
const home = read('routes/motorista.app.tsx');
const helper = read('components/DriverMenu93.tsx');
const occurrences = (text, word) => text.split(word).length - 1;
function includes(text, ...markers) {
  for (const marker of markers) assert.ok(text.includes(marker), `Missing contract: ${marker}`);
}

// Never execute arbitrary code from an input directory. Only these reviewed callback
// bodies, with exact bytes after newline normalization, may run against the doubles.
function callback(source, start, end, digest) {
  assert.equal(occurrences(source, start), 1, 'Callback must be unique');
  const offset = source.indexOf(start) + start.length;
  const stop = source.indexOf(end, offset);
  assert.ok(stop > offset, 'Incomplete callback');
  const body = source.slice(offset, stop);
  assert.equal(createHash('sha256').update(body).digest('hex'), digest, 'Review callback before simulating it');
  const script = new Script(`(() => {${body}\n})()`);
  return controls => script.runInNewContext(controls, {
    timeout: 300, contextCodeGeneration: { strings: false, wasm: false },
  });
}

test('all nine declared drawer links resolve to actual Motorista file routes', () => {
  const paths = ['app', 'corridas', 'ganhos', 'notificacoes', 'perfil', 'seguranca', 'status', 'suporte', 'configuracoes'];
  const mobile = read('mobile-route-tree.motorista.ts');
  const children = mobile.split('export const routeTree = rootRouteImport._addFileChildren({')[1]?.split('} as any)')[0];
  assert.ok(children, 'Missing mobile root registration');
  const table = menu.slice(menu.indexOf('const NAV_LINKS = ['), menu.indexOf('] as const;'));
  assert.deepEqual([...table.matchAll(/to:\s*"\/motorista\/(\w+)"/g)].map(m => m[1]).sort(), paths.sort());
  for (const path of paths) {
    const uri = `/motorista/${path}`;
    const route = read(`routes/motorista.${path}.tsx`);
    includes(route, `export const Route = createFileRoute("${uri}")({`, 'component:');
    const name = `Motorista${path[0].toUpperCase()}${path.slice(1)}Route`;
    includes(mobile, `import { Route as ${name}Import } from './routes/motorista.${path}'`,
      `const ${name} = ${name}Import.update({ id: '${uri}', path: '${uri}', getParentRoute: () => rootRouteImport`);
    if (path === 'corridas') {
      includes(mobile, `const ${name}WithChildren = ${name}._addFileChildren({ MotoristaCorridasIdRoute })`);
      includes(children, `${name}: ${name}WithChildren,`);
    } else includes(children, `\n  ${name},`);
    const anchor = `NAV_LINKS.filter((item) => ["${uri}"].includes(item.to)).map`;
    assert.equal(occurrences(menu, anchor), 1, uri);
    const offset = menu.indexOf(anchor);
    includes(menu.slice(offset, menu.indexOf('</Link>', offset)), 'to={item.to}', 'onClick={() => onOpenChange(false)}');
  }
  includes(read('mobile.tsx'), 'virtual:mobile-route-tree', 'createHashHistory(', '<RouterProvider router={router}');
  assert.equal(occurrences(menu, 'data-apois-driver-menu-group-bho381'), 3);
});

test('secondary header and earnings can only log out via the guarded drawer', () => {
  for (const file of ['components/MovviHeader.tsx', 'routes/motorista.ganhos.tsx']) {
    const view = read(file);
    includes(view, 'import { signOutDriverOnThisDevice } from "@/lib/driverLocalSignOut";',
      'aria-label="Abrir menu lateral"', 'setSideMenuOpen(true)',
      '<DriverSideMenu open={sideMenuOpen} onOpenChange={setSideMenuOpen} onLogout={signOutDriverOnThisDevice}');
    assert.equal(occurrences(view, 'signOutDriverOnThisDevice'), 2, `Unexpected direct sign-out in ${file}`);
    assert.doesNotMatch(view, /<LogOut\b|\bhandleLogout\b|\.signOut\s*\(|aria-label=["'](?:Sair|Encerrar sessão)/i, file);
  }
});

test('standalone drawer has no partner selector or presence/GPS mutations and keeps guarded logout', () => {
  for (const text of [menu, helper, home]) assert.ok(!/trocar perfil de parceiro/i.test(text));
  assert.ok(!/handleSwitchPartnerProfile|driver_set_presence|stopNativeDriverLocation|toggleOnline/.test(menu + helper));
  includes(menu, 'useMenuLogout93(', 'disabled={exit.disabled}', 'exit.request()', 'data-driver-logout93',
    'data-apois-driver-menu93', 'driverMenuRating(profile)', '<DriverIdentity93', '<DriverToday93');
  includes(helper, 'loadOwnProfilePhotoUrl()', 'loadDriverMenuToday(', 'session.data.session?.user.id !== owner',
    'if (rides.data.length)', 'if (serverOnline !== false)', 'if (deviceBlocked())', 'await logout()');
  includes(home, 'onLogout={handleLogout}', 'busy93={hasRideUI}', 'online93={online}');
});

for (const tool of ['calls', 'status']) {
  test(`${tool}: direct modal, one-time home intent from another screen, no replay`, () => {
    const open = callback(menu, 'const openOperationalTool = (tool: "status" | "calls") => {', '\n  };',
      'a05458e18b9ea52d158a27f912d47c6a7ef44138f8c2e182f70cbe94b147793b');
    const consume = callback(home, 'let tool: string | null = null;', '\n  }, []);',
      '7309a929b4c172205bce34f513c68f0f3dffe1e3796c79108e2dfce795a11ac5');
    assert.equal(occurrences(menu, `onClick={() => openOperationalTool("${tool}")}`), 1);
    includes(home, 'onOpenStatusCheck={()=>setShowStatusCheck(true)}', 'onOpenCalls={()=>setAvailableCallsOpen(true)}',
      'showStatusCheck && <ApoisStatusCheck', '<ApoisAvailableCalls role="motorista" online={online} open={availableCallsOpen}');
    const storage = new Map(), events = [];
    const window = { sessionStorage: { setItem: (k, v) => storage.set(k, v), getItem: k => storage.get(k), removeItem: k => storage.delete(k) } };
    const common = { window, tool, onOpenChange: value => events.push(value), navigate: ({ to }) => events.push(to) };
    open({ ...common, onOpenStatusCheck: () => events.push('status'), onOpenCalls: () => events.push('calls') });
    assert.deepEqual(events, [false, tool]);
    assert.equal(storage.size, 0);
    events.length = 0;
    open({ ...common, onOpenCalls: undefined, onOpenStatusCheck: undefined });
    assert.deepEqual(events, [false, '/motorista/app']);
    assert.equal(storage.get('apois:driver:menu-tool'), tool);
    const homeControls = () => consume({ window, tool: null, setShowStatusCheck: v => events.push(['status', v]),
      setAvailableCallsOpen: v => events.push(['calls', v]) });
    homeControls();
    homeControls();
    assert.equal(storage.size, 0);
    assert.deepEqual(events, [false, '/motorista/app', [tool, true]]);
  });
}

test('Android back: close drawer first; preserve online, ride, offer, rating and SOS context', () => {
  includes(home, 'drawerOpen93.current = sideMenuOpen;', 'if (disposed) void handle.remove()', 'void backHandle?.remove()',
    'const hasRideUI = !!active || !!incoming || !!ratingRide;', 'if (hasRideUI) setSideMenuOpen(false)');
  const back = callback(home, 'void App.addListener("backButton", () => {', '\n    }).then((handle) => {',
    '0d7c7d2aaa1cf628ab282f68da8c13db7db0c047a4946d16b82c00360f1373fd');
  function press({ drawer = false, active = false, incoming = false, rating = false, online = false, disposed = false } = {}) {
    const events = [];
    back({ disposed, online, drawerOpen93: { current: drawer }, activeRef: { current: active },
      incomingRef: { current: incoming }, ratingRef: { current: rating }, setSideMenuOpen: v => events.push(v),
      toast: { message: m => events.push(m) }, window: { location: { replace: to => events.push(to) } } });
    return events;
  }
  assert.deepEqual(press({ drawer: true, online: true }), [false]);
  assert.deepEqual(press({ drawer: true, active: true }), [false]);
  assert.deepEqual(press({ disposed: true, drawer: true }), []);
  assert.deepEqual(press({ online: true }), ['Fique offline antes de sair do modo Motorista.']);
  assert.deepEqual(press({ incoming: true }), ['Responda à chamada de corrida antes de sair desta tela.']);
  assert.deepEqual(press({ rating: true }), ['Conclua ou pule a avaliação antes de sair desta tela.']);
  // During SOS the home handler must not leave an active ride. The dialog owns its own close guard.
  assert.deepEqual(press({ online: true, active: { status: 'em_viagem' } }), ['Finalize ou cancele a corrida ativa antes de sair.']);
  assert.deepEqual(press(), ['../../index.html']);
  includes(read('components/safety/SosSheet.tsx'), 'if (!sending)', 'dialog.showModal()', 'rpc("create_driver_sos"');
});

test('availability, GPS watcher and fallback remain outside the drawer', () => {
  assert.equal(occurrences(home, 'onClick={toggleOnline}'), 1);
  includes(home, 'disabled={(!online&&!!effectiveStatusBlock)||gpsStatus==="loading"}', 'aria-checked={online}',
    'createSharedWatchdog<BHO421Sample>', 'Geolocation.watchPosition(', 'navigator.geolocation.watchPosition(',
    'Geolocation.clearWatch(', 'navigator.geolocation.clearWatch(', 'await startNativeDriverLocation(',
    'gpsMessage={gpsMessage}', 'isDevelopmentEnvironment() &&', 'showTestLocationButton &&');
});

test('offer resync, push listeners, cleanup and receipt gate are retained', () => {
  for (const event of ['apois:driver-push', 'apois:driver-push-open']) {
    for (const method of ['addEventListener', 'removeEventListener']) {
      assert.equal(occurrences(home, `window.${method}("${event}", onDriverPush)`), 1);
    }
  }
  includes(home, 'const onDriverPush = () => { void resyncDriverRides(); }', 'snapshot964.close()',
    'setIncoming(r)', 'setCountdown(computeOfferCountdown(r))', 'onAccept={handleAccept}',
    'await callAccept({ data: { rideId: offer.id } })', '!matchingReceipt964(r, offer, driverId,');
  includes(read('routes/motorista.notificacoes.tsx'), '.from("notifications")', 'filter: `user_id=eq.${mobilityUserId}`',
    '.subscribe()', 'supabase.removeChannel(channel)');
});

test('Pix wait and chat/SOS stay tied to the assigned ride, not drawer state', () => {
  includes(home, 'useDriverPix88(active,driverId)', '!ratingRide && active && pixBlocked88 && <DriverPixWait88 key={active.id}',
    'activeRef.current.payment_method!=="pix_direct_apois"', 'data-apois-contextual-passenger-contact={active.id}',
    '<RideChat86 key={active.id} rideId={active.id}/>', '<SafetyCard key={active.id} role="driver" compactNavigation rideId={active.id}');
  includes(read('components/DriverPix88.tsx'), "supabase.rpc('apois_ride_pix_v1'", "supabase.rpc('apois_driver_pix_key_v1'");
  includes(read('components/RideChat86.tsx'), "supabase.rpc('apois_ride_chat_v1_with_names'", 'names?.peer');
  includes(read('components/safety/SafetyCard.tsx'), 'setSosOpen(true)', 'open={sosOpen}', '<SosSheet');
});
