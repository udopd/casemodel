import { defineConfig } from '@playwright/test';

const externalBaseURL = process.env.PLAYWRIGHT_BASE_URL;

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 45_000,
  expect: {
    timeout: 10_000,
  },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  use: {
    baseURL: externalBaseURL ?? 'http://127.0.0.1:4173',
    headless: true,
    acceptDownloads: true,
    viewport: { width: 1440, height: 900 },
  },
  webServer: externalBaseURL ? undefined : {
    command: 'node scripts/serve-out.mjs',
    url: 'http://127.0.0.1:4173/',
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
