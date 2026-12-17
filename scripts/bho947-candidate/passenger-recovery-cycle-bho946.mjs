// BHO946: pending-attempt recovery cycle for the signed passenger flow.
// Pure module (no React, no storage, no network). The panel wires it to the
// real guard, the real ride lookup and the router; the regression test drives
// it with the real guard and transport of the effective composition.
//
// Rules enforced here:
// 1. A committed receipt is classified before any navigation. A finished ride
//    (finalizada, cancelada, expired) is acknowledged and released in place;
//    it is never reopened.
// 2. A pending attempt is only closed after the server confirms it. An
//    unresolved answer caused by an error is never treated as "no ride".
// 3. While a create for the same key may still be running on the server
//    (last attempt ended without a definitive answer), the attempt is kept
//    and the check is repeated automatically after the safe window.
// 4. Every failure keeps its category: authentication, transport, identity,
//    state or contract. Nothing is reported as "no internet" by default.
export const RECOVERY_SAFE_WINDOW_MS = 120000;

const TERMINAL_NOTE = "A viagem anterior já terminou. Confira o valor e solicite uma nova corrida.";

const MESSAGES = {
  auth_expired: ["autenticacao", "Sua sessão expirou. Entre novamente para consultar a solicitação anterior.", true],
  access_denied: ["autenticacao", "Sua conta não está autorizada a consultar esta solicitação.", true],
  identity_changed: ["identidade", "A conta mudou durante a consulta. Entre novamente.", false],
  identity_unavailable: ["identidade", "Não foi possível identificar a conta desta solicitação. Entre novamente.", false],
  network_unavailable: ["transporte", "Sem conexão para confirmar a solicitação anterior. Verifique a internet e tente novamente.", true],
  request_blocked: ["transporte", "O servidor não aceitou a conexão do aplicativo. Verifique se o aplicativo está atualizado e tente novamente.", true],
  timeout: ["transporte", "A confirmação da solicitação anterior demorou demais. Tente novamente.", true],
  server_error: ["transporte", "O servidor não conseguiu confirmar a solicitação anterior agora. Tente novamente.", true],
  server_rejected: ["contrato", "O servidor recusou a consulta da solicitação anterior.", true],
  contract_mismatch: ["contrato", "O servidor respondeu de forma inesperada.", true],
  fare_diverged: ["contrato", "O valor confirmado pelo servidor difere do exibido. Atualize a cotação.", true],
  invalid_request: ["contrato", "A solicitação anterior não pôde ser consultada.", false],
  invalid_submission: ["contrato", "Os dados do envio não foram aceitos.", false],
  pending_corrupt: ["estado", "Não foi possível ler a tentativa pendente neste aparelho.", false],
  pending_storage: ["estado", "Não foi possível registrar a tentativa pendente neste aparelho.", false],
  receipt_unverified: ["estado", "Não foi possível confirmar a viagem anterior.", true],
  close_unconfirmed: ["estado", "O servidor ainda não confirmou o encerramento da tentativa anterior.", true],
  recovery_unavailable: ["estado", "A recuperação automática não está disponível neste aparelho.", false],
  invalid_dependencies: ["estado", "A recuperação automática não está disponível neste aparelho.", false],
  unknown_error: ["contrato", "Não foi possível confirmar a solicitação anterior.", true]
};

export function recoveryMessage(code) {
  const known = typeof code === "string" && Object.prototype.hasOwnProperty.call(MESSAGES, code) ? MESSAGES[code] : null;
  const entry = known || ["contrato", "Não foi possível confirmar a solicitação anterior.", true];
  return { category: entry[0], message: entry[1], retry: entry[2] };
}

function coded(code) {
  const error = Error(code);
  error.code = code;
  return error;
}

function codeOf(error) {
  if (error && typeof error === "object" && "code" in error && typeof error.code === "string" && error.code) return error.code;
  return "unknown_error";
}

