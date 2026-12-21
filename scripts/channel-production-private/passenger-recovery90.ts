import { AuthClient, type Session, type User } from "@supabase/supabase-js";
import { Capacitor } from "@capacitor/core";
import { supabase } from "@/integrations/supabase/client";
import { requestProfileRecovery } from "@/lib/passenger-profile-recovery";
import { ratingSessionScope } from "@/lib/passengerReadModel";
import { matchesRecoveryGrant, type RecoveryGrant } from "@/lib/passenger-recovery-proof";

// Never exchange a numeric OTP through the application's PKCE callback. A successful
// verifyOtp signs its client in; using the shared client would navigate away before
// the form is saved and could replace the passenger's current ride session.
let sequence = 0;
function isolatedAuth() {
  return new AuthClient({
    url: `${import.meta.env["VITE_SUPABASE_URL"]}/auth/v1`,
    headers: { apikey: import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] },
    storageKey: `apois-recovery-volatile-${++sequence}`,
    persistSession: false, autoRefreshToken: false, detectSessionInUrl: false,
  });
}

const normalize = (email: string) => email.trim().toLowerCase();
export const validCode = (code: string) => /^[0-9]{6,10}$/.test(code);
export const confirmationMs = 5 * 60_000;

const messages = {
  email: "Informe um e-mail válido.",
  unsupported: "Esta conta não tem acesso por senha com e-mail confirmado. Se você entra pelo Google, gerencie sua senha na conta Google.",
  changed: "A conta ou a sessão mudou. Reabra a recuperação de senha.",
  send: "Não foi possível solicitar o código. Verifique sua conexão e tente novamente.",
  network: "Não foi possível conectar. Verifique a internet e tente novamente.",
  limited: "Muitas tentativas em pouco tempo. Aguarde alguns minutos antes de tentar novamente.",
  format: "Digite todos os números do código recebido por e-mail.",
  invalid: "Código inválido ou expirado. Confira o último e-mail ou solicite outro código.",
  expired: "A confirmação expirou. Solicite um novo código.",
  mismatch: "As senhas não coincidem.",
  short: "A senha deve ter pelo menos 6 caracteres.",
  weak: "Escolha uma senha mais forte, com letras, números e símbolos.",
  same: "Escolha uma senha diferente da atual.",
  save: "Não foi possível confirmar a alteração. Tente novamente ou solicite outro código.",
} as const;
type Failure = keyof typeof messages;
export class RecoveryError extends Error {
  constructor(readonly reason: Failure) { super(messages[reason]); }
}

function failed(error: unknown, fallback: Failure): never {
  const { code, status } = (error ?? {}) as { code?: string; status?: number };
  if (status === 429 || code === "over_request_rate_limit" || code === "over_email_send_rate_limit") throw new RecoveryError("limited");
  if (!status || status >= 500) throw new RecoveryError("network");
  if (code === "weak_password") throw new RecoveryError("weak");
  if (code === "same_password") throw new RecoveryError("same");
  if (fallback === "save" && (status === 401 || status === 403 || code === "session_not_found" || code === "session_expired")) throw new RecoveryError("expired");
  throw new RecoveryError(fallback);
}

type Target = { email: string; scope: string | null };
type RecoveryAuth = ReturnType<typeof isolatedAuth>;
type Proof = { auth: RecoveryAuth; grant: RecoveryGrant };
async function release(auth: RecoveryAuth) {
  // Only this ephemeral session. Never use the provider's default (global) logout.
  try { await auth.signOut({ scope: "local" }); } catch { /* offline: no persistent storage */ }
  finally { await auth.dispose(); }
}

// Supabase can revoke other sessions on password change. Do not transplant the
// recovery session into the app. Let the SDK renew the original session if it
// can, and the existing AuthGuard handle a definitive revocation.
async function recheckPassengerSession(owner: string, scope: string): Promise<boolean> {
  const main = supabase.auth;
  try {
    const before = await main.getSession();
    const original = before.data.session;
    if (before.error || original?.user.id !== owner || ratingSessionScope(original) !== scope) return false;
    const { error } = await main.refreshSession();
    if (!error || !["refresh_token_not_found", "session_not_found", "session_expired"].includes(error.code ?? "")) return false;
    // A failed proactive refresh may leave an unexpired access token cached.
    // A transient error, token rotation or switch of account must never log out.
    const after = await main.getSession();
    if (after.error) return false;
    const current = after.data.session;
    if (!current) return true;
    if (current.user.id !== owner || ratingSessionScope(current) !== scope || current.access_token !== original.access_token) return false;
    await main.signOut({ scope: "local" });
    return true;
  } catch {
    // The password was already saved. Never repeat that write on network errors.
    return false;
  }
}

// One instance per mounted recovery form. Neither the OTP nor the new password
// is an instance field. Disposing also invalidates work already in flight.
export class PassengerRecovery {
  private target: Target | null = null;
  private proof: Proof | null = null;
  private closed = false;
  private busy = false;

  constructor(private readonly owner: string | null) {}

  private check(active: boolean) {
    if (this.closed || !active) throw new RecoveryError("changed");
  }

