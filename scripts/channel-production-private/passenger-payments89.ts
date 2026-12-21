import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { PaymentMethod } from "@/types/payments";

// The release catalog (BHO1188) already checks both server capabilities. Never
// infer availability from a preference or from a payment on a previous ride.
export function availableMethods89(methods: readonly PaymentMethod[]) {
  return methods.filter(m => (m.code === "cash" || m.code === "pix_direct_apois") &&
    m.isActive === true && m.enabled === true);
}

const labels = new Map([
  ["cash", "Dinheiro"], ["money", "Dinheiro"], ["dinheiro", "Dinheiro"],
  ["pix_direct_apois", "Pix direto ao motorista"], ["pix_direct", "Pix direto ao motorista"],
  ["pix", "Pix"], ["credit", "Cartão de crédito"], ["credit_card", "Cartão de crédito"],
  ["cartao_credito", "Cartão de crédito"], ["debit", "Cartão de débito"],
  ["debit_card", "Cartão de débito"], ["wallet", "Pagamento legado"],
]);

type Row = Record<string, unknown>;
type Result = {data: Row[] | null; error: unknown; count: number | null};
const text = (v: unknown) => typeof v === "string" && v.trim() ? v.trim() : null;
const date = (v: unknown) => typeof v === "string" && /^\d{4}-\d\d-\d\dT/.test(v) &&
  Number.isFinite(Date.parse(v)) && Date.parse(v) > 0 ? v : null;
const money = (v: unknown) => typeof v === "number" && v >= 0 &&
  Number.isSafeInteger(Math.round(v * 100)) && Math.round(v * 100) / 100 === v ? v : null;

// Read-only views: never return processor IDs, tokens, balances or raw errors
// to the screen or the query cache. Internal transaction IDs are not receipts.
export type RidePayment89 = {
  id: string; origin: string | null; destination: string | null; date: string | null;
  amount: number | null; method: string | null; status: string | null; receipt: string | null;
};
export type CancellationFee89 = {
  id: string; rideId: string | null; date: string | null; amount: number | null;
  reason: string | null; status: string | null; pending: boolean;
};

const refundNotice = "Registro de reembolso; não representa quitação atual.";
function paymentStatus(method: string, amount: number | null, settlements: Row[], pix: Row[]) {
  const s = settlements[0], p = pix[0];
  if (settlements.length > 1 || pix.length > 1) return null;
  if (s?.["payment_status"] === "refunded" || s?.["status"] === "refunded" ||
      (money(s?.["refunded_amount"]) ?? 0) > 0 || (method === "pix" && p?.["status"] === "refunded")) return refundNotice;
  if (amount === null || amount <= 0) return null;
  const code = method === "money" || method === "dinheiro" ? "cash" : method;
  if (s && (s["payment_method"] !== code || s["currency"] !== "BRL" ||
      s["passenger_charge"] !== amount || s["refunded_amount"] !== 0 ||
      s["status"] !== "settled" || !date(s["settled_at"]))) return null;
  if (code === "pix") {
    if (!p || (p["status"] !== "confirmed" && p["status"] !== "received") ||
        p["amount_cents"] !== Math.round(amount * 100) || !date(p["paid_at"]) ||
        !text(p["provider"]) || !text(p["provider_payment_id"])) return null;
    if (s && (s["payment_status"] !== "confirmed" || s["payment_provider"] !== p["provider"] ||
        s["provider_payment_id"] !== p["provider_payment_id"])) return null;
    return "Pagamento confirmado";
  }
  if (!s || p) return null;
  if (code === "cash" && s["payment_status"] === "cash_confirmed" &&
      s["cash_amount"] === amount && s["wallet_amount"] === 0) return "Recebimento em dinheiro registrado";
  if (s["payment_status"] !== "confirmed") return null;
  // BHO1188: even a settled direct Pix is a declaration, not bank verification.
  if ((code === "pix_direct_apois" || code === "pix_direct") && s["cash_amount"] === 0 &&
      s["wallet_amount"] === 0 && s["payment_provider"] === null && s["provider_payment_id"] === null)
    return "Recebimento informado pelo motorista";
  if (["credit", "credit_card", "cartao_credito", "debit", "debit_card"].includes(code) &&
      text(s["payment_provider"]) && text(s["provider_payment_id"])) return "Pagamento confirmado";
  return null;
}

