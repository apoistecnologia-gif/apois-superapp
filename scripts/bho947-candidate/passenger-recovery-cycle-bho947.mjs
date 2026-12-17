// BHO947: automatic, bounded recovery of the previous ride request.
// Pure module (no React, no storage, no network). The panel wires it to the
// real guard, the real ride lookup and the router; the regression test drives
// it with the real guard and transport of the effective composition.
//
// Rules enforced here:
// 1. The server answer decides. A committed receipt is classified with the
//    ride row of the passenger: an active ride is opened (never a second
//    request), a finished, cancelled or expired ride is acknowledged and
//    released in place.
// 2. An unresolved key (no receipt and no ride) is only closed after the safe
//    window; the server then records the key as closed and no create for the
//    same key can still run.
// 3. A failure never releases the request by itself. Transient and
//    inconclusive failures are retried automatically a limited number of
//    times; after that the request stays blocked with a simple message.
// 4. The row lookup never decides alone: an unreadable row under a committed
//    receipt is inconclusive, never "no ride" and never "finished".
// 5. The account id identifies the pending attempt (guard and session); the
//    domain user id identifies the ride row. They are different identifiers.
export const RECOVERY_SAFE_WINDOW_MS = 120000;
export const RECOVERY_MAX_ATTEMPTS = 3;
export const RECOVERY_BACKOFF_MS = [1500, 4000, 10000];

const TERMINAL_NOTE = "A viagem anterior já terminou. Confira o valor e solicite uma nova corrida.";
const CHECKING_MESSAGE = "Confirmando sua solicitação anterior…";
const SAFE_WINDOW_MESSAGE = "Aguardando o servidor concluir a solicitação anterior. Pode levar até 2 minutos.";

// code -> [message, retryable]
const MESSAGES = {
  auth_expired: ["Sua sessão expirou. Entre novamente para solicitar uma corrida.", false],
  access_denied: ["Sua conta não está autorizada a consultar esta solicitação.", false],
  identity_changed: ["A conta mudou durante a consulta. Entre novamente.", false],
  identity_unavailable: ["Não foi possível identificar a conta desta solicitação. Entre novamente.", true],
  network_unavailable: ["Sem conexão para confirmar a solicitação anterior. Verifique a internet.", true],
  request_blocked: ["O servidor não aceitou a conexão do aplicativo. Verifique se o aplicativo está atualizado.", true],
  timeout: ["A confirmação da solicitação anterior demorou demais.", true],
  server_error: ["O servidor não conseguiu confirmar a solicitação anterior agora.", true],
  server_rejected: ["O servidor recusou a consulta da solicitação anterior.", true],
  contract_mismatch: ["O servidor respondeu de forma inesperada.", true],
  fare_diverged: ["O valor confirmado pelo servidor difere do exibido. Atualize a cotação.", false],
  invalid_request: ["A solicitação anterior não pôde ser consultada.", false],
  invalid_submission: ["Os dados do envio não foram aceitos.", false],
  pending_corrupt: ["Não foi possível ler a solicitação anterior neste aparelho.", false],
  pending_storage: ["Não foi possível registrar a tentativa neste aparelho.", false],
  receipt_unverified: ["Não foi possível confirmar a viagem anterior. Aguarde alguns instantes e abra a tela novamente.", true],
  close_unconfirmed: ["O servidor ainda não confirmou o encerramento da solicitação anterior.", true],
  recovery_unavailable: ["A recuperação automática não está disponível neste aparelho.", false],
  invalid_dependencies: ["A recuperação automática não está disponível neste aparelho.", false],
  unknown_error: ["Não foi possível confirmar a solicitação anterior. Aguarde alguns instantes e abra a tela novamente.", true]
};

export function recoveryMessage(code) {
  const known = typeof code === "string" && Object.prototype.hasOwnProperty.call(MESSAGES, code) ? MESSAGES[code] : null;
  const entry = known || [MESSAGES.unknown_error[0], true];
  return { message: entry[0], retry: entry[1] };
}

function coded(code) {
  const error = Error(code);
  error.code = code;
  return error;
}

function codeOf(error) {
  if (error && typeof error === "object") {
    if ("code" in error && typeof error.code === "string" && error.code) return error.code;
    // The browser bridge raises its own codes without a code property.
    if (error instanceof Error && typeof error.message === "string" && Object.prototype.hasOwnProperty.call(MESSAGES, error.message)) return error.message;
  }
  return "unknown_error";
}

