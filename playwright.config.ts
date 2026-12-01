import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:4173";

export default defineConfig({
  testDir: "tests/e2e",
  use: { baseURL, browserName: "chromium" },
  webServer: {
    command: "node tests/e2e/serve-out.mjs",
    url: `${baseURL}/editor/`,
    reuseExistingServer: false,
    gracefulShutdown: process.platform === "win32" ? undefined : { signal: "SIGTERM", timeout: 2_000 },
  },
});
