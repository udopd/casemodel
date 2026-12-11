import { defineConfig } from '@playwright/test';

const externalBaseURL = process.env.PLAYWRIGHT_BASE_URL;
const staticBaseURL = `http://127.0.0.1:4173${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/`;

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
    baseURL: externalBaseURL ?? staticBaseURL,
    headless: true,
    acceptDownloads: true,
    viewport: { width: 1440, height: 900 },
  },
  webServer: externalBaseURL ? undefined : {
    command: 'node scripts/serve-out.mjs',
    url: staticBaseURL,
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