export function createRecoveryController(deps) {
  const { makeGuard, getRide, navigate, classifyReceipt, hasPending, isEnabled, getOwner, getPassengerId, notify } = deps;
  const now = deps.now || (() => Date.now());
  const setTimer = deps.setTimer || ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = deps.clearTimer || (id => clearTimeout(id));
  const maxAttempts = Number.isInteger(deps.maxAttempts) && deps.maxAttempts > 0 ? deps.maxAttempts : RECOVERY_MAX_ATTEMPTS;
  const backoff = Array.isArray(deps.backoffMs) && deps.backoffMs.length > 0 && deps.backoffMs.every(ms => Number.isFinite(ms) && ms >= 0) ? deps.backoffMs : RECOVERY_BACKOFF_MS;
  if (![makeGuard, getRide, navigate, classifyReceipt, hasPending, isEnabled, getOwner, getPassengerId, notify].every(fn => typeof fn === "function")) {
    throw coded("invalid_dependencies");
  }
  let phase = "idle";
  let failure = null;
  let note = null;
  let retryInMs = 0;
  let safeWindow = false;
  let running = false;
  let rerun = false;
  let disposed = false;
  let timer = null;
  let attempts = 0;

  const messageOf = () =>
    phase === "failed" ? recoveryMessage(failure).message
      : phase === "waiting" && safeWindow ? SAFE_WINDOW_MESSAGE
        : phase === "checking" || phase === "waiting" ? CHECKING_MESSAGE
          : null;
  const snapshot = () => ({ phase, failure, note, retryInMs, blocked: phase !== "released" && phase !== "idle", safeWindow, message: messageOf() });
  const emit = () => { if (!disposed) notify(snapshot()); };
  const stopTimer = () => { if (timer !== null) { clearTimer(timer); timer = null; } };
  const apply = outcome => {
    phase = outcome.phase;
    failure = outcome.failure || null;
    note = outcome.note || null;
    retryInMs = outcome.retryInMs || 0;
    safeWindow = outcome.safeWindow === true;
  };

  const open = async (guard, result, passengerId) => {
    let row = null;
    try { row = await getRide(result.rideId, passengerId); }
    catch { row = null; }
    if (disposed) return { phase: "idle" };
    const decision = classifyReceipt(result, row, passengerId, result.requestKey);
    // An active ride already exists for this passenger: open it, never create a second one.
    if (decision === "current" || decision === "previous_active") {
      await navigate(result.rideId);
      return { phase: "opened" };
    }
    if (decision === "terminal") {
      await guard.acknowledge(result);
      return { phase: "released", note: TERMINAL_NOTE };
    }
    return { phase: "failed", failure: "receipt_unverified" };
  };

  const run = async () => {
    const passengerId = getPassengerId();
    if (!passengerId || passengerId !== getPassengerId()) throw coded("identity_unavailable");
    const guard = makeGuard();
    const result = await guard.recover();
    if (result.state === "committed") return open(guard, result, passengerId);
    if (result.state === "none" || result.state === "closed") return { phase: "released" };
    if (result.state === "unresolved") {
      // The server has no ride for this key. Closing is only safe when no
      // create for the same key can still be running.
      const meta = await guard.pendingMeta();
      const known = !!meta && Number.isFinite(meta.at);
      const at = known ? meta.at : await guard.notePendingSeen();
      const settled = known && meta.settled === true;
      const wait = settled ? 0 : Math.min(Math.max(at + RECOVERY_SAFE_WINDOW_MS - now(), 0), RECOVERY_SAFE_WINDOW_MS);
      if (wait > 0) return { phase: "waiting", retryInMs: wait + 250, safeWindow: true };
    }
    const closed = await guard.abandon();
    if (closed.state === "committed") return open(guard, closed, passengerId);
    if (closed.state === "closed" || closed.state === "none") return { phase: "released" };
    return { phase: "failed", failure: "close_unconfirmed" };
  };

  const update = async submitting => {
    if (disposed) return;
    const owner = getOwner();
    if (!isEnabled() || !owner) {
      phase = "idle"; failure = null; note = null; retryInMs = 0; safeWindow = false;
      emit();
      return;
    }
    if (submitting) return;
    if (!hasPending()) {
      if (phase !== "released" || failure !== null || note !== null || retryInMs !== 0 || safeWindow) {
        phase = "released"; failure = null; note = null; retryInMs = 0; safeWindow = false;
        emit();
      }
      return;
    }
    if (running) { rerun = true; return; }
    running = true; rerun = false;
    stopTimer();
    phase = "checking"; failure = null; note = null; retryInMs = 0; safeWindow = false;
    emit();
    let outcome;
    try { outcome = await run(); }
    catch (error) { outcome = { phase: "failed", failure: codeOf(error) }; }
    if (outcome.phase === "failed" && recoveryMessage(outcome.failure).retry && attempts < maxAttempts) {
      attempts += 1;
      outcome = { phase: "waiting", retryInMs: backoff[Math.min(attempts - 1, backoff.length - 1)] };
    } else if (outcome.phase === "released" || outcome.phase === "opened") {
      attempts = 0;
    }
    apply(outcome);
    running = false;
    if (!disposed) {
      if (phase === "waiting" && retryInMs > 0) {
        const delay = retryInMs;
        timer = setTimer(() => { timer = null; void update(false); }, delay);
      }
      emit();
      if (rerun) { rerun = false; void update(false); }
    }
  };

  return Object.freeze({
    snapshot,
    update,
    dispose: () => { disposed = true; stopTimer(); }
  });
}
