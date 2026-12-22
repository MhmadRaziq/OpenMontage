import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: ["landing.spec.ts", "landing-english.spec.ts"],
  timeout: 60_000,
  workers: 1,
  outputDir: "test-results/landing-literal",
  use: {
    baseURL: "http://127.0.0.1:5206",
    browserName: "chromium",
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined },
    reducedMotion: "reduce",
    colorScheme: "light",
    viewport: { width: 1440, height: 1000 },
  },
  webServer: {
    command: "npm run dev -- --port 5206 --strictPort",
    url: "http://127.0.0.1:5206",
    reuseExistingServer: !process.env.CI,
    env: { VITE_GENERATION_MODE: "mock", LOCAL_TEACHER_DB: "/tmp/teachpad-literal-playwright.sqlite3" },
  },
});
