import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import { FUNDING_FACTS } from "./src/lib/logic.js";

// GitHub Pages project site: https://ssmurfgg04-gif.github.io/helb-tefa-checker-ke/
// Mirrors the Smart VAT Kenya pattern (site + trailingSlash always + sitemap),
// adapted for a project subpath. The official sitemap integration handles
// the base path correctly, so no custom hook is needed.
export default defineConfig({
  // Production target is Cloudflare Pages (see README "Deployment").
  // PUBLIC_SITE_URL / PUBLIC_BASE override these on Cloudflare once the
  // custom domain is live; defaults keep the current GitHub Pages URL exact.
  site: process.env.PUBLIC_SITE_URL || "https://ssmurfgg04-gif.github.io",
  base: process.env.PUBLIC_BASE || "/helb-tefa-checker-ke",
  trailingSlash: "always",
  integrations: [
    sitemap({
      filter: (page) => !page.includes("404"),
      serialize: (item) => ({ ...item, lastmod: `${FUNDING_FACTS.lastVerified}T00:00:00.000Z` }),
    }),
  ],
});