export function createRecoveryController(deps) {
  const { makeGuard, getRide, navigate, classifyReceipt, hasPending, isEnabled, getOwner, notify } = deps;
  const now = deps.now || (() => Date.now());
  const setTimer = deps.setTimer || ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = deps.clearTimer || (id => clearTimeout(id));
  if (![makeGuard, getRide, navigate, classifyReceipt, hasPending, isEnabled, getOwner, notify].every(fn => typeof fn === "function")) {
    throw coded("invalid_dependencies");
  }
  let phase = "idle";
  let failure = null;
  let note = null;
  let retryInMs = 0;
  let running = false;
  let rerun = false;
  let disposed = false;
  let timer = null;

  const snapshot = () => ({ phase, failure, note, retryInMs, blocked: phase !== "released" && phase !== "idle" });
  const emit = () => { if (!disposed) notify(snapshot()); };
  const stopTimer = () => { if (timer !== null) { clearTimer(timer); timer = null; } };
  const apply = outcome => {
    phase = outcome.phase;
    failure = outcome.failure || null;
    note = outcome.note || null;
    retryInMs = outcome.retryInMs || 0;
  };

  const open = async (guard, result, owner) => {
    const row = await getRide(result.rideId, owner);
    const decision = classifyReceipt(result, row, owner, result.requestKey);
    if (decision === "current") {
      if (disposed) return { phase: "idle" };
      await navigate(result.rideId);
      return { phase: "opened" };
    }
    if (decision === "terminal") {
      await guard.acknowledge(result);
      return { phase: "released", note: TERMINAL_NOTE };
    }
    return { phase: "failed", failure: "receipt_unverified" };
  };

  const run = async owner => {
    const guard = makeGuard();
    const result = await guard.recover();
    if (result.state === "committed") return open(guard, result, owner);
    if (result.state === "none") return { phase: "released" };
    if (result.state === "unresolved") {
      // The server has no ride for this key. Closing is only safe when no
      // create for the same key can still be running.
      const meta = await guard.pendingMeta();
      const known = !!meta && Number.isFinite(meta.at);
      const at = known ? meta.at : await guard.notePendingSeen();
      const settled = known && meta.settled === true;
      const wait = settled ? 0 : Math.min(Math.max(at + RECOVERY_SAFE_WINDOW_MS - now(), 0), RECOVERY_SAFE_WINDOW_MS);
      if (wait > 0) return { phase: "waiting", retryInMs: wait + 250 };
    }
    const closed = await guard.abandon();
    if (closed.state === "committed") return open(guard, closed, owner);
    if (closed.state === "closed" || closed.state === "none") return { phase: "released" };
    return { phase: "failed", failure: "close_unconfirmed" };
  };

  const update = async submitting => {
    if (disposed) return;
    const owner = getOwner();
    if (!isEnabled() || !owner) {
      phase = "idle"; failure = null; note = null; retryInMs = 0;
      emit();
      return;
    }
    if (submitting) return;
    if (!hasPending()) {
      if (phase !== "released" || failure !== null || note !== null || retryInMs !== 0) {
        phase = "released"; failure = null; note = null; retryInMs = 0;
        emit();
      }
      return;
    }
    if (running) { rerun = true; return; }
    running = true; rerun = false;
    stopTimer();
    phase = "checking"; failure = null; note = null; retryInMs = 0;
    emit();
    try {
      apply(await run(owner));
    } catch (error) {
      phase = "failed"; failure = codeOf(error); note = null; retryInMs = 0;
    } finally {
      running = false;
      if (!disposed) {
        if (phase === "waiting" && retryInMs > 0) {
          const delay = retryInMs;
          timer = setTimer(() => { timer = null; void update(false); }, delay);
        }
        emit();
        if (rerun) { rerun = false; void update(false); }
      }
    }
  };

  return Object.freeze({
    snapshot,
    update,
    retry: () => { stopTimer(); return update(false); },
    dispose: () => { disposed = true; stopTimer(); }
  });
}
