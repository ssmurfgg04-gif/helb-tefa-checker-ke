# HELB Batch Checker + TEFA Transition Guide (Kenya)

A free, browser-only student tool built during the December 2026 HELB
disbursement crisis — plus a KSh 50 one-time (holiday price, was KSh 99) **Comrade Funding Pack**.

**Live site:** https://ssmurfgg04-gif.github.io/helb-tefa-checker-ke/

Free tools run locally in the browser (no accounts/uploads/analytics). Buying the pack sends your email to Paystack and Supabase so your key can be issued and retrieved — see the privacy section on the site.

## What it does

1. **Batch checker (free)** — enter your 4-digit HELB batch number and compare
   it with the nine batches claimed in reports as processed/disbursed as at
   4 Dec 2026 (7215, 7259, 7286, 7288, 7290–7294; the checker looks up both
   disputed 7286 and 7289). The dispute is flagged, not hidden. Includes the
   two delay causes HELB named on 10 Dec 2026 (expired funding periods,
   unconfirmed enrolment), a separate student-reported check, and a
   downloadable PNG share card for comrades' WhatsApp groups.
2. **TEFA guide (free)** — what the 9 Dec 2026 TEFA signing changes for
   continuing students, new entrants, graduates in repayment, and TVET —
   including the unresolved 15%/24-month (signed Act) vs 25%/1-year
   (Bill stage) conflict, shown side-by-side until regulations gazette.
3. **Scam shield (free)** — paste a suspicious SMS; rule-based checks flag the
   documented patterns (pay KSh 500 to fast-track, pay-to-verify, paybill
   redirection, urgency). HELB services are entirely free.
4. **Comrade Funding Pack (KSh 50 one-time (holiday price, was KSh 99))** — appeal/clarification letter
   generator, finance-office + exam-risk checklist (institutions such as TUK
   issued 4 Dec ultimatums ahead of 11–23 Jan exams), printable output.

## Monetisation setup (5 minutes, owner)

Set ONE channel in `CONFIG` in `src/lib/logic.js` — until then the Buy button
honestly says payments are opening soon (no fake waitlist collection):

1. **WhatsApp/M-Pesa (simplest for KE):** set `whatsappNumber` (digits only,
   international format). Buyers land on `wa.me` with a prefilled message;
   you arrange M-Pesa payment and deliver the key.
2. **Checkout link:** create the product on Lemon Squeezy/Paystack at
   KSh 50 holiday price and set `checkoutUrl`.
3. Mint per-buyer keys with `npm run make-key -- <seed>` (Node only — the
   browser app never imports the minting function, though the checksum
   validation code necessarily ships in the bundle; hence honour-system).
   Keys use a checksum in `src/lib/logic.js`, so no server is needed.
   **This is honour-system gating, not DRM** — it is disclosed on the
   paywall, and keys are shareable by design (campus group pass).

## Development

Astro static site (modelled on the Smart VAT Kenya repo patterns:
`BaseLayout` with canonical/JSON-LD props, thin tool page, single-source
facts lib, sitemap + robots). Deliberate deviations: no React/Tailwind —
the interactive logic is vanilla JS from a pure core shared with the Node
tests, so the page ships almost no JS and works on cheap data connections.

```bash
npm install
npm test            # node:test unit tests for src/lib/logic.js
npm run dev         # astro dev server
npm run build       # -> dist/ (deployed by GitHub Actions, see workflows/pages.yml)
npm run make-key -- amina-2026
```

Layout:
- `src/lib/logic.js` — pure ESM core: batch data, scam rules, TEFA branches,
  letter generator, license validation, single-source facts + FAQ + sources.
- `src/layouts/BaseLayout.astro` — SEO head (canonical, OG/Twitter, JSON-LD),
  header/footer.
- `src/components/` — BatchChecker, TefaGuide, ScamShield, FundingPack,
  SourcesFaq (server-rendered content for SEO; JS only enhances).
- `src/scripts/app.js` — client wiring (imports named logic functions only).
- `public/` — og.png, favicon.svg, robots.txt, llms.txt.

## Evidence base (checked 11 Dec 2026)

- Citizen Digital, 8 Dec 2026 — HELB scam alert (KSh 500 fast-track SMS).
- The Kenya Times, 1 Dec 2026 — KSh 86.7bn deficit, 380,000+ students,
  TUK 4 Dec ultimatum / 11–23 Jan exams.
- allAfrica, 9 Dec 2026 — TEFA signed; 4% interest cap; 24-month grace;
  15% salary deduction cap.
- People Daily, 5 Dec 2026 — Bill-stage 25% / 1-year figures (conflict).
- HELB via StreamlineFeed, 10 Dec 2026 — delay causes; nine batches as at 4 Dec.

## Disclaimer

Independent student-help tool. **Not affiliated with HELB, TEFA, KUCCPS or any
institution.** Batch lists come from secondary reports, go stale in days, and
must be verified on the official HELB portal / *642# and with your
institution's finance office.

MIT licensed — see `LICENSE`.


## Payments & secrets runbook

**Callback (return) URL** — give this to Paystack / it is already passed as
`callback_url` by the init function:
`https://ssmurfgg04-gif.github.io/helb-tefa-checker-ke/?payment=return`
(Paystack appends `?reference=…&trxref=…`. The site then asks for the buyer
email and retrieves the key.)

