// Browser QA only. Never imported from a mobile entry point or by the installer.
// The drawer, profile/photo loaders, summary queries, Radix and router are real.
// Only the service boundary, owner callbacks and destination pages are fixtures.
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createHashHistory, createRootRoute, createRoute, createRouter, Outlet,
  RouterProvider, useRouterState } from '@tanstack/react-router';
import { DriverSideMenu } from '@/components/DriverSideMenu';

// BEGIN_SERVICE_FIXTURE
const accounts = {
  a: { id: 'driver-a', user_id: 'user-a', name: 'Perfil de teste A', rating: 4.9, total_ratings: 37 },
  b: { id: 'driver-b', user_id: 'user-b', name: 'Perfil de teste B', rating: 5, total_ratings: 0 },
};
const state = {
  owner: 'a' as keyof typeof accounts, signedIn: true, failProfile: false,
  approval: 'aprovado', count: 8 as number | null, cents: 15275 as number | null,
  active: false, online: false, homeDriver: 'driver-a', busy: false, offer: false, revision: 0, serverOnline: false as boolean | null,
  avatar: false, longName: false, failRides: false, holdDashboard: false, holdLogout: false,
};
const log: string[] = [];
const user = () => state.signedIn ? { id: `auth-${state.owner}` } : null;
const session = () => state.signedIn ? { user: user() } : null;
type AuthHandler = (event: string, current: ReturnType<typeof session>) => void;
const subscriptions = new Set<AuthHandler>();
const held: Array<() => void> = [];
const hold = () => new Promise<void>(resolve => held.push(resolve));
const ok = (data: unknown) => ({ data, error: null });
const failure = { data: null, error: { message: 'synthetic-error' } };
const view = { log, pending: () => held.length, release: () => held.splice(0).forEach(done => done()),
  listeners: () => subscriptions.size,
  // A dormant client can miss the cross-tab auth event. Change only the SDK's
  // fixture response and let the real drawer discover the new owner on resume.
  changeWhileHidden() {
    check(document.visibilityState === 'hidden', 'cannot switch an active fixture');
    Object.assign(state, { owner: 'b', avatar: false, holdLogout: false });
  },
  set(patch: Partial<typeof state>) {
    Object.assign(state, patch);
    window.dispatchEvent(new Event('fixture93'));
    if (patch.owner || 'signedIn' in patch) {
      for (const fn of subscriptions) fn(state.signedIn ? 'SIGNED_IN' : 'SIGNED_OUT', session());
    }
  },
};
Object.assign(window, { qa93: view });

// Deliberately reject unhandled writes/reads, including changes of presence.
function check(condition: unknown, action: string) {
  if (!condition) { log.push('unexpected:' + action); throw Error('Unexpected service call: ' + action); }
}

