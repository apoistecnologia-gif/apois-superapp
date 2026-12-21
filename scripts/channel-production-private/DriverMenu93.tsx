// Presentation/read-only helpers used only by the exclusive Motorista recipe.
import { useEffect, useRef, useState } from 'react';
import { CalendarDays, CarFront, CheckCircle2, ChevronRight, Clock3, Star, UserRound, Wallet } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { loadDriverProfile, type DriverProfileRow } from '@/lib/driverProfile';
import { loadOwnProfilePhotoUrl, refreshProfilePhotoUrl } from '@/lib/profilePhoto';
import { useDriverOnlineClock } from '@/hooks/useDriverOnlineClock';
import { loadDriverMenuToday, type driverMenuRating } from '@/lib/driver-menu93-data';

type Profile = DriverProfileRow & { is_online?: boolean; average_rating?: unknown; blocked_at?: string | null; suspended_at?: string | null };
type Account = { owner: string; profile: Profile; photo: string | null };

export function SteeringWheel93() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="2.5"/>
    <path d="M3 10q4-1 7.2.3M21 10q-4-1-7.2.3M3 12q7 1 7.5 9M21 12q-7 1-7.5 9"/>
  </svg>;
}

export function approval93(p: Profile | null) {
  const state = String(p?.approval_status ?? '').trim().toLowerCase();
  if (p?.suspended_at || ['suspenso','suspended'].includes(state)) return { text:'Cadastro suspenso', tone:'blocked' };
  if (p?.blocked_at || ['bloqueado','blocked'].includes(state)) return { text:'Cadastro bloqueado', tone:'blocked' };
  if (['reprovado','rejected'].includes(state)) return { text:'Cadastro reprovado', tone:'blocked' };
  if (['aprovado','approved'].includes(state)) return { text:'Cadastro aprovado', tone:'approved' };
  if (['pendente','em_analise','pending','in_review'].includes(state)) return { text:'Cadastro em análise', tone:'waiting' };
  return { text:'Cadastro indisponível', tone:'unknown' };
}

