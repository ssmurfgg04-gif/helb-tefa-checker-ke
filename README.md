# HELB Batch Checker + TEFA Transition Guide (Kenya)

A free, browser-only student tool built during the December 2026 HELB
disbursement crisis — plus a KSh 499 one-time **Comrade Funding Pack**.

**Live site:** https://ssmurfgg04-gif.github.io/helb-tefa-checker-ke/

Everything runs locally in the browser. No accounts, no uploads, no analytics.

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
4. **Comrade Funding Pack (KSh 499 one-time)** — appeal/clarification letter
   generator, finance-office + exam-risk checklist (institutions such as TUK
   issued 4 Dec ultimatums ahead of 11–23 Jan exams), printable output.

## Monetisation setup (5 minutes, owner)

Set ONE channel in `CONFIG` in `logic.js` — until then the Buy button
honestly says payments are opening soon (no fake waitlist collection):

1. **WhatsApp/M-Pesa (simplest for KE):** set `whatsappNumber` (digits only,
   international format). Buyers land on `wa.me` with a prefilled message;
   you arrange M-Pesa payment and deliver the key.
2. **Checkout link:** create the product on Lemon Squeezy/Paystack at
   KSh 499 and set `checkoutUrl`.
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