export const supabase = {
  auth: {
    async getUser() { return ok({ user: user() }); },
    async getSession() { return ok({ session: session() }); },
    onAuthStateChange(handler: AuthHandler) {
      subscriptions.add(handler);
      return { data: { subscription: { unsubscribe: () => subscriptions.delete(handler) } } };
    },
  },
  async rpc(name: string, args?: { _from: string; _to: string }) {
    const driver = accounts[state.owner];
    log.push(`${name}:${driver.id}`);
    if (name === 'driver_get_profile') {
      if (state.failProfile) return ok(null);
      return ok({ ...driver, name: state.longName ? 'Perfil sintético com sobrenome extenso ' + 'Sobrenome'.repeat(12) : driver.name,
        approval_status: state.approval, is_online: state.serverOnline,
        photo_url: null, selfie_url: 'private-document-must-not-appear' });
    }
    check(name === 'get_driver_financial_dashboard', name);
    check(args && Date.parse(args._to) - Date.parse(args._from) === 86_399_999 &&
      new Date(args._from).getHours() === 0 && args._to.endsWith('.999999Z'), 'financial window');
    const settled_earnings_cents = state.owner === 'a' ? state.cents : 2600;
    if (state.holdDashboard) await hold();
    return ok({ ok: true, driver_id: driver.id, kpis: { today_cents: 99999 },
      period: { settled_earnings_cents, from: args?._from, to: args?._to } });
  },
  from(table: string) {
    check(table === 'users' || table === 'rides', table);
    const query = new Map<string, unknown>();
    return {
      select(fields: string, options?: { count: string; head: boolean }) {
        check(fields === (table === 'users' ? 'avatar_url' : 'id'), 'fields');
        query.set('head', options?.head && options.count === 'exact'); return this;
      },
      eq(key: string, value: string) { query.set(key, value); return this; },
      in(key: string, list: string[]) { query.set(key, list.join(',')); return this; },
      gte(key: string, value: string) { query.set(key, value); return this; },
      async lt(key: string, until: string) {
        check(table === 'rides' && query.get('head') && query.get('driver_id') === accounts[state.owner].id &&
          query.get('status') === 'finalizada' && key === 'completed_at' &&
          Date.parse(until) - Date.parse(String(query.get(key))) === 86_400_000, 'completed rides');
        log.push('rides:head:' + state.owner);
        return { count: state.owner === 'a' ? state.count : 2, error: null, data: null };
      },
      async maybeSingle() {
        check(table === 'users' && query.get('auth_user_id') === user()?.id, 'avatar scope');
        return ok({ avatar_url: !import.meta.env.QA_STATIC_MENU && state.avatar ? user()?.id + '/avatar.png' : null });
      },
      async limit(n: number) {
        check(table === 'rides' && n === 1 && query.get('driver_id') === accounts[state.owner].id &&
          query.get('status') === 'motorista_a_caminho,motorista_chegou,em_viagem', 'active rides');
        log.push('rides:active');
        if (state.holdLogout) await hold();
        return state.failRides ? failure : ok(state.active ? [{ id: 'active-ride' }] : []);
      },
    };
  },
  storage: { from(bucket: string) { return {
    async createSignedUrl(file: string) {
      if (import.meta.env.QA_STATIC_MENU) return failure;
      check(bucket === 'profile-photos' && file === user()?.id + '/avatar.png', 'avatar path');
      log.push('avatar:' + state.owner);
      return ok({ signedUrl: 'https://127.0.0.1:4193/qa-avatar.svg' });
    },
  }; } },
};

// END_SERVICE_FIXTURE
function Frame() {
  const [open, setOpen] = useState(false);
  const [, tick] = useState(0);
  useEffect(() => {
    const update = () => tick(n => n + 1);
    window.addEventListener('fixture93', update);
    return () => window.removeEventListener('fixture93', update);
  }, []);
  const path = useRouterState({ select: s => s.location.pathname });
  const home = path === '/motorista/app';
  const incoming = state.offer, active = false, ratingRide = false, setSideMenuOpen = setOpen;
  // HOME_OFFER_EFFECT
  return <div data-apois-driver-main-map-owner="true" data-route={path} data-apois-driver-clear-parent="v1"
    data-apois-driver-dedicated-screen={open ? 'menu' : undefined} data-apois-fullscreen-navigation="true"
    data-apois-driver-idle="true" className="relative h-[100dvh] w-screen overflow-hidden bg-background text-foreground">
    <div data-apois-driver-clear-idle-header="v1">
      <button type="button" data-apois-driver-idle-menu="true" aria-label="Abrir menu lateral" onClick={() => setOpen(true)}>☰</button>
    </div>
    <DriverSideMenu open={open} onOpenChange={setOpen} busy93={state.busy || state.offer} revision93={state.revision}
      driverId93={home ? state.homeDriver : undefined} online93={home ? state.online : undefined}
      onLogout={() => { log.push('logout'); }}
      onOpenStatusCheck={home ? () => log.push('status') : undefined}
      onOpenCalls={home ? () => log.push('calls') : undefined}/>
    <Outlet/>
  </div>;
}

const root = createRootRoute({ component: Frame });
const paths = ['app', 'corridas', 'ganhos', 'perfil', 'status', 'notificacoes', 'configuracoes', 'seguranca', 'suporte'];
const routes = paths.map(path => createRoute({ getParentRoute: () => root,
  path: '/motorista/' + path, component: () => <output data-destination={path}>{path}</output> }));
if (!location.hash) history.replaceState(null, '', '#/motorista/app');
const router = createRouter({ history: createHashHistory(), routeTree: root.addChildren(routes) });
document.documentElement.dataset.appRole = 'motorista';
createRoot(document.getElementById('root')!).render(<StrictMode><RouterProvider router={router}/></StrictMode>);
