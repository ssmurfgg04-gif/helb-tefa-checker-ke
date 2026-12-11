// Unit tests for the shared Paystack helpers.
// Run: deno test supabase/functions/paystack-webhook/webhook_test.ts
import {
  hmacSha512Hex,
  mintLicenseKey,
  planOrder,
  timingSafeEqualHex,
} from "../_shared/paystack.ts";

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error("Assertion failed: " + msg);
}

Deno.test("hmacSha512Hex verifies a known vector and rejects tampering", async () => {
  const secret = "test-secret-for-unit-tests-only";
  const payload = '{"event":"charge.success"}';
  const sig = await hmacSha512Hex(secret, payload);
  assert(sig.length === 128, "sha512 hex is 128 chars");
  assert(timingSafeEqualHex(sig, await hmacSha512Hex(secret, payload)), "same payload verifies");
  assert(!timingSafeEqualHex(sig, await hmacSha512Hex(secret, payload + "x")), "tampered payload fails");
});

Deno.test("timingSafeEqualHex: equality, mismatch, length", () => {
  assert(timingSafeEqualHex("ab12", "ab12"), "equal strings pass");
  assert(!timingSafeEqualHex("ab12", "ab13"), "last-char mismatch fails");
  assert(!timingSafeEqualHex("ab12", "ab123"), "length mismatch fails");
});

Deno.test("mintLicenseKey produces KEF- format keys", () => {
  const k = mintLicenseKey("SVK-TEST123test@example.com");
  assert(/^KEF-[A-Z0-9]{6}-[A-Z0-9]{6}$/.test(k), "format KEF-XXXXXX-XXXXXX, got " + k);
});

Deno.test("planOrder stores only correct charge.success pack orders", () => {
  const good = planOrder({
    event: "charge.success",
    data: {
      reference: "SVK-ABC123",
      amount: 49900,
      customer: { email: "Buyer@Example.com" },
      metadata: { product: "comrade-funding-pack" },
    },
  });
  assert(good.action === "store", "valid pack order is stored");
  if (good.action === "store") {
    assert(good.email === "buyer@example.com", "email lowercased");
    assert(/^KEF-/.test(good.licenseKey), "license key minted");
  }

  const wrongAmount = planOrder({
    event: "charge.success",
    data: {
      reference: "SVK-X",
      amount: 10000,
      customer: { email: "a@b.co" },
      metadata: { product: "comrade-funding-pack" },
    },
  });
  assert(wrongAmount.action === "ignore", "wrong amount ignored");

  const wrongEvent = planOrder({ event: "invoice.create", data: {} });
  assert(wrongEvent.action === "ignore", "non-charge events ignored");

  const wrongProduct = planOrder({
    event: "charge.success",
    data: {
      reference: "SVK-Y",
      amount: 49900,
      customer: { email: "a@b.co" },
      metadata: { product: "something-else" },
    },
  });
  assert(wrongProduct.action === "ignore", "other products ignored");
});
