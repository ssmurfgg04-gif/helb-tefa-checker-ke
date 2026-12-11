# HELB Batch Checker + TEFA Transition Guide (Kenya)

A free, browser-only student tool built during the December 2026 HELB
disbursement crisis — plus a KSh 499 one-time **Comrade Funding Pack**.

**Live site:** https://ssmurfgg04-gif.github.io/helb-tefa-checker-ke/

Everything runs locally in the browser. No accounts, no uploads, no analytics.

## What it does

1. **Batch checker (free)** — enter your HELB batch number and compare it with
   the nine batches reported processed/disbursed as at 4 Dec 2026
   (7215, 7259, 7286, 7288, 7290–7294). The 7286/7289 reporting dispute is
   flagged, not hidden. Includes the two delay causes HELB named on
   10 Dec 2026 (expired funding periods, unconfirmed enrolment) and a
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

1. Create the product on Lemon Squeezy (or Paystack) at KSh 499.
2. Paste the checkout URL into `CONFIG.checkoutUrl` in `logic.js`.
   Until then the Buy button opens a waitlist dialog instead of a dead link.
3. Mint per-buyer keys with `npm run make-key -- <seed>` and deliver them
   with the purchase (Lemon Squeezy can also auto-deliver a message
   containing the key). Keys use a checksum in `logic.js`, so no server or
   database is needed. This is soft client-side gating — fine for an
   honour-system KSh 499 pack, not DRM.

## Development

```bash
npm test            # node:test unit tests for logic.js (no dependencies)
npm run make-key -- amina-2026
python3 -m http.server 8000   # then open http://localhost:8000
```

`logic.js` is pure JS shared by the browser app and the Node tests.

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