function feeStatus(status: unknown, amount: number | null, proof: Row | null) {
  if (status === "cancelled") return "Cancelada";
  if (amount === null || amount <= 0) return null;
  if (status === "pending") return "Pendente";
  if (status === "paid" && proof && proof["status"] === "paid" && proof["amount"] === amount &&
      date(proof["paid_at"]) && text(proof["provider"]) && text(proof["provider_payment_id"])) return "Paga";
  return null;
}

// Corridas uses the same confirmation rules as Pagamentos, but also explains
// missing, contradictory or refunded evidence in its expanded ride summary.
type HistoryRide89 = {id: string; passenger_id: string; status: string;
  payment_method: string | null; final_price: number | null; cancellation_fee: number | null};
const formatBRL = (amount: number) => amount.toLocaleString("pt-BR", {style: "currency", currency: "BRL"});
export function historyFinancialEvidence(ride: HistoryRide89, settlements: Row[], pix: Row[], fees: Row[]) {
  if (!text(ride.passenger_id) || [...settlements, ...pix, ...fees].some(row =>
      row["passenger_id"] !== ride.passenger_id || row["ride_id"] !== ride.id))
    return "Consulta financeira indisponível; pagamento não comprovado.";
  if (["cancelada_passageiro", "cancelada_motorista", "expired"].includes(ride.status)) {
    const fee = fees[0];
    if (fees.length > 1) return "Registros de taxa divergentes; consulte o atendimento.";
    if (!fee) {
      const value = money(ride.cancellation_fee);
      const hint = value ? `Valor indicado na corrida: ${formatBRL(value)}. ` : "";
      return hint + "Sem registro financeiro de taxa disponível.";
    }
    const amount = money(fee["amount"]), id = text(fee["id"]);
    const status = feeStatus(fee["status"], amount, fee);
    const ref = id ? `Ref. ${id.slice(0, 8).toUpperCase()} · ` : "";
    const value = amount !== null ? `: ${formatBRL(amount)}` : "";
    if (status) return ref + status + value + ".";
    return ref + "Taxa sem confirmação de pagamento" + value + ".";
  }
  if (ride.status !== "finalizada") return "Pagamento não comprovado.";
  const method = text(ride.payment_method)?.toLowerCase() ?? "";
  const amount = money(ride.final_price);
  const status = paymentStatus(method, amount, settlements, pix);
  if (status === refundNotice) return status;
  if (settlements.length > 1 || pix.length > 1) return "Registros financeiros divergentes; consulte o atendimento.";
  const direct = method === "pix_direct" || method === "pix_direct_apois";
  const statement = direct ? " Confira o Pix no extrato do seu banco." : "";
  if (status && amount !== null) return `${status}: ${formatBRL(amount)}.` + statement;
  return "Pagamento sem comprovação financeira disponível." + statement;
}

// The generated database types predate the financial projections used by
// Corridas. Keep the untyped boundary narrow and validate every batch. Partial
// evidence must never become a statement of payment or hide a valid fare.
type ProofTable = "ride_settlements" | "ride_pix_payments" | "cancellation_fees";
async function evidence(table: ProofTable, columns: string, owner: string, ids: string[], signal: AbortSignal) {
  const key = table === "cancellation_fees" ? "id" : "ride_id";
  try {
    const result = await supabase.from(table as never).select(columns, {count: "exact"})
      .eq("passenger_id", owner).in(key, ids).abortSignal(signal) as unknown as Result;
    if (result.error || !Array.isArray(result.data) || result.count !== result.data.length ||
        result.data.some(row => row["passenger_id"] !== owner || typeof row[key] !== "string" || !ids.includes(row[key]))) return null;
    return result.data;
  } catch { return null; }
}

// Request a lookahead row; avoid a full count of a passenger's entire history.
const pageSize = 10;
function owned<T extends {passenger_id: string; id: string}>(rows: T[] | null, owner: string, error: unknown) {
  if (error || !Array.isArray(rows) || rows.some(row => row.passenger_id !== owner || !text(row.id)))
    throw new Error("passenger_records_unavailable");
  return rows.slice(0, pageSize);
}

