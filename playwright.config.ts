import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  use: { baseURL: "http://localhost:3100", viewport: { width: 1280, height: 900 } },
  webServer: { command: "npx next start -p 3100", url: "http://localhost:3100/onboarding", reuseExistingServer: true, timeout: 60_000 },
});
