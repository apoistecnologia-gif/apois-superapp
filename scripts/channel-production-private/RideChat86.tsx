import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MessageCircle, Send, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

type Message = { id: string; mine: boolean; body: string; sent_at: string };
type Post = { id: string; body: string };
type Names = { self: string; peer: string };

// Never render a raw profile label, including on a malformed server response.
function firstName(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const token = value.slice(0, 256).normalize('NFKC').trim().split(/\s+/, 1)[0] ?? '';
  return token.length <= 40 && /^[A-Za-zÀ-ÖØ-öø-ÿĀ-ſ]+(?:[-'’][A-Za-zÀ-ÖØ-öø-ÿĀ-ſ]+)*$/.test(token)
    ? token : fallback;
}

// Sequences are bigint in PostgreSQL. Never round a cursor through a JS number.
function page(data: unknown, after: string): Message[] {
  if (!Array.isArray(data) || data.length > 60) throw Error('chat_page');
  let last = after;
  return data.map((row) => {
    if (!row || typeof row.id !== 'string' || !/^[1-9]\d{0,18}$/.test(row.id) ||
        BigInt(row.id) <= BigInt(last) || typeof row.mine !== 'boolean' ||
        typeof row.body !== 'string' || !row.body.trim() || row.body.length > 1000 ||
        typeof row.sent_at !== 'string' || !Number.isFinite(Date.parse(row.sent_at))) {
      throw Error('chat_message');
    }
    last = row.id;
    return { id: last, mine: row.mine, body: row.body, sent_at: row.sent_at };
  });
}

function messageId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 15) | 64;
  bytes[8] = (bytes[8]! & 63) | 128;
  return Array.from(bytes, (v, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + v.toString(16).padStart(2, '0')).join('');
}

// A keyed, in-memory conversation. No text in storage, telemetry, URLs or pushes.
export function RideChat86({rideId}: {rideId: string}) {
  return <Conversation key={rideId} rideId={rideId}/>;
}

function Conversation({rideId}: {rideId: string}) {
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [names, setNames] = useState<Names | null>(null);
  const [draft, setDraft] = useState('');
  const [note, setNote] = useState('Conectando…');
  const [sending, setSending] = useState(false);
  const modal = useRef<HTMLDialogElement>(null);
  const history = useRef<HTMLDivElement>(null);
  const opened = useRef(false);
  const retry = useRef<Post | null>(null);
  const refresh = useRef<(post?: Post) => void>(() => {});

  useEffect(() => {
    let stopped = false, failures = 0, after = '0';
    let scope: string | null = null;
    let timer: number | undefined;
    let pending: AbortController | null = null;
    let pendingPost = false;
    const stop = () => {
      stopped = true;
      clearTimeout(timer);
      pending?.abort();
      retry.current = null;
    };
    const clearDialog = () => {
      scope = null; after = '0'; retry.current = null;
      setNames(null);
      setDraft(''); setMessages([]); setUnread(false); setSending(false);
    };
    const expire = () => {
      stop();
      clearDialog();
      setNote('Esta conversa não está disponível.');
    };
    // Use the signed-in client. The RPC checks both participants on every read/write.
    const sync = async (post?: Post) => {
      if (stopped || pendingPost || document.hidden || (post && !scope)) return;
      clearTimeout(timer);
      pending?.abort();
      const controller = new AbortController();
      pending = controller;
      pendingPost = Boolean(post);
      if (post) { retry.current = post; setSending(true); }
      const deadline = window.setTimeout(() => controller.abort(), 10000);
      let more = false;
      try {
        const {data, error} = await supabase.rpc('apois_ride_chat_v1_with_names' as never, {
          _ride_id: rideId, _after: after, _scope: scope, _body: post?.body ?? null, _client_id: post?.id ?? null,
        } as never).abortSignal(controller.signal);
        if (stopped || pending !== controller) return;
        if (error?.code === '42501') { expire(); return; }
        const result = data as unknown as Record<string, unknown> | null;
        const binding = result?.['scope'];
        if (error?.message === 'CHAT_CHANGED' || (!error && scope && scope !== binding)) {
          // A reassignment may keep the same ride ID and the same first name.
          clearDialog(); failures = 0; more = true;
          setNote('A conversa mudou. Atualizando…');
          return;
        }
        if (error) throw error;
        if (!result || typeof binding !== 'string' || !/^[a-f0-9]{64}$/.test(binding)) throw Error('chat_scope');
        const incoming = page(result['messages'], after);
        scope = binding;
        const self = firstName(result['self_name'], 'Você');
        const peer = firstName(result['peer_name'], 'Contato');
        setNames(old => old?.self === self && old.peer === peer ? old : { self, peer });
        more = after !== '0' && incoming.length === 60;
        if (incoming.length) {
          after = incoming[incoming.length - 1]!.id;
          setMessages(existing => existing.concat(incoming).slice(-120));
          if (!opened.current && incoming.some(row => !row.mine)) setUnread(true);
        }
        if (post) { retry.current = null; setDraft(''); }
        if (!retry.current) setNote('');
        failures = 0;
      } catch (error) {
        if (stopped || pending !== controller) return;
        failures = Math.min(4, failures + 1);
        if (post || !retry.current) setNote(
          (error as {message?: string})?.message === 'CHAT_LIMIT' ? 'Aguarde um pouco para enviar.' :
          post ? 'Envio não confirmado. Tente enviar de novo.' : 'Sem conexão com o chat. Tentando novamente…');
      } finally {
        clearTimeout(deadline);
        if (pending === controller) {
          pending = null; pendingPost = false;
          if (!stopped && post) setSending(false);
          if (!stopped && !document.hidden) {
            const delay = failures ? 3000 * (2 ** failures) : more ? 300 : opened.current ? 3000 : 15000;
            timer = window.setTimeout(() => void sync(), delay);
          }
        }
      }
    };
    refresh.current = sync;
    const resume = () => {
      if (!document.hidden) void sync();
      else { clearTimeout(timer); if (!pendingPost) pending?.abort(); }
    };
    let actor: string | undefined;
    const {data: auth} = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || (session && actor && session.user.id !== actor)) expire();
      else if (session) actor = session.user.id;
    });
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('online', resume);
    void sync();
    return () => {
      stop(); auth.subscription.unsubscribe();
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('online', resume);
    };
  }, [rideId]);

  useLayoutEffect(() => {
    opened.current = open;
    const box = modal.current;
    if (!open || !box) return;
    setUnread(false);
    box.showModal();
    refresh.current();
    const viewport = window.visualViewport;
    const adjust = () => {
      const height = viewport?.height ?? window.innerHeight;
      box.style.height = Math.min(550, Math.max(120, height - 16)) + 'px';
      box.style.top = (viewport?.offsetTop ?? 0) + Math.max(8, height - 558) + 'px';
    };
    adjust();
    viewport?.addEventListener('resize', adjust);
    viewport?.addEventListener('scroll', adjust);
    window.addEventListener('resize', adjust);
    return () => {
      viewport?.removeEventListener('resize', adjust);
      viewport?.removeEventListener('scroll', adjust);
      window.removeEventListener('resize', adjust);
      box.close();
    };
  }, [open]);

  useLayoutEffect(() => {
    if (open && history.current) history.current.scrollTop = history.current.scrollHeight;
  }, [open, messages]);

  const title = unread ? 'Chat da corrida, nova mensagem' : 'Chat da corrida';
  return <>
    <button type="button" data-apois-ride-chat86="true" aria-label={title} aria-haspopup="dialog"
      className="pointer-events-auto relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-900 shadow-md"
      onClick={() => setOpen(true)}>
      <MessageCircle size={23} aria-hidden="true"/>
      {unread && <span className="absolute right-0 top-0 h-3.5 w-3.5 rounded-full border-2 border-white bg-[#D50923]"/>}
    </button>
    {open && createPortal(<dialog ref={modal} aria-label="Chat da corrida" onCancel={() => setOpen(false)}
      style={{position:'fixed',margin:'0 auto',bottom:'auto',width:'min(94vw,440px)',maxWidth:'none',maxHeight:'none'}}
      className="overflow-hidden rounded-3xl border-0 bg-white p-0 text-zinc-900 shadow-xl backdrop:bg-black/40">
      <div className="flex h-full min-h-0 flex-col">
        <header className="flex shrink-0 items-center justify-between border-b border-zinc-100 pl-4">
          <strong className="min-w-0 truncate" data-chat-peer="true">{names?.peer ?? 'Chat da corrida'}</strong>
          <button type="button" aria-label="Fechar chat" className="flex h-12 w-12 shrink-0 items-center justify-center" onClick={() => setOpen(false)}><X size={22}/></button>
        </header>
        <div ref={history} role="log" aria-live="polite" className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain bg-zinc-50 p-3">
          {!messages.length && !note && <p className="px-3 text-center text-sm text-zinc-600">Combine o encontro por aqui. Não envie o PIN ou dados pessoais.</p>}
          {messages.map(m => <p key={m.id} className={'w-fit max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-[15px] [overflow-wrap:anywhere] '+
            (m.mine ? 'ml-auto rounded-br-sm bg-zinc-900 text-white' : 'mr-auto rounded-bl-sm bg-white text-zinc-900 shadow-sm')}>
            <strong className="block text-xs font-semibold" data-chat-author="true">{m.mine ? names?.self : names?.peer}</strong>
            {m.body}<time className="ml-2 inline-block text-[11px] opacity-75" dateTime={m.sent_at}>
              {new Date(m.sent_at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}
            </time>
          </p>)}
        </div>
        {note && <p role="status" className="shrink-0 px-3 pt-1 text-center text-xs text-zinc-700">{note}</p>}
        {names && <form className="flex shrink-0 items-center gap-2 p-2" onSubmit={e => {
          e.preventDefault();
          const body = draft.trim();
          if (!body || sending) return;
          refresh.current(retry.current?.body === body ? retry.current : {id:messageId(),body});
        }}>
          <input type="text" enterKeyHint="send" autoComplete="off" aria-label="Mensagem" maxLength={500} readOnly={sending}
            placeholder="Mensagem" value={draft} onChange={e => setDraft(e.target.value)}
            className="h-12 min-w-0 flex-1 rounded-full border border-zinc-300 bg-white px-4 text-base text-zinc-900"/>
          <button type="submit" aria-label="Enviar mensagem" disabled={!draft.trim() || sending}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#CB1226] text-white disabled:opacity-50"><Send size={20}/></button>
        </form>}
      </div>
    </dialog>,document.body)}
  </>;
}
