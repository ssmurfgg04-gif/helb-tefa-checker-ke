// Paystack webhook: verifies the HMAC signature (constant-time), mints a
// license key for paid Comrade Funding Pack orders, stores it for retrieval.
// PAYSTACK_SECRET_KEY and SUPABASE_SERVICE_ROLE_KEY come from Edge secrets
// (service role key is injected by Supabase automatically). Never hardcode.
import { createClient } from "jsr:@supabase/supabase-js@2";
import {
  hmacSha512Hex,
  planOrder,
  timingSafeEqualHex,
} from "../_shared/paystack.ts";

const SECRET = Deno.env.get("PAYSTACK_SECRET_KEY") ?? "";

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  if (!SECRET) return new Response("Not configured", { status: 503 });

  const raw = await req.text();
  const signature = req.headers.get("x-paystack-signature") ?? "";
  const expected = await hmacSha512Hex(SECRET, raw);
  if (!timingSafeEqualHex(signature, expected)) {
    return new Response("Invalid signature", { status: 401 });
  }

  let evt: any;
  try {
    evt = JSON.parse(raw);
  } catch {
    return new Response("Bad JSON", { status: 400 });
  }

  const plan = planOrder(evt);
  if (plan.action === "ignore") {
    return Response.json({ ok: true, ignored: plan.reason });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  );

  const { error } = await supabase.from("license_orders").upsert(
    {
      reference: plan.reference,
      email: plan.email,
      amount_kes: plan.amountKes,
      status: "paid",
      license_key: plan.licenseKey,
    },
    { onConflict: "reference" },
  );
  if (error) {
    console.error("license_orders upsert failed", error.message);
    return new Response("Storage error", { status: 500 });
  }
  return Response.json({ ok: true });
});
