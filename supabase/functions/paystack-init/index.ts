// Initializes a Paystack transaction server-side.
// The secret key lives ONLY in Supabase Edge secrets (PAYSTACK_SECRET_KEY),
// set by the project owner with a ROTATED key — never commit it to this repo.
// Deploy: supabase functions deploy paystack-init

const SECRET = Deno.env.get("PAYSTACK_SECRET_KEY") ?? "";
const CALLBACK_URL =
  "https://ssmurfgg04-gif.github.io/helb-tefa-checker-ke/?payment=return";
const AMOUNT_KES = 50; // holiday price (was KES 99 list; Paystack amount is in pesas: 50*100)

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

  const { email } = await req.json().catch(() => ({}));
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(email))) {
    return json({ error: "A valid email is required" }, 400);
  }

  const reference =
    "SVK-" + crypto.randomUUID().replace(/-/g, "").slice(0, 24).toUpperCase();

  const res = await fetch("https://api.paystack.co/transaction/initialize", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${SECRET}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email,
      amount: AMOUNT_KES * 100, // Paystack expects kobo/cents
      currency: "KES",
      reference,
      callback_url: CALLBACK_URL,
      metadata: {
        product: "comrade-funding-pack",
        custom_fields: [
          { display_name: "Product", variable_name: "product", value: "Comrade Funding Pack" },
        ],
      },
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!data?.status || !data?.data?.authorization_url) {
    // Log Paystack's rejection reason for debugging (never log the secret key).
    console.error("paystack init failed", res.status, JSON.stringify(data).slice(0, 500));
    return json({ error: "Paystack init failed" }, 502);
  }
  return json({ authorization_url: data.data.authorization_url, reference });
});
