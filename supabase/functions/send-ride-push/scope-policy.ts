// REVIEW/HML: no network or credentials in this policy module.
type ScopeResult = { kind: "missing_ride" } | { kind: "unavailable" } | { kind: "allowed"; users: string[] };
type ScopeLookup = (ride: string, event: string, users: string[]) =>
  PromiseLike<{ data: unknown; error: unknown }>;
export async function scopePushRecipients(event: string, ride: string | undefined, users: string[], lookup: ScopeLookup): Promise<ScopeResult> {
  if (event === "driver.new_ride_request" && !ride) return { kind: "missing_ride" };
  if (!ride) return { kind: "allowed", users: [...users] };
  try {
    const { data, error } = await lookup(ride, event, [...users]);
    if (error || !Array.isArray(data) || data.some(id => typeof id !== "string")) return { kind: "unavailable" };
    const permitted = new Set(data);
    return { kind: "allowed", users: users.filter(id => permitted.has(id)) };
  } catch {
    return { kind: "unavailable" };
  }
}
export function canonicalPushData(extra: Record<string, string>, event: string, url: string, ride?: string): Record<string, string> {
  return { ...extra, event, url, ride_id: ride ?? "" };
}