async function historyPage(owner: string, offset: number, signal: AbortSignal) {
  const {data, error} = await supabase.from("rides")
    .select("id,passenger_id,status,created_at,completed_at,origin_name,destination_name,final_price,payment_method")
    .eq("passenger_id", owner).eq("status", "finalizada")
    .order("created_at", {ascending: false}).order("id", {ascending: false})
    .range(offset, offset + pageSize).abortSignal(signal);
  const rides = owned(data, owner, error);
  if (rides.some(r => r.status !== "finalizada")) throw new Error("ride_history_unavailable");
  const ids = rides.map(r => r.id);
  const [settlements, pix] = ids.length ? await Promise.all([
    evidence("ride_settlements", "ride_id,passenger_id,currency,passenger_charge,payment_method,payment_status,status,settled_at,payment_provider,provider_payment_id,cash_amount,wallet_amount,refunded_amount", owner, ids, signal),
    evidence("ride_pix_payments", "ride_id,passenger_id,status,amount_cents,paid_at,provider,provider_payment_id", owner, ids, signal),
  ]) : [null, null];
  const items = rides.map((r): RidePayment89 => {
    const method = text(r.payment_method)?.toLowerCase() ?? "";
    const amount = money(r.final_price);
    return {
      id: r.id, date: date(r.completed_at) ?? date(r.created_at), amount,
      origin: text(r.origin_name), destination: text(r.destination_name), method: labels.get(method) ?? null,
      status: settlements && pix ? paymentStatus(method, amount,
        settlements.filter(s => s["ride_id"] === r.id), pix.filter(p => p["ride_id"] === r.id)) : null,
      // There is no passenger-accessible receipt link in these contracts.
      receipt: null,
    };
  });
  return {items, next: data && data.length > pageSize ? offset + pageSize : undefined};
}

async function feesPage(owner: string, offset: number, signal: AbortSignal) {
  const {data, error} = await supabase.from("cancellation_fees")
    .select("id,passenger_id,ride_id,amount,created_at,reason,status")
    .eq("passenger_id", owner).order("status", {ascending: false, nullsFirst: false})
    .order("created_at", {ascending: false, nullsFirst: false}).order("id", {ascending: false})
    .range(offset, offset + pageSize).abortSignal(signal);
  const rows = owned(data, owner, error);
  const paidIds = rows.filter(f => f.status === "paid").map(f => f.id);
  const proof = paidIds.length ? await evidence("cancellation_fees",
    "id,passenger_id,ride_id,amount,status,paid_at,provider,provider_payment_id", owner, paidIds, signal) : null;
  const items = rows.map((f): CancellationFee89 => {
    const amount = money(f.amount);
    const matches = proof?.filter(p => p["id"] === f.id);
    const p = matches?.length === 1 ? matches[0] : null;
    const status = feeStatus(f.status, amount, p && p["ride_id"] === f.ride_id ? p : null);
    return {
      id: f.id, rideId: text(f.ride_id), amount, date: date(f.created_at), reason: text(f.reason),
      pending: status === "Pendente", status,
    };
  });
  return {items, next: data && data.length > pageSize ? offset + pageSize : undefined};
}

type Page<T> = {items: T[]; next: number | undefined};
function useRecords<T extends {id: string}>(owner: string | null, section: string,
  load: (owner: string, offset: number, signal: AbortSignal) => Promise<Page<T>>) {
  const q = useInfiniteQuery({
    queryKey: ["passenger-payments89", owner, section],
    enabled: !!owner, initialPageParam: 0, gcTime: 0, retry: false, networkMode: "always",
    queryFn: async ({pageParam, signal}) => {
      if (!owner) throw new Error("missing_passenger");
      const controller = new AbortController();
      const abort = () => controller.abort();
      signal.addEventListener("abort", abort, {once: true});
      const timer = setTimeout(abort, 12000);
      try {
        return await load(owner, pageParam, controller.signal);
      } finally {
        clearTimeout(timer);
        signal.removeEventListener("abort", abort);
      }
    },
    getNextPageParam: last => last.next,
  });
  const state: "loading" | "failed" | "ready" = !owner || q.isPending ? "loading" :
    q.isError && !q.isFetchNextPageError ? "failed" : "ready";
  const rows = state === "ready" ? q.data?.pages.flatMap(p => p.items) ?? [] : [];
  return {
    state, items: [...new Map(rows.map(row => [row.id, row])).values()],
    hasMore: q.hasNextPage, loadingMore: q.isFetchingNextPage, moreFailed: q.isFetchNextPageError,
    loadMore: () => { if (q.hasNextPage && !q.isFetching) void q.fetchNextPage({cancelRefetch: false}); },
  };
}

// Bind queries to public.users.id (not auth.users.id). Reset both lists from
// page one on refresh; independent failures never impersonate empty history.
export function usePassengerPayments89(passengerId: string | null) {
  const owner = text(passengerId);
  const client = useQueryClient();
  const history = useRecords(owner, "rides", historyPage);
  const fees = useRecords(owner, "fees", feesPage);
  return {history, fees, refresh: () => {
    if (owner) void client.resetQueries({queryKey: ["passenger-payments89", owner]});
  }};
}