  private matchesMain(session: Session | null) {
    if (this.owner === null) return !session;
    return !!this.target?.scope && session?.user.id === this.owner && ratingSessionScope(session) === this.target.scope;
  }

  private async checkMain() {
    const { data, error } = await supabase.auth.getSession();
    this.check(!error && this.matchesMain(data.session));
  }

  private async run(work: () => Promise<void>) {
    if (this.closed || this.busy) throw new RecoveryError("changed");
    this.busy = true;
    try { await work(); }
    catch (error) {
      if (error instanceof RecoveryError) throw error;
      throw new RecoveryError("network");
    } finally { this.busy = false; }
  }

  start(emailInput: string, send: boolean) {
    return this.run(async () => {
      this.check(!this.proof);
      const native = Capacitor.isNativePlatform();
      const origin = window.location.origin;
      const request = async (email: string, redirectTo: string) => {
        if (!send) return {};
        // Keep the existing shared PKCE verifier so an e-mail link still opens
        // the original /redefinir-senha route, even after leaving this screen.
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
        if (error && error.code !== "user_not_found") failed(error, "send");
        return {};
      };
      if (this.owner === null) {
        const email = normalize(emailInput);
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw new RecoveryError("email");
        await this.checkMain();
        if (!native && !origin.startsWith("https://")) throw new RecoveryError("send");
        await request(email, native ? "br.com.apois.app://auth/corridas-reset" : `${origin}/#/redefinir-senha`);
        await this.checkMain();
        this.target = { email, scope: null };
        return;
      }

      // Even “Já tenho um código” must obtain the confirmed profile address
      // from the server, never from an editable input or user metadata.
      let scope: string | null = null, email = "";
      let failure: unknown;
      const result = await requestProfileRecovery(this.owner, native, origin, {
        current: () => !this.closed,
        session: async () => {
          const { data, error } = await supabase.auth.getSession();
          scope = ratingSessionScope(data.session);
          return { session: data.session, error: error || !scope || (this.target && this.target.scope !== scope) };
        },
        user: async token => {
          const { data, error } = await supabase.auth.getUser(token);
          return { user: data.user, error };
        },
        request: async (confirmed, redirect) => {
          email = confirmed;
          try { return await request(confirmed, redirect); }
          catch (error) { failure = error; return { error }; }
        },
      });
      if (result === "unsupported") throw new RecoveryError("unsupported");
      if (result === "session_changed") throw new RecoveryError("changed");
      if (failure) throw failure;
      if (result !== "requested" || !scope || !email) throw new RecoveryError("send");
      this.target = { email, scope };
    });
  }

  private samePerson(user: User | null, id: string) {
    return !!id && !!user?.email && user.id === id && (this.owner === null || id === this.owner)
      && normalize(user.email) === this.target?.email;
  }

  private async validate({ auth, grant }: Proof) {
    const { data, error } = await auth.getUser(grant.accessToken);
    if (error) failed(error, "expired");
    this.check(this.samePerson(data.user, grant.userId));
    if (!data.user?.email_confirmed_at || !data.user.identities?.some(item => item.provider === "email")) {
      throw new RecoveryError("unsupported");
    }
    const current = await auth.getSession();
    await this.checkMain();
    if (current.error || !matchesRecoveryGrant(grant, current.data.session)) throw new RecoveryError("expired");
  }

  confirm(code: string) {
    return this.run(async () => {
      const target = this.target;
      if (!target || this.proof) throw new RecoveryError("changed");
      if (!validCode(code)) throw new RecoveryError("format");
      await this.checkMain();
      const auth = isolatedAuth();
      try {
        const { data, error } = await auth.verifyOtp({ email: target.email, token: code, type: "recovery" });
        this.check(this.target === target);
        if (error) failed(error, "invalid");
        const session = data.session;
        if (!session?.access_token || !this.samePerson(data.user, session.user.id)) throw new RecoveryError("invalid");
        const grant = { userId: session.user.id, accessToken: session.access_token, expiresAt: Date.now() + confirmationMs };
        const proof = { auth, grant };
        await this.validate(proof);
        this.check(!this.proof && this.target === target);
        this.proof = proof;
      } finally {
        if (!this.proof) void release(auth);
      }
    });
  }

  get expiresAt() { return this.proof?.grant.expiresAt ?? 0; }

  save(password: string, confirmation: string, onReentry?: () => void) {
    return this.run(async () => {
      const proof = this.proof;
      if (!proof || Date.now() >= proof.grant.expiresAt) throw new RecoveryError("expired");
      if (password.length < 6) throw new RecoveryError("short");
      if (password !== confirmation) throw new RecoveryError("mismatch");
      await this.validate(proof);
      this.check(this.proof === proof);
      const { data, error } = await proof.auth.updateUser({ password });
      if (error) failed(error, "save");
      this.check(this.samePerson(data.user, proof.grant.userId));
      const scope = this.target?.scope;
      this.close();
      if (this.owner && scope) {
        void recheckPassengerSession(this.owner, scope).then(reenter => { if (reenter) onReentry?.(); });
      }
    });
  }

  close() {
    this.closed = true;
    this.target = null;
    const proof = this.proof;
    this.proof = null;
    if (proof) void release(proof.auth);
  }
}
