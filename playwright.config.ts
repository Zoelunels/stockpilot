/// <reference types="node" />
import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests drive the real web app against the real stockpilot-api and PostgreSQL (no mocks).
 * Start the backend first (see docs/TESTING.md), then: bun run e2e
 *
 * E2E_API_URL        API base URL (default http://localhost:8080)
 * E2E_SCREENSHOTS    folder to write documentation screenshots to (needs the demo seed)
 * E2E_DEMO_PASSWORD  password the demo seed was run with (screenshots only)
 * PW_CHANNEL         optional installed browser channel, e.g. "msedge" or "chrome"
 * E2E_PORT           frontend port (default 5173; must be in the API's CORS_ORIGINS)
 */
const API_URL = process.env.E2E_API_URL ?? "http://localhost:8080";
const PORT = Number(process.env.E2E_PORT ?? 5173);
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 180_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [["github"], ["list"], ["html", { open: "never" }]] : "list",
  use: { baseURL: BASE_URL, trace: "retain-on-failure", screenshot: "only-on-failure" },
  projects: [
    {
      name: "desktop",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
        channel: process.env.PW_CHANNEL || undefined,
      },
    },
  ],
  webServer: {
    command: `bun run dev --port ${PORT} --strictPort`,
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    env: { VITE_API_URL: API_URL },
    timeout: 90_000,
  },
});
