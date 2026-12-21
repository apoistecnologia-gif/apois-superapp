import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ratingSessionScope } from "@/lib/passengerReadModel";
import { supabase } from "@/integrations/supabase/client";
import { parseOffer, pixArgs, type PixAction, type PixOffer } from "@/lib/passenger-pix-contract88";
import { qrcode } from "@/lib/qrcode-generator-2.0.4.mjs";

type View = { scope: string; offer: PixOffer | null; until: number; busy: boolean; failed: boolean };
const payable = (offer: PixOffer | null) => offer?.state === "offer" || offer?.state === "presented";
const pending = (offer: PixOffer | null) => payable(offer) || offer?.state === "reported";
const connected = () => !document.hidden && navigator.onLine !== false;

// The caller binds this hook to the passenger/session, ride, driver assignment,
// fare and active screen. Nothing financial is persisted, logged or put in a URL.
export function usePassengerPix88(scope: string | null, sessionKey: string | null,
  rideId: string, cents: number, refresh: () => Promise<unknown>) {
  const [view, setView] = useState<View | null>(null);
  const refreshRef = useRef(refresh);
  const dispatch = useRef<(action: PixAction) => void>(() => {});
  useLayoutEffect(() => { refreshRef.current = refresh; }, [refresh]);

  useLayoutEffect(() => {
    setView(null);
    if (!scope || !sessionKey || !Number.isSafeInteger(cents) || cents <= 0) return;
    let disposed = false, until = 0;
    let prior: PixOffer | null = null;
    let controller: AbortController | null = null;
    let operation: PixAction = "status";
    let poll: number | undefined, deadline: number | undefined;
    const clear = () => {
      window.clearTimeout(poll);
      window.clearTimeout(deadline);
      const pending = controller;
      controller = null;
      pending?.abort();
    };
    const failed = () => {
      prior = null;
      until = 0;
      setView({scope, offer: null, until, busy: false, failed: true});
    };
    const read = async (action: PixAction) => {
      if (disposed || !connected()) return;
      const args = pixArgs(rideId, action, prior);
      if (!args || (action !== "status" && performance.now() >= until)) return;
      // A background poll may be slow. A deliberate tap supersedes only a
      // status read, never another payment action or its deadline.
      if (controller) {
        if (operation !== "status" || action === "status") return;
        controller.abort();
      }
      window.clearTimeout(poll);
      const request = new AbortController();
      controller = request;
      operation = action;
      const live = () => !disposed && controller === request && connected();
      if (action !== "status") setView({scope, offer: prior, until, busy: true, failed: false});
      const timeout = window.setTimeout(() => request.abort(), 7500);
      let delay = 0;
      try {
        // A session switch, even to the same account, invalidates the screen.
        const checked = async () => {
          const current = await supabase.auth.getSession();
          if (!live() || request.signal.aborted || current.error || ratingSessionScope(current.data.session) !== sessionKey)
            throw Error("pix_session_changed");
        };
        const rpc = async () => {
          await checked();
          const started = performance.now();
          const reply = await supabase.rpc("apois_ride_pix_v1" as never, args as never).abortSignal(request.signal);
          await checked();
          const offer = reply.error ? null : parseOffer(reply.data, cents, prior);
          if (!offer) throw Error("pix_unavailable");
          return {offer, started};
        };
        const {offer, started} = await Promise.race([rpc(), new Promise<never>((_, reject) => {
          request.signal.addEventListener("abort", () => reject(Error("pix_timeout")), {once: true});
        })]);
        if (!live()) return;
        window.clearTimeout(deadline);
        // The server clock is authoritative. Deduct the full round trip and
        // never lengthen an existing window without the one server extension.
        const end = started + offer.remainingMs;
        until = prior && pending(prior) && prior.extended === offer.extended ? Math.min(until, end) : end;
        const left = until - performance.now();
        if (pending(offer) && left <= 0) throw Error("pix_deadline");
        prior = offer;
        setView({scope, offer, until, busy: false, failed: false});
        if (pending(offer)) {
          deadline = window.setTimeout(() => {
            clear();
            failed();
            void read("status");
          }, left);
        }
        if (offer.timed_out || offer.state === "cancelled") {
          void refreshRef.current().catch(() => {});
        } else if (offer.state !== "received") {
          delay = offer.state === "reported" ? 3500 : offer.state === "review" ? 12000 : 6000;
        }
      } catch {
        if (live()) {
          window.clearTimeout(deadline);
          failed();
          // Ambiguous mutation: only query status, never replay it.
          delay = 6000;
        }
      } finally {
        window.clearTimeout(timeout);
        if (controller === request) {
          controller = null;
          if (delay && connected() && !disposed) poll = window.setTimeout(() => void read("status"), delay);
        }
      }
    };
    const resume = () => {
      clear();
      prior = null;
      until = 0;
      if (!connected()) { failed(); return; }
      setView(null);
      void read("status");
    };
    dispatch.current = action => { void read(action); };
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("online", resume);
    window.addEventListener("offline", resume);
    resume();
    return () => {
      disposed = true;
      clear();
      dispatch.current = () => {};
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("online", resume);
      window.removeEventListener("offline", resume);
    };
  }, [scope, sessionKey, rideId, cents]);
  const current = scope && view?.scope === scope ? view : null;
  return {view: current, received: current?.offer?.state === "received",
    run: (action: PixAction) => { if (current && !current.busy) dispatch.current(action); }};
}

