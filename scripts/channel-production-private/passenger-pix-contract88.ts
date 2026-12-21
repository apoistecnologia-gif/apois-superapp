// The Pix key is private. It can only transit as part of a presented BR Code,
// bound to this exact server offer. Never persist, log or repair a failed code.
export type PixAction = "status" | "present" | "extend" | "report";
export type PixState = "offer" | "presented" | "reported" | "received" | "review" | "expired" | "cancelled";
export type PixOffer = {
  state: PixState;
  offer_id: string;
  amount_cents: number;
  recipient_name: string;
  extended: boolean;
  timed_out: boolean;
  remainingMs: number;
  br_code: string | null;
};

const states = new Set(["offer", "presented", "reported", "received", "review", "expired", "cancelled"]);
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const evp = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const merchant = /^[A-Z][A-Z0-9 ]{0,24}$/;
const city = /^[A-Z][A-Z ]{0,14}$/;

function crc16(text: string) {
  let crc = 0xffff;
  for (let i = 0; i < text.length; i++) {
    crc ^= text.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = ((crc << 1) ^ (crc & 0x8000 ? 0x1021 : 0)) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

// Consume in canonical order. Reject unexpected, duplicate, truncated and
// non-ASCII fields, including an alternative key, URL or payment description.
function fields(text: string, ids: string[]) {
  let at = 0;
  const values: Record<string, string> = {};
  for (const id of ids) {
    const header = text.slice(at, at + 4);
    if (!/^\d{4}$/.test(header) || header.slice(0, 2) !== id) return null;
    const length = Number(header.slice(2));
    at += 4;
    if (length < 1 || at + length > text.length) return null;
    values[id] = text.slice(at, at + length);
    at += length;
  }
  return at === text.length ? values : null;
}

function matchesCode(code: unknown, txid: unknown, cents: number, recipient: string): code is string {
  if (typeof code !== "string" || !/^[ -~]{1,256}$/.test(code) ||
      typeof txid !== "string" || !/^[A-Z0-9]{25}$/.test(txid)) return false;
  const data = fields(code, ["00", "26", "52", "53", "54", "58", "59", "60", "62", "63"]);
  if (!data || data["00"] !== "01" || data["52"] !== "0000" || data["53"] !== "986" ||
      data["54"] !== (cents / 100).toFixed(2) || data["58"] !== "BR" || data["59"] !== recipient ||
      !city.test(data["60"] ?? "") || data["63"] !== crc16(code.slice(0, -4))) return false;
  const account = fields(data["26"] ?? "", ["00", "01"]);
  const reference = fields(data["62"] ?? "", ["05"]);
  return account?.["00"] === "br.gov.bcb.pix" && evp.test(account["01"] ?? "") && reference?.["05"] === txid;
}

function timestamp(value: unknown) {
  return typeof value === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(value)
    ? Date.parse(value) : NaN;
}

export function parseOffer(value: unknown, cents: number, previous: PixOffer | null): PixOffer | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const {state, offer_id, amount_cents, recipient_name, bank_verified, br_code, txid,
    extended, expires_at, server_now, timed_out} = value as Record<string, unknown>;
  if (typeof state !== "string" || !states.has(state) || typeof offer_id !== "string" || !uuid.test(offer_id) ||
      !Number.isSafeInteger(cents) || cents < 1 || amount_cents !== cents || typeof extended !== "boolean" ||
      typeof timed_out !== "boolean" || (timed_out && state !== "expired" && state !== "review") ||
      (state === "expired" && !timed_out) || bank_verified !== false || typeof recipient_name !== "string" || !merchant.test(recipient_name)) return null;
  if (previous && (previous.offer_id !== offer_id || previous.amount_cents !== cents ||
      previous.recipient_name !== recipient_name || (previous.extended && !extended))) return null;
  const remainingMs = timestamp(expires_at) - timestamp(server_now);
  if (!Number.isFinite(remainingMs) || remainingMs > (extended ? 180000 : 120000)) return null;
  if (state === "presented") {
    if (!matchesCode(br_code, txid, cents, recipient_name) || (previous?.br_code && previous.br_code !== br_code)) return null;
  } else if (br_code != null || txid != null) return null;
  return { state: state as PixState, offer_id, amount_cents: cents, recipient_name, extended, timed_out,
    remainingMs: Math.max(0, remainingMs), br_code: typeof br_code === "string" ? br_code : null };
}

export function pixArgs(rideId: string, action: PixAction, previous: PixOffer | null) {
  if (action !== "status" && (!previous || (previous.state !== "offer" && previous.state !== "presented") ||
      (action === "present" && previous.state !== "offer") || (action === "report" && previous.state !== "presented") ||
      (action === "extend" && previous.extended))) return null;
  return {_ride_id: rideId, _action: action, _offer_id: action === "status" ? null : previous!.offer_id,
    _amount_cents: action === "status" ? null : previous!.amount_cents};
}
