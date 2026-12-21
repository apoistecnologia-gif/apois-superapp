import { supabase } from "@/integrations/supabase/client";

function nonNegativeInt(value: unknown): number | null {
  const n = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  return typeof n === "number" && Number.isSafeInteger(n) && n >= 0 ? n : null;
}

export function driverMenuRating(profile: {
  rating?: unknown;
  average_rating?: unknown;
  total_ratings?: unknown;
} | null): { rating: number | null; count: number | null } {
  const count = nonNegativeInt(profile?.total_ratings);
  const raw = profile?.average_rating ?? profile?.rating;
  const n = typeof raw === "string" && /^\d+(?:\.\d+)?$/.test(raw) ? Number(raw) : raw;
  // A nota inicial do cadastro não representa uma avaliação recebida.
  const rating = count && typeof n === "number" && n >= 1 && n <= 5 ? n : null;
  return { rating, count };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function earningsToday(driverId: string, from: string, to: string) {
  // O KPI today_cents vira à meia-noite UTC. O período segue o dia local das corridas.
  const { data, error } = await supabase.rpc("get_driver_financial_dashboard", { _from: from, _to: to });
  if (error || !isRecord(data) || data.ok !== true || data.driver_id !== driverId || !isRecord(data.period)) {
    return null;
  }
  return nonNegativeInt(data.period.settled_earnings_cents);
}

async function completedToday(driverId: string, from: string, until: string) {
  const { count, error } = await supabase.from("rides")
    .select("id", { count: "exact", head: true })
    .eq("driver_id", driverId)
    .eq("status", "finalizada")
    .gte("completed_at", from)
    .lt("completed_at", until);
  return error ? null : nonNegativeInt(count);
}

export async function loadDriverMenuToday(driverId: string, now = new Date()): Promise<{
  rides: number | null;
  earningsCents: number | null;
}> {
  if (!driverId.trim() || !Number.isFinite(now.getTime())) return { rides: null, earningsCents: null };
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const next = new Date(start);
  next.setDate(next.getDate() + 1);
  const from = start.toISOString();
  // A RPC usa <= _to; incluir o último microssegundo, sem incluir a meia-noite seguinte.
  const to = new Date(next.getTime() - 1).toISOString().replace(/Z$/, "999Z");
  const [rides, earningsCents] = await Promise.all([
    completedToday(driverId, from, next.toISOString()).catch(() => null),
    earningsToday(driverId, from, to).catch(() => null),
  ]);
  return { rides, earningsCents };
}
