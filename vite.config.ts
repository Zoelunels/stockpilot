import adapter from "@sveltejs/adapter-static";
import { sveltekit } from "@sveltejs/kit/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    tailwindcss(),
    sveltekit({
      // Client-rendered SPA: the static build has a fallback page that nginx serves for every route.
      adapter: adapter({ fallback: "200.html" }),
      // Kit hashes its inline bootstrap script and emits the policy as a <meta> tag.
      // connect-src allows any http(s) origin so one build works with any API URL; pin it in production.
      csp: {
        mode: "hash",
        directives: {
          "default-src": ["self"],
          "script-src": ["self"],
          "style-src": ["self", "unsafe-inline"],
          "img-src": ["self", "data:"],
          "connect-src": ["self", "http:", "https:"],
          "object-src": ["none"],
          "base-uri": ["self"],
          "form-action": ["self"],
        },
      },
    }),
  ],
  // Component tests mount Svelte in happy-dom, so resolve the browser build of svelte.
  resolve: process.env.VITEST ? { conditions: ["browser"] } : undefined,
  test: {
    include: ["tests/unit/**/*.test.ts"],
    environment: "happy-dom",
  },
});
