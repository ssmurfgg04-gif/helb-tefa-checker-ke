// Paystack webhook: verifies the HMAC signature, mints a license key for
// paid Comrade Funding Pack orders, and stores it for retrieval.
// PAYSTACK_SECRET_KEY and SUPABASE_SERVICE_ROLE_KEY come from Edge secrets
// (service role key is injected by Supabase automatically). Never hardcode.
import { createClient } from "jsr:@supabase/supabase-js@2";

const SECRET = Deno.env.get("PAYSTACK_SECRET_KEY") ?? "";
const AMOUNT_KES = 499;

// Port of mintLicenseKey from src/lib/logic.js (keep in sync).
function licenseChecksum(body: string): string {
  let sum = 0;
  for (let i = 0; i < body.length; i++) sum += body.charCodeAt(i) * (i + 1);
  const chars = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  return chars[sum % 36];
}
function mintLicenseKey(seedBody: string): string {
  let body = String(seedBody || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  while (body.length < 11) body += "K3NYA2026";
  body = body.substring(0, 11);
  return "KEF-" + body.substring(0, 6) + "-" + body.substring(6, 11) + licenseChecksum(body);
}

async function hmacSha512Hex(secret: string, payload: string): Promise<string> {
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

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  if (!SECRET) return new Response("Not configured", { status: 503 });

  const raw = await req.text();
  const signature = req.headers.get("x-paystack-signature") ?? "";
  const expected = await hmacSha512Hex(SECRET, raw);
  if (signature !== expected) {
    return new Response("Invalid signature", { status: 401 });
  }

  let evt: any;
  try {
    evt = JSON.parse(raw);
  } catch {
    return new Response("Bad JSON", { status: 400 });
  }

  if (evt?.event !== "charge.success") {
    return Response.json({ ok: true, ignored: evt?.event ?? null });
  }

  const d = evt.data ?? {};
  const product = d?.metadata?.product;
  const amountKes = Math.round((d?.amount ?? 0) / 100);
  if (product !== "comrade-funding-pack" || amountKes !== AMOUNT_KES) {
    return Response.json({ ok: true, ignored: "not-a-pack-order" });
  }

  const reference = String(d.reference ?? "");
  const email = String(d?.customer?.email ?? "").toLowerCase();
  if (!reference || !email) {
    return Response.json({ ok: true, ignored: "missing-reference-or-email" });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  );

  const { error } = await supabase.from("license_orders").upsert(
    {
      reference,
      email,
      amount_kes: amountKes,
      status: "paid",
      license_key: mintLicenseKey(reference + email),
    },
    { onConflict: "reference" },
  );
  if (error) {
    console.error("license_orders upsert failed", error.message);
    return new Response("Storage error", { status: 500 });
  }
  return Response.json({ ok: true });
});
