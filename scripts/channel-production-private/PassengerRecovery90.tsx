import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { ArrowLeft, Check, Eye, EyeOff, KeyRound, Mail, ShieldCheck } from "lucide-react";
import { PassengerRecovery, RecoveryError } from "@/lib/passenger-recovery90";

const steps = {
  request: { title: "Recuperar senha", icon: Mail },
  code: { title: "Confira seu e-mail", icon: ShieldCheck },
  password: { title: "Crie uma nova senha", icon: KeyRound },
  done: { title: "Senha alterada com sucesso.", icon: Check },
};
type Step = keyof typeof steps;
type Action = "send" | "existing" | "verify" | "save";
const field = "mt-1.5 block min-h-12 w-full rounded-2xl border border-[#D5D8E0] bg-white px-4 py-3 text-base font-normal text-[#17181C] outline-none focus:border-[#D5121D] focus:ring-2 focus:ring-[#E51B23]/20";
const secondary = "min-h-11 rounded-xl px-2 text-sm font-bold text-[#C9141B] disabled:text-[#626975]";

function PasswordField({ confirm, value, change, busy }: {
  confirm?: boolean; value: string; change: (next: string) => void; busy: boolean;
}) {
  const [show, setShow] = useState(false);
  const id = confirm ? "apois-confirm-password" : "apois-new-password";
  const label = confirm ? "Confirmar nova senha" : "Nova senha";
  return <div>
    <label htmlFor={id} className="text-sm font-bold">{label}</label>
    <div className="relative">
      <input id={id} autoComplete="new-password" type={show ? "text" : "password"} value={value}
        autoCapitalize="none" spellCheck={false} required disabled={busy} onChange={e => change(e.target.value)}
        className={`${field} pr-14`} />
      <button type="button" aria-controls={id} aria-pressed={show} disabled={busy}
        aria-label={`${show ? "Ocultar" : "Mostrar"} ${confirm ? "confirmação" : "senha"}`}
        onClick={() => setShow(!show)} className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-2xl text-[#545C69]">
        {show ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
      </button>
    </div>
  </div>;
}

function RecoveryForm({ owner }: { owner: string | null }) {
  const profile = owner !== null;
  const [step, setStep] = useState<Step>("request");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [until, setUntil] = useState(0);
  const [wait, setWait] = useState(0);
  const [existing, setExisting] = useState(false);
  const flow = useRef<PassengerRecovery | null>(null);
  const pending = useRef(false);
  const title = useRef<HTMLHeadingElement>(null);
  const { title: heading, icon: Icon } = steps[step];
  const Heading = profile ? "h3" : "h1";

  const discard = useCallback(() => {
    flow.current?.close();
    flow.current = null;
  }, []);
  useEffect(() => discard, [discard, owner]);
  const restart = useCallback((notice = "") => {
    discard();
    setStep("request");
    setCode(""); setPassword(""); setRepeat(""); setError(notice);
  }, [discard]);

  useEffect(() => {
    if (step !== "request") title.current?.focus();
  }, [step]);
  useEffect(() => {
    if (!until) return;
    function tick() {
      const seconds = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setWait(seconds);
      if (!seconds) setUntil(0);
    }
    const timer = setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", tick); };
  }, [until]);
  useEffect(() => {
    if (step !== "password" || busy) return;
    const expires = flow.current?.expiresAt ?? 0;
    function expire() {
      if (!pending.current && Date.now() >= expires) restart(new RecoveryError("expired").message);
    }
    const timer = setTimeout(expire, Math.max(0, expires - Date.now()));
    document.addEventListener("visibilitychange", expire);
    return () => { clearTimeout(timer); document.removeEventListener("visibilitychange", expire); };
  }, [step, busy, restart]);

  async function submit(action: Action) {
    if (pending.current || (action === "send" && Date.now() < until)) return;
    const attempt = flow.current ??= new PassengerRecovery(owner);
    pending.current = true;
    setBusy(true); setError("");
    try {
      if (action === "send" || action === "existing") {
        await attempt.start(email, action === "send");
        if (flow.current !== attempt) return;
        if (action === "send") { setWait(60); setUntil(Date.now() + 60_000); }
        setExisting(action === "existing"); setCode(""); setStep("code");
      } else if (action === "verify") {
        await attempt.confirm(code);
        if (flow.current !== attempt) return;
        setCode(""); setStep("password");
      } else {
        await attempt.save(password, repeat, () => {
          toast.success("Senha alterada. Entre novamente com a nova senha.");
        });
        if (flow.current !== attempt) return;
        setPassword(""); setRepeat(""); setEmail(""); setStep("done");
      }
    } catch (cause) {
      if (flow.current !== attempt) return;
      const problem = cause instanceof RecoveryError ? cause : new RecoveryError("network");
      if (["expired", "changed", "unsupported"].includes(problem.reason)) restart(problem.message);
      else {
        if (problem.reason === "invalid") setCode("");
        setError(problem.message);
      }
    } finally {
      pending.current = false;
      if (!flow.current || flow.current === attempt) setBusy(false);
    }
  }

  const action = step === "code" ? "verify" : step === "password" ? "save" : "send";
  const button = action === "verify" ? "Confirmar código" : action === "save" ? "Salvar nova senha" : "Enviar código";
  return <section data-apois-recovery90={profile ? "profile" : "login"} className="space-y-4 text-[#17181C]">
    <div className={profile ? "flex items-center gap-2" : "space-y-4"}>
      <span className={`grid shrink-0 place-items-center rounded-2xl bg-[#FFF0F1] text-[#D5121D] ${profile ? "size-10" : "size-14"}`}>
        <Icon size={profile ? 21 : 27} aria-hidden />
      </span>
      <Heading ref={title} tabIndex={-1} className={`font-extrabold tracking-tight outline-none ${profile ? "text-lg" : "text-[26px] leading-tight"}`}>
        {heading}
      </Heading>
    </div>
    {step === "done" ? <p role="status" className="text-sm leading-6 text-[#505764]">
      {profile ? "Se o aplicativo pedir que você entre novamente, use a nova senha." : "Volte ao login e entre com a nova senha."}
    </p> : <form noValidate data-apois-corridas-public-form-contrast-v1 className="space-y-4" aria-busy={busy}
      onSubmit={event => { event.preventDefault(); void submit(action); }}>
      {step === "request" && <>
        <p className="text-sm leading-5 text-[#505764]">{profile
          ? "Use o código enviado ao e-mail confirmado desta conta."
          : "Informe o e-mail que você usa para entrar na APOIS."}</p>
        {!profile && <label className="block text-sm font-bold" htmlFor="apois-recover-email">E-mail
          <input className={field} type="email" id="apois-recover-email" autoComplete="email" inputMode="email"
            autoCapitalize="none" spellCheck={false} required maxLength={254} value={email} disabled={busy}
            onChange={event => { setEmail(event.target.value); setError(""); }} />
        </label>}
      </>}
      {step === "code" && <>
        <div className="space-y-1 text-sm leading-5 text-[#505764]">
          <p>{existing ? "Digite o código do seu último e-mail de recuperação." : profile
            ? "Digite o código enviado ao e-mail desta conta."
            : "Se houver uma conta com esse e-mail, você receberá um código."}</p>
          {!profile && <p className="break-all font-bold text-[#252932]">{email.trim().toLowerCase()}</p>}
          <p>Se recebeu um link, abra-o neste aparelho.</p>
        </div>
        <label htmlFor="apois-recovery-code" className="block text-sm font-bold">Código de recuperação
          <input id="apois-recovery-code" className={`${field} text-center text-xl font-bold tabular-nums tracking-[0.21em]`}
            type="text" required autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6,10}"
            spellCheck={false} autoCapitalize="none" disabled={busy} value={code}
            onChange={event => {
              const next = event.target.value.replace(/[\s-]/g, "");
              if (/^[0-9]{0,10}$/.test(next)) { setCode(next); setError(""); }
              else { setCode(""); setError(new RecoveryError("format").message); }
            }} />
        </label>
      </>}
      {step === "password" && <>
        <p className="text-sm leading-5 text-[#505764]">Use pelo menos 6 caracteres. Não repita sua senha atual.</p>
        <PasswordField value={password} busy={busy} change={value => { setPassword(value); setError(""); }} />
        <PasswordField confirm value={repeat} busy={busy} change={value => { setRepeat(value); setError(""); }} />
      </>}
      {error && <p role="alert" className="rounded-xl bg-[#FFF0F1] px-3 py-2.5 text-sm font-medium leading-5 text-[#A30F1A]">{error}</p>}
      <button type="submit" disabled={busy || (action === "send" && !!wait)}
        className="min-h-12 w-full rounded-2xl bg-[#DA1420] px-3 py-3 text-base font-bold text-white disabled:bg-[#666D78]">
        {busy ? "Aguarde…" : action === "send" && wait ? `Enviar código em ${wait}s` : button}
      </button>
      {step === "request" && <button type="button" className={`${secondary} w-full`} disabled={busy}
        onClick={() => void submit("existing")}>Já tenho um código</button>}
      {step === "code" && <div className="flex flex-wrap items-center justify-center gap-x-1">
        <button type="button" className={secondary} disabled={busy || !!wait} onClick={() => void submit("send")}>
          {wait ? `Reenviar código em ${wait}s` : "Reenviar código"}
        </button>
        {!profile && <button type="button" className={secondary} disabled={busy} onClick={() => restart()}>Alterar e-mail</button>}
      </div>}
    </form>}
  </section>;
}

export function PassengerProfileRecovery({ userId }: { userId: string }) {
  return <RecoveryForm owner={userId} key={userId} />;
}

export function RecoverPasswordPage() {
  return <main className="min-h-[100dvh] bg-[#F7F7F8] px-5 pb-[max(24px,env(safe-area-inset-bottom))] pt-[max(22px,env(safe-area-inset-top))]">
    <div className="mx-auto max-w-[430px]">
      <Link to="/login" replace data-apois-public-touch-v1="true" className="mb-6 inline-flex min-h-11 items-center gap-2 rounded-xl text-sm font-bold text-[#C9141B]">
        <ArrowLeft size={19} aria-hidden />Voltar para o login
      </Link>
      <div className="rounded-[26px] border border-[#E9EAED] bg-white p-5 shadow-[0_12px_34px_rgba(17,17,17,.06)]">
        <RecoveryForm owner={null} />
      </div>
    </div>
  </main>;
}
