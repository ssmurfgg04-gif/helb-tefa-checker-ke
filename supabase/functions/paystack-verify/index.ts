// Verifies a payment directly with Paystack, then issues the license key.
// This is the primary delivery path: the browser returns from Paystack with
// ?payment=return&reference=SVK-..., calls this function, and unlocks.
// The webhook stays as a backup recorder. Secret lives only in Edge secrets.
import { createClient } from "jsr:@supabase/supabase-js@2";
import {
  mintLicenseKey,
  PACK_AMOUNT_KES,
  PACK_PRODUCT,
} from "../_shared/paystack.ts";

const SECRET = Deno.env.get("PAYSTACK_SECRET_KEY") ?? "";

const cors = {
  "Access-Control-Allow-Origin": "https://ssmurfgg04-gif.github.io",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!SECRET) return json({ error: "Payments not configured" }, 503);

  const { reference } = await req.json().catch(() => ({}));
  const ref = String(reference ?? "").trim();
  if (!/^SVK-[A-Z0-9]{8,32}$/.test(ref)) {
    return json({ error: "Payment reference is required" }, 400);
  }

  const res = await fetch(
    `https://api.paystack.co/transaction/verify/${encodeURIComponent(ref)}`,
    { headers: { Authorization: `Bearer ${SECRET}` } },
  );
  const data = await res.json().catch(() => ({}));
  const tx = data?.data ?? {};
  const amountKes = Math.round((tx?.amount ?? 0) / 100);

  const paid =
    res.ok &&
    data?.status === true &&
    tx?.status === "success" &&
    amountKes === PACK_AMOUNT_KES &&
    (tx?.currency ?? "KES") === "KES" &&
    tx?.metadata?.product === PACK_PRODUCT;

  if (!paid) {
    // Generic message: pending, abandoned, and unknown references look alike.
    return json({ error: "Payment not confirmed yet. If you just paid, wait a minute and try again." }, 404);
  }

  const email = String(tx?.customer?.email ?? "").toLowerCase();
  const licenseKey = mintLicenseKey(ref + email);

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  );
  const { error } = await supabase.from("license_orders").upsert(
    {
      reference: ref,
      email,
      amount_kes: amountKes,
      status: "paid",
      license_key: licenseKey,
    },
    { onConflict: "reference" },
  );
  if (error) {
    console.error("license_orders upsert failed", error.message);
    // Key is deterministic from reference+email, so it can still be issued.
    return json({ license_key: licenseKey });
  }
  return json({ license_key: licenseKey });
});