**Webhook URL** — after the Phase-2 project exists, paste this in the
Paystack dashboard (Settings → Webhooks):
`https://<NEW_PROJECT_REF>.supabase.co/functions/v1/paystack-webhook`
Do NOT reuse another product's webhook (e.g. a Pragma webhook) for this shop.

### Phase 1 (today, zero secrets anywhere)
1. Paystack dashboard → Payment Pages → New Page → One-time payment,
   KES 50 (holiday, was KES 99), product "Comrade Funding Pack".
2. Copy the public link (`https://paystack.com/pay/<slug>` — safe to share).
3. Set `CONFIG.checkoutUrl` to it in `src/lib/logic.js`, commit, push.
4. When a sale lands, Paystack shows the buyer email/reference in the
   dashboard. Mint their key with `npm run make-key -- <reference+email>`,
   send it on WhatsApp/email. (Store the link + runbook, never the secret key, in chat/code.)

### Phase 2 (automation, owner-run steps)
The MCP/CLI on the build machine cannot create projects, deploy functions,
or set secrets (no Supabase access token there) — the project owner does
these in the dashboard/terminal; the secret key is never pasted into chat,
code, or this repo.
1. Rotate the Paystack secret key in the dashboard if it was ever shared
   anywhere (treat shared keys as compromised).
2. Create a NEW isolated Supabase project (e.g. `helb-tefa-checker`,
   region `af-south-1` or `eu-west-1`).
3. Apply `supabase/migrations/20261211_license_orders.sql` (SQL Editor or `supabase db push`).
4. Deploy functions (CLI with your token, or paste each file in the
   dashboard Edge Functions UI): `paystack-init`, `paystack-webhook`,
   `paystack-retrieve` (all `verify_jwt = false`, see `supabase/config.toml`).
5. Set the secret in Project Settings → Edge Functions → Secrets:
   `PAYSTACK_SECRET_KEY` = your **rotated** key. (CLI equivalent:
   `supabase secrets set PAYSTACK_SECRET_KEY=…` run by you locally.)
   Leave Paystack's IP whitelist off for Edge Functions (egress IPs are shared).
6. Paste the webhook URL above into Paystack → Settings → Webhooks.
7. Set `CONFIG.paystackInitUrl` / `CONFIG.paystackRetrieveUrl` in
   `src/lib/logic.js` to the deployed function URLs, commit, push.
   The paid Offer then appears in the page schema automatically.

## Where students are (researched Dec 2026)

- Facebook groups are the main arena. The largest HELB groups show member counts
  in the hundreds of thousands in public snippets. Plain text batch lists
  spread fastest there. Long guides also get reposted. Ask an admin before
  posting. Never write "DM me" or ask for payment. That looks like the fake
  helper scams students already distrust.
- WhatsApp works on forwardable text. A short list with the date, the source
  and a "HELB is free" line is the unit that travels. The site has a copy
  button for this.
- Reddit r/Kenya and r/nairobi are where students talk honestly about debt,
  penalties and CRB. Peer answers work there. Promo links do not.
- Telegram channels are small broadcast lists. Short forwardable posts fit.
- Everywhere: put the date and the source on the list. Say HELB is free.
  Trust comes from that, not from adverts.

## Deployment: Cloudflare Pages (production target)

GitHub is the code store. Production hosting is Cloudflare Pages.
GitHub Pages stays live until the Cloudflare build is verified, then the
GitHub Pages workflow should be retired.

Switch steps (owner, about 3 minutes in the Cloudflare dashboard):
1. Workers and Pages, Create, Pages tab, Connect to Git.
2. Authorize GitHub and pick this repo (ssmurfgg04-gif/helb-tefa-checker-ke).
3. Build settings: framework preset Astro (or None), build command
   `npm run build`, output directory `dist`, root directory empty.
4. Environment variable for the build (only when a custom domain is live):
   `PUBLIC_SITE_URL=https://YOURDOMAIN` and `PUBLIC_BASE=/`
   (today the defaults point at the GitHub Pages URL and must stay).
5. Deploy. Verify the pages.dev URL (checker, calculator, pack button).
6. Custom domain later: add it in Pages, then set the two env vars above,
   update `CONFIG.canonicalUrl` in `src/lib/logic.js`, the Sitemap line in
   `public/robots.txt`, and the pages.dev references in `public/llms.txt`.
   Commit and redeploy. Retire the GitHub Pages workflow after the custom
   domain serves the final email and payment flows.

Support email: create `support@YOURDOMAIN` with Cloudflare Email Routing
(free forwarding to your inbox, no mailbox server needed), then set
`CONFIG.supportEmail` in `src/lib/logic.js` to that address.

Manual recovery if a webhook is missed: the key is deterministic from
reference + email. Mint it with `npm run make-key -- <reference+email>`,
insert that key into `license_orders` for the buyer reference and email
(SQL editor), and the buyer retrieves it below with the same pair. There is
no separate paste-a-key form on the site by design: one path only.

Delivery note: the primary path is Paystack verification. On return from
Paystack the site calls the `paystack-verify` Edge Function, which asks
Paystack directly whether the reference was paid (success, KES 50, pack
metadata), then issues the deterministic key and unlocks. The webhook
remains a backup recorder, and `paystack-retrieve` remains for DB lookups
by reference plus email. Manual recovery: mint from reference + email and
upsert into `license_orders`, as above.
