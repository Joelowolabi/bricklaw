/* Browser tests for the canvas: real mouse events in a real browser, against the
   production build served with production's security headers (see vite.config.ts).
   Run: npm run test:e2e -w @bricklaw/playground
   Uses the installed Google Chrome by default; set PW_CHANNEL=chromium to use
   Playwright's own browser instead (npx playwright install chromium). */
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.e2e.ts",
  timeout: 30_000,
  fullyParallel: false,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:4175",
    viewport: { width: 1440, height: 900 },
    channel: process.env.PW_CHANNEL === "chromium" ? undefined : process.env.PW_CHANNEL ?? "chrome",
  },
  webServer: {
    command: "npx vite build && npx vite preview",
    url: "http://localhost:4175",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
