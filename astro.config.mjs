import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";

// GitHub Pages project site: https://ssmurfgg04-gif.github.io/helb-tefa-checker-ke/
// Mirrors the Smart VAT Kenya pattern (site + trailingSlash always + sitemap),
// adapted for a project subpath. The official sitemap integration handles
// the base path correctly, so no custom hook is needed.
export default defineConfig({
  site: "https://ssmurfgg04-gif.github.io",
  base: "/helb-tefa-checker-ke",
  trailingSlash: "always",
  integrations: [
    sitemap({
      filter: (page) => !page.includes("404"),
    }),
  ],
});
