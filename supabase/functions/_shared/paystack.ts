// Shared Paystack helpers for Edge Functions. Pure + unit-testable (see
// ../paystack-webhook/webhook_test.ts — run with: deno test supabase/functions/paystack-webhook/)

export const PACK_AMOUNT_KES = 499;
export const PACK_PRODUCT = "comrade-funding-pack";

export async function hmacSha512Hex(secret: string, payload: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-512" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, enc.encode(payload));
  return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Constant-time hex string comparison (no early exit on mismatch). */
export function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

// Port of mintLicenseKey from src/lib/logic.js (keep in sync).
export function licenseChecksum(body: string): string {
  let sum = 0;
  for (let i = 0; i < body.length; i++) sum += body.charCodeAt(i) * (i + 1);
  const chars = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  return chars[sum % 36];
}

export function mintLicenseKey(seedBody: string): string {
  let body = String(seedBody || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  while (body.length < 11) body += "K3NYA2026";
  body = body.substring(0, 11);
  return "KEF-" + body.substring(0, 6) + "-" + body.substring(6, 11) + licenseChecksum(body);
}

export type OrderPlan =
  | { action: "ignore"; reason: string }
  | { action: "store"; reference: string; email: string; amountKes: number; licenseKey: string };

/** Decides what to do with a verified Paystack webhook event. */
export function planOrder(evt: any): OrderPlan {
  if (evt?.event !== "charge.success") {
    return { action: "ignore", reason: `event:${evt?.event ?? "unknown"}` };
  }
  const d = evt.data ?? {};
  const amountKes = Math.round((d?.amount ?? 0) / 100);
  if (d?.metadata?.product !== PACK_PRODUCT || amountKes !== PACK_AMOUNT_KES) {
    return { action: "ignore", reason: "not-a-pack-order" };
  }
  const reference = String(d.reference ?? "");
  const email = String(d?.customer?.email ?? "").toLowerCase();
  if (!reference || !email) {
    return { action: "ignore", reason: "missing-reference-or-email" };
  }
  return {
    action: "store",
    reference,
    email,
    amountKes,
    licenseKey: mintLicenseKey(reference + email),
  };
}
