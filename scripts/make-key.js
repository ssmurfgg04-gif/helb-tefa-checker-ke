#!/usr/bin/env node
/* Mint a paid-pack license key.
 * Usage: node scripts/make-key.js [seed-word]
 * The buyer unlocks the Comrade Funding Pack in the browser with this key.
 * Keys are validated by checksum in logic.js, so no server is needed.
 */
const logic = require("../logic.js");

const seed = process.argv[2] || `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6)}`;
console.log(logic.mintLicenseKey(seed));
