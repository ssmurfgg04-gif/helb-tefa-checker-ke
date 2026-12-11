// Returns the license key for a paid order when the caller supplies BOTH
// the unguessable Paystack reference (from the return URL) and the buyer email
// used at checkout. Uses the service role key server-side only.
import { createClient } from "jsr:@supabase/supabase-js@2";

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

  const { reference, email } = await req.json().catch(() => ({}));
  const ref = String(reference ?? "").trim();
  const mail = String(email ?? "").trim().toLowerCase();
  if (!ref || !mail) return json({ error: "Reference and email are required" }, 400);

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  );

  const { data, error } = await supabase
    .from("license_orders")
    .select("license_key,status")
    .eq("reference", ref)
    .eq("email", mail)
    .maybeSingle();

  if (error || !data || data.status !== "paid" || !data.license_key) {
    // Generic message: do not reveal whether the reference or email was wrong.
    return json({ error: "No paid order found for that reference and email." }, 404);
  }
  return json({ license_key: data.license_key });
});
