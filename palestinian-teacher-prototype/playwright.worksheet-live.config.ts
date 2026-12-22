import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: 'worksheet-live.spec.ts',
  timeout: 240_000,
  workers: 1,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: process.env.WORKSHEET_LIVE_URL,
    browserName: 'chromium',
    locale: 'ar-PS',
    viewport: { width: 893, height: 648 },
  },
});
