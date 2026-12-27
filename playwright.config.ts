import process from "node:process";
import { defineConfig } from "@playwright/test";

const PORT = 8787;

/** Browser smoke tests against the local development server, with its own local D1 (instructions.md 7). */
export default defineConfig({
  testDir: "e2e",
  testMatch: /.*\.pw\.ts/,
  workers: 1,
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "off",
    viewport: { width: 390, height: 844 },
  },
  webServer: {
    command: "npm run dev:e2e",
    url: `http://localhost:${PORT}/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: { WRANGLER_SEND_METRICS: "false" },
  },
});