function LocalQR({code}: {code: string}) {
  const {path, size} = useMemo(() => {
    const qr = qrcode(0, "M");
    qr.addData(code, "Byte");
    qr.make();
    const count = qr.getModuleCount();
    let path = "";
    for (let y = 0; y < count; y++) for (let x = 0; x < count; x++) {
      if (qr.isDark(y, x)) path += `M${x + 4} ${y + 4}h1v1h-1z`;
    }
    return {path, size: count + 8};
  }, [code]);
  return <svg role="img" aria-label="QR Code Pix do motorista" className="mx-auto block max-w-full bg-white"
    viewBox={`0 0 ${size} ${size}`} width={size * 3} height={size * 3} shapeRendering="crispEdges">
    <path d={path} fill="#000"/>
  </svg>;
}

function Countdown({until}: {until: number}) {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(performance.now()), 500);
    return () => window.clearInterval(timer);
  }, []);
  const secs = Math.max(0, Math.ceil((until - now) / 1000));
  return <span role="timer" className="tabular-nums" aria-label="Tempo restante">
    {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")}
  </span>;
}

const primary = "min-h-12 w-full rounded-xl bg-[#C9141B] px-3 py-2 font-bold text-white disabled:opacity-50";
const secondary = "min-h-11 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 font-bold text-[#1F2937] disabled:opacity-50";