export function DriverIdentity93({ account, name, score }: {
  account: Account; name: string; score: ReturnType<typeof driverMenuRating>;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const badge = approval93(account.profile);
  const { rating, count } = score;
  const label = count === 0 ? 'Sem avaliações' : count == null ? 'Avaliação indisponível'
    : (rating == null ? '' : rating.toLocaleString('pt-BR', {minimumFractionDigits:1, maximumFractionDigits:2}) + '/5 · ')
      + count.toLocaleString('pt-BR') + (count === 1 ? ' avaliação' : ' avaliações');
  return <>
    <div className="dm93-avatar">
      {account.photo && failed !== account.photo
        ? <img src={account.photo} alt="Foto do motorista" referrerPolicy="no-referrer" onError={() => setFailed(account.photo)}/>
        : <UserRound size={28} aria-label="Foto indisponível"/>}
    </div>
    <div className="dm93-info">
      <p className="dm93-name">{name}</p>
      <span className="dm93-badge" data-tone={badge.tone}>
        {badge.tone === 'approved' && <CheckCircle2 aria-hidden="true" color="#078543"/>}{badge.text}
      </span>
      <div className="dm93-rating">
        {rating != null && <span className="dm93-stars" aria-hidden="true">
          {Array.from({ length: 5 }, (_, i) => <Star key={i} color="#EAA700" fill={i < Math.round(rating) ? '#FFBA00' : 'none'}/>)}
        </span>}
        <span className="dm93-rating-text">{label}</span>
      </div>
    </div>
    <ChevronRight aria-hidden="true"/>
  </>;
}

export function useMenuAccount93(open: boolean, reload: number) {
  const [account, setAccount] = useState<Account | null>(null);
  const [loading, setLoading] = useState(open);
  const [error, setError] = useState(false);
  useEffect(() => {
    let live = true, generation = 0, owner: string | null = null;
    setAccount(null); setError(false); setLoading(open);
    if (!open) return;
    async function load(expected?: string) {
      const seq = ++generation;
      const current = () => live && seq === generation && document.visibilityState !== 'hidden';
      if (!current()) return;
      setAccount(null); setError(false); setLoading(true);
      try {
        const { data: auth, error: authError } = await supabase.auth.getUser();
        if (!current()) return;
        if (authError || !auth.user || (expected && auth.user.id !== expected)) throw Error('menu_account');
        owner = auth.user.id;
        const row = await loadDriverProfile();
        if (!current()) return;
        if (!row.ok || !row.profile.id || !row.profile.user_id) throw Error('menu_profile');
        const session = await supabase.auth.getSession();
        if (!current()) return;
        if (session.error || session.data.session?.user.id !== owner) throw Error('menu_scope');
        const entry: Account = { owner, profile:row.profile, photo:null };
        setAccount(entry); setLoading(false);
        // Same canonical avatar as the profile editor. Never show a document or identity selfie.
        const canonical = await loadOwnProfilePhotoUrl().catch(() => null);
        if (!current()) return;
        const photo = canonical ?? (row.profile.photo_url ? await refreshProfilePhotoUrl(row.profile.photo_url).catch(() => null) : null);
        if (current() && photo?.startsWith('https://')) setAccount({ ...entry, photo });
      } catch { if (current()) { setAccount(null); setError(true); } }
      finally { if (current()) setLoading(false); }
    }
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'INITIAL_SESSION') return;
      const next = session?.user.id ?? null;
      if (next === owner && event !== 'SIGNED_OUT') return;
      ++generation; owner = next; setAccount(null); setError(!next); setLoading(!!next);
      // Do not await an Auth operation inside the SDK's auth-state callback.
      if (next) queueMicrotask(() => { if (live && owner === next) void load(next); });
    });
    const visibility = () => {
      if (document.visibilityState !== 'hidden') { void load(); return; }
      ++generation;
      setAccount(null); setLoading(true); setError(false);
    };
    document.addEventListener('visibilitychange', visibility);
    void load();
    return () => {
      live = false; ++generation; data.subscription.unsubscribe();
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [open, reload]);
  return { account, loading, error };
}

export function useMenuLogout93(open: boolean, account: Account | null, busy: boolean, online: boolean | undefined,
  close: (open: boolean) => void, logout: () => void | Promise<void>) {
  const [checking, setChecking] = useState(false), [notice, setNotice] = useState('');
  const pending = useRef(false), epoch = useRef(0);
  const current = useRef({ open, account, busy, online }); current.current = { open, account, busy, online };
  useEffect(() => { ++epoch.current; pending.current = false; setChecking(false); setNotice('');
    return () => { ++epoch.current; };
  }, [open, account?.owner, account?.profile.id]);
  const blocked = busy || online === true || account?.profile.is_online === true;
  async function request() {
    if (!open || pending.current || blocked || !account) return;
    const op = epoch.current, { owner, profile } = account;
    const live = () => document.visibilityState !== 'hidden' && current.current.open && op === epoch.current &&
      current.current.account?.owner === owner && current.current.account.profile.id === profile.id;
    const deviceBlocked = () => current.current.busy || current.current.online || window.localStorage.getItem('apois:driver:online') === '1';
    pending.current = true; setChecking(true); setNotice('');
    try {
      if (deviceBlocked()) { setNotice('Fique offline antes de sair.'); return; }
      // Read only. Never switch off presence or stop a service to make logout possible.
      const [row, rides] = await Promise.all([loadDriverProfile(), supabase.from('rides').select('id')
        .eq('driver_id', profile.id).in('status', ['motorista_a_caminho','motorista_chegou','em_viagem']).limit(1)]);
      if (!live()) return;
      if (!row.ok || row.profile.id !== profile.id || row.profile.user_id !== profile.user_id ||
          rides.error || !Array.isArray(rides.data)) throw Error('menu_scope');
      if (rides.data.length) { setNotice('Conclua a corrida ativa antes de sair.'); return; }
      const serverOnline = (row.profile as Profile).is_online;
      if (serverOnline === true) { setNotice('Fique offline antes de sair.'); return; }
      if (serverOnline !== false) throw Error('menu_presence_unknown');
      const session = await supabase.auth.getSession();
      if (!live()) return;
      if (session.error || session.data.session?.user.id !== owner) throw Error('menu_session');
      if (deviceBlocked()) { setNotice('Fique offline antes de sair.'); return; }
      await logout(); if (live()) close(false);
    } catch { if (live()) setNotice('Não foi possível confirmar a saída com segurança. Tente novamente.'); }
    finally { if (op === epoch.current) { pending.current = false; setChecking(false); } }
  }
  return { request, disabled: !account || blocked || checking, checking, notice: notice || (busy ? 'Conclua a operação antes de sair.' : blocked ? 'Fique offline antes de sair.' : '') };
}

