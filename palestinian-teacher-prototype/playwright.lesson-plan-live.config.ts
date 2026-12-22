import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: 'lesson-plan-live.spec.ts',
  timeout: 240_000,
  workers: 1,
  retries: 0,
  use: {
    baseURL: process.env.LESSON_PLAN_LIVE_URL,
    browserName: 'chromium',
    viewport: { width: 893, height: 648 },
    deviceScaleFactor: 2,
    locale: 'ar-PS',
  },
});