export function PassengerPix88({pix}: {pix: ReturnType<typeof usePassengerPix88>}) {
  const {view, run} = pix;
  const offer = view?.offer;
  const [copy, setCopy] = useState<"idle" | "copied" | "manual">("idle");
  const [confirming, setConfirming] = useState(false);
  const [showQR, setShowQR] = useState(false);
  useEffect(() => { setCopy("idle"); setConfirming(false); setShowQR(false); }, [offer?.br_code]);
  if (!view) return <p role="status" className="text-center text-sm">Consultando o Pix da corrida…</p>;
  if (view.failed || !offer) return <div className="space-y-2 text-sm">
    <p role="alert">Não foi possível conferir o Pix. Não faça outra transferência. Confira seu extrato e atualize a situação da corrida.</p>
    <button type="button" className={secondary} onClick={() => run("status")}>Atualizar Pix</button>
  </div>;
  const amount = (offer.amount_cents / 100).toLocaleString("pt-BR", {style: "currency", currency: "BRL"});
  const copyCode = async () => {
    if (!offer.br_code || !connected() || performance.now() >= view.until || view.busy) return;
    try { await navigator.clipboard.writeText(offer.br_code); setCopy("copied"); }
    catch { setCopy("manual"); }
  };
  return <section data-apois-passenger-pix88 aria-label="Pix direto ao motorista" aria-busy={view.busy}
    className="space-y-3 rounded-2xl border border-[#E2E4E8] bg-white p-3 text-sm leading-5 text-[#111827]">
    <div className="flex flex-wrap items-center justify-between gap-2 text-base font-black">
      <h2>Pix · {amount}</h2>{pending(offer) && <Countdown until={view.until}/>}
    </div>
    {payable(offer) && <>
      <p>Recebedor: <strong className="break-words">{offer.recipient_name}</strong></p>
      {offer.state === "offer" ? <>
        <p>Confirme que está pronto para embarcar. O motorista sai após conferir o crédito no banco.</p>
        <button type="button" className={primary} disabled={view.busy} onClick={() => run("present")}>Estou pronto para embarcar · Ver Pix</button>
      </> : <>
        <p>Confira o titular e o valor no seu banco. Se houver diferença, não pague. Depois de transferir, volte aqui e avise o motorista.</p>
        <button type="button" className={primary} disabled={view.busy} onClick={() => void copyCode()}>
          {copy === "copied" ? "Pix copiado · Copiar de novo" : "Copiar código Pix"}
        </button>
        {copy === "manual" && <label className="block">Selecione e copie o código manualmente:
          <textarea className="block w-full select-text rounded-lg border p-2" readOnly rows={3}
            value={offer.br_code ?? ""} onFocus={e => e.currentTarget.select()}/>
        </label>}
        <button type="button" className={secondary} aria-expanded={showQR} onClick={() => setShowQR(!showQR)}>
          {showQR ? "Ocultar QR Code" : "Mostrar QR Code"}
        </button>
        {showQR && offer.br_code && <LocalQR code={offer.br_code}/>}
        {!confirming ? <button type="button" className={secondary} disabled={view.busy} onClick={() => setConfirming(true)}>Já fiz o Pix</button> : <>
          <p>Seu banco concluiu a transferência de {amount}? A APOIS não confirma pagamentos pelo banco.</p>
          <button type="button" className={primary} disabled={view.busy} onClick={() => run("report")}>Sim, avisar o motorista</button>
          <button type="button" className={secondary} disabled={view.busy} onClick={() => setConfirming(false)}>Ainda não</button>
        </>}
      </>}
      {!offer.extended && <button type="button" className={secondary} disabled={view.busy} onClick={() => run("extend")}>Problema no banco? +1 min</button>}
      <p className="text-xs text-[#4B5563]">O motorista também precisa confirmar antes do fim do prazo. Sem confirmação, a corrida será cancelada. Não pague duas vezes.</p>
    </>}
    {offer.state === "reported" && <p role="status">Motorista avisado. Ele precisa confirmar o crédito até o fim do prazo. Se não confirmar, a corrida será cancelada e o Pix ficará em análise. Não pague novamente.</p>}
    {offer.state === "received" && <p role="status">O motorista declarou que recebeu o Pix. A APOIS não verifica o crédito no banco.</p>}
    {offer.state === "review" && <p role="alert">{offer.timed_out?"Prazo encerrado. A corrida foi cancelada. ":""}Pix em análise. Não pague novamente. Confira seu extrato, guarde o comprovante e reporte o problema abaixo.</p>}
    {(offer.state === "expired" || offer.state === "cancelled") && <p role="alert">Pix encerrado. Não use o código. Se já transferiu, guarde o comprovante e solicite ajuda.</p>}
    {!payable(offer) && offer.state !== "received" && <button type="button" className={secondary} onClick={() => run("status")}>Atualizar situação</button>}
  </section>;
}