const money = new Intl.NumberFormat('pt-BR', { style:'currency', currency:'BRL' });
const missing = 'Indisponível';
export function DriverToday93({ profile, online, open, revision }: {
  profile: Profile | null; online?: boolean; open: boolean; revision?: number;
}) {
  const driver = open ? profile?.id : undefined;
  const [result, setResult] = useState<{ owner:string; day:string; rides:number|null; earningsCents:number|null } | null>(null);
  useEffect(() => {
    if (!driver) return;
    let live = true, request = 0, timer = 0;
    const refresh = async () => {
      if (document.visibilityState === 'hidden') return;
      const rev = ++request, now = new Date();
      const next = new Date(now); next.setHours(24,0,0,0);
      clearTimeout(timer); timer = window.setTimeout(() => { if (live) void refresh(); }, next.getTime() - now.getTime() + 5);
      const values = await loadDriverMenuToday(driver, now).catch(() => ({ rides:null, earningsCents:null }));
      if (live && rev === request) setResult({ owner:driver, day:now.toDateString(), ...values });
    };
    // The account hook clears the drawer on hide and revalidates its owner on resume.
    void refresh();
    return () => { live = false; clearTimeout(timer); };
  }, [driver, revision]);
  const data = driver && result?.owner === driver && result.day === new Date().toDateString() ? result : null;
  const service = !profile ? undefined : online ?? (typeof profile.is_online === 'boolean' ? profile.is_online : undefined);
  const elapsed = useDriverOnlineClock(open && service === true ? profile?.user_id ?? null : null, open && service === true);
  const session = service == null ? missing : !service ? 'Offline' : elapsed === 'Aguardando' ? 'Online' : elapsed;
  return <section data-driver-today93="true" data-apois-premium-driver-summary aria-label="Resumo do dia">
    <header><CalendarDays aria-hidden="true"/><h3>Hoje</h3><span>{service == null ? 'Situação indisponível' : service ? 'Em serviço' : 'Fora de serviço'}</span></header>
    <dl data-apois-driver-stats-bho419>
      <div><CarFront aria-hidden="true"/><dt className="apois-bho419-stat-label">Corridas</dt>
        <dd data-unavailable={data?.rides == null} aria-label="Corridas concluídas hoje">{data?.rides ?? missing}</dd></div>
      <div><Wallet aria-hidden="true"/><dt className="apois-bho419-stat-label">Ganhos</dt>
        <dd data-unavailable={data?.earningsCents == null} aria-label="Ganhos liquidados hoje">{data?.earningsCents != null ? money.format(data.earningsCents/100) : missing}</dd></div>
      <div><Clock3 aria-hidden="true"/><dt className="apois-bho419-stat-label">Online (sessão)</dt>
        <dd data-unavailable={session === missing}>{session}</dd></div>
    </dl>
  </section>;
}
