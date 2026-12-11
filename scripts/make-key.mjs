#!/usr/bin/env node
/* Mint a paid-pack license key (Node only — never shipped to the browser).
 * Usage: node scripts/make-key.mjs [seed-word]
 * The buyer unlocks the Comrade Funding Pack in the browser with this key.
 * Keys are validated by checksum in src/lib/logic.js, so no server is needed.
 * Honour-system gating: disclosed on the paywall, keys are shareable by design.
 */
import { mintLicenseKey } from "../src/lib/logic.js";

const seed = process.argv[2] || `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6)}`;
console.log(mintLicenseKey(seed));
